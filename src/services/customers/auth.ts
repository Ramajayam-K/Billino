import "server-only";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { CustomerShopContext, ShopRole } from "@/types/customer";

export type CustomerPermission = "read" | "write" | "archive" | "payment";

const permissions: Record<CustomerPermission, ShopRole[]> = {
  read: ["owner", "admin", "manager", "cashier", "inventory", "accountant"],
  write: ["owner", "admin", "manager", "cashier"],
  archive: ["owner", "admin", "manager"],
  payment: ["owner", "admin", "manager", "cashier", "accountant"],
};

export async function requireCustomerContext(
  permission: CustomerPermission = "read",
): Promise<CustomerShopContext> {
  const supabase = await createClient();
  const { data: { user }, error: userError } = await supabase.auth.getUser();

  if (userError || !user) redirect("/login");

  const { data: membership, error } = await supabase
    .from("shop_users")
    .select("shop_id,branch_id,role,is_active")
    .eq("user_id", user.id)
    .eq("is_active", true)
    .limit(1)
    .maybeSingle();

  if (error) {
    console.error("Customer membership lookup failed", error);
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
