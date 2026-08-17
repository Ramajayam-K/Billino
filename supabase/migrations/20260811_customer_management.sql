-- ============================================================
-- BILLNIVO - Customer Management
-- Uses existing customers, invoices, payments and shop_users.
-- No duplicate customer ledger/dashboard tables are created.
-- ============================================================

create or replace function public.billnivo_has_shop_role(
  p_shop_id uuid,
  p_roles text[]
)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.shop_users su
    where su.user_id = auth.uid()
      and su.shop_id = p_shop_id
      and su.is_active = true
      and su.role = any(p_roles)
  );
$$;

revoke all on function public.billnivo_has_shop_role(uuid, text[]) from public;
grant execute on function public.billnivo_has_shop_role(uuid, text[]) to authenticated;

-- Duplicate warnings need database-level race protection.
-- If these indexes fail on an existing database, first resolve duplicate
-- non-empty mobile/email values within the same shop, then re-run migration.
create unique index if not exists customers_shop_mobile_unique
on public.customers(shop_id, mobile)
where mobile is not null and btrim(mobile) <> '';

create unique index if not exists customers_shop_email_unique
on public.customers(shop_id, lower(email))
where email is not null and btrim(email) <> '';

create index if not exists customers_shop_active_name_idx
on public.customers(shop_id, is_active, name);

create index if not exists invoices_shop_customer_date_idx
on public.invoices(shop_id, customer_id, invoice_date desc);

create index if not exists payments_shop_customer_date_idx
on public.payments(shop_id, customer_id, payment_date desc);

alter table public.customers enable row level security;
alter table public.invoices enable row level security;
alter table public.payments enable row level security;

-- Customers: all active staff can read. Owner/admin/manager/cashier may create/edit.
drop policy if exists billnivo_customers_select on public.customers;
create policy billnivo_customers_select on public.customers
for select to authenticated
using (public.billnivo_has_shop_role(shop_id, array['owner','admin','manager','cashier','inventory','accountant']));

drop policy if exists billnivo_customers_insert on public.customers;
create policy billnivo_customers_insert on public.customers
for insert to authenticated
with check (public.billnivo_has_shop_role(shop_id, array['owner','admin','manager','cashier']));

drop policy if exists billnivo_customers_update on public.customers;
create policy billnivo_customers_update on public.customers
for update to authenticated
using (public.billnivo_has_shop_role(shop_id, array['owner','admin','manager','cashier']))
with check (public.billnivo_has_shop_role(shop_id, array['owner','admin','manager','cashier']));

-- No normal customer hard-delete policy is granted. Archive with is_active=false.

-- Customer profile needs invoice/payment reads for the same tenant.
drop policy if exists billnivo_invoices_customer_select on public.invoices;
create policy billnivo_invoices_customer_select on public.invoices
for select to authenticated
using (public.billnivo_has_shop_role(shop_id, array['owner','admin','manager','cashier','inventory','accountant']));

drop policy if exists billnivo_payments_customer_select on public.payments;
create policy billnivo_payments_customer_select on public.payments
for select to authenticated
using (public.billnivo_has_shop_role(shop_id, array['owner','admin','manager','cashier','inventory','accountant']));

-- ------------------------------------------------------------
-- Customer list + aggregate values, paged in PostgreSQL.
-- ------------------------------------------------------------
create or replace function public.billnivo_customer_list(
  p_shop_id uuid,
  p_search text default null,
  p_status text default 'all',
  p_sort text default 'name_asc',
  p_offset integer default 0,
  p_limit integer default 20
)
returns table (
  id uuid,
  name varchar,
  mobile varchar,
  email varchar,
  opening_balance numeric,
  credit_limit numeric,
  is_active boolean,
  total_purchases numeric,
  total_paid numeric,
  outstanding numeric,
  last_purchase timestamptz,
  invoice_count bigint,
  total_count bigint
)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
begin
  if not public.billnivo_has_shop_role(p_shop_id, array['owner','admin','manager','cashier','inventory','accountant']) then
    raise exception 'permission denied' using errcode = '42501';
  end if;

  return query
  with invoice_totals as (
    select i.customer_id,
      coalesce(sum(i.total_amount) filter (where i.status <> 'cancelled'), 0)::numeric as purchases,
      max(i.invoice_date) filter (where i.status <> 'cancelled') as last_purchase,
      count(*) filter (where i.status <> 'cancelled') as invoices
    from public.invoices i
    where i.shop_id = p_shop_id and i.customer_id is not null
    group by i.customer_id
  ),
  payment_totals as (
    select p.customer_id,
      coalesce(sum(p.amount) filter (where p.status = 'completed'), 0)::numeric as paid
    from public.payments p
    where p.shop_id = p_shop_id and p.customer_id is not null
    group by p.customer_id
  ),
  filtered as (
    select c.id, c.name, c.mobile, c.email, c.opening_balance, c.credit_limit, c.is_active, c.created_at,
      coalesce(i.purchases, 0)::numeric as purchases,
      coalesce(pay.paid, 0)::numeric as paid,
      (c.opening_balance + coalesce(i.purchases, 0) - coalesce(pay.paid, 0))::numeric as balance,
      i.last_purchase,
      coalesce(i.invoices, 0)::bigint as invoices
    from public.customers c
    left join invoice_totals i on i.customer_id = c.id
    left join payment_totals pay on pay.customer_id = c.id
    where c.shop_id = p_shop_id
      and (
        p_status = 'all'
        or (p_status = 'active' and c.is_active)
        or (p_status = 'inactive' and not c.is_active)
        or (p_status = 'with_due' and (c.opening_balance + coalesce(i.purchases,0) - coalesce(pay.paid,0)) > 0)
      )
      and (
        p_search is null or p_search = ''
        or c.name ilike '%' || p_search || '%'
        or coalesce(c.mobile,'') ilike '%' || p_search || '%'
        or coalesce(c.email,'') ilike '%' || p_search || '%'
      )
  )
  select f.id, f.name, f.mobile, f.email, f.opening_balance, f.credit_limit, f.is_active,
    f.purchases, f.paid, f.balance, f.last_purchase, f.invoices,
    count(*) over()::bigint
  from filtered f
  order by
    case when p_sort = 'name_asc' then lower(f.name) end asc,
    case when p_sort = 'newest' then f.created_at end desc,
    case when p_sort = 'outstanding_desc' then f.balance end desc,
    case when p_sort = 'last_purchase_desc' then f.last_purchase end desc nulls last,
    lower(f.name) asc
  offset greatest(p_offset, 0)
  limit least(greatest(p_limit, 1), 5000);
end;
$$;

revoke all on function public.billnivo_customer_list(uuid,text,text,text,integer,integer) from public;
grant execute on function public.billnivo_customer_list(uuid,text,text,text,integer,integer) to authenticated;

-- ------------------------------------------------------------
-- Customer dashboard stats.
-- ------------------------------------------------------------
create or replace function public.billnivo_customer_stats(p_shop_id uuid)
returns table (
  total_customers bigint,
  active_customers bigint,
  total_receivable numeric,
  new_this_month bigint
)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
begin
  if not public.billnivo_has_shop_role(p_shop_id, array['owner','admin','manager','cashier','inventory','accountant']) then
    raise exception 'permission denied' using errcode = '42501';
  end if;

  return query
  with invoice_totals as (
    select customer_id, coalesce(sum(total_amount) filter (where status <> 'cancelled'),0)::numeric total
    from public.invoices where shop_id = p_shop_id and customer_id is not null group by customer_id
  ), payment_totals as (
    select customer_id, coalesce(sum(amount) filter (where status = 'completed'),0)::numeric total
    from public.payments where shop_id = p_shop_id and customer_id is not null group by customer_id
  ), balances as (
    select c.id, c.is_active, c.created_at,
      greatest(c.opening_balance + coalesce(i.total,0) - coalesce(p.total,0), 0)::numeric balance
    from public.customers c
    left join invoice_totals i on i.customer_id = c.id
    left join payment_totals p on p.customer_id = c.id
    where c.shop_id = p_shop_id
  )
  select count(*)::bigint,
    count(*) filter (where is_active)::bigint,
    coalesce(sum(balance),0)::numeric,
    count(*) filter (where created_at >= date_trunc('month', now()))::bigint
  from balances;
end;
$$;

revoke all on function public.billnivo_customer_stats(uuid) from public;
grant execute on function public.billnivo_customer_stats(uuid) to authenticated;

-- ------------------------------------------------------------
-- Customer profile aggregate.
-- ------------------------------------------------------------
create or replace function public.billnivo_customer_profile(p_shop_id uuid, p_customer_id uuid)
returns table (
  id uuid, name varchar, mobile varchar, email varchar, gst_number varchar, tax_number varchar,
  address text, opening_balance numeric, credit_limit numeric, notes text, is_active boolean,
  created_at timestamptz, updated_at timestamptz,
  total_purchases numeric, total_paid numeric, outstanding numeric, invoice_count bigint, last_purchase timestamptz
)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
begin
  if not public.billnivo_has_shop_role(p_shop_id, array['owner','admin','manager','cashier','inventory','accountant']) then
    raise exception 'permission denied' using errcode = '42501';
  end if;

  return query
  select c.id,c.name,c.mobile,c.email,c.gst_number,c.tax_number,c.address,c.opening_balance,c.credit_limit,c.notes,c.is_active,c.created_at,c.updated_at,
    coalesce((select sum(i.total_amount) from public.invoices i where i.shop_id=p_shop_id and i.customer_id=c.id and i.status<>'cancelled'),0)::numeric,
    coalesce((select sum(p.amount) from public.payments p where p.shop_id=p_shop_id and p.customer_id=c.id and p.status='completed'),0)::numeric,
    (c.opening_balance
      + coalesce((select sum(i.total_amount) from public.invoices i where i.shop_id=p_shop_id and i.customer_id=c.id and i.status<>'cancelled'),0)
      - coalesce((select sum(p.amount) from public.payments p where p.shop_id=p_shop_id and p.customer_id=c.id and p.status='completed'),0))::numeric,
    (select count(*) from public.invoices i where i.shop_id=p_shop_id and i.customer_id=c.id and i.status<>'cancelled')::bigint,
    (select max(i.invoice_date) from public.invoices i where i.shop_id=p_shop_id and i.customer_id=c.id and i.status<>'cancelled')
  from public.customers c
  where c.shop_id=p_shop_id and c.id=p_customer_id;
end;
$$;

revoke all on function public.billnivo_customer_profile(uuid,uuid) from public;
grant execute on function public.billnivo_customer_profile(uuid,uuid) to authenticated;

-- ------------------------------------------------------------
-- Ledger derived from existing business tables.
-- Debit = opening/invoice. Credit = completed customer payment.
-- ------------------------------------------------------------
create or replace function public.billnivo_customer_ledger(p_shop_id uuid, p_customer_id uuid)
returns table (
  entry_date timestamptz,
  transaction text,
  reference text,
  debit numeric,
  credit numeric,
  balance numeric,
  source_id uuid
)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
begin
  if not public.billnivo_has_shop_role(p_shop_id, array['owner','admin','manager','cashier','inventory','accountant']) then
    raise exception 'permission denied' using errcode = '42501';
  end if;

  return query
  with customer_row as (
    select c.created_at, c.opening_balance from public.customers c where c.shop_id=p_shop_id and c.id=p_customer_id
  ), entries as (
    select cr.created_at as dt, 'Opening Balance'::text as tx, null::text as ref,
      cr.opening_balance::numeric as dr, 0::numeric as cr_amount, null::uuid as sid, 0 as ord
    from customer_row cr where cr.opening_balance <> 0
    union all
    select i.invoice_date, 'Invoice'::text, i.invoice_number::text,
      i.total_amount::numeric, 0::numeric, i.id, 1
    from public.invoices i where i.shop_id=p_shop_id and i.customer_id=p_customer_id and i.status<>'cancelled'
    union all
    select p.payment_date, 'Payment'::text, coalesce(p.payment_number,p.reference_number,'Payment')::text,
      0::numeric, p.amount::numeric, p.id, 2
    from public.payments p where p.shop_id=p_shop_id and p.customer_id=p_customer_id and p.status='completed'
  ), running as (
    select e.*, sum(e.dr - e.cr_amount) over(order by e.dt, e.ord, e.sid nulls first rows unbounded preceding)::numeric as bal
    from entries e
  )
  select r.dt,r.tx,r.ref,r.dr,r.cr_amount,r.bal,r.sid from running r order by r.dt desc, r.ord desc, r.sid desc nulls last;
end;
$$;

revoke all on function public.billnivo_customer_ledger(uuid,uuid) from public;
grant execute on function public.billnivo_customer_ledger(uuid,uuid) to authenticated;

-- ------------------------------------------------------------
-- Atomic customer payment.
-- The function resolves branch from authenticated shop_users; browser input
-- never controls shop or branch authority.
-- ------------------------------------------------------------
create or replace function public.billnivo_receive_customer_payment(
  p_shop_id uuid,
  p_customer_id uuid,
  p_invoice_id uuid default null,
  p_amount numeric default 0,
  p_payment_date date default current_date,
  p_payment_method text default 'cash',
  p_reference_number text default null,
  p_notes text default null
)
returns table (payment_id uuid, payment_number text)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_branch_id uuid;
  v_role text;
  v_customer public.customers%rowtype;
  v_invoice public.invoices%rowtype;
  v_outstanding numeric;
  v_payment_id uuid;
  v_payment_number text;
begin
  select su.branch_id, su.role into v_branch_id, v_role
  from public.shop_users su
  where su.user_id=v_user_id and su.shop_id=p_shop_id and su.is_active=true
  limit 1;

  if v_role is null or v_role <> all(array['owner','admin','manager','cashier','accountant']) then
    raise exception 'permission denied' using errcode='42501';
  end if;
  if p_amount <= 0 then raise exception 'payment amount must be greater than zero'; end if;
  if p_payment_method <> all(array['cash','upi','card','bank','credit','wallet']) then raise exception 'invalid payment method'; end if;

  select * into v_customer from public.customers c where c.id=p_customer_id and c.shop_id=p_shop_id for update;
  if not found then raise exception 'customer not found'; end if;
  if not v_customer.is_active then raise exception 'inactive customer'; end if;

  select (v_customer.opening_balance
    + coalesce((select sum(i.total_amount) from public.invoices i where i.shop_id=p_shop_id and i.customer_id=p_customer_id and i.status<>'cancelled'),0)
    - coalesce((select sum(p.amount) from public.payments p where p.shop_id=p_shop_id and p.customer_id=p_customer_id and p.status='completed'),0))
  into v_outstanding;

  if p_amount > v_outstanding then raise exception 'payment exceeds outstanding'; end if;

  if p_invoice_id is not null then
    select * into v_invoice from public.invoices i
    where i.id=p_invoice_id and i.shop_id=p_shop_id and i.customer_id=p_customer_id and i.status<>'cancelled'
    for update;
    if not found then raise exception 'invoice not found'; end if;
    if p_amount > v_invoice.due_amount then raise exception 'invoice payment exceeds due'; end if;

    update public.invoices
    set paid_amount = paid_amount + p_amount,
        due_amount = greatest(due_amount - p_amount, 0),
        payment_status = case when greatest(due_amount - p_amount, 0)=0 then 'paid' else 'partial' end,
        updated_at = now()
    where id=v_invoice.id;
  end if;

  v_payment_number := 'PAY-' || to_char(clock_timestamp(),'YYYYMMDDHH24MISSMS');
  insert into public.payments(shop_id,branch_id,invoice_id,customer_id,payment_number,payment_method,amount,reference_number,status,notes,payment_date,created_by)
  values(p_shop_id,v_branch_id,p_invoice_id,p_customer_id,v_payment_number,p_payment_method,p_amount,nullif(btrim(p_reference_number),''),'completed',nullif(btrim(p_notes),''),p_payment_date::timestamptz,v_user_id)
  returning id into v_payment_id;

  return query select v_payment_id, v_payment_number;
end;
$$;

revoke all on function public.billnivo_receive_customer_payment(uuid,uuid,uuid,numeric,date,text,text,text) from public;
grant execute on function public.billnivo_receive_customer_payment(uuid,uuid,uuid,numeric,date,text,text,text) to authenticated;
