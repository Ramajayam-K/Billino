"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireUnitPermission } from "@/services/units/auth";
import { unitFormDataToValues, validateUnit } from "@/validations/unit";
import type { UnitActionResult } from "@/types/unit";

function friendly(error: unknown) {
  const value = error as { code?: string; message?: string };
  const message = value?.message?.toLowerCase() ?? "";
  if (value?.code === "23505" || message.includes("duplicate")) return message.includes("short") ? "Unit symbol / short name already exists." : "Unit name already exists.";
  if (value?.code === "42501" || message.includes("permission")) return "You do not have permission to perform this action.";
  return "Unable to save unit. Please try again.";
}

async function saveUnit(id: string | null, formData: FormData): Promise<UnitActionResult> {
  try {
    const context = await requireUnitPermission(id ? "update" : "create");
    const validation = validateUnit(unitFormDataToValues(formData));
    if (!validation.data) return { ok: false, message: "Please correct the highlighted fields.", fieldErrors: validation.errors };
    const supabase = await createClient();
    const payload = { name: validation.data.name, short_name: validation.data.shortName, description: validation.data.description || null, is_active: validation.data.isActive, updated_at: new Date().toISOString() };
    let unitId = id;
    if (id) {
      const { data, error } = await supabase.from("units").update(payload).eq("id", id).eq("shop_id", context.shopId).select("id").maybeSingle();
      if (error) return { ok: false, message: friendly(error) }; if (!data) return { ok: false, message: "Unit could not be found." };
    } else {
      const { data, error } = await supabase.from("units").insert({ shop_id: context.shopId, ...payload }).select("id").single();
      if (error) return { ok: false, message: friendly(error) }; unitId = data.id;
    }
    revalidatePath("/units"); revalidatePath("/products"); revalidatePath("/inventory");
    return { ok: true, id: unitId ?? undefined, message: id ? "Unit updated successfully" : "Unit added successfully" };
  } catch (error) { return { ok: false, message: friendly(error) }; }
}

  export async function createUnitAction(
    formData: FormData,
  ): Promise<UnitActionResult> {
    return saveUnit(null, formData);
  }

  export async function updateUnitAction(
    id: string,
    formData: FormData,
  ): Promise<UnitActionResult> {
    return saveUnit(id, formData);
  }

export async function setUnitActiveAction(id: string, active: boolean): Promise<UnitActionResult> {
  try {
    await requireUnitPermission("update");
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("billnivo_unit_set_active", { p_unit_id: id, p_is_active: active });
    if (error) return { ok: false, message: friendly(error) };
    const row = (data ?? {}) as { id?: string };
    if (!row.id) return { ok: false, message: "Unit could not be found." };
    revalidatePath("/units"); revalidatePath(`/units/${id}`); revalidatePath("/products"); revalidatePath("/inventory");
    return { ok: true, message: active ? "Unit activated successfully" : "Unit deactivated successfully" };
  } catch (error) { return { ok: false, message: friendly(error) }; }
}

export async function deleteUnitAction(id: string): Promise<UnitActionResult> {
  try {
    await requireUnitPermission("delete");
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("billnivo_delete_or_archive_unit", { p_unit_id: id });
    if (error) return { ok: false, message: friendly(error) };
    const result = (data ?? {}) as { action?: "deleted" | "archived" };
    revalidatePath("/units"); revalidatePath("/products"); revalidatePath("/inventory");
    return { ok: true, message: result.action === "deleted" ? "Unit deleted successfully" : "Unit is used by products and was archived instead." };
  } catch (error) { return { ok: false, message: friendly(error) }; }
}
