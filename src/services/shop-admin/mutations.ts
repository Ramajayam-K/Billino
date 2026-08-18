"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { actionFailure } from "@/lib/safe-action-error";
import { requireOwnerOrAdmin } from "@/services/shop-admin/auth";
import type { ActionResult, PermissionValue } from "@/types/shop-users";

function permissionsToJson(permissions: PermissionValue[]) {
  return Object.fromEntries(
    permissions.map((item) => [
      item.key,
      {
        view: item.canView,
        create: item.canCreate,
        update: item.canUpdate,
        delete: item.canDelete,
      },
    ]),
  );
}

export async function updateShopAction(
  shopId: string,
  input: {
    name: string;
    ownerName: string;
    mobile: string;
    email: string;
    address: string;
    city: string;
    state: string;
    country: string;
    postalCode: string;
  },
): Promise<ActionResult> {
  try {
    const context = await requireOwnerOrAdmin();
    if (context.shopId !== shopId) {
      return { ok: false, message: "Shop not found." };
    }

    const supabase = await createClient();
    const { error } = await supabase
      .from("shops")
      .update({
        name: input.name.trim(),
        owner_name: input.ownerName.trim(),
        mobile: input.mobile.trim() || null,
        email: input.email.trim().toLowerCase() || null,
        address: input.address.trim() || null,
        city: input.city.trim() || null,
        state: input.state.trim() || null,
        country: input.country.trim() || null,
        postal_code: input.postalCode.trim() || null,
      })
      .eq("id", shopId);

    if (error) return actionFailure(error, "update shop failed");

    revalidatePath("/shops");
    return { ok: true, message: "Shop updated successfully." };
  } catch (error) {
    return actionFailure(error, "update shop action failed");
  }
}

export async function createBranchAction(input: {
  name: string;
  code?: string;
  address?: string;
  city?: string;
  state?: string;
  mobile?: string;
}): Promise<ActionResult> {
  try {
    const context = await requireOwnerOrAdmin();
    if (!input.name.trim()) {
      return { ok: false, message: "Branch name is required." };
    }

    const supabase = await createClient();
    const { error } = await supabase.from("branches").insert({
      shop_id: context.shopId,
      name: input.name.trim(),
      code: input.code?.trim() || null,
      address: input.address?.trim() || null,
      city: input.city?.trim() || null,
      state: input.state?.trim() || null,
      mobile: input.mobile?.trim() || null,
      is_active: true,
    });

    if (error) return actionFailure(error, "create branch failed");

    revalidatePath("/branches");
    return { ok: true, message: "Branch created successfully." };
  } catch (error) {
    return actionFailure(error, "create branch action failed");
  }
}

export async function updateBranchAction(
  id: string,
  input: {
    name: string;
    code?: string;
    address?: string;
    city?: string;
    state?: string;
    mobile?: string;
    isActive?: boolean;
  },
): Promise<ActionResult> {
  try {
    const context = await requireOwnerOrAdmin();
    const supabase = await createClient();

    const { error } = await supabase
      .from("branches")
      .update({
        name: input.name.trim(),
        code: input.code?.trim() || null,
        address: input.address?.trim() || null,
        city: input.city?.trim() || null,
        state: input.state?.trim() || null,
        mobile: input.mobile?.trim() || null,
        is_active: input.isActive ?? true,
      })
      .eq("id", id)
      .eq("shop_id", context.shopId);

    if (error) return actionFailure(error, "update branch failed");

    revalidatePath("/branches");
    return { ok: true, message: "Branch updated successfully." };
  } catch (error) {
    return actionFailure(error, "update branch action failed");
  }
}

export async function deleteBranchAction(
  id: string,
): Promise<ActionResult> {
  try {
    const context = await requireOwnerOrAdmin();
    const supabase = await createClient();

    const { count, error: usageError } = await supabase
      .from("shop_users")
      .select("id", { count: "exact", head: true })
      .eq("shop_id", context.shopId)
      .eq("branch_id", id)
      .is("deleted_at", null);

    if (usageError) {
      return actionFailure(usageError, "branch usage check failed");
    }

    if ((count ?? 0) > 0) {
      return {
        ok: false,
        message: "Move users to another branch before deleting this branch.",
      };
    }

    const { error } = await supabase
      .from("branches")
      .delete()
      .eq("id", id)
      .eq("shop_id", context.shopId)
      .eq("is_main", false);

    if (error) return actionFailure(error, "delete branch failed");

    revalidatePath("/branches");
    return { ok: true, message: "Branch deleted successfully." };
  } catch (error) {
    return actionFailure(error, "delete branch action failed");
  }
}

export async function createUserAction(input: {
  fullName: string;
  email: string;
  mobile: string;
  password: string;
  role: string;
  branchId: string;
  permissions: PermissionValue[];
}): Promise<ActionResult> {
  try {
    const context = await requireOwnerOrAdmin();

    if (!input.fullName.trim()) {
      return { ok: false, message: "Full name is required." };
    }
    if (!input.email.trim()) {
      return { ok: false, message: "Email is required." };
    }
    if (input.password.length < 8) {
      return { ok: false, message: "Password must contain at least 8 characters." };
    }

    const admin = createAdminClient();
    const { data: authData, error: authError } = await admin.auth.admin.createUser({
      email: input.email.trim().toLowerCase(),
      password: input.password,
      email_confirm: true,
      user_metadata: { full_name: input.fullName.trim() },
    });

    if (authError || !authData.user) {
      return actionFailure(authError, "create auth user failed");
    }

    const supabase = await createClient();
    const { data: staff, error: staffError } = await supabase
      .from("shop_users")
      .insert({
        shop_id: context.shopId,
        user_id: authData.user.id,
        full_name: input.fullName.trim(),
        email: input.email.trim().toLowerCase(),
        mobile: input.mobile.trim() || null,
        role: input.role,
        branch_id: input.branchId,
        is_active: true,
        access_type: "password",
      })
      .select("id")
      .single();

    if (staffError || !staff) {
      await admin.auth.admin.deleteUser(authData.user.id);
      return actionFailure(staffError, "create shop user failed");
    }

    const { error: permissionError } = await supabase.rpc(
      "billnivo_set_staff_permissions",
      {
        p_staff_id: staff.id,
        p_permissions: permissionsToJson(input.permissions),
      },
    );

    if (permissionError) {
      return actionFailure(permissionError, "save user permissions failed");
    }

    revalidatePath("/users");
    return { ok: true, message: "User created successfully." };
  } catch (error) {
    return actionFailure(error, "create user action failed");
  }
}

export async function updateUserPermissionsAction(
  staffId: string,
  permissions: PermissionValue[],
): Promise<ActionResult> {
  try {
    await requireOwnerOrAdmin();
    const supabase = await createClient();

    const { error } = await supabase.rpc(
      "billnivo_set_staff_permissions",
      {
        p_staff_id: staffId,
        p_permissions: permissionsToJson(permissions),
      },
    );

    if (error) {
      return actionFailure(error, "update user permissions failed");
    }

    revalidatePath("/users");
    revalidatePath(`/users/${staffId}`);

    return {
      ok: true,
      message: "Permissions updated successfully.",
    };
  } catch (error) {
    return actionFailure(error, "update user permissions action failed");
  }
}

export async function deleteUserAction(
  staffId: string,
): Promise<ActionResult> {
  try {
    const context = await requireOwnerOrAdmin();
    const supabase = await createClient();

    const { data: staff, error: readError } = await supabase
      .from("shop_users")
      .select("id,user_id,role")
      .eq("id", staffId)
      .eq("shop_id", context.shopId)
      .single();

    if (readError || !staff) {
      return { ok: false, message: "User not found." };
    }

    if (staff.role === "owner") {
      return { ok: false, message: "Owner account cannot be deleted." };
    }

    const { error } = await supabase
      .from("shop_users")
      .update({
        is_active: false,
        deleted_at: new Date().toISOString(),
        deleted_by: context.userId,
      })
      .eq("id", staffId)
      .eq("shop_id", context.shopId);

    if (error) return actionFailure(error, "delete user failed");

    revalidatePath("/users");
    return { ok: true, message: "User deleted successfully." };
  } catch (error) {
    return actionFailure(error, "delete user action failed");
  }
}
