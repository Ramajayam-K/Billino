-- Runtime repair for Product Management.
-- Recreates the stats RPC and adds an atomic tenant-safe category save RPC.

create or replace function public.billnivo_product_stats()
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_shop_id uuid;
begin
  select su.shop_id into v_shop_id from public.shop_users su where su.user_id=auth.uid() and su.is_active=true order by su.created_at asc limit 1;
  if v_shop_id is null then raise exception 'No active shop access'; end if;
  return (select jsonb_build_object(
    'total_products', count(*) filter (where p.is_active),
    'inventory_value', coalesce(sum(p.purchase_price*p.current_stock) filter (where p.is_active),0),
    'low_stock', count(*) filter (where p.is_active and p.track_stock and p.current_stock>0 and p.current_stock<=p.minimum_stock),
    'out_of_stock', count(*) filter (where p.is_active and p.track_stock and p.current_stock<=0)
  ) from public.products p where p.shop_id=v_shop_id);
end; $$;

revoke all on function public.billnivo_product_stats() from public;
grant execute on function public.billnivo_product_stats() to authenticated;

create or replace function public.billnivo_save_category(p_category_id uuid, p_name text, p_description text default null, p_is_active boolean default true)
returns uuid language plpgsql security definer set search_path = public, pg_temp as $$
declare v_shop_id uuid; v_role text; v_id uuid;
begin
  select su.shop_id,su.role into v_shop_id,v_role from public.shop_users su where su.user_id=auth.uid() and su.is_active=true order by su.created_at asc limit 1;
  if v_shop_id is null then raise exception 'No active shop access'; end if;
  if v_role not in ('owner','admin','manager','inventory') then raise exception 'Permission denied'; end if;
  if nullif(btrim(p_name),'') is null then raise exception 'Category name is required'; end if;
  if p_category_id is null then
    insert into public.categories(shop_id,name,description,is_active) values(v_shop_id,btrim(p_name),nullif(btrim(coalesce(p_description,'')),''),coalesce(p_is_active,true)) returning id into v_id;
  else
    update public.categories set name=btrim(p_name),description=nullif(btrim(coalesce(p_description,'')),''),is_active=coalesce(p_is_active,true),updated_at=now() where id=p_category_id and shop_id=v_shop_id returning id into v_id;
    if v_id is null then raise exception 'Category not found'; end if;
  end if;
  return v_id;
exception when unique_violation then raise exception 'Category already exists';
end; $$;

revoke all on function public.billnivo_save_category(uuid,text,text,boolean) from public;
grant execute on function public.billnivo_save_category(uuid,text,text,boolean) to authenticated;
