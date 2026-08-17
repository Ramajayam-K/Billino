import "server-only";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { PosShopContext, ShopRole } from "@/types/pos";

export type PosPermission = "read" | "sale" | "hold" | "price_override";

const permissions: Record<PosPermission, ShopRole[]> = {
  read: ["owner", "admin", "manager", "cashier", "inventory", "accountant"],
  sale: ["owner", "admin", "manager", "cashier"],
  hold: ["owner", "admin", "manager", "cashier"],
  price_override: ["owner", "admin", "manager"],
};

export async function requirePosContext(
  permission: PosPermission = "read",
): Promise<PosShopContext> {
  const supabase = await createClient();
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) redirect("/login");

  const { data: membership, error } = await supabase
    .from("shop_users")
    .select("shop_id,branch_id,role,is_active")
    .eq("user_id", user.id)
    .eq("is_active", true)
    .limit(1)
    .maybeSingle();

  if (error) {
    console.error("POS shop membership lookup failed", error);
    throw new Error("Unable to verify your Billnivo account.");
  }

  if (!membership) throw new Error("No active shop is assigned to this account.");

  const role = membership.role as ShopRole;
  if (!permissions[permission].includes(role)) {
    throw new Error("You do not have permission to perform this action.");
  }

  return {
    userId: user.id,
    shopId: membership.shop_id,
    branchId: membership.branch_id,
    role,
  };
}

export function canOverridePrice(role: ShopRole) {
  return permissions.price_override.includes(role);
}
