import "server-only";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type {
  PermissionAction,
  PermissionKey,
  ShopContext,
  ShopRole,
} from "@/types/shop-users";

export async function getShopAdminContext(): Promise<ShopContext> {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) redirect("/login");

  const { data, error } = await supabase
    .from("shop_users")
    .select("id,shop_id,branch_id,role,is_active,deleted_at")
    .eq("user_id", user.id)
    .eq("is_active", true)
    .is("deleted_at", null)
    .limit(1)
    .maybeSingle();

  if (error) {
    console.error("Shop admin context failed", error);
    throw new Error("Unable to verify your account.");
  }

  if (!data) {
    throw new Error("No active shop is assigned to this account.");
  }

  return {
    userId: user.id,
    shopUserId: data.id,
    shopId: data.shop_id,
    branchId: data.branch_id,
    role: data.role as ShopRole,
  };
}

export async function requirePermission(
  module: PermissionKey,
  action: PermissionAction = "view",
) {
  const context = await getShopAdminContext();

  if (context.role === "owner" || context.role === "admin") {
    return context;
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc(
    "billnivo_has_action_permission",
    {
      p_shop_id: context.shopId,
      p_permission_key: module,
      p_action: action,
    },
  );

  if (error) {
    console.error("Permission check failed", error);
    throw new Error("Unable to verify your permission.");
  }

  if (!data) {
    throw new Error("You do not have permission to perform this action.");
  }

  return context;
}

export async function requireOwnerOrAdmin() {
  const context = await getShopAdminContext();
  if (context.role !== "owner" && context.role !== "admin") {
    throw new Error("Only owner or admin can perform this action.");
  }
  return context;
}
