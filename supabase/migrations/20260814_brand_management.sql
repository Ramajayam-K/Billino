-- ============================================================
-- BILLNIVO - BRAND MANAGEMENT
-- ============================================================
-- Existing table: public.brands
-- Existing product relationship: products.brand_id -> brands.id
-- Permission key intentionally reused: products
-- ============================================================

create extension if not exists pgcrypto;
create extension if not exists pg_trgm;

-- ------------------------------------------------------------
-- UI fields not evidenced in the inspected project source.
-- Added explicitly and safely for the requested Brand UI.
-- ------------------------------------------------------------
alter table public.brands
  add column if not exists code varchar(80),
  add column if not exists logo_url text,
  add column if not exists description text,
  add column if not exists updated_at timestamptz not null default now();

-- Normalize empty codes so the unique index behaves naturally.
update public.brands
set code = null
where code is not null
  and btrim(code) = '';

create index if not exists brands_shop_created_idx
  on public.brands(shop_id, created_at desc);

create index if not exists brands_shop_name_trgm_idx
  on public.brands using gin(name gin_trgm_ops);

create unique index if not exists brands_shop_name_unique_ci
  on public.brands(shop_id, lower(btrim(name)));

create unique index if not exists brands_shop_code_unique_ci
  on public.brands(shop_id, lower(btrim(code)))
  where code is not null and btrim(code) <> '';

-- ------------------------------------------------------------
-- Action-aware permission helper.
-- Uses products because the existing permission-key constraint
-- does not contain a dedicated brands key.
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
    left join public.shop_user_permissions sup
      on sup.shop_user_id = su.id
     and sup.permission_key = 'products'
    where su.user_id = auth.uid()
      and su.shop_id = p_shop_id
      and su.is_active = true
      and su.deleted_at is null
      and (
        su.role in ('owner', 'admin')
        or (
          coalesce(sup.enabled, false) = true
          and case lower(p_action)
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

revoke all on function public.billnivo_can_brand_action(uuid,text) from public;
grant execute on function public.billnivo_can_brand_action(uuid,text) to authenticated;

-- ------------------------------------------------------------
-- Brand RLS aligned to granular Product permissions.
-- ------------------------------------------------------------
alter table public.brands enable row level security;

drop policy if exists brands_select_shop_members on public.brands;
drop policy if exists brands_insert_managers on public.brands;
drop policy if exists brands_update_managers on public.brands;
drop policy if exists brands_delete_managers on public.brands;

drop policy if exists brands_select_billnivo on public.brands;
create policy brands_select_billnivo
on public.brands
for select
to authenticated
using (
  public.billnivo_can_brand_action(shop_id, 'view')
);

drop policy if exists brands_insert_billnivo on public.brands;
create policy brands_insert_billnivo
on public.brands
for insert
to authenticated
with check (
  public.billnivo_can_brand_action(shop_id, 'create')
);

drop policy if exists brands_update_billnivo on public.brands;
create policy brands_update_billnivo
on public.brands
for update
to authenticated
using (
  public.billnivo_can_brand_action(shop_id, 'update')
)
with check (
  public.billnivo_can_brand_action(shop_id, 'update')
);

drop policy if exists brands_delete_billnivo on public.brands;
create policy brands_delete_billnivo
on public.brands
for delete
to authenticated
using (
  public.billnivo_can_brand_action(shop_id, 'delete')
);

-- ------------------------------------------------------------
-- Brand logo storage bucket.
-- ------------------------------------------------------------
insert into storage.buckets (
  id,
  name,
  public,
  file_size_limit,
  allowed_mime_types
)
values (
  'brand-logos',
  'brand-logos',
  true,
  2097152,
  array[
    'image/jpeg',
    'image/png',
    'image/webp',
    'image/svg+xml'
  ]
)
on conflict (id)
do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists brand_logos_insert_billnivo on storage.objects;
create policy brand_logos_insert_billnivo
on storage.objects
for insert
to authenticated
with check (
  bucket_id = 'brand-logos'
  and public.billnivo_can_brand_action(
    ((storage.foldername(name))[1])::uuid,
    'create'
  )
);

drop policy if exists brand_logos_update_billnivo on storage.objects;
create policy brand_logos_update_billnivo
on storage.objects
for update
to authenticated
using (
  bucket_id = 'brand-logos'
  and public.billnivo_can_brand_action(
    ((storage.foldername(name))[1])::uuid,
    'update'
  )
)
with check (
  bucket_id = 'brand-logos'
  and public.billnivo_can_brand_action(
    ((storage.foldername(name))[1])::uuid,
    'update'
  )
);

drop policy if exists brand_logos_delete_billnivo on storage.objects;
create policy brand_logos_delete_billnivo
on storage.objects
for delete
to authenticated
using (
  bucket_id = 'brand-logos'
  and public.billnivo_can_brand_action(
    ((storage.foldername(name))[1])::uuid,
    'delete'
  )
);

-- ------------------------------------------------------------
-- Database-side Brand List:
-- tenant isolation + search + filter + sorting + pagination
-- + actual product count.
-- ------------------------------------------------------------
create or replace function public.billnivo_brand_list(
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
  v_page integer := greatest(coalesce(p_page, 1), 1);
  v_page_size integer := least(greatest(coalesce(p_page_size, 10), 5), 100);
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
      b.id,
      b.shop_id,
      b.name,
      b.code,
      b.logo_url,
      b.description,
      b.is_active,
      b.created_at,
      b.updated_at,
      (
        select count(*)::bigint
        from public.products p
        where p.shop_id = b.shop_id
          and p.brand_id = b.id
      ) as product_count
    from public.brands b
    where b.shop_id = v_shop
      and (
        p_query is null
        or btrim(p_query) = ''
        or b.name ilike '%' || p_query || '%'
        or coalesce(b.code,'') ilike '%' || p_query || '%'
      )
      and (
        coalesce(p_status,'all') = 'all'
        or (p_status = 'active' and b.is_active = true)
        or (p_status = 'inactive' and b.is_active = false)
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
    coalesce((select total from counted), 0),
    coalesce(
      (
        select jsonb_agg(
          jsonb_build_object(
            'id', x.id,
            'shop_id', x.shop_id,
            'name', x.name,
            'code', x.code,
            'logo_url', x.logo_url,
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
    'brands', v_rows,
    'count', v_count,
    'page', v_page,
    'page_size', v_page_size,
    'total_pages',
      greatest(
        ceil(v_count::numeric / v_page_size)::integer,
        1
      )
  );
end;
$$;

revoke all on function public.billnivo_brand_list(text,text,text,integer,integer) from public;
grant execute on function public.billnivo_brand_list(text,text,text,integer,integer) to authenticated;

-- ------------------------------------------------------------
-- Summary cards.
-- ------------------------------------------------------------
create or replace function public.billnivo_brand_stats()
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
  from public.brands
  where shop_id = v_shop;

  select count(*)::bigint
  into v_products
  from public.products
  where shop_id = v_shop
    and brand_id is not null;

  return jsonb_build_object(
    'total_brands', coalesce(v_total,0),
    'active_brands', coalesce(v_active,0),
    'inactive_brands', coalesce(v_inactive,0),
    'products_with_brands', coalesce(v_products,0)
  );
end;
$$;

revoke all on function public.billnivo_brand_stats() from public;
grant execute on function public.billnivo_brand_stats() to authenticated;

-- ------------------------------------------------------------
-- Delete safely when unused, archive when referenced.
-- ------------------------------------------------------------
create or replace function public.billnivo_delete_or_archive_brand(
  p_brand_id uuid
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
    from public.brands
    where id = p_brand_id
      and shop_id = v_shop
  ) then
    raise exception 'Brand not found';
  end if;

  select count(*)::bigint
  into v_usage
  from public.products
  where shop_id = v_shop
    and brand_id = p_brand_id;

  if v_usage > 0 then
    update public.brands
    set
      is_active = false,
      updated_at = now()
    where id = p_brand_id
      and shop_id = v_shop;

    return jsonb_build_object(
      'action',
      'archived',
      'product_count',
      v_usage
    );
  end if;

  delete from public.brands
  where id = p_brand_id
    and shop_id = v_shop;

  return jsonb_build_object(
    'action',
    'deleted',
    'product_count',
    0
  );
end;
$$;

revoke all on function public.billnivo_delete_or_archive_brand(uuid) from public;
grant execute on function public.billnivo_delete_or_archive_brand(uuid) to authenticated;

-- Make new functions immediately visible to Supabase/PostgREST.
notify pgrst, 'reload schema';
