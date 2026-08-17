-- ============================================================
-- BILLNIVO
-- Supplier & Purchase Management support
-- ============================================================

-- ------------------------------------------------------------
-- Duplicate supplier invoice protection
-- ------------------------------------------------------------

create unique index if not exists
  purchases_supplier_invoice_unique
on public.purchases(
  shop_id,
  supplier_id,
  supplier_invoice_number
)
where
  supplier_invoice_number is not null
  and btrim(supplier_invoice_number) <> '';


-- ------------------------------------------------------------
-- Authorization helper
-- ------------------------------------------------------------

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
      and su.role = any(p_roles)
  );
$$;

revoke all
on function public.billnivo_has_shop_role(uuid, text[])
from public;

grant execute
on function public.billnivo_has_shop_role(uuid, text[])
to authenticated;


-- ------------------------------------------------------------
-- Enable RLS for module tables
-- ------------------------------------------------------------

alter table public.suppliers enable row level security;
alter table public.purchases enable row level security;
alter table public.purchase_items enable row level security;
alter table public.supplier_payments enable row level security;
alter table public.stock_ledger enable row level security;
alter table public.products enable row level security;


-- ------------------------------------------------------------
-- Suppliers RLS
-- ------------------------------------------------------------

drop policy if exists
  billnivo_suppliers_select
on public.suppliers;

create policy billnivo_suppliers_select
on public.suppliers
for select
to authenticated
using (
  public.billnivo_has_shop_role(
    shop_id,
    array[
      'owner',
      'admin',
      'manager',
      'inventory',
      'accountant'
    ]
  )
);


drop policy if exists
  billnivo_suppliers_insert
on public.suppliers;

create policy billnivo_suppliers_insert
on public.suppliers
for insert
to authenticated
with check (
  public.billnivo_has_shop_role(
    shop_id,
    array[
      'owner',
      'admin',
      'manager'
    ]
  )
);


drop policy if exists
  billnivo_suppliers_update
on public.suppliers;

create policy billnivo_suppliers_update
on public.suppliers
for update
to authenticated
using (
  public.billnivo_has_shop_role(
    shop_id,
    array[
      'owner',
      'admin',
      'manager'
    ]
  )
)
with check (
  public.billnivo_has_shop_role(
    shop_id,
    array[
      'owner',
      'admin',
      'manager'
    ]
  )
);


drop policy if exists
  billnivo_suppliers_delete
on public.suppliers;

create policy billnivo_suppliers_delete
on public.suppliers
for delete
to authenticated
using (
  public.billnivo_has_shop_role(
    shop_id,
    array[
      'owner',
      'admin',
      'manager'
    ]
  )
);


-- ------------------------------------------------------------
-- Purchases read RLS
-- Writes are normally performed through the secure transaction RPCs.
-- ------------------------------------------------------------

drop policy if exists
  billnivo_purchases_select
on public.purchases;

create policy billnivo_purchases_select
on public.purchases
for select
to authenticated
using (
  public.billnivo_has_shop_role(
    shop_id,
    array[
      'owner',
      'admin',
      'manager',
      'inventory',
      'accountant'
    ]
  )
);


drop policy if exists
  billnivo_purchase_items_select
on public.purchase_items;

create policy billnivo_purchase_items_select
on public.purchase_items
for select
to authenticated
using (
  public.billnivo_has_shop_role(
    shop_id,
    array[
      'owner',
      'admin',
      'manager',
      'inventory',
      'accountant'
    ]
  )
);


drop policy if exists
  billnivo_supplier_payments_select
on public.supplier_payments;

create policy billnivo_supplier_payments_select
on public.supplier_payments
for select
to authenticated
using (
  public.billnivo_has_shop_role(
    shop_id,
    array[
      'owner',
      'admin',
      'manager',
      'inventory',
      'accountant'
    ]
  )
);


drop policy if exists
  billnivo_stock_ledger_select
on public.stock_ledger;

create policy billnivo_stock_ledger_select
on public.stock_ledger
for select
to authenticated
using (
  public.billnivo_has_shop_role(
    shop_id,
    array[
      'owner',
      'admin',
      'manager',
      'inventory',
      'accountant'
    ]
  )
);


-- Product lookup required by purchase product search.
-- All active shop users can read their own shop's products.
drop policy if exists
  billnivo_products_shop_member_select
on public.products;

create policy billnivo_products_shop_member_select
on public.products
for select
to authenticated
using (
  exists (
    select 1
    from public.shop_users su
    where su.user_id = auth.uid()
      and su.shop_id = products.shop_id
      and su.is_active = true
  )
);


-- ============================================================
-- Supplier list
-- ============================================================

create or replace function public.billnivo_supplier_list(
  p_shop_id uuid,
  p_search text default null,
  p_status text default 'all',
  p_sort text default 'name_asc',
  p_offset integer default 0,
  p_limit integer default 20
)
returns table (
  id uuid,
  shop_id uuid,
  name varchar,
  contact_person varchar,
  mobile varchar,
  email varchar,
  gst_number varchar,
  tax_number varchar,
  address text,
  opening_balance numeric,
  credit_days integer,
  notes text,
  is_active boolean,
  created_at timestamptz,
  updated_at timestamptz,
  total_purchases numeric,
  total_paid numeric,
  outstanding numeric,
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
    array[
      'owner',
      'admin',
      'manager',
      'inventory',
      'accountant'
    ]
  ) then
    raise exception 'permission denied'
      using errcode = '42501';
  end if;

  return query
  with purchase_totals as (
    select
      p.supplier_id,
      coalesce(
        sum(p.total_amount)
          filter (
            where p.status <> 'cancelled'
          ),
        0
      )::numeric as purchases_total
    from public.purchases p
    where p.shop_id = p_shop_id
    group by p.supplier_id
  ),
  payment_totals as (
    select
      sp.supplier_id,
      coalesce(sum(sp.amount), 0)::numeric
        as payments_total
    from public.supplier_payments sp
    where sp.shop_id = p_shop_id
    group by sp.supplier_id
  ),
  rows as (
    select
      s.*,
      coalesce(
        pt.purchases_total,
        0
      ) as purchases_total,
      coalesce(
        pay.payments_total,
        0
      ) as payments_total,
      (
        s.opening_balance
        + coalesce(
            pt.purchases_total,
            0
          )
        - coalesce(
            pay.payments_total,
            0
          )
      )::numeric as balance
    from public.suppliers s
    left join purchase_totals pt
      on pt.supplier_id = s.id
    left join payment_totals pay
      on pay.supplier_id = s.id
    where s.shop_id = p_shop_id
      and (
        p_status = 'all'
        or (
          p_status = 'active'
          and s.is_active
        )
        or (
          p_status = 'inactive'
          and not s.is_active
        )
      )
      and (
        p_search is null
        or p_search = ''
        or s.name ilike '%' || p_search || '%'
        or coalesce(
          s.contact_person,
          ''
        ) ilike '%' || p_search || '%'
        or coalesce(
          s.mobile,
          ''
        ) ilike '%' || p_search || '%'
        or coalesce(
          s.email,
          ''
        ) ilike '%' || p_search || '%'
      )
  )
  select
    r.id,
    r.shop_id,
    r.name,
    r.contact_person,
    r.mobile,
    r.email,
    r.gst_number,
    r.tax_number,
    r.address,
    r.opening_balance,
    r.credit_days,
    r.notes,
    r.is_active,
    r.created_at,
    r.updated_at,
    r.purchases_total,
    r.payments_total,
    r.balance,
    count(*) over()
  from rows r
  order by
    case
      when p_sort = 'name_asc'
      then lower(r.name)
    end asc,
    case
      when p_sort = 'name_desc'
      then lower(r.name)
    end desc,
    case
      when p_sort = 'outstanding_desc'
      then r.balance
    end desc,
    lower(r.name) asc
  offset greatest(p_offset, 0)
  limit least(
    greatest(p_limit, 1),
    100
  );
end;
$$;

revoke all
on function public.billnivo_supplier_list(
  uuid,
  text,
  text,
  text,
  integer,
  integer
)
from public;

grant execute
on function public.billnivo_supplier_list(
  uuid,
  text,
  text,
  text,
  integer,
  integer
)
to authenticated;


-- ============================================================
-- Supplier dashboard statistics
-- ============================================================

create or replace function public.billnivo_supplier_stats(
  p_shop_id uuid
)
returns table (
  total_suppliers bigint,
  active_suppliers bigint,
  month_purchases numeric,
  month_paid numeric,
  total_payable numeric,
  overdue_count bigint
)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
begin
  if not public.billnivo_has_shop_role(
    p_shop_id,
    array[
      'owner',
      'admin',
      'manager',
      'inventory',
      'accountant'
    ]
  ) then
    raise exception 'permission denied'
      using errcode = '42501';
  end if;

  return query
  select
    (
      select count(*)
      from public.suppliers s
      where s.shop_id = p_shop_id
    )::bigint,

    (
      select count(*)
      from public.suppliers s
      where s.shop_id = p_shop_id
        and s.is_active
    )::bigint,

    coalesce(
      (
        select sum(p.total_amount)
        from public.purchases p
        where p.shop_id = p_shop_id
          and p.status <> 'cancelled'
          and p.purchase_date
            >= date_trunc(
              'month',
              current_date
            )::date
          and p.purchase_date
            < (
              date_trunc(
                'month',
                current_date
              )
              + interval '1 month'
            )::date
      ),
      0
    )::numeric,

    coalesce(
      (
        select sum(sp.amount)
        from public.supplier_payments sp
        where sp.shop_id = p_shop_id
          and sp.payment_date
            >= date_trunc(
              'month',
              now()
            )
          and sp.payment_date
            < (
              date_trunc(
                'month',
                now()
              )
              + interval '1 month'
            )
      ),
      0
    )::numeric,

    coalesce(
      (
        select
          sum(s.opening_balance)
          + coalesce(
              (
                select sum(
                  p.total_amount
                )
                from public.purchases p
                where
                  p.shop_id = p_shop_id
                  and p.status
                    <> 'cancelled'
              ),
              0
            )
          - coalesce(
              (
                select sum(
                  sp.amount
                )
                from public.supplier_payments sp
                where
                  sp.shop_id = p_shop_id
              ),
              0
            )
        from public.suppliers s
        where s.shop_id = p_shop_id
      ),
      0
    )::numeric,

    (
      select count(*)
      from public.purchases p
      where p.shop_id = p_shop_id
        and p.status <> 'cancelled'
        and p.due_amount > 0
        and p.due_date is not null
        and p.due_date < current_date
    )::bigint;
end;
$$;

revoke all
on function public.billnivo_supplier_stats(uuid)
from public;

grant execute
on function public.billnivo_supplier_stats(uuid)
to authenticated;


-- ============================================================
-- Supplier ledger
-- ============================================================

create or replace function public.billnivo_supplier_ledger(
  p_shop_id uuid,
  p_supplier_id uuid
)
returns table (
  entry_date timestamptz,
  entry_type text,
  reference_id uuid,
  reference_number text,
  debit numeric,
  credit numeric,
  running_balance numeric,
  notes text
)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
begin
  if not public.billnivo_has_shop_role(
    p_shop_id,
    array[
      'owner',
      'admin',
      'manager',
      'inventory',
      'accountant'
    ]
  ) then
    raise exception 'permission denied'
      using errcode = '42501';
  end if;

  if not exists (
    select 1
    from public.suppliers s
    where s.id = p_supplier_id
      and s.shop_id = p_shop_id
  ) then
    raise exception 'supplier not found';
  end if;

  return query
  with entries as (
    select
      s.created_at as entry_date,
      'opening_balance'::text
        as entry_type,
      null::uuid as reference_id,
      'Opening Balance'::text
        as reference_number,
      s.opening_balance::numeric
        as debit,
      0::numeric as credit,
      s.notes::text as notes,
      0 as order_group
    from public.suppliers s
    where s.id = p_supplier_id
      and s.shop_id = p_shop_id

    union all

    select
      p.purchase_date::timestamptz,
      'purchase'::text,
      p.id,
      p.purchase_number::text,
      p.total_amount::numeric,
      0::numeric,
      p.notes::text,
      1
    from public.purchases p
    where p.shop_id = p_shop_id
      and p.supplier_id = p_supplier_id
      and p.status <> 'cancelled'

    union all

    select
      sp.payment_date,
      'payment'::text,
      sp.id,
      coalesce(
        sp.reference_number,
        'Supplier Payment'
      )::text,
      0::numeric,
      sp.amount::numeric,
      sp.notes::text,
      2
    from public.supplier_payments sp
    where sp.shop_id = p_shop_id
      and sp.supplier_id = p_supplier_id
  ),
  ordered as (
    select
      e.*,
      row_number() over (
        order by
          e.entry_date,
          e.order_group,
          e.reference_id
      ) as sequence_no
    from entries e
  )
  select
    o.entry_date,
    o.entry_type,
    o.reference_id,
    o.reference_number,
    o.debit,
    o.credit,
    sum(
      o.debit - o.credit
    ) over (
      order by o.sequence_no
      rows unbounded preceding
    )::numeric as running_balance,
    o.notes
  from ordered o
  order by o.sequence_no;
end;
$$;

revoke all
on function public.billnivo_supplier_ledger(
  uuid,
  uuid
)
from public;

grant execute
on function public.billnivo_supplier_ledger(
  uuid,
  uuid
)
to authenticated;


-- ============================================================
-- Purchase list with database-side search/pagination
-- ============================================================

create or replace function public.billnivo_purchase_list(
  p_shop_id uuid,
  p_search text default null,
  p_supplier_id uuid default null,
  p_payment_status text default 'all',
  p_status text default 'all',
  p_sort text default 'newest',
  p_offset integer default 0,
  p_limit integer default 20
)
returns table (
  id uuid,
  purchase_number varchar,
  supplier_invoice_number varchar,
  purchase_date date,
  due_date date,
  supplier_id uuid,
  supplier_name varchar,
  item_count bigint,
  total_amount numeric,
  paid_amount numeric,
  due_amount numeric,
  payment_status varchar,
  status varchar,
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
    array[
      'owner',
      'admin',
      'manager',
      'inventory',
      'accountant'
    ]
  ) then
    raise exception 'permission denied'
      using errcode = '42501';
  end if;

  return query
  with filtered as (
    select
      p.id,
      p.purchase_number,
      p.supplier_invoice_number,
      p.purchase_date,
      p.due_date,
      p.supplier_id,
      s.name as supplier_name,
      (
        select count(*)
        from public.purchase_items pi
        where pi.purchase_id = p.id
          and pi.shop_id = p_shop_id
      )::bigint as item_count,
      p.total_amount,
      p.paid_amount,
      p.due_amount,
      p.payment_status,
      p.status
    from public.purchases p
    join public.suppliers s
      on s.id = p.supplier_id
      and s.shop_id = p.shop_id
    where p.shop_id = p_shop_id

      and (
        p_supplier_id is null
        or p.supplier_id = p_supplier_id
      )

      and (
        p_payment_status = 'all'
        or p.payment_status
          = p_payment_status
      )

      and (
        p_status = 'all'
        or p.status = p_status
      )

      and (
        p_search is null
        or p_search = ''
        or p.purchase_number
          ilike '%' || p_search || '%'
        or coalesce(
          p.supplier_invoice_number,
          ''
        ) ilike '%' || p_search || '%'
        or s.name
          ilike '%' || p_search || '%'
      )
  )
  select
    f.*,
    count(*) over() as total_count
  from filtered f
  order by
    case
      when p_sort = 'oldest'
      then f.purchase_date
    end asc,

    case
      when p_sort = 'amount_desc'
      then f.total_amount
    end desc,

    case
      when p_sort = 'newest'
        or p_sort not in (
          'oldest',
          'amount_desc'
        )
      then f.purchase_date
    end desc,

    f.id desc

  offset greatest(p_offset, 0)

  limit least(
    greatest(p_limit, 1),
    100
  );
end;
$$;

revoke all
on function public.billnivo_purchase_list(
  uuid,
  text,
  uuid,
  text,
  text,
  text,
  integer,
  integer
)
from public;

grant execute
on function public.billnivo_purchase_list(
  uuid,
  text,
  uuid,
  text,
  text,
  text,
  integer,
  integer
)
to authenticated;


-- ============================================================
-- Purchase number generator
-- ============================================================

create or replace function public.billnivo_generate_purchase_number(
  p_shop_id uuid
)
returns text
language plpgsql
volatile
security definer
set search_path = public, pg_temp
as $$
declare
  v_number text;
begin
  loop
    v_number :=
      'PUR-'
      || to_char(
        current_date,
        'YYYYMMDD'
      )
      || '-'
      || upper(
        substr(
          replace(
            gen_random_uuid()::text,
            '-',
            ''
          ),
          1,
          6
        )
      );

    exit when not exists (
      select 1
      from public.purchases p
      where p.shop_id = p_shop_id
        and p.purchase_number
          = v_number
    );
  end loop;

  return v_number;
end;
$$;


-- ============================================================
-- CREATE PURCHASE - atomic transaction
-- ============================================================

create or replace function public.billnivo_create_purchase(
  p_shop_id uuid,
  p_branch_id uuid,
  p_supplier_id uuid,
  p_supplier_invoice_number text,
  p_purchase_date date,
  p_due_date date,
  p_discount_amount numeric,
  p_other_charges numeric,
  p_notes text,
  p_amount_paid numeric,
  p_payment_method text,
  p_payment_reference text,
  p_items jsonb
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_purchase_id uuid;
  v_purchase_number text;

  v_item jsonb;
  v_product public.products%rowtype;

  v_quantity numeric(14,3);
  v_price numeric(14,2);
  v_item_discount numeric(14,2);
  v_tax_rate numeric(6,3);

  v_gross numeric(14,2);
  v_taxable numeric(14,2);
  v_tax numeric(14,2);
  v_line_total numeric(14,2);

  v_subtotal numeric(14,2) := 0;
  v_tax_total numeric(14,2) := 0;
  v_item_discount_total numeric(14,2) := 0;
  v_total numeric(14,2) := 0;
  v_paid numeric(14,2) := 0;
  v_due numeric(14,2) := 0;
  v_payment_status text := 'unpaid';
  v_new_stock numeric(14,3);
begin
  if not public.billnivo_has_shop_role(
    p_shop_id,
    array[
      'owner',
      'admin',
      'manager',
      'inventory'
    ]
  ) then
    raise exception 'permission denied'
      using errcode = '42501';
  end if;

  if p_branch_id is not null
     and not exists (
       select 1
       from public.branches b
       where b.id = p_branch_id
         and b.shop_id = p_shop_id
         and b.is_active
     ) then
    raise exception 'Invalid branch';
  end if;

  if not exists (
    select 1
    from public.suppliers s
    where s.id = p_supplier_id
      and s.shop_id = p_shop_id
      and s.is_active
  ) then
    raise exception 'Invalid supplier';
  end if;

  if p_purchase_date is null then
    raise exception 'Purchase date is required';
  end if;

  if p_due_date is not null
     and p_due_date < p_purchase_date then
    raise exception 'Due date cannot be before purchase date';
  end if;

  if p_items is null
     or jsonb_typeof(p_items) <> 'array'
     or jsonb_array_length(p_items) = 0 then
    raise exception 'At least one purchase item is required';
  end if;

  if coalesce(p_discount_amount, 0) < 0
     or coalesce(p_other_charges, 0) < 0
     or coalesce(p_amount_paid, 0) < 0 then
    raise exception 'Amounts cannot be negative';
  end if;

  if p_supplier_invoice_number is not null
     and btrim(p_supplier_invoice_number) <> ''
     and exists (
       select 1
       from public.purchases p
       where p.shop_id = p_shop_id
         and p.supplier_id = p_supplier_id
         and p.supplier_invoice_number
           = btrim(
             p_supplier_invoice_number
           )
     ) then
    raise exception 'Duplicate supplier invoice';
  end if;

  v_purchase_number :=
    public.billnivo_generate_purchase_number(
      p_shop_id
    );

  insert into public.purchases (
    shop_id,
    branch_id,
    supplier_id,
    purchase_number,
    supplier_invoice_number,
    purchase_date,
    due_date,
    subtotal,
    discount_amount,
    tax_amount,
    other_charges,
    total_amount,
    paid_amount,
    due_amount,
    payment_status,
    status,
    notes,
    created_by
  )
  values (
    p_shop_id,
    p_branch_id,
    p_supplier_id,
    v_purchase_number,
    nullif(
      btrim(
        coalesce(
          p_supplier_invoice_number,
          ''
        )
      ),
      ''
    ),
    p_purchase_date,
    p_due_date,
    0,
    coalesce(
      p_discount_amount,
      0
    ),
    0,
    coalesce(
      p_other_charges,
      0
    ),
    0,
    0,
    0,
    'unpaid',
    'completed',
    p_notes,
    v_user_id
  )
  returning id
  into v_purchase_id;


  for v_item in
    select value
    from jsonb_array_elements(
      p_items
    )
  loop
    v_quantity :=
      (v_item->>'quantity')::numeric;

    v_price :=
      (v_item->>'purchase_price')::numeric;

    v_item_discount :=
      coalesce(
        (
          v_item->>'discount_amount'
        )::numeric,
        0
      );

    v_tax_rate :=
      coalesce(
        (
          v_item->>'tax_rate'
        )::numeric,
        0
      );

    if v_quantity <= 0 then
      raise exception 'Quantity must be greater than zero';
    end if;

    if v_price < 0
       or v_item_discount < 0
       or v_tax_rate < 0
       or v_tax_rate > 100 then
      raise exception 'Invalid purchase item amount';
    end if;

    select *
    into v_product
    from public.products p
    where p.id =
      (v_item->>'product_id')::uuid
      and p.shop_id = p_shop_id
      and p.is_active
    for update;

    if not found then
      raise exception 'Product not found';
    end if;

    v_gross :=
      round(
        v_quantity * v_price,
        2
      );

    if v_item_discount > v_gross then
      raise exception 'Item discount cannot exceed line amount';
    end if;

    v_taxable :=
      v_gross
      - v_item_discount;

    v_tax :=
      round(
        v_taxable
        * v_tax_rate
        / 100,
        2
      );

    v_line_total :=
      round(
        v_taxable + v_tax,
        2
      );

    insert into public.purchase_items (
      shop_id,
      purchase_id,
      product_id,
      quantity,
      purchase_price,
      discount_amount,
      tax_rate,
      tax_amount,
      line_total
    )
    values (
      p_shop_id,
      v_purchase_id,
      v_product.id,
      v_quantity,
      v_price,
      v_item_discount,
      v_tax_rate,
      v_tax,
      v_line_total
    );

    v_subtotal :=
      v_subtotal + v_gross;

    v_item_discount_total :=
      v_item_discount_total
      + v_item_discount;

    v_tax_total :=
      v_tax_total + v_tax;

    if v_product.track_stock then
      v_new_stock :=
        v_product.current_stock
        + v_quantity;

      update public.products
      set
        current_stock =
          v_new_stock,
        purchase_price =
          v_price
      where id = v_product.id;

      insert into public.stock_ledger (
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
      )
      values (
        p_shop_id,
        p_branch_id,
        v_product.id,
        'purchase',
        'purchase',
        v_purchase_id,
        v_quantity,
        0,
        v_new_stock,
        v_price,
        'Purchase '
          || v_purchase_number,
        v_user_id
      );
    end if;
  end loop;


  v_total :=
    round(
      v_subtotal
      - v_item_discount_total
      + v_tax_total
      - coalesce(
          p_discount_amount,
          0
        )
      + coalesce(
          p_other_charges,
          0
        ),
      2
    );

  if v_total < 0 then
    raise exception 'Purchase total cannot be negative';
  end if;

  if p_payment_method = 'credit' then
    v_paid := 0;
  else
    if p_payment_method not in (
      'cash',
      'upi',
      'card',
      'bank'
    ) then
      raise exception 'Invalid payment method';
    end if;

    v_paid :=
      round(
        coalesce(
          p_amount_paid,
          0
        ),
        2
      );
  end if;

  if v_paid > v_total then
    raise exception 'Paid amount cannot exceed purchase total';
  end if;

  v_due :=
    v_total - v_paid;

  v_payment_status :=
    case
      when v_due = 0
        then 'paid'
      when v_paid > 0
        then 'partial'
      else 'unpaid'
    end;

  update public.purchases
  set
    subtotal =
      round(v_subtotal, 2),
    discount_amount =
      round(
        coalesce(
          p_discount_amount,
          0
        ),
        2
      ),
    tax_amount =
      round(v_tax_total, 2),
    other_charges =
      round(
        coalesce(
          p_other_charges,
          0
        ),
        2
      ),
    total_amount = v_total,
    paid_amount = v_paid,
    due_amount = v_due,
    payment_status =
      v_payment_status
  where id = v_purchase_id;


  if v_paid > 0 then
    insert into public.supplier_payments (
      shop_id,
      supplier_id,
      purchase_id,
      amount,
      payment_method,
      reference_number,
      payment_date,
      notes,
      created_by
    )
    values (
      p_shop_id,
      p_supplier_id,
      v_purchase_id,
      v_paid,
      p_payment_method,
      p_payment_reference,
      now(),
      'Initial purchase payment',
      v_user_id
    );
  end if;

  return v_purchase_id;
end;
$$;

revoke all
on function public.billnivo_create_purchase(
  uuid,
  uuid,
  uuid,
  text,
  date,
  date,
  numeric,
  numeric,
  text,
  numeric,
  text,
  text,
  jsonb
)
from public;

grant execute
on function public.billnivo_create_purchase(
  uuid,
  uuid,
  uuid,
  text,
  date,
  date,
  numeric,
  numeric,
  text,
  numeric,
  text,
  text,
  jsonb
)
to authenticated;


-- ============================================================
-- UPDATE PURCHASE - atomic item & inventory adjustment
-- ============================================================

create or replace function public.billnivo_update_purchase(
  p_shop_id uuid,
  p_purchase_id uuid,
  p_supplier_id uuid,
  p_supplier_invoice_number text,
  p_purchase_date date,
  p_due_date date,
  p_discount_amount numeric,
  p_other_charges numeric,
  p_notes text,
  p_items jsonb
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_purchase public.purchases%rowtype;
  v_item jsonb;
  v_product public.products%rowtype;

  v_quantity numeric(14,3);
  v_price numeric(14,2);
  v_item_discount numeric(14,2);
  v_tax_rate numeric(6,3);

  v_gross numeric(14,2);
  v_taxable numeric(14,2);
  v_tax numeric(14,2);
  v_line_total numeric(14,2);

  v_subtotal numeric(14,2) := 0;
  v_item_discount_total numeric(14,2) := 0;
  v_tax_total numeric(14,2) := 0;
  v_total numeric(14,2) := 0;
  v_due numeric(14,2) := 0;

  v_delta record;
  v_new_stock numeric(14,3);
begin
  if not public.billnivo_has_shop_role(
    p_shop_id,
    array[
      'owner',
      'admin',
      'manager',
      'inventory'
    ]
  ) then
    raise exception 'permission denied'
      using errcode = '42501';
  end if;

  select *
  into v_purchase
  from public.purchases p
  where p.id = p_purchase_id
    and p.shop_id = p_shop_id
  for update;

  if not found then
    raise exception 'Purchase not found';
  end if;

  if v_purchase.status = 'cancelled' then
    raise exception 'Cancelled purchases cannot be edited';
  end if;

  if not exists (
    select 1
    from public.suppliers s
    where s.id = p_supplier_id
      and s.shop_id = p_shop_id
      and s.is_active
  ) then
    raise exception 'Invalid supplier';
  end if;

  if p_due_date is not null
     and p_due_date < p_purchase_date then
    raise exception 'Due date cannot be before purchase date';
  end if;

  if p_items is null
     or jsonb_typeof(p_items) <> 'array'
     or jsonb_array_length(p_items) = 0 then
    raise exception 'At least one purchase item is required';
  end if;

  if p_supplier_invoice_number is not null
     and btrim(p_supplier_invoice_number) <> ''
     and exists (
       select 1
       from public.purchases p
       where p.shop_id = p_shop_id
         and p.supplier_id = p_supplier_id
         and p.supplier_invoice_number
           = btrim(
             p_supplier_invoice_number
           )
         and p.id <> p_purchase_id
     ) then
    raise exception 'Duplicate supplier invoice';
  end if;


  create temporary table if not exists
    pg_temp.billnivo_new_purchase_items (
      product_id uuid,
      quantity numeric(14,3),
      purchase_price numeric(14,2),
      discount_amount numeric(14,2),
      tax_rate numeric(6,3),
      tax_amount numeric(14,2),
      line_total numeric(14,2)
    )
  on commit drop;

  truncate table
    pg_temp.billnivo_new_purchase_items;


  for v_item in
    select value
    from jsonb_array_elements(
      p_items
    )
  loop
    v_quantity :=
      (v_item->>'quantity')::numeric;

    v_price :=
      (v_item->>'purchase_price')::numeric;

    v_item_discount :=
      coalesce(
        (
          v_item->>'discount_amount'
        )::numeric,
        0
      );

    v_tax_rate :=
      coalesce(
        (
          v_item->>'tax_rate'
        )::numeric,
        0
      );

    if v_quantity <= 0
       or v_price < 0
       or v_item_discount < 0
       or v_tax_rate < 0
       or v_tax_rate > 100 then
      raise exception 'Invalid purchase item';
    end if;

    select *
    into v_product
    from public.products p
    where p.id =
      (v_item->>'product_id')::uuid
      and p.shop_id = p_shop_id
      and p.is_active
    for update;

    if not found then
      raise exception 'Product not found';
    end if;

    v_gross :=
      round(
        v_quantity * v_price,
        2
      );

    if v_item_discount > v_gross then
      raise exception 'Item discount cannot exceed line amount';
    end if;

    v_taxable :=
      v_gross
      - v_item_discount;

    v_tax :=
      round(
        v_taxable
        * v_tax_rate
        / 100,
        2
      );

    v_line_total :=
      round(
        v_taxable + v_tax,
        2
      );

    insert into
      pg_temp.billnivo_new_purchase_items
    values (
      v_product.id,
      v_quantity,
      v_price,
      v_item_discount,
      v_tax_rate,
      v_tax,
      v_line_total
    );

    v_subtotal :=
      v_subtotal + v_gross;

    v_item_discount_total :=
      v_item_discount_total
      + v_item_discount;

    v_tax_total :=
      v_tax_total + v_tax;
  end loop;


  -- Apply only the NET quantity change per product.
  -- This avoids temporarily removing all old stock before re-adding it.
  for v_delta in
    with old_qty as (
      select
        pi.product_id,
        sum(pi.quantity)::numeric
          as quantity
      from public.purchase_items pi
      where pi.purchase_id
        = p_purchase_id
        and pi.shop_id = p_shop_id
      group by pi.product_id
    ),
    new_qty as (
      select
        n.product_id,
        sum(n.quantity)::numeric
          as quantity
      from pg_temp.billnivo_new_purchase_items n
      group by n.product_id
    ),
    all_products as (
      select product_id
      from old_qty

      union

      select product_id
      from new_qty
    )
    select
      a.product_id,
      coalesce(
        n.quantity,
        0
      )
      - coalesce(
          o.quantity,
          0
        ) as delta,
      (
        select max(
          x.purchase_price
        )
        from pg_temp.billnivo_new_purchase_items x
        where x.product_id
          = a.product_id
      ) as new_cost
    from all_products a
    left join old_qty o
      on o.product_id = a.product_id
    left join new_qty n
      on n.product_id = a.product_id
  loop
    select *
    into v_product
    from public.products p
    where p.id =
      v_delta.product_id
      and p.shop_id = p_shop_id
    for update;

    if v_product.track_stock then
      v_new_stock :=
        v_product.current_stock
        + v_delta.delta;

      if v_new_stock < 0 then
        raise exception 'Insufficient stock to edit purchase';
      end if;

      if v_delta.delta <> 0 then
        update public.products
        set
          current_stock =
            v_new_stock,
          purchase_price =
            coalesce(
              v_delta.new_cost,
              purchase_price
            )
        where id = v_product.id;

        insert into public.stock_ledger (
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
        )
        values (
          p_shop_id,
          v_purchase.branch_id,
          v_product.id,
          case
            when v_delta.delta > 0
              then 'purchase'
            else 'adjustment_out'
          end,
          'purchase_edit',
          p_purchase_id,
          greatest(
            v_delta.delta,
            0
          ),
          greatest(
            -v_delta.delta,
            0
          ),
          v_new_stock,
          coalesce(
            v_delta.new_cost,
            v_product.purchase_price
          ),
          'Purchase edit '
            || v_purchase.purchase_number,
          auth.uid()
        );
      end if;
    end if;
  end loop;


  delete from public.purchase_items
  where purchase_id = p_purchase_id
    and shop_id = p_shop_id;


  insert into public.purchase_items (
    shop_id,
    purchase_id,
    product_id,
    quantity,
    purchase_price,
    discount_amount,
    tax_rate,
    tax_amount,
    line_total
  )
  select
    p_shop_id,
    p_purchase_id,
    n.product_id,
    n.quantity,
    n.purchase_price,
    n.discount_amount,
    n.tax_rate,
    n.tax_amount,
    n.line_total
  from pg_temp.billnivo_new_purchase_items n;


  v_total :=
    round(
      v_subtotal
      - v_item_discount_total
      + v_tax_total
      - coalesce(
          p_discount_amount,
          0
        )
      + coalesce(
          p_other_charges,
          0
        ),
      2
    );

  if v_total < 0 then
    raise exception 'Purchase total cannot be negative';
  end if;

  if v_purchase.paid_amount > v_total then
    raise exception 'Purchase total cannot be lower than payments already recorded';
  end if;

  v_due :=
    v_total
    - v_purchase.paid_amount;


  update public.purchases
  set
    supplier_id =
      p_supplier_id,
    supplier_invoice_number =
      nullif(
        btrim(
          coalesce(
            p_supplier_invoice_number,
            ''
          )
        ),
        ''
      ),
    purchase_date =
      p_purchase_date,
    due_date =
      p_due_date,
    subtotal =
      round(
        v_subtotal,
        2
      ),
    discount_amount =
      round(
        coalesce(
          p_discount_amount,
          0
        ),
        2
      ),
    tax_amount =
      round(
        v_tax_total,
        2
      ),
    other_charges =
      round(
        coalesce(
          p_other_charges,
          0
        ),
        2
      ),
    total_amount =
      v_total,
    due_amount =
      v_due,
    payment_status =
      case
        when v_due = 0
          then 'paid'
        when paid_amount > 0
          then 'partial'
        else 'unpaid'
      end,
    notes =
      p_notes
  where id = p_purchase_id;
end;
$$;

revoke all
on function public.billnivo_update_purchase(
  uuid,
  uuid,
  uuid,
  text,
  date,
  date,
  numeric,
  numeric,
  text,
  jsonb
)
from public;

grant execute
on function public.billnivo_update_purchase(
  uuid,
  uuid,
  uuid,
  text,
  date,
  date,
  numeric,
  numeric,
  text,
  jsonb
)
to authenticated;


-- ============================================================
-- CANCEL PURCHASE - stock reversal + payable reversal
-- ============================================================

create or replace function public.billnivo_cancel_purchase(
  p_shop_id uuid,
  p_purchase_id uuid
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_purchase public.purchases%rowtype;
  v_item record;
  v_product public.products%rowtype;
  v_new_stock numeric(14,3);
begin
  if not public.billnivo_has_shop_role(
    p_shop_id,
    array[
      'owner',
      'admin',
      'manager'
    ]
  ) then
    raise exception 'permission denied'
      using errcode = '42501';
  end if;

  select *
  into v_purchase
  from public.purchases p
  where p.id = p_purchase_id
    and p.shop_id = p_shop_id
  for update;

  if not found then
    raise exception 'Purchase not found';
  end if;

  if v_purchase.status = 'cancelled' then
    return;
  end if;

  for v_item in
    select
      pi.product_id,
      sum(pi.quantity)::numeric
        as quantity,
      max(pi.purchase_price)::numeric
        as cost_price
    from public.purchase_items pi
    where pi.purchase_id
      = p_purchase_id
      and pi.shop_id = p_shop_id
    group by pi.product_id
  loop
    select *
    into v_product
    from public.products p
    where p.id =
      v_item.product_id
      and p.shop_id = p_shop_id
    for update;

    if v_product.track_stock then
      v_new_stock :=
        v_product.current_stock
        - v_item.quantity;

      if v_new_stock < 0 then
        raise exception 'Insufficient stock to cancel purchase';
      end if;

      update public.products
      set current_stock =
        v_new_stock
      where id = v_product.id;

      insert into public.stock_ledger (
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
      )
      values (
        p_shop_id,
        v_purchase.branch_id,
        v_product.id,
        'purchase_return',
        'purchase_cancel',
        p_purchase_id,
        0,
        v_item.quantity,
        v_new_stock,
        v_item.cost_price,
        'Cancelled purchase '
          || v_purchase.purchase_number,
        auth.uid()
      );
    end if;
  end loop;

  update public.purchases
  set
    status = 'cancelled',
    due_amount = 0,
    payment_status =
      case
        when paid_amount > 0
          then 'paid'
        else 'unpaid'
      end
  where id = p_purchase_id;
end;
$$;

revoke all
on function public.billnivo_cancel_purchase(
  uuid,
  uuid
)
from public;

grant execute
on function public.billnivo_cancel_purchase(
  uuid,
  uuid
)
to authenticated;


-- ============================================================
-- RECORD SUPPLIER PAYMENT - atomic payment + purchase balance
-- ============================================================

create or replace function public.billnivo_record_supplier_payment(
  p_shop_id uuid,
  p_purchase_id uuid,
  p_amount numeric,
  p_payment_method text,
  p_reference_number text,
  p_payment_date date,
  p_notes text
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_purchase public.purchases%rowtype;
  v_payment_id uuid;
  v_new_paid numeric(14,2);
  v_new_due numeric(14,2);
begin
  if not public.billnivo_has_shop_role(
    p_shop_id,
    array[
      'owner',
      'admin',
      'manager',
      'accountant'
    ]
  ) then
    raise exception 'permission denied'
      using errcode = '42501';
  end if;

  if p_amount is null
     or p_amount <= 0 then
    raise exception 'Payment amount must be greater than zero';
  end if;

  if p_payment_method not in (
    'cash',
    'upi',
    'card',
    'bank'
  ) then
    raise exception 'Invalid payment method';
  end if;

  select *
  into v_purchase
  from public.purchases p
  where p.id = p_purchase_id
    and p.shop_id = p_shop_id
  for update;

  if not found then
    raise exception 'Purchase not found';
  end if;

  if v_purchase.status = 'cancelled' then
    raise exception 'Cannot record payment against a cancelled purchase';
  end if;

  if p_amount > v_purchase.due_amount then
    raise exception 'Payment greater than balance';
  end if;

  insert into public.supplier_payments (
    shop_id,
    supplier_id,
    purchase_id,
    amount,
    payment_method,
    reference_number,
    payment_date,
    notes,
    created_by
  )
  values (
    p_shop_id,
    v_purchase.supplier_id,
    p_purchase_id,
    round(p_amount, 2),
    p_payment_method,
    nullif(
      btrim(
        coalesce(
          p_reference_number,
          ''
        )
      ),
      ''
    ),
    p_payment_date::timestamptz,
    p_notes,
    auth.uid()
  )
  returning id
  into v_payment_id;

  v_new_paid :=
    round(
      v_purchase.paid_amount
      + p_amount,
      2
    );

  v_new_due :=
    round(
      v_purchase.total_amount
      - v_new_paid,
      2
    );

  update public.purchases
  set
    paid_amount =
      v_new_paid,
    due_amount =
      v_new_due,
    payment_status =
      case
        when v_new_due = 0
          then 'paid'
        when v_new_paid > 0
          then 'partial'
        else 'unpaid'
      end
  where id = p_purchase_id;

  return v_payment_id;
end;
$$;

revoke all
on function public.billnivo_record_supplier_payment(
  uuid,
  uuid,
  numeric,
  text,
  text,
  date,
  text
)
from public;

grant execute
on function public.billnivo_record_supplier_payment(
  uuid,
  uuid,
  numeric,
  text,
  text,
  date,
  text
)
to authenticated;


-- ------------------------------------------------------------
-- Useful search/indexes
-- ------------------------------------------------------------

create index if not exists
  suppliers_shop_name_trgm_idx
on public.suppliers
using gin (
  name gin_trgm_ops
);

create index if not exists
  suppliers_shop_mobile_idx
on public.suppliers(
  shop_id,
  mobile
);

create index if not exists
  purchases_shop_date_idx
on public.purchases(
  shop_id,
  purchase_date desc
);

create index if not exists
  purchases_shop_supplier_idx
on public.purchases(
  shop_id,
  supplier_id
);

create index if not exists
  purchase_items_purchase_idx
on public.purchase_items(
  shop_id,
  purchase_id
);

create index if not exists
  supplier_payments_supplier_idx
on public.supplier_payments(
  shop_id,
  supplier_id,
  payment_date desc
);

create index if not exists
  stock_ledger_reference_idx
on public.stock_ledger(
  shop_id,
  reference_type,
  reference_id
);