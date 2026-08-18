"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { assertShopScope, requireShopPermission } from "@/services/shops/auth";
import { validateShopInput } from "@/validations/shop";
import type { ShopActionResult, ShopFormValues, ShopStatus } from "@/types/shop";

const LOGO_TYPES = ["image/png", "image/jpeg", "image/webp", "image/svg+xml"];

function clean(input: ShopFormValues): ShopFormValues {
  return {
    ...input,
    name: input.name.trim(),
    ownerName: input.ownerName.trim(),
    businessType: input.businessType.trim(),
    mobile: input.mobile.trim(),
    email: input.email.trim().toLowerCase(),
    gstNumber: input.gstNumber.trim().toUpperCase(),
    taxNumber: input.taxNumber.trim(),
    address: input.address.trim(),
    city: input.city.trim(),
    state: input.state.trim(),
    country: input.country.trim() || "India",
    postalCode: input.postalCode.trim(),
    currency: input.currency.trim() || "INR",
    financialYearStart: input.financialYearStart.trim() || "April",
    invoicePrefix: input.invoicePrefix.trim() || "INV",
    timezone: input.timezone.trim() || "Asia/Kolkata",
  };
}

function toDb(values: ShopFormValues, logoUrl?: string | null) {
  return {
    name: values.name,
    owner_name: values.ownerName || null,
    business_type: values.businessType || null,
    mobile: values.mobile || null,
    email: values.email || null,
    gst_number: values.gstNumber || null,
    tax_number: values.taxNumber || null,
    address: values.address || null,
    city: values.city || null,
    state: values.state || null,
    country: values.country || "India",
    postal_code: values.postalCode || null,
    currency: values.currency || "INR",
    financial_year_start: values.financialYearStart || "April",
    invoice_prefix: values.invoicePrefix || "INV",
    timezone: values.timezone || "Asia/Kolkata",
    status: values.status,
    ...(logoUrl !== undefined ? { logo_url: logoUrl } : {}),
  };
}

function friendlyError(error: unknown, fallback: string) {
  const message = error instanceof Error ? error.message : String(error ?? "");
  if (/permission|policy|forbidden|not authorized/i.test(message)) return "You do not have permission to perform this action.";
  if (/duplicate|unique/i.test(message)) return "A shop with the same unique information already exists.";
  return fallback;
}

async function uploadLogo(shopId: string, logo?: File | null): Promise<ShopActionResult<{ logoUrl: string | null }>> {
  if (!logo || logo.size === 0) return { ok: true, message: "", data: { logoUrl: null } };
  if (logo.size > 2 * 1024 * 1024) {
    return { ok: false, message: "Shop logo must be smaller than 2 MB.", fieldErrors: { logo: "Maximum file size is 2 MB." } };
  }
  if (!LOGO_TYPES.includes(logo.type)) {
    return { ok: false, message: "Unsupported shop logo format.", fieldErrors: { logo: "Use PNG, JPG, WebP or SVG." } };
  }

  const extension = logo.name.split(".").pop()?.toLowerCase() || "png";
  const path = `${shopId}/logo-${Date.now()}.${extension}`;
  const supabase = await createClient();
  const { error } = await supabase.storage
    .from("shop-assets")
    .upload(path, new Uint8Array(await logo.arrayBuffer()), { contentType: logo.type, upsert: true });
  if (error) {
    console.error("Shop logo upload failed", error);
    return { ok: false, message: "Unable to upload the shop logo. Please try again." };
  }
  const { data } = supabase.storage.from("shop-assets").getPublicUrl(path);
  return { ok: true, message: "", data: { logoUrl: data.publicUrl } };
}

export async function createShopAction(values: ShopFormValues, logo?: File | null): Promise<ShopActionResult<{ id: string }>> {
  await requireShopPermission("create");
  const normalized = clean(values);
  const fieldErrors = validateShopInput(normalized);
  if (Object.keys(fieldErrors).length) {
    return { ok: false, message: "Please correct the highlighted fields.", fieldErrors };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.from("shops").insert(toDb(normalized, null)).select("id").single();
  if (error || !data) {
    console.error("Create shop failed", error);
    return { ok: false, message: friendlyError(error, "Unable to add shop. Please try again.") };
  }

  if (logo && logo.size > 0) {
    const uploaded = await uploadLogo(data.id, logo);
    if (!uploaded.ok) {
      await supabase.from("shops").delete().eq("id", data.id);
      return { ok: false, message: uploaded.message, fieldErrors: uploaded.fieldErrors };
    }
    const { error: logoUpdateError } = await supabase
      .from("shops")
      .update({ logo_url: uploaded.data?.logoUrl ?? null })
      .eq("id", data.id);
    if (logoUpdateError) console.error("Unable to save uploaded shop logo URL", logoUpdateError);
  }

  revalidatePath("/shops");
  return { ok: true, message: "Shop added successfully", data: { id: data.id } };
}

export async function updateShopAction(id: string, values: ShopFormValues, logo?: File | null): Promise<ShopActionResult> {
  const context = await requireShopPermission("update");
  assertShopScope(context, id);
  const normalized = clean(values);
  const fieldErrors = validateShopInput(normalized);
  if (Object.keys(fieldErrors).length) {
    return { ok: false, message: "Please correct the highlighted fields.", fieldErrors };
  }

  let logoUrl = normalized.existingLogoUrl || null;
  if (logo && logo.size > 0) {
    const uploaded = await uploadLogo(id, logo);
    if (!uploaded.ok) return { ok: false, message: uploaded.message, fieldErrors: uploaded.fieldErrors };
    logoUrl = uploaded.data?.logoUrl ?? null;
  }

  const supabase = await createClient();
  const { error } = await supabase.from("shops").update(toDb(normalized, logoUrl)).eq("id", id);
  if (error) {
    console.error("Update shop failed", error);
    return { ok: false, message: friendlyError(error, "Unable to save shop. Please try again.") };
  }

  revalidatePath("/shops");
  revalidatePath(`/shops/${id}`);
  return { ok: true, message: "Shop updated successfully" };
}

export async function setShopStatusAction(id: string, status: ShopStatus): Promise<ShopActionResult> {
  const context = await requireShopPermission(status === "suspended" ? "delete" : "update");
  assertShopScope(context, id);
  if (!context.permissions.canUpdate) {
    return { ok: false, message: "You do not have permission to change shop status." };
  }
  if (!(["active", "inactive", "suspended"] as ShopStatus[]).includes(status)) {
    return { ok: false, message: "Invalid shop status." };
  }

  const supabase = await createClient();
  const { error } = await supabase.from("shops").update({ status }).eq("id", id);
  if (error) {
    console.error("Shop status update failed", error);
    return { ok: false, message: friendlyError(error, "Unable to update shop status. Please try again.") };
  }

  revalidatePath("/shops");
  revalidatePath(`/shops/${id}`);
  return {
    ok: true,
    message: status === "active" ? "Shop activated successfully" : status === "inactive" ? "Shop deactivated successfully" : "Shop suspended successfully",
  };
}
