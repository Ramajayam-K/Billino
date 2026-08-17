import "server-only";

import { createClient } from "@/lib/supabase/server";
import {
  getShopAdminContext,
  requirePermission,
} from "@/services/shop-admin/auth";

export async function getVisibleShops() {
  const context = await requirePermission("shops", "view");
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("shops")
    .select("id,name,owner_name,mobile,email,status,created_at")
    .eq("id", context.shopId)
    .order("name");

  if (error) {
    console.error("Shop list failed", error);
    throw new Error("Unable to load shops.");
  }

  return data ?? [];
}

export async function getVisibleUsers() {
  const context = await requirePermission("users", "view");
  const supabase = await createClient();

  let query = supabase
    .from("shop_users")
    .select(
      "id,user_id,full_name,email,mobile,role,branch_id,is_active,last_login_at,branches!shop_users_branch_id_fkey(name)",
    )
    .eq("shop_id", context.shopId)
    .is("deleted_at", null);

  if (context.role !== "owner" && context.role !== "admin") {
    query = query.eq("user_id", context.userId);
  }

  const { data, error } = await query.order("full_name");

  if (error) {
    console.error("Visible users query failed", error);
    throw new Error("Unable to load users.");
  }

  return data ?? [];
}

export async function getVisibleBranches() {
  const context = await requirePermission("branches", "view");
  const supabase = await createClient();

  let query = supabase
    .from("branches")
    .select("id,name,code,address,city,state,mobile,is_main,is_active")
    .eq("shop_id", context.shopId);

  if (context.role !== "owner" && context.role !== "admin") {
    if (!context.branchId) return [];
    query = query.eq("id", context.branchId);
  }

  const { data, error } = await query
    .order("is_main", { ascending: false })
    .order("name");

  if (error) {
    console.error("Visible branches query failed", error);
    throw new Error("Unable to load branches.");
  }

  return data ?? [];
}

export async function getCurrentPermissionMap() {
  const context = await getShopAdminContext();

  if (context.role === "owner" || context.role === "admin") {
    return { role: context.role, fullAccess: true, permissions: [] };
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("shop_user_permissions")
    .select(
      "permission_key,can_view,can_create,can_update,can_delete",
    )
    .eq("shop_user_id", context.shopUserId);

  if (error) {
    console.error("Permission map query failed", error);
    throw new Error("Unable to load permissions.");
  }

  return {
    role: context.role,
    fullAccess: false,
    permissions: data ?? [],
  };
}
