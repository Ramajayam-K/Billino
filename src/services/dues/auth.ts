import "server-only";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { DueRole, DueShopContext } from "@/types/dues";

export type DuePermission = "read" | "customer_payment" | "supplier_payment" | "reminder";

const permissions: Record<DuePermission, DueRole[]> = {
  read: ["owner", "admin", "manager", "cashier", "accountant"],
  customer_payment: ["owner", "admin", "manager", "cashier", "accountant"],
  supplier_payment: ["owner", "admin", "manager", "accountant"],
  reminder: ["owner", "admin", "manager", "cashier", "accountant"],
};

export async function requireDueContext(permission: DuePermission = "read"): Promise<DueShopContext> {
  const supabase = await createClient();
  const { data: { user }, error: userError } = await supabase.auth.getUser();
  if (userError || !user) redirect("/login");

  const { data, error } = await supabase
    .from("shop_users")
    .select("shop_id,branch_id,role,is_active")
    .eq("user_id", user.id)
    .eq("is_active", true)
    .limit(1)
    .maybeSingle();

  if (error) {
    console.error("Due membership lookup failed", error);
    throw new Error("Unable to verify your Billnivo account.");
  }
  if (!data) throw new Error("No active shop is assigned to this account.");
  const role = data.role as DueRole;
  if (!permissions[permission].includes(role)) throw new Error("You do not have permission to perform this action.");
  return { userId: user.id, shopId: data.shop_id, branchId: data.branch_id, role };
}
