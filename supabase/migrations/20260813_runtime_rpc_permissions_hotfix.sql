-- Billnivo Dashboard & Reports
-- Read-only reporting functions. No dashboard/report storage tables are created.

create index if not exists invoices_shop_branch_date_report_idx on public.invoices(shop_id, branch_id, invoice_date desc) where status = 'completed';
create index if not exists invoice_items_shop_invoice_product_report_idx on public.invoice_items(shop_id, invoice_id, product_id);
create index if not exists payments_shop_branch_date_report_idx on public.payments(shop_id, branch_id, payment_date desc) where status = 'completed';
create index if not exists purchases_shop_branch_date_report_idx on public.purchases(shop_id, branch_id, purchase_date desc) where status = 'completed';
create index if not exists expenses_shop_branch_date_report_idx on public.expenses(shop_id, branch_id, expense_date desc);
create index if not exists products_shop_stock_report_idx on public.products(shop_id, is_active, current_stock, minimum_stock);

create or replace function public.billnivo_dashboard_branches()
returns table(id uuid, name text, code text)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user uuid := auth.uid();
  v_shop uuid;
  v_branch uuid;
  v_role text;
begin
  if v_user is null then raise exception 'Authentication required'; end if;
  select su.shop_id, su.branch_id, su.role into v_shop, v_branch, v_role
  from public.shop_users su where su.user_id=v_user and su.is_active=true order by su.created_at limit 1;
  if v_shop is null then raise exception 'No active shop membership'; end if;
  if v_branch is not null then
    return query select b.id, b.name::text, b.code::text from public.branches b where b.id=v_branch and b.shop_id=v_shop and b.is_active=true;
  else
    return query select b.id, b.name::text, b.code::text from public.branches b where b.shop_id=v_shop and b.is_active=true order by b.is_main desc,b.name;
  end if;
end;$$;

create or replace function public.billnivo_dashboard_summary(p_branch_id uuid default null)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user uuid := auth.uid(); v_shop uuid; v_member_branch uuid; v_role text; v_branch uuid; v_shop_name text; v_branch_name text;
  v_today date := current_date; v_yesterday date := current_date-1;
  sales_today numeric:=0; sales_prev numeric:=0; profit_today numeric:=0; profit_prev numeric:=0; expense_today numeric:=0; expense_prev numeric:=0; inv_today bigint:=0; inv_prev bigint:=0;
  customer_due numeric:=0; supplier_due numeric:=0; stock_investment numeric:=0; total_products bigint:=0; low_count bigint:=0; out_count bigint:=0;
  sales_trend jsonb:='[]'; pay_break jsonb:='[]'; recent jsonb:='[]'; top_products jsonb:='[]'; low_products jsonb:='[]'; out_products jsonb:='[]'; alerts jsonb:='[]';
  cogs_today numeric:=0; cogs_prev numeric:=0;
begin
  if v_user is null then raise exception 'Authentication required'; end if;
  select su.shop_id,su.branch_id,su.role into v_shop,v_member_branch,v_role from public.shop_users su where su.user_id=v_user and su.is_active=true order by su.created_at limit 1;
  if v_shop is null then raise exception 'No active shop membership'; end if;
  if v_role not in ('owner','admin','manager','cashier','inventory','accountant') then raise exception 'Permission denied'; end if;
  v_branch := coalesce(v_member_branch,p_branch_id);
  if v_member_branch is not null and p_branch_id is not null and p_branch_id<>v_member_branch then raise exception 'Branch access denied'; end if;
  if v_branch is not null and not exists(select 1 from public.branches b where b.id=v_branch and b.shop_id=v_shop and b.is_active=true) then raise exception 'Invalid branch'; end if;
  select s.name into v_shop_name from public.shops s where s.id=v_shop;
  if v_branch is not null then select b.name into v_branch_name from public.branches b where b.id=v_branch; end if;

  select coalesce(sum(i.total_amount),0),count(*) into sales_today,inv_today from public.invoices i where i.shop_id=v_shop and i.status='completed' and i.payment_status<>'refunded' and i.invoice_date::date=v_today and (v_branch is null or i.branch_id=v_branch);
  select coalesce(sum(i.total_amount),0),count(*) into sales_prev,inv_prev from public.invoices i where i.shop_id=v_shop and i.status='completed' and i.payment_status<>'refunded' and i.invoice_date::date=v_yesterday and (v_branch is null or i.branch_id=v_branch);
  select coalesce(sum(e.amount),0) into expense_today from public.expenses e where e.shop_id=v_shop and e.expense_date=v_today and (v_branch is null or e.branch_id=v_branch);
  select coalesce(sum(e.amount),0) into expense_prev from public.expenses e where e.shop_id=v_shop and e.expense_date=v_yesterday and (v_branch is null or e.branch_id=v_branch);
  select coalesce(sum(ii.quantity*ii.cost_price),0) into cogs_today from public.invoice_items ii join public.invoices i on i.id=ii.invoice_id where ii.shop_id=v_shop and i.status='completed' and i.payment_status<>'refunded' and i.invoice_date::date=v_today and (v_branch is null or i.branch_id=v_branch);
  select coalesce(sum(ii.quantity*ii.cost_price),0) into cogs_prev from public.invoice_items ii join public.invoices i on i.id=ii.invoice_id where ii.shop_id=v_shop and i.status='completed' and i.payment_status<>'refunded' and i.invoice_date::date=v_yesterday and (v_branch is null or i.branch_id=v_branch);
  profit_today := sales_today-cogs_today-expense_today; profit_prev:=sales_prev-cogs_prev-expense_prev;

  select coalesce(sum(i.due_amount),0) into customer_due from public.invoices i where i.shop_id=v_shop and i.status='completed' and i.due_amount>0 and (v_branch is null or i.branch_id=v_branch);
  select coalesce(sum(p.due_amount),0) into supplier_due from public.purchases p where p.shop_id=v_shop and p.status='completed' and p.due_amount>0 and (v_branch is null or p.branch_id=v_branch);
  select coalesce(sum(pr.current_stock*pr.purchase_price),0),count(*),count(*) filter(where pr.track_stock and pr.current_stock>0 and pr.current_stock<=pr.minimum_stock),count(*) filter(where pr.track_stock and pr.current_stock<=0)
    into stock_investment,total_products,low_count,out_count from public.products pr where pr.shop_id=v_shop and pr.is_active=true;

  select coalesce(jsonb_agg(jsonb_build_object('date',x.d,'label',to_char(x.d,'DD Mon'),'sales',x.sales,'profit',x.profit) order by x.d),'[]'::jsonb) into sales_trend
  from (select d::date d,coalesce((select sum(i.total_amount) from public.invoices i where i.shop_id=v_shop and i.status='completed' and i.payment_status<>'refunded' and i.invoice_date::date=d and (v_branch is null or i.branch_id=v_branch)),0) sales,
    coalesce((select sum(i.total_amount) from public.invoices i where i.shop_id=v_shop and i.status='completed' and i.payment_status<>'refunded' and i.invoice_date::date=d and (v_branch is null or i.branch_id=v_branch)),0)
    -coalesce((select sum(ii.quantity*ii.cost_price) from public.invoice_items ii join public.invoices i on i.id=ii.invoice_id where ii.shop_id=v_shop and i.status='completed' and i.payment_status<>'refunded' and i.invoice_date::date=d and (v_branch is null or i.branch_id=v_branch)),0)
    -coalesce((select sum(e.amount) from public.expenses e where e.shop_id=v_shop and e.expense_date=d and (v_branch is null or e.branch_id=v_branch)),0) profit
    from generate_series(v_today-6,v_today,'1 day') d) x;

  with methods as (select p.payment_method method,sum(p.amount) amount from public.payments p where p.shop_id=v_shop and p.status='completed' and p.payment_method<>'credit' and p.payment_date::date=v_today and (v_branch is null or p.branch_id=v_branch) group by p.payment_method union all select 'credit',coalesce(sum(i.due_amount),0) from public.invoices i where i.shop_id=v_shop and i.status='completed' and i.payment_status<>'refunded' and i.invoice_date::date=v_today and (v_branch is null or i.branch_id=v_branch) having coalesce(sum(i.due_amount),0)>0), totals as(select coalesce(sum(amount),0) t from methods)
  select coalesce(jsonb_agg(jsonb_build_object('method',m.method,'amount',m.amount,'percentage',case when t.t=0 then 0 else round(m.amount*100/t.t,2) end) order by m.amount desc),'[]'::jsonb) into pay_break from methods m cross join totals t;

  select coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) into recent from (select i.id,i.invoice_number,coalesce(c.name,'Walk-in Customer') customer,i.total_amount amount,coalesce((select string_agg(distinct p.payment_method,', ') from public.payments p where p.invoice_id=i.id and p.status='completed'),'credit') payment_method,i.payment_status,i.invoice_date from public.invoices i left join public.customers c on c.id=i.customer_id where i.shop_id=v_shop and i.status='completed' and (v_branch is null or i.branch_id=v_branch) order by i.invoice_date desc limit 5) x;
  select coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) into top_products from (select ii.product_id id,ii.product_name name,max(ii.sku) sku,sum(ii.quantity) quantity,sum(ii.line_total) revenue from public.invoice_items ii join public.invoices i on i.id=ii.invoice_id where ii.shop_id=v_shop and i.status='completed' and i.payment_status<>'refunded' and i.invoice_date>=now()-interval '30 days' and (v_branch is null or i.branch_id=v_branch) group by ii.product_id,ii.product_name order by sum(ii.quantity) desc limit 5) x;
  select coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) into low_products from (select p.id,p.name,p.sku,p.current_stock stock,p.minimum_stock from public.products p where p.shop_id=v_shop and p.is_active=true and p.track_stock and p.current_stock>0 and p.current_stock<=p.minimum_stock order by p.current_stock asc limit 5) x;
  select coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) into out_products from (select p.id,p.name,p.sku,p.current_stock stock,p.minimum_stock from public.products p where p.shop_id=v_shop and p.is_active=true and p.track_stock and p.current_stock<=0 order by p.name limit 5) x;
  alerts:=jsonb_build_array(
    jsonb_build_object('type','low_stock','title','Low Stock Alert','detail',low_count||' products are low on stock.','count',low_count,'href','/inventory?status=low_stock'),
    jsonb_build_object('type','customer_due','title','Customer Payment Due','detail','Outstanding from customers','amount',customer_due,'href','/payments/dues?tab=customers'),
    jsonb_build_object('type','supplier_due','title','Supplier Payment Due','detail','Outstanding to suppliers','amount',supplier_due,'href','/payments/dues?tab=suppliers')
  );
  return jsonb_build_object('shop_name',v_shop_name,'branch_name',v_branch_name,'generated_at',now(),
    'today_sales',jsonb_build_object('value',sales_today,'previous',sales_prev,'change_percent',case when sales_prev=0 then null else round((sales_today-sales_prev)*100/sales_prev,2) end),
    'today_profit',jsonb_build_object('value',profit_today,'previous',profit_prev,'change_percent',case when profit_prev=0 then null else round((profit_today-profit_prev)*100/abs(profit_prev),2) end),
    'today_expenses',jsonb_build_object('value',expense_today,'previous',expense_prev,'change_percent',case when expense_prev=0 then null else round((expense_today-expense_prev)*100/expense_prev,2) end),
    'today_invoices',jsonb_build_object('value',inv_today,'previous',inv_prev,'change_percent',case when inv_prev=0 then null else round((inv_today-inv_prev)*100.0/inv_prev,2) end),
    'customer_due',customer_due,'supplier_due',supplier_due,'stock_investment',stock_investment,'total_products',total_products,'low_stock_count',low_count,'out_of_stock_count',out_count,
    'sales_trend',sales_trend,'payment_breakdown',pay_break,'recent_invoices',recent,'top_products',top_products,'low_stock_products',low_products,'out_of_stock_products',out_products,'alerts',alerts);
end;$$;

create or replace function public.billnivo_report_data(
  p_report_type text,
  p_start_date date,
  p_end_date date,
  p_branch_id uuid default null,
  p_search text default null,
  p_sort text default null,
  p_direction text default 'desc',
  p_page integer default 1,
  p_page_size integer default 10
) returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user uuid:=auth.uid();v_shop uuid;v_member_branch uuid;v_role text;v_branch uuid;v_branch_name text;
  v_type text:=lower(coalesce(p_report_type,'sales'));v_dir text:=case when lower(p_direction)='asc' then 'asc' else 'desc' end;v_sort text;v_limit int:=least(1000,greatest(10,coalesce(p_page_size,10)));v_offset int:=(greatest(1,coalesce(p_page,1))-1)*least(1000,greatest(10,coalesce(p_page_size,10)));
  q text;v_total bigint:=0;v_rows jsonb:='[]';v_columns jsonb:='[]';v_summary jsonb:='[]';v_title text:='Report';
  v_revenue numeric:=0; v_cogs numeric:=0; v_expenses numeric:=0; v_gross_profit numeric:=0; v_net_profit numeric:=0;
begin
  if v_user is null then raise exception 'Authentication required'; end if;
  if p_start_date is null or p_end_date is null or p_start_date>p_end_date then raise exception 'Invalid date range'; end if;
  select su.shop_id,su.branch_id,su.role into v_shop,v_member_branch,v_role from public.shop_users su where su.user_id=v_user and su.is_active=true order by su.created_at limit 1;
  if v_shop is null then raise exception 'No active shop membership'; end if;
  if v_role not in ('owner','admin','manager','accountant') then raise exception 'Permission denied'; end if;
  v_branch:=coalesce(v_member_branch,p_branch_id);
  if v_member_branch is not null and p_branch_id is not null and p_branch_id<>v_member_branch then raise exception 'Branch access denied'; end if;
  if v_branch is not null and not exists(select 1 from public.branches b where b.id=v_branch and b.shop_id=v_shop and b.is_active=true) then raise exception 'Invalid branch'; end if;
  if v_branch is not null then select name into v_branch_name from public.branches where id=v_branch; end if;

  if v_type='sales' then
    v_title:='Sales Report';v_columns:='[{"key":"invoice_number","label":"Invoice","kind":"text"},{"key":"invoice_date","label":"Date","kind":"date"},{"key":"customer","label":"Customer"},{"key":"payment","label":"Payment"},{"key":"amount","label":"Amount","kind":"money"},{"key":"due","label":"Due","kind":"money"},{"key":"status","label":"Status","kind":"status"}]';
    select jsonb_build_array(jsonb_build_object('key','sales','label','Total Sales','value',coalesce(sum(total_amount),0),'kind','money'),jsonb_build_object('key','profit','label','Gross Profit','value',coalesce(sum(total_amount),0)-coalesce((select sum(ii.quantity*ii.cost_price) from public.invoice_items ii join public.invoices x on x.id=ii.invoice_id where ii.shop_id=v_shop and x.status='completed' and x.payment_status<>'refunded' and x.invoice_date::date between p_start_date and p_end_date and (v_branch is null or x.branch_id=v_branch)),0),'kind','money'),jsonb_build_object('key','count','label','Total Invoices','value',count(*),'kind','number'),jsonb_build_object('key','aov','label','Avg. Order Value','value',case when count(*)=0 then 0 else sum(total_amount)/count(*) end,'kind','money')) into v_summary from public.invoices i where i.shop_id=v_shop and i.status='completed' and i.payment_status<>'refunded' and i.invoice_date::date between p_start_date and p_end_date and (v_branch is null or i.branch_id=v_branch);
    v_sort:=case p_sort when 'invoice_number' then 'invoice_number' when 'invoice_date' then 'invoice_date' when 'customer' then 'customer' when 'amount' then 'amount' when 'due' then 'due' else 'invoice_date' end;
    q:=format($Q$select coalesce(max(__total),0),coalesce(jsonb_agg(to_jsonb(t)-'__total'),'[]'::jsonb) from (select i.id,i.invoice_number,i.invoice_date,coalesce(c.name,'Walk-in Customer') customer,coalesce((select string_agg(distinct p.payment_method,', ') from public.payments p where p.invoice_id=i.id and p.status='completed'),'credit') payment,i.total_amount amount,i.due_amount due,i.payment_status status,count(*) over() __total from public.invoices i left join public.customers c on c.id=i.customer_id where i.shop_id=$1 and i.status='completed' and i.payment_status<>'refunded' and i.invoice_date::date between $2 and $3 and ($4 is null or i.branch_id=$4) and ($5 is null or i.invoice_number ilike '%%'||$5||'%%' or c.name ilike '%%'||$5||'%%') order by %I %s limit $6 offset $7)t$Q$,v_sort,v_dir);
  elsif v_type='purchases' then
    v_title:='Purchase Report';v_columns:='[{"key":"purchase_number","label":"Purchase"},{"key":"purchase_date","label":"Date","kind":"date"},{"key":"supplier","label":"Supplier"},{"key":"amount","label":"Amount","kind":"money"},{"key":"paid","label":"Paid","kind":"money"},{"key":"due","label":"Due","kind":"money"},{"key":"status","label":"Status","kind":"status"}]';
    select jsonb_build_array(jsonb_build_object('key','purchases','label','Total Purchases','value',coalesce(sum(total_amount),0),'kind','money'),jsonb_build_object('key','paid','label','Paid','value',coalesce(sum(paid_amount),0),'kind','money'),jsonb_build_object('key','due','label','Supplier Due','value',coalesce(sum(due_amount),0),'kind','money'),jsonb_build_object('key','count','label','Purchases','value',count(*),'kind','number')) into v_summary from public.purchases p where p.shop_id=v_shop and p.status='completed' and p.purchase_date between p_start_date and p_end_date and (v_branch is null or p.branch_id=v_branch);
    v_sort:=case p_sort when 'purchase_number' then 'purchase_number' when 'purchase_date' then 'purchase_date' when 'supplier' then 'supplier' when 'amount' then 'amount' when 'due' then 'due' else 'purchase_date' end;
    q:=format($Q$select coalesce(max(__total),0),coalesce(jsonb_agg(to_jsonb(t)-'__total'),'[]'::jsonb) from (select p.id,p.purchase_number,p.purchase_date,s.name supplier,p.total_amount amount,p.paid_amount paid,p.due_amount due,p.payment_status status,count(*) over() __total from public.purchases p join public.suppliers s on s.id=p.supplier_id where p.shop_id=$1 and p.status='completed' and p.purchase_date between $2 and $3 and ($4 is null or p.branch_id=$4) and ($5 is null or p.purchase_number ilike '%%'||$5||'%%' or p.supplier_invoice_number ilike '%%'||$5||'%%' or s.name ilike '%%'||$5||'%%') order by %I %s limit $6 offset $7)t$Q$,v_sort,v_dir);
  elsif v_type in ('inventory','stock_investment') then
    v_title:=case when v_type='inventory' then 'Inventory Report' else 'Stock Investment Report' end;v_columns:='[{"key":"name","label":"Product"},{"key":"sku","label":"SKU"},{"key":"stock","label":"Current Stock","kind":"number"},{"key":"minimum","label":"Minimum","kind":"number"},{"key":"purchase_price","label":"Purchase Cost","kind":"money"},{"key":"selling_price","label":"Selling Price","kind":"money"},{"key":"investment","label":"Investment","kind":"money"},{"key":"status","label":"Status","kind":"status"}]';
    select jsonb_build_array(jsonb_build_object('key','products','label','Total Products','value',count(*),'kind','number'),jsonb_build_object('key','units','label','Stock Units','value',coalesce(sum(current_stock),0),'kind','number'),jsonb_build_object('key','investment','label','Stock Investment','value',coalesce(sum(current_stock*purchase_price),0),'kind','money'),jsonb_build_object('key','low','label','Low / Out Stock','value',count(*) filter(where track_stock and current_stock<=minimum_stock),'kind','number')) into v_summary from public.products where shop_id=v_shop and is_active=true;
    v_sort:=case p_sort when 'name' then 'name' when 'sku' then 'sku' when 'stock' then 'stock' when 'purchase_price' then 'purchase_price' when 'selling_price' then 'selling_price' when 'investment' then 'investment' else case when v_type='stock_investment' then 'investment' else 'name' end end;
    q:=format($Q$select coalesce(max(__total),0),coalesce(jsonb_agg(to_jsonb(t)-'__total'),'[]'::jsonb) from (select p.id,p.name,p.sku,p.current_stock stock,p.minimum_stock minimum,p.purchase_price,p.selling_price,p.current_stock*p.purchase_price investment,case when not p.track_stock then 'Not Tracked' when p.current_stock<=0 then 'Out of Stock' when p.current_stock<=p.minimum_stock then 'Low Stock' else 'In Stock' end status,count(*) over() __total from public.products p where p.shop_id=$1 and p.is_active=true and ($5 is null or p.name ilike '%%'||$5||'%%' or p.sku ilike '%%'||$5||'%%' or p.barcode ilike '%%'||$5||'%%') order by %I %s limit $6 offset $7)t$Q$,v_sort,v_dir);
  elsif v_type='product_sales' then
    v_title:='Product-wise Sales Report';v_columns:='[{"key":"product","label":"Product"},{"key":"sku","label":"SKU"},{"key":"units","label":"Units Sold","kind":"number"},{"key":"revenue","label":"Revenue","kind":"money"},{"key":"profit","label":"Profit","kind":"money"},{"key":"margin","label":"Margin","kind":"number"}]';
    select jsonb_build_array(jsonb_build_object('key','revenue','label','Product Revenue','value',coalesce(sum(i.total_amount),0),'kind','money'),jsonb_build_object('key','units','label','Units Sold','value',coalesce((select sum(ii.quantity) from public.invoice_items ii join public.invoices x on x.id=ii.invoice_id where ii.shop_id=v_shop and x.status='completed' and x.payment_status<>'refunded' and x.invoice_date::date between p_start_date and p_end_date and (v_branch is null or x.branch_id=v_branch)),0),'kind','number')) into v_summary from public.invoices i where i.shop_id=v_shop and i.status='completed' and i.payment_status<>'refunded' and i.invoice_date::date between p_start_date and p_end_date and (v_branch is null or i.branch_id=v_branch);
    v_sort:=case p_sort when 'product' then 'product' when 'sku' then 'sku' when 'units' then 'units' when 'revenue' then 'revenue' when 'profit' then 'profit' when 'margin' then 'margin' else 'revenue' end;
    q:=format($Q$select coalesce(max(__total),0),coalesce(jsonb_agg(to_jsonb(t)-'__total'),'[]'::jsonb) from (select min(ii.product_id::text) id,ii.product_name product,max(ii.sku) sku,sum(ii.quantity) units,sum(ii.line_total-ii.tax_amount) revenue,sum((ii.line_total-ii.tax_amount)-(ii.quantity*ii.cost_price)) profit,case when sum(ii.line_total-ii.tax_amount)=0 then 0 else round(sum((ii.line_total-ii.tax_amount)-(ii.quantity*ii.cost_price))*100/sum(ii.line_total-ii.tax_amount),2) end margin,count(*) over() __total from public.invoice_items ii join public.invoices i on i.id=ii.invoice_id where ii.shop_id=$1 and i.status='completed' and i.payment_status<>'refunded' and i.invoice_date::date between $2 and $3 and ($4 is null or i.branch_id=$4) and ($5 is null or ii.product_name ilike '%%'||$5||'%%' or ii.sku ilike '%%'||$5||'%%') group by ii.product_id,ii.product_name order by %I %s limit $6 offset $7)t$Q$,v_sort,v_dir);
  elsif v_type='customer_sales' then
    v_title:='Customer-wise Sales Report';v_columns:='[{"key":"customer","label":"Customer"},{"key":"mobile","label":"Mobile"},{"key":"invoices","label":"Invoices","kind":"number"},{"key":"sales","label":"Sales","kind":"money"},{"key":"paid","label":"Paid","kind":"money"},{"key":"due","label":"Due","kind":"money"}]';
    v_summary:=jsonb_build_array();v_sort:=case p_sort when 'customer' then 'customer' when 'invoices' then 'invoices' when 'sales' then 'sales' when 'paid' then 'paid' when 'due' then 'due' else 'sales' end;
    q:=format($Q$select coalesce(max(__total),0),coalesce(jsonb_agg(to_jsonb(t)-'__total'),'[]'::jsonb) from (select coalesce(c.id::text,'walk-in') id,coalesce(c.name,'Walk-in Customer') customer,c.mobile,count(i.id) invoices,sum(i.total_amount) sales,sum(i.paid_amount) paid,sum(i.due_amount) due,count(*) over() __total from public.invoices i left join public.customers c on c.id=i.customer_id where i.shop_id=$1 and i.status='completed' and i.payment_status<>'refunded' and i.invoice_date::date between $2 and $3 and ($4 is null or i.branch_id=$4) and ($5 is null or coalesce(c.name,'Walk-in Customer') ilike '%%'||$5||'%%' or c.mobile ilike '%%'||$5||'%%') group by c.id,c.name,c.mobile order by %I %s limit $6 offset $7)t$Q$,v_sort,v_dir);
  elsif v_type='payment_modes' then
    v_title:='Payment Mode Report';v_columns:='[{"key":"method","label":"Payment Mode"},{"key":"transactions","label":"Transactions","kind":"number"},{"key":"amount","label":"Amount","kind":"money"},{"key":"share","label":"Share %","kind":"number"}]';
    v_summary:=jsonb_build_array();v_sort:=case p_sort when 'method' then 'method' when 'transactions' then 'transactions' when 'amount' then 'amount' when 'share' then 'share' else 'amount' end;
    q:=format($Q$select coalesce(max(__total),0),coalesce(jsonb_agg(to_jsonb(t)-'__total'),'[]'::jsonb) from (select p.payment_method method,count(*) transactions,sum(p.amount) amount,round(sum(p.amount)*100/nullif(sum(sum(p.amount)) over(),0),2) share,count(*) over() __total from public.payments p where p.shop_id=$1 and p.status='completed' and p.payment_date::date between $2 and $3 and ($4 is null or p.branch_id=$4) and ($5 is null or p.payment_method ilike '%%'||$5||'%%' or p.payment_number ilike '%%'||$5||'%%') group by p.payment_method order by %I %s limit $6 offset $7)t$Q$,v_sort,v_dir);
  elsif v_type='expenses' then
    v_title:='Expense Report';v_columns:='[{"key":"date","label":"Date","kind":"date"},{"key":"title","label":"Expense"},{"key":"category","label":"Category"},{"key":"method","label":"Payment Mode"},{"key":"amount","label":"Amount","kind":"money"}]';
    select jsonb_build_array(jsonb_build_object('key','expenses','label','Total Expenses','value',coalesce(sum(amount),0),'kind','money'),jsonb_build_object('key','count','label','Expense Count','value',count(*),'kind','number')) into v_summary from public.expenses e where e.shop_id=v_shop and e.expense_date between p_start_date and p_end_date and (v_branch is null or e.branch_id=v_branch);
    v_sort:=case p_sort when 'date' then 'date' when 'title' then 'title' when 'category' then 'category' when 'method' then 'method' when 'amount' then 'amount' else 'date' end;
    q:=format($Q$select coalesce(max(__total),0),coalesce(jsonb_agg(to_jsonb(t)-'__total'),'[]'::jsonb) from (select e.id,e.expense_date date,e.title,coalesce(ec.name,'Uncategorized') category,e.payment_method method,e.amount,count(*) over() __total from public.expenses e left join public.expense_categories ec on ec.id=e.category_id where e.shop_id=$1 and e.expense_date between $2 and $3 and ($4 is null or e.branch_id=$4) and ($5 is null or e.title ilike '%%'||$5||'%%' or ec.name ilike '%%'||$5||'%%') order by %I %s limit $6 offset $7)t$Q$,v_sort,v_dir);
  elsif v_type='customer_due' then
    v_title:='Customer Due Report';v_columns:='[{"key":"customer","label":"Customer"},{"key":"mobile","label":"Mobile"},{"key":"invoices","label":"Invoices","kind":"number"},{"key":"total","label":"Invoice Total","kind":"money"},{"key":"paid","label":"Paid","kind":"money"},{"key":"due","label":"Outstanding","kind":"money"}]';
    v_summary:=jsonb_build_array();v_sort:=case p_sort when 'customer' then 'customer' when 'invoices' then 'invoices' when 'total' then 'total' when 'paid' then 'paid' when 'due' then 'due' else 'due' end;
    q:=format($Q$select coalesce(max(__total),0),coalesce(jsonb_agg(to_jsonb(t)-'__total'),'[]'::jsonb) from (select c.id,c.name customer,c.mobile,count(i.id) invoices,sum(i.total_amount) total,sum(i.paid_amount) paid,sum(i.due_amount) due,count(*) over() __total from public.customers c join public.invoices i on i.customer_id=c.id and i.shop_id=c.shop_id where c.shop_id=$1 and i.status='completed' and i.due_amount>0 and i.invoice_date::date between $2 and $3 and ($4 is null or i.branch_id=$4) and ($5 is null or c.name ilike '%%'||$5||'%%' or c.mobile ilike '%%'||$5||'%%') group by c.id,c.name,c.mobile order by %I %s limit $6 offset $7)t$Q$,v_sort,v_dir);
  elsif v_type='supplier_due' then
    v_title:='Supplier Due Report';v_columns:='[{"key":"supplier","label":"Supplier"},{"key":"mobile","label":"Mobile"},{"key":"purchases","label":"Purchases","kind":"number"},{"key":"total","label":"Purchase Total","kind":"money"},{"key":"paid","label":"Paid","kind":"money"},{"key":"due","label":"Outstanding","kind":"money"}]';
    v_summary:=jsonb_build_array();v_sort:=case p_sort when 'supplier' then 'supplier' when 'purchases' then 'purchases' when 'total' then 'total' when 'paid' then 'paid' when 'due' then 'due' else 'due' end;
    q:=format($Q$select coalesce(max(__total),0),coalesce(jsonb_agg(to_jsonb(t)-'__total'),'[]'::jsonb) from (select s.id,s.name supplier,s.mobile,count(p.id) purchases,sum(p.total_amount) total,sum(p.paid_amount) paid,sum(p.due_amount) due,count(*) over() __total from public.suppliers s join public.purchases p on p.supplier_id=s.id and p.shop_id=s.shop_id where s.shop_id=$1 and p.status='completed' and p.due_amount>0 and p.purchase_date between $2 and $3 and ($4 is null or p.branch_id=$4) and ($5 is null or s.name ilike '%%'||$5||'%%' or s.mobile ilike '%%'||$5||'%%') group by s.id,s.name,s.mobile order by %I %s limit $6 offset $7)t$Q$,v_sort,v_dir);
  elsif v_type='profit_loss' then
    v_title:='Profit & Loss Report';v_columns:='[{"key":"metric","label":"Metric"},{"key":"amount","label":"Amount","kind":"money"}]';
    select coalesce(sum(i.subtotal-i.item_discount-i.invoice_discount+i.round_off),0) into v_revenue from public.invoices i where i.shop_id=v_shop and i.status='completed' and i.payment_status<>'refunded' and i.invoice_date::date between p_start_date and p_end_date and (v_branch is null or i.branch_id=v_branch);
    select coalesce(sum(ii.quantity*ii.cost_price),0) into v_cogs from public.invoice_items ii join public.invoices i on i.id=ii.invoice_id where ii.shop_id=v_shop and i.status='completed' and i.payment_status<>'refunded' and i.invoice_date::date between p_start_date and p_end_date and (v_branch is null or i.branch_id=v_branch);
    select coalesce(sum(e.amount),0) into v_expenses from public.expenses e where e.shop_id=v_shop and e.expense_date between p_start_date and p_end_date and (v_branch is null or e.branch_id=v_branch);
    v_gross_profit:=v_revenue-v_cogs; v_net_profit:=v_gross_profit-v_expenses;
    v_summary:=jsonb_build_array(jsonb_build_object('key','revenue','label','Revenue','value',v_revenue,'kind','money'),jsonb_build_object('key','gross_profit','label','Gross Profit','value',v_gross_profit,'kind','money'),jsonb_build_object('key','expenses','label','Expenses','value',v_expenses,'kind','money'),jsonb_build_object('key','net_profit','label','Net Profit','value',v_net_profit,'kind','money'));
    v_rows:=jsonb_build_array(jsonb_build_object('metric','Revenue','amount',v_revenue),jsonb_build_object('metric','Cost of Goods Sold','amount',v_cogs),jsonb_build_object('metric','Gross Profit','amount',v_gross_profit),jsonb_build_object('metric','Expenses','amount',v_expenses),jsonb_build_object('metric','Net Profit','amount',v_net_profit)); v_total:=5;
    return jsonb_build_object('type',v_type,'title',v_title,'start_date',p_start_date,'end_date',p_end_date,'branch_name',v_branch_name,'columns',v_columns,'summary',v_summary,'rows',v_rows,'total',v_total,'generated_at',now());
  else raise exception 'Unsupported report type';
  end if;

  execute q into v_total,v_rows using v_shop,p_start_date,p_end_date,v_branch,nullif(trim(coalesce(p_search,'')),''),v_limit,v_offset;
  return jsonb_build_object('type',v_type,'title',v_title,'start_date',p_start_date,'end_date',p_end_date,'branch_name',v_branch_name,'columns',v_columns,'summary',v_summary,'rows',v_rows,'total',v_total,'generated_at',now());
end;$$;


create or replace function public.billnivo_report_insights(p_start_date date,p_end_date date,p_branch_id uuid default null)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare v_user uuid:=auth.uid();v_shop uuid;v_member_branch uuid;v_role text;v_branch uuid;v_trend jsonb:='[]';v_pay jsonb:='[]';begin
 if v_user is null then raise exception 'Authentication required'; end if;
 select su.shop_id,su.branch_id,su.role into v_shop,v_member_branch,v_role from public.shop_users su where su.user_id=v_user and su.is_active=true order by su.created_at limit 1;
 if v_shop is null or v_role not in ('owner','admin','manager','accountant') then raise exception 'Permission denied'; end if;
 v_branch:=coalesce(v_member_branch,p_branch_id);
 if v_member_branch is not null and p_branch_id is not null and p_branch_id<>v_member_branch then raise exception 'Branch access denied'; end if;
 select coalesce(jsonb_agg(jsonb_build_object('date',x.d,'label',to_char(x.d,'DD Mon'),'sales',x.sales,'profit',x.profit) order by x.d),'[]'::jsonb) into v_trend from (select d::date d,coalesce(sum(i.total_amount),0) sales,coalesce(sum(i.total_amount),0)-coalesce((select sum(ii.quantity*ii.cost_price) from public.invoice_items ii join public.invoices ix on ix.id=ii.invoice_id where ii.shop_id=v_shop and ix.status='completed' and ix.payment_status<>'refunded' and ix.invoice_date::date=d and (v_branch is null or ix.branch_id=v_branch)),0)-coalesce((select sum(e.amount) from public.expenses e where e.shop_id=v_shop and e.expense_date=d and (v_branch is null or e.branch_id=v_branch)),0) profit from generate_series(p_start_date,p_end_date,'1 day') d left join public.invoices i on i.shop_id=v_shop and i.status='completed' and i.payment_status<>'refunded' and i.invoice_date::date=d and (v_branch is null or i.branch_id=v_branch) group by d) x;
 with m as(select p.payment_method method,sum(p.amount) amount from public.payments p where p.shop_id=v_shop and p.status='completed' and p.payment_method<>'credit' and p.payment_date::date between p_start_date and p_end_date and (v_branch is null or p.branch_id=v_branch) group by p.payment_method union all select 'credit',coalesce(sum(i.due_amount),0) from public.invoices i where i.shop_id=v_shop and i.status='completed' and i.payment_status<>'refunded' and i.invoice_date::date between p_start_date and p_end_date and (v_branch is null or i.branch_id=v_branch) having coalesce(sum(i.due_amount),0)>0),t as(select coalesce(sum(amount),0) total from m) select coalesce(jsonb_agg(jsonb_build_object('method',m.method,'amount',m.amount,'percentage',case when t.total=0 then 0 else round(m.amount*100/t.total,2) end) order by m.amount desc),'[]'::jsonb) into v_pay from m cross join t;
 return jsonb_build_object('trend',v_trend,'payment_breakdown',v_pay);
end;$$;

revoke all on function public.billnivo_dashboard_branches() from public;
revoke all on function public.billnivo_dashboard_summary(uuid) from public;
revoke all on function public.billnivo_report_data(text,date,date,uuid,text,text,text,integer,integer) from public;
revoke all on function public.billnivo_report_insights(date,date,uuid) from public;
grant execute on function public.billnivo_dashboard_branches() to authenticated;
grant execute on function public.billnivo_dashboard_summary(uuid) to authenticated;
grant execute on function public.billnivo_report_data(text,date,date,uuid,text,text,text,integer,integer) to authenticated;
grant execute on function public.billnivo_report_insights(date,date,uuid) to authenticated;

-- RLS remains the database boundary for direct table access. Create only missing policies.
alter table public.invoices enable row level security;
alter table public.invoice_items enable row level security;
alter table public.payments enable row level security;
alter table public.purchases enable row level security;
alter table public.purchase_items enable row level security;
alter table public.products enable row level security;
alter table public.expenses enable row level security;
alter table public.expense_categories enable row level security;
alter table public.customers enable row level security;
alter table public.suppliers enable row level security;
alter table public.branches enable row level security;

do $$ declare t text; begin
  foreach t in array array['invoices','invoice_items','payments','purchases','purchase_items','products','expenses','expense_categories','customers','suppliers','branches'] loop
    if not exists(select 1 from pg_policies where schemaname='public' and tablename=t and policyname='billnivo_tenant_select') then
      execute format('create policy billnivo_tenant_select on public.%I for select to authenticated using (exists (select 1 from public.shop_users su where su.user_id=auth.uid() and su.is_active=true and su.shop_id=%I.shop_id))',t,t);
    end if;
  end loop;
end $$;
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
