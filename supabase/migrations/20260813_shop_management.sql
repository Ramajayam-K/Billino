-- ============================================================
-- BILLNIVO - SHOP MANAGEMENT + GRANULAR USER PERMISSIONS
-- Apply after 20260811_shop_user_management.sql
-- ============================================================

alter table public.shop_user_permissions
  add column if not exists can_view boolean not null default false,
  add column if not exists can_create boolean not null default false,
  add column if not exists can_update boolean not null default false,
  add column if not exists can_delete boolean not null default false;

-- Preserve existing module access as full CRUD so existing users do not lose access.
update public.shop_user_permissions
set can_view = enabled,
    can_create = enabled,
    can_update = enabled,
    can_delete = enabled
where enabled = true
  and can_view = false
  and can_create = false
  and can_update = false
  and can_delete = false;

alter table public.shop_user_permissions
  drop constraint if exists shop_user_permissions_permission_key_check;

alter table public.shop_user_permissions
  add constraint shop_user_permissions_permission_key_check
  check (
    permission_key in (
      'dashboard','counters','purchases','stock','pos','customers',
      'expenses','profit','reports','settings','shops'
    )
  );

create index if not exists shops_management_search_idx
  on public.shops using gin (
    (coalesce(name,'') || ' ' || coalesce(owner_name,'') || ' ' ||
     coalesce(mobile,'') || ' ' || coalesce(email,'') || ' ' ||
     coalesce(gst_number,'')) gin_trgm_ops
  );

create index if not exists shops_management_filters_idx
  on public.shops(status, business_type, city, created_at desc);

-- One helper used by RLS. Owner/admin have full Shop Management access.
-- Other roles receive only the explicitly granted feature action.
create or replace function public.billnivo_has_shop_management_access(p_action text)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.shop_users su
    left join public.shop_user_permissions sup
      on sup.shop_user_id = su.id
     and sup.permission_key = 'shops'
    where su.user_id = auth.uid()
      and su.is_active = true
      and su.deleted_at is null
      and (
        su.role in ('owner','admin')
        or (
          coalesce(sup.enabled, false) = true
          and case p_action
            when 'view' then coalesce(sup.can_view, false)
            when 'create' then coalesce(sup.can_create, false)
            when 'update' then coalesce(sup.can_update, false)
            when 'delete' then coalesce(sup.can_delete, false)
            else false
          end
        )
      )
  );
$$;

revoke all on function public.billnivo_has_shop_management_access(text) from public;
grant execute on function public.billnivo_has_shop_management_access(text) to authenticated;

-- Replace shop policies with action-aware Shop Management policies.
drop policy if exists billnivo_shops_select on public.shops;
create policy billnivo_shops_select on public.shops
for select to authenticated
using (public.billnivo_has_shop_management_access('view'));

drop policy if exists billnivo_shops_insert on public.shops;
create policy billnivo_shops_insert on public.shops
for insert to authenticated
with check (public.billnivo_has_shop_management_access('create'));

drop policy if exists billnivo_shops_update on public.shops;
create policy billnivo_shops_update on public.shops
for update to authenticated
using (public.billnivo_has_shop_management_access('update'))
with check (public.billnivo_has_shop_management_access('update'));

drop policy if exists billnivo_shops_delete on public.shops;
create policy billnivo_shops_delete on public.shops
for delete to authenticated
using (public.billnivo_has_shop_management_access('delete'));

-- Logo writes use the same feature permissions. Public reads remain provided by the bucket.
drop policy if exists billnivo_shop_management_assets_insert on storage.objects;
create policy billnivo_shop_management_assets_insert on storage.objects
for insert to authenticated
with check (
  bucket_id = 'shop-assets'
  and public.billnivo_has_shop_management_access('create')
);

drop policy if exists billnivo_shop_management_assets_update on storage.objects;
create policy billnivo_shop_management_assets_update on storage.objects
for update to authenticated
using (
  bucket_id = 'shop-assets'
  and public.billnivo_has_shop_management_access('update')
)
with check (
  bucket_id = 'shop-assets'
  and public.billnivo_has_shop_management_access('update')
);

create or replace function public.billnivo_shop_stats()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  result jsonb;
begin
  if not public.billnivo_has_shop_management_access('view') then
    raise exception 'You do not have permission to view shops.';
  end if;

  select jsonb_build_object(
    'total', count(*),
    'active', count(*) filter (where status = 'active'),
    'inactive', count(*) filter (where status = 'inactive'),
    'suspended', count(*) filter (where status = 'suspended')
  ) into result
  from public.shops;

  return result;
end;
$$;

revoke all on function public.billnivo_shop_stats() from public;
grant execute on function public.billnivo_shop_stats() to authenticated;

create or replace function public.billnivo_shop_filter_options()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  result jsonb;
begin
  if not public.billnivo_has_shop_management_access('view') then
    raise exception 'You do not have permission to view shops.';
  end if;

  select jsonb_build_object(
    'business_types', coalesce((select jsonb_agg(value order by value) from (select distinct business_type as value from public.shops where nullif(btrim(business_type),'') is not null) q), '[]'::jsonb),
    'cities', coalesce((select jsonb_agg(value order by value) from (select distinct city as value from public.shops where nullif(btrim(city),'') is not null) q), '[]'::jsonb)
  ) into result;

  return result;
end;
$$;

revoke all on function public.billnivo_shop_filter_options() from public;
grant execute on function public.billnivo_shop_filter_options() to authenticated;

-- Existing user-management RPCs now accept either old boolean values or
-- new {enabled,can_view,can_create,can_update,can_delete} objects.
create or replace function public.billnivo_create_staff_membership(
  p_user_id uuid,
  p_full_name text,
  p_mobile text,
  p_email text,
  p_role text,
  p_branch_id uuid,
  p_is_active boolean,
  p_access_type text,
  p_permissions jsonb
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_actor record;
  v_staff_id uuid;
  v_key text;
  v_value jsonb;
  v_enabled boolean;
begin
  select * into v_actor from public.billnivo_assert_staff_actor();
  if v_actor.shop_id is null then raise exception 'You do not have permission to manage users.'; end if;
  if p_role not in ('owner','admin','manager','cashier','inventory','accountant') then raise exception 'Invalid role.'; end if;
  if p_role = 'owner' and v_actor.role <> 'owner' then raise exception 'Only the owner can assign the owner role.'; end if;
  if p_access_type not in ('password','invitation') then raise exception 'Invalid access type.'; end if;
  if not exists (select 1 from public.branches b where b.id = p_branch_id and b.shop_id = v_actor.shop_id and b.is_active = true) then raise exception 'Invalid branch.'; end if;

  select su.id into v_staff_id from public.shop_users su where su.shop_id = v_actor.shop_id and su.user_id = p_user_id for update;
  if v_staff_id is null then
    insert into public.shop_users (shop_id,branch_id,user_id,full_name,mobile,email,role,is_active,access_type)
    values (v_actor.shop_id,p_branch_id,p_user_id,btrim(p_full_name),nullif(btrim(p_mobile),''),lower(btrim(p_email)),p_role,p_is_active,p_access_type)
    returning id into v_staff_id;
  else
    update public.shop_users set branch_id=p_branch_id,full_name=btrim(p_full_name),mobile=nullif(btrim(p_mobile),''),email=lower(btrim(p_email)),role=p_role,is_active=p_is_active,access_type=p_access_type,deleted_at=null,deleted_by=null where id=v_staff_id;
  end if;

  delete from public.shop_user_permissions where shop_user_id = v_staff_id;
  for v_key, v_value in select * from jsonb_each(coalesce(p_permissions, '{}'::jsonb)) loop
    if v_key in ('dashboard','counters','purchases','stock','pos','customers','expenses','profit','reports','settings','shops') then
      v_enabled := case when jsonb_typeof(v_value) = 'boolean' then (v_value #>> '{}')::boolean else coalesce((v_value->>'enabled')::boolean,false) end;
      insert into public.shop_user_permissions(shop_id,shop_user_id,permission_key,enabled,can_view,can_create,can_update,can_delete)
      values (
        v_actor.shop_id,v_staff_id,v_key,v_enabled,
        case when jsonb_typeof(v_value)='boolean' then v_enabled else coalesce((v_value->>'can_view')::boolean,v_enabled) end,
        case when jsonb_typeof(v_value)='boolean' then v_enabled else coalesce((v_value->>'can_create')::boolean,v_enabled) end,
        case when jsonb_typeof(v_value)='boolean' then v_enabled else coalesce((v_value->>'can_update')::boolean,v_enabled) end,
        case when jsonb_typeof(v_value)='boolean' then v_enabled else coalesce((v_value->>'can_delete')::boolean,v_enabled) end
      );
    end if;
  end loop;
  return v_staff_id;
end;
$$;

create or replace function public.billnivo_update_staff(
  p_staff_id uuid,
  p_full_name text,
  p_mobile text,
  p_email text,
  p_role text,
  p_branch_id uuid,
  p_is_active boolean,
  p_access_type text,
  p_permissions jsonb
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_actor record;
  v_target public.shop_users%rowtype;
  v_key text;
  v_value jsonb;
  v_enabled boolean;
begin
  select * into v_actor from public.billnivo_assert_staff_actor();
  if v_actor.shop_id is null then raise exception 'You do not have permission to manage users.'; end if;
  select * into v_target from public.shop_users where id=p_staff_id and shop_id=v_actor.shop_id and deleted_at is null for update;
  if v_target.id is null then raise exception 'User not found.'; end if;
  if v_target.role='owner' and v_actor.role<>'owner' then raise exception 'Only the owner can edit the owner account.'; end if;
  if p_role='owner' and v_actor.role<>'owner' then raise exception 'Only the owner can assign the owner role.'; end if;
  if v_target.user_id=auth.uid() and p_is_active=false then raise exception 'You cannot deactivate your own account.'; end if;
  if not exists (select 1 from public.branches b where b.id=p_branch_id and b.shop_id=v_actor.shop_id and b.is_active=true) then raise exception 'Invalid branch.'; end if;

  update public.shop_users set full_name=btrim(p_full_name),mobile=nullif(btrim(p_mobile),''),email=lower(btrim(p_email)),role=p_role,branch_id=p_branch_id,is_active=p_is_active,access_type=p_access_type where id=p_staff_id;
  delete from public.shop_user_permissions where shop_user_id=p_staff_id;
  for v_key, v_value in select * from jsonb_each(coalesce(p_permissions, '{}'::jsonb)) loop
    if v_key in ('dashboard','counters','purchases','stock','pos','customers','expenses','profit','reports','settings','shops') then
      v_enabled := case when jsonb_typeof(v_value) = 'boolean' then (v_value #>> '{}')::boolean else coalesce((v_value->>'enabled')::boolean,false) end;
      insert into public.shop_user_permissions(shop_id,shop_user_id,permission_key,enabled,can_view,can_create,can_update,can_delete)
      values (
        v_actor.shop_id,p_staff_id,v_key,v_enabled,
        case when jsonb_typeof(v_value)='boolean' then v_enabled else coalesce((v_value->>'can_view')::boolean,v_enabled) end,
        case when jsonb_typeof(v_value)='boolean' then v_enabled else coalesce((v_value->>'can_create')::boolean,v_enabled) end,
        case when jsonb_typeof(v_value)='boolean' then v_enabled else coalesce((v_value->>'can_update')::boolean,v_enabled) end,
        case when jsonb_typeof(v_value)='boolean' then v_enabled else coalesce((v_value->>'can_delete')::boolean,v_enabled) end
      );
    end if;
  end loop;
end;
$$;
