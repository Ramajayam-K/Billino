begin;

-- Permission columns may already exist from the user/shop permission upgrade.
alter table public.shop_user_permissions add column if not exists can_view boolean not null default true;
alter table public.shop_user_permissions add column if not exists can_create boolean not null default true;
alter table public.shop_user_permissions add column if not exists can_update boolean not null default true;
alter table public.shop_user_permissions add column if not exists can_delete boolean not null default true;

-- The branches table and UNIQUE(shop_id, code) constraint already exist per project requirements.
-- This RPC changes the main branch atomically and performs its own authenticated permission check.
create or replace function public.billnivo_set_main_branch(p_branch_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_shop_id uuid;
  v_allowed boolean := false;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  select b.shop_id into v_shop_id
  from public.branches b
  where b.id = p_branch_id
  for update;

  if v_shop_id is null then
    raise exception 'Branch not found';
  end if;

  select exists (
    select 1
    from public.shop_users su
    left join public.shop_user_permissions sup
      on sup.shop_user_id = su.id
     and sup.permission_key = 'branches'
    where su.user_id = auth.uid()
      and su.shop_id = v_shop_id
      and su.is_active = true
      and su.deleted_at is null
      and (
        su.role in ('owner', 'admin')
        or (sup.enabled = true and sup.can_update = true)
      )
  ) into v_allowed;

  if not v_allowed then
    raise exception 'Not authorized to change the main branch';
  end if;

  update public.branches
  set is_main = false, updated_at = now()
  where shop_id = v_shop_id and is_main = true and id <> p_branch_id;

  update public.branches
  set is_main = true, is_active = true, updated_at = now()
  where id = p_branch_id;
end;
$$;

revoke all on function public.billnivo_set_main_branch(uuid) from public;
grant execute on function public.billnivo_set_main_branch(uuid) to authenticated;

-- Optional hard guarantee: at most one main branch per shop.
create unique index if not exists branches_one_main_per_shop_idx
on public.branches (shop_id)
where is_main = true;

commit;
