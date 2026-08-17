-- Billnivo invoice email preparation repair.
-- Fixes direct invoice_deliveries RLS failures while preserving authenticated
-- shop isolation and the invoices module update permission.

create or replace function public.billnivo_prepare_invoice_email(
  p_invoice_id uuid,
  p_token_hash text,
  p_expires_at timestamptz,
  p_recipient text,
  p_message text
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_shop_user public.shop_users%rowtype;
  v_invoice public.invoices%rowtype;
  v_customer_email text;
  v_allowed boolean := false;
  v_delivery_id uuid;
begin
  select *
  into v_shop_user
  from public.shop_users su
  where su.user_id = auth.uid()
    and su.is_active = true
    and su.deleted_at is null
  order by su.created_at
  limit 1;

  if v_shop_user.id is null then
    raise exception 'Authentication required';
  end if;

  if v_shop_user.role in ('owner','admin') then
    v_allowed := true;
  else
    select coalesce(p.enabled,false) and coalesce(p.can_update,false)
    into v_allowed
    from public.shop_user_permissions p
    where p.shop_user_id = v_shop_user.id
      and p.permission_key = 'invoices'
    limit 1;
  end if;

  if not coalesce(v_allowed,false) then
    raise exception 'Permission denied';
  end if;

  select *
  into v_invoice
  from public.invoices i
  where i.id = p_invoice_id
    and i.shop_id = v_shop_user.shop_id;

  if v_invoice.id is null then
    raise exception 'Invoice not found';
  end if;

  if v_invoice.customer_id is not null then
    select lower(trim(c.email))
    into v_customer_email
    from public.customers c
    where c.id = v_invoice.customer_id
      and c.shop_id = v_shop_user.shop_id;
  end if;

  if nullif(trim(coalesce(p_recipient,'')),'') is null then
    raise exception 'Customer email is required';
  end if;

  if v_customer_email is not null
     and lower(trim(p_recipient)) <> v_customer_email then
    raise exception 'Recipient does not match the invoice customer';
  end if;

  insert into public.invoice_deliveries (
    shop_id,
    invoice_id,
    delivery_type,
    recipient,
    message,
    status,
    share_token_hash,
    share_expires_at,
    document_included,
    link_included,
    created_at
  )
  values (
    v_shop_user.shop_id,
    p_invoice_id,
    'email',
    trim(p_recipient),
    p_message,
    'pending',
    p_token_hash,
    p_expires_at,
    false,
    true,
    now()
  )
  returning id into v_delivery_id;

  return v_delivery_id;
end;
$$;

revoke all on function public.billnivo_prepare_invoice_email(uuid,text,timestamptz,text,text) from public;
grant execute on function public.billnivo_prepare_invoice_email(uuid,text,timestamptz,text,text) to authenticated;

notify pgrst, 'reload schema';
