    -- Product <-> Supplier relation required because products has no supplier_id.

create table if not exists public.product_suppliers (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete cascade,
  supplier_id uuid not null references public.suppliers(id) on delete restrict,
  created_at timestamptz not null default now(),
  unique (product_id, supplier_id)
);

create index if not exists product_suppliers_shop_id_idx
  on public.product_suppliers(shop_id);

create index if not exists product_suppliers_product_id_idx
  on public.product_suppliers(product_id);

create index if not exists product_suppliers_supplier_id_idx
  on public.product_suppliers(supplier_id);

alter table public.product_suppliers enable row level security;

-- These policies assume shop_users.user_id points to auth.users.id.
-- If your existing shop_users auth column has another name, adapt that one identifier.

drop policy if exists "product_suppliers_select_shop_members"
  on public.product_suppliers;

create policy "product_suppliers_select_shop_members"
on public.product_suppliers
for select
to authenticated
using (
  exists (
    select 1
    from public.shop_users su
    where su.user_id = auth.uid()
      and su.shop_id = product_suppliers.shop_id
  )
);

drop policy if exists "product_suppliers_insert_shop_members"
  on public.product_suppliers;

create policy "product_suppliers_insert_shop_members"
on public.product_suppliers
for insert
to authenticated
with check (
  exists (
    select 1
    from public.shop_users su
    where su.user_id = auth.uid()
      and su.shop_id = product_suppliers.shop_id
  )
);

drop policy if exists "product_suppliers_update_shop_members"
  on public.product_suppliers;

create policy "product_suppliers_update_shop_members"
on public.product_suppliers
for update
to authenticated
using (
  exists (
    select 1
    from public.shop_users su
    where su.user_id = auth.uid()
      and su.shop_id = product_suppliers.shop_id
  )
)
with check (
  exists (
    select 1
    from public.shop_users su
    where su.user_id = auth.uid()
      and su.shop_id = product_suppliers.shop_id
  )
);

drop policy if exists "product_suppliers_delete_shop_members"
  on public.product_suppliers;

create policy "product_suppliers_delete_shop_members"
on public.product_suppliers
for delete
to authenticated
using (
  exists (
    select 1
    from public.shop_users su
    where su.user_id = auth.uid()
      and su.shop_id = product_suppliers.shop_id
  )
);


-- ---------------------------------------------------------------------------
-- Product image storage
-- ---------------------------------------------------------------------------

insert into storage.buckets (
  id,
  name,
  public,
  file_size_limit,
  allowed_mime_types
)
values (
  'product-images',
  'product-images',
  true,
  2097152,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;


-- Files are stored under:
--   <shop_id>/<generated-file-name>
--
-- The first folder component therefore identifies the owning shop.

drop policy if exists "product_images_insert_shop_members"
  on storage.objects;

create policy "product_images_insert_shop_members"
on storage.objects
for insert
to authenticated
with check (
  bucket_id = 'product-images'
  and exists (
    select 1
    from public.shop_users su
    where su.user_id = auth.uid()
      and su.shop_id::text = (storage.foldername(name))[1]
  )
);

drop policy if exists "product_images_update_shop_members"
  on storage.objects;

create policy "product_images_update_shop_members"
on storage.objects
for update
to authenticated
using (
  bucket_id = 'product-images'
  and exists (
    select 1
    from public.shop_users su
    where su.user_id = auth.uid()
      and su.shop_id::text = (storage.foldername(name))[1]
  )
)
with check (
  bucket_id = 'product-images'
  and exists (
    select 1
    from public.shop_users su
    where su.user_id = auth.uid()
      and su.shop_id::text = (storage.foldername(name))[1]
  )
);

drop policy if exists "product_images_delete_shop_members"
  on storage.objects;

create policy "product_images_delete_shop_members"
on storage.objects
for delete
to authenticated
using (
  bucket_id = 'product-images'
  and exists (
    select 1
    from public.shop_users su
    where su.user_id = auth.uid()
      and su.shop_id::text = (storage.foldername(name))[1]
  )
);