-- Billnivo POS Billing & Invoice
-- Uses existing products/current_stock, stock_ledger, customers, invoices,
-- invoice_items, payments and invoice_deliveries tables.

create extension if not exists pgcrypto;
create extension if not exists pg_trgm;

-- -----------------------------------------------------------------------------
-- Search / lookup indexes
-- -----------------------------------------------------------------------------
create index if not exists pos_products_shop_active_name_idx
  on public.products (shop_id, is_active, name);
create index if not exists pos_products_name_trgm_idx
  on public.products using gin (name gin_trgm_ops);
create index if not exists pos_products_sku_trgm_idx
  on public.products using gin (sku gin_trgm_ops) where sku is not null;
create index if not exists pos_products_barcode_idx
  on public.products (shop_id, barcode) where barcode is not null;
create index if not exists pos_customers_shop_active_name_idx
  on public.customers (shop_id, is_active, name);
create index if not exists pos_customers_name_trgm_idx
  on public.customers using gin (name gin_trgm_ops);
create index if not exists pos_customers_mobile_trgm_idx
  on public.customers using gin (mobile gin_trgm_ops) where mobile is not null;
create index if not exists pos_customers_email_trgm_idx
  on public.customers using gin (email gin_trgm_ops) where email is not null;
create index if not exists pos_invoices_shop_status_date_idx
  on public.invoices (shop_id, status, invoice_date desc);
create index if not exists pos_invoices_customer_date_idx
  on public.invoices (shop_id, customer_id, invoice_date desc);
create index if not exists pos_invoice_items_invoice_idx
  on public.invoice_items (shop_id, invoice_id);
create index if not exists pos_payments_invoice_idx
  on public.payments (shop_id, invoice_id, payment_date);
create index if not exists pos_stock_ledger_invoice_ref_idx
  on public.stock_ledger (shop_id, reference_type, reference_id);

-- -----------------------------------------------------------------------------
-- RLS. Policies are deliberately shop-scoped and derive tenancy from auth.uid().
-- Atomic writes happen through SECURITY DEFINER RPCs below, which independently
-- resolve the authenticated membership and never trust a browser supplied shop_id.
-- -----------------------------------------------------------------------------
alter table public.products enable row level security;
alter table public.customers enable row level security;
alter table public.invoices enable row level security;
alter table public.invoice_items enable row level security;
alter table public.payments enable row level security;
alter table public.stock_ledger enable row level security;
alter table public.invoice_deliveries enable row level security;

drop policy if exists billnivo_pos_products_select on public.products;
create policy billnivo_pos_products_select on public.products
for select to authenticated
using (exists (
  select 1 from public.shop_users su
  where su.user_id = auth.uid()
    and su.shop_id = products.shop_id
    and su.is_active = true
));

drop policy if exists billnivo_pos_customers_select on public.customers;
create policy billnivo_pos_customers_select on public.customers
for select to authenticated
using (exists (
  select 1 from public.shop_users su
  where su.user_id = auth.uid()
    and su.shop_id = customers.shop_id
    and su.is_active = true
));

drop policy if exists billnivo_pos_invoices_select on public.invoices;
create policy billnivo_pos_invoices_select on public.invoices
for select to authenticated
using (exists (
  select 1 from public.shop_users su
  where su.user_id = auth.uid()
    and su.shop_id = invoices.shop_id
    and su.is_active = true
));

drop policy if exists billnivo_pos_invoice_items_select on public.invoice_items;
create policy billnivo_pos_invoice_items_select on public.invoice_items
for select to authenticated
using (exists (
  select 1 from public.shop_users su
  where su.user_id = auth.uid()
    and su.shop_id = invoice_items.shop_id
    and su.is_active = true
));

drop policy if exists billnivo_pos_payments_select on public.payments;
create policy billnivo_pos_payments_select on public.payments
for select to authenticated
using (exists (
  select 1 from public.shop_users su
  where su.user_id = auth.uid()
    and su.shop_id = payments.shop_id
    and su.is_active = true
));

drop policy if exists billnivo_pos_stock_ledger_select on public.stock_ledger;
create policy billnivo_pos_stock_ledger_select on public.stock_ledger
for select to authenticated
using (exists (
  select 1 from public.shop_users su
  where su.user_id = auth.uid()
    and su.shop_id = stock_ledger.shop_id
    and su.is_active = true
));

drop policy if exists billnivo_pos_invoice_deliveries_select on public.invoice_deliveries;
create policy billnivo_pos_invoice_deliveries_select on public.invoice_deliveries
for select to authenticated
using (exists (
  select 1 from public.shop_users su
  where su.user_id = auth.uid()
    and su.shop_id = invoice_deliveries.shop_id
    and su.is_active = true
));

drop policy if exists billnivo_pos_invoice_deliveries_insert on public.invoice_deliveries;
create policy billnivo_pos_invoice_deliveries_insert on public.invoice_deliveries
for insert to authenticated
with check (exists (
  select 1 from public.shop_users su
  where su.user_id = auth.uid()
    and su.shop_id = invoice_deliveries.shop_id
    and su.is_active = true
));

-- -----------------------------------------------------------------------------
-- Internal invoice number helper. Not granted to clients.
-- -----------------------------------------------------------------------------
create or replace function public.billnivo_pos_invoice_number(p_shop_id uuid)
returns text
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_prefix text;
begin
  select coalesce(nullif(trim(invoice_prefix), ''), 'INV')
  into v_prefix
  from public.shops
  where id = p_shop_id;

  if v_prefix is null then
    raise exception 'Shop not found.';
  end if;

  return v_prefix || '-' || to_char(clock_timestamp(), 'YYYYMMDDHH24MISSMS') || '-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 5));
end;
$$;

revoke all on function public.billnivo_pos_invoice_number(uuid) from public;

-- -----------------------------------------------------------------------------
-- Quick-add customer with server-side duplicate checks serialized per shop.
-- -----------------------------------------------------------------------------
create or replace function public.billnivo_pos_quick_add_customer(
  p_name text,
  p_mobile text default null,
  p_email text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_shop_id uuid;
  v_role text;
  v_customer public.customers%rowtype;
  v_mobile text := nullif(trim(p_mobile), '');
  v_email text := nullif(lower(trim(p_email)), '');
begin
  select su.shop_id, su.role
  into v_shop_id, v_role
  from public.shop_users su
  where su.user_id = auth.uid()
    and su.is_active = true
  order by su.created_at
  limit 1;

  if v_shop_id is null then raise exception 'No active shop membership.'; end if;
  if v_role not in ('owner','admin','manager','cashier') then raise exception 'Permission denied.'; end if;
  if length(trim(coalesce(p_name, ''))) < 2 then raise exception 'Customer name is required.'; end if;

  perform pg_advisory_xact_lock(hashtext(v_shop_id::text || ':pos-customer'));

  if v_mobile is not null and exists (
    select 1 from public.customers c
    where c.shop_id = v_shop_id
      and c.is_active = true
      and regexp_replace(coalesce(c.mobile,''), '\D', '', 'g') = regexp_replace(v_mobile, '\D', '', 'g')
  ) then
    raise exception 'Duplicate mobile.';
  end if;

  if v_email is not null and exists (
    select 1 from public.customers c
    where c.shop_id = v_shop_id
      and c.is_active = true
      and lower(coalesce(c.email,'')) = v_email
  ) then
    raise exception 'Duplicate email.';
  end if;

  insert into public.customers (shop_id, name, mobile, email)
  values (v_shop_id, trim(p_name), v_mobile, v_email)
  returning * into v_customer;

  return jsonb_build_object(
    'id', v_customer.id,
    'name', v_customer.name,
    'mobile', v_customer.mobile,
    'email', v_customer.email,
    'credit_limit', v_customer.credit_limit,
    'outstanding', 0
  );
end;
$$;

revoke all on function public.billnivo_pos_quick_add_customer(text,text,text) from public;
grant execute on function public.billnivo_pos_quick_add_customer(text,text,text) to authenticated;

-- -----------------------------------------------------------------------------
-- Hold/update a held bill. No stock or payment rows are touched.
-- -----------------------------------------------------------------------------
create or replace function public.billnivo_hold_bill(
  p_customer_id uuid,
  p_items jsonb,
  p_invoice_discount numeric default 0,
  p_notes text default null,
  p_existing_invoice_id uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_shop_id uuid;
  v_branch_id uuid;
  v_role text;
  v_invoice_id uuid;
  v_invoice_number text;
  v_item jsonb;
  v_product public.products%rowtype;
  v_qty numeric(14,3);
  v_unit_price numeric(14,2);
  v_discount_pct numeric(6,3);
  v_gross numeric(14,2);
  v_discount numeric(14,2);
  v_taxable numeric(14,2);
  v_tax numeric(14,2);
  v_line_total numeric(14,2);
  v_subtotal numeric(14,2) := 0;
  v_item_discount numeric(14,2) := 0;
  v_tax_total numeric(14,2) := 0;
  v_before_round numeric(14,2);
  v_total numeric(14,2);
  v_round_off numeric(14,2);
begin
  select su.shop_id, su.branch_id, su.role
  into v_shop_id, v_branch_id, v_role
  from public.shop_users su
  where su.user_id = v_user_id and su.is_active = true
  order by su.created_at limit 1;

  if v_shop_id is null then raise exception 'No active shop membership.'; end if;
  if v_role not in ('owner','admin','manager','cashier') then raise exception 'Permission denied.'; end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then raise exception 'At least one item is required.'; end if;
  if coalesce(p_invoice_discount, 0) < 0 then raise exception 'Invoice discount cannot be negative.'; end if;

  if (select count(*) from jsonb_array_elements(p_items)) <>
     (select count(distinct (x->>'product_id')) from jsonb_array_elements(p_items) x) then
    raise exception 'Duplicate products are not allowed.';
  end if;

  if p_customer_id is not null and not exists (
    select 1 from public.customers c where c.id = p_customer_id and c.shop_id = v_shop_id and c.is_active = true
  ) then raise exception 'Customer not found.'; end if;

  perform 1
  from public.products p
  where p.shop_id = v_shop_id
    and p.id in (select (x->>'product_id')::uuid from jsonb_array_elements(p_items) x)
  order by p.id
  for update;

  if p_existing_invoice_id is not null then
    select i.id, i.invoice_number into v_invoice_id, v_invoice_number
    from public.invoices i
    where i.id = p_existing_invoice_id and i.shop_id = v_shop_id and i.status = 'held'
    for update;
    if v_invoice_id is null then raise exception 'Held bill not found.'; end if;
    delete from public.invoice_items where shop_id = v_shop_id and invoice_id = v_invoice_id;
  else
    v_invoice_id := gen_random_uuid();
    v_invoice_number := public.billnivo_pos_invoice_number(v_shop_id);
    insert into public.invoices (
      id, shop_id, branch_id, customer_id, invoice_number, invoice_date,
      subtotal, item_discount, invoice_discount, tax_amount, round_off,
      total_amount, paid_amount, due_amount, payment_status, status, notes, created_by
    ) values (
      v_invoice_id, v_shop_id, v_branch_id, p_customer_id, v_invoice_number, now(),
      0, 0, 0, 0, 0, 0, 0, 0, 'unpaid', 'held', nullif(trim(p_notes),''), v_user_id
    );
  end if;

  for v_item in select value from jsonb_array_elements(p_items)
  loop
    select * into v_product from public.products
    where id = (v_item->>'product_id')::uuid and shop_id = v_shop_id and is_active = true;
    if v_product.id is null then raise exception 'Product not found.'; end if;

    v_qty := round(coalesce((v_item->>'quantity')::numeric, 0), 3);
    v_unit_price := round(coalesce((v_item->>'unit_price')::numeric, v_product.selling_price), 2);
    v_discount_pct := round(coalesce((v_item->>'discount_percent')::numeric, 0), 3);
    if v_qty <= 0 then raise exception 'Invalid quantity.'; end if;
    if v_unit_price < 0 then raise exception 'Invalid selling price.'; end if;
    if v_discount_pct < 0 or v_discount_pct > 100 then raise exception 'Invalid discount.'; end if;
    if v_unit_price <> v_product.selling_price and v_role not in ('owner','admin','manager') then raise exception 'Price override permission denied.'; end if;

    v_gross := round(v_qty * v_unit_price, 2);
    v_discount := round(v_gross * v_discount_pct / 100, 2);
    v_taxable := greatest(v_gross - v_discount, 0);
    v_tax := round(v_taxable * v_product.tax_rate / 100, 2);
    v_line_total := round(v_taxable + v_tax, 2);
    v_subtotal := v_subtotal + v_gross;
    v_item_discount := v_item_discount + v_discount;
    v_tax_total := v_tax_total + v_tax;

    insert into public.invoice_items (
      shop_id, invoice_id, product_id, product_name, sku, quantity,
      cost_price, selling_price, discount_amount, tax_rate, tax_amount, line_total
    ) values (
      v_shop_id, v_invoice_id, v_product.id, v_product.name, v_product.sku, v_qty,
      v_product.purchase_price, v_unit_price, v_discount, v_product.tax_rate, v_tax, v_line_total
    );
  end loop;

  v_before_round := greatest(v_subtotal - v_item_discount + v_tax_total - coalesce(p_invoice_discount,0), 0);
  v_total := round(v_before_round, 0);
  v_round_off := round(v_total - v_before_round, 2);

  update public.invoices set
    branch_id = v_branch_id,
    customer_id = p_customer_id,
    subtotal = v_subtotal,
    item_discount = v_item_discount,
    invoice_discount = coalesce(p_invoice_discount,0),
    tax_amount = v_tax_total,
    round_off = v_round_off,
    total_amount = v_total,
    paid_amount = 0,
    due_amount = v_total,
    payment_status = 'unpaid',
    status = 'held',
    notes = nullif(trim(p_notes),''),
    updated_at = now()
  where id = v_invoice_id and shop_id = v_shop_id and status = 'held';

  return jsonb_build_object('invoice_id', v_invoice_id, 'invoice_number', v_invoice_number);
end;
$$;

revoke all on function public.billnivo_hold_bill(uuid,jsonb,numeric,text,uuid) from public;
grant execute on function public.billnivo_hold_bill(uuid,jsonb,numeric,text,uuid) to authenticated;

-- -----------------------------------------------------------------------------
-- Cancel a held bill. History is preserved; stock was never changed.
-- -----------------------------------------------------------------------------
create or replace function public.billnivo_cancel_held_bill(p_invoice_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_shop_id uuid;
  v_role text;
begin
  select su.shop_id, su.role into v_shop_id, v_role
  from public.shop_users su
  where su.user_id = auth.uid() and su.is_active = true
  order by su.created_at limit 1;

  if v_shop_id is null then raise exception 'No active shop membership.'; end if;
  if v_role not in ('owner','admin','manager','cashier') then raise exception 'Permission denied.'; end if;

  update public.invoices
  set status = 'cancelled', updated_at = now()
  where id = p_invoice_id and shop_id = v_shop_id and status = 'held';

  if not found then raise exception 'Held bill not found.'; end if;
end;
$$;

revoke all on function public.billnivo_cancel_held_bill(uuid) from public;
grant execute on function public.billnivo_cancel_held_bill(uuid) to authenticated;

-- -----------------------------------------------------------------------------
-- Atomic sale transaction:
-- invoice + invoice items + payments + stock reduction + stock ledger.
-- -----------------------------------------------------------------------------
create or replace function public.billnivo_complete_sale(
  p_customer_id uuid,
  p_items jsonb,
  p_invoice_discount numeric default 0,
  p_payments jsonb default '[]'::jsonb,
  p_notes text default null,
  p_held_invoice_id uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_shop_id uuid;
  v_branch_id uuid;
  v_role text;
  v_invoice_id uuid;
  v_invoice_number text;
  v_item jsonb;
  v_payment jsonb;
  v_product public.products%rowtype;
  v_customer public.customers%rowtype;
  v_qty numeric(14,3);
  v_unit_price numeric(14,2);
  v_discount_pct numeric(6,3);
  v_gross numeric(14,2);
  v_discount numeric(14,2);
  v_taxable numeric(14,2);
  v_tax numeric(14,2);
  v_line_total numeric(14,2);
  v_subtotal numeric(14,2) := 0;
  v_item_discount numeric(14,2) := 0;
  v_tax_total numeric(14,2) := 0;
  v_before_round numeric(14,2);
  v_total numeric(14,2);
  v_round_off numeric(14,2);
  v_noncredit_tender numeric(14,2) := 0;
  v_credit_allocated numeric(14,2) := 0;
  v_total_allocated numeric(14,2) := 0;
  v_paid numeric(14,2) := 0;
  v_due numeric(14,2) := 0;
  v_change numeric(14,2) := 0;
  v_payment_status text;
  v_remaining_paid numeric(14,2);
  v_payment_amount numeric(14,2);
  v_applied numeric(14,2);
  v_method text;
  v_reference text;
  v_customer_name text;
  v_customer_mobile text;
begin
  select su.shop_id, su.branch_id, su.role
  into v_shop_id, v_branch_id, v_role
  from public.shop_users su
  where su.user_id = v_user_id and su.is_active = true
  order by su.created_at limit 1;

  if v_shop_id is null then raise exception 'No active shop membership.'; end if;
  if v_role not in ('owner','admin','manager','cashier') then raise exception 'Permission denied.'; end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then raise exception 'At least one item is required.'; end if;
  if jsonb_typeof(p_payments) <> 'array' or jsonb_array_length(p_payments) = 0 then raise exception 'Payment is incomplete.'; end if;
  if coalesce(p_invoice_discount, 0) < 0 then raise exception 'Invoice discount cannot be negative.'; end if;

  if (select count(*) from jsonb_array_elements(p_items)) <>
     (select count(distinct (x->>'product_id')) from jsonb_array_elements(p_items) x) then
    raise exception 'Duplicate products are not allowed.';
  end if;

  if p_customer_id is not null then
    select * into v_customer from public.customers
    where id = p_customer_id and shop_id = v_shop_id and is_active = true;
    if v_customer.id is null then raise exception 'Customer not found.'; end if;
    v_customer_name := v_customer.name;
    v_customer_mobile := v_customer.mobile;
  end if;

  -- Deterministic row locking prevents overselling and reduces deadlock risk.
  perform 1
  from public.products p
  where p.shop_id = v_shop_id
    and p.id in (select (x->>'product_id')::uuid from jsonb_array_elements(p_items) x)
  order by p.id
  for update;

  if p_held_invoice_id is not null then
    select i.id, i.invoice_number into v_invoice_id, v_invoice_number
    from public.invoices i
    where i.id = p_held_invoice_id and i.shop_id = v_shop_id and i.status = 'held'
    for update;
    if v_invoice_id is null then raise exception 'Held bill not found.'; end if;
    delete from public.invoice_items where shop_id = v_shop_id and invoice_id = v_invoice_id;
  else
    v_invoice_id := gen_random_uuid();
    v_invoice_number := public.billnivo_pos_invoice_number(v_shop_id);
    insert into public.invoices (
      id, shop_id, branch_id, customer_id, invoice_number, invoice_date,
      subtotal, item_discount, invoice_discount, tax_amount, round_off,
      total_amount, paid_amount, due_amount, payment_status, status, notes, created_by
    ) values (
      v_invoice_id, v_shop_id, v_branch_id, p_customer_id, v_invoice_number, now(),
      0, 0, 0, 0, 0, 0, 0, 0, 'unpaid', 'held', nullif(trim(p_notes),''), v_user_id
    );
  end if;

  for v_item in select value from jsonb_array_elements(p_items)
  loop
    select * into v_product from public.products
    where id = (v_item->>'product_id')::uuid and shop_id = v_shop_id and is_active = true;
    if v_product.id is null then raise exception 'Product not found.'; end if;

    v_qty := round(coalesce((v_item->>'quantity')::numeric, 0), 3);
    v_unit_price := round(coalesce((v_item->>'unit_price')::numeric, v_product.selling_price), 2);
    v_discount_pct := round(coalesce((v_item->>'discount_percent')::numeric, 0), 3);
    if v_qty <= 0 then raise exception 'Invalid quantity.'; end if;
    if v_unit_price < 0 then raise exception 'Invalid selling price.'; end if;
    if v_discount_pct < 0 or v_discount_pct > 100 then raise exception 'Invalid discount.'; end if;
    if v_unit_price <> v_product.selling_price and v_role not in ('owner','admin','manager') then raise exception 'Price override permission denied.'; end if;
    if v_product.track_stock and v_qty > v_product.current_stock then
      raise exception 'Insufficient stock for % (available %, requested %).', v_product.name, v_product.current_stock, v_qty;
    end if;

    v_gross := round(v_qty * v_unit_price, 2);
    v_discount := round(v_gross * v_discount_pct / 100, 2);
    v_taxable := greatest(v_gross - v_discount, 0);
    v_tax := round(v_taxable * v_product.tax_rate / 100, 2);
    v_line_total := round(v_taxable + v_tax, 2);
    v_subtotal := v_subtotal + v_gross;
    v_item_discount := v_item_discount + v_discount;
    v_tax_total := v_tax_total + v_tax;

    insert into public.invoice_items (
      shop_id, invoice_id, product_id, product_name, sku, quantity,
      cost_price, selling_price, discount_amount, tax_rate, tax_amount, line_total
    ) values (
      v_shop_id, v_invoice_id, v_product.id, v_product.name, v_product.sku, v_qty,
      v_product.purchase_price, v_unit_price, v_discount, v_product.tax_rate, v_tax, v_line_total
    );
  end loop;

  v_before_round := greatest(v_subtotal - v_item_discount + v_tax_total - coalesce(p_invoice_discount,0), 0);
  v_total := round(v_before_round, 0);
  v_round_off := round(v_total - v_before_round, 2);

  for v_payment in select value from jsonb_array_elements(p_payments)
  loop
    v_method := lower(trim(coalesce(v_payment->>'method','')));
    v_payment_amount := round(coalesce((v_payment->>'amount')::numeric, 0), 2);
    if v_method not in ('cash','upi','card','bank','credit') then raise exception 'Invalid payment method.'; end if;
    if v_payment_amount <= 0 then raise exception 'Payment amount must be greater than zero.'; end if;
    if v_method = 'credit' then
      v_credit_allocated := v_credit_allocated + v_payment_amount;
    else
      v_noncredit_tender := v_noncredit_tender + v_payment_amount;
    end if;
  end loop;

  if v_credit_allocated > 0 and p_customer_id is null then raise exception 'Walk-in credit is not allowed.'; end if;
  v_total_allocated := v_noncredit_tender + v_credit_allocated;
  if v_total_allocated < v_total then raise exception 'Payment is incomplete.'; end if;

  v_paid := least(v_noncredit_tender, v_total);
  v_due := greatest(v_total - v_paid, 0);
  v_change := greatest(v_noncredit_tender - v_total, 0);
  v_payment_status := case when v_due = 0 then 'paid' when v_paid > 0 then 'partial' else 'unpaid' end;

  update public.invoices set
    branch_id = v_branch_id,
    customer_id = p_customer_id,
    subtotal = v_subtotal,
    item_discount = v_item_discount,
    invoice_discount = coalesce(p_invoice_discount,0),
    tax_amount = v_tax_total,
    round_off = v_round_off,
    total_amount = v_total,
    paid_amount = v_paid,
    due_amount = v_due,
    payment_status = v_payment_status,
    status = 'completed',
    notes = nullif(trim(p_notes),''),
    updated_at = now()
  where id = v_invoice_id and shop_id = v_shop_id and status = 'held';

  -- Apply only the amount actually due to non-credit payment rows. Cash tender
  -- above invoice total becomes change and is not recorded as revenue.
  v_remaining_paid := v_paid;
  for v_payment in select value from jsonb_array_elements(p_payments)
  loop
    v_method := lower(trim(coalesce(v_payment->>'method','')));
    v_payment_amount := round(coalesce((v_payment->>'amount')::numeric, 0), 2);
    v_reference := nullif(trim(v_payment->>'reference_number'), '');
    if v_method <> 'credit' and v_remaining_paid > 0 then
      v_applied := least(v_payment_amount, v_remaining_paid);
      if v_applied > 0 then
        insert into public.payments (
          shop_id, branch_id, invoice_id, customer_id, payment_number,
          payment_method, amount, reference_number, status, notes,
          payment_date, created_by
        ) values (
          v_shop_id, v_branch_id, v_invoice_id, p_customer_id,
          'PAY-' || to_char(clock_timestamp(), 'YYYYMMDDHH24MISSMS') || '-' || upper(substr(replace(gen_random_uuid()::text,'-',''),1,4)),
          v_method, v_applied, v_reference, 'completed', 'POS payment', now(), v_user_id
        );
        v_remaining_paid := v_remaining_paid - v_applied;
      end if;
    end if;
  end loop;

  -- Apply stock after invoice/payment validation. The transaction guarantees that
  -- every item, payment, stock update and ledger insert commits or rolls back together.
  for v_item in select value from jsonb_array_elements(p_items)
  loop
    select * into v_product from public.products
    where id = (v_item->>'product_id')::uuid and shop_id = v_shop_id
    for update;
    v_qty := round((v_item->>'quantity')::numeric, 3);

    if v_product.track_stock then
      update public.products
      set current_stock = current_stock - v_qty,
          updated_at = now()
      where id = v_product.id and shop_id = v_shop_id;

      insert into public.stock_ledger (
        shop_id, branch_id, product_id, transaction_type,
        reference_type, reference_id, quantity_in, quantity_out,
        balance_after, cost_price, notes, created_by
      ) values (
        v_shop_id, v_branch_id, v_product.id, 'sale',
        'invoice', v_invoice_id, 0, v_qty,
        v_product.current_stock - v_qty, v_product.purchase_price,
        'POS sale ' || v_invoice_number, v_user_id
      );
    end if;
  end loop;

  return jsonb_build_object(
    'invoice_id', v_invoice_id,
    'invoice_number', v_invoice_number,
    'grand_total', v_total,
    'paid_amount', v_paid,
    'due_amount', v_due,
    'amount_tendered', v_noncredit_tender,
    'change_return', v_change,
    'payment_status', v_payment_status,
    'customer_name', v_customer_name,
    'customer_mobile', v_customer_mobile,
    'created_at', now()
  );
end;
$$;

revoke all on function public.billnivo_complete_sale(uuid,jsonb,numeric,jsonb,text,uuid) from public;
grant execute on function public.billnivo_complete_sale(uuid,jsonb,numeric,jsonb,text,uuid) to authenticated;
