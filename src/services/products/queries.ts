import "server-only";

import { createClient } from "@/lib/supabase/server";
import { isMissingRpc, logSupabaseError, makeDataError } from "@/lib/supabase-error";
import { requireShopContext } from "@/services/products/auth";
import type {
  CategoryRecord,
  LookupOption,
  ProductDetail,
  ProductFilters,
  ProductFormOptions,
  ProductListItem,
  ProductListResult,
  ProductStats,
} from "@/types/product";

function cleanText(value?: string) {
  const text = value?.trim() ?? "";
  return text.length ? text : null;
}

export async function getProductList(filters: ProductFilters): Promise<ProductListResult> {
  await requireShopContext();
  const supabase = await createClient();
  const page = Math.max(1, filters.page ?? 1);
  const pageSize = Math.min(100, Math.max(5, filters.pageSize ?? 10));

  const { data, error } = await supabase.rpc("billnivo_product_list", {
    p_query: cleanText(filters.query),
    p_category_id: cleanText(filters.category),
    p_brand_id: cleanText(filters.brand),
    p_stock: filters.stock ?? "all",
    p_active: filters.active ?? "all",
    p_sort: filters.sort ?? "newest",
    p_page: page,
    p_page_size: pageSize,
  });

  if (error) { logSupabaseError("billnivo_product_list failed", error); throw makeDataError("Unable to load products.", error); }

  const payload = (data ?? {}) as {
    products?: ProductListItem[];
    count?: number;
    page?: number;
    page_size?: number;
    total_pages?: number;
  };

  return {
    products: payload.products ?? [],
    count: Number(payload.count ?? 0),
    page: Number(payload.page ?? page),
    pageSize: Number(payload.page_size ?? pageSize),
    totalPages: Math.max(1, Number(payload.total_pages ?? 1)),
  };
}

export async function getProductStats(): Promise<ProductStats> {
  const { shopId } = await requireShopContext();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("billnivo_product_stats");
  if (!error) {
    const payload = (data ?? {}) as Record<string, unknown>;
    return { totalProducts: Number(payload.total_products ?? 0), inventoryValue: Number(payload.inventory_value ?? 0), lowStock: Number(payload.low_stock ?? 0), outOfStock: Number(payload.out_of_stock ?? 0) };
  }
  logSupabaseError("billnivo_product_stats failed", error);
  if (!isMissingRpc(error)) throw makeDataError("Unable to load product statistics.", error);

  // Compatibility fallback so the Products page still loads before the repair migration is applied.
  const { data: rows, error: fallbackError } = await supabase.from("products").select("purchase_price,current_stock,minimum_stock,track_stock,is_active").eq("shop_id", shopId);
  if (fallbackError) { logSupabaseError("product statistics fallback failed", fallbackError); throw makeDataError("Unable to load product statistics.", fallbackError); }
  return (rows ?? []).reduce<ProductStats>((stats, row) => {
    if (!row.is_active) return stats;
    const stock = Number(row.current_stock ?? 0);
    const minimum = Number(row.minimum_stock ?? 0);
    stats.totalProducts += 1;
    stats.inventoryValue += Number(row.purchase_price ?? 0) * stock;
    if (row.track_stock && stock <= 0) stats.outOfStock += 1;
    else if (row.track_stock && stock <= minimum) stats.lowStock += 1;
    return stats;
  }, { totalProducts: 0, inventoryValue: 0, lowStock: 0, outOfStock: 0 });
}

async function getLookup(
  table: "categories" | "brands" | "units" | "suppliers",
  shopId: string,
): Promise<LookupOption[]> {
  const supabase = await createClient();
  let query = supabase.from(table).select("id,name").eq("shop_id", shopId).eq("is_active", true).order("name");
  const { data, error } = await query;
  if (error) throw new Error(`Unable to load ${table}.`);
  return (data ?? []) as LookupOption[];
}

export async function getProductFormOptions(): Promise<ProductFormOptions> {
  const { shopId } = await requireShopContext();
  const [categories, brands, units, suppliers] = await Promise.all([
    getLookup("categories", shopId),
    getLookup("brands", shopId),
    getLookup("units", shopId),
    getLookup("suppliers", shopId),
  ]);
  return { categories, brands, units, suppliers };
}

export async function getProductById(id: string): Promise<ProductDetail | null> {
  const { shopId } = await requireShopContext();
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("products")
    .select(`
      id,shop_id,category_id,brand_id,unit_id,name,sku,barcode,description,image_url,
      purchase_price,selling_price,mrp,tax_rate,opening_stock,current_stock,minimum_stock,
      track_stock,is_active,batch_number,expiry_date,serial_tracking,created_at,updated_at,
      category:categories(id,name),brand:brands(id,name),unit:units(id,name)
    `)
    .eq("id", id)
    .eq("shop_id", shopId)
    .maybeSingle();

  if (error) throw new Error("Unable to load product.");
  if (!data) return null;

  const { data: supplierLink, error: supplierError } = await supabase
    .from("product_suppliers")
    .select("supplier:suppliers(id,name)")
    .eq("product_id", id)
    .eq("shop_id", shopId)
    .limit(1)
    .maybeSingle();

  if (supplierError) throw new Error("Unable to load product supplier.");

  const supplier = supplierLink?.supplier && !Array.isArray(supplierLink.supplier)
    ? (supplierLink.supplier as LookupOption)
    : Array.isArray(supplierLink?.supplier)
      ? ((supplierLink.supplier[0] as LookupOption | undefined) ?? null)
      : null;

  return { ...(data as unknown as ProductListItem), supplier };
}

export async function getCategories(): Promise<CategoryRecord[]> {
  await requireShopContext();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("billnivo_category_list");
  if (error) throw new Error("Unable to load categories.");
  return (data ?? []) as CategoryRecord[];
}

export async function getBarcodeProducts(ids?: string[]) {
  const { shopId } = await requireShopContext();
  const supabase = await createClient();
  let query = supabase
    .from("products")
    .select("id,name,sku,barcode,selling_price")
    .eq("shop_id", shopId)
    .eq("is_active", true)
    .order("name");
  if (ids?.length) query = query.in("id", ids);
  const { data, error } = await query.limit(200);
  if (error) throw new Error("Unable to load barcode products.");
  return data ?? [];
}
