import "server-only";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { ShopContext, ShopRole } from "@/types/shop-users";

export type ShopUsersPermission = "read" | "manage" | "shop_update";

const roleAccess: Record<ShopUsersPermission, ShopRole[]> = {
  read: ["owner", "admin", "manager"],
  manage: ["owner", "admin"],
  shop_update: ["owner", "admin"],
};

export async function requireShopUsersContext(
  permission: ShopUsersPermission = "read",
): Promise<ShopContext> {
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
    console.error("Unable to resolve shop user context", error);
    throw new Error("Unable to verify your Billnivo account.");
  }

  if (!data) throw new Error("No active shop is assigned to this account.");

  const role = data.role as ShopRole;
  if (!roleAccess[permission].includes(role)) {
    throw new Error("You do not have permission to perform this action.");
  }

  return {
    userId: user.id,
    shopUserId: data.id,
    shopId: data.shop_id,
    branchId: data.branch_id,
    role,
  };
}
