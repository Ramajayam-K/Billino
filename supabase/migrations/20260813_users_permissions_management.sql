-- ============================================================
-- BILLNIVO - USERS & PERMISSIONS
-- Apply after the existing shop/user migration and before using /users.
-- ============================================================

alter table public.shop_user_permissions
  add column if not exists can_view boolean not null default false,
  add column if not exists can_create boolean not null default false,
  add column if not exists can_update boolean not null default false,
  add column if not exists can_delete boolean not null default false;

update public.shop_user_permissions
set can_view = enabled,
    can_create = enabled,
    can_update = enabled,
    can_delete = enabled
where enabled = true
  and can_view = false and can_create = false and can_update = false and can_delete = false;

alter table public.shop_user_permissions drop constraint if exists shop_user_permissions_permission_key_check;
alter table public.shop_user_permissions add constraint shop_user_permissions_permission_key_check check (
  permission_key in (
    'dashboard','counters','purchases','stock','pos','customers','expenses','profit','reports',
    'shops','users','branches','products','suppliers','invoices','payments'
  )
);

delete from public.shop_user_permissions where permission_key = 'settings';

create or replace function public.billnivo_has_action_permission(
  p_shop_id uuid,
  p_permission_key text,
  p_action text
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
    left join public.shop_user_permissions p
      on p.shop_user_id = su.id and p.permission_key = p_permission_key
    where su.user_id = auth.uid()
      and su.shop_id = p_shop_id
      and su.is_active = true
      and su.deleted_at is null
      and (
        su.role in ('owner','admin')
        or (
          coalesce(p.enabled,false) = true
          and case p_action
            when 'view' then coalesce(p.can_view,false)
            when 'create' then coalesce(p.can_create,false)
            when 'update' then coalesce(p.can_update,false)
            when 'delete' then coalesce(p.can_delete,false)
            else false
          end
        )
      )
  );
$$;
revoke all on function public.billnivo_has_action_permission(uuid,text,text) from public;
grant execute on function public.billnivo_has_action_permission(uuid,text,text) to authenticated;

-- User records: own membership is always readable; other rows require users:view.
drop policy if exists billnivo_shop_users_select on public.shop_users;
create policy billnivo_shop_users_select on public.shop_users
for select to authenticated
using (user_id = auth.uid() or public.billnivo_has_action_permission(shop_id,'users','view'));

-- Permission rows: own permission rows can be read; managers need users:view.
drop policy if exists billnivo_staff_permissions_select on public.shop_user_permissions;
create policy billnivo_staff_permissions_select on public.shop_user_permissions
for select to authenticated
using (
  public.billnivo_has_action_permission(shop_id,'users','view')
  or exists (select 1 from public.shop_users su where su.id = shop_user_id and su.user_id = auth.uid())
);

-- Shop/branch labels required by the user screen remain tenant scoped.
drop policy if exists billnivo_branches_select on public.branches;
create policy billnivo_branches_select on public.branches
for select to authenticated
using (
  public.billnivo_has_shop_role(shop_id, array['owner','admin','manager','cashier','inventory','accountant'])
  or public.billnivo_has_action_permission(shop_id,'users','view')
  or public.billnivo_has_action_permission(shop_id,'branches','view')
);

create or replace function public.billnivo_user_actor(p_shop_id uuid, p_action text)
returns public.shop_users
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare v_actor public.shop_users%rowtype;
begin
  select * into v_actor
  from public.shop_users
  where user_id = auth.uid() and shop_id = p_shop_id and is_active = true and deleted_at is null
  order by created_at limit 1;
  if v_actor.id is null then raise exception 'You are not authorized for this shop.'; end if;
  if not public.billnivo_has_action_permission(p_shop_id,'users',p_action) then raise exception 'You do not have permission to perform this action.'; end if;
  return v_actor;
end;
$$;
revoke all on function public.billnivo_user_actor(uuid,text) from public;
grant execute on function public.billnivo_user_actor(uuid,text) to authenticated;

create or replace function public.billnivo_role_rank(p_role text)
returns integer language sql immutable as $$
  select case p_role when 'owner' then 60 when 'admin' then 50 when 'manager' then 40 when 'accountant' then 30 when 'inventory' then 20 when 'cashier' then 10 else 0 end;
$$;

create or replace function public.billnivo_assert_user_target(
  p_actor public.shop_users,
  p_target public.shop_users,
  p_next_role text default null
)
returns void language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if p_target.id is null then raise exception 'User not found.'; end if;
  if p_actor.role = 'owner' then return; end if;
  if p_target.role = 'owner' or p_next_role = 'owner' then raise exception 'Only an owner can manage an owner account.'; end if;
  if public.billnivo_role_rank(p_target.role) >= public.billnivo_role_rank(p_actor.role) then raise exception 'You cannot manage a user with an equal or higher role.'; end if;
  if p_next_role is not null and public.billnivo_role_rank(p_next_role) >= public.billnivo_role_rank(p_actor.role) then raise exception 'You cannot assign a role equal to or higher than your own role.'; end if;
end;
$$;

create or replace function public.billnivo_seed_role_permissions(p_shop_id uuid, p_staff_id uuid, p_role text)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare v_key text; v_enabled boolean;
begin
  delete from public.shop_user_permissions where shop_user_id = p_staff_id;
  foreach v_key in array array['dashboard','counters','purchases','stock','pos','customers','expenses','profit','reports','shops','users','branches','products','suppliers','invoices','payments'] loop
    v_enabled := case
      when p_role in ('owner','admin') then true
      when p_role = 'manager' then v_key = any(array['dashboard','counters','purchases','stock','pos','customers','expenses','reports','products','suppliers','invoices','payments','branches','users'])
      when p_role = 'cashier' then v_key = any(array['dashboard','counters','pos','customers','invoices','payments'])
      when p_role = 'inventory' then v_key = any(array['dashboard','purchases','stock','products','suppliers'])
      when p_role = 'accountant' then v_key = any(array['dashboard','purchases','expenses','profit','reports','invoices','payments'])
      else false end;
    insert into public.shop_user_permissions(shop_id,shop_user_id,permission_key,enabled,can_view,can_create,can_update,can_delete)
    values (p_shop_id,p_staff_id,v_key,v_enabled,v_enabled,
      case when v_key='dashboard' then false else v_enabled end,
      case when v_key='dashboard' then false else v_enabled end,
      case when p_role in ('owner','admin') and v_key<>'dashboard' then v_enabled else false end)
    on conflict (shop_user_id,permission_key) do update set
      enabled=excluded.enabled,can_view=excluded.can_view,can_create=excluded.can_create,can_update=excluded.can_update,can_delete=excluded.can_delete,updated_at=now();
  end loop;
end;
$$;

create or replace function public.billnivo_user_create_membership(
  p_user_id uuid, p_shop_id uuid, p_branch_id uuid, p_full_name text, p_email text,
  p_mobile text, p_role text, p_is_active boolean
)
returns uuid language plpgsql security definer set search_path = public, pg_temp as $$
declare v_actor public.shop_users%rowtype; v_staff_id uuid;
begin
  v_actor := public.billnivo_user_actor(p_shop_id,'create');
  if p_role not in ('owner','admin','manager','cashier','inventory','accountant') then raise exception 'Invalid role.'; end if;
  if v_actor.role <> 'owner' and public.billnivo_role_rank(p_role) >= public.billnivo_role_rank(v_actor.role) then raise exception 'You cannot assign a role equal to or higher than your own role.'; end if;
  if p_branch_id is not null and not exists(select 1 from public.branches where id=p_branch_id and shop_id=p_shop_id and is_active=true) then raise exception 'Invalid branch.'; end if;
  if exists(select 1 from public.shop_users where shop_id=p_shop_id and user_id=p_user_id and deleted_at is null) then raise exception 'User already exists.'; end if;
  insert into public.shop_users(shop_id,branch_id,user_id,full_name,email,mobile,role,is_active)
  values(p_shop_id,p_branch_id,p_user_id,btrim(p_full_name),lower(btrim(p_email)),nullif(btrim(coalesce(p_mobile,'')),''),p_role,p_is_active)
  returning id into v_staff_id;
  perform public.billnivo_seed_role_permissions(p_shop_id,v_staff_id,p_role);
  return v_staff_id;
end;
$$;
revoke all on function public.billnivo_user_create_membership(uuid,uuid,uuid,text,text,text,text,boolean) from public;
grant execute on function public.billnivo_user_create_membership(uuid,uuid,uuid,text,text,text,text,boolean) to authenticated;

create or replace function public.billnivo_user_update_membership(
  p_staff_id uuid, p_shop_id uuid, p_branch_id uuid, p_full_name text, p_email text,
  p_mobile text, p_role text, p_is_active boolean
)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare v_actor public.shop_users%rowtype; v_target public.shop_users%rowtype;
begin
  v_actor := public.billnivo_user_actor(p_shop_id,'update');
  select * into v_target from public.shop_users where id=p_staff_id and shop_id=p_shop_id and deleted_at is null for update;
  perform public.billnivo_assert_user_target(v_actor,v_target,p_role);
  if v_target.user_id=auth.uid() and p_is_active=false then raise exception 'You cannot deactivate your own account.'; end if;
  if p_branch_id is not null and not exists(select 1 from public.branches where id=p_branch_id and shop_id=p_shop_id and is_active=true) then raise exception 'Invalid branch.'; end if;
  update public.shop_users set branch_id=p_branch_id,full_name=btrim(p_full_name),email=lower(btrim(p_email)),mobile=nullif(btrim(coalesce(p_mobile,'')),''),role=p_role,is_active=p_is_active where id=p_staff_id;
  if v_target.role <> p_role then perform public.billnivo_seed_role_permissions(p_shop_id,p_staff_id,p_role); end if;
end;
$$;
revoke all on function public.billnivo_user_update_membership(uuid,uuid,uuid,text,text,text,text,boolean) from public;
grant execute on function public.billnivo_user_update_membership(uuid,uuid,uuid,text,text,text,text,boolean) to authenticated;

create or replace function public.billnivo_user_permissions_set(p_staff_id uuid,p_shop_id uuid,p_permissions jsonb)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare v_actor public.shop_users%rowtype; v_target public.shop_users%rowtype; v_item jsonb; v_key text;
begin
  v_actor := public.billnivo_user_actor(p_shop_id,'update');
  select * into v_target from public.shop_users where id=p_staff_id and shop_id=p_shop_id and deleted_at is null for update;
  perform public.billnivo_assert_user_target(v_actor,v_target,null);
  if v_target.user_id=auth.uid() then raise exception 'You cannot change your own User Management permissions from this screen.'; end if;
  if v_target.role in ('owner','admin') then raise exception 'Owner and Admin permissions are enforced as full access by role.'; end if;
  for v_item in select * from jsonb_array_elements(coalesce(p_permissions,'[]'::jsonb)) loop
    v_key := v_item->>'permission_key';
    if v_key not in ('dashboard','counters','purchases','stock','pos','customers','expenses','profit','reports','shops','users','branches','products','suppliers','invoices','payments') then raise exception 'Invalid permission key.'; end if;
    insert into public.shop_user_permissions(shop_id,shop_user_id,permission_key,enabled,can_view,can_create,can_update,can_delete)
    values(p_shop_id,p_staff_id,v_key,coalesce((v_item->>'enabled')::boolean,false),coalesce((v_item->>'can_view')::boolean,false),coalesce((v_item->>'can_create')::boolean,false),coalesce((v_item->>'can_update')::boolean,false),coalesce((v_item->>'can_delete')::boolean,false))
    on conflict(shop_user_id,permission_key) do update set enabled=excluded.enabled,can_view=excluded.can_view,can_create=excluded.can_create,can_update=excluded.can_update,can_delete=excluded.can_delete,updated_at=now();
  end loop;
end;
$$;
revoke all on function public.billnivo_user_permissions_set(uuid,uuid,jsonb) from public;
grant execute on function public.billnivo_user_permissions_set(uuid,uuid,jsonb) to authenticated;

create or replace function public.billnivo_user_change_branch(p_staff_id uuid,p_shop_id uuid,p_branch_id uuid)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare v_actor public.shop_users%rowtype; v_target public.shop_users%rowtype;
begin
  v_actor := public.billnivo_user_actor(p_shop_id,'update');
  select * into v_target from public.shop_users where id=p_staff_id and shop_id=p_shop_id and deleted_at is null for update;
  perform public.billnivo_assert_user_target(v_actor,v_target,null);
  if p_branch_id is not null and not exists(select 1 from public.branches where id=p_branch_id and shop_id=p_shop_id and is_active=true) then raise exception 'Invalid branch.'; end if;
  update public.shop_users set branch_id=p_branch_id where id=p_staff_id;
end;
$$;
revoke all on function public.billnivo_user_change_branch(uuid,uuid,uuid) from public;
grant execute on function public.billnivo_user_change_branch(uuid,uuid,uuid) to authenticated;

create or replace function public.billnivo_user_set_status(p_staff_id uuid,p_shop_id uuid,p_active boolean)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare v_actor public.shop_users%rowtype; v_target public.shop_users%rowtype;
begin
  v_actor := public.billnivo_user_actor(p_shop_id,'delete');
  select * into v_target from public.shop_users where id=p_staff_id and shop_id=p_shop_id and deleted_at is null for update;
  perform public.billnivo_assert_user_target(v_actor,v_target,null);
  if v_target.user_id=auth.uid() and p_active=false then raise exception 'You cannot deactivate your own account.'; end if;
  if v_target.role='owner' and p_active=false then raise exception 'The owner account cannot be deactivated.'; end if;
  update public.shop_users set is_active=p_active where id=p_staff_id;
end;
$$;
revoke all on function public.billnivo_user_set_status(uuid,uuid,boolean) from public;
grant execute on function public.billnivo_user_set_status(uuid,uuid,boolean) to authenticated;
