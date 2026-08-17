import "server-only";

import { createClient } from "@/lib/supabase/server";
import { requireInventoryContext } from "@/services/inventory/auth";
import type {
  InventoryFilterOptions,
  InventoryFilters,
  InventoryListItem,
  InventoryListResult,
  InventoryProductDetail,
  InventoryStats,
  ProductAdjustmentSearchItem,
  StockLedgerEntry,
  StockLedgerFilters,
  StockLedgerResult,
} from "@/types/inventory";

function cleanSearch(value?: string) {
  return (value ?? "").replace(/[%,]/g, " ").trim();
}

export async function getInventoryList(
  filters: InventoryFilters,
): Promise<InventoryListResult> {
  const { shopId } = await requireInventoryContext("read");
  const supabase = await createClient();
  const page = Math.max(1, filters.page ?? 1);
  const pageSize = Math.min(100, Math.max(10, filters.pageSize ?? 20));

  const { data, error } = await supabase.rpc("billnivo_inventory_list", {
    p_shop_id: shopId,
    p_search: cleanSearch(filters.query) || null,
    p_category_id: filters.categoryId || null,
    p_supplier_id: filters.supplierId || null,
    p_stock_status: filters.status ?? "all",
    p_sort: filters.sort ?? "name_asc",
    p_offset: (page - 1) * pageSize,
    p_limit: pageSize,
  });

  if (error) {
    console.error("Inventory list failed", error);
    throw new Error("Unable to load inventory.");
  }

  const products = (data ?? []) as InventoryListItem[];
  const count = Number(products[0]?.total_count ?? 0);

  return {
    products,
    count,
    page,
    pageSize,
    totalPages: Math.max(1, Math.ceil(count / pageSize)),
  };
}

export async function getInventoryStats(): Promise<InventoryStats> {
  const { shopId } = await requireInventoryContext("read");
  const supabase = await createClient();
  const { data, error } = await supabase
    .rpc("billnivo_inventory_stats", { p_shop_id: shopId })
    .single();

  if (error || !data) {
    console.error("Inventory stats failed", error);
    throw new Error("Unable to load inventory statistics.");
  }

  return data as InventoryStats;
}

export async function getInventoryFilterOptions(): Promise<InventoryFilterOptions> {
  const { shopId } = await requireInventoryContext("read");
  const supabase = await createClient();

  const [categoriesResult, suppliersResult] = await Promise.all([
    supabase
      .from("categories")
      .select("id,name")
      .eq("shop_id", shopId)
      .eq("is_active", true)
      .order("name"),
    supabase
      .from("suppliers")
      .select("id,name")
      .eq("shop_id", shopId)
      .eq("is_active", true)
      .order("name"),
  ]);

  if (categoriesResult.error || suppliersResult.error) {
    console.error(
      "Inventory filter options failed",
      categoriesResult.error ?? suppliersResult.error,
    );
    throw new Error("Unable to load inventory filters.");
  }

  return {
    categories: categoriesResult.data ?? [],
    suppliers: suppliersResult.data ?? [],
  };
}

export async function getInventoryProduct(
  productId: string,
): Promise<InventoryProductDetail | null> {
  const { shopId } = await requireInventoryContext("read");
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("products")
    .select(`
      id,name,sku,barcode,image_url,opening_stock,current_stock,minimum_stock,
      purchase_price,selling_price,track_stock,is_active,
      category:categories(name),brand:brands(name),unit:units(short_name)
    `)
    .eq("shop_id", shopId)
    .eq("id", productId)
    .maybeSingle();

  if (error) {
    console.error("Inventory product detail failed", error);
    throw new Error("Unable to load product inventory.");
  }

  if (!data) return null;

  const category = Array.isArray(data.category) ? data.category[0] : data.category;
  const brand = Array.isArray(data.brand) ? data.brand[0] : data.brand;
  const unit = Array.isArray(data.unit) ? data.unit[0] : data.unit;
  const currentStock = Number(data.current_stock ?? 0);
  const purchasePrice = Number(data.purchase_price ?? 0);
  const sellingPrice = Number(data.selling_price ?? 0);

  return {
    id: data.id,
    name: data.name,
    sku: data.sku,
    barcode: data.barcode,
    image_url: data.image_url,
    category_name: category?.name ?? null,
    brand_name: brand?.name ?? null,
    unit_name: unit?.short_name ?? null,
    opening_stock: data.opening_stock,
    current_stock: data.current_stock,
    minimum_stock: data.minimum_stock,
    purchase_price: data.purchase_price,
    selling_price: data.selling_price,
    track_stock: data.track_stock,
    is_active: data.is_active,
    stock_investment: currentStock * purchasePrice,
    potential_sales_value: currentStock * sellingPrice,
  };
}

export async function getStockLedger(
  filters: StockLedgerFilters,
): Promise<StockLedgerResult> {
  const { shopId } = await requireInventoryContext("read");
  const supabase = await createClient();
  const page = Math.max(1, filters.page ?? 1);
  const pageSize = Math.min(100, Math.max(10, filters.pageSize ?? 20));

  const { data, error } = await supabase.rpc("billnivo_stock_ledger_list", {
    p_shop_id: shopId,
    p_product_id: filters.productId || null,
    p_search: cleanSearch(filters.query) || null,
    p_transaction_type:
      filters.transactionType && filters.transactionType !== "all"
        ? filters.transactionType
        : null,
    p_offset: (page - 1) * pageSize,
    p_limit: pageSize,
  });

  if (error) {
    console.error("Stock ledger failed", error);
    throw new Error("Unable to load stock ledger.");
  }

  const entries = (data ?? []) as StockLedgerEntry[];
  const count = Number(entries[0]?.total_count ?? 0);

  return {
    entries,
    count,
    page,
    pageSize,
    totalPages: Math.max(1, Math.ceil(count / pageSize)),
  };
}

export async function searchAdjustmentProducts(
  query: string,
): Promise<ProductAdjustmentSearchItem[]> {
  const { shopId } = await requireInventoryContext("adjust");
  const supabase = await createClient();
  const search = cleanSearch(query);

  let request = supabase
    .from("products")
    .select("id,name,sku,barcode,current_stock,minimum_stock,unit:units(short_name)")
    .eq("shop_id", shopId)
    .eq("is_active", true)
    .eq("track_stock", true)
    .order("name")
    .limit(20);

  if (search) {
    request = request.or(
      `name.ilike.%${search}%,sku.ilike.%${search}%,barcode.ilike.%${search}%`,
    );
  }

  const { data, error } = await request;

  if (error) {
    console.error("Adjustment product search failed", error);
    throw new Error("Unable to search products.");
  }

  return (data ?? []).map((item) => {
    const unit = Array.isArray(item.unit) ? item.unit[0] : item.unit;
    return {
      id: item.id,
      name: item.name,
      sku: item.sku,
      barcode: item.barcode,
      current_stock: item.current_stock,
      minimum_stock: item.minimum_stock,
      unit_name: unit?.short_name ?? null,
    };
  });
}

export async function getInventoryExportRows(filters: InventoryFilters) {
  const { shopId } = await requireInventoryContext("read");
  const supabase = await createClient();

  const { data, error } = await supabase.rpc("billnivo_inventory_list", {
    p_shop_id: shopId,
    p_search: cleanSearch(filters.query) || null,
    p_category_id: filters.categoryId || null,
    p_supplier_id: filters.supplierId || null,
    p_stock_status: filters.status ?? "all",
    p_sort: filters.sort ?? "name_asc",
    p_offset: 0,
    p_limit: 5000,
  });

  if (error) {
    console.error("Inventory export failed", error);
    throw new Error("Unable to export inventory.");
  }

  return (data ?? []) as InventoryListItem[];
}
