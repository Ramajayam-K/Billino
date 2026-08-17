-- ============================================================
-- BILLNIVO - MY PROFILE
-- Safe self-service update without weakening shop_users RLS.
-- ============================================================

create or replace function public.billnivo_update_my_profile(
  p_full_name text,
  p_mobile text default null
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_profile_id uuid;
  v_name text := btrim(coalesce(p_full_name, ''));
  v_mobile text := nullif(btrim(coalesce(p_mobile, '')), '');
begin
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;

  if v_name = '' then
    raise exception 'Full name is required';
  end if;

  if length(v_name) > 120 then
    raise exception 'Full name is too long';
  end if;

  if v_mobile is not null then
    if length(regexp_replace(v_mobile, '[^0-9]', '', 'g')) < 8
       or length(regexp_replace(v_mobile, '[^0-9]', '', 'g')) > 15 then
      raise exception 'Invalid mobile number';
    end if;
  end if;

  select su.id
  into v_profile_id
  from public.shop_users su
  where su.user_id = v_user_id
    and su.is_active = true
    and su.deleted_at is null
  order by su.created_at
  limit 1;

  if v_profile_id is null then
    raise exception 'Profile not found';
  end if;

  -- Intentionally update only self-service fields.
  -- Do NOT update shop_id, branch_id, role, is_active, email or permissions.
  update public.shop_users
  set
    full_name = v_name,
    mobile = v_mobile,
    updated_at = now()
  where id = v_profile_id;
end;
$$;

revoke all on function public.billnivo_update_my_profile(text,text) from public;
grant execute on function public.billnivo_update_my_profile(text,text) to authenticated;

notify pgrst, 'reload schema';
