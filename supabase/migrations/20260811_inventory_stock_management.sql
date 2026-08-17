-- ============================================================
-- BILLNIVO
-- Inventory & Stock Management support
-- ============================================================

-- Reuse the authorization helper introduced by supplier/purchase management.
-- This migration assumes public.billnivo_has_shop_role(uuid, text[]) exists.

alter table public.products enable row level security;
alter table public.stock_ledger enable row level security;

create index if not exists products_inventory_shop_category_idx
  on public.products(shop_id, category_id, is_active);

create index if not exists products_inventory_shop_stock_idx
  on public.products(shop_id, current_stock, minimum_stock)
  where is_active = true and track_stock = true;

create index if not exists stock_ledger_shop_product_created_idx
  on public.stock_ledger(shop_id, product_id, created_at desc);

create index if not exists stock_ledger_shop_type_created_idx
  on public.stock_ledger(shop_id, transaction_type, created_at desc);

-- ============================================================
-- Inventory list: database-side search/filter/sort/pagination
-- ============================================================

create or replace function public.billnivo_inventory_list(
  p_shop_id uuid,
  p_search text default null,
  p_category_id uuid default null,
  p_supplier_id uuid default null,
  p_stock_status text default 'all',
  p_sort text default 'name_asc',
  p_offset integer default 0,
  p_limit integer default 20
)
returns table (
  id uuid,
  name varchar,
  sku varchar,
  barcode varchar,
  image_url text,
  category_id uuid,
  category_name varchar,
  unit_name varchar,
  current_stock numeric,
  minimum_stock numeric,
  purchase_price numeric,
  selling_price numeric,
  stock_investment numeric,
  potential_sales_value numeric,
  track_stock boolean,
  is_active boolean,
  updated_at timestamptz,
  total_count bigint
)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
begin
  if not public.billnivo_has_shop_role(
    p_shop_id,
    array['owner','admin','manager','inventory','accountant']
  ) then
    raise exception 'permission denied' using errcode = '42501';
  end if;

  if p_stock_status not in ('all','in_stock','low_stock','out_of_stock') then
    raise exception 'invalid stock status' using errcode = '22023';
  end if;

  if p_sort not in ('name_asc','name_desc','stock_asc','stock_desc','investment_desc','updated_desc') then
    raise exception 'invalid sort' using errcode = '22023';
  end if;

  return query
  select
    p.id,
    p.name,
    p.sku,
    p.barcode,
    p.image_url,
    p.category_id,
    c.name as category_name,
    u.short_name as unit_name,
    p.current_stock,
    p.minimum_stock,
    p.purchase_price,
    p.selling_price,
    round(p.current_stock * p.purchase_price, 2) as stock_investment,
    round(p.current_stock * p.selling_price, 2) as potential_sales_value,
    p.track_stock,
    p.is_active,
    p.updated_at,
    count(*) over() as total_count
  from public.products p
  left join public.categories c
    on c.id = p.category_id and c.shop_id = p.shop_id
  left join public.units u
    on u.id = p.unit_id and u.shop_id = p.shop_id
  where p.shop_id = p_shop_id
    and p.is_active = true
    and (
      p_search is null
      or p.name ilike '%' || p_search || '%'
      or coalesce(p.sku, '') ilike '%' || p_search || '%'
      or coalesce(p.barcode, '') ilike '%' || p_search || '%'
    )
    and (p_category_id is null or p.category_id = p_category_id)
    and (
      p_supplier_id is null
      or exists (
        select 1
        from public.product_suppliers ps
        where ps.shop_id = p_shop_id
          and ps.product_id = p.id
          and ps.supplier_id = p_supplier_id
      )
      or exists (
        select 1
        from public.purchase_items pi
        join public.purchases pu
          on pu.id = pi.purchase_id
         and pu.shop_id = pi.shop_id
        where pi.shop_id = p_shop_id
          and pi.product_id = p.id
          and pu.supplier_id = p_supplier_id
          and pu.status <> 'cancelled'
      )
    )
    and (
      p_stock_status = 'all'
      or (p_stock_status = 'out_of_stock' and p.track_stock = true and p.current_stock <= 0)
      or (p_stock_status = 'low_stock' and p.track_stock = true and p.current_stock > 0 and p.current_stock <= p.minimum_stock)
      or (p_stock_status = 'in_stock' and (p.track_stock = false or p.current_stock > p.minimum_stock))
    )
  order by
    case when p_sort = 'name_asc' then lower(p.name) end asc,
    case when p_sort = 'name_desc' then lower(p.name) end desc,
    case when p_sort = 'stock_asc' then p.current_stock end asc,
    case when p_sort = 'stock_desc' then p.current_stock end desc,
    case when p_sort = 'investment_desc' then (p.current_stock * p.purchase_price) end desc,
    case when p_sort = 'updated_desc' then p.updated_at end desc,
    p.id
  offset greatest(p_offset, 0)
  limit least(greatest(p_limit, 1), 5000);
end;
$$;

revoke all on function public.billnivo_inventory_list(uuid,text,uuid,uuid,text,text,integer,integer) from public;
grant execute on function public.billnivo_inventory_list(uuid,text,uuid,uuid,text,text,integer,integer) to authenticated;

-- ============================================================
-- Inventory dashboard aggregates
-- ============================================================

create or replace function public.billnivo_inventory_stats(p_shop_id uuid)
returns table (
  total_products bigint,
  total_stock_units numeric,
  stock_investment numeric,
  potential_sales_value numeric,
  low_stock_count bigint,
  out_of_stock_count bigint
)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
begin
  if not public.billnivo_has_shop_role(
    p_shop_id,
    array['owner','admin','manager','inventory','accountant']
  ) then
    raise exception 'permission denied' using errcode = '42501';
  end if;

  return query
  select
    count(*)::bigint,
    coalesce(sum(case when p.track_stock then p.current_stock else 0 end), 0)::numeric,
    coalesce(sum(case when p.track_stock then p.current_stock * p.purchase_price else 0 end), 0)::numeric,
    coalesce(sum(case when p.track_stock then p.current_stock * p.selling_price else 0 end), 0)::numeric,
    count(*) filter (where p.track_stock and p.current_stock > 0 and p.current_stock <= p.minimum_stock)::bigint,
    count(*) filter (where p.track_stock and p.current_stock <= 0)::bigint
  from public.products p
  where p.shop_id = p_shop_id
    and p.is_active = true;
end;
$$;

revoke all on function public.billnivo_inventory_stats(uuid) from public;
grant execute on function public.billnivo_inventory_stats(uuid) to authenticated;

-- ============================================================
-- Stock ledger with product, user and human-readable reference
-- ============================================================

create or replace function public.billnivo_stock_ledger_list(
  p_shop_id uuid,
  p_product_id uuid default null,
  p_search text default null,
  p_transaction_type text default null,
  p_offset integer default 0,
  p_limit integer default 25
)
returns table (
  id uuid,
  product_id uuid,
  product_name varchar,
  sku varchar,
  transaction_type varchar,
  reference_type varchar,
  reference_id uuid,
  reference_number text,
  quantity_in numeric,
  quantity_out numeric,
  balance_after numeric,
  cost_price numeric,
  notes text,
  created_by uuid,
  created_by_name varchar,
  created_at timestamptz,
  total_count bigint
)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
begin
  if not public.billnivo_has_shop_role(
    p_shop_id,
    array['owner','admin','manager','inventory','accountant']
  ) then
    raise exception 'permission denied' using errcode = '42501';
  end if;

  return query
  select
    sl.id,
    sl.product_id,
    p.name as product_name,
    p.sku,
    sl.transaction_type,
    sl.reference_type,
    sl.reference_id,
    case
      when sl.reference_type = 'purchase' then (
        select pu.purchase_number::text from public.purchases pu
        where pu.id = sl.reference_id and pu.shop_id = p_shop_id
      )
      when sl.reference_type in ('invoice','sale') then (
        select i.invoice_number::text from public.invoices i
        where i.id = sl.reference_id and i.shop_id = p_shop_id
      )
      when sl.reference_type = 'manual_adjustment' then 'ADJ-' || upper(left(sl.id::text, 8))
      when sl.reference_id is not null then upper(coalesce(sl.reference_type, 'REF')) || '-' || upper(left(sl.reference_id::text, 8))
      else null
    end as reference_number,
    sl.quantity_in,
    sl.quantity_out,
    sl.balance_after,
    sl.cost_price,
    sl.notes,
    sl.created_by,
    su.full_name as created_by_name,
    sl.created_at,
    count(*) over() as total_count
  from public.stock_ledger sl
  join public.products p
    on p.id = sl.product_id and p.shop_id = sl.shop_id
  left join public.shop_users su
    on su.user_id = sl.created_by and su.shop_id = sl.shop_id
  where sl.shop_id = p_shop_id
    and (p_product_id is null or sl.product_id = p_product_id)
    and (p_transaction_type is null or sl.transaction_type = p_transaction_type)
    and (
      p_search is null
      or p.name ilike '%' || p_search || '%'
      or coalesce(p.sku, '') ilike '%' || p_search || '%'
      or coalesce(sl.reference_type, '') ilike '%' || p_search || '%'
      or coalesce(sl.notes, '') ilike '%' || p_search || '%'
      or sl.id::text ilike '%' || p_search || '%'
    )
  order by sl.created_at desc, sl.id desc
  offset greatest(p_offset, 0)
  limit least(greatest(p_limit, 1), 100);
end;
$$;

revoke all on function public.billnivo_stock_ledger_list(uuid,uuid,text,text,integer,integer) from public;
grant execute on function public.billnivo_stock_ledger_list(uuid,uuid,text,text,integer,integer) to authenticated;

-- ============================================================
-- Atomic manual stock adjustment
-- products.current_stock + stock_ledger succeed/fail together.
-- ============================================================

create or replace function public.billnivo_adjust_stock(
  p_shop_id uuid,
  p_branch_id uuid,
  p_product_id uuid,
  p_direction text,
  p_quantity numeric,
  p_reason text,
  p_notes text default null
)
returns table (
  ledger_id uuid,
  new_stock numeric
)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_product public.products%rowtype;
  v_new_stock numeric(14,3);
  v_type varchar(30);
  v_ledger_id uuid := gen_random_uuid();
  v_note text;
begin
  if not public.billnivo_has_shop_role(
    p_shop_id,
    array['owner','admin','manager','inventory']
  ) then
    raise exception 'permission denied' using errcode = '42501';
  end if;

  if p_direction not in ('increase','decrease') then
    raise exception 'invalid adjustment direction' using errcode = '22023';
  end if;

  if p_quantity is null or p_quantity <= 0 then
    raise exception 'quantity must be greater than zero' using errcode = '22023';
  end if;

  if p_reason not in ('correction','damaged','lost','expired','return','other') then
    raise exception 'invalid adjustment reason' using errcode = '22023';
  end if;

  select * into v_product
  from public.products
  where id = p_product_id
    and shop_id = p_shop_id
  for update;

  if not found then
    raise exception 'product not found' using errcode = 'P0002';
  end if;

  if not v_product.is_active then
    raise exception 'inactive product' using errcode = 'P0001';
  end if;

  if not v_product.track_stock then
    raise exception 'stock tracking is disabled for this product' using errcode = 'P0001';
  end if;

  if p_direction = 'decrease' and p_quantity > v_product.current_stock then
    raise exception 'insufficient stock' using errcode = 'P0001';
  end if;

  v_new_stock := case
    when p_direction = 'increase' then v_product.current_stock + p_quantity
    else v_product.current_stock - p_quantity
  end;

  v_type := case
    when p_direction = 'increase' then 'adjustment_in'
    when p_reason = 'damaged' then 'damaged'
    when p_reason = 'lost' then 'lost'
    when p_reason = 'expired' then 'expired'
    else 'adjustment_out'
  end;

  v_note := concat_ws(
    ' · ',
    'Reason: ' || initcap(replace(p_reason, '_', ' ')),
    nullif(btrim(coalesce(p_notes, '')), '')
  );

  update public.products
  set current_stock = v_new_stock,
      updated_at = now()
  where id = p_product_id
    and shop_id = p_shop_id;

  insert into public.stock_ledger (
    id,
    shop_id,
    branch_id,
    product_id,
    transaction_type,
    reference_type,
    reference_id,
    quantity_in,
    quantity_out,
    balance_after,
    cost_price,
    notes,
    created_by
  ) values (
    v_ledger_id,
    p_shop_id,
    p_branch_id,
    p_product_id,
    v_type,
    'manual_adjustment',
    v_ledger_id,
    case when p_direction = 'increase' then p_quantity else 0 end,
    case when p_direction = 'decrease' then p_quantity else 0 end,
    v_new_stock,
    v_product.purchase_price,
    v_note,
    auth.uid()
  );

  return query select v_ledger_id, v_new_stock;
end;
$$;

revoke all on function public.billnivo_adjust_stock(uuid,uuid,uuid,text,numeric,text,text) from public;
grant execute on function public.billnivo_adjust_stock(uuid,uuid,uuid,text,numeric,text,text) to authenticated;
