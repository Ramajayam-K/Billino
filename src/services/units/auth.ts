import "server-only";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type {
  UnitAccessContext,
  UnitPermissionAction,
  UnitPermissions,
} from "@/types/unit";

interface PermissionRow {
  permission_key: string;
  enabled: boolean | null;
  can_view: boolean | null;
  can_create: boolean | null;
  can_update: boolean | null;
  can_delete: boolean | null;
}

function effectivePermissions(
  role: string,
  rows: PermissionRow[] | null,
): UnitPermissions {
  if (
    role === "owner" ||
    role === "admin"
  ) {
    return {
      enabled: true,
      canView: true,
      canCreate: true,
      canUpdate: true,
      canDelete: true,
    };
  }

  // Dedicated Unit permission first.
  // Products remains only as a migration fallback.
  const row =
    rows?.find(
      (item) =>
        item.permission_key === "units",
    ) ??
    rows?.find(
      (item) =>
        item.permission_key === "products",
    );

  const enabled =
    Boolean(row?.enabled);

  return {
    enabled,
    canView:
      enabled &&
      Boolean(row?.can_view),
    canCreate:
      enabled &&
      Boolean(row?.can_create),
    canUpdate:
      enabled &&
      Boolean(row?.can_update),
    canDelete:
      enabled &&
      Boolean(row?.can_delete),
  };
}

export async function getUnitAccessContext():
  Promise<UnitAccessContext> {
  const supabase =
    await createClient();

  const {
    data: { user },
    error: authError,
  } =
    await supabase.auth.getUser();

  if (authError || !user) {
    redirect("/login");
  }

  const { data, error } =
    await supabase
      .from("shop_users")
      .select(
        "id,shop_id,role,shop_user_permissions(permission_key,enabled,can_view,can_create,can_update,can_delete)",
      )
      .eq("user_id", user.id)
      .eq("is_active", true)
      .is("deleted_at", null)
      .order("created_at", {
        ascending: true,
      })
      .limit(1)
      .maybeSingle();

  if (error) {
    throw new Error(
      "Unable to verify Unit Management access.",
    );
  }

  if (!data?.shop_id) {
    throw new Error(
      "No active shop is assigned to this account.",
    );
  }

  const role =
    String(data.role ?? "");

  const permissions =
    effectivePermissions(
      role,
      (data.shop_user_permissions ??
        []) as PermissionRow[],
    );

  return {
    userId: user.id,
    shopUserId: data.id,
    shopId: data.shop_id,
    role,
    permissions,
  };
}

export async function requireUnitPermission(
  action: UnitPermissionAction,
) {
  const context =
    await getUnitAccessContext();

  const allowed =
    action === "view"
      ? context.permissions.canView
      : action === "create"
        ? context.permissions.canCreate
        : action === "update"
          ? context.permissions.canUpdate
          : context.permissions.canDelete;

  if (!allowed) {
    throw new Error(
      "You do not have permission to perform this action.",
    );
  }

  return context;
}
