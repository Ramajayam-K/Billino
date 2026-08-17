import "server-only";

import { createClient } from "@/lib/supabase/server";
import { canViewAllUsers, requireAnyUserPermission } from "@/services/users/auth";
import { normalizeUserPermissions } from "@/validations/user-management";
import type { ManagedUser, UserBranchOption, UserFilters, UserListResult, UserPermissionValue, UserShopOption, UserStats } from "@/types/user-management";

interface NamedJoin { name: string; }
interface PermissionJoin {
  permission_key: UserPermissionValue["key"];
  enabled: boolean;
  can_view: boolean;
  can_create: boolean;
  can_update: boolean;
  can_delete: boolean;
}
interface UserDbRow {
  id: string; user_id: string; shop_id: string; branch_id: string | null;
  full_name: string; email: string | null; mobile: string | null; role: ManagedUser["role"];
  is_active: boolean; last_login_at: string | null; created_at: string; updated_at: string;
  shops: NamedJoin | NamedJoin[] | null; branches: NamedJoin | NamedJoin[] | null;
  shop_user_permissions: PermissionJoin[] | null;
}

function one(value: NamedJoin | NamedJoin[] | null) { return Array.isArray(value) ? (value[0] ?? null) : value; }
function mapUser(row: UserDbRow): ManagedUser {
  return {
    id: row.id, userId: row.user_id, shopId: row.shop_id, shopName: one(row.shops)?.name ?? "Shop",
    branchId: row.branch_id, branchName: one(row.branches)?.name ?? "All branches", fullName: row.full_name,
    email: row.email ?? "", mobile: row.mobile ?? "", role: row.role, isActive: row.is_active,
    lastLoginAt: row.last_login_at, createdAt: row.created_at, updatedAt: row.updated_at,
    permissions: normalizeUserPermissions((row.shop_user_permissions ?? []).map((p) => ({
      key: p.permission_key, enabled: p.enabled, canView: p.can_view, canCreate: p.can_create, canUpdate: p.can_update, canDelete: p.can_delete,
    }))),
  };
}

function visibility(context: Awaited<ReturnType<typeof requireAnyUserPermission>>) {
  const allShopIds = context.memberships.filter((m) => m.permissions.canView && canViewAllUsers(m)).map((m) => m.shopId);
  const ownIds = context.memberships.filter((m) => m.permissions.canView && !canViewAllUsers(m)).map((m) => m.shopUserId);
  return { allShopIds: [...new Set(allShopIds)], ownIds: [...new Set(ownIds)] };
}

function applyVisibility<T extends { in: Function; or: Function }>(query: T, allShopIds: string[], ownIds: string[]) {
  if (allShopIds.length && ownIds.length) return query.or(`shop_id.in.(${allShopIds.join(",")}),id.in.(${ownIds.join(",")})`);
  if (allShopIds.length) return query.in("shop_id", allShopIds);
  return query.in("id", ownIds.length ? ownIds : ["00000000-0000-0000-0000-000000000000"]);
}

export async function getUserManagementOptions(): Promise<{ shops: UserShopOption[]; branches: UserBranchOption[] }> {
  const context = await requireAnyUserPermission("view");
  const supabase = await createClient();
  const shopIds = [...new Set(context.memberships.filter((m) => m.permissions.canView).map((m) => m.shopId))];
  const visibleBranchIds = context.memberships.filter((m) => m.permissions.canView && !canViewAllUsers(m) && m.branchId).map((m) => m.branchId as string);
  const hasFullShop = new Set(context.memberships.filter((m) => m.permissions.canView && canViewAllUsers(m)).map((m) => m.shopId));

  const [{ data: shops, error: shopError }, { data: branches, error: branchError }] = await Promise.all([
    supabase.from("shops").select("id,name").in("id", shopIds).order("name"),
    supabase.from("branches").select("id,shop_id,name,code,is_main").in("shop_id", shopIds).eq("is_active", true).order("is_main", { ascending: false }).order("name"),
  ]);
  if (shopError) throw new Error("Unable to load shops.");
  if (branchError) throw new Error("Unable to load branches.");

  return {
    shops: (shops ?? []).map((s) => ({ id: s.id, name: s.name })),
    branches: (branches ?? []).filter((b) => hasFullShop.has(b.shop_id) || visibleBranchIds.includes(b.id)).map((b) => ({ id: b.id, shopId: b.shop_id, name: b.name, code: b.code, isMain: b.is_main })),
  };
}

export async function getUsers(filters: UserFilters = {}): Promise<UserListResult> {
  const context = await requireAnyUserPermission("view");
  const { allShopIds, ownIds } = visibility(context);
  const supabase = await createClient();
  const pageSize = Math.min(Math.max(filters.pageSize ?? 10, 5), 50);
  const page = Math.max(filters.page ?? 1, 1);
  const from = (page - 1) * pageSize;
  const to = from + pageSize - 1;

  let query = supabase.from("shop_users").select(
    "id,user_id,shop_id,branch_id,full_name,email,mobile,role,is_active,last_login_at,created_at,updated_at,shops!shop_users_shop_id_fkey(name),branches!shop_users_branch_id_fkey(name),shop_user_permissions(permission_key,enabled,can_view,can_create,can_update,can_delete)",
    { count: "exact" },
  ).is("deleted_at", null);
  query = applyVisibility(query, allShopIds, ownIds);

  const search = filters.query?.trim().replace(/[(),]/g, " ");
  if (search) query = query.or(`full_name.ilike.%${search}%,email.ilike.%${search}%,mobile.ilike.%${search}%`);
  if (filters.shopId) query = query.eq("shop_id", filters.shopId);
  if (filters.branchId) query = query.eq("branch_id", filters.branchId);
  if (filters.role && filters.role !== "all") query = query.eq("role", filters.role);
  if (filters.status && filters.status !== "all") query = query.eq("is_active", filters.status === "active");

  if (filters.sort === "name_desc") query = query.order("full_name", { ascending: false });
  else if (filters.sort === "created_desc") query = query.order("created_at", { ascending: false });
  else if (filters.sort === "last_login_desc") query = query.order("last_login_at", { ascending: false, nullsFirst: false });
  else query = query.order("full_name", { ascending: true });

  const { data, error, count } = await query.range(from, to);
  if (error) { console.error("User list query failed", error); throw new Error("Unable to load users."); }
  const total = count ?? 0;
  return { rows: ((data ?? []) as unknown as UserDbRow[]).map(mapUser), total, page, pageSize, totalPages: Math.max(1, Math.ceil(total / pageSize)) };
}

export async function getUserStats(): Promise<UserStats> {
  const context = await requireAnyUserPermission("view");
  const { allShopIds, ownIds } = visibility(context);
  const supabase = await createClient();
  const count = async (extra?: (q: any) => any) => {
    let q: any = supabase.from("shop_users").select("id", { count: "exact", head: true }).is("deleted_at", null);
    q = applyVisibility(q, allShopIds, ownIds); if (extra) q = extra(q);
    const { count: value, error } = await q; if (error) throw error; return value ?? 0;
  };
  try {
    const [total, active, adminsOwners, managers, cashiers] = await Promise.all([
      count(), count((q) => q.eq("is_active", true)), count((q) => q.in("role", ["owner", "admin"])), count((q) => q.eq("role", "manager")), count((q) => q.eq("role", "cashier")),
    ]);
    return { total, active, adminsOwners, managers, cashiers };
  } catch (error) { console.error("User stats query failed", error); throw new Error("Unable to load user statistics."); }
}

export async function getManagedUser(id: string): Promise<ManagedUser | null> {
  const context = await requireAnyUserPermission("view");
  const { allShopIds, ownIds } = visibility(context);
  const supabase = await createClient();
  let query = supabase.from("shop_users").select(
    "id,user_id,shop_id,branch_id,full_name,email,mobile,role,is_active,last_login_at,created_at,updated_at,shops!shop_users_shop_id_fkey(name),branches!shop_users_branch_id_fkey(name),shop_user_permissions(permission_key,enabled,can_view,can_create,can_update,can_delete)",
  ).eq("id", id).is("deleted_at", null);
  query = applyVisibility(query, allShopIds, ownIds);
  const { data, error } = await query.maybeSingle();
  if (error) { console.error("User detail query failed", error); throw new Error("Unable to load user details."); }
  return data ? mapUser(data as unknown as UserDbRow) : null;
}
