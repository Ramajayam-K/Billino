-- ============================================================
-- BILLNIVO - Expense Management
-- Adds soft-delete/audit support, private receipts, RLS and RPCs.
-- ============================================================

create or replace function public.billnivo_has_shop_role(p_shop_id uuid, p_roles text[])
returns boolean language sql stable security definer set search_path=public,pg_temp as $$
  select exists(select 1 from public.shop_users su where su.user_id=auth.uid() and su.shop_id=p_shop_id and su.is_active=true and su.role=any(p_roles));
$$;
revoke all on function public.billnivo_has_shop_role(uuid,text[]) from public;
grant execute on function public.billnivo_has_shop_role(uuid,text[]) to authenticated;

alter table public.expenses add column if not exists deleted_at timestamptz;
alter table public.expenses add column if not exists deleted_by uuid references auth.users(id);

create table if not exists public.expense_activity (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops(id) on delete cascade,
  branch_id uuid references public.branches(id) on delete set null,
  expense_id uuid not null references public.expenses(id) on delete cascade,
  action varchar(30) not null check(action in('created','updated','deleted','receipt_uploaded')),
  actor_user_id uuid references auth.users(id),
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists expenses_shop_date_idx on public.expenses(shop_id,expense_date desc) where deleted_at is null;
create index if not exists expenses_shop_category_idx on public.expenses(shop_id,category_id) where deleted_at is null;
create index if not exists expenses_shop_payment_idx on public.expenses(shop_id,payment_method) where deleted_at is null;
create index if not exists expenses_title_trgm_idx on public.expenses using gin(title gin_trgm_ops);
create index if not exists expense_activity_expense_idx on public.expense_activity(expense_id,created_at desc);

alter table public.expenses enable row level security;
alter table public.expense_categories enable row level security;
alter table public.expense_activity enable row level security;

drop policy if exists billnivo_expenses_select on public.expenses;
create policy billnivo_expenses_select on public.expenses for select to authenticated using (public.billnivo_has_shop_role(shop_id,array['owner','admin','manager','accountant']));
drop policy if exists billnivo_expense_categories_select on public.expense_categories;
create policy billnivo_expense_categories_select on public.expense_categories for select to authenticated using (public.billnivo_has_shop_role(shop_id,array['owner','admin','manager','accountant']));
drop policy if exists billnivo_expense_categories_insert on public.expense_categories;
create policy billnivo_expense_categories_insert on public.expense_categories for insert to authenticated with check (public.billnivo_has_shop_role(shop_id,array['owner','admin','manager','accountant']));
drop policy if exists billnivo_expense_categories_update on public.expense_categories;
create policy billnivo_expense_categories_update on public.expense_categories for update to authenticated using (public.billnivo_has_shop_role(shop_id,array['owner','admin','manager','accountant'])) with check (public.billnivo_has_shop_role(shop_id,array['owner','admin','manager','accountant']));
drop policy if exists billnivo_expense_activity_select on public.expense_activity;
create policy billnivo_expense_activity_select on public.expense_activity for select to authenticated using (public.billnivo_has_shop_role(shop_id,array['owner','admin','manager','accountant']));

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('expense-receipts','expense-receipts',false,5242880,array['application/pdf','image/jpeg','image/png'])
on conflict(id) do update set public=false,file_size_limit=excluded.file_size_limit,allowed_mime_types=excluded.allowed_mime_types;

drop policy if exists billnivo_expense_receipts_select on storage.objects;
create policy billnivo_expense_receipts_select on storage.objects for select to authenticated using (bucket_id='expense-receipts' and public.billnivo_has_shop_role(((storage.foldername(name))[1])::uuid,array['owner','admin','manager','accountant']));
drop policy if exists billnivo_expense_receipts_insert on storage.objects;
create policy billnivo_expense_receipts_insert on storage.objects for insert to authenticated with check (bucket_id='expense-receipts' and public.billnivo_has_shop_role(((storage.foldername(name))[1])::uuid,array['owner','admin','manager','accountant']));
drop policy if exists billnivo_expense_receipts_delete on storage.objects;
create policy billnivo_expense_receipts_delete on storage.objects for delete to authenticated using (bucket_id='expense-receipts' and public.billnivo_has_shop_role(((storage.foldername(name))[1])::uuid,array['owner','admin','manager','accountant']));

create or replace function public.billnivo_expense_stats(p_shop_id uuid,p_branch_id uuid default null,p_from date default null,p_to date default null)
returns jsonb language plpgsql stable security definer set search_path=public,pg_temp as $$
declare v_today_total numeric(14,2);v_today_count integer;v_month_total numeric(14,2);v_month_count integer;v_period_total numeric(14,2);v_period_count integer;v_breakdown jsonb;v_largest jsonb;
begin
 if not public.billnivo_has_shop_role(p_shop_id,array['owner','admin','manager','accountant']) then raise exception 'permission denied'; end if;
 select coalesce(sum(amount),0),count(*) into v_today_total,v_today_count from public.expenses where shop_id=p_shop_id and deleted_at is null and expense_date=current_date and (p_branch_id is null or branch_id=p_branch_id);
 select coalesce(sum(amount),0),count(*) into v_month_total,v_month_count from public.expenses where shop_id=p_shop_id and deleted_at is null and expense_date>=date_trunc('month',current_date)::date and expense_date<=current_date and (p_branch_id is null or branch_id=p_branch_id);
 select coalesce(sum(amount),0),count(*) into v_period_total,v_period_count from public.expenses where shop_id=p_shop_id and deleted_at is null and (p_branch_id is null or branch_id=p_branch_id) and (p_from is null or expense_date>=p_from) and (p_to is null or expense_date<=p_to);
 with grouped as (select e.category_id,coalesce(c.name,'Uncategorized') category_name,sum(e.amount)::numeric(14,2) amount from public.expenses e left join public.expense_categories c on c.id=e.category_id where e.shop_id=p_shop_id and e.deleted_at is null and (p_branch_id is null or e.branch_id=p_branch_id) and (p_from is null or e.expense_date>=p_from) and (p_to is null or e.expense_date<=p_to) group by e.category_id,c.name), ranked as (select *,case when v_period_total>0 then round((amount/v_period_total*100)::numeric,2) else 0 end percentage from grouped)
 select coalesce(jsonb_agg(jsonb_build_object('category_id',category_id,'category_name',category_name,'amount',amount::text,'percentage',percentage) order by amount desc),'[]'::jsonb), (select jsonb_build_object('category_name',category_name,'amount',amount::text,'percentage',percentage) from ranked order by amount desc limit 1) into v_breakdown,v_largest from ranked;
 return jsonb_build_object('today_total',v_today_total::text,'today_count',v_today_count,'month_total',v_month_total::text,'month_count',v_month_count,'period_total',v_period_total::text,'period_count',v_period_count,'largest_category_name',v_largest->>'category_name','largest_category_amount',coalesce(v_largest->>'amount','0'),'largest_category_percentage',coalesce((v_largest->>'percentage')::numeric,0),'breakdown',v_breakdown);
end;$$;
grant execute on function public.billnivo_expense_stats(uuid,uuid,date,date) to authenticated;

create or replace function public.billnivo_save_expense(p_expense_id uuid,p_title text,p_category_id uuid,p_amount numeric,p_expense_date date,p_payment_method text,p_reference_number text default null,p_notes text default null,p_receipt_path text default null)
returns uuid language plpgsql security definer set search_path=public,pg_temp as $$
declare v_user auth.users%rowtype;v_shop_id uuid;v_branch_id uuid;v_role text;v_existing public.expenses%rowtype;v_is_update boolean=false;v_old_receipt text;
begin
 select * into v_user from auth.users where id=auth.uid(); if v_user.id is null then raise exception 'not authenticated'; end if;
 select shop_id,branch_id,role into v_shop_id,v_branch_id,v_role from public.shop_users where user_id=auth.uid() and is_active=true limit 1;
 if v_shop_id is null or v_role<>all(array['owner','admin','manager','accountant']) then raise exception 'permission denied'; end if;
 if p_amount<=0 then raise exception 'amount must be greater than zero'; end if;
 if not exists(select 1 from public.expense_categories where id=p_category_id and shop_id=v_shop_id and is_active=true) then raise exception 'invalid category'; end if;
 select * into v_existing from public.expenses where id=p_expense_id and shop_id=v_shop_id and deleted_at is null for update;
 if found then v_is_update=true;v_old_receipt=v_existing.receipt_url;if v_branch_id is not null and v_existing.branch_id is distinct from v_branch_id then raise exception 'permission denied';end if;
  update public.expenses set title=btrim(p_title),category_id=p_category_id,amount=p_amount,expense_date=p_expense_date,payment_method=p_payment_method,reference_number=nullif(btrim(p_reference_number),''),notes=nullif(btrim(p_notes),''),receipt_url=coalesce(p_receipt_path,receipt_url) where id=p_expense_id;
 else
  insert into public.expenses(id,shop_id,branch_id,category_id,title,amount,expense_date,payment_method,reference_number,notes,receipt_url,created_by) values(p_expense_id,v_shop_id,v_branch_id,p_category_id,btrim(p_title),p_amount,p_expense_date,p_payment_method,nullif(btrim(p_reference_number),''),nullif(btrim(p_notes),''),p_receipt_path,auth.uid());
 end if;
 insert into public.expense_activity(shop_id,branch_id,expense_id,action,actor_user_id,metadata) values(v_shop_id,v_branch_id,p_expense_id,case when v_is_update then 'updated' else 'created' end,auth.uid(),jsonb_build_object('amount',p_amount,'category_id',p_category_id));
 if p_receipt_path is not null then insert into public.expense_activity(shop_id,branch_id,expense_id,action,actor_user_id,metadata) values(v_shop_id,v_branch_id,p_expense_id,'receipt_uploaded',auth.uid(),jsonb_build_object('path',p_receipt_path,'replaced',v_old_receipt)); end if;
 return p_expense_id;
end;$$;
revoke all on function public.billnivo_save_expense(uuid,text,uuid,numeric,date,text,text,text,text) from public;grant execute on function public.billnivo_save_expense(uuid,text,uuid,numeric,date,text,text,text,text) to authenticated;

create or replace function public.billnivo_delete_expense(p_expense_id uuid)
returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare v_shop_id uuid;v_branch_id uuid;v_role text;v_exp public.expenses%rowtype;
begin
 select shop_id,branch_id,role into v_shop_id,v_branch_id,v_role from public.shop_users where user_id=auth.uid() and is_active=true limit 1;
 if v_shop_id is null or v_role<>all(array['owner','admin','manager']) then raise exception 'permission denied'; end if;
 select * into v_exp from public.expenses where id=p_expense_id and shop_id=v_shop_id and deleted_at is null for update; if not found then raise exception 'expense not found'; end if;
 if v_branch_id is not null and v_exp.branch_id is distinct from v_branch_id then raise exception 'permission denied'; end if;
 update public.expenses set deleted_at=now(),deleted_by=auth.uid() where id=p_expense_id;
 insert into public.expense_activity(shop_id,branch_id,expense_id,action,actor_user_id,metadata) values(v_shop_id,v_exp.branch_id,p_expense_id,'deleted',auth.uid(),jsonb_build_object('title',v_exp.title,'amount',v_exp.amount));
end;$$;
revoke all on function public.billnivo_delete_expense(uuid) from public;grant execute on function public.billnivo_delete_expense(uuid) to authenticated;
