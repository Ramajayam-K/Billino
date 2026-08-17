-- ============================================================
-- BILLNIVO
-- Header branch switch + dedicated Brand / Unit / Notification
-- permissions.
--
-- Run AFTER:
--   20260813_users_permissions_management.sql
--   20260814_brand_management.sql
--   20260814_unit_management.sql
--   20260814_notification_center.sql
-- ============================================================

-- ------------------------------------------------------------
-- 1. Extend permission-key constraint.
-- Branch Management already exists.
-- New dedicated keys:
--   brands
--   units
--   notifications
-- ------------------------------------------------------------

alter table public.shop_user_permissions
  drop constraint if exists
  shop_user_permissions_permission_key_check;

alter table public.shop_user_permissions
  add constraint
  shop_user_permissions_permission_key_check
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
      'brands',
      'units',
      'suppliers',
      'invoices',
      'payments',
      'notifications'
    )
  );

-- ------------------------------------------------------------
-- 2. Backfill missing rows for existing users.
--
-- Brand / Unit inherit Product permission for existing users.
-- Notification defaults to normal personal notification access.
-- Owner/Admin receive full action access.
-- ------------------------------------------------------------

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
select
  su.shop_id,
  su.id,
  x.permission_key,

  case
    when su.role in ('owner','admin')
      then true

    when x.permission_key in ('brands','units')
      then coalesce(pp.enabled,false)

    when x.permission_key = 'notifications'
      then true

    else false
  end as enabled,

  case
    when su.role in ('owner','admin')
      then true

    when x.permission_key in ('brands','units')
      then coalesce(pp.can_view,false)

    when x.permission_key = 'notifications'
      then true

    else false
  end as can_view,

  case
    when su.role in ('owner','admin')
      then true

    when x.permission_key in ('brands','units')
      then coalesce(pp.can_create,false)

    when x.permission_key = 'notifications'
      then false

    else false
  end as can_create,

  case
    when su.role in ('owner','admin')
      then true

    when x.permission_key in ('brands','units')
      then coalesce(pp.can_update,false)

    when x.permission_key = 'notifications'
      then true

    else false
  end as can_update,

  case
    when su.role in ('owner','admin')
      then true

    when x.permission_key in ('brands','units')
      then coalesce(pp.can_delete,false)

    when x.permission_key = 'notifications'
      then true

    else false
  end as can_delete

from public.shop_users su

cross join (
  values
    ('brands'),
    ('units'),
    ('notifications')
) as x(permission_key)

left join public.shop_user_permissions pp
  on pp.shop_user_id = su.id
 and pp.permission_key = 'products'

where su.deleted_at is null

on conflict (
  shop_user_id,
  permission_key
)
do nothing;

-- ------------------------------------------------------------
-- 3. Rebuild role-seed function with the new keys.
-- ------------------------------------------------------------

create or replace function public.billnivo_seed_role_permissions(
  p_shop_id uuid,
  p_staff_id uuid,
  p_role text
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_key text;
  v_enabled boolean;
  v_create boolean;
  v_update boolean;
  v_delete boolean;
begin
  delete from public.shop_user_permissions
  where shop_user_id = p_staff_id;

  foreach v_key in array array[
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
    'brands',
    'units',
    'suppliers',
    'invoices',
    'payments',
    'notifications'
  ]
  loop
    v_enabled :=
      case
        when p_role in ('owner','admin')
          then true

        when p_role = 'manager'
          then v_key = any(array[
            'dashboard',
            'counters',
            'purchases',
            'stock',
            'pos',
            'customers',
            'expenses',
            'reports',
            'products',
            'brands',
            'units',
            'suppliers',
            'invoices',
            'payments',
            'branches',
            'users',
            'notifications'
          ])

        when p_role = 'cashier'
          then v_key = any(array[
            'dashboard',
            'counters',
            'pos',
            'customers',
            'invoices',
            'payments',
            'notifications'
          ])

        when p_role = 'inventory'
          then v_key = any(array[
            'dashboard',
            'purchases',
            'stock',
            'products',
            'brands',
            'units',
            'suppliers',
            'notifications'
          ])

        when p_role = 'accountant'
          then v_key = any(array[
            'dashboard',
            'purchases',
            'expenses',
            'profit',
            'reports',
            'invoices',
            'payments',
            'notifications'
          ])

        else false
      end;

    v_create :=
      case
        when not v_enabled
          then false

        when v_key = 'dashboard'
          then false

        when v_key = 'notifications'
          then p_role in ('owner','admin')

        else true
      end;

    v_update :=
      case
        when not v_enabled
          then false
        when v_key = 'dashboard'
          then false
        else true
      end;

    v_delete :=
      case
        when not v_enabled
          then false

        when v_key = 'notifications'
          then true

        when p_role in ('owner','admin')
          and v_key <> 'dashboard'
          then true

        else false
      end;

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
      p_shop_id,
      p_staff_id,
      v_key,
      v_enabled,
      v_enabled,
      v_create,
      v_update,
      v_delete
    )
    on conflict (
      shop_user_id,
      permission_key
    )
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

-- ------------------------------------------------------------
-- 4. Allow new keys through User permission editor RPC.
-- ------------------------------------------------------------

create or replace function public.billnivo_user_permissions_set(
  p_staff_id uuid,
  p_shop_id uuid,
  p_permissions jsonb
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_actor public.shop_users%rowtype;
  v_target public.shop_users%rowtype;
  v_item jsonb;
  v_key text;
begin
  v_actor :=
    public.billnivo_user_actor(
      p_shop_id,
      'update'
    );

  select *
  into v_target
  from public.shop_users
  where id = p_staff_id
    and shop_id = p_shop_id
    and deleted_at is null
  for update;

  perform public.billnivo_assert_user_target(
    v_actor,
    v_target,
    null
  );

  if v_target.user_id = auth.uid() then
    raise exception
      'You cannot change your own User Management permissions from this screen.';
  end if;

  if v_target.role in ('owner','admin') then
    raise exception
      'Owner and Admin permissions are enforced as full access by role.';
  end if;

  for v_item in
    select *
    from jsonb_array_elements(
      coalesce(
        p_permissions,
        '[]'::jsonb
      )
    )
  loop
    v_key :=
      v_item->>'permission_key';

    if v_key not in (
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
      'brands',
      'units',
      'suppliers',
      'invoices',
      'payments',
      'notifications'
    ) then
      raise exception
        'Invalid permission key.';
    end if;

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
      p_shop_id,
      p_staff_id,
      v_key,
      coalesce(
        (v_item->>'enabled')::boolean,
        false
      ),
      coalesce(
        (v_item->>'can_view')::boolean,
        false
      ),
      coalesce(
        (v_item->>'can_create')::boolean,
        false
      ),
      coalesce(
        (v_item->>'can_update')::boolean,
        false
      ),
      coalesce(
        (v_item->>'can_delete')::boolean,
        false
      )
    )
    on conflict (
      shop_user_id,
      permission_key
    )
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

revoke all on function
  public.billnivo_user_permissions_set(
    uuid,
    uuid,
    jsonb
  )
from public;

grant execute on function
  public.billnivo_user_permissions_set(
    uuid,
    uuid,
    jsonb
  )
to authenticated;

-- ------------------------------------------------------------
-- 5. Brand RLS / RPC authorization now uses brands permission.
-- Products remains fallback only if the dedicated row is absent.
-- ------------------------------------------------------------

create or replace function public.billnivo_can_brand_action(
  p_shop_id uuid,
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

    left join public.shop_user_permissions dedicated
      on dedicated.shop_user_id = su.id
     and dedicated.permission_key = 'brands'

    left join public.shop_user_permissions fallback
      on fallback.shop_user_id = su.id
     and fallback.permission_key = 'products'

    where su.user_id = auth.uid()
      and su.shop_id = p_shop_id
      and su.is_active = true
      and su.deleted_at is null

      and (
        su.role in ('owner','admin')

        or (
          coalesce(
            dedicated.enabled,
            fallback.enabled,
            false
          ) = true

          and case lower(p_action)
            when 'view'
              then coalesce(
                dedicated.can_view,
                fallback.can_view,
                false
              )

            when 'create'
              then coalesce(
                dedicated.can_create,
                fallback.can_create,
                false
              )

            when 'update'
              then coalesce(
                dedicated.can_update,
                fallback.can_update,
                false
              )

            when 'delete'
              then coalesce(
                dedicated.can_delete,
                fallback.can_delete,
                false
              )

            else false
          end
        )
      )
  );
$$;

revoke all on function
  public.billnivo_can_brand_action(
    uuid,
    text
  )
from public;

grant execute on function
  public.billnivo_can_brand_action(
    uuid,
    text
  )
to authenticated;

-- ------------------------------------------------------------
-- 6. Unit RLS / RPC authorization now uses units permission.
-- Products remains fallback only if the dedicated row is absent.
-- ------------------------------------------------------------

create or replace function public.billnivo_can_unit_action(
  p_shop_id uuid,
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

    left join public.shop_user_permissions dedicated
      on dedicated.shop_user_id = su.id
     and dedicated.permission_key = 'units'

    left join public.shop_user_permissions fallback
      on fallback.shop_user_id = su.id
     and fallback.permission_key = 'products'

    where su.user_id = auth.uid()
      and su.shop_id = p_shop_id
      and su.is_active = true
      and su.deleted_at is null

      and (
        su.role in ('owner','admin')

        or (
          coalesce(
            dedicated.enabled,
            fallback.enabled,
            false
          ) = true

          and case lower(p_action)
            when 'view'
              then coalesce(
                dedicated.can_view,
                fallback.can_view,
                false
              )

            when 'create'
              then coalesce(
                dedicated.can_create,
                fallback.can_create,
                false
              )

            when 'update'
              then coalesce(
                dedicated.can_update,
                fallback.can_update,
                false
              )

            when 'delete'
              then coalesce(
                dedicated.can_delete,
                fallback.can_delete,
                false
              )

            else false
          end
        )
      )
  );
$$;

revoke all on function
  public.billnivo_can_unit_action(
    uuid,
    text
  )
from public;

grant execute on function
  public.billnivo_can_unit_action(
    uuid,
    text
  )
to authenticated;

-- ------------------------------------------------------------
-- 7. Notification permission helper.
-- Notifications remain strictly user-specific.
--
-- This helper is safe to create even if public.notifications
-- has not been created yet.
-- ------------------------------------------------------------

create or replace function public.billnivo_can_notification_action(
  p_shop_user_id uuid,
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
      on p.shop_user_id = su.id
     and p.permission_key = 'notifications'

    where su.id = p_shop_user_id
      and su.user_id = auth.uid()
      and su.is_active = true
      and su.deleted_at is null

      and (
        su.role in ('owner','admin')

        or (
          coalesce(p.enabled,false) = true

          and case lower(p_action)
            when 'view'
              then coalesce(
                p.can_view,
                false
              )

            when 'create'
              then coalesce(
                p.can_create,
                false
              )

            when 'update'
              then coalesce(
                p.can_update,
                false
              )

            when 'delete'
              then coalesce(
                p.can_delete,
                false
              )

            else false
          end
        )
      )
  );
$$;

revoke all on function
  public.billnivo_can_notification_action(
    uuid,
    text
  )
from public;

grant execute on function
  public.billnivo_can_notification_action(
    uuid,
    text
  )
to authenticated;

-- ------------------------------------------------------------
-- 8. Reapply Notification RLS with the dedicated permission.
--
-- IMPORTANT:
-- If public.notifications does not exist, this entire section
-- is silently skipped. No error is raised.
-- ------------------------------------------------------------

do $notification_rls$
begin
  if to_regclass('public.notifications') is not null then

    execute
      'alter table public.notifications enable row level security';

    execute
      'drop policy if exists notifications_select_own
       on public.notifications';

    execute
      'create policy notifications_select_own
       on public.notifications
       for select
       to authenticated
       using (
         public.billnivo_can_notification_action(
           shop_user_id,
           ''view''
         )
       )';

    execute
      'drop policy if exists notifications_update_own
       on public.notifications';

    execute
      'create policy notifications_update_own
       on public.notifications
       for update
       to authenticated
       using (
         public.billnivo_can_notification_action(
           shop_user_id,
           ''update''
         )
         or
         public.billnivo_can_notification_action(
           shop_user_id,
           ''delete''
         )
       )
       with check (
         public.billnivo_can_notification_action(
           shop_user_id,
           ''update''
         )
         or
         public.billnivo_can_notification_action(
           shop_user_id,
           ''delete''
         )
       )';

    -- No browser INSERT policy.
    -- Notification creation remains a trusted producer operation.

  end if;
end;
$notification_rls$;

-- ------------------------------------------------------------
-- 9. Branch selector self-update policy.
--
-- Owner/Admin need to be able to update ONLY their own active
-- membership row so the Header can change working branch.
-- This policy does not give them permission to modify another
-- user's membership through RLS.
-- ------------------------------------------------------------

drop policy if exists
  shop_users_owner_admin_self_branch_update
on public.shop_users;

create policy
  shop_users_owner_admin_self_branch_update
on public.shop_users
for update
to authenticated
using (
  user_id = auth.uid()
  and is_active = true
  and deleted_at is null
  and role in ('owner','admin')
)
with check (
  user_id = auth.uid()
  and is_active = true
  and deleted_at is null
  and role in ('owner','admin')
);

notify pgrst, 'reload schema';
