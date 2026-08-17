import "server-only";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export type NotificationAction =
  | "view"
  | "create"
  | "update"
  | "delete";

export interface NotificationModulePermission {
  enabled: boolean;
  canView: boolean;
  canCreate: boolean;
  canUpdate: boolean;
  canDelete: boolean;
}

export interface NotificationAccess {
  shopUserId: string;
  shopId: string;
  role: string;
  permission: NotificationModulePermission;
}

export async function getNotificationAccess(): Promise<NotificationAccess> {
  const supabase = await createClient();

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    redirect("/login");
  }

  const { data, error } = await supabase
    .from("shop_users")
    .select(
      "id,shop_id,role,shop_user_permissions(permission_key,enabled,can_view,can_create,can_update,can_delete)",
    )
    .eq("user_id", user.id)
    .eq("is_active", true)
    .is("deleted_at", null)
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();

  if (error || !data?.id || !data.shop_id) {
    throw new Error(
      "Unable to verify notification access.",
    );
  }

  const role = String(data.role ?? "");

  const rows = (data.shop_user_permissions ?? []) as Array<{
    permission_key: string;
    enabled: boolean | null;
    can_view: boolean | null;
    can_create: boolean | null;
    can_update: boolean | null;
    can_delete: boolean | null;
  }>;

  if (role === "owner" || role === "admin") {
    return {
      shopUserId: data.id,
      shopId: data.shop_id,
      role,
      permission: {
        enabled: true,
        canView: true,
        canCreate: true,
        canUpdate: true,
        canDelete: true,
      },
    };
  }

  const row = rows.find(
    (item) =>
      item.permission_key === "notifications",
  );

  const enabled = Boolean(row?.enabled);

  return {
    shopUserId: data.id,
    shopId: data.shop_id,
    role,
    permission: {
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
    },
  };
}

export async function requireNotificationAction(
  action: NotificationAction,
) {
  const access =
    await getNotificationAccess();

  const allowed =
    action === "view"
      ? access.permission.canView
      : action === "create"
        ? access.permission.canCreate
        : action === "update"
          ? access.permission.canUpdate
          : access.permission.canDelete;

  if (!allowed) {
    throw new Error(
      "You do not have permission to perform this notification action.",
    );
  }

  return access;
}

/**
 * Notification preferences are personal/self-service.
 *
 * A user who can view their own notifications may update
 * their own In-App notification preferences even if they
 * do not have administrative canUpdate permission.
 */
export async function requireNotificationPreferenceAccess() {
  const access =
    await getNotificationAccess();

  if (
    !access.permission.enabled ||
    !access.permission.canView
  ) {
    throw new Error(
      "You do not have access to notification preferences.",
    );
  }

  return access;
}
