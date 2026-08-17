-- ============================================================
-- BILLNIVO - SHOP & USER MANAGEMENT
-- Apply after the base Tables(1).sql schema.
-- ============================================================

-- Fields required by the supplied Shop/User UI that are not present
-- in the base schema.
alter table public.shops
  add column if not exists timezone varchar(100) not null default 'Asia/Kolkata';

alter table public.shop_users
  add column if not exists access_type varchar(20) not null default 'password'
    check (access_type in ('password', 'invitation')),
  add column if not exists deleted_at timestamptz,
  add column if not exists deleted_by uuid references auth.users(id) on delete set null;

-- Per-user module permission overrides are not represented in the base schema.
create table if not exists public.shop_user_permissions (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops(id) on delete cascade,
  shop_user_id uuid not null references public.shop_users(id) on delete cascade,
  permission_key varchar(40) not null check (
    permission_key in (
      'dashboard','counters','purchases','stock','pos',
      'customers','expenses','profit','reports','settings'
    )
  ),
  enabled boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (shop_user_id, permission_key)
);

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_trigger
        WHERE tgname = 'shop_user_permissions_set_updated_at'
          AND tgrelid = 'public.shop_user_permissions'::regclass
    ) THEN
        CREATE TRIGGER shop_user_permissions_set_updated_at
        BEFORE UPDATE ON public.shop_user_permissions
        FOR EACH ROW
        EXECUTE FUNCTION public.set_updated_at();
    END IF;
END
$$;

create index if not exists shop_users_shop_active_idx
  on public.shop_users(shop_id, is_active, role)
  where deleted_at is null;
create index if not exists shop_users_shop_search_idx
  on public.shop_users using gin ((coalesce(full_name,'') || ' ' || coalesce(email,'') || ' ' || coalesce(mobile,'')) gin_trgm_ops);
create unique index if not exists shop_users_shop_email_unique
  on public.shop_users(shop_id, lower(email))
  where deleted_at is null and email is not null and btrim(email) <> '';
create index if not exists shop_user_permissions_staff_idx
  on public.shop_user_permissions(shop_user_id, permission_key);

-- Central authorization helper. SECURITY DEFINER avoids recursive RLS while
-- still checking auth.uid() and the requested shop.
create or replace function public.billnivo_has_shop_role(
  p_shop_id uuid,
  p_roles text[]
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
    where su.user_id = auth.uid()
      and su.shop_id = p_shop_id
      and su.is_active = true
      and su.deleted_at is null
      and su.role = any(p_roles)
  );
$$;

revoke all on function public.billnivo_has_shop_role(uuid, text[]) from public;
grant execute on function public.billnivo_has_shop_role(uuid, text[]) to authenticated;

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
        su.role in ('owner','admin')
        or coalesce(sup.enabled, false) = true
      )
  );
$$;

revoke all on function public.billnivo_has_permission(uuid, text) from public;
grant execute on function public.billnivo_has_permission(uuid, text) to authenticated;

-- RLS for Shop/User management records.
alter table public.shops enable row level security;
alter table public.branches enable row level security;
alter table public.shop_users enable row level security;
alter table public.shop_user_permissions enable row level security;

drop policy if exists billnivo_shops_select on public.shops;
create policy billnivo_shops_select on public.shops
for select to authenticated
using (public.billnivo_has_shop_role(id, array['owner','admin','manager','cashier','inventory','accountant']));

drop policy if exists billnivo_shops_update on public.shops;
create policy billnivo_shops_update on public.shops
for update to authenticated
using (public.billnivo_has_shop_role(id, array['owner','admin']))
with check (public.billnivo_has_shop_role(id, array['owner','admin']));

drop policy if exists billnivo_branches_select on public.branches;
create policy billnivo_branches_select on public.branches
for select to authenticated
using (public.billnivo_has_shop_role(shop_id, array['owner','admin','manager','cashier','inventory','accountant']));

drop policy if exists billnivo_shop_users_select on public.shop_users;
create policy billnivo_shop_users_select on public.shop_users
for select to authenticated
using (
  user_id = auth.uid()
  or public.billnivo_has_shop_role(shop_id, array['owner','admin','manager'])
);

drop policy if exists billnivo_shop_users_insert on public.shop_users;
create policy billnivo_shop_users_insert on public.shop_users
for insert to authenticated
with check (public.billnivo_has_shop_role(shop_id, array['owner','admin']));

drop policy if exists billnivo_shop_users_update on public.shop_users;
create policy billnivo_shop_users_update on public.shop_users
for update to authenticated
using (public.billnivo_has_shop_role(shop_id, array['owner','admin']))
with check (public.billnivo_has_shop_role(shop_id, array['owner','admin']));

drop policy if exists billnivo_staff_permissions_select on public.shop_user_permissions;
create policy billnivo_staff_permissions_select on public.shop_user_permissions
for select to authenticated
using (
  public.billnivo_has_shop_role(shop_id, array['owner','admin','manager'])
  or exists (
    select 1 from public.shop_users su
    where su.id = shop_user_id and su.user_id = auth.uid()
  )
);

drop policy if exists billnivo_staff_permissions_insert on public.shop_user_permissions;
create policy billnivo_staff_permissions_insert on public.shop_user_permissions
for insert to authenticated
with check (public.billnivo_has_shop_role(shop_id, array['owner','admin']));

drop policy if exists billnivo_staff_permissions_update on public.shop_user_permissions;
create policy billnivo_staff_permissions_update on public.shop_user_permissions
for update to authenticated
using (public.billnivo_has_shop_role(shop_id, array['owner','admin']))
with check (public.billnivo_has_shop_role(shop_id, array['owner','admin']));

drop policy if exists billnivo_staff_permissions_delete on public.shop_user_permissions;
create policy billnivo_staff_permissions_delete on public.shop_user_permissions
for delete to authenticated
using (public.billnivo_has_shop_role(shop_id, array['owner','admin']));

-- Shop logo bucket. The logo itself is public; writes remain tenant-scoped.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'shop-assets',
  'shop-assets',
  true,
  2097152,
  array['image/png','image/jpeg','image/webp','image/svg+xml']
)
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists billnivo_shop_assets_insert on storage.objects;
create policy billnivo_shop_assets_insert on storage.objects
for insert to authenticated
with check (
  bucket_id = 'shop-assets'
  and exists (
    select 1 from public.shop_users su
    where su.user_id = auth.uid()
      and su.is_active = true
      and su.deleted_at is null
      and su.role in ('owner','admin')
      and name like su.shop_id::text || '/%'
  )
);

drop policy if exists billnivo_shop_assets_update on storage.objects;
create policy billnivo_shop_assets_update on storage.objects
for update to authenticated
using (
  bucket_id = 'shop-assets'
  and exists (
    select 1 from public.shop_users su
    where su.user_id = auth.uid()
      and su.is_active = true
      and su.deleted_at is null
      and su.role in ('owner','admin')
      and name like su.shop_id::text || '/%'
  )
)
with check (
  bucket_id = 'shop-assets'
  and exists (
    select 1 from public.shop_users su
    where su.user_id = auth.uid()
      and su.is_active = true
      and su.deleted_at is null
      and su.role in ('owner','admin')
      and name like su.shop_id::text || '/%'
  )
);

-- Helper used by dashboard statistic cards.
create or replace function public.billnivo_staff_stats()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_shop_id uuid;
  v_role text;
  result jsonb;
begin
  select su.shop_id, su.role
    into v_shop_id, v_role
  from public.shop_users su
  where su.user_id = auth.uid()
    and su.is_active = true
    and su.deleted_at is null
  order by su.created_at
  limit 1;

  if v_shop_id is null or v_role not in ('owner','admin','manager') then
    raise exception 'You do not have permission to view users.';
  end if;

  select jsonb_build_object(
    'total_users', count(*) filter (where deleted_at is null),
    'active_users', count(*) filter (where deleted_at is null and is_active = true),
    'cashiers', count(*) filter (where deleted_at is null and role = 'cashier'),
    'managers', count(*) filter (where deleted_at is null and role in ('owner','admin','manager'))
  ) into result
  from public.shop_users
  where shop_id = v_shop_id;

  return result;
end;
$$;

revoke all on function public.billnivo_staff_stats() from public;
grant execute on function public.billnivo_staff_stats() to authenticated;

create or replace function public.billnivo_assert_staff_actor()
returns table(shop_id uuid, role text, actor_user_id uuid, actor_shop_user_id uuid)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select su.shop_id, su.role, su.user_id, su.id
  from public.shop_users su
  where su.user_id = auth.uid()
    and su.is_active = true
    and su.deleted_at is null
    and su.role in ('owner','admin')
  order by su.created_at
  limit 1;
$$;

revoke all on function public.billnivo_assert_staff_actor() from public;
grant execute on function public.billnivo_assert_staff_actor() to authenticated;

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
begin
  select * into v_actor from public.billnivo_assert_staff_actor();
  if v_actor.shop_id is null then raise exception 'You do not have permission to manage users.'; end if;
  if p_role not in ('owner','admin','manager','cashier','inventory','accountant') then raise exception 'Invalid role.'; end if;
  if p_role = 'owner' and v_actor.role <> 'owner' then raise exception 'Only the owner can assign the owner role.'; end if;
  if p_access_type not in ('password','invitation') then raise exception 'Invalid access type.'; end if;
  if not exists (select 1 from public.branches b where b.id = p_branch_id and b.shop_id = v_actor.shop_id and b.is_active = true) then raise exception 'Invalid branch.'; end if;

  select su.id into v_staff_id
  from public.shop_users su
  where su.shop_id = v_actor.shop_id and su.user_id = p_user_id
  for update;

  if v_staff_id is null then
    insert into public.shop_users (
      shop_id, branch_id, user_id, full_name, mobile, email,
      role, is_active, access_type
    ) values (
      v_actor.shop_id, p_branch_id, p_user_id, btrim(p_full_name),
      nullif(btrim(p_mobile),''), lower(btrim(p_email)), p_role,
      p_is_active, p_access_type
    ) returning id into v_staff_id;
  else
    update public.shop_users
    set branch_id = p_branch_id,
        full_name = btrim(p_full_name),
        mobile = nullif(btrim(p_mobile),''),
        email = lower(btrim(p_email)),
        role = p_role,
        is_active = p_is_active,
        access_type = p_access_type,
        deleted_at = null,
        deleted_by = null
    where id = v_staff_id;
  end if;

  delete from public.shop_user_permissions where shop_user_id = v_staff_id;
  for v_key, v_value in select * from jsonb_each(coalesce(p_permissions, '{}'::jsonb)) loop
    if v_key in ('dashboard','counters','purchases','stock','pos','customers','expenses','profit','reports','settings') then
      insert into public.shop_user_permissions(shop_id, shop_user_id, permission_key, enabled)
      values (v_actor.shop_id, v_staff_id, v_key, coalesce((v_value #>> '{}')::boolean, false));
    end if;
  end loop;

  return v_staff_id;
end;
$$;

revoke all on function public.billnivo_create_staff_membership(uuid,text,text,text,text,uuid,boolean,text,jsonb) from public;
grant execute on function public.billnivo_create_staff_membership(uuid,text,text,text,text,uuid,boolean,text,jsonb) to authenticated;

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
begin
  select * into v_actor from public.billnivo_assert_staff_actor();
  if v_actor.shop_id is null then raise exception 'You do not have permission to manage users.'; end if;

  select * into v_target from public.shop_users
  where id = p_staff_id and shop_id = v_actor.shop_id and deleted_at is null
  for update;
  if v_target.id is null then raise exception 'User not found.'; end if;
  if v_target.role = 'owner' and v_actor.role <> 'owner' then raise exception 'Only the owner can edit the owner account.'; end if;
  if p_role = 'owner' and v_actor.role <> 'owner' then raise exception 'Only the owner can assign the owner role.'; end if;
  if v_target.user_id = auth.uid() and p_is_active = false then raise exception 'You cannot deactivate your own account.'; end if;
  if not exists (select 1 from public.branches b where b.id = p_branch_id and b.shop_id = v_actor.shop_id and b.is_active = true) then raise exception 'Invalid branch.'; end if;

  update public.shop_users
  set full_name = btrim(p_full_name),
      mobile = nullif(btrim(p_mobile),''),
      email = lower(btrim(p_email)),
      role = p_role,
      branch_id = p_branch_id,
      is_active = p_is_active,
      access_type = p_access_type
  where id = p_staff_id;

  delete from public.shop_user_permissions where shop_user_id = p_staff_id;
  for v_key, v_value in select * from jsonb_each(coalesce(p_permissions, '{}'::jsonb)) loop
    if v_key in ('dashboard','counters','purchases','stock','pos','customers','expenses','profit','reports','settings') then
      insert into public.shop_user_permissions(shop_id, shop_user_id, permission_key, enabled)
      values (v_actor.shop_id, p_staff_id, v_key, coalesce((v_value #>> '{}')::boolean, false));
    end if;
  end loop;
end;
$$;

revoke all on function public.billnivo_update_staff(uuid,text,text,text,text,uuid,boolean,text,jsonb) from public;
grant execute on function public.billnivo_update_staff(uuid,text,text,text,text,uuid,boolean,text,jsonb) to authenticated;

create or replace function public.billnivo_set_staff_status(p_staff_id uuid, p_active boolean)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_actor record;
  v_target public.shop_users%rowtype;
begin
  select * into v_actor from public.billnivo_assert_staff_actor();
  if v_actor.shop_id is null then raise exception 'You do not have permission to manage users.'; end if;
  select * into v_target from public.shop_users where id = p_staff_id and shop_id = v_actor.shop_id and deleted_at is null for update;
  if v_target.id is null then raise exception 'User not found.'; end if;
  if v_target.role = 'owner' then raise exception 'The owner account cannot be deactivated.'; end if;
  if v_target.user_id = auth.uid() and p_active = false then raise exception 'You cannot deactivate your own account.'; end if;
  update public.shop_users set is_active = p_active where id = p_staff_id;
end;
$$;

revoke all on function public.billnivo_set_staff_status(uuid, boolean) from public;
grant execute on function public.billnivo_set_staff_status(uuid, boolean) to authenticated;

create or replace function public.billnivo_archive_staff(p_staff_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_actor record;
  v_target public.shop_users%rowtype;
begin
  select * into v_actor from public.billnivo_assert_staff_actor();
  if v_actor.shop_id is null then raise exception 'You do not have permission to manage users.'; end if;
  select * into v_target from public.shop_users where id = p_staff_id and shop_id = v_actor.shop_id and deleted_at is null for update;
  if v_target.id is null then raise exception 'User not found.'; end if;
  if v_target.role = 'owner' then raise exception 'The owner account cannot be deleted.'; end if;
  if v_target.user_id = auth.uid() then raise exception 'You cannot delete your own account.'; end if;
  update public.shop_users
  set is_active = false, deleted_at = now(), deleted_by = auth.uid()
  where id = p_staff_id;
end;
$$;

revoke all on function public.billnivo_archive_staff(uuid) from public;
grant execute on function public.billnivo_archive_staff(uuid) to authenticated;
