-- ============================================================
-- BILLNIVO
-- Notification Management runtime repair
--
-- Purpose:
-- 1. Make personal notification preferences self-service.
-- 2. Keep notification CRUD permissions separate.
-- 3. Repair/recreate manual CRUD + bulk RPCs idempotently.
-- 4. Keep all operations scoped to auth.uid() / current shop_user.
--
-- Run AFTER:
--   20260814_notification_center.sql
--   20260814_notification_profile_unit_runtime_fix.sql
-- ============================================================

create extension if not exists pgcrypto;

-- ------------------------------------------------------------
-- Helper: current active shop user.
-- ------------------------------------------------------------

create or replace function public.billnivo_current_shop_user_id()
returns uuid
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select su.id
  from public.shop_users su
  where su.user_id = auth.uid()
    and su.is_active = true
    and su.deleted_at is null
  order by su.created_at
  limit 1;
$$;

revoke all on function
  public.billnivo_current_shop_user_id()
from public;

grant execute on function
  public.billnivo_current_shop_user_id()
to authenticated;

-- ------------------------------------------------------------
-- Preferences:
-- return all categories even when no row was saved yet.
-- ------------------------------------------------------------

create or replace function public.billnivo_notification_preferences()
returns table (
  category text,
  in_app_enabled boolean
)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  with current_user_row as (
    select
      public.billnivo_current_shop_user_id()
        as shop_user_id
  ),
  categories(category) as (
    values
      ('inventory'::text),
      ('sales'::text),
      ('purchases'::text),
      ('payments'::text),
      ('expenses'::text),
      ('users'::text),
      ('branches'::text),
      ('system'::text)
  )
  select
    c.category,
    coalesce(
      np.in_app_enabled,
      true
    ) as in_app_enabled
  from categories c
  cross join current_user_row u
  left join public.notification_preferences np
    on np.shop_user_id = u.shop_user_id
   and np.category = c.category
  where u.shop_user_id is not null
  order by
    case c.category
      when 'inventory' then 1
      when 'sales' then 2
      when 'purchases' then 3
      when 'payments' then 4
      when 'expenses' then 5
      when 'users' then 6
      when 'branches' then 7
      when 'system' then 8
      else 99
    end;
$$;

revoke all on function
  public.billnivo_notification_preferences()
from public;

grant execute on function
  public.billnivo_notification_preferences()
to authenticated;

-- ------------------------------------------------------------
-- Preferences save:
-- SELF-SERVICE.
--
-- This RPC intentionally does NOT require notifications.can_update.
-- It can only upsert the CURRENT authenticated user's own rows.
-- ------------------------------------------------------------

create or replace function public.billnivo_save_notification_preferences(
  p_preferences jsonb
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_shop_user uuid :=
    public.billnivo_current_shop_user_id();

  v_shop uuid;
  v_item jsonb;
  v_category text;
  v_enabled boolean;
begin
  if v_shop_user is null then
    raise exception
      'Authentication required';
  end if;

  select su.shop_id
  into v_shop
  from public.shop_users su
  where su.id = v_shop_user
    and su.is_active = true
    and su.deleted_at is null;

  if v_shop is null then
    raise exception
      'Active shop membership not found';
  end if;

  for v_item in
    select value
    from jsonb_array_elements(
      coalesce(
        p_preferences,
        '[]'::jsonb
      )
    )
  loop
    v_category :=
      lower(
        btrim(
          coalesce(
            v_item->>'category',
            ''
          )
        )
      );

    v_enabled :=
      coalesce(
        (
          v_item->>'in_app_enabled'
        )::boolean,
        true
      );

    if v_category in (
      'inventory',
      'sales',
      'purchases',
      'payments',
      'expenses',
      'users',
      'branches',
      'system'
    ) then
      insert into public.notification_preferences (
        shop_id,
        shop_user_id,
        category,
        in_app_enabled,
        updated_at
      )
      values (
        v_shop,
        v_shop_user,
        v_category,
        v_enabled,
        now()
      )
      on conflict (
        shop_user_id,
        category
      )
      do update set
        shop_id =
          excluded.shop_id,
        in_app_enabled =
          excluded.in_app_enabled,
        updated_at =
          now();
    end if;
  end loop;
end;
$$;

revoke all on function
  public.billnivo_save_notification_preferences(jsonb)
from public;

grant execute on function
  public.billnivo_save_notification_preferences(jsonb)
to authenticated;

-- ------------------------------------------------------------
-- Notification action permission helper.
-- Owner/Admin = full.
-- Other roles use shop_user_permissions.notifications.
-- ------------------------------------------------------------

create or replace function public.billnivo_can_notification_action(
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
     and p.permission_key =
       'notifications'

    where su.user_id = auth.uid()
      and su.is_active = true
      and su.deleted_at is null

      and (
        su.role in (
          'owner',
          'admin'
        )

        or (
          coalesce(
            p.enabled,
            false
          ) = true

          and case
            lower(
              coalesce(
                p_action,
                ''
              )
            )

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
  public.billnivo_can_notification_action(text)
from public;

grant execute on function
  public.billnivo_can_notification_action(text)
to authenticated;

-- ------------------------------------------------------------
-- Manual Create:
-- current authenticated user only.
--
-- Business-generated notifications should still use trusted
-- business/database producer logic, not this UI RPC.
-- ------------------------------------------------------------

create or replace function public.billnivo_notification_manual_create(
  p_title text,
  p_message text,
  p_category text,
  p_priority text default 'normal',
  p_branch_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_actor public.shop_users%rowtype;
  v_id uuid;
begin
  if not public.billnivo_can_notification_action(
    'create'
  ) then
    raise exception
      'Permission denied';
  end if;

  select *
  into v_actor
  from public.shop_users su
  where su.user_id = auth.uid()
    and su.is_active = true
    and su.deleted_at is null
  order by su.created_at
  limit 1;

  if v_actor.id is null then
    raise exception
      'Active shop membership not found';
  end if;

  if nullif(
    btrim(
      coalesce(
        p_title,
        ''
      )
    ),
    ''
  ) is null then
    raise exception
      'Title is required';
  end if;

  if nullif(
    btrim(
      coalesce(
        p_message,
        ''
      )
    ),
    ''
  ) is null then
    raise exception
      'Description is required';
  end if;

  if p_category not in (
    'inventory',
    'sales',
    'purchases',
    'payments',
    'expenses',
    'users',
    'branches',
    'system'
  ) then
    raise exception
      'Invalid notification type';
  end if;

  if p_priority not in (
    'low',
    'normal',
    'high',
    'critical'
  ) then
    raise exception
      'Invalid notification priority';
  end if;

  if p_branch_id is not null
     and not exists (
       select 1
       from public.branches b
       where b.id = p_branch_id
         and b.shop_id =
           v_actor.shop_id
         and b.is_active = true
     ) then
    raise exception
      'Invalid branch';
  end if;

  insert into public.notifications (
    shop_id,
    shop_user_id,
    branch_id,
    category,
    notification_type,
    priority,
    title,
    message,
    metadata,
    is_read,
    created_at,
    updated_at
  )
  values (
    v_actor.shop_id,
    v_actor.id,
    p_branch_id,
    p_category,
    'manual',
    p_priority,
    btrim(p_title),
    btrim(p_message),
    jsonb_build_object(
      'source',
      'manual',
      'created_by_shop_user_id',
      v_actor.id
    ),
    false,
    now(),
    now()
  )
  returning id
  into v_id;

  return v_id;
end;
$$;

revoke all on function
  public.billnivo_notification_manual_create(
    text,
    text,
    text,
    text,
    uuid
  )
from public;

grant execute on function
  public.billnivo_notification_manual_create(
    text,
    text,
    text,
    text,
    uuid
  )
to authenticated;

-- ------------------------------------------------------------
-- Manual Update:
-- current authenticated user's notification only.
-- ------------------------------------------------------------

create or replace function public.billnivo_notification_manual_update(
  p_notification_id uuid,
  p_title text,
  p_message text,
  p_category text,
  p_priority text default 'normal',
  p_branch_id uuid default null
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_actor public.shop_users%rowtype;
begin
  if not public.billnivo_can_notification_action(
    'update'
  ) then
    raise exception
      'Permission denied';
  end if;

  select *
  into v_actor
  from public.shop_users su
  where su.user_id = auth.uid()
    and su.is_active = true
    and su.deleted_at is null
  order by su.created_at
  limit 1;

  if p_branch_id is not null
     and not exists (
       select 1
       from public.branches b
       where b.id = p_branch_id
         and b.shop_id =
           v_actor.shop_id
         and b.is_active = true
     ) then
    raise exception
      'Invalid branch';
  end if;

  update public.notifications
  set
    title =
      btrim(p_title),
    message =
      btrim(p_message),
    category =
      p_category,
    priority =
      p_priority,
    branch_id =
      p_branch_id,
    updated_at =
      now()
  where id =
      p_notification_id
    and shop_id =
      v_actor.shop_id
    and shop_user_id =
      v_actor.id
    and dismissed_at is null;

  if not found then
    raise exception
      'Notification not found';
  end if;
end;
$$;

revoke all on function
  public.billnivo_notification_manual_update(
    uuid,
    text,
    text,
    text,
    text,
    uuid
  )
from public;

grant execute on function
  public.billnivo_notification_manual_update(
    uuid,
    text,
    text,
    text,
    text,
    uuid
  )
to authenticated;

-- ------------------------------------------------------------
-- Bulk Read / Unread.
-- ------------------------------------------------------------

create or replace function public.billnivo_notification_bulk_read(
  p_notification_ids uuid[],
  p_is_read boolean
)
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_shop_user uuid :=
    public.billnivo_current_shop_user_id();

  v_count integer;
begin
  if not public.billnivo_can_notification_action(
    'update'
  ) then
    raise exception
      'Permission denied';
  end if;

  if v_shop_user is null then
    raise exception
      'Authentication required';
  end if;

  update public.notifications
  set
    is_read =
      p_is_read,
    read_at =
      case
        when p_is_read
          then now()
        else null
      end,
    updated_at =
      now()
  where shop_user_id =
      v_shop_user
    and id = any(
      coalesce(
        p_notification_ids,
        array[]::uuid[]
      )
    )
    and dismissed_at is null;

  get diagnostics
    v_count =
      row_count;

  return v_count;
end;
$$;

revoke all on function
  public.billnivo_notification_bulk_read(
    uuid[],
    boolean
  )
from public;

grant execute on function
  public.billnivo_notification_bulk_read(
    uuid[],
    boolean
  )
to authenticated;

-- ------------------------------------------------------------
-- Bulk Delete.
-- ------------------------------------------------------------

create or replace function public.billnivo_notification_bulk_delete(
  p_notification_ids uuid[]
)
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_shop_user uuid :=
    public.billnivo_current_shop_user_id();

  v_count integer;
begin
  if not public.billnivo_can_notification_action(
    'delete'
  ) then
    raise exception
      'Permission denied';
  end if;

  if v_shop_user is null then
    raise exception
      'Authentication required';
  end if;

  delete from public.notifications
  where shop_user_id =
      v_shop_user
    and id = any(
      coalesce(
        p_notification_ids,
        array[]::uuid[]
      )
    );

  get diagnostics
    v_count =
      row_count;

  return v_count;
end;
$$;

revoke all on function
  public.billnivo_notification_bulk_delete(
    uuid[]
  )
from public;

grant execute on function
  public.billnivo_notification_bulk_delete(
    uuid[]
  )
to authenticated;

-- ------------------------------------------------------------
-- Delete All.
-- ------------------------------------------------------------

create or replace function public.billnivo_notification_delete_all()
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_shop_user uuid :=
    public.billnivo_current_shop_user_id();

  v_count integer;
begin
  if not public.billnivo_can_notification_action(
    'delete'
  ) then
    raise exception
      'Permission denied';
  end if;

  if v_shop_user is null then
    raise exception
      'Authentication required';
  end if;

  delete from public.notifications
  where shop_user_id =
    v_shop_user;

  get diagnostics
    v_count =
      row_count;

  return v_count;
end;
$$;

revoke all on function
  public.billnivo_notification_delete_all()
from public;

grant execute on function
  public.billnivo_notification_delete_all()
to authenticated;

-- ------------------------------------------------------------
-- RLS:
-- notification row access remains current-user only.
-- Preferences remain current-user only.
-- ------------------------------------------------------------

alter table public.notifications
  enable row level security;

alter table public.notification_preferences
  enable row level security;

drop policy if exists
  notifications_select_own
on public.notifications;

create policy
  notifications_select_own
on public.notifications
for select
to authenticated
using (
  shop_user_id =
    public.billnivo_current_shop_user_id()
);

drop policy if exists
  notifications_update_own
on public.notifications;

create policy
  notifications_update_own
on public.notifications
for update
to authenticated
using (
  shop_user_id =
    public.billnivo_current_shop_user_id()
)
with check (
  shop_user_id =
    public.billnivo_current_shop_user_id()
);

drop policy if exists
  notification_preferences_select_own
on public.notification_preferences;

create policy
  notification_preferences_select_own
on public.notification_preferences
for select
to authenticated
using (
  shop_user_id =
    public.billnivo_current_shop_user_id()
);

drop policy if exists
  notification_preferences_insert_own
on public.notification_preferences;

create policy
  notification_preferences_insert_own
on public.notification_preferences
for insert
to authenticated
with check (
  shop_user_id =
    public.billnivo_current_shop_user_id()
);

drop policy if exists
  notification_preferences_update_own
on public.notification_preferences;

create policy
  notification_preferences_update_own
on public.notification_preferences
for update
to authenticated
using (
  shop_user_id =
    public.billnivo_current_shop_user_id()
)
with check (
  shop_user_id =
    public.billnivo_current_shop_user_id()
);

notify pgrst, 'reload schema';
