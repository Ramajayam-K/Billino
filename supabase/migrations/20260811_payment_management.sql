-- BILLNIVO Payment Management
create index if not exists payments_shop_date_idx on public.payments(shop_id, payment_date desc);
create index if not exists payments_shop_customer_idx on public.payments(shop_id, customer_id, payment_date desc);
create index if not exists payments_shop_invoice_idx on public.payments(shop_id, invoice_id, payment_date desc);
create index if not exists payments_shop_number_idx on public.payments(shop_id, payment_number);
create index if not exists invoices_shop_customer_due_idx on public.invoices(shop_id, customer_id, due_amount) where status = 'completed';
create index if not exists customers_shop_name_idx on public.customers(shop_id, lower(name));

alter table public.payments enable row level security;
alter table public.invoices enable row level security;
alter table public.customers enable row level security;

drop policy if exists billnivo_payments_select on public.payments;
create policy billnivo_payments_select on public.payments for select to authenticated using (
  public.billnivo_has_shop_role(shop_id, array['owner','admin','manager','cashier','accountant'])
);
drop policy if exists billnivo_payments_insert on public.payments;
create policy billnivo_payments_insert on public.payments for insert to authenticated with check (
  public.billnivo_has_shop_role(shop_id, array['owner','admin','manager','cashier','accountant'])
);
drop policy if exists billnivo_payments_update on public.payments;
create policy billnivo_payments_update on public.payments for update to authenticated using (
  public.billnivo_has_shop_role(shop_id, array['owner','admin','manager'])
) with check (public.billnivo_has_shop_role(shop_id, array['owner','admin','manager']));

drop policy if exists billnivo_customers_payment_select on public.customers;
create policy billnivo_customers_payment_select on public.customers for select to authenticated using (
  public.billnivo_has_shop_role(shop_id, array['owner','admin','manager','cashier','accountant'])
);
drop policy if exists billnivo_invoices_payment_select on public.invoices;
create policy billnivo_invoices_payment_select on public.invoices for select to authenticated using (
  public.billnivo_has_shop_role(shop_id, array['owner','admin','manager','cashier','accountant'])
);

create or replace function public.billnivo_payment_list(
 p_shop_id uuid, p_search text default null, p_status text default 'all', p_method text default 'all',
 p_date_from date default null, p_date_to date default null, p_cashier_id uuid default null,
 p_offset integer default 0, p_limit integer default 20
) returns table(
 id uuid,payment_number varchar,payment_date timestamptz,payment_method varchar,amount numeric,reference_number varchar,status varchar,notes text,
 invoice_id uuid,invoice_number varchar,invoice_payment_status varchar,customer_id uuid,customer_name varchar,cashier_name varchar,display_status text,total_count bigint
) language plpgsql stable security definer set search_path=public,pg_temp as $$
begin
 if not public.billnivo_has_shop_role(p_shop_id,array['owner','admin','manager','cashier','accountant']) then raise exception 'permission denied' using errcode='42501'; end if;
 return query
 with q as (
  select p.id,p.payment_number,p.payment_date,p.payment_method,p.amount,p.reference_number,p.status,p.notes,p.invoice_id,i.invoice_number,i.payment_status as invoice_payment_status,p.customer_id,c.name as customer_name,su.full_name as cashier_name,
   case when p.status='failed' then 'failed' when p.status='refunded' then 'refunded' when p.status='pending' then 'pending' when i.payment_status='partial' then 'partial' else 'paid' end::text as display_status
  from public.payments p
  left join public.invoices i on i.id=p.invoice_id and i.shop_id=p.shop_id
  left join public.customers c on c.id=p.customer_id and c.shop_id=p.shop_id
  left join public.shop_users su on su.user_id=p.created_by and su.shop_id=p.shop_id
  where p.shop_id=p_shop_id
   and (p_search is null or p.payment_number ilike '%'||p_search||'%' or i.invoice_number ilike '%'||p_search||'%' or c.name ilike '%'||p_search||'%' or c.mobile ilike '%'||p_search||'%')
   and (p_method='all' or p.payment_method=p_method)
   and (p_date_from is null or p.payment_date::date>=p_date_from)
   and (p_date_to is null or p.payment_date::date<=p_date_to)
   and (p_cashier_id is null or p.created_by=p_cashier_id)
 ) select q.*,count(*) over() from q where p_status='all' or q.display_status=p_status order by q.payment_date desc offset greatest(p_offset,0) limit least(greatest(p_limit,1),100);
end $$;

create or replace function public.billnivo_payment_stats(p_shop_id uuid)
returns table(total_received numeric,cash_total numeric,upi_total numeric,card_total numeric,bank_total numeric,credit_outstanding numeric,payment_count bigint)
language plpgsql stable security definer set search_path=public,pg_temp as $$
begin
 if not public.billnivo_has_shop_role(p_shop_id,array['owner','admin','manager','cashier','accountant']) then raise exception 'permission denied' using errcode='42501'; end if;
 return query select
  coalesce(sum(p.amount) filter(where p.status='completed'),0),
  coalesce(sum(p.amount) filter(where p.status='completed' and p.payment_method='cash'),0),
  coalesce(sum(p.amount) filter(where p.status='completed' and p.payment_method='upi'),0),
  coalesce(sum(p.amount) filter(where p.status='completed' and p.payment_method='card'),0),
  coalesce(sum(p.amount) filter(where p.status='completed' and p.payment_method='bank'),0),
  coalesce((select sum(i.due_amount) from public.invoices i where i.shop_id=p_shop_id and i.status='completed' and i.due_amount>0),0),
  count(*) filter(where p.status='completed')
 from public.payments p where p.shop_id=p_shop_id;
end $$;

create or replace function public.billnivo_payment_customer_search(p_shop_id uuid,p_search text,p_limit integer default 15)
returns table(id uuid,name varchar,mobile varchar,email varchar,outstanding numeric)
language plpgsql stable security definer set search_path=public,pg_temp as $$
begin
 if not public.billnivo_has_shop_role(p_shop_id,array['owner','admin','manager','cashier','accountant']) then raise exception 'permission denied' using errcode='42501'; end if;
 return query select c.id,c.name,c.mobile,c.email,coalesce(sum(i.due_amount) filter(where i.status='completed'),0) outstanding
 from public.customers c left join public.invoices i on i.customer_id=c.id and i.shop_id=c.shop_id
 where c.shop_id=p_shop_id and c.is_active=true and (c.name ilike '%'||p_search||'%' or c.mobile ilike '%'||p_search||'%' or c.email ilike '%'||p_search||'%')
 group by c.id order by c.name limit least(greatest(p_limit,1),50);
end $$;

create or replace function public.billnivo_receive_payment(
 p_shop_id uuid,p_customer_id uuid,p_invoice_id uuid,p_payment_date timestamptz,p_payment_lines jsonb,p_notes text,p_idempotency_key uuid
) returns table(payment_id uuid,receipt_number text)
language plpgsql security definer set search_path=public,pg_temp as $$
declare v_user uuid:=auth.uid(); v_branch uuid; v_invoice public.invoices%rowtype; v_total numeric(14,2); v_receipt text; v_first uuid; v_line jsonb; v_method text; v_amount numeric(14,2); v_ref text; v_existing uuid;
begin
 if not public.billnivo_has_shop_role(p_shop_id,array['owner','admin','manager','cashier','accountant']) then raise exception 'permission denied' using errcode='42501'; end if;
 select branch_id into v_branch from public.shop_users where user_id=v_user and shop_id=p_shop_id and is_active=true limit 1;
 v_receipt := 'RCPT-'||upper(substr(replace(p_idempotency_key::text,'-',''),1,12));
 select id into v_existing from public.payments where shop_id=p_shop_id and payment_number=v_receipt limit 1;
 if v_existing is not null then return query select v_existing,v_receipt; return; end if;
 select * into v_invoice from public.invoices where id=p_invoice_id and shop_id=p_shop_id for update;
 if not found then raise exception 'invoice not found'; end if;
 if v_invoice.customer_id is distinct from p_customer_id then raise exception 'customer mismatch'; end if;
 if v_invoice.status<>'completed' or v_invoice.due_amount<=0 then raise exception 'invoice has no outstanding'; end if;
 if jsonb_typeof(p_payment_lines)<>'array' or jsonb_array_length(p_payment_lines)=0 then raise exception 'payment lines required'; end if;
 select coalesce(sum((x->>'amount')::numeric),0) into v_total from jsonb_array_elements(p_payment_lines) x;
 if v_total<=0 then raise exception 'payment amount invalid'; end if;
 if v_total>v_invoice.due_amount then raise exception 'payment exceeds invoice due'; end if;
 for v_line in select * from jsonb_array_elements(p_payment_lines) loop
  v_method:=v_line->>'method'; v_amount:=(v_line->>'amount')::numeric; v_ref:=nullif(btrim(v_line->>'reference_number'),'');
  if v_method not in ('cash','upi','card','bank','credit','wallet') or v_amount<=0 then raise exception 'invalid payment line'; end if;
  insert into public.payments(shop_id,branch_id,invoice_id,customer_id,payment_number,payment_method,amount,reference_number,status,notes,payment_date,created_by)
  values(p_shop_id,v_branch,p_invoice_id,p_customer_id,v_receipt,v_method,v_amount,v_ref,'completed',nullif(btrim(p_notes),''),p_payment_date,v_user) returning id into v_first;
 end loop;
 update public.invoices set paid_amount=paid_amount+v_total,due_amount=greatest(due_amount-v_total,0),payment_status=case when due_amount-v_total<=0 then 'paid' else 'partial' end where id=p_invoice_id and shop_id=p_shop_id;
 return query select v_first,v_receipt;
end $$;

create or replace function public.billnivo_payment_receipt(p_shop_id uuid,p_receipt_number text)
returns table(receipt_number text,payment_date timestamptz,customer_id uuid,customer_name text,customer_mobile text,invoice_id uuid,invoice_number text,invoice_total numeric,invoice_paid_amount numeric,invoice_due_amount numeric,received_by text,total_received numeric,lines jsonb)
language plpgsql stable security definer set search_path=public,pg_temp as $$
begin
 if not public.billnivo_has_shop_role(p_shop_id,array['owner','admin','manager','cashier','accountant']) then raise exception 'permission denied' using errcode='42501'; end if;
 return query select p.payment_number::text,min(p.payment_date),c.id,c.name::text,c.mobile::text,i.id,i.invoice_number::text,i.total_amount,i.paid_amount,i.due_amount,max(su.full_name)::text,sum(p.amount),
 jsonb_agg(jsonb_build_object('id',p.id,'payment_method',p.payment_method,'amount',p.amount,'reference_number',p.reference_number,'status',p.status) order by p.created_at)
 from public.payments p left join public.customers c on c.id=p.customer_id left join public.invoices i on i.id=p.invoice_id left join public.shop_users su on su.user_id=p.created_by and su.shop_id=p.shop_id
 where p.shop_id=p_shop_id and p.payment_number=p_receipt_number group by p.payment_number,c.id,c.name,c.mobile,i.id,i.invoice_number,i.total_amount,i.paid_amount,i.due_amount;
end $$;

revoke all on function public.billnivo_payment_list(uuid,text,text,text,date,date,uuid,integer,integer) from public;
revoke all on function public.billnivo_payment_stats(uuid) from public;
revoke all on function public.billnivo_payment_customer_search(uuid,text,integer) from public;
revoke all on function public.billnivo_receive_payment(uuid,uuid,uuid,timestamptz,jsonb,text,uuid) from public;
revoke all on function public.billnivo_payment_receipt(uuid,text) from public;
grant execute on function public.billnivo_payment_list(uuid,text,text,text,date,date,uuid,integer,integer) to authenticated;
grant execute on function public.billnivo_payment_stats(uuid) to authenticated;
grant execute on function public.billnivo_payment_customer_search(uuid,text,integer) to authenticated;
grant execute on function public.billnivo_receive_payment(uuid,uuid,uuid,timestamptz,jsonb,text,uuid) to authenticated;
grant execute on function public.billnivo_payment_receipt(uuid,text) to authenticated;
