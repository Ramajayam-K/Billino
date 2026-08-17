import "server-only";

import { createClient } from "@/lib/supabase/server";
import {
  canAccessBranch,
  getBranchAccessContext,
  requireAnyBranchPermission,
  visibleBranchScope,
} from "@/services/branches/auth";
import type {
  BranchFilters,
  BranchListResult,
  BranchRecord,
  BranchShopOption,
  BranchStats,
} from "@/types/branch";

interface ShopJoin { id: string; name: string }
interface BranchRow {
  id: string;
  shop_id: string;
  name: string;
  code: string | null;
  mobile: string | null;
  email: string | null;
  address: string | null;
  city: string | null;
  state: string | null;
  postal_code: string | null;
  is_main: boolean;
  is_active: boolean;
  created_at: string;
  updated_at: string;
  shops: ShopJoin | ShopJoin[] | null;
}

function oneShop(value: BranchRow["shops"]): ShopJoin | null {
  if (!value) return null;
  return Array.isArray(value) ? (value[0] ?? null) : value;
}

function mapBranch(row: BranchRow): BranchRecord {
  const shop = oneShop(row.shops);
  return {
    id: row.id,
    shopId: row.shop_id,
    shopName: shop?.name ?? "Shop",
    name: row.name,
    code: row.code ?? "",
    mobile: row.mobile ?? "",
    email: row.email ?? "",
    address: row.address ?? "",
    city: row.city ?? "",
    state: row.state ?? "",
    postalCode: row.postal_code ?? "",
    isMain: row.is_main,
    isActive: row.is_active,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function applyVisibleScope<T extends { in: Function; or: Function }>(query: T, unrestrictedShopIds: string[], branchIds: string[]) {
  if (unrestrictedShopIds.length && branchIds.length) {
    return query.or(`shop_id.in.(${unrestrictedShopIds.join(",")}),id.in.(${branchIds.join(",")})`) as T;
  }
  if (unrestrictedShopIds.length) return query.in("shop_id", unrestrictedShopIds) as T;
  if (branchIds.length) return query.in("id", branchIds) as T;
  return query.in("id", ["00000000-0000-0000-0000-000000000000"]) as T;
}

export async function getBranchShopOptions(): Promise<BranchShopOption[]> {
  const context = await requireAnyBranchPermission("view");
  const shopIds = [...new Set(context.memberships.filter((m) => m.permissions.canView).map((m) => m.shopId))];
  if (!shopIds.length) return [];
  const supabase = await createClient();
  const { data, error } = await supabase.from("shops").select("id,name").in("id", shopIds).order("name");
  if (error) throw new Error("Unable to load shops.");
  return (data ?? []).map((shop) => ({ id: shop.id, name: shop.name }));
}

export async function getBranchCreateShopOptions(): Promise<BranchShopOption[]> {
  const context = await requireAnyBranchPermission("create");
  const shopIds = [...new Set(context.memberships.filter((m) => m.permissions.canCreate).map((m) => m.shopId))];
  const supabase = await createClient();
  const { data, error } = await supabase.from("shops").select("id,name").in("id", shopIds).order("name");
  if (error) throw new Error("Unable to load shops.");
  return (data ?? []).map((shop) => ({ id: shop.id, name: shop.name }));
}

export async function getBranchList(filters: BranchFilters = {}): Promise<BranchListResult> {
  const context = await requireAnyBranchPermission("view");
  const { unrestrictedShopIds, branchIds } = visibleBranchScope(context);
  const supabase = await createClient();
  const pageSize = Math.min(Math.max(filters.pageSize ?? 10, 5), 50);
  const page = Math.max(filters.page ?? 1, 1);
  const from = (page - 1) * pageSize;
  const to = from + pageSize - 1;

  let query = supabase
    .from("branches")
    .select("id,shop_id,name,code,mobile,email,address,city,state,postal_code,is_main,is_active,created_at,updated_at,shops!branches_shop_id_fkey(id,name)", { count: "exact" });

  query = applyVisibleScope(query, unrestrictedShopIds, branchIds);

  const q = filters.query?.trim().replace(/[(),]/g, " ");
  if (q) query = query.or(`name.ilike.%${q}%,code.ilike.%${q}%,mobile.ilike.%${q}%,email.ilike.%${q}%,city.ilike.%${q}%`);
  if (filters.shopId && filters.shopId !== "all") query = query.eq("shop_id", filters.shopId);
  if (filters.status === "active") query = query.eq("is_active", true);
  if (filters.status === "inactive") query = query.eq("is_active", false);
  if (filters.branchType === "main") query = query.eq("is_main", true);
  if (filters.branchType === "other") query = query.eq("is_main", false);

  const sort = filters.sort ?? "name_asc";
  if (sort === "name_desc") query = query.order("name", { ascending: false });
  else if (sort === "created_desc") query = query.order("created_at", { ascending: false });
  else if (sort === "created_asc") query = query.order("created_at", { ascending: true });
  else query = query.order("name", { ascending: true });

  const { data, error, count } = await query.range(from, to);
  if (error) {
    console.error("Branch list query failed", error);
    throw new Error("Unable to load branches.");
  }

  const total = count ?? 0;
  return {
    rows: ((data ?? []) as unknown as BranchRow[]).map(mapBranch),
    total,
    page,
    pageSize,
    totalPages: Math.max(1, Math.ceil(total / pageSize)),
  };
}

export async function getBranchStats(): Promise<BranchStats> {
  const context = await requireAnyBranchPermission("view");
  const { unrestrictedShopIds, branchIds } = visibleBranchScope(context);
  const supabase = await createClient();

  const count = async (kind: "all" | "active" | "inactive" | "main") => {
    let query = supabase.from("branches").select("id", { count: "exact", head: true });
    query = applyVisibleScope(query, unrestrictedShopIds, branchIds);
    if (kind === "active") query = query.eq("is_active", true);
    if (kind === "inactive") query = query.eq("is_active", false);
    if (kind === "main") query = query.eq("is_main", true);
    const { count: value, error } = await query;
    if (error) throw error;
    return value ?? 0;
  };

  try {
    const [total, active, inactive, main] = await Promise.all([count("all"), count("active"), count("inactive"), count("main")]);
    return { total, active, inactive, main };
  } catch (error) {
    console.error("Branch stats failed", error);
    throw new Error("Unable to load branch statistics.");
  }
}

export async function getBranchById(id: string): Promise<BranchRecord | null> {
  const context = await getBranchAccessContext();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("branches")
    .select("id,shop_id,name,code,mobile,email,address,city,state,postal_code,is_main,is_active,created_at,updated_at,shops!branches_shop_id_fkey(id,name)")
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error("Unable to load branch details.");
  if (!data) return null;

  const row = data as unknown as BranchRow;
  const allowed = context.memberships.some(
    (item) => item.shopId === row.shop_id && item.permissions.canView && canAccessBranch(item, row.id),
  );
  if (!allowed) return null;
  return mapBranch(row);
}

export async function getBranchActivityStats(id: string) {
  const branch = await getBranchById(id);
  if (!branch) return null;
  const supabase = await createClient();

  const [{ count: users }, { count: invoices }, sales] = await Promise.all([
    supabase.from("shop_users").select("id", { count: "exact", head: true }).eq("branch_id", id).eq("is_active", true).is("deleted_at", null),
    supabase.from("invoices").select("id", { count: "exact", head: true }).eq("branch_id", id),
    supabase.from("invoices").select("grand_total").eq("branch_id", id).neq("status", "cancelled"),
  ]);

  const totalSales = (sales.data ?? []).reduce((sum, row) => sum + Number(row.grand_total ?? 0), 0);
  return { totalUsers: users ?? 0, totalInvoices: invoices ?? 0, totalSales };
}
