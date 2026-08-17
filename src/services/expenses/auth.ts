import "server-only";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { ExpenseShopContext, ExpenseShopRole } from "@/types/expense";

export type ExpensePermission =
  | "read"
  | "write"
  | "delete"
  | "category"
  | "view"
  | "create"
  | "update";

interface ExpensePermissionRow {
  permission_key: string;
  enabled: boolean | null;
  can_view: boolean | null;
  can_create: boolean | null;
  can_update: boolean | null;
  can_delete: boolean | null;
}

function allowed(
  role: ExpenseShopRole,
  rows: ExpensePermissionRow[],
  permission: ExpensePermission,
) {
  if (role === "owner" || role === "admin") return true;

  const row = rows.find((item) => item.permission_key === "expenses");
  if (!row?.enabled) return false;

  if (permission === "read" || permission === "view") return Boolean(row.can_view);
  if (permission === "create") return Boolean(row.can_create);
  if (permission === "update") return Boolean(row.can_update);
  if (permission === "delete") return Boolean(row.can_delete);

  // Legacy callers in the current project still use "write" and "category".
  // Keep them compatible while the UI is migrated to explicit action permissions.
  if (permission === "write") return Boolean(row.can_create || row.can_update);
  if (permission === "category") return Boolean(row.can_create || row.can_update);

  return false;
}

export async function requireExpenseContext(
  permission: ExpensePermission = "read",
): Promise<ExpenseShopContext> {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) redirect("/login");

  const { data: membership, error } = await supabase
    .from("shop_users")
    .select(
      "shop_id,branch_id,role,is_active,deleted_at,shop_user_permissions(permission_key,enabled,can_view,can_create,can_update,can_delete)",
    )
    .eq("user_id", user.id)
    .eq("is_active", true)
    .is("deleted_at", null)
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();

  if (error) {
    console.error("Expense membership lookup failed", {
      code: error.code ?? null,
      message: error.message ?? null,
      details: error.details ?? null,
      hint: error.hint ?? null,
    });
    throw new Error("Unable to verify your Billnivo account.");
  }

  if (!membership?.shop_id) {
    throw new Error("No active shop is assigned to this account.");
  }

  const role = membership.role as ExpenseShopRole;
  const rows = (membership.shop_user_permissions ?? []) as ExpensePermissionRow[];

  if (!allowed(role, rows, permission)) {
    // A denied PAGE VIEW is not an application/server failure.
    // Redirect to a safe page and let AccessNotice show the modern toast.
    if (permission === "read" || permission === "view") {
      redirect("/dashboard?accessDenied=Expense%20Management");
    }

    // Mutation callers already catch this and return ActionResult messages.
    throw new Error("You do not have permission to perform this expense action.");
  }

  return {
    userId: user.id,
    shopId: membership.shop_id,
    branchId: membership.branch_id,
    role,
  };
}
