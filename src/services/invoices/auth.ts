import "server-only";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { InvoiceShopContext, ShopRole } from "@/types/invoice-delivery";

export type InvoicePermission = "read" | "deliver";

interface InvoicePermissionRow {
  permission_key: string;
  enabled: boolean | null;
  can_view: boolean | null;
  can_update: boolean | null;
}

function allowed(role: ShopRole, rows: InvoicePermissionRow[], action: InvoicePermission) {
  if (role === "owner" || role === "admin") return true;
  const permission = rows.find((row) => row.permission_key === "invoices");
  if (!permission?.enabled) return false;
  return action === "read" ? Boolean(permission.can_view) : Boolean(permission.can_update);
}

export async function requireInvoiceContext(permission: InvoicePermission = "read"): Promise<InvoiceShopContext> {
  const supabase = await createClient();
  const { data: { user }, error: userError } = await supabase.auth.getUser();
  if (userError || !user) redirect("/login");

  const { data: membership, error } = await supabase
    .from("shop_users")
    .select("shop_id,branch_id,role,is_active,deleted_at,shop_user_permissions(permission_key,enabled,can_view,can_update)")
    .eq("user_id", user.id)
    .eq("is_active", true)
    .is("deleted_at", null)
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();

  if (error) {
    console.error("Invoice membership lookup failed", { code: error.code ?? null, message: error.message ?? null, details: error.details ?? null });
    throw new Error("Unable to verify your Billnivo account.");
  }

  if (!membership?.shop_id) throw new Error("No active shop is assigned to this account.");

  const role = membership.role as ShopRole;
  const rows = (membership.shop_user_permissions ?? []) as InvoicePermissionRow[];

  if (!allowed(role, rows, permission)) {
    throw new Error(permission === "read" ? "You do not have access to Invoices." : "You do not have permission to deliver invoices.");
  }

  return { userId: user.id, shopId: membership.shop_id, branchId: membership.branch_id, role };
}
