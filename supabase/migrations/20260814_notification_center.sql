-- ============================================================
-- BILLNIVO - NOTIFICATION CENTER
-- Persistent user/shop-scoped in-app notifications.
-- Email/SMS/WhatsApp delivery is intentionally NOT implemented.
-- ============================================================

create extension if not exists pgcrypto;
create extension if not exists pg_trgm;

-- ------------------------------------------------------------
-- Notifications
-- ------------------------------------------------------------
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops(id) on delete cascade,
  shop_user_id uuid not null references public.shop_users(id) on delete cascade,
  branch_id uuid null references public.branches(id) on delete set null,
  category text not null,
  notification_type text not null,
  priority text not null default 'normal',
  title text not null,
  message text not null,
  related_module text null,
  related_record_id uuid null,
  metadata jsonb not null default '{}'::jsonb,
  dedupe_key text null,
  is_read boolean not null default false,
  read_at timestamptz null,
  dismissed_at timestamptz null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint notifications_category_check
    check (
      category in (
        'inventory',
        'sales',
        'purchases',
        'payments',
        'expenses',
        'users',
        'branches',
        'system'
      )
    ),

  constraint notifications_priority_check
    check (
      priority in (
        'low',
        'normal',
        'high',
        'critical'
      )
    )
);

create index if not exists notifications_user_created_idx
  on public.notifications(shop_user_id, created_at desc)
  where dismissed_at is null;

create index if not exists notifications_user_unread_idx
  on public.notifications(shop_user_id, is_read, created_at desc)
  where dismissed_at is null;

create index if not exists notifications_shop_category_idx
  on public.notifications(shop_id, category, created_at desc)
  where dismissed_at is null;

create index if not exists notifications_branch_idx
  on public.notifications(branch_id, created_at desc)
  where dismissed_at is null;

create index if not exists notifications_search_idx
  on public.notifications
  using gin (
    (
      coalesce(title,'') || ' ' || coalesce(message,'')
    ) gin_trgm_ops
  );

create unique index if not exists notifications_dedupe_active_unique
  on public.notifications(shop_user_id, dedupe_key)
  where dedupe_key is not null
    and dismissed_at is null;

-- ------------------------------------------------------------
-- Preferences: working In-App preference only.
-- ------------------------------------------------------------
create table if not exists public.notification_preferences (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops(id) on delete cascade,
  shop_user_id uuid not null references public.shop_users(id) on delete cascade,
  category text not null,
  in_app_enabled boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint notification_preferences_category_check
    check (
      category in (
        'inventory',
        'sales',
        'purchases',
        'payments',
        'expenses',
        'users',
        'branches',
        'system'
      )
    ),

  constraint notification_preferences_user_category_unique
    unique(shop_user_id, category)
);

-- ------------------------------------------------------------
-- Current active membership helper.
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

revoke all on function public.billnivo_current_shop_user_id() from public;
grant execute on function public.billnivo_current_shop_user_id() to authenticated;

-- ------------------------------------------------------------
-- RLS
-- ------------------------------------------------------------
alter table public.notifications enable row level security;
alter table public.notification_preferences enable row level security;

drop policy if exists notifications_select_own on public.notifications;
create policy notifications_select_own
on public.notifications
for select
to authenticated
using (
  shop_user_id = public.billnivo_current_shop_user_id()
);

drop policy if exists notifications_update_own on public.notifications;
create policy notifications_update_own
on public.notifications
for update
to authenticated
using (
  shop_user_id = public.billnivo_current_shop_user_id()
)
with check (
  shop_user_id = public.billnivo_current_shop_user_id()
);

-- Client users cannot arbitrarily create notifications.
-- Trusted SECURITY DEFINER producers/RPCs create them.
drop policy if exists notifications_insert_own on public.notifications;
drop policy if exists notifications_delete_own on public.notifications;

drop policy if exists notification_preferences_select_own
on public.notification_preferences;
create policy notification_preferences_select_own
on public.notification_preferences
for select
to authenticated
using (
  shop_user_id = public.billnivo_current_shop_user_id()
);

drop policy if exists notification_preferences_insert_own
on public.notification_preferences;
create policy notification_preferences_insert_own
on public.notification_preferences
for insert
to authenticated
with check (
  shop_user_id = public.billnivo_current_shop_user_id()
);

drop policy if exists notification_preferences_update_own
on public.notification_preferences;
create policy notification_preferences_update_own
on public.notification_preferences
for update
to authenticated
using (
  shop_user_id = public.billnivo_current_shop_user_id()
)
with check (
  shop_user_id = public.billnivo_current_shop_user_id()
);

-- ------------------------------------------------------------
-- Secure notification producer.
--
-- Intended for database/server business-event functions.
-- It validates that the target shop_user belongs to the target shop.
-- Stable dedupe_key prevents repeated low-stock/etc. duplicates.
-- ------------------------------------------------------------
create or replace function public.billnivo_upsert_notification(
  p_shop_id uuid,
  p_shop_user_id uuid,
  p_branch_id uuid,
  p_category text,
  p_notification_type text,
  p_priority text,
  p_title text,
  p_message text,
  p_related_module text default null,
  p_related_record_id uuid default null,
  p_metadata jsonb default '{}'::jsonb,
  p_dedupe_key text default null
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_id uuid;
  v_enabled boolean := true;
begin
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
    raise exception 'Invalid notification category';
  end if;

  if p_priority not in ('low','normal','high','critical') then
    raise exception 'Invalid notification priority';
  end if;

  if not exists (
    select 1
    from public.shop_users su
    where su.id = p_shop_user_id
      and su.shop_id = p_shop_id
      and su.is_active = true
      and su.deleted_at is null
  ) then
    raise exception 'Invalid notification recipient';
  end if;

  select coalesce(np.in_app_enabled, true)
  into v_enabled
  from public.notification_preferences np
  where np.shop_user_id = p_shop_user_id
    and np.category = p_category;

  if coalesce(v_enabled, true) = false then
    return null;
  end if;

  if p_dedupe_key is not null then
    select n.id
    into v_id
    from public.notifications n
    where n.shop_user_id = p_shop_user_id
      and n.dedupe_key = p_dedupe_key
      and n.dismissed_at is null
    limit 1;

    if v_id is not null then
      update public.notifications
      set
        branch_id = p_branch_id,
        priority = p_priority,
        title = p_title,
        message = p_message,
        related_module = p_related_module,
        related_record_id = p_related_record_id,
        metadata = coalesce(p_metadata,'{}'::jsonb),
        is_read = false,
        read_at = null,
        updated_at = now()
      where id = v_id;

      return v_id;
    end if;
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
    related_module,
    related_record_id,
    metadata,
    dedupe_key
  )
  values (
    p_shop_id,
    p_shop_user_id,
    p_branch_id,
    p_category,
    p_notification_type,
    p_priority,
    p_title,
    p_message,
    p_related_module,
    p_related_record_id,
    coalesce(p_metadata,'{}'::jsonb),
    p_dedupe_key
  )
  returning id into v_id;

  return v_id;
end;
$$;

-- Do not grant this producer directly to normal authenticated browser users.
revoke all on function public.billnivo_upsert_notification(
  uuid,uuid,uuid,text,text,text,text,text,text,uuid,jsonb,text
) from public, authenticated;

-- ------------------------------------------------------------
-- Notification list:
-- database-side search, filters and pagination.
-- ------------------------------------------------------------
create or replace function public.billnivo_notification_list(
  p_query text default null,
  p_category text default 'all',
  p_priority text default 'all',
  p_status text default 'all',
  p_date text default 'all',
  p_branch_id uuid default null,
  p_page integer default 1,
  p_page_size integer default 10
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_shop_user uuid := public.billnivo_current_shop_user_id();
  v_page integer := greatest(coalesce(p_page,1),1);
  v_page_size integer := least(greatest(coalesce(p_page_size,10),5),100);
  v_count bigint := 0;
  v_rows jsonb := '[]'::jsonb;
begin
  if v_shop_user is null then
    raise exception 'Authentication required';
  end if;

  with filtered as (
    select
      n.*,
      b.name as branch_name
    from public.notifications n
    left join public.branches b on b.id = n.branch_id
    where n.shop_user_id = v_shop_user
      and n.dismissed_at is null
      and (
        p_query is null
        or btrim(p_query) = ''
        or n.title ilike '%' || p_query || '%'
        or n.message ilike '%' || p_query || '%'
        or n.notification_type ilike '%' || p_query || '%'
      )
      and (
        coalesce(p_category,'all') = 'all'
        or n.category = p_category
      )
      and (
        coalesce(p_priority,'all') = 'all'
        or n.priority = p_priority
      )
      and (
        coalesce(p_status,'all') = 'all'
        or (p_status = 'unread' and n.is_read = false)
        or (p_status = 'read' and n.is_read = true)
      )
      and (
        p_branch_id is null
        or n.branch_id = p_branch_id
      )
      and (
        coalesce(p_date,'all') = 'all'
        or (p_date = 'today' and n.created_at >= date_trunc('day', now()))
        or (p_date = '7days' and n.created_at >= now() - interval '7 days')
        or (p_date = '30days' and n.created_at >= now() - interval '30 days')
      )
  ),
  counted as (
    select count(*)::bigint total
    from filtered
  ),
  paged as (
    select *
    from filtered
    order by created_at desc
    limit v_page_size
    offset ((v_page - 1) * v_page_size)
  )
  select
    coalesce((select total from counted),0),
    coalesce(
      (
        select jsonb_agg(
          jsonb_build_object(
            'id', p.id,
            'shop_id', p.shop_id,
            'shop_user_id', p.shop_user_id,
            'branch_id', p.branch_id,
            'branch_name', p.branch_name,
            'category', p.category,
            'notification_type', p.notification_type,
            'priority', p.priority,
            'title', p.title,
            'message', p.message,
            'related_module', p.related_module,
            'related_record_id', p.related_record_id,
            'metadata', p.metadata,
            'is_read', p.is_read,
            'read_at', p.read_at,
            'dismissed_at', p.dismissed_at,
            'created_at', p.created_at,
            'updated_at', p.updated_at
          )
          order by p.created_at desc
        )
        from paged p
      ),
      '[]'::jsonb
    )
  into v_count, v_rows;

  return jsonb_build_object(
    'notifications', v_rows,
    'count', v_count,
    'page', v_page,
    'page_size', v_page_size,
    'total_pages', greatest(ceil(v_count::numeric / v_page_size)::integer,1)
  );
end;
$$;

revoke all on function public.billnivo_notification_list(
  text,text,text,text,text,uuid,integer,integer
) from public;
grant execute on function public.billnivo_notification_list(
  text,text,text,text,text,uuid,integer,integer
) to authenticated;

-- ------------------------------------------------------------
-- Notification statistics.
-- ------------------------------------------------------------
create or replace function public.billnivo_notification_stats()
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_shop_user uuid := public.billnivo_current_shop_user_id();
begin
  if v_shop_user is null then
    raise exception 'Authentication required';
  end if;

  return (
    select jsonb_build_object(
      'all_notifications',
        count(*)::bigint,
      'unread',
        count(*) filter (where is_read = false)::bigint,
      'important',
        count(*) filter (where priority in ('high','critical'))::bigint,
      'today',
        count(*) filter (where created_at >= date_trunc('day', now()))::bigint
    )
    from public.notifications
    where shop_user_id = v_shop_user
      and dismissed_at is null
  );
end;
$$;

revoke all on function public.billnivo_notification_stats() from public;
grant execute on function public.billnivo_notification_stats() to authenticated;

-- ------------------------------------------------------------
-- Preferences: return a complete category matrix even before
-- explicit rows exist.
-- ------------------------------------------------------------
create or replace function public.billnivo_notification_preferences()
returns table (
  category text,
  in_app_enabled boolean
)
language sql
security definer
set search_path = public, pg_temp
as $$
  with categories(category) as (
    values
      ('inventory'),
      ('sales'),
      ('purchases'),
      ('payments'),
      ('expenses'),
      ('users'),
      ('branches'),
      ('system')
  ),
  current_user_row as (
    select
      su.id as shop_user_id
    from public.shop_users su
    where su.id = public.billnivo_current_shop_user_id()
  )
  select
    c.category,
    coalesce(np.in_app_enabled, true)
  from categories c
  cross join current_user_row cu
  left join public.notification_preferences np
    on np.shop_user_id = cu.shop_user_id
   and np.category = c.category
  order by c.category;
$$;

revoke all on function public.billnivo_notification_preferences() from public;
grant execute on function public.billnivo_notification_preferences() to authenticated;

create or replace function public.billnivo_save_notification_preferences(
  p_preferences jsonb
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_shop_user uuid := public.billnivo_current_shop_user_id();
  v_shop uuid;
  v_item jsonb;
  v_category text;
  v_enabled boolean;
begin
  if v_shop_user is null then
    raise exception 'Authentication required';
  end if;

  select su.shop_id
  into v_shop
  from public.shop_users su
  where su.id = v_shop_user;

  for v_item in
    select value
    from jsonb_array_elements(coalesce(p_preferences,'[]'::jsonb))
  loop
    v_category := v_item->>'category';
    v_enabled := coalesce((v_item->>'in_app_enabled')::boolean, true);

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
      on conflict (shop_user_id, category)
      do update set
        in_app_enabled = excluded.in_app_enabled,
        updated_at = now();
    end if;
  end loop;
end;
$$;

revoke all on function public.billnivo_save_notification_preferences(jsonb) from public;
grant execute on function public.billnivo_save_notification_preferences(jsonb) to authenticated;

-- ------------------------------------------------------------
-- Realtime publication.
-- Add exactly once.
-- ------------------------------------------------------------
do $$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'notifications'
  ) then
    alter publication supabase_realtime
      add table public.notifications;
  end if;
end $$;

-- Refresh PostgREST after creating RPCs.
notify pgrst, 'reload schema';
