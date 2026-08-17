-- BILLNIVO: notification CRUD/bulk + unit active status repair

alter table public.shop_user_permissions drop constraint if exists shop_user_permissions_permission_key_check;
alter table public.shop_user_permissions add constraint shop_user_permissions_permission_key_check check (
  permission_key in ('dashboard','counters','purchases','stock','pos','customers','expenses','profit','reports','shops','users','branches','products','brands','units','suppliers','invoices','payments','notifications')
);

insert into public.shop_user_permissions(shop_id,shop_user_id,permission_key,enabled,can_view,can_create,can_update,can_delete)
select su.shop_id,su.id,'notifications',true,true,(su.role in ('owner','admin')),true,true
from public.shop_users su where su.deleted_at is null
on conflict (shop_user_id,permission_key) do nothing;

create or replace function public.billnivo_can_notification_action(p_action text)
returns boolean language sql stable security definer set search_path=public,pg_temp as $$
  select exists(
    select 1 from public.shop_users su
    left join public.shop_user_permissions p on p.shop_user_id=su.id and p.permission_key='notifications'
    where su.user_id=auth.uid() and su.is_active=true and su.deleted_at is null
      and (su.role in ('owner','admin') or (coalesce(p.enabled,false)=true and case lower(p_action)
        when 'view' then coalesce(p.can_view,false)
        when 'create' then coalesce(p.can_create,false)
        when 'update' then coalesce(p.can_update,false)
        when 'delete' then coalesce(p.can_delete,false)
        else false end))
  );
$$;
grant execute on function public.billnivo_can_notification_action(text) to authenticated;

create or replace function public.billnivo_notification_manual_create(p_title text,p_message text,p_category text,p_priority text default 'normal',p_branch_id uuid default null)
returns uuid language plpgsql security definer set search_path=public,pg_temp as $$
declare v public.shop_users%rowtype; v_id uuid;
begin
  if not public.billnivo_can_notification_action('create') then raise exception 'Permission denied'; end if;
  select * into v from public.shop_users where user_id=auth.uid() and is_active=true and deleted_at is null order by created_at limit 1;
  if p_branch_id is not null and not exists(select 1 from public.branches b where b.id=p_branch_id and b.shop_id=v.shop_id) then raise exception 'Invalid branch'; end if;
  insert into public.notifications(shop_id,shop_user_id,branch_id,category,notification_type,priority,title,message,metadata,is_read,created_at,updated_at)
  values(v.shop_id,v.id,p_branch_id,p_category,'manual',p_priority,btrim(p_title),btrim(p_message),jsonb_build_object('source','manual'),false,now(),now()) returning id into v_id;
  return v_id;
end; $$;
grant execute on function public.billnivo_notification_manual_create(text,text,text,text,uuid) to authenticated;

create or replace function public.billnivo_notification_manual_update(p_notification_id uuid,p_title text,p_message text,p_category text,p_priority text default 'normal',p_branch_id uuid default null)
returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare v public.shop_users%rowtype;
begin
  if not public.billnivo_can_notification_action('update') then raise exception 'Permission denied'; end if;
  select * into v from public.shop_users where user_id=auth.uid() and is_active=true and deleted_at is null order by created_at limit 1;
  update public.notifications set title=btrim(p_title),message=btrim(p_message),category=p_category,priority=p_priority,branch_id=p_branch_id,updated_at=now()
  where id=p_notification_id and shop_user_id=v.id and shop_id=v.shop_id and dismissed_at is null;
  if not found then raise exception 'Notification not found'; end if;
end; $$;
grant execute on function public.billnivo_notification_manual_update(uuid,text,text,text,text,uuid) to authenticated;

create or replace function public.billnivo_notification_bulk_read(p_notification_ids uuid[],p_is_read boolean)
returns integer language plpgsql security definer set search_path=public,pg_temp as $$
declare v_id uuid; v_count integer;
begin
  if not public.billnivo_can_notification_action('update') then raise exception 'Permission denied'; end if;
  select id into v_id from public.shop_users where user_id=auth.uid() and is_active=true and deleted_at is null order by created_at limit 1;
  update public.notifications set is_read=p_is_read,read_at=case when p_is_read then now() else null end,updated_at=now()
  where shop_user_id=v_id and id=any(coalesce(p_notification_ids,array[]::uuid[])) and dismissed_at is null;
  get diagnostics v_count=row_count; return v_count;
end; $$;
grant execute on function public.billnivo_notification_bulk_read(uuid[],boolean) to authenticated;

create or replace function public.billnivo_notification_bulk_delete(p_notification_ids uuid[])
returns integer language plpgsql security definer set search_path=public,pg_temp as $$
declare v_id uuid; v_count integer;
begin
  if not public.billnivo_can_notification_action('delete') then raise exception 'Permission denied'; end if;
  select id into v_id from public.shop_users where user_id=auth.uid() and is_active=true and deleted_at is null order by created_at limit 1;
  delete from public.notifications where shop_user_id=v_id and id=any(coalesce(p_notification_ids,array[]::uuid[]));
  get diagnostics v_count=row_count; return v_count;
end; $$;
grant execute on function public.billnivo_notification_bulk_delete(uuid[]) to authenticated;

create or replace function public.billnivo_notification_delete_all()
returns integer language plpgsql security definer set search_path=public,pg_temp as $$
declare v_id uuid; v_count integer;
begin
  if not public.billnivo_can_notification_action('delete') then raise exception 'Permission denied'; end if;
  select id into v_id from public.shop_users where user_id=auth.uid() and is_active=true and deleted_at is null order by created_at limit 1;
  delete from public.notifications where shop_user_id=v_id;
  get diagnostics v_count=row_count; return v_count;
end; $$;
grant execute on function public.billnivo_notification_delete_all() to authenticated;

create or replace function public.billnivo_unit_set_active(p_unit_id uuid,p_is_active boolean)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare v public.shop_users%rowtype; allowed boolean:=false;
begin
  select * into v from public.shop_users where user_id=auth.uid() and is_active=true and deleted_at is null order by created_at limit 1;
  if v.id is null then raise exception 'Authentication required'; end if;
  if v.role in ('owner','admin') then allowed:=true; else
    select coalesce((select p.enabled and p.can_update from public.shop_user_permissions p where p.shop_user_id=v.id and p.permission_key='units' limit 1),(select p.enabled and p.can_update from public.shop_user_permissions p where p.shop_user_id=v.id and p.permission_key='products' limit 1),false) into allowed;
  end if;
  if not allowed then raise exception 'Permission denied'; end if;
  update public.units set is_active=p_is_active,updated_at=now() where id=p_unit_id and shop_id=v.shop_id;
  if not found then raise exception 'Unit not found'; end if;
  return jsonb_build_object('id',p_unit_id,'is_active',p_is_active);
end; $$;
grant execute on function public.billnivo_unit_set_active(uuid,boolean) to authenticated;

notify pgrst,'reload schema';
