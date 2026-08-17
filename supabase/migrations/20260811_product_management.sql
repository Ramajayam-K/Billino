-- Billnivo Product Management
-- Adds only the schema/support missing from Tables(1).sql and keeps
-- products.current_stock + stock_ledger as the canonical inventory model.

create extension if not exists pgcrypto;
create extension if not exists pg_trgm;

-- ---------------------------------------------------------------------------
-- Optional fields visible in the supplied Product UI but absent from base SQL.
-- ---------------------------------------------------------------------------
alter table public.products
  add column if not exists batch_number varchar(100),
  add column if not exists expiry_date date,
  add column if not exists serial_tracking boolean not null default false;

-- Products do not contain supplier_id in the normalized base schema.
create table if not exists public.product_suppliers (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete cascade,
  supplier_id uuid not null references public.suppliers(id) on delete restrict,
  created_at timestamptz not null default now(),
  unique(product_id, supplier_id)
);

create index if not exists products_shop_name_trgm_idx
  on public.products using gin (name gin_trgm_ops);
create index if not exists products_shop_created_idx
  on public.products(shop_id, created_at desc);
create index if not exists products_shop_category_idx
  on public.products(shop_id, category_id);
create index if not exists products_shop_brand_idx
  on public.products(shop_id, brand_id);
create index if not exists products_shop_stock_idx
  on public.products(shop_id, current_stock, minimum_stock);
create index if not exists product_suppliers_shop_product_idx
  on public.product_suppliers(shop_id, product_id);
create index if not exists product_suppliers_shop_supplier_idx
  on public.product_suppliers(shop_id, supplier_id);

-- ---------------------------------------------------------------------------
-- Tenant/role helpers. SECURITY DEFINER avoids RLS recursion in policies.
-- ---------------------------------------------------------------------------
create or replace function public.billnivo_is_shop_member(p_shop_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.shop_users su
    where su.user_id = auth.uid()
      and su.shop_id = p_shop_id
      and su.is_active = true
  );
$$;

create or replace function public.billnivo_can_manage_products(p_shop_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.shop_users su
    where su.user_id = auth.uid()
      and su.shop_id = p_shop_id
      and su.is_active = true
      and su.role in ('owner','admin','manager','inventory')
  );
$$;

grant execute on function public.billnivo_is_shop_member(uuid) to authenticated;
grant execute on function public.billnivo_can_manage_products(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------
alter table public.products enable row level security;
alter table public.categories enable row level security;
alter table public.brands enable row level security;
alter table public.units enable row level security;
alter table public.product_suppliers enable row level security;

-- Products
drop policy if exists products_select_shop_members on public.products;
create policy products_select_shop_members on public.products
for select to authenticated using (public.billnivo_is_shop_member(shop_id));

drop policy if exists products_insert_managers on public.products;
create policy products_insert_managers on public.products
for insert to authenticated with check (public.billnivo_can_manage_products(shop_id));

drop policy if exists products_update_managers on public.products;
create policy products_update_managers on public.products
for update to authenticated using (public.billnivo_can_manage_products(shop_id))
with check (public.billnivo_can_manage_products(shop_id));

drop policy if exists products_delete_managers on public.products;
create policy products_delete_managers on public.products
for delete to authenticated using (public.billnivo_can_manage_products(shop_id));

-- Lookup tables used by Product Management.
do $$
declare t text;
begin
  foreach t in array array['categories','brands','units'] loop
    execute format('drop policy if exists %I on public.%I', t || '_select_shop_members', t);
    execute format('create policy %I on public.%I for select to authenticated using (public.billnivo_is_shop_member(shop_id))', t || '_select_shop_members', t);
    execute format('drop policy if exists %I on public.%I', t || '_insert_managers', t);
    execute format('create policy %I on public.%I for insert to authenticated with check (public.billnivo_can_manage_products(shop_id))', t || '_insert_managers', t);
    execute format('drop policy if exists %I on public.%I', t || '_update_managers', t);
    execute format('create policy %I on public.%I for update to authenticated using (public.billnivo_can_manage_products(shop_id)) with check (public.billnivo_can_manage_products(shop_id))', t || '_update_managers', t);
    execute format('drop policy if exists %I on public.%I', t || '_delete_managers', t);
    execute format('create policy %I on public.%I for delete to authenticated using (public.billnivo_can_manage_products(shop_id))', t || '_delete_managers', t);
  end loop;
end $$;

-- Product/supplier bridge.
drop policy if exists product_suppliers_select_shop_members on public.product_suppliers;
create policy product_suppliers_select_shop_members on public.product_suppliers
for select to authenticated using (public.billnivo_is_shop_member(shop_id));

drop policy if exists product_suppliers_insert_managers on public.product_suppliers;
create policy product_suppliers_insert_managers on public.product_suppliers
for insert to authenticated with check (public.billnivo_can_manage_products(shop_id));

drop policy if exists product_suppliers_update_managers on public.product_suppliers;
create policy product_suppliers_update_managers on public.product_suppliers
for update to authenticated using (public.billnivo_can_manage_products(shop_id))
with check (public.billnivo_can_manage_products(shop_id));

drop policy if exists product_suppliers_delete_managers on public.product_suppliers;
create policy product_suppliers_delete_managers on public.product_suppliers
for delete to authenticated using (public.billnivo_can_manage_products(shop_id));

-- ---------------------------------------------------------------------------
-- Product image bucket. Public images are appropriate for catalogue/POS use;
-- writes remain tenant/role protected.
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'product-images',
  'product-images',
  true,
  2097152,
  array['image/jpeg','image/png','image/webp']
)
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists product_images_insert_managers on storage.objects;
create policy product_images_insert_managers on storage.objects
for insert to authenticated with check (
  bucket_id = 'product-images'
  and public.billnivo_can_manage_products(((storage.foldername(name))[1])::uuid)
);

drop policy if exists product_images_update_managers on storage.objects;
create policy product_images_update_managers on storage.objects
for update to authenticated using (
  bucket_id = 'product-images'
  and public.billnivo_can_manage_products(((storage.foldername(name))[1])::uuid)
)
with check (
  bucket_id = 'product-images'
  and public.billnivo_can_manage_products(((storage.foldername(name))[1])::uuid)
);

drop policy if exists product_images_delete_managers on storage.objects;
create policy product_images_delete_managers on storage.objects
for delete to authenticated using (
  bucket_id = 'product-images'
  and public.billnivo_can_manage_products(((storage.foldername(name))[1])::uuid)
);

-- ---------------------------------------------------------------------------
-- Dashboard/list RPC: true database-side search/filter/sort/pagination,
-- including low-stock column-to-column comparison.
-- ---------------------------------------------------------------------------
create or replace function public.billnivo_product_list(
  p_query text default null,
  p_category_id uuid default null,
  p_brand_id uuid default null,
  p_stock text default 'all',
  p_active text default 'all',
  p_sort text default 'newest',
  p_page integer default 1,
  p_page_size integer default 10
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_shop_id uuid;
  v_page integer := greatest(coalesce(p_page, 1), 1);
  v_page_size integer := least(greatest(coalesce(p_page_size, 10), 5), 100);
  v_count bigint := 0;
  v_products jsonb := '[]'::jsonb;
begin
  select su.shop_id into v_shop_id
  from public.shop_users su
  where su.user_id = auth.uid() and su.is_active = true
  order by su.created_at asc
  limit 1;

  if v_shop_id is null then raise exception 'No active shop access'; end if;

  with filtered as (
    select
      p.*,
      case when c.id is null then null else jsonb_build_object('id', c.id, 'name', c.name) end as category,
      case when b.id is null then null else jsonb_build_object('id', b.id, 'name', b.name) end as brand,
      case when u.id is null then null else jsonb_build_object('id', u.id, 'name', u.name) end as unit
    from public.products p
    left join public.categories c on c.id = p.category_id and c.shop_id = p.shop_id
    left join public.brands b on b.id = p.brand_id and b.shop_id = p.shop_id
    left join public.units u on u.id = p.unit_id and u.shop_id = p.shop_id
    where p.shop_id = v_shop_id
      and (p_query is null or btrim(p_query) = '' or p.name ilike '%' || p_query || '%' or p.sku ilike '%' || p_query || '%' or p.barcode ilike '%' || p_query || '%')
      and (p_category_id is null or p.category_id = p_category_id)
      and (p_brand_id is null or p.brand_id = p_brand_id)
      and (
        p_stock = 'all'
        or (p_stock = 'out_of_stock' and p.track_stock and p.current_stock <= 0)
        or (p_stock = 'low_stock' and p.track_stock and p.current_stock > 0 and p.current_stock <= p.minimum_stock)
        or (p_stock = 'in_stock' and (not p.track_stock or p.current_stock > p.minimum_stock))
      )
      and (
        p_active = 'all'
        or (p_active = 'active' and p.is_active)
        or (p_active = 'inactive' and not p.is_active)
      )
  ), counted as (
    select count(*)::bigint as total from filtered
  ), paged as (
    select * from filtered
    order by
      case when p_sort = 'name_asc' then lower(name) end asc,
      case when p_sort = 'name_desc' then lower(name) end desc,
      case when p_sort = 'price_asc' then selling_price end asc,
      case when p_sort = 'price_desc' then selling_price end desc,
      case when p_sort = 'stock_asc' then current_stock end asc,
      case when p_sort = 'stock_desc' then current_stock end desc,
      case when p_sort = 'oldest' then created_at end asc,
      case when p_sort = 'newest' then created_at end desc,
      created_at desc
    limit v_page_size offset ((v_page - 1) * v_page_size)
  )
  select
    (select total from counted),
    coalesce(jsonb_agg(to_jsonb(paged)), '[]'::jsonb)
  into v_count, v_products
  from paged;

  return jsonb_build_object(
    'products', v_products,
    'count', coalesce(v_count, 0),
    'page', v_page,
    'page_size', v_page_size,
    'total_pages', greatest(ceil(coalesce(v_count, 0)::numeric / v_page_size)::integer, 1)
  );
end;
$$;

create or replace function public.billnivo_product_stats()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare v_shop_id uuid; v_result jsonb;
begin
  select su.shop_id into v_shop_id from public.shop_users su
  where su.user_id = auth.uid() and su.is_active = true order by su.created_at asc limit 1;
  if v_shop_id is null then raise exception 'No active shop access'; end if;

  select jsonb_build_object(
    'total_products', count(*) filter (where p.is_active),
    'inventory_value', coalesce(sum(p.purchase_price * p.current_stock) filter (where p.is_active), 0),
    'low_stock', count(*) filter (where p.is_active and p.track_stock and p.current_stock > 0 and p.current_stock <= p.minimum_stock),
    'out_of_stock', count(*) filter (where p.is_active and p.track_stock and p.current_stock <= 0)
  ) into v_result
  from public.products p where p.shop_id = v_shop_id;
  return v_result;
end;
$$;

create or replace function public.billnivo_category_list()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare v_shop_id uuid; v_result jsonb;
begin
  select su.shop_id into v_shop_id from public.shop_users su
  where su.user_id = auth.uid() and su.is_active = true order by su.created_at asc limit 1;
  if v_shop_id is null then raise exception 'No active shop access'; end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', c.id,
    'shop_id', c.shop_id,
    'name', c.name,
    'description', c.description,
    'is_active', c.is_active,
    'created_at', c.created_at,
    'product_count', coalesce(pc.product_count, 0)
  ) order by c.name), '[]'::jsonb)
  into v_result
  from public.categories c
  left join (
    select category_id, count(*)::integer product_count
    from public.products
    where shop_id = v_shop_id and category_id is not null
    group by category_id
  ) pc on pc.category_id = c.id
  where c.shop_id = v_shop_id;
  return v_result;
end;
$$;

-- ---------------------------------------------------------------------------
-- Atomic Product save. On CREATE it also creates the opening stock ledger row.
-- On UPDATE current_stock and opening_stock history are not silently rewritten.
-- ---------------------------------------------------------------------------
create or replace function public.billnivo_save_product(
  p_product_id uuid,
  p_payload jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_shop_id uuid;
  v_branch_id uuid;
  v_role text;
  v_product_id uuid;
  v_existing public.products%rowtype;
  v_opening numeric(14,3) := coalesce((p_payload->>'opening_stock')::numeric, 0);
  v_supplier_id uuid := nullif(p_payload->>'supplier_id','')::uuid;
  v_category_id uuid := nullif(p_payload->>'category_id','')::uuid;
  v_brand_id uuid := nullif(p_payload->>'brand_id','')::uuid;
  v_unit_id uuid := nullif(p_payload->>'unit_id','')::uuid;
  v_replace_image boolean := coalesce((p_payload->>'replace_image')::boolean, false);
begin
  select su.shop_id, su.branch_id, su.role into v_shop_id, v_branch_id, v_role
  from public.shop_users su
  where su.user_id = v_user_id and su.is_active = true
  order by su.created_at asc limit 1;

  if v_shop_id is null then raise exception 'No active shop access'; end if;
  if v_role not in ('owner','admin','manager','inventory') then raise exception 'Permission denied'; end if;
  if nullif(btrim(p_payload->>'name'),'') is null then raise exception 'Product name is required'; end if;
  if coalesce((p_payload->>'purchase_price')::numeric,0) < 0 then raise exception 'Purchase price cannot be negative'; end if;
  if coalesce((p_payload->>'selling_price')::numeric,0) <= 0 then raise exception 'Selling price must be greater than zero'; end if;
  if v_opening < 0 then raise exception 'Opening stock cannot be negative'; end if;

  if v_category_id is not null and not exists(select 1 from public.categories where id=v_category_id and shop_id=v_shop_id) then raise exception 'Invalid category'; end if;
  if v_brand_id is not null and not exists(select 1 from public.brands where id=v_brand_id and shop_id=v_shop_id) then raise exception 'Invalid brand'; end if;
  if v_unit_id is not null and not exists(select 1 from public.units where id=v_unit_id and shop_id=v_shop_id) then raise exception 'Invalid unit'; end if;
  if v_supplier_id is not null and not exists(select 1 from public.suppliers where id=v_supplier_id and shop_id=v_shop_id) then raise exception 'Invalid supplier'; end if;

  if p_product_id is null then
    insert into public.products (
      shop_id, category_id, brand_id, unit_id, name, sku, barcode, description, image_url,
      purchase_price, selling_price, mrp, tax_rate, opening_stock, current_stock, minimum_stock,
      track_stock, is_active, batch_number, expiry_date, serial_tracking
    ) values (
      v_shop_id, v_category_id, v_brand_id, v_unit_id,
      btrim(p_payload->>'name'), nullif(btrim(p_payload->>'sku'),''), nullif(btrim(p_payload->>'barcode'),''),
      nullif(btrim(p_payload->>'description'),''), nullif(p_payload->>'image_url',''),
      coalesce((p_payload->>'purchase_price')::numeric,0), (p_payload->>'selling_price')::numeric,
      nullif(p_payload->>'mrp','')::numeric, coalesce((p_payload->>'tax_rate')::numeric,0),
      v_opening, v_opening, coalesce((p_payload->>'minimum_stock')::numeric,0),
      coalesce((p_payload->>'track_stock')::boolean,true), coalesce((p_payload->>'is_active')::boolean,true),
      nullif(btrim(p_payload->>'batch_number'),''), nullif(p_payload->>'expiry_date','')::date,
      coalesce((p_payload->>'serial_tracking')::boolean,false)
    ) returning id into v_product_id;

    if v_opening > 0 then
      insert into public.stock_ledger (
        shop_id, branch_id, product_id, transaction_type, reference_type, reference_id,
        quantity_in, quantity_out, balance_after, cost_price, notes, created_by
      ) values (
        v_shop_id, v_branch_id, v_product_id, 'opening', 'product', v_product_id,
        v_opening, 0, v_opening, coalesce((p_payload->>'purchase_price')::numeric,0), 'Opening stock', v_user_id
      );
    end if;
  else
    select * into v_existing from public.products
    where id = p_product_id and shop_id = v_shop_id for update;
    if not found then raise exception 'Product not found'; end if;
    v_product_id := v_existing.id;

    update public.products set
      category_id = v_category_id,
      brand_id = v_brand_id,
      unit_id = v_unit_id,
      name = btrim(p_payload->>'name'),
      sku = nullif(btrim(p_payload->>'sku'),''),
      barcode = nullif(btrim(p_payload->>'barcode'),''),
      description = nullif(btrim(p_payload->>'description'),''),
      image_url = case when v_replace_image then nullif(p_payload->>'image_url','') else v_existing.image_url end,
      purchase_price = coalesce((p_payload->>'purchase_price')::numeric,0),
      selling_price = (p_payload->>'selling_price')::numeric,
      mrp = nullif(p_payload->>'mrp','')::numeric,
      tax_rate = coalesce((p_payload->>'tax_rate')::numeric,0),
      minimum_stock = coalesce((p_payload->>'minimum_stock')::numeric,0),
      track_stock = coalesce((p_payload->>'track_stock')::boolean,true),
      is_active = coalesce((p_payload->>'is_active')::boolean,true),
      batch_number = nullif(btrim(p_payload->>'batch_number'),''),
      expiry_date = nullif(p_payload->>'expiry_date','')::date,
      serial_tracking = coalesce((p_payload->>'serial_tracking')::boolean,false),
      updated_at = now()
    where id = v_product_id;
  end if;

  delete from public.product_suppliers where product_id = v_product_id and shop_id = v_shop_id;
  if v_supplier_id is not null then
    insert into public.product_suppliers(shop_id, product_id, supplier_id)
    values(v_shop_id, v_product_id, v_supplier_id);
  end if;

  return jsonb_build_object('id', v_product_id, 'mode', case when p_product_id is null then 'created' else 'updated' end);
exception
  when unique_violation then
    if sqlerrm ilike '%sku%' then raise exception 'SKU already exists'; end if;
    if sqlerrm ilike '%barcode%' then raise exception 'Barcode already exists'; end if;
    raise;
end;
$$;

create or replace function public.billnivo_set_product_active(p_product_id uuid, p_active boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare v_shop_id uuid; v_role text;
begin
  select su.shop_id, su.role into v_shop_id, v_role from public.shop_users su
  where su.user_id = auth.uid() and su.is_active = true order by su.created_at asc limit 1;
  if v_shop_id is null or v_role not in ('owner','admin','manager','inventory') then raise exception 'Permission denied'; end if;
  update public.products set is_active = p_active, updated_at = now()
  where id = p_product_id and shop_id = v_shop_id;
  if not found then raise exception 'Product not found'; end if;
end;
$$;

create or replace function public.billnivo_delete_or_archive_product(p_product_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare v_shop_id uuid; v_role text; v_used boolean;
begin
  select su.shop_id, su.role into v_shop_id, v_role from public.shop_users su
  where su.user_id = auth.uid() and su.is_active = true order by su.created_at asc limit 1;
  if v_shop_id is null or v_role not in ('owner','admin','manager','inventory') then raise exception 'Permission denied'; end if;
  if not exists(select 1 from public.products where id=p_product_id and shop_id=v_shop_id) then raise exception 'Product not found'; end if;

  select exists(select 1 from public.invoice_items where product_id=p_product_id and shop_id=v_shop_id)
      or exists(select 1 from public.purchase_items where product_id=p_product_id and shop_id=v_shop_id)
      or exists(select 1 from public.stock_ledger where product_id=p_product_id and shop_id=v_shop_id)
  into v_used;

  if v_used then
    update public.products set is_active=false, updated_at=now() where id=p_product_id and shop_id=v_shop_id;
    return jsonb_build_object('action','archived');
  end if;

  delete from public.products where id=p_product_id and shop_id=v_shop_id;
  return jsonb_build_object('action','deleted');
end;
$$;

create or replace function public.billnivo_delete_or_archive_category(p_category_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare v_shop_id uuid; v_role text; v_count bigint;
begin
  select su.shop_id, su.role into v_shop_id, v_role from public.shop_users su
  where su.user_id = auth.uid() and su.is_active = true order by su.created_at asc limit 1;
  if v_shop_id is null or v_role not in ('owner','admin','manager','inventory') then raise exception 'Permission denied'; end if;
  if not exists(select 1 from public.categories where id=p_category_id and shop_id=v_shop_id) then raise exception 'Category not found'; end if;
  select count(*) into v_count from public.products where category_id=p_category_id and shop_id=v_shop_id;
  if v_count > 0 then
    update public.categories set is_active=false, updated_at=now() where id=p_category_id and shop_id=v_shop_id;
    return jsonb_build_object('action','archived');
  end if;
  delete from public.categories where id=p_category_id and shop_id=v_shop_id;
  return jsonb_build_object('action','deleted');
end;
$$;

create or replace function public.billnivo_import_products(p_rows jsonb)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare v_row jsonb; v_count integer := 0;
begin
  if jsonb_typeof(p_rows) <> 'array' then raise exception 'Import payload must be an array'; end if;
  if jsonb_array_length(p_rows) > 1000 then raise exception 'Maximum 1000 products per import'; end if;
  for v_row in select value from jsonb_array_elements(p_rows) loop
    perform public.billnivo_save_product(null, v_row);
    v_count := v_count + 1;
  end loop;
  return v_count;
end;
$$;

grant execute on function public.billnivo_product_list(text,uuid,uuid,text,text,text,integer,integer) to authenticated;
grant execute on function public.billnivo_product_stats() to authenticated;
grant execute on function public.billnivo_category_list() to authenticated;
grant execute on function public.billnivo_save_product(uuid,jsonb) to authenticated;
grant execute on function public.billnivo_set_product_active(uuid,boolean) to authenticated;
grant execute on function public.billnivo_delete_or_archive_product(uuid) to authenticated;
grant execute on function public.billnivo_delete_or_archive_category(uuid) to authenticated;
grant execute on function public.billnivo_import_products(jsonb) to authenticated;
