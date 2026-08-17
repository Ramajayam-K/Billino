-- Billnivo Dashboard + Product + Profit & Loss RPC Repair
-- Generated from the RPC signatures currently used by the Billnivo Next.js services.
-- Run this file in the SAME Supabase project referenced by NEXT_PUBLIC_SUPABASE_URL.
-- This file intentionally creates the required RPCs BEFORE any optional indexes.

-- ============================================================================
-- 0. BASE ACCESS
-- ============================================================================

grant usage on schema public to authenticated;

-- ============================================================================
-- 1. DASHBOARD RPCS
-- ============================================================================

-- Remove only the exact signatures expected by the application so a stale
-- function with a different return type cannot block CREATE OR REPLACE.
drop function if exists public.billnivo_dashboard_branches();
drop function if exists public.billnivo_dashboard_summary(uuid);

create function public.billnivo_dashboard_branches()
returns table(id uuid, name text, code text)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user uuid := auth.uid();
  v_shop uuid;
  v_branch uuid;
begin
  if v_user is null then
    raise exception 'Authentication required';
  end if;

  select su.shop_id, su.branch_id
    into v_shop, v_branch
  from public.shop_users su
  where su.user_id = v_user
    and su.is_active = true
  order by su.created_at
  limit 1;

  if v_shop is null then
    raise exception 'No active shop membership';
  end if;

  if v_branch is not null then
    return query
    select b.id, b.name::text, b.code::text
    from public.branches b
    where b.id = v_branch
      and b.shop_id = v_shop
      and b.is_active = true;
  else
    return query
    select b.id, b.name::text, b.code::text
    from public.branches b
    where b.shop_id = v_shop
      and b.is_active = true
    order by b.is_main desc, b.name;
  end if;
end;
$$;

create function public.billnivo_dashboard_summary(p_branch_id uuid default null)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user uuid := auth.uid();
  v_shop uuid;
  v_member_branch uuid;
  v_role text;
  v_branch uuid;
  v_shop_name text;
  v_branch_name text;
  v_today date := current_date;
  v_yesterday date := current_date - 1;
  sales_today numeric := 0;
  sales_prev numeric := 0;
  profit_today numeric := 0;
  profit_prev numeric := 0;
  expense_today numeric := 0;
  expense_prev numeric := 0;
  inv_today bigint := 0;
  inv_prev bigint := 0;
  customer_due numeric := 0;
  supplier_due numeric := 0;
  stock_investment numeric := 0;
  total_products bigint := 0;
  low_count bigint := 0;
  out_count bigint := 0;
  sales_trend jsonb := '[]'::jsonb;
  pay_break jsonb := '[]'::jsonb;
  recent jsonb := '[]'::jsonb;
  top_products jsonb := '[]'::jsonb;
  low_products jsonb := '[]'::jsonb;
  out_products jsonb := '[]'::jsonb;
  alerts jsonb := '[]'::jsonb;
  cogs_today numeric := 0;
  cogs_prev numeric := 0;
begin
  if v_user is null then raise exception 'Authentication required'; end if;

  select su.shop_id, su.branch_id, su.role
    into v_shop, v_member_branch, v_role
  from public.shop_users su
  where su.user_id = v_user and su.is_active = true
  order by su.created_at
  limit 1;

  if v_shop is null then raise exception 'No active shop membership'; end if;
  if v_role not in ('owner','admin','manager','cashier','inventory','accountant') then
    raise exception 'Permission denied';
  end if;

  v_branch := coalesce(v_member_branch, p_branch_id);

  if v_member_branch is not null and p_branch_id is not null and p_branch_id <> v_member_branch then
    raise exception 'Branch access denied';
  end if;

  if v_branch is not null and not exists (
    select 1 from public.branches b
    where b.id = v_branch and b.shop_id = v_shop and b.is_active = true
  ) then
    raise exception 'Invalid branch';
  end if;

  select s.name into v_shop_name from public.shops s where s.id = v_shop;
  if v_branch is not null then
    select b.name into v_branch_name from public.branches b where b.id = v_branch;
  end if;

  select coalesce(sum(i.total_amount),0), count(*)
    into sales_today, inv_today
  from public.invoices i
  where i.shop_id = v_shop
    and i.status = 'completed'
    and i.payment_status <> 'refunded'
    and i.invoice_date::date = v_today
    and (v_branch is null or i.branch_id = v_branch);

  select coalesce(sum(i.total_amount),0), count(*)
    into sales_prev, inv_prev
  from public.invoices i
  where i.shop_id = v_shop
    and i.status = 'completed'
    and i.payment_status <> 'refunded'
    and i.invoice_date::date = v_yesterday
    and (v_branch is null or i.branch_id = v_branch);

  select coalesce(sum(e.amount),0)
    into expense_today
  from public.expenses e
  where e.shop_id = v_shop
    and e.expense_date = v_today
    and (v_branch is null or e.branch_id = v_branch)
    and (to_jsonb(e)->>'deleted_at') is null;

  select coalesce(sum(e.amount),0)
    into expense_prev
  from public.expenses e
  where e.shop_id = v_shop
    and e.expense_date = v_yesterday
    and (v_branch is null or e.branch_id = v_branch)
    and (to_jsonb(e)->>'deleted_at') is null;

  select coalesce(sum(ii.quantity * ii.cost_price),0)
    into cogs_today
  from public.invoice_items ii
  join public.invoices i on i.id = ii.invoice_id
  where i.shop_id = v_shop
    and i.status = 'completed'
    and i.payment_status <> 'refunded'
    and i.invoice_date::date = v_today
    and (v_branch is null or i.branch_id = v_branch);

  select coalesce(sum(ii.quantity * ii.cost_price),0)
    into cogs_prev
  from public.invoice_items ii
  join public.invoices i on i.id = ii.invoice_id
  where i.shop_id = v_shop
    and i.status = 'completed'
    and i.payment_status <> 'refunded'
    and i.invoice_date::date = v_yesterday
    and (v_branch is null or i.branch_id = v_branch);

  profit_today := sales_today - cogs_today - expense_today;
  profit_prev := sales_prev - cogs_prev - expense_prev;

  select coalesce(sum(i.due_amount),0)
    into customer_due
  from public.invoices i
  where i.shop_id = v_shop
    and i.status = 'completed'
    and i.due_amount > 0
    and (v_branch is null or i.branch_id = v_branch);

  select coalesce(sum(p.due_amount),0)
    into supplier_due
  from public.purchases p
  where p.shop_id = v_shop
    and p.status = 'completed'
    and p.due_amount > 0
    and (v_branch is null or p.branch_id = v_branch);

  select
    coalesce(sum(pr.current_stock * pr.purchase_price),0),
    count(*),
    count(*) filter (where pr.track_stock and pr.current_stock > 0 and pr.current_stock <= pr.minimum_stock),
    count(*) filter (where pr.track_stock and pr.current_stock <= 0)
  into stock_investment, total_products, low_count, out_count
  from public.products pr
  where pr.shop_id = v_shop and pr.is_active = true;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'date', x.d,
        'label', to_char(x.d,'DD Mon'),
        'sales', x.sales,
        'profit', x.profit
      ) order by x.d
    ),
    '[]'::jsonb
  )
  into sales_trend
  from (
    select
      d::date d,
      coalesce((
        select sum(i.total_amount)
        from public.invoices i
        where i.shop_id = v_shop
          and i.status = 'completed'
          and i.payment_status <> 'refunded'
          and i.invoice_date::date = d
          and (v_branch is null or i.branch_id = v_branch)
      ),0) sales,
      coalesce((
        select sum(i.total_amount)
        from public.invoices i
        where i.shop_id = v_shop
          and i.status = 'completed'
          and i.payment_status <> 'refunded'
          and i.invoice_date::date = d
          and (v_branch is null or i.branch_id = v_branch)
      ),0)
      - coalesce((
        select sum(ii.quantity * ii.cost_price)
        from public.invoice_items ii
        join public.invoices i on i.id = ii.invoice_id
        where i.shop_id = v_shop
          and i.status = 'completed'
          and i.payment_status <> 'refunded'
          and i.invoice_date::date = d
          and (v_branch is null or i.branch_id = v_branch)
      ),0)
      - coalesce((
        select sum(e.amount)
        from public.expenses e
        where e.shop_id = v_shop
          and e.expense_date = d
          and (v_branch is null or e.branch_id = v_branch)
          and (to_jsonb(e)->>'deleted_at') is null
      ),0) profit
    from generate_series(v_today - 6, v_today, '1 day') d
  ) x;

  with methods as (
    select p.payment_method method, sum(p.amount) amount
    from public.payments p
    where p.shop_id = v_shop
      and p.status = 'completed'
      and p.payment_method <> 'credit'
      and p.payment_date::date = v_today
      and (v_branch is null or p.branch_id = v_branch)
    group by p.payment_method
    union all
    select 'credit', coalesce(sum(i.due_amount),0)
    from public.invoices i
    where i.shop_id = v_shop
      and i.status = 'completed'
      and i.payment_status <> 'refunded'
      and i.invoice_date::date = v_today
      and (v_branch is null or i.branch_id = v_branch)
    having coalesce(sum(i.due_amount),0) > 0
  ), totals as (
    select coalesce(sum(amount),0) t from methods
  )
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'method', m.method,
        'amount', m.amount,
        'percentage', case when t.t = 0 then 0 else round(m.amount * 100 / t.t,2) end
      ) order by m.amount desc
    ),
    '[]'::jsonb
  )
  into pay_break
  from methods m cross join totals t;

  select coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb)
    into recent
  from (
    select
      i.id,
      i.invoice_number,
      coalesce(c.name,'Walk-in Customer') customer,
      i.total_amount amount,
      coalesce((
        select string_agg(distinct p.payment_method, ', ')
        from public.payments p
        where p.invoice_id = i.id and p.status = 'completed'
      ), 'credit') payment_method,
      i.payment_status,
      i.invoice_date
    from public.invoices i
    left join public.customers c on c.id = i.customer_id
    where i.shop_id = v_shop
      and i.status = 'completed'
      and (v_branch is null or i.branch_id = v_branch)
    order by i.invoice_date desc
    limit 5
  ) x;

  select coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb)
    into top_products
  from (
    select
      ii.product_id id,
      ii.product_name name,
      max(ii.sku) sku,
      sum(ii.quantity) quantity,
      sum(ii.line_total) revenue
    from public.invoice_items ii
    join public.invoices i on i.id = ii.invoice_id
    where i.shop_id = v_shop
      and i.status = 'completed'
      and i.payment_status <> 'refunded'
      and i.invoice_date >= now() - interval '30 days'
      and (v_branch is null or i.branch_id = v_branch)
    group by ii.product_id, ii.product_name
    order by sum(ii.quantity) desc
    limit 5
  ) x;

  select coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb)
    into low_products
  from (
    select p.id, p.name, p.sku, p.current_stock stock, p.minimum_stock
    from public.products p
    where p.shop_id = v_shop
      and p.is_active = true
      and p.track_stock
      and p.current_stock > 0
      and p.current_stock <= p.minimum_stock
    order by p.current_stock asc
    limit 5
  ) x;

  select coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb)
    into out_products
  from (
    select p.id, p.name, p.sku, p.current_stock stock, p.minimum_stock
    from public.products p
    where p.shop_id = v_shop
      and p.is_active = true
      and p.track_stock
      and p.current_stock <= 0
    order by p.name
    limit 5
  ) x;

  alerts := jsonb_build_array(
    jsonb_build_object('type','low_stock','title','Low Stock Alert','detail',low_count || ' products are low on stock.','count',low_count,'href','/inventory?status=low_stock'),
    jsonb_build_object('type','customer_due','title','Customer Payment Due','detail','Outstanding from customers','amount',customer_due,'href','/payments/dues?tab=customers'),
    jsonb_build_object('type','supplier_due','title','Supplier Payment Due','detail','Outstanding to suppliers','amount',supplier_due,'href','/payments/dues?tab=suppliers')
  );

  return jsonb_build_object(
    'shop_name', v_shop_name,
    'branch_name', v_branch_name,
    'generated_at', now(),
    'today_sales', jsonb_build_object('value',sales_today,'previous',sales_prev,'change_percent',case when sales_prev = 0 then null else round((sales_today-sales_prev)*100/sales_prev,2) end),
    'today_profit', jsonb_build_object('value',profit_today,'previous',profit_prev,'change_percent',case when profit_prev = 0 then null else round((profit_today-profit_prev)*100/abs(profit_prev),2) end),
    'today_expenses', jsonb_build_object('value',expense_today,'previous',expense_prev,'change_percent',case when expense_prev = 0 then null else round((expense_today-expense_prev)*100/expense_prev,2) end),
    'today_invoices', jsonb_build_object('value',inv_today,'previous',inv_prev,'change_percent',case when inv_prev = 0 then null else round((inv_today-inv_prev)*100.0/inv_prev,2) end),
    'customer_due', customer_due,
    'supplier_due', supplier_due,
    'stock_investment', stock_investment,
    'total_products', total_products,
    'low_stock_count', low_count,
    'out_of_stock_count', out_count,
    'sales_trend', sales_trend,
    'payment_breakdown', pay_break,
    'recent_invoices', recent,
    'top_products', top_products,
    'low_stock_products', low_products,
    'out_of_stock_products', out_products,
    'alerts', alerts
  );
end;
$$;

revoke all on function public.billnivo_dashboard_branches() from public;
revoke all on function public.billnivo_dashboard_summary(uuid) from public;
grant execute on function public.billnivo_dashboard_branches() to authenticated;
grant execute on function public.billnivo_dashboard_summary(uuid) to authenticated;

-- ============================================================================
-- 2. PRODUCT RPCS
-- ============================================================================

drop function if exists public.billnivo_product_list(text,uuid,uuid,text,text,text,integer,integer);
drop function if exists public.billnivo_product_stats();

create function public.billnivo_product_list(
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
set search_path = public, pg_temp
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
  where su.user_id = auth.uid()
    and su.is_active = true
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
      and (
        p_query is null
        or btrim(p_query) = ''
        or p.name ilike '%' || p_query || '%'
        or p.sku ilike '%' || p_query || '%'
        or p.barcode ilike '%' || p_query || '%'
      )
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
    limit v_page_size
    offset ((v_page - 1) * v_page_size)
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

create function public.billnivo_product_stats()
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_shop_id uuid;
  v_result jsonb;
begin
  select su.shop_id into v_shop_id
  from public.shop_users su
  where su.user_id = auth.uid()
    and su.is_active = true
  order by su.created_at asc
  limit 1;

  if v_shop_id is null then raise exception 'No active shop access'; end if;

  select jsonb_build_object(
    'total_products', count(*) filter (where p.is_active),
    'inventory_value', coalesce(sum(p.purchase_price * p.current_stock) filter (where p.is_active), 0),
    'low_stock', count(*) filter (where p.is_active and p.track_stock and p.current_stock > 0 and p.current_stock <= p.minimum_stock),
    'out_of_stock', count(*) filter (where p.is_active and p.track_stock and p.current_stock <= 0)
  )
  into v_result
  from public.products p
  where p.shop_id = v_shop_id;

  return v_result;
end;
$$;

revoke all on function public.billnivo_product_list(text,uuid,uuid,text,text,text,integer,integer) from public;
revoke all on function public.billnivo_product_stats() from public;
grant execute on function public.billnivo_product_list(text,uuid,uuid,text,text,text,integer,integer) to authenticated;
grant execute on function public.billnivo_product_stats() to authenticated;

-- ============================================================================
-- 3. PROFIT & LOSS RPCS
-- ============================================================================

drop function if exists public.billnivo_profit_loss_report(date,date,uuid);
drop function if exists public.billnivo_profit_loss_branches();

create function public.billnivo_profit_loss_report(
  p_start_date date,
  p_end_date date,
  p_branch_id uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user uuid := auth.uid();
  v_shop uuid;
  v_member_branch uuid;
  v_role text;
  v_branch uuid;
  v_days integer;
  v_prev_start date;
  v_prev_end date;
  v_result jsonb;
begin
  if v_user is null then raise exception 'Authentication required'; end if;
  if p_start_date is null or p_end_date is null or p_start_date > p_end_date then raise exception 'Invalid date range'; end if;
  if p_end_date - p_start_date > 1095 then raise exception 'Date range cannot exceed three years'; end if;

  select su.shop_id, su.branch_id, su.role
    into v_shop, v_member_branch, v_role
  from public.shop_users su
  where su.user_id = v_user and su.is_active = true
  order by su.created_at
  limit 1;

  if v_shop is null then raise exception 'No active shop membership'; end if;
  if v_role not in ('owner','admin','manager','accountant') then raise exception 'Permission denied'; end if;

  if v_member_branch is not null then
    if p_branch_id is not null and p_branch_id <> v_member_branch then
      raise exception 'Branch access denied';
    end if;
    v_branch := v_member_branch;
  else
    v_branch := p_branch_id;
  end if;

  if v_branch is not null and not exists (
    select 1 from public.branches b
    where b.id = v_branch and b.shop_id = v_shop and b.is_active = true
  ) then
    raise exception 'Invalid branch';
  end if;

  v_days := (p_end_date - p_start_date) + 1;
  v_prev_end := p_start_date - 1;
  v_prev_start := v_prev_end - (v_days - 1);

  with
  current_invoices as (
    select i.*
    from public.invoices i
    where i.shop_id = v_shop
      and (v_branch is null or i.branch_id = v_branch)
      and i.status = 'completed'
      and i.payment_status <> 'refunded'
      and i.invoice_date >= p_start_date::timestamptz
      and i.invoice_date < (p_end_date + 1)::timestamptz
  ),
  previous_invoices as (
    select i.*
    from public.invoices i
    where i.shop_id = v_shop
      and (v_branch is null or i.branch_id = v_branch)
      and i.status = 'completed'
      and i.payment_status <> 'refunded'
      and i.invoice_date >= v_prev_start::timestamptz
      and i.invoice_date < (v_prev_end + 1)::timestamptz
  ),
  cur_sales as (
    select
      coalesce(sum(greatest(i.subtotal - i.item_discount - i.invoice_discount + i.round_off, 0)),0)::numeric revenue,
      count(*)::numeric invoice_count
    from current_invoices i
  ),
  cur_cogs as (
    select
      coalesce(sum(ii.quantity * ii.cost_price),0)::numeric cogs,
      coalesce(sum(ii.quantity),0)::numeric units_sold
    from public.invoice_items ii
    join current_invoices i on i.id = ii.invoice_id
  ),
  cur_exp as (
    select coalesce(sum(e.amount),0)::numeric expenses
    from public.expenses e
    where e.shop_id = v_shop
      and (v_branch is null or e.branch_id = v_branch)
      and e.expense_date between p_start_date and p_end_date
      and (to_jsonb(e)->>'deleted_at') is null
  ),
  prev_sales as (
    select
      coalesce(sum(greatest(i.subtotal - i.item_discount - i.invoice_discount + i.round_off,0)),0)::numeric revenue,
      count(*)::numeric invoice_count
    from previous_invoices i
  ),
  prev_cogs as (
    select
      coalesce(sum(ii.quantity * ii.cost_price),0)::numeric cogs,
      coalesce(sum(ii.quantity),0)::numeric units_sold
    from public.invoice_items ii
    join previous_invoices i on i.id = ii.invoice_id
  ),
  prev_exp as (
    select coalesce(sum(e.amount),0)::numeric expenses
    from public.expenses e
    where e.shop_id = v_shop
      and (v_branch is null or e.branch_id = v_branch)
      and e.expense_date between v_prev_start and v_prev_end
      and (to_jsonb(e)->>'deleted_at') is null
  ),
  cur_summary as (
    select
      s.revenue,
      c.cogs,
      (s.revenue - c.cogs) gross_profit,
      case when s.revenue = 0 then 0 else ((s.revenue - c.cogs) / s.revenue) * 100 end gross_margin,
      x.expenses,
      (s.revenue - c.cogs - x.expenses) net_profit,
      case when s.revenue = 0 then 0 else ((s.revenue - c.cogs - x.expenses) / s.revenue) * 100 end net_margin,
      s.invoice_count,
      c.units_sold
    from cur_sales s cross join cur_cogs c cross join cur_exp x
  ),
  prev_summary as (
    select
      s.revenue,
      c.cogs,
      (s.revenue - c.cogs) gross_profit,
      case when s.revenue = 0 then 0 else ((s.revenue - c.cogs) / s.revenue) * 100 end gross_margin,
      x.expenses,
      (s.revenue - c.cogs - x.expenses) net_profit,
      case when s.revenue = 0 then 0 else ((s.revenue - c.cogs - x.expenses) / s.revenue) * 100 end net_margin,
      s.invoice_count,
      c.units_sold
    from prev_sales s cross join prev_cogs c cross join prev_exp x
  ),
  raw_buckets as (
    select gs::date d
    from generate_series(
      p_start_date,
      p_end_date,
      case
        when v_days > 180 then interval '1 month'
        when v_days > 60 then interval '1 week'
        else interval '1 day'
      end
    ) gs
  ),
  buckets as (
    select d, lead(d,1,p_end_date + 1) over(order by d) next_d
    from raw_buckets
  ),
  trend as (
    select
      b.d,
      coalesce((select sum(greatest(i.subtotal-i.item_discount-i.invoice_discount+i.round_off,0)) from current_invoices i where i.invoice_date::date >= b.d and i.invoice_date::date < b.next_d),0) revenue,
      coalesce((select sum(ii.quantity*ii.cost_price) from public.invoice_items ii join current_invoices i on i.id=ii.invoice_id where i.invoice_date::date >= b.d and i.invoice_date::date < b.next_d),0) cogs,
      coalesce((select sum(e.amount) from public.expenses e where e.shop_id=v_shop and (v_branch is null or e.branch_id=v_branch) and e.expense_date >= b.d and e.expense_date < b.next_d and (to_jsonb(e)->>'deleted_at') is null),0) expenses
    from buckets b
  ),
  expense_breakdown as (
    select
      e.category_id,
      coalesce(ec.name,'Uncategorized') category,
      sum(e.amount)::numeric amount
    from public.expenses e
    left join public.expense_categories ec on ec.id = e.category_id
    where e.shop_id = v_shop
      and (v_branch is null or e.branch_id = v_branch)
      and e.expense_date between p_start_date and p_end_date
      and (to_jsonb(e)->>'deleted_at') is null
    group by e.category_id, ec.name
  ),
  expense_breakdown_pct as (
    select
      eb.*,
      case when sum(eb.amount) over() = 0 then 0 else eb.amount / sum(eb.amount) over() * 100 end percentage
    from expense_breakdown eb
  ),
  product_base as (
    select
      ii.product_id,
      ii.product_name product,
      ii.sku,
      sum(ii.quantity)::numeric units_sold,
      sum(
        greatest(ii.quantity * ii.selling_price - ii.discount_amount,0)
        - case
            when i.subtotal - i.item_discount = 0 then 0
            else i.invoice_discount * (
              greatest(ii.quantity * ii.selling_price - ii.discount_amount,0)
              / (i.subtotal - i.item_discount)
            )
          end
      )::numeric revenue,
      sum(ii.quantity * ii.cost_price)::numeric cogs
    from public.invoice_items ii
    join current_invoices i on i.id = ii.invoice_id
    group by ii.product_id, ii.product_name, ii.sku
  ),
  product_profit as (
    select
      *,
      (revenue - cogs)::numeric profit,
      case when revenue = 0 then 0 else ((revenue - cogs) / revenue) * 100 end::numeric margin
    from product_base
  )
  select jsonb_build_object(
    'shopName', (select name from public.shops where id = v_shop),
    'startDate', p_start_date,
    'endDate', p_end_date,
    'branchId', v_branch,
    'generatedAt', now(),
    'summary', (select jsonb_build_object(
      'revenue',revenue,
      'cogs',cogs,
      'grossProfit',gross_profit,
      'grossMargin',gross_margin,
      'expenses',expenses,
      'netProfit',net_profit,
      'netMargin',net_margin,
      'invoiceCount',invoice_count,
      'unitsSold',units_sold
    ) from cur_summary),
    'previousPeriod', (select jsonb_build_object(
      'revenue',revenue,
      'cogs',cogs,
      'grossProfit',gross_profit,
      'grossMargin',gross_margin,
      'expenses',expenses,
      'netProfit',net_profit,
      'netMargin',net_margin,
      'invoiceCount',invoice_count,
      'unitsSold',units_sold
    ) from prev_summary),
    'comparison', (select jsonb_build_object(
      'revenue', case when p.revenue = 0 then null else ((c.revenue-p.revenue)/abs(p.revenue))*100 end,
      'grossProfit', case when p.gross_profit = 0 then null else ((c.gross_profit-p.gross_profit)/abs(p.gross_profit))*100 end,
      'expenses', case when p.expenses = 0 then null else ((c.expenses-p.expenses)/abs(p.expenses))*100 end,
      'netProfit', case when p.net_profit = 0 then null else ((c.net_profit-p.net_profit)/abs(p.net_profit))*100 end
    ) from cur_summary c cross join prev_summary p),
    'trend', coalesce((
      select jsonb_agg(jsonb_build_object(
        'date',d,
        'label',to_char(d,case when v_days > 180 then 'Mon' else 'DD Mon' end),
        'revenue',revenue,
        'grossProfit',revenue-cogs,
        'expenses',expenses,
        'netProfit',revenue-cogs-expenses
      ) order by d)
      from trend
    ),'[]'::jsonb),
    'expenseBreakdown', coalesce((
      select jsonb_agg(jsonb_build_object(
        'categoryId',category_id,
        'category',category,
        'amount',amount,
        'percentage',percentage
      ) order by amount desc)
      from expense_breakdown_pct
    ),'[]'::jsonb),
    'topProducts', coalesce((
      select jsonb_agg(to_jsonb(x))
      from (
        select product_id "productId", product, sku, units_sold "unitsSold", revenue, cogs, profit, margin
        from product_profit
        order by profit desc
        limit 10
      ) x
    ),'[]'::jsonb),
    'lowProfitProducts', coalesce((
      select jsonb_agg(to_jsonb(x))
      from (
        select product_id "productId", product, sku, units_sold "unitsSold", revenue, cogs, profit, margin
        from product_profit
        order by margin asc, profit asc
        limit 10
      ) x
    ),'[]'::jsonb)
  ) into v_result;

  return v_result;
end;
$$;

create function public.billnivo_profit_loss_branches()
returns table(id uuid, name text)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user uuid := auth.uid();
  v_shop uuid;
  v_member_branch uuid;
  v_role text;
begin
  if v_user is null then raise exception 'Authentication required'; end if;

  select su.shop_id, su.branch_id, su.role
    into v_shop, v_member_branch, v_role
  from public.shop_users su
  where su.user_id = v_user and su.is_active = true
  order by su.created_at
  limit 1;

  if v_shop is null or v_role not in ('owner','admin','manager','accountant') then
    raise exception 'Permission denied';
  end if;

  return query
  select b.id, b.name::text
  from public.branches b
  where b.shop_id = v_shop
    and b.is_active = true
    and (v_member_branch is null or b.id = v_member_branch)
  order by b.is_main desc, b.name;
end;
$$;

revoke all on function public.billnivo_profit_loss_report(date,date,uuid) from public;
revoke all on function public.billnivo_profit_loss_branches() from public;
grant execute on function public.billnivo_profit_loss_report(date,date,uuid) to authenticated;
grant execute on function public.billnivo_profit_loss_branches() to authenticated;

-- ============================================================================
-- 4. FORCE POSTGREST TO REFRESH ITS RPC SCHEMA CACHE
-- ============================================================================

notify pgrst, 'reload schema';

-- ============================================================================
-- 5. VERIFICATION
-- The last SELECT should show all six rows with installed = true.
-- ============================================================================

select * from (
  values
    ('dashboard branches', to_regprocedure('public.billnivo_dashboard_branches()') is not null),
    ('dashboard summary', to_regprocedure('public.billnivo_dashboard_summary(uuid)') is not null),
    ('product list', to_regprocedure('public.billnivo_product_list(text,uuid,uuid,text,text,text,integer,integer)') is not null),
    ('product stats', to_regprocedure('public.billnivo_product_stats()') is not null),
    ('profit & loss report', to_regprocedure('public.billnivo_profit_loss_report(date,date,uuid)') is not null),
    ('profit & loss branches', to_regprocedure('public.billnivo_profit_loss_branches()') is not null)
) as verification(function_name, installed);
