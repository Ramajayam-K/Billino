"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireShopUsersContext } from "@/services/shop-users/auth";
import {
  normalizePermissions,
  validateShopFields,
  validateStaffInput,
} from "@/validations/shop-users";
import type { ActionResult, StaffFormInput } from "@/types/shop-users";

function text(formData: FormData, key: string) {
  return String(formData.get(key) ?? "").trim();
}

function friendlyError(error: unknown, fallback: string) {
  const message = error instanceof Error ? error.message : "";
  if (/already.*registered|already exists|duplicate/i.test(message)) return "A user with this email already exists.";
  if (/permission|not allowed|forbidden/i.test(message)) return "You do not have permission to perform this action.";
  if (/branch/i.test(message)) return "Select a valid branch for this shop.";
  return fallback;
}

export async function updateShopAction(formData: FormData): Promise<ActionResult<{ logoUrl: string | null }>> {
  const context = await requireShopUsersContext("shop_update");
  const values = {
    name: text(formData, "name"),
    ownerName: text(formData, "ownerName"),
    businessType: text(formData, "businessType"),
    mobile: text(formData, "mobile"),
    email: text(formData, "email").toLowerCase(),
    gstNumber: text(formData, "gstNumber"),
    taxNumber: text(formData, "taxNumber"),
    address: text(formData, "address"),
    city: text(formData, "city"),
    state: text(formData, "state"),
    country: text(formData, "country"),
    postalCode: text(formData, "postalCode"),
    currency: text(formData, "currency"),
    financialYearStart: text(formData, "financialYearStart"),
    invoicePrefix: text(formData, "invoicePrefix"),
    timezone: text(formData, "timezone") || "Asia/Kolkata",
  };
  const fieldErrors = validateShopFields(values);
  if (Object.keys(fieldErrors).length) {
    return { ok: false, message: "Please correct the highlighted fields.", fieldErrors };
  }

  const supabase = await createClient();
  let logoUrl: string | null = text(formData, "existingLogoUrl") || null;
  const logo = formData.get("logo");

  if (logo instanceof File && logo.size > 0) {
    if (logo.size > 2 * 1024 * 1024) {
      return { ok: false, message: "Shop logo must be smaller than 2 MB.", fieldErrors: { logo: "Maximum file size is 2 MB." } };
    }
    if (!["image/png", "image/jpeg", "image/svg+xml", "image/webp"].includes(logo.type)) {
      return { ok: false, message: "Unsupported shop logo format.", fieldErrors: { logo: "Use PNG, JPG, WebP or SVG." } };
    }

    const extension = logo.name.split(".").pop()?.toLowerCase() || "png";
    const path = `${context.shopId}/logo-${Date.now()}.${extension}`;
    const bytes = new Uint8Array(await logo.arrayBuffer());
    const { error: uploadError } = await supabase.storage
      .from("shop-assets")
      .upload(path, bytes, { contentType: logo.type, upsert: true });
    if (uploadError) {
      console.error("Shop logo upload failed", uploadError);
      return { ok: false, message: "Unable to upload the shop logo. Please try again." };
    }
    const { data: publicUrl } = supabase.storage.from("shop-assets").getPublicUrl(path);
    logoUrl = publicUrl.publicUrl;
  }

  const { error } = await supabase
    .from("shops")
    .update({
      name: values.name,
      owner_name: values.ownerName,
      business_type: values.businessType || null,
      mobile: values.mobile,
      email: values.email,
      gst_number: values.gstNumber || null,
      tax_number: values.taxNumber || null,
      address: values.address,
      city: values.city,
      state: values.state,
      country: values.country,
      postal_code: values.postalCode || null,
      currency: values.currency,
      financial_year_start: values.financialYearStart,
      invoice_prefix: values.invoicePrefix,
      timezone: values.timezone,
      logo_url: logoUrl,
    })
    .eq("id", context.shopId);

  if (error) {
    console.error("Shop update failed", error);
    return { ok: false, message: "Unable to save shop details. Please try again." };
  }

  revalidatePath("/settings/shop-users");
  return { ok: true, message: "Shop details updated successfully.", data: { logoUrl } };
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

export async function createStaffAction(input: StaffFormInput): Promise<ActionResult<{ id: string }>> {
  const context = await requireShopUsersContext("manage");
  const normalized: StaffFormInput = {
    ...input,
    fullName: input.fullName.trim(),
    mobile: input.mobile.trim(),
    email: input.email.trim().toLowerCase(),
    permissions: normalizePermissions(input.permissions),
  };
  const fieldErrors = validateStaffInput(normalized, true);
  if (Object.keys(fieldErrors).length) return { ok: false, message: "Please correct the highlighted fields.", fieldErrors };

  const supabase = await createClient();
  const { data: duplicate } = await supabase
    .from("shop_users")
    .select("id")
    .eq("shop_id", context.shopId)
    .ilike("email", normalized.email)
    .is("deleted_at", null)
    .maybeSingle();
  if (duplicate) return { ok: false, message: "A user with this email already exists in this shop.", fieldErrors: { email: "Email already exists." } };

  const admin = createAdminClient();
  let authUser = await findAuthUserByEmail(normalized.email);
  const existingAuthUser = Boolean(authUser);
  let createdAuthUser = false;

  try {
    if (!authUser) {
      if (normalized.accessType === "invitation") {
        const redirectTo = `${process.env.NEXT_PUBLIC_APP_URL ?? ""}/auth/callback?next=/settings/shop-users`;
        const { data, error } = await admin.auth.admin.inviteUserByEmail(normalized.email, {
          data: { full_name: normalized.fullName },
          redirectTo: redirectTo.startsWith("http") ? redirectTo : undefined,
        });
        if (error) throw error;
        authUser = data.user;
      } else {
        const { data, error } = await admin.auth.admin.createUser({
          email: normalized.email,
          password: normalized.password,
          email_confirm: true,
          user_metadata: { full_name: normalized.fullName },
        });
        if (error) throw error;
        authUser = data.user;
      }
      createdAuthUser = true;
    } else if (normalized.accessType === "password") {
      return {
        ok: false,
        message: "This email already has a Supabase Auth account. Use Send Invitation or choose another email.",
        fieldErrors: { email: "Existing Auth account." },
      };
    }

    if (!authUser) throw new Error("Unable to create the authentication account.");

    const permissionObject = Object.fromEntries(normalized.permissions.map((item) => [item.key, item.enabled]));
    const { data, error } = await supabase.rpc("billnivo_create_staff_membership", {
      p_user_id: authUser.id,
      p_full_name: normalized.fullName,
      p_mobile: normalized.mobile,
      p_email: normalized.email,
      p_role: normalized.role,
      p_branch_id: normalized.branchId,
      p_is_active: normalized.status === "active",
      p_access_type: normalized.accessType,
      p_permissions: permissionObject,
    });
    if (error) throw error;

    revalidatePath("/settings/shop-users");
    return { ok: true, message: existingAuthUser ? "Existing Supabase Auth account added to this shop successfully." : normalized.accessType === "invitation" ? "User invitation created successfully." : "User added successfully.", data: { id: String(data) } };
  } catch (error) {
    console.error("Create staff failed", error);
    if (createdAuthUser && authUser) {
      const { error: cleanupError } = await admin.auth.admin.deleteUser(authUser.id);
      if (cleanupError) console.error("Auth cleanup after staff failure failed", cleanupError);
    }
    return { ok: false, message: friendlyError(error, "Unable to create user. Please try again.") };
  }
}

export async function updateStaffAction(input: StaffFormInput & { id: string; userId: string }): Promise<ActionResult> {
  await requireShopUsersContext("manage");
  const normalized = {
    ...input,
    fullName: input.fullName.trim(),
    mobile: input.mobile.trim(),
    email: input.email.trim().toLowerCase(),
    permissions: normalizePermissions(input.permissions),
  };
  const fieldErrors = validateStaffInput(normalized, false);
  if (Object.keys(fieldErrors).length) return { ok: false, message: "Please correct the highlighted fields.", fieldErrors };

  const supabase = await createClient();
  const permissionObject = Object.fromEntries(normalized.permissions.map((item) => [item.key, item.enabled]));
  const { error } = await supabase.rpc("billnivo_update_staff", {
    p_staff_id: normalized.id,
    p_full_name: normalized.fullName,
    p_mobile: normalized.mobile,
    p_email: normalized.email,
    p_role: normalized.role,
    p_branch_id: normalized.branchId,
    p_is_active: normalized.status === "active",
    p_access_type: normalized.accessType,
    p_permissions: permissionObject,
  });
  if (error) {
    console.error("Staff DB update failed", error);
    return { ok: false, message: friendlyError(error, "Unable to update user. Please try again.") };
  }

  try {
    const admin = createAdminClient();
    const { error: authError } = await admin.auth.admin.updateUserById(normalized.userId, {
      email: normalized.email,
      user_metadata: { full_name: normalized.fullName },
    });
    if (authError) throw authError;
  } catch (error) {
    console.error("Auth profile update after staff update failed", error);
    return { ok: false, message: "User access was updated, but the authentication email could not be changed. Please retry or reset the user's email in Supabase Auth." };
  }

  revalidatePath("/settings/shop-users");
  return { ok: true, message: "User updated successfully." };
}

export async function setStaffStatusAction(id: string, active: boolean): Promise<ActionResult> {
  await requireShopUsersContext("manage");
  const supabase = await createClient();
  const { error } = await supabase.rpc("billnivo_set_staff_status", { p_staff_id: id, p_active: active });
  if (error) return { ok: false, message: friendlyError(error, "Unable to update user status.") };
  revalidatePath("/settings/shop-users");
  return { ok: true, message: active ? "User activated successfully." : "User deactivated successfully." };
}

export async function archiveStaffAction(id: string): Promise<ActionResult> {
  await requireShopUsersContext("manage");
  const supabase = await createClient();
  const { error } = await supabase.rpc("billnivo_archive_staff", { p_staff_id: id });
  if (error) return { ok: false, message: friendlyError(error, "Unable to delete user.") };
  revalidatePath("/settings/shop-users");
  return { ok: true, message: "User deleted successfully." };
}

export async function sendPasswordResetAction(email: string): Promise<ActionResult> {
  await requireShopUsersContext("manage");
  const supabase = await createClient();
  const redirectTo = `${process.env.NEXT_PUBLIC_APP_URL ?? ""}/auth/update-password`;
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: redirectTo.startsWith("http") ? redirectTo : undefined,
  });
  if (error) {
    console.error("Password reset email failed", error);
    return { ok: false, message: "Unable to send the password reset email." };
  }
  return { ok: true, message: "Password reset email sent successfully." };
}

export async function changeMyPasswordAction(password: string): Promise<ActionResult> {
  await requireShopUsersContext("read");
  if (password.length < 8) return { ok: false, message: "Password must contain at least 8 characters." };
  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password });
  if (error) return { ok: false, message: "Unable to change your password." };
  return { ok: true, message: "Password changed successfully." };
}
