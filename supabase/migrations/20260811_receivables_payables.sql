-- BILLNIVO Receivables & Payables Management
-- This migration reuses customers/invoices/payments and suppliers/purchases/supplier_payments.
-- It adds the missing invoice due date and a purpose discriminator for reminder history.

alter table public.invoices add column if not exists due_date date;
update public.invoices set due_date = invoice_date::date where due_date is null and status = 'completed';
alter table public.invoices alter column due_date set default current_date;

alter table public.invoice_deliveries add column if not exists purpose varchar(30) not null default 'invoice';
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'invoice_deliveries_purpose_check') then
    alter table public.invoice_deliveries add constraint invoice_deliveries_purpose_check check (purpose in ('invoice','payment_reminder'));
  end if;
end $$;

create index if not exists invoices_shop_due_date_idx on public.invoices(shop_id, due_date, customer_id) where status='completed' and due_amount>0;
create index if not exists purchases_shop_due_date_idx on public.purchases(shop_id, due_date, supplier_id) where status<>'cancelled' and due_amount>0;
create index if not exists invoice_deliveries_shop_purpose_idx on public.invoice_deliveries(shop_id, purpose, created_at desc);

-- Existing RLS remains the final table-level boundary. These functions also verify auth.uid() membership.

create or replace function public.billnivo_due_stats(p_shop_id uuid)
returns table(
  customer_due numeric,
  overdue_customer_due numeric,
  customer_overdue_count bigint,
  supplier_payable numeric,
  overdue_supplier_payable numeric,
  supplier_overdue_count bigint
)
language plpgsql stable security definer set search_path=public,pg_temp as $$
begin
  if not public.billnivo_has_shop_role(p_shop_id,array['owner','admin','manager','cashier','accountant']) then
    raise exception 'permission denied' using errcode='42501';
  end if;
  return query
  with customer_balances as (
    select c.id,
      greatest(c.opening_balance
        + coalesce((select sum(i.due_amount) from public.invoices i where i.shop_id=p_shop_id and i.customer_id=c.id and i.status='completed'),0)
        - coalesce((select sum(p.amount) from public.payments p where p.shop_id=p_shop_id and p.customer_id=c.id and p.invoice_id is null and p.status='completed'),0),0) as total_due,
      coalesce((select sum(i.due_amount) from public.invoices i where i.shop_id=p_shop_id and i.customer_id=c.id and i.status='completed' and i.due_amount>0 and i.due_date<current_date),0) as overdue
    from public.customers c where c.shop_id=p_shop_id and c.is_active=true
  ), supplier_balances as (
    select s.id,
      greatest(s.opening_balance
        + coalesce((select sum(pu.due_amount) from public.purchases pu where pu.shop_id=p_shop_id and pu.supplier_id=s.id and pu.status<>'cancelled'),0)
        - coalesce((select sum(sp.amount) from public.supplier_payments sp where sp.shop_id=p_shop_id and sp.supplier_id=s.id and sp.purchase_id is null),0),0) as total_due,
      coalesce((select sum(pu.due_amount) from public.purchases pu where pu.shop_id=p_shop_id and pu.supplier_id=s.id and pu.status<>'cancelled' and pu.due_amount>0 and pu.due_date<current_date),0) as overdue
    from public.suppliers s where s.shop_id=p_shop_id and s.is_active=true
  )
  select
    coalesce((select sum(total_due) from customer_balances),0),
    coalesce((select sum(overdue) from customer_balances),0),
    coalesce((select count(*) from customer_balances where overdue>0),0),
    coalesce((select sum(total_due) from supplier_balances),0),
    coalesce((select sum(overdue) from supplier_balances),0),
    coalesce((select count(*) from supplier_balances where overdue>0),0);
end $$;

create or replace function public.billnivo_customer_due_list(
  p_shop_id uuid,p_search text default null,p_status text default 'all',p_date_from date default null,p_date_to date default null,p_offset integer default 0,p_limit integer default 20
) returns table(
  customer_id uuid,customer_name varchar,mobile varchar,total_due numeric,overdue_amount numeric,oldest_due date,last_payment timestamptz,status text,total_count bigint
) language plpgsql stable security definer set search_path=public,pg_temp as $$
begin
  if not public.billnivo_has_shop_role(p_shop_id,array['owner','admin','manager','cashier','accountant']) then raise exception 'permission denied' using errcode='42501'; end if;
  return query
  with base as (
    select c.id,c.name,c.mobile,
      greatest(c.opening_balance + coalesce(inv.total_due,0) - coalesce(unalloc.unallocated_paid,0),0) as due,
      coalesce(inv.overdue,0) as overdue,
      inv.oldest,
      pay.last_pay,
      coalesce(inv.has_due_soon,false) as has_due_soon,
      coalesce(inv.has_partial,false) as has_partial
    from public.customers c
    left join lateral (
      select
        sum(i.due_amount) as total_due,
        sum(i.due_amount) filter(where i.due_amount>0 and i.due_date<current_date) as overdue,
        min(i.due_date) filter(where i.due_amount>0) as oldest,
        bool_or(i.due_amount>0 and i.due_date between current_date and current_date+7) as has_due_soon,
        bool_or(i.due_amount>0 and i.paid_amount>0) as has_partial
      from public.invoices i
      where i.shop_id=p_shop_id and i.customer_id=c.id and i.status='completed'
        and (p_date_from is null or i.due_date>=p_date_from)
        and (p_date_to is null or i.due_date<=p_date_to)
    ) inv on true
    left join lateral (
      select sum(px.amount) as unallocated_paid from public.payments px
      where px.shop_id=p_shop_id and px.customer_id=c.id and px.invoice_id is null and px.status='completed'
    ) unalloc on true
    left join lateral (
      select max(pm.payment_date) as last_pay from public.payments pm
      where pm.shop_id=p_shop_id and pm.customer_id=c.id and pm.status='completed'
    ) pay on true
    where c.shop_id=p_shop_id and c.is_active=true
      and (p_search is null or c.name ilike '%'||p_search||'%' or c.mobile ilike '%'||p_search||'%' or c.email ilike '%'||p_search||'%')
  ), classified as (
    select *, case when due<=0 then 'paid' when overdue>0 then 'overdue' when has_due_soon then 'due_soon' when has_partial then 'partial' else 'due' end::text as due_status from base
  )
  select id,name,mobile,due,overdue,oldest,last_pay,due_status,count(*) over()
  from classified where (due>0 or p_status='paid') and (p_status='all' or due_status=p_status)
  order by case due_status when 'overdue' then 1 when 'due_soon' then 2 when 'partial' then 3 else 4 end, oldest nulls last, name
  offset greatest(p_offset,0) limit least(greatest(p_limit,1),5000);
end $$;

create or replace function public.billnivo_supplier_due_list(
  p_shop_id uuid,p_search text default null,p_status text default 'all',p_date_from date default null,p_date_to date default null,p_offset integer default 0,p_limit integer default 20
) returns table(
  supplier_id uuid,supplier_name varchar,mobile varchar,total_payable numeric,overdue_amount numeric,oldest_due date,last_payment timestamptz,status text,total_count bigint
) language plpgsql stable security definer set search_path=public,pg_temp as $$
begin
  if not public.billnivo_has_shop_role(p_shop_id,array['owner','admin','manager','cashier','accountant']) then raise exception 'permission denied' using errcode='42501'; end if;
  return query
  with base as (
    select s.id,s.name,s.mobile,
      greatest(s.opening_balance + coalesce(pur.total_due,0) - coalesce(unalloc.unallocated_paid,0),0) as due,
      coalesce(pur.overdue,0) as overdue,
      pur.oldest,
      pay.last_pay,
      coalesce(pur.has_due_soon,false) as has_due_soon,
      coalesce(pur.has_partial,false) as has_partial
    from public.suppliers s
    left join lateral (
      select
        sum(pu.due_amount) as total_due,
        sum(pu.due_amount) filter(where pu.due_amount>0 and pu.due_date<current_date) as overdue,
        min(pu.due_date) filter(where pu.due_amount>0) as oldest,
        bool_or(pu.due_amount>0 and pu.due_date between current_date and current_date+7) as has_due_soon,
        bool_or(pu.due_amount>0 and pu.paid_amount>0) as has_partial
      from public.purchases pu
      where pu.shop_id=p_shop_id and pu.supplier_id=s.id and pu.status<>'cancelled'
        and (p_date_from is null or pu.due_date>=p_date_from)
        and (p_date_to is null or pu.due_date<=p_date_to)
    ) pur on true
    left join lateral (
      select sum(spx.amount) as unallocated_paid from public.supplier_payments spx
      where spx.shop_id=p_shop_id and spx.supplier_id=s.id and spx.purchase_id is null
    ) unalloc on true
    left join lateral (
      select max(sp.payment_date) as last_pay from public.supplier_payments sp
      where sp.shop_id=p_shop_id and sp.supplier_id=s.id
    ) pay on true
    where s.shop_id=p_shop_id and s.is_active=true
      and (p_search is null or s.name ilike '%'||p_search||'%' or s.mobile ilike '%'||p_search||'%' or s.email ilike '%'||p_search||'%')
  ), classified as (
    select *, case when due<=0 then 'paid' when overdue>0 then 'overdue' when has_due_soon then 'due_soon' when has_partial then 'partial' else 'due' end::text as due_status from base
  )
  select id,name,mobile,due,overdue,oldest,last_pay,due_status,count(*) over()
  from classified where (due>0 or p_status='paid') and (p_status='all' or due_status=p_status)
  order by case due_status when 'overdue' then 1 when 'due_soon' then 2 when 'partial' then 3 else 4 end, oldest nulls last, name
  offset greatest(p_offset,0) limit least(greatest(p_limit,1),5000);
end $$;

create or replace function public.billnivo_customer_due_detail(p_shop_id uuid,p_customer_id uuid)
returns table(id uuid,name varchar,mobile varchar,email varchar,opening_balance numeric,credit_limit numeric,total_due numeric,overdue_amount numeric,last_payment timestamptz)
language plpgsql stable security definer set search_path=public,pg_temp as $$
begin
 if not public.billnivo_has_shop_role(p_shop_id,array['owner','admin','manager','cashier','accountant']) then raise exception 'permission denied' using errcode='42501'; end if;
 return query select c.id,c.name,c.mobile,c.email,c.opening_balance,c.credit_limit,
  greatest(c.opening_balance+coalesce((select sum(i.due_amount) from public.invoices i where i.shop_id=p_shop_id and i.customer_id=c.id and i.status='completed'),0)-coalesce((select sum(p.amount) from public.payments p where p.shop_id=p_shop_id and p.customer_id=c.id and p.invoice_id is null and p.status='completed'),0),0),
  coalesce((select sum(i.due_amount) from public.invoices i where i.shop_id=p_shop_id and i.customer_id=c.id and i.status='completed' and i.due_amount>0 and i.due_date<current_date),0),
  (select max(p.payment_date) from public.payments p where p.shop_id=p_shop_id and p.customer_id=c.id and p.status='completed')
 from public.customers c where c.shop_id=p_shop_id and c.id=p_customer_id;
end $$;

create or replace function public.billnivo_supplier_due_detail(p_shop_id uuid,p_supplier_id uuid)
returns table(id uuid,name varchar,mobile varchar,email varchar,opening_balance numeric,total_payable numeric,overdue_amount numeric,last_payment timestamptz)
language plpgsql stable security definer set search_path=public,pg_temp as $$
begin
 if not public.billnivo_has_shop_role(p_shop_id,array['owner','admin','manager','cashier','accountant']) then raise exception 'permission denied' using errcode='42501'; end if;
 return query select s.id,s.name,s.mobile,s.email,s.opening_balance,
  greatest(s.opening_balance+coalesce((select sum(pu.due_amount) from public.purchases pu where pu.shop_id=p_shop_id and pu.supplier_id=s.id and pu.status<>'cancelled'),0)-coalesce((select sum(sp.amount) from public.supplier_payments sp where sp.shop_id=p_shop_id and sp.supplier_id=s.id and sp.purchase_id is null),0),0),
  coalesce((select sum(pu.due_amount) from public.purchases pu where pu.shop_id=p_shop_id and pu.supplier_id=s.id and pu.status<>'cancelled' and pu.due_amount>0 and pu.due_date<current_date),0),
  (select max(sp.payment_date) from public.supplier_payments sp where sp.shop_id=p_shop_id and sp.supplier_id=s.id)
 from public.suppliers s where s.shop_id=p_shop_id and s.id=p_supplier_id;
end $$;

create or replace function public.billnivo_customer_due_ledger(p_shop_id uuid,p_customer_id uuid)
returns table(occurred_at timestamptz,transaction_type text,reference text,debit numeric,credit numeric,balance numeric,notes text)
language plpgsql stable security definer set search_path=public,pg_temp as $$
begin
 if not public.billnivo_has_shop_role(p_shop_id,array['owner','admin','manager','cashier','accountant']) then raise exception 'permission denied' using errcode='42501'; end if;
 return query
 with raw as (
  select c.created_at as at,'Opening Balance'::text as typ,'OPEN'::text as ref,c.opening_balance::numeric as dr,0::numeric as cr,'Opening balance'::text as nt,1 as seq from public.customers c where c.shop_id=p_shop_id and c.id=p_customer_id and c.opening_balance<>0
  union all
  select i.invoice_date,'Invoice',i.invoice_number::text,i.total_amount,0::numeric,i.notes,2 from public.invoices i where i.shop_id=p_shop_id and i.customer_id=p_customer_id and i.status='completed'
  union all
  select p.payment_date,'Payment Received',coalesce(p.payment_number,p.reference_number,'PAY')::text,0::numeric,p.amount,p.notes,3 from public.payments p where p.shop_id=p_shop_id and p.customer_id=p_customer_id and p.status='completed'
 )
 select at,typ,ref,dr,cr,sum(dr-cr) over(order by at,seq,ref rows unbounded preceding),nt from raw order by at,seq,ref;
end $$;

create or replace function public.billnivo_supplier_due_ledger(p_shop_id uuid,p_supplier_id uuid)
returns table(occurred_at timestamptz,transaction_type text,reference text,debit numeric,credit numeric,balance numeric,notes text)
language plpgsql stable security definer set search_path=public,pg_temp as $$
begin
 if not public.billnivo_has_shop_role(p_shop_id,array['owner','admin','manager','cashier','accountant']) then raise exception 'permission denied' using errcode='42501'; end if;
 return query
 with raw as (
  select s.created_at as at,'Opening Balance'::text as typ,'OPEN'::text as ref,s.opening_balance::numeric as dr,0::numeric as cr,'Opening balance'::text as nt,1 as seq from public.suppliers s where s.shop_id=p_shop_id and s.id=p_supplier_id and s.opening_balance<>0
  union all
  select pu.purchase_date::timestamptz,'Purchase',pu.purchase_number::text,pu.total_amount,0::numeric,pu.notes,2 from public.purchases pu where pu.shop_id=p_shop_id and pu.supplier_id=p_supplier_id and pu.status<>'cancelled'
  union all
  select sp.payment_date,'Supplier Payment',coalesce(sp.reference_number,'PAY')::text,0::numeric,sp.amount,sp.notes,3 from public.supplier_payments sp where sp.shop_id=p_shop_id and sp.supplier_id=p_supplier_id
 )
 select at,typ,ref,dr,cr,sum(dr-cr) over(order by at,seq,ref rows unbounded preceding),nt from raw order by at,seq,ref;
end $$;

create or replace function public.billnivo_customer_reminder_history(p_shop_id uuid,p_customer_id uuid)
returns table(id uuid,created_at timestamptz,delivery_type varchar,recipient varchar,message text,status varchar,invoice_id uuid,invoice_number varchar,error_message text)
language plpgsql stable security definer set search_path=public,pg_temp as $$
begin
 if not public.billnivo_has_shop_role(p_shop_id,array['owner','admin','manager','cashier','accountant']) then raise exception 'permission denied' using errcode='42501'; end if;
 return query select d.id,d.created_at,d.delivery_type,d.recipient,d.message,d.status,i.id,i.invoice_number,d.error_message
 from public.invoice_deliveries d join public.invoices i on i.id=d.invoice_id and i.shop_id=d.shop_id
 where d.shop_id=p_shop_id and i.customer_id=p_customer_id and d.purpose='payment_reminder'
 order by d.created_at desc limit 100;
end $$;

revoke all on function public.billnivo_due_stats(uuid) from public;
revoke all on function public.billnivo_customer_due_list(uuid,text,text,date,date,integer,integer) from public;
revoke all on function public.billnivo_supplier_due_list(uuid,text,text,date,date,integer,integer) from public;
revoke all on function public.billnivo_customer_due_detail(uuid,uuid) from public;
revoke all on function public.billnivo_supplier_due_detail(uuid,uuid) from public;
revoke all on function public.billnivo_customer_due_ledger(uuid,uuid) from public;
revoke all on function public.billnivo_supplier_due_ledger(uuid,uuid) from public;
revoke all on function public.billnivo_customer_reminder_history(uuid,uuid) from public;

grant execute on function public.billnivo_due_stats(uuid) to authenticated;
grant execute on function public.billnivo_customer_due_list(uuid,text,text,date,date,integer,integer) to authenticated;
grant execute on function public.billnivo_supplier_due_list(uuid,text,text,date,date,integer,integer) to authenticated;
grant execute on function public.billnivo_customer_due_detail(uuid,uuid) to authenticated;
grant execute on function public.billnivo_supplier_due_detail(uuid,uuid) to authenticated;
grant execute on function public.billnivo_customer_due_ledger(uuid,uuid) to authenticated;
grant execute on function public.billnivo_supplier_due_ledger(uuid,uuid) to authenticated;
grant execute on function public.billnivo_customer_reminder_history(uuid,uuid) to authenticated;
