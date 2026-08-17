"use server";

import { revalidatePath } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { requireUserPermissionForShop } from "@/services/users/auth";
import { normalizeUserPermissions, permissionsForRole, validateUserForm } from "@/validations/user-management";
import type { ActionResult, UserFormInput, UserPermissionValue } from "@/types/user-management";

function failure<T = undefined>(error: unknown, fallback: string): ActionResult<T> {
  console.warn(`[Billnivo] ${fallback}`, error instanceof Error ? error.message : String(error ?? "Unknown error"));
  const message = error instanceof Error ? error.message : String(error ?? "");
  if (/permission|authorized|forbidden/i.test(message)) return { ok: false, message: "You do not have permission to perform this action." };
  if (/duplicate|already exists|already registered|unique/i.test(message)) return { ok: false, message: "User already exists." };
  if (/branch/i.test(message)) return { ok: false, message: "Select a valid branch for the selected shop." };
  if (/owner/i.test(message) || /your own account/i.test(message)) return { ok: false, message };
  return { ok: false, message: fallback };
}

async function findAuthUserByEmail(email: string) {
  const admin = createAdminClient();
  for (let page = 1; page <= 20; page += 1) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 100 });
    if (error) throw error;
    const found = data.users.find((user) => user.email?.toLowerCase() === email.toLowerCase());
    if (found) return found;
    if (data.users.length < 100) break;
  }
  return null;
}

export async function createUserAction(input: UserFormInput): Promise<ActionResult<{ id: string }>> {
  const normalized: UserFormInput = {
    ...input,
    fullName: input.fullName.trim(), email: input.email.trim().toLowerCase(), mobile: input.mobile.trim(),
    branchId: input.branchId || null,
  };
  const fieldErrors = validateUserForm(normalized, true);
  if (Object.keys(fieldErrors).length) return { ok: false, message: "Please correct the highlighted fields.", fieldErrors };

  await requireUserPermissionForShop("create", normalized.shopId);
  const supabase = await createClient();
  let authUser: Awaited<ReturnType<typeof findAuthUserByEmail>> = null;
  let createdAuthUser = false;
  let createdMembershipId: string | null = null;

  try {
    const admin = createAdminClient();
    authUser = await findAuthUserByEmail(normalized.email);
    if (!authUser) {
      if (normalized.initialPassword) {
        const { data, error } = await admin.auth.admin.createUser({
          email: normalized.email,
          password: normalized.initialPassword,
          email_confirm: true,
          user_metadata: { full_name: normalized.fullName },
        });
        if (error) throw error;
        authUser = data.user;
      } else {
        const appUrl = process.env.NEXT_PUBLIC_APP_URL;
        const redirectTo = appUrl ? `${appUrl.replace(/\/$/, "")}/auth/callback?next=/reset-password` : undefined;
        const { data, error } = await admin.auth.admin.inviteUserByEmail(normalized.email, {
          data: { full_name: normalized.fullName }, redirectTo,
        });
        if (error) throw error;
        authUser = data.user;
      }
      createdAuthUser = true;
    }
    if (!authUser) throw new Error("Unable to create authentication account.");

    const { data, error } = await supabase.rpc("billnivo_user_create_membership", {
      p_user_id: authUser.id,
      p_shop_id: normalized.shopId,
      p_branch_id: normalized.branchId,
      p_full_name: normalized.fullName,
      p_email: normalized.email,
      p_mobile: normalized.mobile || null,
      p_role: normalized.role,
      p_is_active: normalized.isActive,
    });
    if (error) throw error;
    createdMembershipId = String(data);

    const permissions = normalizeUserPermissions(normalized.permissions ?? permissionsForRole(normalized.role));
    if (permissions.length) {
      const payload = permissions.map((p) => ({ permission_key: p.key, enabled: p.enabled, can_view: p.canView, can_create: p.canCreate, can_update: p.canUpdate, can_delete: p.canDelete }));
      const { error: permissionError } = await supabase.rpc("billnivo_user_permissions_set", {
        p_staff_id: createdMembershipId,
        p_shop_id: normalized.shopId,
        p_permissions: payload,
      });
      if (permissionError) throw permissionError;
    }

    revalidatePath("/users");
    return { ok: true, message: "User added successfully", data: { id: createdMembershipId } };
  } catch (error) {
    if (createdMembershipId) {
      const { error: membershipCleanupError } = await supabase.from("shop_users").delete().eq("id", createdMembershipId).eq("shop_id", normalized.shopId);
      if (membershipCleanupError) console.warn("[Billnivo] Unable to rollback membership after user creation failure");
    }

    if (createdAuthUser && authUser) {
      try {
        const admin = createAdminClient();
        const { error: cleanupError } = await admin.auth.admin.deleteUser(authUser.id);
        if (cleanupError) console.warn("[Billnivo] Unable to rollback Auth user after membership failure");
      } catch {
        console.warn("[Billnivo] Auth rollback skipped because secure admin access is unavailable");
      }
    }

    const message = error instanceof Error ? error.message : String(error ?? "");
    if (/user not allowed|not allowed|service role|secure user administration/i.test(message)) {
      return {
        ok: false,
        message: "Secure user creation is not configured. Add SUPABASE_SERVICE_ROLE_KEY to the server environment, restart Billnivo, and try again.",
      };
    }

    return failure<{ id: string }>(error, "Unable to save user. Please try again.");
  }
}

export async function updateUserAction(id: string, input: UserFormInput): Promise<ActionResult> {
  const normalized: UserFormInput = {
    ...input,
    fullName: input.fullName.trim(), email: input.email.trim().toLowerCase(), mobile: input.mobile.trim(), branchId: input.branchId || null,
  };
  const fieldErrors = validateUserForm(normalized, false);
  if (Object.keys(fieldErrors).length) return { ok: false, message: "Please correct the highlighted fields.", fieldErrors };
  await requireUserPermissionForShop("update", normalized.shopId);

  const supabase = await createClient();
  const { data: target, error: targetError } = await supabase.from("shop_users").select("user_id").eq("id", id).eq("shop_id", normalized.shopId).maybeSingle();
  if (targetError || !target) return { ok: false, message: "User could not be found." };

  const { error } = await supabase.rpc("billnivo_user_update_membership", {
    p_staff_id: id, p_shop_id: normalized.shopId, p_branch_id: normalized.branchId,
    p_full_name: normalized.fullName, p_email: normalized.email, p_mobile: normalized.mobile || null,
    p_role: normalized.role, p_is_active: normalized.isActive,
  });
  if (error) return failure(error, "Unable to update user. Please try again.");

  try {
    const admin = createAdminClient();
    const { error: authError } = await admin.auth.admin.updateUserById(target.user_id, { email: normalized.email, user_metadata: { full_name: normalized.fullName } });
    if (authError) throw authError;
  } catch (error) {
    console.warn("[Billnivo] Auth profile update failed", error instanceof Error ? error.message : String(error ?? "Unknown error"));
    return { ok: false, message: "User membership was updated, but the Supabase Auth email could not be updated. Please retry." };
  }

  revalidatePath("/users"); revalidatePath(`/users/${id}`);
  return { ok: true, message: "User updated successfully" };
}

export async function saveUserPermissionsAction(id: string, shopId: string, permissions: UserPermissionValue[]): Promise<ActionResult> {
  await requireUserPermissionForShop("update", shopId);
  const normalized = normalizeUserPermissions(permissions);
  const payload = normalized.map((p) => ({ permission_key: p.key, enabled: p.enabled, can_view: p.canView, can_create: p.canCreate, can_update: p.canUpdate, can_delete: p.canDelete }));
  const supabase = await createClient();
  const { error } = await supabase.rpc("billnivo_user_permissions_set", { p_staff_id: id, p_shop_id: shopId, p_permissions: payload });
  if (error) return failure(error, "Unable to update permissions. Please try again.");
  revalidatePath(`/users/${id}`); revalidatePath(`/users/${id}/permissions`); revalidatePath("/users");
  return { ok: true, message: "Permissions updated successfully" };
}

export async function changeUserBranchAction(id: string, shopId: string, branchId: string | null): Promise<ActionResult> {
  await requireUserPermissionForShop("update", shopId);
  const supabase = await createClient();
  const { error } = await supabase.rpc("billnivo_user_change_branch", { p_staff_id: id, p_shop_id: shopId, p_branch_id: branchId });
  if (error) return failure(error, "Unable to update branch assignment.");
  revalidatePath("/users"); revalidatePath(`/users/${id}`);
  return { ok: true, message: "Branch assignment updated successfully" };
}

export async function setUserStatusAction(id: string, shopId: string, active: boolean): Promise<ActionResult> {
  await requireUserPermissionForShop("delete", shopId);
  const supabase = await createClient();
  const { error } = await supabase.rpc("billnivo_user_set_status", { p_staff_id: id, p_shop_id: shopId, p_active: active });
  if (error) return failure(error, active ? "Unable to activate user." : "Unable to deactivate user.");
  revalidatePath("/users"); revalidatePath(`/users/${id}`);
  return { ok: true, message: active ? "User activated successfully" : "User deactivated successfully" };
}

export async function sendUserPasswordResetAction(id: string, shopId: string): Promise<ActionResult> {
  await requireUserPermissionForShop("update", shopId);
  const supabase = await createClient();
  const { data: target, error: readError } = await supabase.from("shop_users").select("email").eq("id", id).eq("shop_id", shopId).is("deleted_at", null).maybeSingle();
  if (readError || !target?.email) return { ok: false, message: "User email could not be found." };
  const appUrl = process.env.NEXT_PUBLIC_APP_URL;
  const redirectTo = appUrl ? `${appUrl.replace(/\/$/, "")}/auth/callback?next=/reset-password` : undefined;
  const { error } = await supabase.auth.resetPasswordForEmail(target.email, { redirectTo });
  if (error) return failure(error, "Unable to send password reset instructions.");
  return { ok: true, message: "Password reset instructions sent successfully" };
}
