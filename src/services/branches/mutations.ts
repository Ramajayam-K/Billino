"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import {
  canAccessBranch,
  getBranchAccessContext,
  requireBranchPermissionForShop,
} from "@/services/branches/auth";
import { validateBranchInput } from "@/validations/branch";
import type { BranchActionResult, BranchFormValues } from "@/types/branch";

function normalize(values: BranchFormValues): BranchFormValues {
  return {
    ...values,
    shopId: values.shopId.trim(),
    name: values.name.trim(),
    code: values.code.trim().toUpperCase(),
    mobile: values.mobile.trim(),
    email: values.email.trim().toLowerCase(),
    address: values.address.trim(),
    city: values.city.trim(),
    state: values.state.trim(),
    postalCode: values.postalCode.trim(),
  };
}

function dbValues(values: BranchFormValues) {
  return {
    shop_id: values.shopId,
    name: values.name,
    code: values.code || null,
    mobile: values.mobile || null,
    email: values.email || null,
    address: values.address || null,
    city: values.city || null,
    state: values.state || null,
    postal_code: values.postalCode || null,
    is_main: values.isMain,
    is_active: values.isActive,
  };
}

function friendlyError(error: unknown, fallback: string) {
  const message = error instanceof Error ? error.message : String(error ?? "");
  if (/branches_shop_id_code|duplicate key|unique/i.test(message)) return "Branch code already exists for this shop.";
  if (/permission|policy|forbidden|not authorized/i.test(message)) return "You do not have permission to perform this action.";
  return fallback;
}

async function setMainBranch(branchId: string) {
  const supabase = await createClient();
  const { error } = await supabase.rpc("billnivo_set_main_branch", { p_branch_id: branchId });
  if (error) throw error;
}

async function authorizeExistingBranch(id: string, action: "update" | "delete") {
  const supabase = await createClient();
  const { data, error } = await supabase.from("branches").select("id,shop_id").eq("id", id).maybeSingle();
  if (error || !data) throw new Error("Branch could not be found.");
  const context = await getBranchAccessContext();
  const membership = context.memberships.find((item) => {
    if (item.shopId !== data.shop_id || !canAccessBranch(item, id)) return false;
    return action === "update" ? item.permissions.canUpdate : item.permissions.canDelete;
  });
  if (!membership) throw new Error("You are not authorized to manage this branch.");
  return { supabase, shopId: data.shop_id };
}

export async function createBranchAction(values: BranchFormValues): Promise<BranchActionResult<{ id: string }>> {
  const normalized = normalize(values);
  const fieldErrors = validateBranchInput(normalized);
  if (Object.keys(fieldErrors).length) return { ok: false, message: "Please correct the highlighted fields.", fieldErrors };

  try {
    await requireBranchPermissionForShop("create", normalized.shopId);
    const supabase = await createClient();
    const payload = { ...dbValues(normalized), is_main: false };
    const { data, error } = await supabase.from("branches").insert(payload).select("id").single();
    if (error || !data) {
      console.error("Create branch failed", error);
      return { ok: false, message: friendlyError(error, "Unable to save branch. Please try again.") };
    }
    if (normalized.isMain) {
      try { await setMainBranch(data.id); }
      catch (error) {
        await supabase.from("branches").delete().eq("id", data.id);
        console.error("Set main branch failed after insert", error);
        return { ok: false, message: friendlyError(error, "Unable to set the new branch as main. Please try again.") };
      }
    }
    revalidatePath("/branches");
    return { ok: true, message: "Branch added successfully", data: { id: data.id } };
  } catch (error) {
    return { ok: false, message: friendlyError(error, "Unable to save branch. Please try again.") };
  }
}

export async function updateBranchAction(id: string, values: BranchFormValues): Promise<BranchActionResult> {
  const normalized = normalize(values);
  const fieldErrors = validateBranchInput(normalized);
  if (Object.keys(fieldErrors).length) return { ok: false, message: "Please correct the highlighted fields.", fieldErrors };

  try {
    const { supabase, shopId } = await authorizeExistingBranch(id, "update");
    if (shopId !== normalized.shopId) {
      await requireBranchPermissionForShop("update", normalized.shopId);
    }
    const { error } = await supabase.from("branches").update({ ...dbValues(normalized), is_main: false }).eq("id", id);
    if (error) {
      console.error("Update branch failed", error);
      return { ok: false, message: friendlyError(error, "Unable to save branch. Please try again.") };
    }
    if (normalized.isMain) await setMainBranch(id);
    revalidatePath("/branches");
    revalidatePath(`/branches/${id}`);
    return { ok: true, message: "Branch updated successfully" };
  } catch (error) {
    return { ok: false, message: friendlyError(error, "Unable to save branch. Please try again.") };
  }
}

export async function setBranchActiveAction(id: string, active: boolean): Promise<BranchActionResult> {
  try {
    const { supabase } = await authorizeExistingBranch(id, active ? "update" : "delete");
    const { data: current } = await supabase.from("branches").select("is_main").eq("id", id).single();
    if (!active && current?.is_main) return { ok: false, message: "Set another main branch before deactivating this branch." };
    const { error } = await supabase.from("branches").update({ is_active: active }).eq("id", id);
    if (error) return { ok: false, message: friendlyError(error, "Unable to update branch status. Please try again.") };
    revalidatePath("/branches");
    revalidatePath(`/branches/${id}`);
    return { ok: true, message: active ? "Branch activated successfully" : "Branch deactivated successfully" };
  } catch (error) {
    return { ok: false, message: friendlyError(error, "Unable to update branch status. Please try again.") };
  }
}

export async function setMainBranchAction(id: string): Promise<BranchActionResult> {
  try {
    await authorizeExistingBranch(id, "update");
    await setMainBranch(id);
    revalidatePath("/branches");
    revalidatePath(`/branches/${id}`);
    return { ok: true, message: "Main branch updated successfully" };
  } catch (error) {
    return { ok: false, message: friendlyError(error, "Unable to change the main branch. Please try again.") };
  }
}


export async function deleteBranchAction(id: string): Promise<BranchActionResult> {
  try {
    const { supabase } = await authorizeExistingBranch(id, "delete");
    const { data: current, error: readError } = await supabase.from("branches").select("is_main").eq("id", id).single();
    if (readError || !current) return { ok: false, message: "Branch could not be found." };
    if (current.is_main) return { ok: false, message: "The main branch cannot be deleted. Set another branch as main first." };
    const { error } = await supabase.from("branches").delete().eq("id", id);
    if (error) return { ok: false, message: friendlyError(error, "Unable to delete branch. Remove dependent records or deactivate it instead.") };
    revalidatePath("/branches");
    return { ok: true, message: "Branch deleted successfully" };
  } catch (error) {
    return { ok: false, message: friendlyError(error, "Unable to delete branch.") };
  }
}
