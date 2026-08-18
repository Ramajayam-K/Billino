import "server-only";

import { createClient } from "@/lib/supabase/server";
import { requireShopUsersContext } from "@/services/shop-users/auth";
import { normalizePermissions } from "@/validations/shop-users";
import type {
  BranchOption,
  PermissionValue,
  ShopProfileRecord,
  StaffFilters,
  StaffListResult,
  StaffStats,
  StaffUser,
} from "@/types/shop-users";

interface BranchJoin {
  name: string;
}

interface PermissionJoin {
  permission_key: PermissionValue["key"];
  enabled: boolean | null;
  can_view: boolean | null;
  can_create: boolean | null;
  can_update: boolean | null;
  can_delete: boolean | null;
}

interface StaffDbRow {
  id: string;
  user_id: string;
  full_name: string;
  mobile: string | null;
  email: string | null;
  role: StaffUser["role"];
  branch_id: string | null;
  is_active: boolean;
  last_login_at: string | null;
  access_type: StaffUser["accessType"] | null;
  branches: BranchJoin | BranchJoin[] | null;
  shop_user_permissions: PermissionJoin[] | null;
}

function singleBranch(value: StaffDbRow["branches"]): BranchJoin | null {
  if (!value) return null;
  return Array.isArray(value) ? (value[0] ?? null) : value;
}

function mapStaff(row: StaffDbRow): StaffUser {
  const branch = singleBranch(row.branches);
  const permissions = normalizePermissions(
    (row.shop_user_permissions ?? []).map((item) => ({
      key: item.permission_key,
      enabled: Boolean(item.enabled),
      canView: Boolean(item.can_view),
      canCreate: Boolean(item.can_create),
      canUpdate: Boolean(item.can_update),
      canDelete: Boolean(item.can_delete),
    })),
  );

  return {
    id: row.id,
    userId: row.user_id,
    fullName: row.full_name,
    mobile: row.mobile ?? "",
    email: row.email ?? "",
    role: row.role,
    branchId: row.branch_id,
    branchName: branch?.name ?? "All branches",
    status: row.is_active ? "active" : "inactive",
    lastLoginAt: row.last_login_at,
    accessType: row.access_type ?? "password",
    permissions,
  };
}

export async function getShopProfile(): Promise<ShopProfileRecord> {
  const context = await requireShopUsersContext("read");
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("shops")
    .select(
      "id,name,owner_name,business_type,mobile,email,gst_number,tax_number,address,city,state,country,postal_code,currency,financial_year_start,invoice_prefix,timezone,logo_url,status",
    )
    .eq("id", context.shopId)
    .single();

  if (error || !data) {
    console.error("Shop profile query failed", error);
    throw new Error("Unable to load shop details.");
  }

  return {
    id: data.id,
    name: data.name,
    ownerName: data.owner_name ?? "",
    businessType: data.business_type ?? "",
    mobile: data.mobile ?? "",
    email: data.email ?? "",
    gstNumber: data.gst_number ?? "",
    taxNumber: data.tax_number ?? "",
    address: data.address ?? "",
    city: data.city ?? "",
    state: data.state ?? "",
    country: data.country ?? "India",
    postalCode: data.postal_code ?? "",
    currency: data.currency ?? "INR",
    financialYearStart: data.financial_year_start ?? "",
    invoicePrefix: data.invoice_prefix ?? "INV",
    timezone: data.timezone ?? "Asia/Kolkata",
    logoUrl: data.logo_url,
    status: data.status,
  };
}

export async function getBranches(): Promise<BranchOption[]> {
  const context = await requireShopUsersContext("read");
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("branches")
    .select("id,name,code,is_main")
    .eq("shop_id", context.shopId)
    .eq("is_active", true)
    .order("is_main", { ascending: false })
    .order("name", { ascending: true });

  if (error) {
    console.error("Branch query failed", error);
    throw new Error("Unable to load branches.");
  }

  return (data ?? []).map((branch) => ({
    id: branch.id,
    name: branch.name,
    code: branch.code,
    isMain: branch.is_main,
  }));
}

export async function getStaffStats(): Promise<StaffStats> {
  await requireShopUsersContext("read");
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("billnivo_staff_stats");

  if (error) {
    console.error("Staff stats RPC failed", error);
    throw new Error("Unable to load user statistics.");
  }

  const value = (data ?? {}) as Record<string, number>;
  return {
    totalUsers: Number(value.total_users ?? 0),
    activeUsers: Number(value.active_users ?? 0),
    cashiers: Number(value.cashiers ?? 0),
    managers: Number(value.managers ?? 0),
  };
}

export async function getStaffList(filters: StaffFilters = {}): Promise<StaffListResult> {
  const context = await requireShopUsersContext("read");
  const supabase = await createClient();
  const pageSize = Math.min(Math.max(filters.pageSize ?? 5, 5), 50);
  const page = Math.max(filters.page ?? 1, 1);
  const from = (page - 1) * pageSize;
  const to = from + pageSize - 1;

  let query = supabase
    .from("shop_users")
    .select(
      "id,user_id,full_name,mobile,email,role,branch_id,is_active,last_login_at,access_type,branches!shop_users_branch_id_fkey(name),shop_user_permissions(permission_key,enabled,can_view,can_create,can_update,can_delete)",
      { count: "exact" },
    )
    .eq("shop_id", context.shopId)
    .is("deleted_at", null);

  const search = filters.query?.trim();
  if (search) {
    const safe = search.replace(/[(),]/g, " ").trim();
    query = query.or(
      `full_name.ilike.%${safe}%,email.ilike.%${safe}%,mobile.ilike.%${safe}%`,
    );
  }
  if (filters.role && filters.role !== "all") query = query.eq("role", filters.role);
  if (filters.status && filters.status !== "all") query = query.eq("is_active", filters.status === "active");

  const { data, error, count } = await query
    .order("created_at", { ascending: true })
    .range(from, to);

  if (error) {
    console.error("Staff list query failed", error);
    throw new Error("Unable to load users.");
  }

  const rows = (data ?? []) as unknown as StaffDbRow[];
  const total = count ?? 0;
  return {
    rows: rows.map(mapStaff),
    total,
    page,
    pageSize,
    totalPages: Math.max(1, Math.ceil(total / pageSize)),
  };
}

export async function getStaffUser(id: string): Promise<StaffUser> {
  const context = await requireShopUsersContext("read");
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("shop_users")
    .select(
      "id,user_id,full_name,mobile,email,role,branch_id,is_active,last_login_at,access_type,branches!shop_users_branch_id_fkey(name),shop_user_permissions(permission_key,enabled,can_view,can_create,can_update,can_delete)",
    )
    .eq("shop_id", context.shopId)
    .eq("id", id)
    .is("deleted_at", null)
    .single();

  if (error || !data) throw new Error("User could not be found.");
  return mapStaff(data as unknown as StaffDbRow);
}
