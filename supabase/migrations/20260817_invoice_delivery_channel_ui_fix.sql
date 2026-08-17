-- Billnivo invoice delivery preparation helper.
-- Allows authenticated shop users with Invoice view access OR POS create access
-- to prepare a secure invoice share for Email/WhatsApp/PDF delivery.

create or replace function public.billnivo_prepare_invoice_delivery(
  p_invoice_id uuid,
  p_delivery_type text,
  p_recipient text,
  p_message text,
  p_share_token_hash text,
  p_share_expires_at timestamptz,
  p_document_included boolean default true,
  p_link_included boolean default true
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user public.shop_users%rowtype;
  v_invoice public.invoices%rowtype;
  v_allowed boolean := false;
  v_delivery_id uuid;
begin
  select * into v_user
  from public.shop_users su
  where su.user_id = auth.uid()
    and su.is_active = true
    and su.deleted_at is null
  order by su.created_at
  limit 1;

  if v_user.id is null then
    raise exception 'Authentication required';
  end if;

  select * into v_invoice
  from public.invoices i
  where i.id = p_invoice_id
    and i.shop_id = v_user.shop_id;

  if v_invoice.id is null then
    raise exception 'Invoice not found';
  end if;

  if v_user.role in ('owner','admin') then
    v_allowed := true;
  else
    select exists(
      select 1 from public.shop_user_permissions p
      where p.shop_user_id = v_user.id
        and p.enabled = true
        and (
          (p.permission_key = 'invoices' and p.can_view = true)
          or
          (p.permission_key = 'pos' and p.can_create = true)
        )
    ) into v_allowed;
  end if;

  if not v_allowed then
    raise exception 'Permission denied';
  end if;

  if p_delivery_type not in ('email','whatsapp','pdf','print') then
    raise exception 'Invalid delivery type';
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
  ) values (
    v_user.shop_id,
    p_invoice_id,
    p_delivery_type,
    nullif(btrim(coalesce(p_recipient,'')),''),
    nullif(btrim(coalesce(p_message,'')),''),
    'pending',
    p_share_token_hash,
    p_share_expires_at,
    coalesce(p_document_included, true),
    coalesce(p_link_included, true),
    now()
  ) returning id into v_delivery_id;

  return v_delivery_id;
end;
$$;

revoke all on function public.billnivo_prepare_invoice_delivery(uuid,text,text,text,text,timestamptz,boolean,boolean) from public;
grant execute on function public.billnivo_prepare_invoice_delivery(uuid,text,text,text,text,timestamptz,boolean,boolean) to authenticated;

notify pgrst, 'reload schema';
