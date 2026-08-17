import "server-only";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type {
  InventoryRole,
  InventoryShopContext,
} from "@/types/inventory";

export type InventoryPermission = "read" | "adjust";

const permissions: Record<InventoryPermission, InventoryRole[]> = {
  read: ["owner", "admin", "manager", "inventory", "accountant"],
  adjust: ["owner", "admin", "manager", "inventory"],
};

export async function requireInventoryContext(
  permission: InventoryPermission = "read",
): Promise<InventoryShopContext> {
  const supabase = await createClient();
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    redirect("/login");
  }

  const { data: membership, error } = await supabase
    .from("shop_users")
    .select("shop_id,branch_id,role,is_active")
    .eq("user_id", user.id)
    .eq("is_active", true)
    .limit(1)
    .maybeSingle();

  if (error) {
    console.error("Inventory shop access lookup failed", error);
    throw new Error("Unable to verify your Billnivo account.");
  }

  if (!membership) {
    throw new Error("No active shop is assigned to this account.");
  }

  const role = membership.role as InventoryRole;

  if (!permissions[permission].includes(role)) {
    throw new Error("You do not have permission to perform this action.");
  }

  return {
    userId: user.id,
    shopId: membership.shop_id,
    branchId: membership.branch_id ?? null,
    role,
  };
}
