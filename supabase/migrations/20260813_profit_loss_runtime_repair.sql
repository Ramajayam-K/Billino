-- Billnivo Profit & Loss Management
-- Read-only reporting RPC. No duplicate dashboard/report tables are created.

create index if not exists invoices_shop_branch_date_status_idx
  on public.invoices(shop_id, branch_id, invoice_date, status, payment_status);
create index if not exists invoice_items_invoice_product_idx
  on public.invoice_items(invoice_id, product_id);
create index if not exists expenses_shop_branch_date_idx
  on public.expenses(shop_id, branch_id, expense_date);

create or replace function public.billnivo_profit_loss_report(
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

  select su.shop_id, su.branch_id, su.role into v_shop, v_member_branch, v_role
  from public.shop_users su where su.user_id = v_user and su.is_active = true limit 1;
  if v_shop is null then raise exception 'No active shop membership'; end if;
  if v_role not in ('owner','admin','manager','accountant') then raise exception 'Permission denied'; end if;

  if v_member_branch is not null then
    if p_branch_id is not null and p_branch_id <> v_member_branch then raise exception 'Branch access denied'; end if;
    v_branch := v_member_branch;
  else
    v_branch := p_branch_id;
  end if;
  if v_branch is not null and not exists(select 1 from public.branches b where b.id=v_branch and b.shop_id=v_shop and b.is_active=true) then raise exception 'Invalid branch'; end if;

  v_days := (p_end_date - p_start_date) + 1;
  v_prev_end := p_start_date - 1;
  v_prev_start := v_prev_end - (v_days - 1);

  with
  current_invoices as (
    select i.* from public.invoices i
    where i.shop_id=v_shop and (v_branch is null or i.branch_id=v_branch)
      and i.status='completed' and i.payment_status <> 'refunded'
      and i.invoice_date >= p_start_date::timestamptz and i.invoice_date < (p_end_date + 1)::timestamptz
  ),
  previous_invoices as (
    select i.* from public.invoices i
    where i.shop_id=v_shop and (v_branch is null or i.branch_id=v_branch)
      and i.status='completed' and i.payment_status <> 'refunded'
      and i.invoice_date >= v_prev_start::timestamptz and i.invoice_date < (v_prev_end + 1)::timestamptz
  ),
  cur_sales as (
    select coalesce(sum(greatest(i.subtotal-i.item_discount-i.invoice_discount+i.round_off,0)),0)::numeric as revenue,
           count(*)::numeric as invoice_count
    from current_invoices i
  ),
  cur_cogs as (
    select coalesce(sum(ii.quantity*ii.cost_price),0)::numeric as cogs,
           coalesce(sum(ii.quantity),0)::numeric as units_sold
    from public.invoice_items ii join current_invoices i on i.id=ii.invoice_id
  ),
  cur_exp as (
    select coalesce(sum(e.amount),0)::numeric as expenses
    from public.expenses e where e.shop_id=v_shop and (v_branch is null or e.branch_id=v_branch)
      and e.expense_date between p_start_date and p_end_date
      and (to_jsonb(e)->>'deleted_at') is null
  ),
  prev_sales as (
    select coalesce(sum(greatest(i.subtotal-i.item_discount-i.invoice_discount+i.round_off,0)),0)::numeric as revenue,
           count(*)::numeric as invoice_count from previous_invoices i
  ),
  prev_cogs as (
    select coalesce(sum(ii.quantity*ii.cost_price),0)::numeric as cogs,
           coalesce(sum(ii.quantity),0)::numeric as units_sold
    from public.invoice_items ii join previous_invoices i on i.id=ii.invoice_id
  ),
  prev_exp as (
    select coalesce(sum(e.amount),0)::numeric as expenses from public.expenses e
    where e.shop_id=v_shop and (v_branch is null or e.branch_id=v_branch)
      and e.expense_date between v_prev_start and v_prev_end and (to_jsonb(e)->>'deleted_at') is null
  ),
  cur_summary as (
    select s.revenue,c.cogs,(s.revenue-c.cogs) gross_profit,
      case when s.revenue=0 then 0 else ((s.revenue-c.cogs)/s.revenue)*100 end gross_margin,
      x.expenses,(s.revenue-c.cogs-x.expenses) net_profit,
      case when s.revenue=0 then 0 else ((s.revenue-c.cogs-x.expenses)/s.revenue)*100 end net_margin,
      s.invoice_count,c.units_sold from cur_sales s cross join cur_cogs c cross join cur_exp x
  ),
  prev_summary as (
    select s.revenue,c.cogs,(s.revenue-c.cogs) gross_profit,
      case when s.revenue=0 then 0 else ((s.revenue-c.cogs)/s.revenue)*100 end gross_margin,
      x.expenses,(s.revenue-c.cogs-x.expenses) net_profit,
      case when s.revenue=0 then 0 else ((s.revenue-c.cogs-x.expenses)/s.revenue)*100 end net_margin,
      s.invoice_count,c.units_sold from prev_sales s cross join prev_cogs c cross join prev_exp x
  ),
  raw_buckets as (
    select gs::date d from generate_series(p_start_date,p_end_date,case when v_days>180 then interval '1 month' when v_days>60 then interval '1 week' else interval '1 day' end) gs
  ),
  buckets as (
    select d, lead(d,1,p_end_date+1) over(order by d) next_d from raw_buckets
  ),
  trend as (
    select b.d,
      coalesce((select sum(greatest(i.subtotal-i.item_discount-i.invoice_discount+i.round_off,0)) from current_invoices i where i.invoice_date::date >= b.d and i.invoice_date::date < b.next_d),0) revenue,
      coalesce((select sum(ii.quantity*ii.cost_price) from public.invoice_items ii join current_invoices i on i.id=ii.invoice_id where i.invoice_date::date >= b.d and i.invoice_date::date < b.next_d),0) cogs,
      coalesce((select sum(e.amount) from public.expenses e where e.shop_id=v_shop and (v_branch is null or e.branch_id=v_branch) and e.expense_date >= b.d and e.expense_date < b.next_d and (to_jsonb(e)->>'deleted_at') is null),0) expenses
    from buckets b
  ),
  expense_breakdown as (
    select e.category_id,coalesce(ec.name,'Uncategorized') category,sum(e.amount)::numeric amount
    from public.expenses e left join public.expense_categories ec on ec.id=e.category_id
    where e.shop_id=v_shop and (v_branch is null or e.branch_id=v_branch) and e.expense_date between p_start_date and p_end_date and (to_jsonb(e)->>'deleted_at') is null
    group by e.category_id,ec.name
  ),
  expense_breakdown_pct as (
    select eb.*, case when sum(eb.amount) over()=0 then 0 else eb.amount/sum(eb.amount) over()*100 end percentage
    from expense_breakdown eb
  ),
  product_base as (
    select ii.product_id,ii.product_name product,ii.sku,sum(ii.quantity)::numeric units_sold,
      sum(greatest(ii.quantity*ii.selling_price-ii.discount_amount,0) - case when i.subtotal-i.item_discount=0 then 0 else i.invoice_discount*(greatest(ii.quantity*ii.selling_price-ii.discount_amount,0)/(i.subtotal-i.item_discount)) end)::numeric revenue,
      sum(ii.quantity*ii.cost_price)::numeric cogs
    from public.invoice_items ii join current_invoices i on i.id=ii.invoice_id
    group by ii.product_id,ii.product_name,ii.sku
  ),
  product_profit as (
    select *, (revenue-cogs)::numeric profit, case when revenue=0 then 0 else ((revenue-cogs)/revenue)*100 end::numeric margin from product_base
  )
  select jsonb_build_object(
    'shopName',(select name from public.shops where id=v_shop),'startDate',p_start_date,'endDate',p_end_date,'branchId',v_branch,'generatedAt',now(),
    'summary',(select jsonb_build_object('revenue',revenue,'cogs',cogs,'grossProfit',gross_profit,'grossMargin',gross_margin,'expenses',expenses,'netProfit',net_profit,'netMargin',net_margin,'invoiceCount',invoice_count,'unitsSold',units_sold) from cur_summary),
    'previousPeriod',(select jsonb_build_object('revenue',revenue,'cogs',cogs,'grossProfit',gross_profit,'grossMargin',gross_margin,'expenses',expenses,'netProfit',net_profit,'netMargin',net_margin,'invoiceCount',invoice_count,'unitsSold',units_sold) from prev_summary),
    'comparison',(select jsonb_build_object(
      'revenue',case when p.revenue=0 then null else ((c.revenue-p.revenue)/abs(p.revenue))*100 end,
      'grossProfit',case when p.gross_profit=0 then null else ((c.gross_profit-p.gross_profit)/abs(p.gross_profit))*100 end,
      'expenses',case when p.expenses=0 then null else ((c.expenses-p.expenses)/abs(p.expenses))*100 end,
      'netProfit',case when p.net_profit=0 then null else ((c.net_profit-p.net_profit)/abs(p.net_profit))*100 end) from cur_summary c cross join prev_summary p),
    'trend',coalesce((select jsonb_agg(jsonb_build_object('date',d,'label',to_char(d,case when v_days>180 then 'Mon' else 'DD Mon' end),'revenue',revenue,'grossProfit',revenue-cogs,'expenses',expenses,'netProfit',revenue-cogs-expenses) order by d) from trend),'[]'::jsonb),
    'expenseBreakdown',coalesce((select jsonb_agg(jsonb_build_object('categoryId',category_id,'category',category,'amount',amount,'percentage',percentage) order by amount desc) from expense_breakdown_pct),'[]'::jsonb),
    'topProducts',coalesce((select jsonb_agg(to_jsonb(x)) from (select product_id "productId",product,sku,units_sold "unitsSold",revenue,cogs,profit,margin from product_profit order by profit desc limit 10) x),'[]'::jsonb),
    'lowProfitProducts',coalesce((select jsonb_agg(to_jsonb(x)) from (select product_id "productId",product,sku,units_sold "unitsSold",revenue,cogs,profit,margin from product_profit order by margin asc,profit asc limit 10) x),'[]'::jsonb)
  ) into v_result;

  return v_result;
end;
$$;

revoke all on function public.billnivo_profit_loss_report(date,date,uuid) from public;
grant execute on function public.billnivo_profit_loss_report(date,date,uuid) to authenticated;


create or replace function public.billnivo_profit_loss_branches()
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
  select su.shop_id,su.branch_id,su.role into v_shop,v_member_branch,v_role
  from public.shop_users su where su.user_id=v_user and su.is_active=true limit 1;
  if v_shop is null or v_role not in ('owner','admin','manager','accountant') then raise exception 'Permission denied'; end if;
  return query select b.id,b.name::text from public.branches b
    where b.shop_id=v_shop and b.is_active=true and (v_member_branch is null or b.id=v_member_branch)
    order by b.is_main desc,b.name;
end;
$$;

revoke all on function public.billnivo_profit_loss_branches() from public;
grant execute on function public.billnivo_profit_loss_branches() to authenticated;
