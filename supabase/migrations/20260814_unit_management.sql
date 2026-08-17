-- ============================================================
-- BILLNIVO - UNIT MANAGEMENT
-- Existing table: public.units
-- Existing symbol field confirmed by project: short_name
-- Permission key intentionally reused: products
-- ============================================================

create extension if not exists pg_trgm;

-- UI-required fields not evidenced in the inspected source.
alter table public.units
  add column if not exists description text,
  add column if not exists updated_at timestamptz not null default now();

create index if not exists units_shop_created_idx
  on public.units(shop_id, created_at desc);

create index if not exists units_shop_name_trgm_idx
  on public.units using gin(name gin_trgm_ops);

create unique index if not exists units_shop_name_unique_ci
  on public.units(shop_id, lower(btrim(name)));

create unique index if not exists units_shop_short_name_unique_ci
  on public.units(shop_id, lower(btrim(short_name)));

-- ------------------------------------------------------------
-- Existing permission model: Unit Management belongs to Products.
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
    left join public.shop_user_permissions sup
      on sup.shop_user_id = su.id
     and sup.permission_key = 'products'
    where su.user_id = auth.uid()
      and su.shop_id = p_shop_id
      and su.is_active = true
      and su.deleted_at is null
      and (
        su.role in ('owner','admin')
        or (
          coalesce(sup.enabled,false) = true
          and case lower(p_action)
            when 'view' then coalesce(sup.can_view,false)
            when 'create' then coalesce(sup.can_create,false)
            when 'update' then coalesce(sup.can_update,false)
            when 'delete' then coalesce(sup.can_delete,false)
            else false
          end
        )
      )
  );
$$;

revoke all on function public.billnivo_can_unit_action(uuid,text) from public;
grant execute on function public.billnivo_can_unit_action(uuid,text) to authenticated;

alter table public.units enable row level security;

drop policy if exists units_select_shop_members on public.units;
drop policy if exists units_insert_managers on public.units;
drop policy if exists units_update_managers on public.units;
drop policy if exists units_delete_managers on public.units;

drop policy if exists units_select_billnivo on public.units;
create policy units_select_billnivo
on public.units
for select
to authenticated
using (
  public.billnivo_can_unit_action(shop_id, 'view')
);

drop policy if exists units_insert_billnivo on public.units;
create policy units_insert_billnivo
on public.units
for insert
to authenticated
with check (
  public.billnivo_can_unit_action(shop_id, 'create')
);

drop policy if exists units_update_billnivo on public.units;
create policy units_update_billnivo
on public.units
for update
to authenticated
using (
  public.billnivo_can_unit_action(shop_id, 'update')
)
with check (
  public.billnivo_can_unit_action(shop_id, 'update')
);

drop policy if exists units_delete_billnivo on public.units;
create policy units_delete_billnivo
on public.units
for delete
to authenticated
using (
  public.billnivo_can_unit_action(shop_id, 'delete')
);

-- ------------------------------------------------------------
-- Database-side Unit List.
-- ------------------------------------------------------------
create or replace function public.billnivo_unit_list(
  p_query text default null,
  p_status text default 'all',
  p_sort text default 'newest',
  p_page integer default 1,
  p_page_size integer default 10
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user uuid := auth.uid();
  v_shop uuid;
  v_page integer := greatest(coalesce(p_page,1),1);
  v_page_size integer := least(greatest(coalesce(p_page_size,10),5),100);
  v_count bigint := 0;
  v_rows jsonb := '[]'::jsonb;
begin
  if v_user is null then
    raise exception 'Authentication required';
  end if;

  select su.shop_id
  into v_shop
  from public.shop_users su
  left join public.shop_user_permissions sup
    on sup.shop_user_id = su.id
   and sup.permission_key = 'products'
  where su.user_id = v_user
    and su.is_active = true
    and su.deleted_at is null
    and (
      su.role in ('owner','admin')
      or (
        coalesce(sup.enabled,false) = true
        and coalesce(sup.can_view,false) = true
      )
    )
  order by su.created_at
  limit 1;

  if v_shop is null then
    raise exception 'Permission denied';
  end if;

  with filtered as (
    select
      u.id,
      u.shop_id,
      u.name,
      u.short_name,
      u.description,
      u.is_active,
      u.created_at,
      u.updated_at,
      (
        select count(*)::bigint
        from public.products p
        where p.shop_id = u.shop_id
          and p.unit_id = u.id
      ) as product_count
    from public.units u
    where u.shop_id = v_shop
      and (
        p_query is null
        or btrim(p_query) = ''
        or u.name ilike '%' || p_query || '%'
        or u.short_name ilike '%' || p_query || '%'
      )
      and (
        coalesce(p_status,'all') = 'all'
        or (p_status = 'active' and u.is_active = true)
        or (p_status = 'inactive' and u.is_active = false)
      )
  ),
  counted as (
    select count(*)::bigint as total
    from filtered
  ),
  paged as (
    select *
    from filtered
    order by
      case when p_sort = 'name_asc' then lower(name) end asc,
      case when p_sort = 'name_desc' then lower(name) end desc,
      case when p_sort = 'products_desc' then product_count end desc,
      case when p_sort = 'products_asc' then product_count end asc,
      case when p_sort = 'oldest' then created_at end asc,
      case when coalesce(p_sort,'newest') = 'newest' then created_at end desc,
      created_at desc
    limit v_page_size
    offset ((v_page - 1) * v_page_size)
  )
  select
    coalesce((select total from counted),0),
    coalesce(
      (
        select jsonb_agg(
          jsonb_build_object(
            'id', x.id,
            'shop_id', x.shop_id,
            'name', x.name,
            'short_name', x.short_name,
            'description', x.description,
            'is_active', x.is_active,
            'created_at', x.created_at,
            'updated_at', x.updated_at,
            'product_count', x.product_count
          )
          order by
            case when p_sort = 'name_asc' then lower(x.name) end asc,
            case when p_sort = 'name_desc' then lower(x.name) end desc,
            case when p_sort = 'products_desc' then x.product_count end desc,
            case when p_sort = 'products_asc' then x.product_count end asc,
            case when p_sort = 'oldest' then x.created_at end asc,
            case when coalesce(p_sort,'newest') = 'newest' then x.created_at end desc,
            x.created_at desc
        )
        from paged x
      ),
      '[]'::jsonb
    )
  into v_count, v_rows;

  return jsonb_build_object(
    'units', v_rows,
    'count', v_count,
    'page', v_page,
    'page_size', v_page_size,
    'total_pages', greatest(ceil(v_count::numeric / v_page_size)::integer,1)
  );
end;
$$;

revoke all on function public.billnivo_unit_list(text,text,text,integer,integer) from public;
grant execute on function public.billnivo_unit_list(text,text,text,integer,integer) to authenticated;

-- ------------------------------------------------------------
-- Summary cards.
-- ------------------------------------------------------------
create or replace function public.billnivo_unit_stats()
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user uuid := auth.uid();
  v_shop uuid;
  v_total bigint := 0;
  v_active bigint := 0;
  v_inactive bigint := 0;
  v_products bigint := 0;
begin
  if v_user is null then
    raise exception 'Authentication required';
  end if;

  select su.shop_id
  into v_shop
  from public.shop_users su
  left join public.shop_user_permissions sup
    on sup.shop_user_id = su.id
   and sup.permission_key = 'products'
  where su.user_id = v_user
    and su.is_active = true
    and su.deleted_at is null
    and (
      su.role in ('owner','admin')
      or (
        coalesce(sup.enabled,false) = true
        and coalesce(sup.can_view,false) = true
      )
    )
  order by su.created_at
  limit 1;

  if v_shop is null then
    raise exception 'Permission denied';
  end if;

  select
    count(*)::bigint,
    count(*) filter (where is_active)::bigint,
    count(*) filter (where not is_active)::bigint
  into
    v_total,
    v_active,
    v_inactive
  from public.units
  where shop_id = v_shop;

  select count(*)::bigint
  into v_products
  from public.products
  where shop_id = v_shop
    and unit_id is not null;

  return jsonb_build_object(
    'total_units', coalesce(v_total,0),
    'active_units', coalesce(v_active,0),
    'inactive_units', coalesce(v_inactive,0),
    'products_using_units', coalesce(v_products,0)
  );
end;
$$;

revoke all on function public.billnivo_unit_stats() from public;
grant execute on function public.billnivo_unit_stats() to authenticated;

-- ------------------------------------------------------------
-- Safe delete/archive.
-- ------------------------------------------------------------
create or replace function public.billnivo_delete_or_archive_unit(
  p_unit_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user uuid := auth.uid();
  v_shop uuid;
  v_usage bigint := 0;
begin
  if v_user is null then
    raise exception 'Authentication required';
  end if;

  select su.shop_id
  into v_shop
  from public.shop_users su
  left join public.shop_user_permissions sup
    on sup.shop_user_id = su.id
   and sup.permission_key = 'products'
  where su.user_id = v_user
    and su.is_active = true
    and su.deleted_at is null
    and (
      su.role in ('owner','admin')
      or (
        coalesce(sup.enabled,false) = true
        and coalesce(sup.can_delete,false) = true
      )
    )
  order by su.created_at
  limit 1;

  if v_shop is null then
    raise exception 'Permission denied';
  end if;

  if not exists (
    select 1
    from public.units
    where id = p_unit_id
      and shop_id = v_shop
  ) then
    raise exception 'Unit not found';
  end if;

  select count(*)::bigint
  into v_usage
  from public.products
  where shop_id = v_shop
    and unit_id = p_unit_id;

  if v_usage > 0 then
    update public.units
    set
      is_active = false,
      updated_at = now()
    where id = p_unit_id
      and shop_id = v_shop;

    return jsonb_build_object(
      'action','archived',
      'product_count',v_usage
    );
  end if;

  delete from public.units
  where id = p_unit_id
    and shop_id = v_shop;

  return jsonb_build_object(
    'action','deleted',
    'product_count',0
  );
end;
$$;

revoke all on function public.billnivo_delete_or_archive_unit(uuid) from public;
grant execute on function public.billnivo_delete_or_archive_unit(uuid) to authenticated;

notify pgrst, 'reload schema';
