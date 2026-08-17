-- Billnivo Invoice Delivery & Sharing
-- Requires pgcrypto (already enabled by the base Billnivo schema).

alter table public.invoice_deliveries
  add column if not exists share_token_hash text,
  add column if not exists share_expires_at timestamptz,
  add column if not exists document_included boolean not null default false,
  add column if not exists link_included boolean not null default false;

create index if not exists invoices_shop_date_idx
  on public.invoices(shop_id, invoice_date desc);
create index if not exists invoices_shop_payment_status_idx
  on public.invoices(shop_id, payment_status, invoice_date desc);
create index if not exists invoice_deliveries_shop_invoice_date_idx
  on public.invoice_deliveries(shop_id, invoice_id, created_at desc);
create index if not exists invoice_deliveries_share_hash_idx
  on public.invoice_deliveries(invoice_id, share_token_hash)
  where share_token_hash is not null;
create index if not exists customers_name_trgm_idx
  on public.customers using gin (name gin_trgm_ops);
create index if not exists customers_mobile_trgm_idx
  on public.customers using gin (mobile gin_trgm_ops);

alter table public.invoices enable row level security;
alter table public.invoice_items enable row level security;
alter table public.payments enable row level security;
alter table public.invoice_deliveries enable row level security;

-- Add module-local policies. Existing compatible policies may remain; PostgreSQL
-- permissive policies are OR-combined.
drop policy if exists invoice_delivery_invoices_select on public.invoices;
create policy invoice_delivery_invoices_select on public.invoices
for select to authenticated
using (exists (
  select 1 from public.shop_users su
  where su.shop_id = invoices.shop_id
    and su.user_id = auth.uid()
    and su.is_active = true
));

drop policy if exists invoice_delivery_items_select on public.invoice_items;
create policy invoice_delivery_items_select on public.invoice_items
for select to authenticated
using (exists (
  select 1 from public.shop_users su
  where su.shop_id = invoice_items.shop_id
    and su.user_id = auth.uid()
    and su.is_active = true
));

drop policy if exists invoice_delivery_payments_select on public.payments;
create policy invoice_delivery_payments_select on public.payments
for select to authenticated
using (exists (
  select 1 from public.shop_users su
  where su.shop_id = payments.shop_id
    and su.user_id = auth.uid()
    and su.is_active = true
));

drop policy if exists invoice_delivery_history_select on public.invoice_deliveries;
create policy invoice_delivery_history_select on public.invoice_deliveries
for select to authenticated
using (exists (
  select 1 from public.shop_users su
  where su.shop_id = invoice_deliveries.shop_id
    and su.user_id = auth.uid()
    and su.is_active = true
));

drop policy if exists invoice_delivery_history_insert on public.invoice_deliveries;
create policy invoice_delivery_history_insert on public.invoice_deliveries
for insert to authenticated
with check (exists (
  select 1 from public.shop_users su
  where su.shop_id = invoice_deliveries.shop_id
    and su.user_id = auth.uid()
    and su.is_active = true
    and su.role in ('owner','admin','manager','cashier','accountant')
));

drop policy if exists invoice_delivery_history_update on public.invoice_deliveries;
create policy invoice_delivery_history_update on public.invoice_deliveries
for update to authenticated
using (exists (
  select 1 from public.shop_users su
  where su.shop_id = invoice_deliveries.shop_id
    and su.user_id = auth.uid()
    and su.is_active = true
    and su.role in ('owner','admin','manager','cashier','accountant')
))
with check (exists (
  select 1 from public.shop_users su
  where su.shop_id = invoice_deliveries.shop_id
    and su.user_id = auth.uid()
    and su.is_active = true
    and su.role in ('owner','admin','manager','cashier','accountant')
));

create or replace function public.billnivo_invoice_delivery_list(
  p_shop_id uuid,
  p_search text default null,
  p_payment_status text default 'all',
  p_status text default 'all',
  p_date_from date default null,
  p_date_to date default null,
  p_offset integer default 0,
  p_limit integer default 20
)
returns table (
  id uuid,
  invoice_number varchar,
  invoice_date timestamptz,
  customer_id uuid,
  customer_name varchar,
  customer_mobile varchar,
  total_amount numeric,
  paid_amount numeric,
  due_amount numeric,
  payment_status varchar,
  status varchar,
  item_count bigint,
  delivery_count bigint,
  last_delivery_status varchar,
  total_count bigint
)
language plpgsql
security definer
set search_path = public
as $$
begin
  if not exists (
    select 1 from public.shop_users su
    where su.shop_id = p_shop_id
      and su.user_id = auth.uid()
      and su.is_active = true
      and su.role in ('owner','admin','manager','cashier','accountant')
  ) then
    raise exception 'permission denied';
  end if;

  return query
  select
    i.id,
    i.invoice_number,
    i.invoice_date,
    i.customer_id,
    c.name as customer_name,
    c.mobile as customer_mobile,
    i.total_amount,
    i.paid_amount,
    i.due_amount,
    i.payment_status,
    i.status,
    (select count(*) from public.invoice_items ii where ii.invoice_id = i.id) as item_count,
    (select count(*) from public.invoice_deliveries d where d.invoice_id = i.id) as delivery_count,
    (select d.status from public.invoice_deliveries d where d.invoice_id = i.id order by d.created_at desc limit 1) as last_delivery_status,
    count(*) over() as total_count
  from public.invoices i
  left join public.customers c on c.id = i.customer_id and c.shop_id = i.shop_id
  where i.shop_id = p_shop_id
    and (
      coalesce(trim(p_search),'') = ''
      or i.invoice_number ilike '%' || trim(p_search) || '%'
      or c.name ilike '%' || trim(p_search) || '%'
      or c.mobile ilike '%' || trim(p_search) || '%'
    )
    and (p_payment_status = 'all' or i.payment_status = p_payment_status)
    and (p_status = 'all' or i.status = p_status)
    and (p_date_from is null or i.invoice_date >= p_date_from::timestamptz)
    and (p_date_to is null or i.invoice_date < (p_date_to + 1)::timestamptz)
  order by i.invoice_date desc, i.created_at desc
  offset greatest(p_offset,0)
  limit least(greatest(p_limit,1),100);
end;
$$;

grant execute on function public.billnivo_invoice_delivery_list(uuid,text,text,text,date,date,integer,integer) to authenticated;

-- Public invoice access is available only through an unguessable, expiring token.
-- The token itself is never stored; only SHA-256(token) is persisted.
create or replace function public.billnivo_public_shared_invoice(
  p_invoice_id uuid,
  p_token text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_delivery public.invoice_deliveries%rowtype;
  v_invoice public.invoices%rowtype;
  v_result jsonb;
begin
  if coalesce(length(p_token),0) < 32 then
    return null;
  end if;

  select d.* into v_delivery
  from public.invoice_deliveries d
  where d.invoice_id = p_invoice_id
    and d.share_token_hash = encode(digest(p_token, 'sha256'), 'hex')
    and d.share_expires_at > now()
    and d.status in ('processing','sent','delivered')
  order by d.created_at desc
  limit 1;

  if not found then
    return null;
  end if;

  select i.* into v_invoice
  from public.invoices i
  where i.id = p_invoice_id
    and i.shop_id = v_delivery.shop_id
    and i.status <> 'cancelled';

  if not found then
    return null;
  end if;

  select jsonb_build_object(
    'expiresAt', v_delivery.share_expires_at,
    'invoice', jsonb_build_object(
      'id', v_invoice.id,
      'shop_id', v_invoice.shop_id,
      'branch_id', v_invoice.branch_id,
      'customer_id', v_invoice.customer_id,
      'invoice_number', v_invoice.invoice_number,
      'invoice_date', v_invoice.invoice_date,
      'subtotal', v_invoice.subtotal,
      'item_discount', v_invoice.item_discount,
      'invoice_discount', v_invoice.invoice_discount,
      'tax_amount', v_invoice.tax_amount,
      'round_off', v_invoice.round_off,
      'total_amount', v_invoice.total_amount,
      'paid_amount', v_invoice.paid_amount,
      'due_amount', v_invoice.due_amount,
      'payment_status', v_invoice.payment_status,
      'status', v_invoice.status,
      'notes', v_invoice.notes,
      'created_by', null,
      'created_at', v_invoice.created_at,
      'updated_at', v_invoice.updated_at,
      'shop', (
        select jsonb_build_object(
          'name', s.name,
          'owner_name', s.owner_name,
          'mobile', s.mobile,
          'email', s.email,
          'gst_number', s.gst_number,
          'tax_number', s.tax_number,
          'address', s.address,
          'city', s.city,
          'state', s.state,
          'country', s.country,
          'postal_code', s.postal_code,
          'currency', s.currency,
          'logo_url', s.logo_url
        ) from public.shops s where s.id = v_invoice.shop_id
      ),
      'branch', (
        select case when b.id is null then null else jsonb_build_object(
          'name', b.name,
          'code', b.code,
          'mobile', b.mobile,
          'email', b.email,
          'address', b.address,
          'city', b.city,
          'state', b.state,
          'postal_code', b.postal_code
        ) end from public.branches b where b.id = v_invoice.branch_id
      ),
      'customer', (
        select case when c.id is null then null else jsonb_build_object(
          'name', c.name,
          'mobile', c.mobile,
          'email', c.email,
          'gst_number', c.gst_number,
          'tax_number', c.tax_number,
          'address', c.address
        ) end from public.customers c where c.id = v_invoice.customer_id
      ),
      'cashier', null,
      'items', coalesce((
        select jsonb_agg(jsonb_build_object(
          'id', ii.id,
          'product_id', ii.product_id,
          'product_name', ii.product_name,
          'sku', ii.sku,
          'quantity', ii.quantity,
          'cost_price', 0,
          'selling_price', ii.selling_price,
          'discount_amount', ii.discount_amount,
          'tax_rate', ii.tax_rate,
          'tax_amount', ii.tax_amount,
          'line_total', ii.line_total
        ) order by ii.created_at, ii.id)
        from public.invoice_items ii where ii.invoice_id = v_invoice.id
      ), '[]'::jsonb),
      'payments', coalesce((
        select jsonb_agg(jsonb_build_object(
          'id', p.id,
          'payment_number', p.payment_number,
          'payment_method', p.payment_method,
          'amount', p.amount,
          'reference_number', p.reference_number,
          'status', p.status,
          'payment_date', p.payment_date
        ) order by p.payment_date, p.id)
        from public.payments p where p.invoice_id = v_invoice.id
      ), '[]'::jsonb),
      'deliveries', '[]'::jsonb
    )
  ) into v_result;

  return v_result;
end;
$$;

grant execute on function public.billnivo_public_shared_invoice(uuid,text) to anon, authenticated;
