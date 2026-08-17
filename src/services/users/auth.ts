import "server-only";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { UserAccessContext, UserMembershipAccess, UserModulePermissions, UserPermissionAction, UserRole } from "@/types/user-management";

interface PermissionRow {
  permission_key: string;
  enabled: boolean | null;
  can_view: boolean | null;
  can_create: boolean | null;
  can_update: boolean | null;
  can_delete: boolean | null;
}

interface MembershipRow {
  id: string;
  shop_id: string;
  branch_id: string | null;
  role: UserRole;
  shop_user_permissions: PermissionRow[] | null;
}

function effectiveUserPermissions(role: UserRole, rows: PermissionRow[] | null): UserModulePermissions {
  if (role === "owner" || role === "admin") {
    return { enabled: true, canView: true, canCreate: true, canUpdate: true, canDelete: true };
  }
  const row = rows?.find((item) => item.permission_key === "users");
  const enabled = Boolean(row?.enabled);
  return {
    enabled,
    canView: enabled && Boolean(row?.can_view),
    canCreate: enabled && Boolean(row?.can_create),
    canUpdate: enabled && Boolean(row?.can_update),
    canDelete: enabled && Boolean(row?.can_delete),
  };
}

export async function getUserAccessContext(): Promise<UserAccessContext> {
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) redirect("/login");

  const { data, error } = await supabase
    .from("shop_users")
    .select("id,shop_id,branch_id,role,shop_user_permissions(permission_key,enabled,can_view,can_create,can_update,can_delete)")
    .eq("user_id", user.id)
    .eq("is_active", true)
    .is("deleted_at", null)
    .order("created_at", { ascending: true });

  if (error) {
    console.error("User Management access lookup failed", error);
    throw new Error("Unable to verify User Management access.");
  }
  if (!data?.length) throw new Error("No active shop is assigned to this account.");

  const memberships: UserMembershipAccess[] = (data as MembershipRow[]).map((row) => ({
    shopUserId: row.id,
    shopId: row.shop_id,
    branchId: row.branch_id,
    role: row.role,
    permissions: effectiveUserPermissions(row.role, row.shop_user_permissions),
  }));

  return { userId: user.id, memberships };
}

function allows(membership: UserMembershipAccess, action: UserPermissionAction) {
  if (action === "view") return membership.permissions.canView;
  if (action === "create") return membership.permissions.canCreate;
  if (action === "update") return membership.permissions.canUpdate;
  return membership.permissions.canDelete;
}

export async function requireAnyUserPermission(action: UserPermissionAction) {
  const context = await getUserAccessContext();
  if (!context.memberships.some((membership) => allows(membership, action))) {
    throw new Error("You do not have permission to perform this action.");
  }
  return context;
}

export async function requireUserPermissionForShop(action: UserPermissionAction, shopId: string) {
  const context = await getUserAccessContext();
  const membership = context.memberships.find((item) => item.shopId === shopId && allows(item, action));
  if (!membership) throw new Error("You are not authorized to manage users for this shop.");
  return { context, membership };
}

export function canViewAllUsers(membership: UserMembershipAccess) {
  return membership.role === "owner" || membership.role === "admin" || membership.permissions.canCreate || membership.permissions.canUpdate || membership.permissions.canDelete;
}

export function roleRank(role: UserRole) {
  return ({ owner: 60, admin: 50, manager: 40, accountant: 30, inventory: 20, cashier: 10 } as const)[role];
}

export function assertTargetRole(actor: UserMembershipAccess, targetRole: UserRole, nextRole?: UserRole) {
  if (actor.role === "owner") return;
  if (targetRole === "owner" || nextRole === "owner") throw new Error("Only an owner can manage an owner account.");
  if (roleRank(targetRole) >= roleRank(actor.role)) throw new Error("You cannot manage a user with an equal or higher role.");
  if (nextRole && roleRank(nextRole) >= roleRank(actor.role)) throw new Error("You cannot assign a role equal to or higher than your own role.");
}
