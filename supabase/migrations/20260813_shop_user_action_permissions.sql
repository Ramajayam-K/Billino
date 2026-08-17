-- ============================================================
-- BILLNIVO - SHOP / USER / BRANCH + ACTION PERMISSIONS
-- ============================================================

-- Keep the existing permission table but extend it from a single
-- module enabled flag to CRUD-style action permissions.

alter table public.shop_user_permissions
  add column if not exists can_view boolean not null default false,
  add column if not exists can_create boolean not null default false,
  add column if not exists can_update boolean not null default false,
  add column if not exists can_delete boolean not null default false;

-- Migrate old module-level enabled values into view access.
update public.shop_user_permissions
set can_view = enabled
where can_view is distinct from enabled;

-- Extend allowed module keys.
alter table public.shop_user_permissions
  drop constraint if exists shop_user_permissions_permission_key_check;

alter table public.shop_user_permissions
  add constraint shop_user_permissions_permission_key_check
  check (
    permission_key in (
      'dashboard',
      'counters',
      'purchases',
      'stock',
      'pos',
      'customers',
      'expenses',
      'profit',
      'reports',
      'shops',
      'users',
      'branches',
      'products',
      'suppliers',
      'invoices',
      'payments'
    )
  );

create index if not exists shop_user_permissions_action_idx
  on public.shop_user_permissions(
    shop_user_id,
    permission_key,
    can_view,
    can_create,
    can_update,
    can_delete
  );

-- Returns whether the currently authenticated user has a particular
-- action permission in a shop. Owner/Admin always have full access.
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
    left join public.shop_user_permissions sup
      on sup.shop_user_id = su.id
     and sup.permission_key = p_permission_key
    where su.user_id = auth.uid()
      and su.shop_id = p_shop_id
      and su.is_active = true
      and su.deleted_at is null
      and (
        su.role in ('owner', 'admin')
        or case p_action
          when 'view' then coalesce(sup.can_view, false)
          when 'create' then coalesce(sup.can_create, false)
          when 'update' then coalesce(sup.can_update, false)
          when 'delete' then coalesce(sup.can_delete, false)
          else false
        end
      )
  );
$$;

revoke all on function public.billnivo_has_action_permission(uuid, text, text) from public;
grant execute on function public.billnivo_has_action_permission(uuid, text, text) to authenticated;

-- Compatibility helper for old code paths.
create or replace function public.billnivo_has_permission(
  p_shop_id uuid,
  p_permission_key text
)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select public.billnivo_has_action_permission(
    p_shop_id,
    p_permission_key,
    'view'
  );
$$;

revoke all on function public.billnivo_has_permission(uuid, text) from public;
grant execute on function public.billnivo_has_permission(uuid, text) to authenticated;

-- ------------------------------------------------------------
-- Row visibility: users
-- Owner/Admin can see all shop users.
-- Others can only see themselves when they have users.view.
-- ------------------------------------------------------------

drop policy if exists billnivo_shop_users_select on public.shop_users;
create policy billnivo_shop_users_select
on public.shop_users
for select
to authenticated
using (
  user_id = auth.uid()
  or public.billnivo_has_shop_role(shop_id, array['owner','admin'])
  or (
    public.billnivo_has_action_permission(shop_id, 'users', 'view')
    and user_id = auth.uid()
  )
);

-- ------------------------------------------------------------
-- Row visibility: branches
-- Owner/Admin can see all branches.
-- Others only current branch when branches.view is enabled.
-- ------------------------------------------------------------

drop policy if exists billnivo_branches_select on public.branches;
create policy billnivo_branches_select
on public.branches
for select
to authenticated
using (
  public.billnivo_has_shop_role(shop_id, array['owner','admin'])
  or exists (
    select 1
    from public.shop_users su
    where su.user_id = auth.uid()
      and su.shop_id = branches.shop_id
      and su.branch_id = branches.id
      and su.is_active = true
      and su.deleted_at is null
      and public.billnivo_has_action_permission(
        branches.shop_id,
        'branches',
        'view'
      )
  )
);

-- Owner/Admin manage branches.
drop policy if exists billnivo_branches_insert on public.branches;
create policy billnivo_branches_insert
on public.branches
for insert
to authenticated
with check (
  public.billnivo_has_shop_role(shop_id, array['owner','admin'])
);

drop policy if exists billnivo_branches_update on public.branches;
create policy billnivo_branches_update
on public.branches
for update
to authenticated
using (
  public.billnivo_has_shop_role(shop_id, array['owner','admin'])
)
with check (
  public.billnivo_has_shop_role(shop_id, array['owner','admin'])
);

drop policy if exists billnivo_branches_delete on public.branches;
create policy billnivo_branches_delete
on public.branches
for delete
to authenticated
using (
  public.billnivo_has_shop_role(shop_id, array['owner','admin'])
);

-- Shops can be viewed by active members, but only Owner/Admin may edit.
drop policy if exists billnivo_shops_select on public.shops;
create policy billnivo_shops_select
on public.shops
for select
to authenticated
using (
  exists (
    select 1
    from public.shop_users su
    where su.user_id = auth.uid()
      and su.shop_id = shops.id
      and su.is_active = true
      and su.deleted_at is null
  )
);

-- Helper for writing all action permissions from one JSON object.
create or replace function public.billnivo_set_staff_permissions(
  p_staff_id uuid,
  p_permissions jsonb
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_shop_id uuid;
  v_module text;
  v_value jsonb;
begin
  select shop_id into v_shop_id
  from public.shop_users
  where id = p_staff_id
    and deleted_at is null;

  if v_shop_id is null then
    raise exception 'User not found';
  end if;

  if not public.billnivo_has_shop_role(v_shop_id, array['owner','admin']) then
    raise exception 'Permission denied';
  end if;

  for v_module, v_value in
    select key, value
    from jsonb_each(p_permissions)
  loop
    insert into public.shop_user_permissions (
      shop_id,
      shop_user_id,
      permission_key,
      enabled,
      can_view,
      can_create,
      can_update,
      can_delete
    )
    values (
      v_shop_id,
      p_staff_id,
      v_module,
      coalesce((v_value->>'view')::boolean, false),
      coalesce((v_value->>'view')::boolean, false),
      coalesce((v_value->>'create')::boolean, false),
      coalesce((v_value->>'update')::boolean, false),
      coalesce((v_value->>'delete')::boolean, false)
    )
    on conflict (shop_user_id, permission_key)
    do update set
      enabled = excluded.enabled,
      can_view = excluded.can_view,
      can_create = excluded.can_create,
      can_update = excluded.can_update,
      can_delete = excluded.can_delete,
      updated_at = now();
  end loop;
end;
$$;

revoke all on function public.billnivo_set_staff_permissions(uuid, jsonb) from public;
grant execute on function public.billnivo_set_staff_permissions(uuid, jsonb) to authenticated;
