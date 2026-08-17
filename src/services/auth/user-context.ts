import "server-only";

import { createClient } from "@/lib/supabase/server";
import type { AuthIdentity, AuthPermission, AuthRole } from "@/types/auth";

interface RelationName {
  name: string;
}

interface PermissionRow {
  permission_key: string;
  enabled: boolean | null;
  can_view: boolean | null;
  can_create: boolean | null;
  can_update: boolean | null;
  can_delete: boolean | null;
}

function relationName(value: RelationName | RelationName[] | null | undefined) {
  if (Array.isArray(value)) return value[0]?.name ?? null;
  return value?.name ?? null;
}

function mapPermissions(rows: PermissionRow[] | null | undefined): AuthPermission[] {
  return (rows ?? []).map((row) => ({
    permissionKey: row.permission_key,
    enabled: Boolean(row.enabled),
    canView: Boolean(row.can_view),
    canCreate: Boolean(row.can_create),
    canUpdate: Boolean(row.can_update),
    canDelete: Boolean(row.can_delete),
  }));
}

export async function getOptionalAuthIdentity(): Promise<AuthIdentity | null> {
  const supabase = await createClient();
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) return null;

  const { data, error } = await supabase
    .from("shop_users")
    .select(
      "id,shop_id,branch_id,full_name,email,role,is_active,deleted_at,shops!shop_users_shop_id_fkey(name),branches!shop_users_branch_id_fkey(name),shop_user_permissions(permission_key,enabled,can_view,can_create,can_update,can_delete)",
    )
    .eq("user_id", user.id)
    .eq("is_active", true)
    .is("deleted_at", null)
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();

  if (error || !data) return null;

  const shop = data.shops as unknown as RelationName | RelationName[] | null;
  const branch = data.branches as unknown as RelationName | RelationName[] | null;

  return {
    userId: user.id,
    shopUserId: data.id,
    email: data.email ?? user.email ?? null,
    fullName: data.full_name || user.email || "Billnivo User",
    role: data.role as AuthRole,
    shopId: data.shop_id,
    shopName: relationName(shop) ?? "Billnivo Shop",
    branchId: data.branch_id,
    branchName: relationName(branch) ?? "All Branches",
    permissions: mapPermissions(data.shop_user_permissions as PermissionRow[] | null),
  };
}
