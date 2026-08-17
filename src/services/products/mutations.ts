"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { logSupabaseError } from "@/lib/supabase-error";
import { requireProductManager } from "@/services/products/auth";
import { productFormDataToValues, validateProduct } from "@/validations/product";
import type { ActionResult } from "@/types/product";

function friendlyError(message: string) {
  const value = message.toLowerCase();
  if (value.includes("sku") && (value.includes("duplicate") || value.includes("unique"))) return "SKU already exists";
  if (value.includes("barcode") && (value.includes("duplicate") || value.includes("unique"))) return "Barcode already exists";
  if (value.includes("permission")) return "You do not have permission to perform this action.";
  if (value.includes("category")) return "Selected category is not available for this shop.";
  if (value.includes("brand")) return "Selected brand is not available for this shop.";
  if (value.includes("unit")) return "Selected unit is not available for this shop.";
  if (value.includes("supplier")) return "Selected supplier is not available for this shop.";
  if (value.includes("required") || value.includes("must be") || value.includes("cannot") || value.includes("invalid")) return message;
  return "Something went wrong. Please try again.";
}

async function uploadProductImage(image: File | null, shopId: string) {
  if (!image || image.size === 0) return null;
  if (!["image/jpeg", "image/png", "image/webp"].includes(image.type)) {
    throw new Error("Product image must be PNG, JPG or WEBP.");
  }
  if (image.size > 2 * 1024 * 1024) throw new Error("Product image must be 2 MB or smaller.");

  const supabase = await createClient();
  const extension = image.name.split(".").pop()?.toLowerCase() || "jpg";
  const path = `${shopId}/${crypto.randomUUID()}.${extension}`;
  const { error } = await supabase.storage.from("product-images").upload(path, image, {
    cacheControl: "3600",
    upsert: false,
    contentType: image.type,
  });
  if (error) throw new Error("Unable to upload product image.");
  const { data } = supabase.storage.from("product-images").getPublicUrl(path);
  return { url: data.publicUrl, path };
}

async function removeUploadedImage(path: string | null) {
  if (!path) return;
  const supabase = await createClient();
  await supabase.storage.from("product-images").remove([path]);
}

async function saveProduct(id: string | null, formData: FormData): Promise<ActionResult> {
  let uploadedPath: string | null = null;
  try {
    const context = await requireProductManager();
    const values = productFormDataToValues(formData);
    const validation = validateProduct(values);
    if (!validation.data) {
      return { ok: false, message: "Please correct the highlighted fields.", fieldErrors: validation.errors };
    }

    const image = formData.get("image");
    const uploaded = image instanceof File && image.size > 0
      ? await uploadProductImage(image, context.shopId)
      : null;
    uploadedPath = uploaded?.path ?? null;

    const supabase = await createClient();
    const payload = {
      ...validation.data,
      image_url: uploaded?.url ?? null,
      replace_image: Boolean(uploaded),
    };

    const { data, error } = await supabase.rpc("billnivo_save_product", {
      p_product_id: id,
      p_payload: payload,
    });

    if (error) {
      await removeUploadedImage(uploadedPath);
      logSupabaseError("billnivo_save_product failed", error);
      return { ok: false, message: friendlyError(error.message) };
    }

    const result = (data ?? {}) as { id?: string; mode?: string };
    revalidatePath("/products");
    revalidatePath("/products/categories");
    if (result.id) {
      revalidatePath(`/products/${result.id}`);
      revalidatePath(`/products/${result.id}/edit`);
    }

    return {
      ok: true,
      id: result.id,
      message: id ? "Product updated successfully" : "Product added successfully",
    };
  } catch (error) {
    await removeUploadedImage(uploadedPath);
    return { ok: false, message: friendlyError(error instanceof Error ? error.message : "Unable to save product") };
  }
}

export async function createProductAction(formData: FormData) {
  return saveProduct(null, formData);
}

export async function updateProductAction(id: string, formData: FormData) {
  return saveProduct(id, formData);
}

export async function setProductActiveAction(id: string, active: boolean): Promise<ActionResult> {
  try {
    await requireProductManager();
    const supabase = await createClient();
    const { error } = await supabase.rpc("billnivo_set_product_active", {
      p_product_id: id,
      p_active: active,
    });
    if (error) return { ok: false, message: friendlyError(error.message) };
    revalidatePath("/products");
    revalidatePath(`/products/${id}`);
    return { ok: true, message: active ? "Product activated successfully" : "Product archived successfully" };
  } catch (error) {
    return { ok: false, message: friendlyError(error instanceof Error ? error.message : "Unable to update product status") };
  }
}

export async function deleteProductAction(id: string): Promise<ActionResult> {
  try {
    await requireProductManager();
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("billnivo_delete_or_archive_product", { p_product_id: id });
    if (error) return { ok: false, message: friendlyError(error.message) };
    const result = (data ?? {}) as { action?: "deleted" | "archived" };
    revalidatePath("/products");
    return {
      ok: true,
      message: result.action === "deleted" ? "Product deleted successfully" : "Product archived successfully",
    };
  } catch (error) {
    return { ok: false, message: friendlyError(error instanceof Error ? error.message : "Unable to delete product") };
  }
}

export async function createCategoryAction(name: string, description: string): Promise<ActionResult> {
  try {
    const { shopId } = await requireProductManager();
    const trimmedName = name.trim();
    if (!trimmedName) return { ok: false, message: "Category name is required" };
    const supabase = await createClient();
    const { error } = await supabase.rpc("billnivo_save_category", { p_category_id: null, p_name: trimmedName, p_description: description.trim() || null, p_is_active: true });
    if (error) { logSupabaseError("billnivo_save_category create failed", error); return { ok: false, message: error.code === "23505" || error.message.toLowerCase().includes("already exists") ? "Category already exists" : friendlyError(error.message) }; }
    revalidatePath("/products/categories");
    revalidatePath("/products");
    return { ok: true, message: "Category added successfully" };
  } catch (error) {
    return { ok: false, message: friendlyError(error instanceof Error ? error.message : "Unable to add category") };
  }
}

export async function updateCategoryAction(
  id: string,
  name: string,
  description: string,
  isActive: boolean,
): Promise<ActionResult> {
  try {
    const { shopId } = await requireProductManager();
    if (!name.trim()) return { ok: false, message: "Category name is required" };
    const supabase = await createClient();
    const { error } = await supabase.rpc("billnivo_save_category", { p_category_id: id, p_name: name.trim(), p_description: description.trim() || null, p_is_active: isActive });
    if (error) { logSupabaseError("billnivo_save_category update failed", error); return { ok: false, message: error.code === "23505" || error.message.toLowerCase().includes("already exists") ? "Category already exists" : friendlyError(error.message) }; }
    revalidatePath("/products/categories");
    revalidatePath("/products");
    return { ok: true, message: "Category updated successfully" };
  } catch (error) {
    return { ok: false, message: friendlyError(error instanceof Error ? error.message : "Unable to update category") };
  }
}

export async function deleteCategoryAction(id: string): Promise<ActionResult> {
  try {
    await requireProductManager();
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("billnivo_delete_or_archive_category", { p_category_id: id });
    if (error) return { ok: false, message: friendlyError(error.message) };
    const result = (data ?? {}) as { action?: "deleted" | "archived" };
    revalidatePath("/products/categories");
    revalidatePath("/products");
    return {
      ok: true,
      message: result.action === "deleted" ? "Category deleted successfully" : "Category is in use and was archived instead",
    };
  } catch (error) {
    return { ok: false, message: friendlyError(error instanceof Error ? error.message : "Unable to delete category") };
  }
}

function parseCsvLine(line: string) {
  const cells: string[] = [];
  let value = "";
  let quoted = false;
  for (let index = 0; index < line.length; index += 1) {
    const char = line[index];
    if (char === '"') {
      if (quoted && line[index + 1] === '"') {
        value += '"';
        index += 1;
      } else {
        quoted = !quoted;
      }
    } else if (char === "," && !quoted) {
      cells.push(value);
      value = "";
    } else {
      value += char;
    }
  }
  cells.push(value);
  return cells;
}

export async function importProductsAction(formData: FormData): Promise<ActionResult> {
  try {
    const { shopId } = await requireProductManager();
    const file = formData.get("file");
    if (!(file instanceof File) || !file.size) return { ok: false, message: "Select a CSV file to import" };
    if (file.size > 5 * 1024 * 1024) return { ok: false, message: "CSV file must be 5 MB or smaller" };

    const text = await file.text();
    const lines = text.split(/\r?\n/).filter((line) => line.trim().length > 0);
    if (lines.length < 2) return { ok: false, message: "CSV file does not contain product rows" };

    const headers = parseCsvLine(lines[0]).map((value) => value.trim().toLowerCase());
    for (const required of ["name", "selling_price"]) {
      if (!headers.includes(required)) return { ok: false, message: `CSV is missing required column "${required}"` };
    }

    const supabase = await createClient();
    const [{ data: categories }, { data: brands }, { data: units }, { data: suppliers }] = await Promise.all([
      supabase.from("categories").select("id,name").eq("shop_id", shopId),
      supabase.from("brands").select("id,name").eq("shop_id", shopId),
      supabase.from("units").select("id,name").eq("shop_id", shopId),
      supabase.from("suppliers").select("id,name").eq("shop_id", shopId),
    ]);
    const lookup = (rows: Array<{ id: string; name: string }> | null) => new Map((rows ?? []).map((row) => [row.name.trim().toLowerCase(), row.id]));
    const categoryMap = lookup(categories);
    const brandMap = lookup(brands);
    const unitMap = lookup(units);
    const supplierMap = lookup(suppliers);

    const rows: Record<string, unknown>[] = [];
    for (const [rowIndex, line] of lines.slice(1).entries()) {
      const cells = parseCsvLine(line);
      const row = Object.fromEntries(headers.map((header, index) => [header, cells[index]?.trim() ?? ""]));
      if (!row.name) continue;
      const sellingPrice = Number(row.selling_price);
      if (!Number.isFinite(sellingPrice) || sellingPrice <= 0) {
        return { ok: false, message: `Invalid selling price on CSV row ${rowIndex + 2}` };
      }
      rows.push({
        name: row.name,
        sku: row.sku || null,
        barcode: row.barcode || null,
        description: row.description || null,
        purchase_price: Number(row.purchase_price || 0),
        selling_price: sellingPrice,
        mrp: row.mrp ? Number(row.mrp) : null,
        tax_rate: Number(row.tax_rate || 0),
        opening_stock: Number(row.opening_stock || 0),
        minimum_stock: Number(row.minimum_stock || 0),
        track_stock: row.track_stock?.toLowerCase() !== "false",
        is_active: row.is_active?.toLowerCase() !== "false",
        category_id: row.category ? categoryMap.get(row.category.toLowerCase()) ?? null : null,
        brand_id: row.brand ? brandMap.get(row.brand.toLowerCase()) ?? null : null,
        unit_id: row.unit ? unitMap.get(row.unit.toLowerCase()) ?? null : null,
        supplier_id: row.supplier ? supplierMap.get(row.supplier.toLowerCase()) ?? null : null,
        batch_number: row.batch_number || null,
        expiry_date: row.expiry_date || null,
        serial_tracking: row.serial_tracking?.toLowerCase() === "true",
      });
    }

    if (!rows.length) return { ok: false, message: "No valid products were found in the CSV" };
    if (rows.length > 1000) return { ok: false, message: "Import supports up to 1,000 products per file" };

    const { data, error } = await supabase.rpc("billnivo_import_products", { p_rows: rows });
    if (error) return { ok: false, message: friendlyError(error.message) };
    revalidatePath("/products");
    return { ok: true, message: `${Number(data ?? rows.length)} products imported successfully` };
  } catch (error) {
    return { ok: false, message: friendlyError(error instanceof Error ? error.message : "Unable to import products") };
  }
}
