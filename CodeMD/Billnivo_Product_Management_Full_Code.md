# Billnivo — Product Management — Full Next.js + Supabase Implementation

## 1. Analyze the uploaded UI

The supplied reference shows four Product Management states: a light-theme product list, a light-theme Add Product drawer, a dark-theme Edit Product flow with delete confirmation, and a dark-theme Categories + Barcode Printing screen. The visual system uses the existing Billnivo shell, purple primary actions, compact KPI cards, database tables, rounded panels, status chips, right-side forms, and responsive light/dark styling.

This implementation preserves the existing Billnivo App Router/layout/theme/Supabase utilities and updates only Product Management plus the Products sidebar route.

## 2. Module and features

Implemented: Product List, Add/Edit/View, safe Delete/Archive, product image, SKU/barcode/category/brand/unit/pricing/GST/profit calculations, opening/current/minimum stock, stock investment/status, supplier selection, description, optional batch/expiry/serial tracking, category CRUD/archive, barcode preview/printing, bulk barcode selection, CSV import/export, server-side search/filter/sort/pagination, duplicate validation, loading/empty/error/success states, tenant isolation and role authorization.

## 3. Existing Supabase tables required

The implementation uses the existing `shops`, `branches`, `shop_users`, `categories`, `brands`, `units`, `products`, `suppliers`, `purchase_items`, `invoice_items`, and `stock_ledger` tables. It does not create a duplicate stock table.

## 4. Database relationships

```text
Supabase Auth user
      ↓
shop_users
      ↓ shop_id / branch_id / role
products ── category_id ──> categories
         ├─ brand_id ─────> brands
         ├─ unit_id ──────> units
         └─ product_suppliers ──> suppliers

products.current_stock
      ↕
stock_ledger

products <── purchase_items
products <── invoice_items
```

`product_suppliers` is added because the supplied base schema has no `supplier_id` on `products`; it is a normalized relationship, not a duplicate product table.

## 5. Complete file/folder structure

```text
src/
├── app/products/
│   ├── page.tsx
│   ├── loading.tsx
│   ├── error.tsx
│   ├── add/page.tsx
│   ├── [id]/page.tsx
│   ├── [id]/edit/page.tsx
│   ├── categories/page.tsx
│   ├── barcodes/page.tsx
│   └── export/route.ts
├── components/products/
│   ├── product-ui.tsx
│   ├── product-filters.tsx
│   ├── product-table.tsx
│   ├── product-form.tsx
│   ├── categories-manager.tsx
│   ├── barcode-printer.tsx
│   └── import-products-button.tsx
├── services/products/
│   ├── auth.ts
│   ├── queries.ts
│   └── mutations.ts
├── types/product.ts
├── validations/product.ts
└── components/layout/sidebar.tsx

supabase/migrations/
└── 20260811_product_management.sql
```

## 6. Required npm packages

The existing Billnivo `package.json` already contains the required packages, including Next.js, React, TypeScript, Tailwind CSS, Supabase, Lucide React and `react-barcode`. No new npm package is required.

## 7. Installation commands

No package installation is required for this module.

## 8. Environment variables

```env
NEXT_PUBLIC_SUPABASE_URL=...
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=...
```

No service-role key is used by Product Management.

## 9. Complete code file-by-file

The files below are complete and can be copied directly to the shown paths.

File: src/types/product.ts

```ts
export type StockFilter = "all" | "in_stock" | "low_stock" | "out_of_stock";
export type ActiveFilter = "all" | "active" | "inactive";

export type ProductSort =
  | "newest"
  | "oldest"
  | "name_asc"
  | "name_desc"
  | "price_asc"
  | "price_desc"
  | "stock_asc"
  | "stock_desc";

export interface LookupOption {
  id: string;
  name: string;
}

export interface ProductRecord {
  id: string;
  shop_id: string;
  category_id: string | null;
  brand_id: string | null;
  unit_id: string | null;
  name: string;
  sku: string | null;
  barcode: string | null;
  description: string | null;
  image_url: string | null;
  purchase_price: number;
  selling_price: number;
  mrp: number | null;
  tax_rate: number;
  opening_stock: number;
  current_stock: number;
  minimum_stock: number;
  track_stock: boolean;
  is_active: boolean;
  batch_number: string | null;
  expiry_date: string | null;
  serial_tracking: boolean;
  created_at: string;
  updated_at: string;
}

export interface ProductListItem extends ProductRecord {
  category: LookupOption | null;
  brand: LookupOption | null;
  unit: LookupOption | null;
}

export interface ProductDetail extends ProductListItem {
  supplier: LookupOption | null;
}

export interface ProductFormValues {
  name: string;
  sku: string;
  barcode: string;
  category_id: string;
  brand_id: string;
  unit_id: string;
  supplier_id: string;
  description: string;
  purchase_price: string;
  selling_price: string;
  mrp: string;
  tax_rate: string;
  opening_stock: string;
  minimum_stock: string;
  track_stock: boolean;
  is_active: boolean;
  batch_number: string;
  expiry_date: string;
  serial_tracking: boolean;
}

export interface ProductFormOptions {
  categories: LookupOption[];
  brands: LookupOption[];
  units: LookupOption[];
  suppliers: LookupOption[];
}

export interface ProductFilters {
  query?: string;
  category?: string;
  brand?: string;
  stock?: StockFilter;
  active?: ActiveFilter;
  sort?: ProductSort;
  page?: number;
  pageSize?: number;
}

export interface ProductListResult {
  products: ProductListItem[];
  count: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface ProductStats {
  totalProducts: number;
  inventoryValue: number;
  lowStock: number;
  outOfStock: number;
}

export interface ActionResult {
  ok: boolean;
  message: string;
  fieldErrors?: Record<string, string>;
  id?: string;
}

export interface CategoryRecord {
  id: string;
  shop_id: string;
  name: string;
  description: string | null;
  is_active: boolean;
  created_at?: string;
  product_count?: number;
}

```

File: src/validations/product.ts

```ts
import type { ProductFormValues } from "@/types/product";

export interface ParsedProductInput {
  name: string;
  sku: string | null;
  barcode: string | null;
  category_id: string | null;
  brand_id: string | null;
  unit_id: string | null;
  supplier_id: string | null;
  description: string | null;
  purchase_price: number;
  selling_price: number;
  mrp: number | null;
  tax_rate: number;
  opening_stock: number;
  minimum_stock: number;
  track_stock: boolean;
  is_active: boolean;
  batch_number: string | null;
  expiry_date: string | null;
  serial_tracking: boolean;
}

function optionalId(value: string) {
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function optionalText(value: string) {
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function toNumber(value: string, fallback = 0) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export function validateProduct(values: ProductFormValues): {
  data?: ParsedProductInput;
  errors: Record<string, string>;
} {
  const errors: Record<string, string> = {};

  const name = values.name.trim();
  const purchasePrice = toNumber(values.purchase_price);
  const sellingPrice = toNumber(values.selling_price);
  const mrp = values.mrp.trim() === "" ? null : toNumber(values.mrp);
  const taxRate = toNumber(values.tax_rate);
  const openingStock = toNumber(values.opening_stock);
  const minimumStock = toNumber(values.minimum_stock);

  if (!name) errors.name = "Product name is required";
  if (purchasePrice < 0) errors.purchase_price = "Purchase price cannot be negative";
  if (sellingPrice <= 0) errors.selling_price = "Selling price must be greater than zero";
  if (mrp !== null && mrp < 0) errors.mrp = "MRP cannot be negative";
  if (mrp !== null && mrp > 0 && mrp < sellingPrice) errors.mrp = "MRP cannot be lower than selling price";
  if (taxRate < 0 || taxRate > 100) errors.tax_rate = "Tax / GST must be between 0 and 100";
  if (openingStock < 0) errors.opening_stock = "Opening stock cannot be negative";
  if (minimumStock < 0) errors.minimum_stock = "Minimum stock cannot be negative";
  if (values.expiry_date && Number.isNaN(Date.parse(values.expiry_date))) {
    errors.expiry_date = "Enter a valid expiry date";
  }

  if (Object.keys(errors).length > 0) return { errors };

  return {
    errors,
    data: {
      name,
      sku: optionalText(values.sku),
      barcode: optionalText(values.barcode),
      category_id: optionalId(values.category_id),
      brand_id: optionalId(values.brand_id),
      unit_id: optionalId(values.unit_id),
      supplier_id: optionalId(values.supplier_id),
      description: optionalText(values.description),
      purchase_price: purchasePrice,
      selling_price: sellingPrice,
      mrp,
      tax_rate: taxRate,
      opening_stock: openingStock,
      minimum_stock: minimumStock,
      track_stock: values.track_stock,
      is_active: values.is_active,
      batch_number: optionalText(values.batch_number),
      expiry_date: optionalText(values.expiry_date),
      serial_tracking: values.serial_tracking,
    },
  };
}

export function productFormDataToValues(formData: FormData): ProductFormValues {
  return {
    name: String(formData.get("name") ?? ""),
    sku: String(formData.get("sku") ?? ""),
    barcode: String(formData.get("barcode") ?? ""),
    category_id: String(formData.get("category_id") ?? ""),
    brand_id: String(formData.get("brand_id") ?? ""),
    unit_id: String(formData.get("unit_id") ?? ""),
    supplier_id: String(formData.get("supplier_id") ?? ""),
    description: String(formData.get("description") ?? ""),
    purchase_price: String(formData.get("purchase_price") ?? "0"),
    selling_price: String(formData.get("selling_price") ?? "0"),
    mrp: String(formData.get("mrp") ?? ""),
    tax_rate: String(formData.get("tax_rate") ?? "0"),
    opening_stock: String(formData.get("opening_stock") ?? "0"),
    minimum_stock: String(formData.get("minimum_stock") ?? "0"),
    track_stock: formData.get("track_stock") === "on",
    is_active: formData.get("is_active") !== "false",
    batch_number: String(formData.get("batch_number") ?? ""),
    expiry_date: String(formData.get("expiry_date") ?? ""),
    serial_tracking: formData.get("serial_tracking") === "on",
  };
}

```

File: src/services/products/auth.ts

```ts
import "server-only";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export type BillnivoRole = "owner" | "admin" | "manager" | "cashier" | "inventory" | "accountant";

export interface ShopContext {
  userId: string;
  shopId: string;
  branchId: string | null;
  role: BillnivoRole;
}

export async function requireShopContext(): Promise<ShopContext> {
  const supabase = await createClient();
  const { data: { user }, error: userError } = await supabase.auth.getUser();

  if (userError || !user) redirect("/login");

  const { data: membership, error } = await supabase
    .from("shop_users")
    .select("shop_id,branch_id,role,is_active")
    .eq("user_id", user.id)
    .eq("is_active", true)
    .limit(1)
    .maybeSingle();

  if (error) throw new Error("Unable to verify your shop access.");
  if (!membership?.shop_id) throw new Error("No active Billnivo shop is assigned to this account.");

  return {
    userId: user.id,
    shopId: membership.shop_id,
    branchId: membership.branch_id ?? null,
    role: membership.role as BillnivoRole,
  };
}

export async function requireProductManager(): Promise<ShopContext> {
  const context = await requireShopContext();
  if (!["owner", "admin", "manager", "inventory"].includes(context.role)) {
    throw new Error("You do not have permission to manage products.");
  }
  return context;
}

```

File: src/services/products/queries.ts

```ts
import "server-only";

import { createClient } from "@/lib/supabase/server";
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

  if (error) throw new Error("Unable to load products.");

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
  await requireShopContext();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("billnivo_product_stats");
  if (error) throw new Error("Unable to load product statistics.");
  const payload = (data ?? {}) as Record<string, unknown>;
  return {
    totalProducts: Number(payload.total_products ?? 0),
    inventoryValue: Number(payload.inventory_value ?? 0),
    lowStock: Number(payload.low_stock ?? 0),
    outOfStock: Number(payload.out_of_stock ?? 0),
  };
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

```

File: src/services/products/mutations.ts

```ts
"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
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
  return message || "Unable to save product. Please try again.";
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
    const { error } = await supabase.from("categories").insert({
      shop_id: shopId,
      name: trimmedName,
      description: description.trim() || null,
      is_active: true,
    });
    if (error) return { ok: false, message: error.code === "23505" ? "Category already exists" : friendlyError(error.message) };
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
    const { error } = await supabase
      .from("categories")
      .update({ name: name.trim(), description: description.trim() || null, is_active: isActive })
      .eq("id", id)
      .eq("shop_id", shopId);
    if (error) return { ok: false, message: error.code === "23505" ? "Category already exists" : friendlyError(error.message) };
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

```

File: src/components/products/product-ui.tsx

```tsx
"use client";

import type {
  ButtonHTMLAttributes,
  InputHTMLAttributes,
  ReactNode,
  SelectHTMLAttributes,
  TextareaHTMLAttributes,
} from "react";
import {
  AlertTriangle,
  Check,
  LoaderCircle,
  PackageOpen,
  X,
} from "lucide-react";
import { useEffect, useState } from "react";

function classes(...items: Array<string | false | null | undefined>) {
  return items.filter(Boolean).join(" ");
}

export function ProductButton({
  variant = "primary",
  loading,
  className,
  children,
  disabled,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "ghost" | "danger";
  loading?: boolean;
}) {
  const variants = {
    primary:
      "bg-gradient-to-r from-indigo-600 to-violet-600 text-white hover:from-indigo-700 hover:to-violet-700",
    secondary:
      "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800",
    ghost:
      "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800",
    danger: "bg-red-600 text-white hover:bg-red-700",
  };

  return (
    <button
      {...props}
      disabled={disabled || loading}
      className={classes(
        "inline-flex h-9 items-center justify-center gap-2 rounded-md px-3 text-xs font-medium shadow-sm transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 disabled:pointer-events-none disabled:opacity-50",
        variants[variant],
        className,
      )}
    >
      {loading && <LoaderCircle className="size-4 animate-spin" />}
      {children}
    </button>
  );
}

export function ProductInput({
  className,
  ...props
}: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      {...props}
      className={classes(
        "h-9 w-full rounded-md border border-slate-200 bg-white px-3 text-xs text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/10 dark:border-slate-700 dark:bg-slate-950/50 dark:text-slate-100",
        className,
      )}
    />
  );
}

export function ProductSelect({
  className,
  children,
  ...props
}: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      {...props}
      className={classes(
        "h-9 w-full rounded-md border border-slate-200 bg-white px-3 text-xs text-slate-800 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/10 dark:border-slate-700 dark:bg-slate-950/50 dark:text-slate-100",
        className,
      )}
    >
      {children}
    </select>
  );
}

export function ProductTextarea({
  className,
  ...props
}: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      {...props}
      className={classes(
        "min-h-20 w-full resize-y rounded-md border border-slate-200 bg-white p-3 text-xs text-slate-800 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/10 dark:border-slate-700 dark:bg-slate-950/50 dark:text-slate-100",
        className,
      )}
    />
  );
}

export function ProductField({
  label,
  required,
  error,
  children,
}: {
  label: string;
  required?: boolean;
  error?: string;
  children: ReactNode;
}) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-[11px] font-medium text-slate-600 dark:text-slate-300">
        {label}
        {required && <span className="ml-0.5 text-red-500">*</span>}
      </span>

      {children}

      {error && (
        <span className="mt-1 block text-[10px] text-red-500">
          {error}
        </span>
      )}
    </label>
  );
}

export function ProductCard({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={classes(
        "rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#0b1d2b]",
        className,
      )}
    >
      {children}
    </div>
  );
}

export function StockBadge({
  stock,
  minimum,
  trackStock,
}: {
  stock: number;
  minimum: number;
  trackStock: boolean;
}) {
  if (!trackStock) {
    return (
      <span className="rounded-full bg-slate-100 px-2 py-1 text-[10px] font-medium text-slate-500 dark:bg-slate-800">
        Not tracked
      </span>
    );
  }

  if (stock <= 0) {
    return (
      <span className="rounded-full bg-red-50 px-2 py-1 text-[10px] font-medium text-red-600 dark:bg-red-500/10 dark:text-red-400">
        Out of Stock
      </span>
    );
  }

  if (stock <= minimum) {
    return (
      <span className="rounded-full bg-orange-50 px-2 py-1 text-[10px] font-medium text-orange-600 dark:bg-orange-500/10 dark:text-orange-400">
        Low Stock
      </span>
    );
  }

  return (
    <span className="rounded-full bg-emerald-50 px-2 py-1 text-[10px] font-medium text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-400">
      In Stock
    </span>
  );
}

export function ProductToast({
  message,
  type = "success",
  onClose,
}: {
  message: string;
  type?: "success" | "error";
  onClose?: () => void;
}) {
  useEffect(() => {
    if (!onClose) return;

    const timeout = window.setTimeout(onClose, 3500);
    return () => window.clearTimeout(timeout);
  }, [onClose]);

  return (
    <div className="fixed bottom-5 left-1/2 z-[100] flex min-w-[280px] -translate-x-1/2 items-center gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs shadow-2xl dark:border-slate-700 dark:bg-slate-900">
      <div
        className={classes(
          "grid size-6 place-items-center rounded-full",
          type === "success"
            ? "bg-emerald-500 text-white"
            : "bg-red-500 text-white",
        )}
      >
        {type === "success" ? (
          <Check className="size-3.5" />
        ) : (
          <AlertTriangle className="size-3.5" />
        )}
      </div>

      <span className="flex-1">{message}</span>

      {onClose && (
        <button onClick={onClose}>
          <X className="size-4 text-slate-400" />
        </button>
      )}
    </div>
  );
}

export function ConfirmProductDialog({
  open,
  productName,
  loading,
  onCancel,
  onConfirm,
}: {
  open: boolean;
  productName: string;
  loading: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[90] grid place-items-center bg-slate-950/55 p-4 backdrop-blur-sm">
      <div className="w-full max-w-sm rounded-xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-700 dark:bg-[#101e2a]">
        <div className="mx-auto grid size-11 place-items-center rounded-full bg-orange-100 text-orange-600 dark:bg-orange-500/10">
          <AlertTriangle className="size-5" />
        </div>

        <h2 className="mt-4 text-center text-base font-semibold">
          Delete Product?
        </h2>

        <p className="mt-2 text-center text-xs leading-5 text-slate-500 dark:text-slate-400">
          Are you sure you want to delete &quot;{productName}&quot;?
          Products used by transactions are archived instead so historical
          records remain intact.
        </p>

        <div className="mt-5 grid grid-cols-2 gap-2">
          <ProductButton
            variant="secondary"
            onClick={onCancel}
            disabled={loading}
          >
            Cancel
          </ProductButton>

          <ProductButton
            variant="danger"
            onClick={onConfirm}
            loading={loading}
          >
            Delete
          </ProductButton>
        </div>
      </div>
    </div>
  );
}

export function ProductEmptyState() {
  return (
    <div className="grid min-h-72 place-items-center p-8 text-center">
      <div>
        <div className="mx-auto grid size-14 place-items-center rounded-full bg-indigo-50 text-indigo-600 dark:bg-indigo-500/10">
          <PackageOpen className="size-6" />
        </div>

        <h3 className="mt-4 text-sm font-semibold">No products found</h3>

        <p className="mt-1 text-xs text-slate-500">
          Add your first product to start managing inventory.
        </p>

        <a
          href="/products/add"
          className="mt-4 inline-flex h-9 items-center rounded-md bg-indigo-600 px-4 text-xs font-medium text-white"
        >
          Add Product
        </a>
      </div>
    </div>
  );
}

export function ProductSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <div className="space-y-3 p-4">
      {Array.from({ length: rows }).map((_, index) => (
        <div
          key={index}
          className="h-11 animate-pulse rounded-lg bg-slate-100 dark:bg-slate-800"
        />
      ))}
    </div>
  );
}

export function useProductToast() {
  const [toast, setToast] = useState<{
    message: string;
    type: "success" | "error";
  } | null>(null);

  return {
    toast,
    success(message: string) {
      setToast({ message, type: "success" });
    },
    error(message: string) {
      setToast({ message, type: "error" });
    },
    clear() {
      setToast(null);
    },
  };
}
```

File: src/components/products/product-filters.tsx

```tsx
"use client";

import { Filter, Search } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import type { LookupOption } from "@/types/product";
import {
  ProductInput,
  ProductSelect,
} from "@/components/products/product-ui";

export function ProductFilters({
  categories,
  brands,
}: {
  categories: LookupOption[];
  brands: LookupOption[];
}) {
  const pathname = usePathname();
  const router = useRouter();
  const params = useSearchParams();

  const [query, setQuery] = useState(params.get("query") ?? "");

  function update(key: string, value: string) {
    const next = new URLSearchParams(params.toString());

    if (value && value !== "all") {
      next.set(key, value);
    } else {
      next.delete(key);
    }

    next.delete("page");

    router.replace(`${pathname}?${next.toString()}`, {
      scroll: false,
    });
  }

  useEffect(() => {
    const timeout = window.setTimeout(() => {
      if (query !== (params.get("query") ?? "")) {
        update("query", query);
      }
    }, 350);

    return () => window.clearTimeout(timeout);
    // params intentionally omitted to avoid resetting debounce on navigation.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query]);

  return (
    <div className="grid gap-2 border-b border-slate-200 p-3 dark:border-slate-800 sm:grid-cols-2 xl:grid-cols-[minmax(220px,1fr)_160px_160px_150px_140px_140px_auto]">
      <div className="relative">
        <Search className="absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-slate-400" />
        <ProductInput
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search name, SKU or barcode..."
          className="pl-9"
        />
      </div>

      <ProductSelect
        value={params.get("category") ?? "all"}
        onChange={(event) => update("category", event.target.value)}
      >
        <option value="all">All Categories</option>
        {categories.map((category) => (
          <option key={category.id} value={category.id}>
            {category.name}
          </option>
        ))}
      </ProductSelect>

      <ProductSelect
        value={params.get("brand") ?? "all"}
        onChange={(event) => update("brand", event.target.value)}
      >
        <option value="all">All Brands</option>
        {brands.map((brand) => (
          <option key={brand.id} value={brand.id}>
            {brand.name}
          </option>
        ))}
      </ProductSelect>

      <ProductSelect
        value={params.get("stock") ?? "all"}
        onChange={(event) => update("stock", event.target.value)}
      >
        <option value="all">All Stock Status</option>
        <option value="in_stock">In Stock</option>
        <option value="low_stock">Low Stock</option>
        <option value="out_of_stock">Out of Stock</option>
      </ProductSelect>

      <ProductSelect
        value={params.get("active") ?? "all"}
        onChange={(event) => update("active", event.target.value)}
      >
        <option value="all">All Status</option>
        <option value="active">Active</option>
        <option value="inactive">Inactive</option>
      </ProductSelect>

      <ProductSelect
        value={params.get("sort") ?? "newest"}
        onChange={(event) => update("sort", event.target.value)}
      >
        <option value="newest">Newest</option>
        <option value="oldest">Oldest</option>
        <option value="name_asc">Name A-Z</option>
        <option value="name_desc">Name Z-A</option>
        <option value="price_asc">Price Low-High</option>
        <option value="price_desc">Price High-Low</option>
        <option value="stock_asc">Stock Low-High</option>
        <option value="stock_desc">Stock High-Low</option>
      </ProductSelect>

      <div className="flex h-9 items-center justify-center gap-2 rounded-md border border-slate-200 px-3 text-xs text-slate-500 dark:border-slate-700">
        <Filter className="size-3.5" />
        Filter
      </div>
    </div>
  );
}
```

File: src/components/products/product-table.tsx

```tsx
"use client";

import {
  Archive,
  Barcode,
  Eye,
  MoreVertical,
  Pencil,
  Trash2,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import {
  deleteProductAction,
  setProductActiveAction,
} from "@/services/products/mutations";
import type { ProductListItem } from "@/types/product";
import {
  ConfirmProductDialog,
  ProductEmptyState,
  ProductToast,
  StockBadge,
  useProductToast,
} from "@/components/products/product-ui";

function money(value: number) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(value);
}

export function ProductTable({
  products,
}: {
  products: ProductListItem[];
}) {
  const router = useRouter();
  const [selected, setSelected] = useState<string[]>([]);
  const [menuId, setMenuId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] =
    useState<ProductListItem | null>(null);
  const [pending, startTransition] = useTransition();
  const notification = useProductToast();

  const allSelected = useMemo(
    () => products.length > 0 && selected.length === products.length,
    [products, selected],
  );

  function toggleAll() {
    setSelected(allSelected ? [] : products.map((product) => product.id));
  }

  function toggleOne(id: string) {
    setSelected((current) =>
      current.includes(id)
        ? current.filter((value) => value !== id)
        : [...current, id],
    );
  }

  function archive(product: ProductListItem) {
    startTransition(async () => {
      const result = await setProductActiveAction(
        product.id,
        !product.is_active,
      );

      if (result.ok) {
        notification.success(result.message);
        router.refresh();
      } else {
        notification.error(result.message);
      }

      setMenuId(null);
    });
  }

  function remove() {
    if (!deleteTarget) return;

    startTransition(async () => {
      const result = await deleteProductAction(deleteTarget.id);

      if (result.ok) {
        notification.success(result.message);
        router.refresh();
      } else {
        notification.error(result.message);
      }

      setDeleteTarget(null);
      setMenuId(null);
    });
  }

  if (!products.length) {
    return <ProductEmptyState />;
  }

  return (
    <>
      {selected.length > 0 && (
        <div className="flex flex-wrap items-center gap-3 border-b border-indigo-100 bg-indigo-50 px-4 py-2 text-xs dark:border-indigo-500/20 dark:bg-indigo-500/10">
          <strong>{selected.length} selected</strong>

          <Link
            href={`/products/barcodes?ids=${encodeURIComponent(
              selected.join(","),
            )}`}
            className="ml-auto inline-flex items-center gap-1.5 font-medium text-indigo-600 dark:text-indigo-300"
          >
            <Barcode className="size-3.5" />
            Print selected barcodes
          </Link>
        </div>
      )}

      <div className="overflow-x-auto">
        <table className="w-full min-w-[1060px] border-collapse text-left">
          <thead>
            <tr className="border-b border-slate-200 dark:border-slate-800">
              <th className="w-10 px-3 py-3">
                <input
                  type="checkbox"
                  checked={allSelected}
                  onChange={toggleAll}
                  className="accent-indigo-600"
                  aria-label="Select all products"
                />
              </th>
              {[
                "Product",
                "SKU",
                "Barcode",
                "Category",
                "Brand",
                "Purchase Price",
                "Selling Price",
                "Current Stock",
                "Stock Value",
                "Status",
                "Actions",
              ].map((heading) => (
                <th
                  key={heading}
                  className="whitespace-nowrap px-3 py-3 text-[10px] font-semibold text-slate-500"
                >
                  {heading}
                </th>
              ))}
            </tr>
          </thead>

          <tbody>
            {products.map((product) => {
              const stockValue =
                Number(product.current_stock) *
                Number(product.purchase_price);

              return (
                <tr
                  key={product.id}
                  className="border-b border-slate-100 text-[11px] last:border-none hover:bg-slate-50/70 dark:border-slate-800 dark:hover:bg-slate-800/30"
                >
                  <td className="px-3 py-2.5">
                    <input
                      type="checkbox"
                      checked={selected.includes(product.id)}
                      onChange={() => toggleOne(product.id)}
                      className="accent-indigo-600"
                      aria-label={`Select ${product.name}`}
                    />
                  </td>

                  <td className="px-3 py-2.5">
                    <div className="flex min-w-[190px] items-center gap-2.5">
                      <div className="relative grid size-9 shrink-0 place-items-center overflow-hidden rounded-lg bg-slate-100 dark:bg-slate-800">
                        {product.image_url ? (
                          <Image
                            src={product.image_url}
                            alt={product.name}
                            fill
                            sizes="36px"
                            className="object-cover"
                            unoptimized
                          />
                        ) : (
                          <span className="text-xs font-bold text-indigo-500">
                            {product.name.charAt(0).toUpperCase()}
                          </span>
                        )}
                      </div>

                      <div className="min-w-0">
                        <Link
                          href={`/products/${product.id}`}
                          className="block max-w-[180px] truncate font-medium text-slate-800 hover:text-indigo-600 dark:text-slate-100"
                        >
                          {product.name}
                        </Link>

                        {!product.is_active && (
                          <span className="text-[9px] text-slate-400">
                            Inactive
                          </span>
                        )}
                      </div>
                    </div>
                  </td>

                  <td className="whitespace-nowrap px-3 py-2.5 text-slate-500">
                    {product.sku || "—"}
                  </td>

                  <td className="whitespace-nowrap px-3 py-2.5 text-slate-500">
                    {product.barcode || "—"}
                  </td>

                  <td className="whitespace-nowrap px-3 py-2.5 text-slate-500">
                    {product.category?.name || "—"}
                  </td>

                  <td className="whitespace-nowrap px-3 py-2.5 text-slate-500">
                    {product.brand?.name || "—"}
                  </td>

                  <td className="whitespace-nowrap px-3 py-2.5">
                    {money(Number(product.purchase_price))}
                  </td>

                  <td className="whitespace-nowrap px-3 py-2.5">
                    {money(Number(product.selling_price))}
                  </td>

                  <td className="whitespace-nowrap px-3 py-2.5">
                    {product.current_stock} {product.unit?.name ?? ""}
                  </td>

                  <td className="whitespace-nowrap px-3 py-2.5">
                    {money(stockValue)}
                  </td>

                  <td className="px-3 py-2.5">
                    <StockBadge
                      stock={Number(product.current_stock)}
                      minimum={Number(product.minimum_stock)}
                      trackStock={product.track_stock}
                    />
                  </td>

                  <td className="relative px-3 py-2.5">
                    <button
                      type="button"
                      onClick={() =>
                        setMenuId(menuId === product.id ? null : product.id)
                      }
                      className="grid size-8 place-items-center rounded-md border border-slate-200 text-slate-500 hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
                    >
                      <MoreVertical className="size-3.5" />
                    </button>

                    {menuId === product.id && (
                      <div className="absolute right-10 top-8 z-30 w-44 rounded-lg border border-slate-200 bg-white p-1 shadow-xl dark:border-slate-700 dark:bg-slate-900">
                        <Link
                          href={`/products/${product.id}`}
                          className="flex items-center gap-2 rounded-md px-3 py-2 text-xs hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          <Eye className="size-3.5" />
                          View
                        </Link>

                        <Link
                          href={`/products/${product.id}/edit`}
                          className="flex items-center gap-2 rounded-md px-3 py-2 text-xs hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          <Pencil className="size-3.5" />
                          Edit
                        </Link>

                        <button
                          type="button"
                          disabled={pending}
                          onClick={() => archive(product)}
                          className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-xs hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          <Archive className="size-3.5" />
                          {product.is_active ? "Archive" : "Activate"}
                        </button>

                        <button
                          type="button"
                          disabled={pending}
                          onClick={() => setDeleteTarget(product)}
                          className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-xs text-red-600 hover:bg-red-50 dark:hover:bg-red-500/10"
                        >
                          <Trash2 className="size-3.5" />
                          Delete
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <ConfirmProductDialog
        open={Boolean(deleteTarget)}
        productName={deleteTarget?.name ?? ""}
        loading={pending}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={remove}
      />

      {notification.toast && (
        <ProductToast
          {...notification.toast}
          onClose={notification.clear}
        />
      )}
    </>
  );
}
```

File: src/components/products/product-form.tsx

```tsx
"use client";

import {
  BadgeIndianRupee,
  Boxes,
  ImagePlus,
  Package,
  Save,
  X,
} from "lucide-react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import {
  ChangeEvent,
  FormEvent,
  useMemo,
  useRef,
  useState,
} from "react";
import type {
  ActionResult,
  ProductDetail,
  ProductFormOptions,
  ProductFormValues,
} from "@/types/product";
import {
  ProductButton,
  ProductField,
  ProductInput,
  ProductSelect,
  ProductTextarea,
  ProductToast,
  useProductToast,
} from "@/components/products/product-ui";

interface ProductFormProps {
  mode: "add" | "edit";
  options: ProductFormOptions;
  product?: ProductDetail;
  action: (formData: FormData) => Promise<ActionResult>;
}

function initialValues(product?: ProductDetail): ProductFormValues {
  return {
    name: product?.name ?? "",
    sku: product?.sku ?? "",
    barcode: product?.barcode ?? "",
    category_id: product?.category_id ?? "",
    brand_id: product?.brand_id ?? "",
    unit_id: product?.unit_id ?? "",
    supplier_id: product?.supplier?.id ?? "",
    description: product?.description ?? "",
    purchase_price: String(product?.purchase_price ?? "0"),
    selling_price: String(product?.selling_price ?? "0"),
    mrp: product?.mrp === null || product?.mrp === undefined
      ? ""
      : String(product.mrp),
    tax_rate: String(product?.tax_rate ?? "0"),
    opening_stock: String(product?.opening_stock ?? "0"),
    minimum_stock: String(product?.minimum_stock ?? "0"),
    track_stock: product?.track_stock ?? true,
    is_active: product?.is_active ?? true,
    batch_number: product?.batch_number ?? "",
    expiry_date: product?.expiry_date ?? "",
    serial_tracking: product?.serial_tracking ?? false,
  };
}

export function ProductForm({
  mode,
  options,
  product,
  action,
}: ProductFormProps) {
  const router = useRouter();
  const [values, setValues] = useState(() => initialValues(product));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [image, setImage] = useState<File | null>(null);
  const [preview, setPreview] = useState(product?.image_url ?? "");
  const imageRef = useRef<HTMLInputElement>(null);
  const notification = useProductToast();

  const purchasePrice = Number(values.purchase_price || 0);
  const sellingPrice = Number(values.selling_price || 0);
  const openingStock = Number(values.opening_stock || 0);

  const profit = sellingPrice - purchasePrice;
  const margin =
    sellingPrice > 0 ? (profit / sellingPrice) * 100 : 0;

  const stockInvestment = purchasePrice * openingStock;

  const currency = useMemo(
    () =>
      new Intl.NumberFormat("en-IN", {
        style: "currency",
        currency: "INR",
        maximumFractionDigits: 2,
      }),
    [],
  );

  function setField<K extends keyof ProductFormValues>(
    key: K,
    value: ProductFormValues[K],
  ) {
    setValues((current) => ({
      ...current,
      [key]: value,
    }));

    setErrors((current) => ({
      ...current,
      [key]: "",
    }));
  }

  function pickImage(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];

    if (!file) return;

    if (file.size > 2 * 1024 * 1024) {
      notification.error("Product image must be 2 MB or smaller");
      return;
    }

    setImage(file);

    const url = URL.createObjectURL(file);
    setPreview(url);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (submitting) return;

    const formData = new FormData();

    Object.entries(values).forEach(([key, value]) => {
      if (typeof value === "boolean") {
        if (value) {
          formData.set(key, "on");
        } else if (key === "is_active") {
          formData.set(key, "false");
        }
      } else {
        formData.set(key, value);
      }
    });

    if (image) {
      formData.set("image", image);
    }

    setSubmitting(true);
    setErrors({});

    const result = await action(formData);

    setSubmitting(false);

    if (!result.ok) {
      setErrors(result.fieldErrors ?? {});
      notification.error(result.message);
      return;
    }

    notification.success(result.message);
    router.push("/products");
    router.refresh();
  }

  return (
    <>
      <form
        onSubmit={submit}
        className="mx-auto flex w-full max-w-6xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-[#0b1d2b]"
      >
        <div className="flex items-start justify-between border-b border-slate-200 px-4 py-3 dark:border-slate-800">
          <div>
            <h1 className="text-sm font-semibold">
              {mode === "add" ? "Add Product" : "Edit Product"}
            </h1>

            {mode === "edit" && (
              <p className="mt-0.5 text-[10px] text-slate-400">
                Update product, pricing and inventory details.
              </p>
            )}
          </div>

          <button
            type="button"
            onClick={() => router.back()}
            className="grid size-7 place-items-center rounded-md hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="size-4" />
          </button>
        </div>

        <div className="grid lg:grid-cols-2">
          <div className="border-b border-slate-200 p-4 dark:border-slate-800 lg:border-b-0 lg:border-r">
            <SectionTitle number="1" title="Basic Information" />

            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <ProductField
                  label="Product Name"
                  required
                  error={errors.name}
                >
                  <ProductInput
                    value={values.name}
                    onChange={(event) =>
                      setField("name", event.target.value)
                    }
                    placeholder="Enter product name"
                  />
                </ProductField>
              </div>

              <ProductField label="SKU" error={errors.sku}>
                <ProductInput
                  value={values.sku}
                  onChange={(event) =>
                    setField("sku", event.target.value)
                  }
                  placeholder="Enter SKU"
                />
              </ProductField>

              <ProductField label="Barcode" error={errors.barcode}>
                <ProductInput
                  value={values.barcode}
                  onChange={(event) =>
                    setField("barcode", event.target.value)
                  }
                  placeholder="Scan or enter barcode"
                />
              </ProductField>

              <ProductField label="Category">
                <ProductSelect
                  value={values.category_id}
                  onChange={(event) =>
                    setField("category_id", event.target.value)
                  }
                >
                  <option value="">Select category</option>
                  {options.categories.map((category) => (
                    <option key={category.id} value={category.id}>
                      {category.name}
                    </option>
                  ))}
                </ProductSelect>
              </ProductField>

              <ProductField label="Brand">
                <ProductSelect
                  value={values.brand_id}
                  onChange={(event) =>
                    setField("brand_id", event.target.value)
                  }
                >
                  <option value="">Select brand</option>
                  {options.brands.map((brand) => (
                    <option key={brand.id} value={brand.id}>
                      {brand.name}
                    </option>
                  ))}
                </ProductSelect>
              </ProductField>

              <ProductField label="Unit">
                <ProductSelect
                  value={values.unit_id}
                  onChange={(event) =>
                    setField("unit_id", event.target.value)
                  }
                >
                  <option value="">Select unit</option>
                  {options.units.map((unit) => (
                    <option key={unit.id} value={unit.id}>
                      {unit.name}
                    </option>
                  ))}
                </ProductSelect>
              </ProductField>

              <div />

              <div className="sm:col-span-2">
                <ProductField label="Product Image">
                  <button
                    type="button"
                    onClick={() => imageRef.current?.click()}
                    className="flex min-h-28 w-full items-center justify-center rounded-lg border border-dashed border-slate-300 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-950/30"
                  >
                    {preview ? (
                      <div className="flex items-center gap-4">
                        <div className="relative size-20 overflow-hidden rounded-lg bg-white">
                          <Image
                            src={preview}
                            alt="Product preview"
                            fill
                            sizes="80px"
                            className="object-cover"
                            unoptimized
                          />
                        </div>

                        <div className="text-left">
                          <p className="text-xs font-medium">
                            Change image
                          </p>
                          <p className="mt-1 text-[10px] text-slate-400">
                            PNG, JPG up to 2MB
                          </p>
                        </div>
                      </div>
                    ) : (
                      <div className="text-center">
                        <ImagePlus className="mx-auto size-6 text-indigo-500" />
                        <p className="mt-2 text-xs font-medium">
                          Click to upload
                        </p>
                        <p className="mt-1 text-[10px] text-slate-400">
                          PNG, JPG up to 2MB
                        </p>
                      </div>
                    )}
                  </button>

                  <input
                    ref={imageRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={pickImage}
                    className="hidden"
                  />
                </ProductField>
              </div>

              <div className="sm:col-span-2">
                <ProductField label="Description">
                  <ProductTextarea
                    value={values.description}
                    onChange={(event) =>
                      setField("description", event.target.value)
                    }
                    placeholder="Enter product description..."
                  />
                </ProductField>
              </div>
            </div>
          </div>

          <div className="p-4">
            <SectionTitle number="2" title="Pricing" />

            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <ProductField
                label="Purchase Price"
                required
                error={errors.purchase_price}
              >
                <ProductInput
                  type="number"
                  min="0"
                  step="0.01"
                  value={values.purchase_price}
                  onChange={(event) =>
                    setField("purchase_price", event.target.value)
                  }
                />
              </ProductField>

              <ProductField
                label="Selling Price"
                required
                error={errors.selling_price}
              >
                <ProductInput
                  type="number"
                  min="0"
                  step="0.01"
                  value={values.selling_price}
                  onChange={(event) =>
                    setField("selling_price", event.target.value)
                  }
                />
              </ProductField>

              <ProductField label="MRP" error={errors.mrp}>
                <ProductInput
                  type="number"
                  min="0"
                  step="0.01"
                  value={values.mrp}
                  onChange={(event) =>
                    setField("mrp", event.target.value)
                  }
                />
              </ProductField>

              <ProductField label="Tax / GST" error={errors.tax_rate}>
                <ProductInput
                  type="number"
                  min="0"
                  max="100"
                  step="0.01"
                  value={values.tax_rate}
                  onChange={(event) =>
                    setField("tax_rate", event.target.value)
                  }
                />
              </ProductField>
            </div>

            <div className="mt-4 grid grid-cols-2 rounded-lg border border-slate-200 p-3 dark:border-slate-700">
              <div>
                <p className="text-[10px] text-slate-400">Profit per unit</p>
                <p
                  className={`mt-1 text-lg font-semibold ${
                    profit >= 0 ? "text-emerald-500" : "text-red-500"
                  }`}
                >
                  {currency.format(profit)}
                </p>
              </div>

              <div>
                <p className="text-[10px] text-slate-400">Margin</p>
                <p
                  className={`mt-1 text-lg font-semibold ${
                    margin >= 0 ? "text-emerald-500" : "text-red-500"
                  }`}
                >
                  {margin.toFixed(2)}%
                </p>
              </div>
            </div>

            <div className="my-5 border-t border-slate-200 dark:border-slate-800" />

            <SectionTitle number="3" title="Inventory" />

            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <ProductField
                label="Opening Stock"
                required
                error={errors.opening_stock}
              >
                <ProductInput
                  type="number"
                  min="0"
                  step="0.001"
                  value={values.opening_stock}
                  disabled={mode === "edit"}
                  onChange={(event) =>
                    setField("opening_stock", event.target.value)
                  }
                />
              </ProductField>

              <ProductField
                label="Minimum Stock / Reorder Level"
                error={errors.minimum_stock}
              >
                <ProductInput
                  type="number"
                  min="0"
                  step="0.001"
                  value={values.minimum_stock}
                  onChange={(event) =>
                    setField("minimum_stock", event.target.value)
                  }
                />
              </ProductField>
            </div>

            <label className="mt-3 flex cursor-pointer items-center gap-2 text-xs">
              <input
                type="checkbox"
                checked={values.track_stock}
                onChange={(event) =>
                  setField("track_stock", event.target.checked)
                }
                className="accent-indigo-600"
              />
              Track inventory
            </label>

            <div className="mt-4 rounded-lg border border-slate-200 p-3 dark:border-slate-700">
              <p className="text-[10px] text-slate-400">
                Stock Investment
              </p>

              <p className="mt-1 text-base font-semibold text-emerald-500">
                {currency.format(stockInvestment)}
              </p>

              <p className="mt-1 text-[9px] text-slate-400">
                Purchase Price × Opening Stock
              </p>
            </div>
          </div>
        </div>

        <div className="border-t border-slate-200 p-4 dark:border-slate-800">
          <SectionTitle number="4" title="Optional Details" />

          <div className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-4">
            <ProductField label="Supplier">
              <ProductSelect
                value={values.supplier_id}
                onChange={(event) => setField("supplier_id", event.target.value)}
              >
                <option value="">Select supplier</option>
                {options.suppliers.map((supplier) => (
                  <option key={supplier.id} value={supplier.id}>
                    {supplier.name}
                  </option>
                ))}
              </ProductSelect>
            </ProductField>

            <ProductField label="Batch" error={errors.batch_number}>
              <ProductInput
                value={values.batch_number}
                onChange={(event) => setField("batch_number", event.target.value)}
                placeholder="Enter batch no."
              />
            </ProductField>

            <ProductField label="Expiry Date" error={errors.expiry_date}>
              <ProductInput
                type="date"
                value={values.expiry_date}
                onChange={(event) => setField("expiry_date", event.target.value)}
              />
            </ProductField>

            <div className="flex flex-col justify-end gap-2 pb-2">
              <label className="flex items-center gap-2 text-xs">
                <input
                  type="checkbox"
                  checked={values.serial_tracking}
                  onChange={(event) => setField("serial_tracking", event.target.checked)}
                  className="accent-indigo-600"
                />
                Serial tracking
              </label>
              <label className="flex items-center gap-2 text-xs">
                <input
                  type="checkbox"
                  checked={values.is_active}
                  onChange={(event) => setField("is_active", event.target.checked)}
                  className="accent-indigo-600"
                />
                Product is active
              </label>
            </div>
          </div>
        </div>

        <div className="flex flex-col-reverse gap-2 border-t border-slate-200 p-4 dark:border-slate-800 sm:flex-row sm:justify-end">
          <ProductButton
            type="button"
            variant="secondary"
            onClick={() => router.back()}
            disabled={submitting}
          >
            Cancel
          </ProductButton>

          <ProductButton type="submit" loading={submitting}>
            <Save className="size-3.5" />
            {mode === "add" ? "Save Product" : "Save Changes"}
          </ProductButton>
        </div>
      </form>

      {notification.toast && (
        <ProductToast
          {...notification.toast}
          onClose={notification.clear}
        />
      )}
    </>
  );
}

function SectionTitle({
  number,
  title,
}: {
  number: string;
  title: string;
}) {
  return (
    <div className="flex items-center gap-2">
      <span className="grid size-5 place-items-center rounded bg-indigo-600 text-[10px] font-bold text-white">
        {number}
      </span>

      <h2 className="text-xs font-semibold">{title}</h2>
    </div>
  );
}
```

File: src/components/products/categories-manager.tsx

```tsx
"use client";

import {
  Check,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import type { CategoryRecord } from "@/types/product";
import {
  createCategoryAction,
  deleteCategoryAction,
  updateCategoryAction,
} from "@/services/products/mutations";
import {
  ProductButton,
  ProductInput,
  ProductToast,
  useProductToast,
} from "@/components/products/product-ui";

export function CategoriesManager({
  categories,
}: {
  categories: CategoryRecord[];
}) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<CategoryRecord | null>(null);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [pending, startTransition] = useTransition();
  const notification = useProductToast();

  const filtered = useMemo(() => {
    const search = query.trim().toLowerCase();

    if (!search) return categories;

    return categories.filter(
      (category) =>
        category.name.toLowerCase().includes(search) ||
        category.description?.toLowerCase().includes(search),
    );
  }, [categories, query]);

  function clearEditor() {
    setAdding(false);
    setEditing(null);
    setName("");
    setDescription("");
  }

  function beginAdd() {
    setEditing(null);
    setAdding(true);
    setName("");
    setDescription("");
  }

  function beginEdit(category: CategoryRecord) {
    setAdding(false);
    setEditing(category);
    setName(category.name);
    setDescription(category.description ?? "");
  }

  function save() {
    startTransition(async () => {
      const result = editing
        ? await updateCategoryAction(
            editing.id,
            name,
            description,
            editing.is_active,
          )
        : await createCategoryAction(name, description);

      if (result.ok) {
        notification.success(result.message);
        clearEditor();
        router.refresh();
      } else {
        notification.error(result.message);
      }
    });
  }

  function remove(category: CategoryRecord) {
    if (
      !window.confirm(
        `Delete category "${category.name}"? Categories currently in use will be archived.`,
      )
    ) {
      return;
    }

    startTransition(async () => {
      const result = await deleteCategoryAction(category.id);

      if (result.ok) {
        notification.success(result.message);
        router.refresh();
      } else {
        notification.error(result.message);
      }
    });
  }

  return (
    <>
      <div className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#0b1d2b]">
        <div className="flex flex-col gap-3 border-b border-slate-200 p-4 dark:border-slate-800 sm:flex-row sm:items-center">
          <div>
            <h2 className="text-sm font-semibold">Manage Categories</h2>
            <p className="mt-1 text-[10px] text-slate-400">
              Organize products into reusable categories.
            </p>
          </div>

          <ProductButton className="sm:ml-auto" onClick={beginAdd}>
            <Plus className="size-3.5" />
            Add Category
          </ProductButton>
        </div>

        {(adding || editing) && (
          <div className="grid gap-2 border-b border-indigo-100 bg-indigo-50/40 p-4 dark:border-indigo-500/20 dark:bg-indigo-500/5 sm:grid-cols-[1fr_2fr_auto]">
            <ProductInput
              placeholder="Category name"
              value={name}
              onChange={(event) => setName(event.target.value)}
            />

            <ProductInput
              placeholder="Description"
              value={description}
              onChange={(event) => setDescription(event.target.value)}
            />

            <div className="flex gap-2">
              <ProductButton loading={pending} onClick={save}>
                <Check className="size-3.5" />
                Save
              </ProductButton>

              <ProductButton
                variant="secondary"
                onClick={clearEditor}
                disabled={pending}
              >
                <X className="size-3.5" />
              </ProductButton>
            </div>
          </div>
        )}

        <div className="border-b border-slate-200 p-3 dark:border-slate-800">
          <div className="relative max-w-sm">
            <Search className="absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-slate-400" />
            <ProductInput
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search categories..."
              className="pl-9"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[620px]">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800">
                {[
                  "Category Name",
                  "Description",
                  "Product Count",
                  "Status",
                  "Edit",
                  "Delete",
                ].map((item) => (
                  <th
                    key={item}
                    className="px-4 py-3 text-left text-[10px] font-semibold text-slate-500"
                  >
                    {item}
                  </th>
                ))}
              </tr>
            </thead>

            <tbody>
              {filtered.map((category) => (
                <tr
                  key={category.id}
                  className="border-b border-slate-100 text-xs last:border-none dark:border-slate-800"
                >
                  <td className="px-4 py-3 font-medium">
                    {category.name}
                  </td>

                  <td className="px-4 py-3 text-slate-500">
                    {category.description || "—"}
                  </td>

                  <td className="px-4 py-3">
                    {category.product_count ?? 0}
                  </td>

                  <td className="px-4 py-3">
                    <span
                      className={
                        category.is_active
                          ? "rounded bg-emerald-50 px-2 py-1 text-[10px] text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-400"
                          : "rounded bg-slate-100 px-2 py-1 text-[10px] text-slate-500 dark:bg-slate-800"
                      }
                    >
                      {category.is_active ? "Active" : "Inactive"}
                    </span>
                  </td>

                  <td className="px-4 py-3">
                    <button
                      onClick={() => beginEdit(category)}
                      className="text-indigo-500"
                    >
                      <Pencil className="size-4" />
                    </button>
                  </td>

                  <td className="px-4 py-3">
                    <button
                      disabled={pending}
                      onClick={() => remove(category)}
                      className="text-red-500 disabled:opacity-50"
                    >
                      <Trash2 className="size-4" />
                    </button>
                  </td>
                </tr>
              ))}

              {!filtered.length && (
                <tr>
                  <td
                    colSpan={6}
                    className="px-4 py-12 text-center text-xs text-slate-400"
                  >
                    No categories found
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {notification.toast && (
        <ProductToast
          {...notification.toast}
          onClose={notification.clear}
        />
      )}
    </>
  );
}
```

File: src/components/products/barcode-printer.tsx

```tsx
"use client";

import Barcode from "react-barcode";
import { Printer } from "lucide-react";
import { useMemo, useState } from "react";
import {
  ProductButton,
  ProductSelect,
} from "@/components/products/product-ui";

interface BarcodeProduct {
  id: string;
  name: string;
  sku: string | null;
  barcode: string | null;
  selling_price: number;
}

function money(value: number) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(value);
}

export function BarcodePrinter({
  products,
}: {
  products: BarcodeProduct[];
}) {
  const [selectedIds, setSelectedIds] = useState<string[]>(
    products.map((product) => product.id),
  );
  const [labelsPerProduct, setLabelsPerProduct] = useState(1);
  const [showName, setShowName] = useState(true);
  const [showPrice, setShowPrice] = useState(true);
  const [showSku, setShowSku] = useState(true);

  const selectedProducts = useMemo(
    () =>
      products.filter((product) =>
        selectedIds.includes(product.id),
      ),
    [products, selectedIds],
  );

  const labels = selectedProducts.flatMap((product) =>
    Array.from({ length: labelsPerProduct }, (_, index) => ({
      ...product,
      labelKey: `${product.id}-${index}`,
    })),
  );

  function toggleProduct(id: string) {
    setSelectedIds((current) =>
      current.includes(id)
        ? current.filter((value) => value !== id)
        : [...current, id],
    );
  }

  return (
    <div className="grid gap-4 xl:grid-cols-[320px_1fr]">
      <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#0b1d2b] print:hidden">
        <h2 className="text-sm font-semibold">Print Settings</h2>

        <div className="mt-4">
          <p className="mb-2 text-[10px] font-medium text-slate-500">
            Select Products
          </p>

          <div className="max-h-52 space-y-1 overflow-y-auto rounded-lg border border-slate-200 p-2 dark:border-slate-700">
            {products.map((product) => (
              <label
                key={product.id}
                className="flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-xs hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <input
                  type="checkbox"
                  checked={selectedIds.includes(product.id)}
                  onChange={() => toggleProduct(product.id)}
                  className="accent-indigo-600"
                />

                <span className="truncate">{product.name}</span>
              </label>
            ))}
          </div>
        </div>

        <label className="mt-4 block">
          <span className="mb-1.5 block text-[10px] font-medium text-slate-500">
            Number of Labels
          </span>

          <ProductSelect
            value={labelsPerProduct}
            onChange={(event) =>
              setLabelsPerProduct(Number(event.target.value))
            }
          >
            <option value="1">1 label per product</option>
            <option value="2">2 labels per product</option>
            <option value="3">3 labels per product</option>
            <option value="5">5 labels per product</option>
            <option value="10">10 labels per product</option>
          </ProductSelect>
        </label>

        <div className="mt-4 space-y-3">
          <Toggle
            label="Show Product Name"
            checked={showName}
            onChange={setShowName}
          />
          <Toggle
            label="Show Price"
            checked={showPrice}
            onChange={setShowPrice}
          />
          <Toggle
            label="Show SKU"
            checked={showSku}
            onChange={setShowSku}
          />
        </div>

        <div className="mt-5 rounded-lg border border-slate-200 p-3 text-xs dark:border-slate-700">
          <span className="text-slate-400">Total Labels</span>
          <strong className="float-right">{labels.length}</strong>
        </div>

        <ProductButton
          className="mt-4 w-full"
          onClick={() => window.print()}
          disabled={!labels.length}
        >
          <Printer className="size-4" />
          Print
        </ProductButton>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#0b1d2b] print:border-0 print:bg-white print:p-0">
        <h2 className="mb-4 text-sm font-semibold print:hidden">
          Preview ({labels.length} Labels)
        </h2>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 print:grid-cols-3 print:gap-2">
          {labels.map((product) => (
            <div
              key={product.labelKey}
              className="break-inside-avoid rounded-lg border border-slate-200 bg-white p-3 text-center text-slate-950"
            >
              {showName && (
                <p className="truncate text-[10px] font-bold">
                  {product.name}
                </p>
              )}

              {showSku && (
                <p className="mt-0.5 text-[8px]">
                  SKU: {product.sku || "—"}
                </p>
              )}

              <div className="mt-2 overflow-hidden">
                <Barcode
                  value={
                    product.barcode ||
                    product.sku ||
                    product.id.replaceAll("-", "").slice(0, 12)
                  }
                  height={35}
                  width={1.2}
                  fontSize={8}
                  margin={0}
                  displayValue={false}
                />
              </div>

              {showPrice && (
                <p className="mt-2 text-xs font-bold">
                  {money(Number(product.selling_price))}
                </p>
              )}
            </div>
          ))}
        </div>

        {!labels.length && (
          <div className="grid min-h-60 place-items-center text-xs text-slate-400">
            Select at least one product to preview labels.
          </div>
        )}
      </div>
    </div>
  );
}

function Toggle({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <label className="flex cursor-pointer items-center justify-between text-xs">
      <span>{label}</span>

      <input
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        className="accent-indigo-600"
      />
    </label>
  );
}
```

File: src/components/products/import-products-button.tsx

```tsx
"use client";

import { Upload } from "lucide-react";
import { useRef, useState } from "react";
import { importProductsAction } from "@/services/products/mutations";
import {
  ProductButton,
  ProductToast,
  useProductToast,
} from "@/components/products/product-ui";
import { useRouter } from "next/navigation";

export function ImportProductsButton() {
  const inputRef = useRef<HTMLInputElement>(null);
  const [loading, setLoading] = useState(false);
  const notification = useProductToast();
  const router = useRouter();

  async function handleFile(file: File) {
    const formData = new FormData();
    formData.set("file", file);

    setLoading(true);

    const result = await importProductsAction(formData);

    setLoading(false);

    if (result.ok) {
      notification.success(result.message);
      router.refresh();
    } else {
      notification.error(result.message);
    }

    if (inputRef.current) {
      inputRef.current.value = "";
    }
  }

  return (
    <>
      <input
        ref={inputRef}
        type="file"
        accept=".csv,text/csv"
        className="hidden"
        onChange={(event) => {
          const file = event.target.files?.[0];

          if (file) {
            void handleFile(file);
          }
        }}
      />

      <ProductButton
        variant="secondary"
        loading={loading}
        onClick={() => inputRef.current?.click()}
      >
        <Upload className="size-3.5" />
        Import Products
      </ProductButton>

      {notification.toast && (
        <ProductToast
          {...notification.toast}
          onClose={notification.clear}
        />
      )}
    </>
  );
}
```

File: src/app/products/page.tsx

```tsx
import {
  Archive,
  Barcode,
  Boxes,
  ChevronLeft,
  ChevronRight,
  Download,
  Package,
  Plus,
  Tags,
  TriangleAlert,
  WalletCards,
} from "lucide-react";
import Link from "next/link";
import { ProductTable } from "@/components/products/product-table";
import { ProductFilters } from "@/components/products/product-filters";
import { ImportProductsButton } from "@/components/products/import-products-button";
import {
  ProductButton,
  ProductCard,
} from "@/components/products/product-ui";
import {
  getProductFormOptions,
  getProductList,
  getProductStats,
} from "@/services/products/queries";
import type {
  ActiveFilter,
  ProductSort,
  StockFilter,
} from "@/types/product";

interface ProductsPageProps {
  searchParams: Promise<{
    query?: string;
    category?: string;
    brand?: string;
    stock?: string;
    active?: string;
    sort?: string;
    page?: string;
    pageSize?: string;
  }>;
}

function money(value: number) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(value);
}

function makePageHref(
  current: Record<string, string | undefined>,
  page: number,
) {
  const params = new URLSearchParams();

  Object.entries(current).forEach(([key, value]) => {
    if (value && key !== "page") {
      params.set(key, value);
    }
  });

  params.set("page", String(page));

  return `/products?${params.toString()}`;
}

export default async function ProductsPage({
  searchParams,
}: ProductsPageProps) {
  const params = await searchParams;

  const [list, stats, options] = await Promise.all([
    getProductList({
      query: params.query,
      category: params.category,
      brand: params.brand,
      stock: (params.stock ?? "all") as StockFilter,
      active: (params.active ?? "all") as ActiveFilter,
      sort: (params.sort ?? "newest") as ProductSort,
      page: Number(params.page || 1),
      pageSize: Number(params.pageSize || 20),
    }),
    getProductStats(),
    getProductFormOptions(),
  ]);

  const cards = [
    {
      label: "Total Products",
      value: stats.totalProducts.toLocaleString("en-IN"),
      note: "Active products",
      icon: Package,
      className:
        "bg-violet-50 text-violet-600 dark:bg-violet-500/10 dark:text-violet-400",
    },
    {
      label: "Inventory Value",
      value: money(stats.inventoryValue),
      note: "Total stock value",
      icon: WalletCards,
      className:
        "bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-400",
    },
    {
      label: "Low Stock",
      value: String(stats.lowStock),
      note: "Needs attention",
      icon: TriangleAlert,
      className:
        "bg-orange-50 text-orange-600 dark:bg-orange-500/10 dark:text-orange-400",
    },
    {
      label: "Out of Stock",
      value: String(stats.outOfStock),
      note: "Currently unavailable",
      icon: Archive,
      className:
        "bg-red-50 text-red-600 dark:bg-red-500/10 dark:text-red-400",
    },
  ];

  return (
    <div className="min-h-[calc(100vh-3.5rem)] bg-slate-50 p-3 dark:bg-[#071521] sm:p-4 md:p-5">
      <div className="mx-auto max-w-[1500px]">
        <div className="mb-5 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <div className="mb-2 flex items-center gap-2 text-[10px] text-slate-400">
              <span>Home</span>
              <span>›</span>
              <span>Products</span>
            </div>

            <h1 className="text-xl font-semibold tracking-tight">
              Products
            </h1>

            <p className="mt-1 text-[11px] text-slate-400">
              Manage products, pricing and inventory.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <ImportProductsButton />

            <a href="/products/export">
              <ProductButton variant="secondary">
                <Download className="size-3.5" />
                Export
              </ProductButton>
            </a>

            <Link href="/products/categories">
              <ProductButton variant="secondary">
                <Tags className="size-3.5" />
                Categories
              </ProductButton>
            </Link>

            <Link href="/products/barcodes">
              <ProductButton variant="secondary">
                <Barcode className="size-3.5" />
                Print Barcodes
              </ProductButton>
            </Link>

            <Link href="/products/add">
              <ProductButton>
                <Plus className="size-3.5" />
                Add Product
              </ProductButton>
            </Link>
          </div>
        </div>

        <div className="mb-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {cards.map((card) => {
            const Icon = card.icon;

            return (
              <ProductCard
                key={card.label}
                className="flex min-h-24 items-center gap-3 p-4"
              >
                <div
                  className={`grid size-10 shrink-0 place-items-center rounded-full ${card.className}`}
                >
                  <Icon className="size-4" />
                </div>

                <div>
                  <p className="text-[10px] text-slate-500">
                    {card.label}
                  </p>
                  <p className="mt-0.5 text-xl font-semibold">
                    {card.value}
                  </p>
                  <p className="mt-0.5 text-[9px] text-slate-400">
                    {card.note}
                  </p>
                </div>
              </ProductCard>
            );
          })}
        </div>

        <ProductCard className="overflow-visible">
          <ProductFilters
            categories={options.categories}
            brands={options.brands}
          />

          <ProductTable products={list.products} />

          {list.count > 0 && (
            <div className="flex flex-col gap-3 border-t border-slate-200 px-4 py-3 text-xs dark:border-slate-800 sm:flex-row sm:items-center">
              <p className="text-[10px] text-slate-400">
                Showing{" "}
                {(list.page - 1) * list.pageSize + 1} to{" "}
                {Math.min(list.page * list.pageSize, list.count)} of{" "}
                {list.count.toLocaleString("en-IN")} products
              </p>

              <div className="flex items-center gap-1 sm:ml-auto">
                <Link
                  href={makePageHref(params, Math.max(1, list.page - 1))}
                  aria-disabled={list.page <= 1}
                  className={`grid size-8 place-items-center rounded-md border border-slate-200 dark:border-slate-700 ${
                    list.page <= 1
                      ? "pointer-events-none opacity-40"
                      : ""
                  }`}
                >
                  <ChevronLeft className="size-3.5" />
                </Link>

                {Array.from({
                  length: Math.min(5, list.totalPages),
                }).map((_, index) => {
                  let pageNumber = index + 1;

                  if (list.totalPages > 5 && list.page > 3) {
                    pageNumber = Math.min(
                      list.totalPages - 4 + index,
                      list.page - 2 + index,
                    );
                  }

                  return (
                    <Link
                      key={pageNumber}
                      href={makePageHref(params, pageNumber)}
                      className={`grid size-8 place-items-center rounded-md text-[10px] ${
                        pageNumber === list.page
                          ? "bg-indigo-600 text-white"
                          : "hover:bg-slate-100 dark:hover:bg-slate-800"
                      }`}
                    >
                      {pageNumber}
                    </Link>
                  );
                })}

                <Link
                  href={makePageHref(
                    params,
                    Math.min(list.totalPages, list.page + 1),
                  )}
                  aria-disabled={list.page >= list.totalPages}
                  className={`grid size-8 place-items-center rounded-md border border-slate-200 dark:border-slate-700 ${
                    list.page >= list.totalPages
                      ? "pointer-events-none opacity-40"
                      : ""
                  }`}
                >
                  <ChevronRight className="size-3.5" />
                </Link>
              </div>
            </div>
          )}
        </ProductCard>
      </div>
    </div>
  );
}
```

File: src/app/products/loading.tsx

```tsx
import { ProductSkeleton } from "@/components/products/product-ui";

export default function ProductsLoading() {
  return (
    <div className="min-h-screen bg-slate-50 p-4 dark:bg-[#071521] md:p-5">
      <div className="mx-auto max-w-[1450px]">
        <div className="mb-5 h-16 animate-pulse rounded-xl bg-slate-100 dark:bg-slate-800" />

        <div className="mb-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, index) => (
            <div
              key={index}
              className="h-24 animate-pulse rounded-xl bg-slate-100 dark:bg-slate-800"
            />
          ))}
        </div>

        <div className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#0b1d2b]">
          <ProductSkeleton />
        </div>
      </div>
    </div>
  );
}
```

File: src/app/products/error.tsx

```tsx
"use client";

import { AlertTriangle, RotateCcw } from "lucide-react";

export default function ProductsError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="grid min-h-[calc(100vh-3.5rem)] place-items-center bg-slate-50 p-6 dark:bg-[#071521]">
      <div className="w-full max-w-md rounded-xl border border-red-200 bg-white p-6 text-center shadow-sm dark:border-red-500/30 dark:bg-[#0b1d2b]">
        <div className="mx-auto grid size-12 place-items-center rounded-full bg-red-50 text-red-600 dark:bg-red-500/10 dark:text-red-400">
          <AlertTriangle className="size-5" />
        </div>
        <h1 className="mt-4 text-base font-semibold">Unable to load products</h1>
        <p className="mt-2 text-xs text-slate-500">Something went wrong while loading Product Management. Please try again.</p>
        <button onClick={reset} className="mt-5 inline-flex h-9 items-center gap-2 rounded-md bg-indigo-600 px-4 text-xs font-medium text-white">
          <RotateCcw className="size-3.5" /> Retry
        </button>
      </div>
    </div>
  );
}

```

File: src/app/products/add/page.tsx

```tsx
import { ProductForm } from "@/components/products/product-form";
import { createProductAction } from "@/services/products/mutations";
import { getProductFormOptions } from "@/services/products/queries";

export default async function AddProductPage() {
  const options = await getProductFormOptions();

  return (
    <div className="min-h-[calc(100vh-3.5rem)] bg-slate-50 p-3 dark:bg-[#071521] sm:p-4 md:p-5">
      <ProductForm
        mode="add"
        options={options}
        action={createProductAction}
      />
    </div>
  );
}
```

File: src/app/products/[id]/page.tsx

```tsx
import {
  ArrowLeft,
  BadgeIndianRupee,
  Barcode,
  Boxes,
  CalendarDays,
  Package,
  Pencil,
  Tags,
  Truck,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ProductButton,
  ProductCard,
  StockBadge,
} from "@/components/products/product-ui";
import { getProductById } from "@/services/products/queries";

interface ProductPageProps {
  params: Promise<{
    id: string;
  }>;
}

function money(value: number) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(value);
}

function date(value: string) {
  return new Intl.DateTimeFormat("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

export default async function ProductPage({
  params,
}: ProductPageProps) {
  const { id } = await params;
  const product = await getProductById(id);

  if (!product) {
    notFound();
  }

  const purchasePrice = Number(product.purchase_price);
  const sellingPrice = Number(product.selling_price);
  const currentStock = Number(product.current_stock);
  const profit = sellingPrice - purchasePrice;
  const margin =
    sellingPrice > 0 ? (profit / sellingPrice) * 100 : 0;
  const investment = currentStock * purchasePrice;

  return (
    <div className="min-h-[calc(100vh-3.5rem)] bg-slate-50 p-4 dark:bg-[#071521] md:p-5">
      <div className="mx-auto max-w-6xl">
        <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
          <div>
            <Link
              href="/products"
              className="mb-3 inline-flex items-center gap-1.5 text-xs text-slate-500 hover:text-indigo-600"
            >
              <ArrowLeft className="size-3.5" />
              Back to Products
            </Link>

            <h1 className="text-xl font-semibold">
              Product Details
            </h1>

            <p className="mt-1 text-[11px] text-slate-400">
              Pricing, inventory and product information.
            </p>
          </div>

          <Link href={`/products/${id}/edit`}>
            <ProductButton>
              <Pencil className="size-3.5" />
              Edit Product
            </ProductButton>
          </Link>
        </div>

        <div className="grid gap-4 lg:grid-cols-[1fr_360px]">
          <ProductCard className="p-5">
            <div className="flex flex-col gap-5 sm:flex-row">
              <div className="relative grid size-32 shrink-0 place-items-center overflow-hidden rounded-xl bg-slate-100 dark:bg-slate-800">
                {product.image_url ? (
                  <Image
                    src={product.image_url}
                    alt={product.name}
                    fill
                    sizes="128px"
                    className="object-cover"
                    unoptimized
                  />
                ) : (
                  <Package className="size-10 text-slate-400" />
                )}
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-2xl font-semibold">
                    {product.name}
                  </h2>

                  {!product.is_active && (
                    <span className="rounded bg-slate-100 px-2 py-1 text-[10px] text-slate-500 dark:bg-slate-800">
                      Inactive
                    </span>
                  )}
                </div>

                <div className="mt-3">
                  <StockBadge
                    stock={currentStock}
                    minimum={Number(product.minimum_stock)}
                    trackStock={product.track_stock}
                  />
                </div>

                <div className="mt-6 grid gap-4 sm:grid-cols-2">
                  <Info
                    icon={Package}
                    label="SKU"
                    value={product.sku || "—"}
                  />
                  <Info
                    icon={Barcode}
                    label="Barcode"
                    value={product.barcode || "—"}
                  />
                  <Info
                    icon={Tags}
                    label="Category"
                    value={product.category?.name || "—"}
                  />
                  <Info
                    icon={Tags}
                    label="Brand"
                    value={product.brand?.name || "—"}
                  />
                  <Info
                    icon={Boxes}
                    label="Unit"
                    value={product.unit?.name || "—"}
                  />
                  <Info
                    icon={Truck}
                    label="Supplier"
                    value={product.supplier?.name || "—"}
                  />
                </div>
              </div>
            </div>

            <div className="mt-6 border-t border-slate-200 pt-5 dark:border-slate-800">
              <h3 className="text-xs font-semibold">Description</h3>
              <p className="mt-2 whitespace-pre-wrap text-xs leading-6 text-slate-500 dark:text-slate-400">
                {product.description || "No description provided."}
              </p>
            </div>
          </ProductCard>

          <div className="space-y-4">
            <ProductCard className="p-4">
              <h3 className="text-xs font-semibold">Pricing</h3>

              <div className="mt-4 space-y-3">
                <Metric
                  label="Purchase Price"
                  value={money(purchasePrice)}
                />
                <Metric
                  label="Selling Price"
                  value={money(sellingPrice)}
                />
                <Metric
                  label="MRP"
                  value={
                    product.mrp === null
                      ? "—"
                      : money(Number(product.mrp))
                  }
                />
                <Metric
                  label="Tax / GST"
                  value={`${Number(product.tax_rate).toFixed(2)}%`}
                />
                <Metric
                  label="Profit Per Unit"
                  value={money(profit)}
                  positive={profit >= 0}
                />
                <Metric
                  label="Margin"
                  value={`${margin.toFixed(2)}%`}
                  positive={margin >= 0}
                />
              </div>
            </ProductCard>

            <ProductCard className="p-4">
              <h3 className="text-xs font-semibold">Inventory</h3>

              <div className="mt-4 space-y-3">
                <Metric
                  label="Opening Stock"
                  value={String(product.opening_stock)}
                />
                <Metric
                  label="Current Stock"
                  value={String(product.current_stock)}
                />
                <Metric
                  label="Minimum / Reorder Level"
                  value={String(product.minimum_stock)}
                />
                <Metric
                  label="Stock Investment"
                  value={money(investment)}
                />
              </div>
            </ProductCard>
          </div>

          <ProductCard className="p-5 lg:col-span-2">
            <div className="grid gap-5 sm:grid-cols-2">
              <Info
                icon={CalendarDays}
                label="Created"
                value={date(product.created_at)}
              />
              <Info
                icon={CalendarDays}
                label="Last Updated"
                value={date(product.updated_at)}
              />
            </div>
          </ProductCard>
        </div>
      </div>
    </div>
  );
}

function Info({
  icon: Icon,
  label,
  value,
}: {
  icon: typeof Package;
  label: string;
  value: string;
}) {
  return (
    <div className="flex gap-2.5">
      <div className="grid size-8 shrink-0 place-items-center rounded-lg bg-slate-100 text-slate-500 dark:bg-slate-800">
        <Icon className="size-4" />
      </div>

      <div>
        <p className="text-[9px] uppercase tracking-wide text-slate-400">
          {label}
        </p>
        <p className="mt-0.5 text-xs font-medium">{value}</p>
      </div>
    </div>
  );
}

function Metric({
  label,
  value,
  positive,
}: {
  label: string;
  value: string;
  positive?: boolean;
}) {
  return (
    <div className="flex items-center justify-between gap-4 border-b border-slate-100 pb-2 text-xs last:border-none last:pb-0 dark:border-slate-800">
      <span className="text-slate-500">{label}</span>

      <strong
        className={
          positive === undefined
            ? ""
            : positive
              ? "text-emerald-500"
              : "text-red-500"
        }
      >
        {value}
      </strong>
    </div>
  );
}
```

File: src/app/products/[id]/edit/page.tsx

```tsx
import { notFound } from "next/navigation";
import { ProductForm } from "@/components/products/product-form";
import { updateProductAction } from "@/services/products/mutations";
import {
  getProductById,
  getProductFormOptions,
} from "@/services/products/queries";

interface EditProductPageProps {
  params: Promise<{
    id: string;
  }>;
}

export default async function EditProductPage({
  params,
}: EditProductPageProps) {
  const { id } = await params;

  const [product, options] = await Promise.all([
    getProductById(id),
    getProductFormOptions(),
  ]);

  if (!product) {
    notFound();
  }

  async function action(formData: FormData) {
    "use server";
    return updateProductAction(id, formData);
  }

  return (
    <div className="min-h-[calc(100vh-3.5rem)] bg-slate-50 p-3 dark:bg-[#071521] sm:p-4 md:p-5">
      <ProductForm
        mode="edit"
        product={product}
        options={options}
        action={action}
      />
    </div>
  );
}
```

File: src/app/products/categories/page.tsx

```tsx
import { ArrowLeft, Barcode } from "lucide-react";
import Link from "next/link";
import { CategoriesManager } from "@/components/products/categories-manager";
import { ProductButton } from "@/components/products/product-ui";
import { getCategories } from "@/services/products/queries";

export default async function CategoriesPage() {
  const categories = await getCategories();

  return (
    <div className="min-h-[calc(100vh-3.5rem)] bg-slate-50 p-4 dark:bg-[#071521] md:p-5">
      <div className="mx-auto max-w-6xl">
        <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
          <div>
            <Link
              href="/products"
              className="mb-3 inline-flex items-center gap-1.5 text-xs text-slate-500 hover:text-indigo-600"
            >
              <ArrowLeft className="size-3.5" />
              Back to Products
            </Link>

            <h1 className="text-xl font-semibold">
              Product Categories
            </h1>

            <p className="mt-1 text-[11px] text-slate-400">
              Manage product categories and barcode tools.
            </p>
          </div>

          <Link href="/products/barcodes">
            <ProductButton variant="secondary">
              <Barcode className="size-3.5" />
              Print Barcodes
            </ProductButton>
          </Link>
        </div>

        <CategoriesManager categories={categories} />
      </div>
    </div>
  );
}
```

File: src/app/products/barcodes/page.tsx

```tsx
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { BarcodePrinter } from "@/components/products/barcode-printer";
import { getBarcodeProducts } from "@/services/products/queries";

interface BarcodesPageProps {
  searchParams: Promise<{ ids?: string }>;
}

export default async function BarcodesPage({ searchParams }: BarcodesPageProps) {
  const params = await searchParams;
  const ids = params.ids
    ?.split(",")
    .map((id) => id.trim())
    .filter(Boolean);
  const products = await getBarcodeProducts(ids);

  return (
    <div className="min-h-[calc(100vh-3.5rem)] bg-slate-50 p-4 dark:bg-[#071521] md:p-5">
      <div className="mx-auto max-w-7xl">
        <div className="mb-5">
          <Link href="/products" className="inline-flex items-center gap-1.5 text-xs text-slate-500 hover:text-indigo-600">
            <ArrowLeft className="size-3.5" />
            Back to Products
          </Link>
          <h1 className="mt-3 text-xl font-semibold">Print Barcodes</h1>
          <p className="mt-1 text-[11px] text-slate-400">Select products and print barcode labels.</p>
        </div>
        <BarcodePrinter products={products.map((product) => ({
          ...product,
          selling_price: Number(product.selling_price),
        }))} />
      </div>
    </div>
  );
}

```

File: src/app/products/export/route.ts

```ts
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { requireShopContext } from "@/services/products/auth";

function csvCell(value: unknown) {
  const text =
    value === null || value === undefined ? "" : String(value);

  return `"${text.replaceAll('"', '""')}"`;
}

export async function GET() {
  try {
    const { shopId } = await requireShopContext();
    const supabase = await createClient();

    const { data, error } = await supabase
      .from("products")
      .select(
        `
        name,
        sku,
        barcode,
        description,
        purchase_price,
        selling_price,
        mrp,
        tax_rate,
        opening_stock,
        current_stock,
        minimum_stock,
        track_stock,
        is_active,
        category:categories(name),
        brand:brands(name),
        unit:units(name)
      `,
      )
      .eq("shop_id", shopId)
      .order("name");

    if (error) {
      return NextResponse.json(
        {
          error: "Unable to export products",
        },
        {
          status: 500,
        },
      );
    }

    const headers = [
      "name",
      "sku",
      "barcode",
      "category",
      "brand",
      "unit",
      "description",
      "purchase_price",
      "selling_price",
      "mrp",
      "tax_rate",
      "opening_stock",
      "current_stock",
      "minimum_stock",
      "track_stock",
      "is_active",
    ];

    const rows = (data ?? []).map((product) => {
      const category = Array.isArray(product.category)
        ? product.category[0]?.name
        : product.category?.name;

      const brand = Array.isArray(product.brand)
        ? product.brand[0]?.name
        : product.brand?.name;

      const unit = Array.isArray(product.unit)
        ? product.unit[0]?.name
        : product.unit?.name;

      return [
        product.name,
        product.sku,
        product.barcode,
        category,
        brand,
        unit,
        product.description,
        product.purchase_price,
        product.selling_price,
        product.mrp,
        product.tax_rate,
        product.opening_stock,
        product.current_stock,
        product.minimum_stock,
        product.track_stock,
        product.is_active,
      ]
        .map(csvCell)
        .join(",");
    });

    const csv = [
      headers.map(csvCell).join(","),
      ...rows,
    ].join("\r\n");

    return new NextResponse(csv, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition":
          'attachment; filename="billnivo-products.csv"',
      },
    });
  } catch {
    return NextResponse.json(
      {
        error: "Unable to export products",
      },
      {
        status: 500,
      },
    );
  }
}
```

File: src/components/layout/sidebar.tsx

```tsx
"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BarChart3,
  Boxes,
  CircleDollarSign,
  Contact,
  CreditCard,
  FileBarChart,
  FileText,
  Gauge,
  HandCoins,
  Package,
  Receipt,
  Settings,
  ShoppingCart,
  Truck,
  Users,
  X,
} from "lucide-react";
import { BillnivoLogo } from "@/components/ui/billnivo-logo";
import { cn } from "@/lib/utils";

const navigation = [
  { label: "Dashboard", icon: Gauge, href: "/dashboard" },
  { label: "Sales / POS", icon: ShoppingCart, href: "/sales/pos" },
  { label: "Products", icon: Package, href: "/products" },
  { label: "Purchases", icon: Receipt, href: "/purchases" },
  { label: "Inventory", icon: Boxes, href: "/inventory" },
  { label: "Customers", icon: Contact, href: "/customers" },
  { label: "Suppliers", icon: Truck, href: "/suppliers" },
  { label: "Invoices", icon: FileText, href: "/invoices" },
  { label: "Payments", icon: CreditCard, href: "/payments" },
  { label: "Expenses", icon: HandCoins, href: "/expenses" },
  { label: "Profit & Loss", icon: BarChart3, href: "/profit-loss" },
  { label: "Reports", icon: FileBarChart, href: "/reports" },
  { label: "Users", icon: Users, href: "/settings/shop-users" },
  { label: "Settings", icon: Settings, href: "/settings/shop-users" },
];

export function Sidebar({ mobileOpen, onClose }: { mobileOpen: boolean; onClose: () => void }) {
  const pathname = usePathname();

  return (
    <>
      {mobileOpen && <button className="fixed inset-0 z-40 bg-slate-950/40 lg:hidden" onClick={onClose} aria-label="Close navigation" />}
      <aside className={cn("fixed inset-y-0 left-0 z-50 flex w-[142px] flex-col border-r border-slate-200 bg-white transition-transform dark:border-slate-800 dark:bg-[#071521] lg:translate-x-0", mobileOpen ? "translate-x-0" : "-translate-x-full")}>
        <div className="flex h-14 items-center justify-between px-5"><Link href="/"><BillnivoLogo /></Link><button className="lg:hidden" onClick={onClose} aria-label="Close sidebar"><X className="size-4" /></button></div>
        <nav className="flex-1 space-y-0.5 overflow-y-auto px-2 py-3">
          {navigation.map((item) => {
            const Icon = item.icon;
            const active = item.href !== "#" && (pathname === item.href || (item.href !== "/" && pathname.startsWith(`${item.href}/`)));
            return (
              <Link href={item.href} key={item.label} onClick={onClose} className={cn("flex h-8 items-center gap-2.5 rounded-md px-3 text-[11px] font-medium transition", active ? "bg-gradient-to-r from-indigo-600 to-violet-600 text-white shadow-sm" : "text-slate-500 hover:bg-slate-100 hover:text-slate-950 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white")}>
                <Icon className="size-3.5" /><span>{item.label}</span>
              </Link>
            );
          })}
        </nav>
        <div className="m-3 rounded-xl border border-slate-200 p-3 dark:border-slate-800"><div className="flex gap-2"><CircleDollarSign className="size-4 text-indigo-500" /><div><p className="text-[10px] font-semibold text-slate-700 dark:text-slate-200">Need Help?</p><p className="mt-0.5 text-[9px] text-slate-400">We&apos;re here for you</p></div></div><button type="button" className="mt-3 h-8 w-full rounded-md border border-slate-200 text-[10px] font-medium text-indigo-600 dark:border-slate-700 dark:text-indigo-400">Contact Support</button></div>
      </aside>
    </>
  );
}

```

File: supabase/migrations/20260811_product_management.sql

```sql
-- Billnivo Product Management
-- Adds only the schema/support missing from Tables(1).sql and keeps
-- products.current_stock + stock_ledger as the canonical inventory model.

create extension if not exists pgcrypto;
create extension if not exists pg_trgm;

-- ---------------------------------------------------------------------------
-- Optional fields visible in the supplied Product UI but absent from base SQL.
-- ---------------------------------------------------------------------------
alter table public.products
  add column if not exists batch_number varchar(100),
  add column if not exists expiry_date date,
  add column if not exists serial_tracking boolean not null default false;

-- Products do not contain supplier_id in the normalized base schema.
create table if not exists public.product_suppliers (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete cascade,
  supplier_id uuid not null references public.suppliers(id) on delete restrict,
  created_at timestamptz not null default now(),
  unique(product_id, supplier_id)
);

create index if not exists products_shop_name_trgm_idx
  on public.products using gin (name gin_trgm_ops);
create index if not exists products_shop_created_idx
  on public.products(shop_id, created_at desc);
create index if not exists products_shop_category_idx
  on public.products(shop_id, category_id);
create index if not exists products_shop_brand_idx
  on public.products(shop_id, brand_id);
create index if not exists products_shop_stock_idx
  on public.products(shop_id, current_stock, minimum_stock);
create index if not exists product_suppliers_shop_product_idx
  on public.product_suppliers(shop_id, product_id);
create index if not exists product_suppliers_shop_supplier_idx
  on public.product_suppliers(shop_id, supplier_id);

-- ---------------------------------------------------------------------------
-- Tenant/role helpers. SECURITY DEFINER avoids RLS recursion in policies.
-- ---------------------------------------------------------------------------
create or replace function public.billnivo_is_shop_member(p_shop_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.shop_users su
    where su.user_id = auth.uid()
      and su.shop_id = p_shop_id
      and su.is_active = true
  );
$$;

create or replace function public.billnivo_can_manage_products(p_shop_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.shop_users su
    where su.user_id = auth.uid()
      and su.shop_id = p_shop_id
      and su.is_active = true
      and su.role in ('owner','admin','manager','inventory')
  );
$$;

grant execute on function public.billnivo_is_shop_member(uuid) to authenticated;
grant execute on function public.billnivo_can_manage_products(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------
alter table public.products enable row level security;
alter table public.categories enable row level security;
alter table public.brands enable row level security;
alter table public.units enable row level security;
alter table public.product_suppliers enable row level security;

-- Products
drop policy if exists products_select_shop_members on public.products;
create policy products_select_shop_members on public.products
for select to authenticated using (public.billnivo_is_shop_member(shop_id));

drop policy if exists products_insert_managers on public.products;
create policy products_insert_managers on public.products
for insert to authenticated with check (public.billnivo_can_manage_products(shop_id));

drop policy if exists products_update_managers on public.products;
create policy products_update_managers on public.products
for update to authenticated using (public.billnivo_can_manage_products(shop_id))
with check (public.billnivo_can_manage_products(shop_id));

drop policy if exists products_delete_managers on public.products;
create policy products_delete_managers on public.products
for delete to authenticated using (public.billnivo_can_manage_products(shop_id));

-- Lookup tables used by Product Management.
do $$
declare t text;
begin
  foreach t in array array['categories','brands','units'] loop
    execute format('drop policy if exists %I on public.%I', t || '_select_shop_members', t);
    execute format('create policy %I on public.%I for select to authenticated using (public.billnivo_is_shop_member(shop_id))', t || '_select_shop_members', t);
    execute format('drop policy if exists %I on public.%I', t || '_insert_managers', t);
    execute format('create policy %I on public.%I for insert to authenticated with check (public.billnivo_can_manage_products(shop_id))', t || '_insert_managers', t);
    execute format('drop policy if exists %I on public.%I', t || '_update_managers', t);
    execute format('create policy %I on public.%I for update to authenticated using (public.billnivo_can_manage_products(shop_id)) with check (public.billnivo_can_manage_products(shop_id))', t || '_update_managers', t);
    execute format('drop policy if exists %I on public.%I', t || '_delete_managers', t);
    execute format('create policy %I on public.%I for delete to authenticated using (public.billnivo_can_manage_products(shop_id))', t || '_delete_managers', t);
  end loop;
end $$;

-- Product/supplier bridge.
drop policy if exists product_suppliers_select_shop_members on public.product_suppliers;
create policy product_suppliers_select_shop_members on public.product_suppliers
for select to authenticated using (public.billnivo_is_shop_member(shop_id));

drop policy if exists product_suppliers_insert_managers on public.product_suppliers;
create policy product_suppliers_insert_managers on public.product_suppliers
for insert to authenticated with check (public.billnivo_can_manage_products(shop_id));

drop policy if exists product_suppliers_update_managers on public.product_suppliers;
create policy product_suppliers_update_managers on public.product_suppliers
for update to authenticated using (public.billnivo_can_manage_products(shop_id))
with check (public.billnivo_can_manage_products(shop_id));

drop policy if exists product_suppliers_delete_managers on public.product_suppliers;
create policy product_suppliers_delete_managers on public.product_suppliers
for delete to authenticated using (public.billnivo_can_manage_products(shop_id));

-- ---------------------------------------------------------------------------
-- Product image bucket. Public images are appropriate for catalogue/POS use;
-- writes remain tenant/role protected.
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'product-images',
  'product-images',
  true,
  2097152,
  array['image/jpeg','image/png','image/webp']
)
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists product_images_insert_managers on storage.objects;
create policy product_images_insert_managers on storage.objects
for insert to authenticated with check (
  bucket_id = 'product-images'
  and public.billnivo_can_manage_products(((storage.foldername(name))[1])::uuid)
);

drop policy if exists product_images_update_managers on storage.objects;
create policy product_images_update_managers on storage.objects
for update to authenticated using (
  bucket_id = 'product-images'
  and public.billnivo_can_manage_products(((storage.foldername(name))[1])::uuid)
)
with check (
  bucket_id = 'product-images'
  and public.billnivo_can_manage_products(((storage.foldername(name))[1])::uuid)
);

drop policy if exists product_images_delete_managers on storage.objects;
create policy product_images_delete_managers on storage.objects
for delete to authenticated using (
  bucket_id = 'product-images'
  and public.billnivo_can_manage_products(((storage.foldername(name))[1])::uuid)
);

-- ---------------------------------------------------------------------------
-- Dashboard/list RPC: true database-side search/filter/sort/pagination,
-- including low-stock column-to-column comparison.
-- ---------------------------------------------------------------------------
create or replace function public.billnivo_product_list(
  p_query text default null,
  p_category_id uuid default null,
  p_brand_id uuid default null,
  p_stock text default 'all',
  p_active text default 'all',
  p_sort text default 'newest',
  p_page integer default 1,
  p_page_size integer default 10
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_shop_id uuid;
  v_page integer := greatest(coalesce(p_page, 1), 1);
  v_page_size integer := least(greatest(coalesce(p_page_size, 10), 5), 100);
  v_count bigint := 0;
  v_products jsonb := '[]'::jsonb;
begin
  select su.shop_id into v_shop_id
  from public.shop_users su
  where su.user_id = auth.uid() and su.is_active = true
  order by su.created_at asc
  limit 1;

  if v_shop_id is null then raise exception 'No active shop access'; end if;

  with filtered as (
    select
      p.*,
      case when c.id is null then null else jsonb_build_object('id', c.id, 'name', c.name) end as category,
      case when b.id is null then null else jsonb_build_object('id', b.id, 'name', b.name) end as brand,
      case when u.id is null then null else jsonb_build_object('id', u.id, 'name', u.name) end as unit
    from public.products p
    left join public.categories c on c.id = p.category_id and c.shop_id = p.shop_id
    left join public.brands b on b.id = p.brand_id and b.shop_id = p.shop_id
    left join public.units u on u.id = p.unit_id and u.shop_id = p.shop_id
    where p.shop_id = v_shop_id
      and (p_query is null or btrim(p_query) = '' or p.name ilike '%' || p_query || '%' or p.sku ilike '%' || p_query || '%' or p.barcode ilike '%' || p_query || '%')
      and (p_category_id is null or p.category_id = p_category_id)
      and (p_brand_id is null or p.brand_id = p_brand_id)
      and (
        p_stock = 'all'
        or (p_stock = 'out_of_stock' and p.track_stock and p.current_stock <= 0)
        or (p_stock = 'low_stock' and p.track_stock and p.current_stock > 0 and p.current_stock <= p.minimum_stock)
        or (p_stock = 'in_stock' and (not p.track_stock or p.current_stock > p.minimum_stock))
      )
      and (
        p_active = 'all'
        or (p_active = 'active' and p.is_active)
        or (p_active = 'inactive' and not p.is_active)
      )
  ), counted as (
    select count(*)::bigint as total from filtered
  ), paged as (
    select * from filtered
    order by
      case when p_sort = 'name_asc' then lower(name) end asc,
      case when p_sort = 'name_desc' then lower(name) end desc,
      case when p_sort = 'price_asc' then selling_price end asc,
      case when p_sort = 'price_desc' then selling_price end desc,
      case when p_sort = 'stock_asc' then current_stock end asc,
      case when p_sort = 'stock_desc' then current_stock end desc,
      case when p_sort = 'oldest' then created_at end asc,
      case when p_sort = 'newest' then created_at end desc,
      created_at desc
    limit v_page_size offset ((v_page - 1) * v_page_size)
  )
  select
    (select total from counted),
    coalesce(jsonb_agg(to_jsonb(paged)), '[]'::jsonb)
  into v_count, v_products
  from paged;

  return jsonb_build_object(
    'products', v_products,
    'count', coalesce(v_count, 0),
    'page', v_page,
    'page_size', v_page_size,
    'total_pages', greatest(ceil(coalesce(v_count, 0)::numeric / v_page_size)::integer, 1)
  );
end;
$$;

create or replace function public.billnivo_product_stats()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare v_shop_id uuid; v_result jsonb;
begin
  select su.shop_id into v_shop_id from public.shop_users su
  where su.user_id = auth.uid() and su.is_active = true order by su.created_at asc limit 1;
  if v_shop_id is null then raise exception 'No active shop access'; end if;

  select jsonb_build_object(
    'total_products', count(*) filter (where p.is_active),
    'inventory_value', coalesce(sum(p.purchase_price * p.current_stock) filter (where p.is_active), 0),
    'low_stock', count(*) filter (where p.is_active and p.track_stock and p.current_stock > 0 and p.current_stock <= p.minimum_stock),
    'out_of_stock', count(*) filter (where p.is_active and p.track_stock and p.current_stock <= 0)
  ) into v_result
  from public.products p where p.shop_id = v_shop_id;
  return v_result;
end;
$$;

create or replace function public.billnivo_category_list()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare v_shop_id uuid; v_result jsonb;
begin
  select su.shop_id into v_shop_id from public.shop_users su
  where su.user_id = auth.uid() and su.is_active = true order by su.created_at asc limit 1;
  if v_shop_id is null then raise exception 'No active shop access'; end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', c.id,
    'shop_id', c.shop_id,
    'name', c.name,
    'description', c.description,
    'is_active', c.is_active,
    'created_at', c.created_at,
    'product_count', coalesce(pc.product_count, 0)
  ) order by c.name), '[]'::jsonb)
  into v_result
  from public.categories c
  left join (
    select category_id, count(*)::integer product_count
    from public.products
    where shop_id = v_shop_id and category_id is not null
    group by category_id
  ) pc on pc.category_id = c.id
  where c.shop_id = v_shop_id;
  return v_result;
end;
$$;

-- ---------------------------------------------------------------------------
-- Atomic Product save. On CREATE it also creates the opening stock ledger row.
-- On UPDATE current_stock and opening_stock history are not silently rewritten.
-- ---------------------------------------------------------------------------
create or replace function public.billnivo_save_product(
  p_product_id uuid,
  p_payload jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_shop_id uuid;
  v_branch_id uuid;
  v_role text;
  v_product_id uuid;
  v_existing public.products%rowtype;
  v_opening numeric(14,3) := coalesce((p_payload->>'opening_stock')::numeric, 0);
  v_supplier_id uuid := nullif(p_payload->>'supplier_id','')::uuid;
  v_category_id uuid := nullif(p_payload->>'category_id','')::uuid;
  v_brand_id uuid := nullif(p_payload->>'brand_id','')::uuid;
  v_unit_id uuid := nullif(p_payload->>'unit_id','')::uuid;
  v_replace_image boolean := coalesce((p_payload->>'replace_image')::boolean, false);
begin
  select su.shop_id, su.branch_id, su.role into v_shop_id, v_branch_id, v_role
  from public.shop_users su
  where su.user_id = v_user_id and su.is_active = true
  order by su.created_at asc limit 1;

  if v_shop_id is null then raise exception 'No active shop access'; end if;
  if v_role not in ('owner','admin','manager','inventory') then raise exception 'Permission denied'; end if;
  if nullif(btrim(p_payload->>'name'),'') is null then raise exception 'Product name is required'; end if;
  if coalesce((p_payload->>'purchase_price')::numeric,0) < 0 then raise exception 'Purchase price cannot be negative'; end if;
  if coalesce((p_payload->>'selling_price')::numeric,0) <= 0 then raise exception 'Selling price must be greater than zero'; end if;
  if v_opening < 0 then raise exception 'Opening stock cannot be negative'; end if;

  if v_category_id is not null and not exists(select 1 from public.categories where id=v_category_id and shop_id=v_shop_id) then raise exception 'Invalid category'; end if;
  if v_brand_id is not null and not exists(select 1 from public.brands where id=v_brand_id and shop_id=v_shop_id) then raise exception 'Invalid brand'; end if;
  if v_unit_id is not null and not exists(select 1 from public.units where id=v_unit_id and shop_id=v_shop_id) then raise exception 'Invalid unit'; end if;
  if v_supplier_id is not null and not exists(select 1 from public.suppliers where id=v_supplier_id and shop_id=v_shop_id) then raise exception 'Invalid supplier'; end if;

  if p_product_id is null then
    insert into public.products (
      shop_id, category_id, brand_id, unit_id, name, sku, barcode, description, image_url,
      purchase_price, selling_price, mrp, tax_rate, opening_stock, current_stock, minimum_stock,
      track_stock, is_active, batch_number, expiry_date, serial_tracking
    ) values (
      v_shop_id, v_category_id, v_brand_id, v_unit_id,
      btrim(p_payload->>'name'), nullif(btrim(p_payload->>'sku'),''), nullif(btrim(p_payload->>'barcode'),''),
      nullif(btrim(p_payload->>'description'),''), nullif(p_payload->>'image_url',''),
      coalesce((p_payload->>'purchase_price')::numeric,0), (p_payload->>'selling_price')::numeric,
      nullif(p_payload->>'mrp','')::numeric, coalesce((p_payload->>'tax_rate')::numeric,0),
      v_opening, v_opening, coalesce((p_payload->>'minimum_stock')::numeric,0),
      coalesce((p_payload->>'track_stock')::boolean,true), coalesce((p_payload->>'is_active')::boolean,true),
      nullif(btrim(p_payload->>'batch_number'),''), nullif(p_payload->>'expiry_date','')::date,
      coalesce((p_payload->>'serial_tracking')::boolean,false)
    ) returning id into v_product_id;

    if v_opening > 0 then
      insert into public.stock_ledger (
        shop_id, branch_id, product_id, transaction_type, reference_type, reference_id,
        quantity_in, quantity_out, balance_after, cost_price, notes, created_by
      ) values (
        v_shop_id, v_branch_id, v_product_id, 'opening', 'product', v_product_id,
        v_opening, 0, v_opening, coalesce((p_payload->>'purchase_price')::numeric,0), 'Opening stock', v_user_id
      );
    end if;
  else
    select * into v_existing from public.products
    where id = p_product_id and shop_id = v_shop_id for update;
    if not found then raise exception 'Product not found'; end if;
    v_product_id := v_existing.id;

    update public.products set
      category_id = v_category_id,
      brand_id = v_brand_id,
      unit_id = v_unit_id,
      name = btrim(p_payload->>'name'),
      sku = nullif(btrim(p_payload->>'sku'),''),
      barcode = nullif(btrim(p_payload->>'barcode'),''),
      description = nullif(btrim(p_payload->>'description'),''),
      image_url = case when v_replace_image then nullif(p_payload->>'image_url','') else v_existing.image_url end,
      purchase_price = coalesce((p_payload->>'purchase_price')::numeric,0),
      selling_price = (p_payload->>'selling_price')::numeric,
      mrp = nullif(p_payload->>'mrp','')::numeric,
      tax_rate = coalesce((p_payload->>'tax_rate')::numeric,0),
      minimum_stock = coalesce((p_payload->>'minimum_stock')::numeric,0),
      track_stock = coalesce((p_payload->>'track_stock')::boolean,true),
      is_active = coalesce((p_payload->>'is_active')::boolean,true),
      batch_number = nullif(btrim(p_payload->>'batch_number'),''),
      expiry_date = nullif(p_payload->>'expiry_date','')::date,
      serial_tracking = coalesce((p_payload->>'serial_tracking')::boolean,false),
      updated_at = now()
    where id = v_product_id;
  end if;

  delete from public.product_suppliers where product_id = v_product_id and shop_id = v_shop_id;
  if v_supplier_id is not null then
    insert into public.product_suppliers(shop_id, product_id, supplier_id)
    values(v_shop_id, v_product_id, v_supplier_id);
  end if;

  return jsonb_build_object('id', v_product_id, 'mode', case when p_product_id is null then 'created' else 'updated' end);
exception
  when unique_violation then
    if sqlerrm ilike '%sku%' then raise exception 'SKU already exists'; end if;
    if sqlerrm ilike '%barcode%' then raise exception 'Barcode already exists'; end if;
    raise;
end;
$$;

create or replace function public.billnivo_set_product_active(p_product_id uuid, p_active boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare v_shop_id uuid; v_role text;
begin
  select su.shop_id, su.role into v_shop_id, v_role from public.shop_users su
  where su.user_id = auth.uid() and su.is_active = true order by su.created_at asc limit 1;
  if v_shop_id is null or v_role not in ('owner','admin','manager','inventory') then raise exception 'Permission denied'; end if;
  update public.products set is_active = p_active, updated_at = now()
  where id = p_product_id and shop_id = v_shop_id;
  if not found then raise exception 'Product not found'; end if;
end;
$$;

create or replace function public.billnivo_delete_or_archive_product(p_product_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare v_shop_id uuid; v_role text; v_used boolean;
begin
  select su.shop_id, su.role into v_shop_id, v_role from public.shop_users su
  where su.user_id = auth.uid() and su.is_active = true order by su.created_at asc limit 1;
  if v_shop_id is null or v_role not in ('owner','admin','manager','inventory') then raise exception 'Permission denied'; end if;
  if not exists(select 1 from public.products where id=p_product_id and shop_id=v_shop_id) then raise exception 'Product not found'; end if;

  select exists(select 1 from public.invoice_items where product_id=p_product_id and shop_id=v_shop_id)
      or exists(select 1 from public.purchase_items where product_id=p_product_id and shop_id=v_shop_id)
      or exists(select 1 from public.stock_ledger where product_id=p_product_id and shop_id=v_shop_id)
  into v_used;

  if v_used then
    update public.products set is_active=false, updated_at=now() where id=p_product_id and shop_id=v_shop_id;
    return jsonb_build_object('action','archived');
  end if;

  delete from public.products where id=p_product_id and shop_id=v_shop_id;
  return jsonb_build_object('action','deleted');
end;
$$;

create or replace function public.billnivo_delete_or_archive_category(p_category_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare v_shop_id uuid; v_role text; v_count bigint;
begin
  select su.shop_id, su.role into v_shop_id, v_role from public.shop_users su
  where su.user_id = auth.uid() and su.is_active = true order by su.created_at asc limit 1;
  if v_shop_id is null or v_role not in ('owner','admin','manager','inventory') then raise exception 'Permission denied'; end if;
  if not exists(select 1 from public.categories where id=p_category_id and shop_id=v_shop_id) then raise exception 'Category not found'; end if;
  select count(*) into v_count from public.products where category_id=p_category_id and shop_id=v_shop_id;
  if v_count > 0 then
    update public.categories set is_active=false, updated_at=now() where id=p_category_id and shop_id=v_shop_id;
    return jsonb_build_object('action','archived');
  end if;
  delete from public.categories where id=p_category_id and shop_id=v_shop_id;
  return jsonb_build_object('action','deleted');
end;
$$;

create or replace function public.billnivo_import_products(p_rows jsonb)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare v_row jsonb; v_count integer := 0;
begin
  if jsonb_typeof(p_rows) <> 'array' then raise exception 'Import payload must be an array'; end if;
  if jsonb_array_length(p_rows) > 1000 then raise exception 'Maximum 1000 products per import'; end if;
  for v_row in select value from jsonb_array_elements(p_rows) loop
    perform public.billnivo_save_product(null, v_row);
    v_count := v_count + 1;
  end loop;
  return v_count;
end;
$$;

grant execute on function public.billnivo_product_list(text,uuid,uuid,text,text,text,integer,integer) to authenticated;
grant execute on function public.billnivo_product_stats() to authenticated;
grant execute on function public.billnivo_category_list() to authenticated;
grant execute on function public.billnivo_save_product(uuid,jsonb) to authenticated;
grant execute on function public.billnivo_set_product_active(uuid,boolean) to authenticated;
grant execute on function public.billnivo_delete_or_archive_product(uuid) to authenticated;
grant execute on function public.billnivo_delete_or_archive_category(uuid) to authenticated;
grant execute on function public.billnivo_import_products(jsonb) to authenticated;

```


## 10. Exact path before every code block

Every code block above is preceded by its complete project path and its NEW/UPDATE status where applicable.

## 11. Supabase SELECT logic

`getProductList()` calls `billnivo_product_list(...)`. PostgreSQL resolves the authenticated user's active `shop_users` membership and applies `shop_id` before search/filter/sort/pagination. Product name, SKU and barcode search therefore executes in PostgreSQL. Category, brand, stock state and active status are also database predicates. Low stock is calculated correctly in SQL with `current_stock > 0 AND current_stock <= minimum_stock` instead of filtering only the current browser page.

Dashboard metrics are calculated by `billnivo_product_stats()` using PostgreSQL numeric values. Product detail reads are additionally constrained by both product id and authenticated shop id.

## 12. Supabase INSERT logic

Product creation is performed by `billnivo_save_product(NULL, payload)`. The function independently resolves `auth.uid()`, `shop_id`, `branch_id` and role, validates related category/brand/unit/supplier ownership, inserts the product, creates its supplier relationship, and writes the opening stock into `stock_ledger` in the same database transaction.

CSV import is sent to `billnivo_import_products(jsonb)`. The entire import is transactional; invalid/duplicate rows roll back rather than leaving half-imported product/stock data.

## 13. Supabase UPDATE logic

`billnivo_save_product(productId, payload)` locks and updates only a product belonging to the authenticated shop. Ordinary product editing does not silently rewrite `current_stock` or historical opening-stock movement. Stock-changing operations remain the responsibility of Purchase/POS/Inventory transactional logic.

Product active/inactive state uses `billnivo_set_product_active(...)` with the same server-side tenant/role enforcement.

## 14. DELETE / archive logic

`billnivo_delete_or_archive_product(...)` checks `invoice_items`, `purchase_items` and `stock_ledger`. If the product has transaction history, it is archived (`is_active=false`) instead of being destructively deleted. A never-used product can be hard deleted. Category deletion uses the same pattern: categories referenced by products are archived.

## 15. Search / filter / pagination logic

The Products page stores filters in URL query parameters. Search is debounced by the client filter component, then the Server Component reloads from PostgreSQL. Pagination uses `LIMIT/OFFSET` inside the RPC; the browser never downloads the complete product table just to paginate it. Sorting is also executed in PostgreSQL.

## 16. Authentication and shop_id isolation

```text
auth.getUser()
   ↓
shop_users (is_active=true)
   ↓
shop_id + branch_id + role
   ↓
Product query / mutation
   ↓
RLS + function-level authorization
```

No Product Management action accepts a browser-supplied trusted `shop_id`. Read access is available to active shop members because Cashier/POS users need product search. Product mutation is restricted to Owner, Admin, Manager and Inventory Staff.

## 17. DATABASE CHANGES REQUIRED / RLS

Apply `supabase/migrations/20260811_product_management.sql`.

The supplied base schema already contains all core Product Management fields, including `current_stock`, `minimum_stock`, SKU/barcode unique indexes and product-category/brand/unit relationships. The reference UI additionally shows supplier selection plus Batch, Expiry Date and Serial Tracking. The base schema has no direct supplier relationship and no batch/expiry/serial fields, so the migration explicitly adds:

```text
product_suppliers
products.batch_number
products.expiry_date
products.serial_tracking
```

It also creates/updates the `product-images` Storage bucket policies, tenant-aware Product/lookup RLS, indexes, and the required Product RPC functions. No `product_stock` or dashboard table is added.

## 18. How to run / test

1. Back up the database.
2. Apply `supabase/migrations/20260811_product_management.sql` through the normal Supabase migration workflow.
3. Copy the ZIP overlay into the existing Billnivo project root.
4. Confirm the two existing public Supabase environment variables are set.
5. Start Billnivo with its existing development command (`npm run dev`).
6. Sign in as an Owner/Admin/Manager/Inventory user.
7. Open `/products`.
8. Test add, edit, view, archive/delete, filters, import/export, categories and barcode printing.
9. Verify a newly created product with opening stock creates both `products.current_stock` and an `opening` entry in `stock_ledger`.
10. Sign in to another shop and verify the first shop's products are inaccessible.

## 19. CRUD testing checklist

- [ ] Unauthenticated user is redirected to login.
- [ ] Products are limited to authenticated `shop_id`.
- [ ] User cannot open another shop's product UUID.
- [ ] Cashier can search/read products but cannot mutate product master data.
- [ ] Owner/Admin/Manager/Inventory can add products.
- [ ] Required Product Name validation works.
- [ ] Selling Price > 0 validation works.
- [ ] Purchase Price >= 0 validation works.
- [ ] Duplicate SKU is rejected per shop.
- [ ] Duplicate Barcode is rejected per shop.
- [ ] Product image validates type and 2 MB limit.
- [ ] Product image uploads to the tenant path.
- [ ] Opening stock creates a matching `stock_ledger` opening row.
- [ ] Product editing does not silently rewrite current stock.
- [ ] Category/Brand/Unit/Supplier must belong to the same shop.
- [ ] Product name/SKU/barcode search runs server-side.
- [ ] Category/Brand filters run server-side.
- [ ] In Stock/Low Stock/Out of Stock filters are correct.
- [ ] Active/Inactive filter works.
- [ ] Sorting runs in PostgreSQL.
- [ ] Pagination runs in PostgreSQL.
- [ ] Product totals/stock investment/low/out-of-stock metrics use real records.
- [ ] CSV export downloads real shop data.
- [ ] CSV import creates real products and opening ledger entries transactionally.
- [ ] Category add/edit works.
- [ ] Used category archives instead of destructive deletion.
- [ ] Unused category can be deleted.
- [ ] Product used by purchase/invoice/ledger archives instead of destructive deletion.
- [ ] Never-used product can be deleted.
- [ ] Bulk product selection opens barcode printing.
- [ ] Barcode preview uses actual SKU/barcode/product/price data.
- [ ] Browser print opens printable labels.
- [ ] Loading state renders.
- [ ] Empty state renders.
- [ ] Error/retry state renders.
- [ ] Success and validation error messages render.
- [ ] Light and dark themes use the existing Billnivo theme.
- [ ] Desktop/tablet/mobile layouts do not create page-level horizontal overflow.
- [ ] No service-role key is exposed.
- [ ] No mock business data remains.

### Final verification notes

The generated Product Management TypeScript/TSX files were syntax-checked with the installed TypeScript compiler parser and returned zero syntax diagnostics. A whole-project `tsc --noEmit` still stops on unrelated pre-existing parser errors in `src/app/suppliers/9.ts` and `src/components/purchases/purchase-table.tsx`; this Product Management overlay does not modify those files.
