import "server-only";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type {
  BranchAccessContext,
  BranchMembership,
  BranchPermissionAction,
  BranchPermissions,
} from "@/types/branch";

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
  role: string;
  shop_user_permissions: PermissionRow[] | null;
}

function effectivePermissions(role: string, rows: PermissionRow[] | null): BranchPermissions {
  if (role === "owner" || role === "admin") {
    return { enabled: true, canView: true, canCreate: true, canUpdate: true, canDelete: true };
  }

  const row = rows?.find((item) => item.permission_key === "branches");
  const enabled = Boolean(row?.enabled);
  return {
    enabled,
    canView: enabled && Boolean(row?.can_view),
    canCreate: enabled && Boolean(row?.can_create),
    canUpdate: enabled && Boolean(row?.can_update),
    canDelete: enabled && Boolean(row?.can_delete),
  };
}

export async function getBranchAccessContext(): Promise<BranchAccessContext> {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) redirect("/login");

  const { data, error } = await supabase
    .from("shop_users")
    .select(
      "id,shop_id,branch_id,role,shop_user_permissions(permission_key,enabled,can_view,can_create,can_update,can_delete)",
    )
    .eq("user_id", user.id)
    .eq("is_active", true)
    .is("deleted_at", null)
    .order("created_at", { ascending: true });

  if (error) {
    console.error("Branch access lookup failed", error);
    throw new Error("Unable to verify Branch Management access.");
  }
  if (!data?.length) throw new Error("No active shop is assigned to this account.");

  const memberships: BranchMembership[] = (data as MembershipRow[]).map((row) => ({
    shopUserId: row.id,
    shopId: row.shop_id,
    branchId: row.branch_id,
    role: row.role,
    permissions: effectivePermissions(row.role, row.shop_user_permissions),
  }));

  return { userId: user.id, memberships };
}

function allows(membership: BranchMembership, action: BranchPermissionAction) {
  if (action === "view") return membership.permissions.canView;
  if (action === "create") return membership.permissions.canCreate;
  if (action === "update") return membership.permissions.canUpdate;
  return membership.permissions.canDelete;
}

export async function requireAnyBranchPermission(action: BranchPermissionAction) {
  const context = await getBranchAccessContext();
  if (!context.memberships.some((membership) => allows(membership, action))) {
    throw new Error("You do not have permission to perform this action.");
  }
  return context;
}

export async function requireBranchPermissionForShop(action: BranchPermissionAction, shopId: string) {
  const context = await getBranchAccessContext();
  const membership = context.memberships.find((item) => item.shopId === shopId && allows(item, action));
  if (!membership) throw new Error("You are not authorized to manage branches for this shop.");
  return { context, membership };
}

export function canAccessBranch(membership: BranchMembership, branchId: string) {
  if (membership.role === "owner" || membership.role === "admin") return true;
  return membership.branchId === branchId;
}

export function visibleBranchScope(context: BranchAccessContext) {
  const unrestrictedShopIds = context.memberships
    .filter((membership) => (membership.role === "owner" || membership.role === "admin") && membership.permissions.canView)
    .map((membership) => membership.shopId);
  const branchIds = context.memberships
    .filter((membership) => membership.permissions.canView && membership.role !== "owner" && membership.role !== "admin")
    .map((membership) => membership.branchId)
    .filter((value): value is string => Boolean(value));
  return { unrestrictedShopIds: [...new Set(unrestrictedShopIds)], branchIds: [...new Set(branchIds)] };
}
