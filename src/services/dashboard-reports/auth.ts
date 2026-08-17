import "server-only";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { DashboardReportContext, ShopRole } from "@/types/dashboard-reports";

type DashboardPermissionKey = "dashboard" | "reports";

async function resolveContext(permissionKey: DashboardPermissionKey): Promise<DashboardReportContext> {
  const supabase = await createClient();
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) redirect("/login");

  const { data: membership, error } = await supabase
    .from("shop_users")
    .select(
      "id,shop_id,branch_id,role,is_active,full_name,shop_user_permissions(permission_key,enabled,can_view)",
    )
    .eq("user_id", user.id)
    .eq("is_active", true)
    .is("deleted_at", null)
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();

  if (error) {
    console.error("dashboard/report membership lookup failed", error);
    throw new Error("Unable to verify your Billnivo account.");
  }

  if (!membership) {
    throw new Error("No active shop is assigned to this account.");
  }

  const role = membership.role as ShopRole;

  if (role !== "owner" && role !== "admin") {
    const rows = (membership.shop_user_permissions ?? []) as Array<{
      permission_key: string;
      enabled: boolean | null;
      can_view: boolean | null;
    }>;

    const permission = rows.find((row) => row.permission_key === permissionKey);
    const canView = Boolean(permission?.enabled && permission?.can_view);

    if (!canView) {
      const label = permissionKey === "reports" ? "Reports" : "Dashboard";
      redirect(`/sales/pos?accessDenied=${encodeURIComponent(label)}`);
    }
  }

  return {
    userId: user.id,
    shopId: membership.shop_id,
    branchId: membership.branch_id,
    role,
    fullName: membership.full_name,
  };
}

export function requireDashboardContext() {
  return resolveContext("dashboard");
}

export function requireReportsContext() {
  return resolveContext("reports");
}
