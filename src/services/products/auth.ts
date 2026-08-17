import "server-only";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export type BillnivoRole = "owner" | "admin" | "manager" | "cashier" | "inventory" | "accountant";

export interface ShopContext {
  userId: string;
  shopId: string;
  branchId: string | null;
  role: BillnivoRole;
}

export async function requireShopContext(): Promise<ShopContext> {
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

  if (error) throw new Error("Unable to verify your shop access.");
  if (!membership?.shop_id) throw new Error("No active Billnivo shop is assigned to this account.");

  return {
    userId: user.id,
    shopId: membership.shop_id,
    branchId: membership.branch_id ?? null,
    role: membership.role as BillnivoRole,
  };
}

export async function requireProductManager(): Promise<ShopContext> {
  const context = await requireShopContext();
  if (!["owner", "admin", "manager", "inventory"].includes(context.role)) {
    throw new Error("You do not have permission to manage products.");
  }
  return context;
}
