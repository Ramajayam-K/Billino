# Billnivo — Inventory & Stock Management: Complete Code

This document contains the complete new/updated files for the Inventory & Stock Management module.

File: src/types/inventory.ts

```ts
export type InventoryRole =
  | "owner"
  | "admin"
  | "manager"
  | "cashier"
  | "inventory"
  | "accountant";

export type Numeric = string | number;

export type InventoryStockStatus =
  | "all"
  | "in_stock"
  | "low_stock"
  | "out_of_stock";

export type InventorySort =
  | "name_asc"
  | "name_desc"
  | "stock_asc"
  | "stock_desc"
  | "investment_desc"
  | "updated_desc";

export interface InventoryShopContext {
  userId: string;
  shopId: string;
  branchId: string | null;
  role: InventoryRole;
}

export interface InventoryFilters {
  query?: string;
  categoryId?: string;
  supplierId?: string;
  status?: InventoryStockStatus;
  sort?: InventorySort;
  page?: number;
  pageSize?: number;
}

export interface InventoryListItem {
  id: string;
  name: string;
  sku: string | null;
  barcode: string | null;
  image_url: string | null;
  category_id: string | null;
  category_name: string | null;
  unit_name: string | null;
  current_stock: Numeric;
  minimum_stock: Numeric;
  purchase_price: Numeric;
  selling_price: Numeric;
  stock_investment: Numeric;
  potential_sales_value: Numeric;
  track_stock: boolean;
  is_active: boolean;
  updated_at: string;
  total_count: number;
}

export interface InventoryListResult {
  products: InventoryListItem[];
  count: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface InventoryStats {
  total_products: number;
  total_stock_units: Numeric;
  stock_investment: Numeric;
  potential_sales_value: Numeric;
  low_stock_count: number;
  out_of_stock_count: number;
}

export interface InventoryLookupOption {
  id: string;
  name: string;
}

export interface InventoryFilterOptions {
  categories: InventoryLookupOption[];
  suppliers: InventoryLookupOption[];
}

export type StockTransactionType =
  | "opening"
  | "purchase"
  | "sale"
  | "sales_return"
  | "purchase_return"
  | "adjustment_in"
  | "adjustment_out"
  | "damaged"
  | "lost"
  | "expired"
  | "transfer_in"
  | "transfer_out";

export interface StockLedgerEntry {
  id: string;
  product_id: string;
  product_name: string;
  sku: string | null;
  transaction_type: StockTransactionType;
  reference_type: string | null;
  reference_id: string | null;
  reference_number: string | null;
  quantity_in: Numeric;
  quantity_out: Numeric;
  balance_after: Numeric;
  cost_price: Numeric | null;
  notes: string | null;
  created_by: string | null;
  created_by_name: string | null;
  created_at: string;
  total_count: number;
}

export interface StockLedgerFilters {
  query?: string;
  transactionType?: "all" | StockTransactionType;
  productId?: string;
  page?: number;
  pageSize?: number;
}

export interface StockLedgerResult {
  entries: StockLedgerEntry[];
  count: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface InventoryProductDetail {
  id: string;
  name: string;
  sku: string | null;
  barcode: string | null;
  image_url: string | null;
  category_name: string | null;
  brand_name: string | null;
  unit_name: string | null;
  current_stock: Numeric;
  opening_stock: Numeric;
  minimum_stock: Numeric;
  purchase_price: Numeric;
  selling_price: Numeric;
  track_stock: boolean;
  is_active: boolean;
  stock_investment: Numeric;
  potential_sales_value: Numeric;
}

export type AdjustmentDirection = "increase" | "decrease";
export type AdjustmentReason =
  | "correction"
  | "damaged"
  | "lost"
  | "expired"
  | "return"
  | "other";

export interface StockAdjustmentInput {
  productId: string;
  direction: AdjustmentDirection;
  quantity: string;
  reason: AdjustmentReason;
  notes: string;
}

export interface InventoryActionResult {
  ok: boolean;
  message: string;
  newStock?: Numeric;
  ledgerId?: string;
  fieldErrors?: Record<string, string>;
}

export interface ProductAdjustmentSearchItem {
  id: string;
  name: string;
  sku: string | null;
  barcode: string | null;
  current_stock: Numeric;
  minimum_stock: Numeric;
  unit_name: string | null;
}

```

File: src/validations/inventory.ts

```ts
import type {
  AdjustmentDirection,
  AdjustmentReason,
  StockAdjustmentInput,
} from "@/types/inventory";

const directions: AdjustmentDirection[] = ["increase", "decrease"];
const reasons: AdjustmentReason[] = [
  "correction",
  "damaged",
  "lost",
  "expired",
  "return",
  "other",
];

export function validateStockAdjustment(input: StockAdjustmentInput) {
  const errors: Record<string, string> = {};
  const productId = input.productId.trim();
  const direction = input.direction;
  const reason = input.reason;
  const notes = input.notes.trim();
  const quantity = Number(input.quantity);

  if (!productId) {
    errors.productId = "Select a product.";
  }

  if (!directions.includes(direction)) {
    errors.direction = "Choose increase or decrease.";
  }

  if (!Number.isFinite(quantity) || quantity <= 0) {
    errors.quantity = "Quantity must be greater than zero.";
  }

  if (!reasons.includes(reason)) {
    errors.reason = "Choose a valid adjustment reason.";
  }

  if (notes.length > 500) {
    errors.notes = "Notes cannot exceed 500 characters.";
  }

  if (Object.keys(errors).length) {
    return { errors };
  }

  return {
    errors,
    data: {
      productId,
      direction,
      quantity,
      reason,
      notes: notes || null,
    },
  };
}

```

File: src/services/inventory/auth.ts

```ts
import "server-only";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type {
  InventoryRole,
  InventoryShopContext,
} from "@/types/inventory";

export type InventoryPermission = "read" | "adjust";

const permissions: Record<InventoryPermission, InventoryRole[]> = {
  read: ["owner", "admin", "manager", "inventory", "accountant"],
  adjust: ["owner", "admin", "manager", "inventory"],
};

export async function requireInventoryContext(
  permission: InventoryPermission = "read",
): Promise<InventoryShopContext> {
  const supabase = await createClient();
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    redirect("/login");
  }

  const { data: membership, error } = await supabase
    .from("shop_users")
    .select("shop_id,branch_id,role,is_active")
    .eq("user_id", user.id)
    .eq("is_active", true)
    .limit(1)
    .maybeSingle();

  if (error) {
    console.error("Inventory shop access lookup failed", error);
    throw new Error("Unable to verify your Billnivo account.");
  }

  if (!membership) {
    throw new Error("No active shop is assigned to this account.");
  }

  const role = membership.role as InventoryRole;

  if (!permissions[permission].includes(role)) {
    throw new Error("You do not have permission to perform this action.");
  }

  return {
    userId: user.id,
    shopId: membership.shop_id,
    branchId: membership.branch_id ?? null,
    role,
  };
}

```

File: src/services/inventory/queries.ts

```ts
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

```

File: src/services/inventory/mutations.ts

```ts
"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireInventoryContext } from "@/services/inventory/auth";
import { searchAdjustmentProducts } from "@/services/inventory/queries";
import { validateStockAdjustment } from "@/validations/inventory";
import type {
  InventoryActionResult,
  StockAdjustmentInput,
} from "@/types/inventory";

function friendlyError(message?: string) {
  const value = (message ?? "").toLowerCase();

  if (value.includes("insufficient stock")) {
    return "Adjustment quantity cannot exceed available stock.";
  }
  if (value.includes("permission denied")) {
    return "You do not have permission to adjust stock.";
  }
  if (value.includes("product not found")) {
    return "Product could not be found in your shop.";
  }
  if (value.includes("inactive product")) {
    return "Stock cannot be adjusted for an inactive product.";
  }

  return "Unable to adjust stock. Please try again.";
}

export async function adjustStockAction(
  input: StockAdjustmentInput,
): Promise<InventoryActionResult> {
  const parsed = validateStockAdjustment(input);

  if (!parsed.data) {
    return {
      ok: false,
      message: "Please correct the highlighted fields.",
      fieldErrors: parsed.errors,
    };
  }

  const { shopId, branchId } = await requireInventoryContext("adjust");
  const supabase = await createClient();

  const { data, error } = await supabase.rpc("billnivo_adjust_stock", {
    p_shop_id: shopId,
    p_branch_id: branchId,
    p_product_id: parsed.data.productId,
    p_direction: parsed.data.direction,
    p_quantity: parsed.data.quantity,
    p_reason: parsed.data.reason,
    p_notes: parsed.data.notes,
  });

  if (error) {
    console.error("Stock adjustment failed", {
      code: error.code,
      message: error.message,
    });
    return { ok: false, message: friendlyError(error.message) };
  }

  const result = Array.isArray(data) ? data[0] : data;

  revalidatePath("/inventory");
  revalidatePath("/inventory/ledger");
  revalidatePath(`/inventory/${parsed.data.productId}`);

  return {
    ok: true,
    message: "Stock adjusted successfully.",
    newStock: result?.new_stock,
    ledgerId: result?.ledger_id,
  };
}

export async function searchAdjustmentProductsAction(query: string) {
  try {
    const products = await searchAdjustmentProducts(query);
    return { ok: true as const, products };
  } catch (error) {
    console.error("Search adjustment products action failed", error);
    return {
      ok: false as const,
      products: [],
      message: "Unable to search products.",
    };
  }
}

```

File: src/components/inventory/inventory-ui.tsx

```tsx
"use client";

import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  Boxes,
  PackageSearch,
} from "lucide-react";
import Link from "next/link";
import { cn } from "@/lib/utils";
import type { Numeric, StockTransactionType } from "@/types/inventory";

export function formatNumber(value: Numeric, maximumFractionDigits = 3) {
  return new Intl.NumberFormat("en-IN", { maximumFractionDigits }).format(
    Number(value ?? 0),
  );
}

export function formatMoney(value: Numeric) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(Number(value ?? 0));
}

export function stockStatus(current: Numeric, minimum: Numeric) {
  const currentValue = Number(current ?? 0);
  const minimumValue = Number(minimum ?? 0);
  if (currentValue <= 0) return "out_of_stock" as const;
  if (currentValue <= minimumValue) return "low_stock" as const;
  return "in_stock" as const;
}

export function StockStatusBadge({
  current,
  minimum,
}: {
  current: Numeric;
  minimum: Numeric;
}) {
  const status = stockStatus(current, minimum);
  const config = {
    in_stock: {
      label: "In Stock",
      className:
        "bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-400",
    },
    low_stock: {
      label: "Low Stock",
      className:
        "bg-amber-50 text-amber-600 dark:bg-amber-500/10 dark:text-amber-400",
    },
    out_of_stock: {
      label: "Out of Stock",
      className:
        "bg-rose-50 text-rose-600 dark:bg-rose-500/10 dark:text-rose-400",
    },
  }[status];

  return (
    <span
      className={cn(
        "inline-flex whitespace-nowrap rounded-full px-2 py-1 text-[10px] font-medium",
        config.className,
      )}
    >
      {config.label}
    </span>
  );
}

export function transactionLabel(type: StockTransactionType) {
  return (
    {
      opening: "Opening Stock",
      purchase: "Purchase",
      sale: "Sale",
      sales_return: "Sales Return",
      purchase_return: "Purchase Return",
      adjustment_in: "Adjustment In",
      adjustment_out: "Adjustment Out",
      damaged: "Damaged",
      lost: "Lost",
      expired: "Expired",
      transfer_in: "Transfer In",
      transfer_out: "Transfer Out",
    } satisfies Record<StockTransactionType, string>
  )[type];
}

export function MovementValue({ incoming, outgoing }: { incoming: Numeric; outgoing: Numeric }) {
  const valueIn = Number(incoming ?? 0);
  const valueOut = Number(outgoing ?? 0);

  if (valueIn > 0) {
    return (
      <span className="inline-flex items-center gap-1 font-medium text-emerald-600 dark:text-emerald-400">
        <ArrowUpRight className="size-3" />+{formatNumber(valueIn)}
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1 font-medium text-rose-600 dark:text-rose-400">
      <ArrowDownRight className="size-3" />-{formatNumber(valueOut)}
    </span>
  );
}

export function InventoryEmptyState({ filtered = false }: { filtered?: boolean }) {
  return (
    <div className="grid min-h-72 place-items-center px-6 py-12 text-center">
      <div>
        <div className="mx-auto grid size-16 place-items-center rounded-2xl bg-slate-100 text-slate-400 dark:bg-slate-800">
          {filtered ? <PackageSearch className="size-8" /> : <Boxes className="size-8" />}
        </div>
        <h3 className="mt-4 text-sm font-semibold text-slate-900 dark:text-white">
          {filtered ? "No matching inventory" : "No inventory found"}
        </h3>
        <p className="mx-auto mt-1 max-w-sm text-xs leading-5 text-slate-500 dark:text-slate-400">
          {filtered
            ? "Try changing your search or filters."
            : "Add products from Product Management to start tracking inventory."}
        </p>
        {!filtered && (
          <Link
            href="/products/add"
            className="mt-4 inline-flex h-9 items-center rounded-md bg-gradient-to-r from-indigo-600 to-violet-600 px-4 text-xs font-medium text-white"
          >
            Add Product
          </Link>
        )}
      </div>
    </div>
  );
}

export function LowStockAlert({ count }: { count: number }) {
  if (count <= 0) return null;
  return (
    <div className="mb-3 flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-700 dark:border-amber-500/20 dark:bg-amber-500/10 dark:text-amber-300">
      <AlertTriangle className="size-4 shrink-0" />
      <span><strong>{count}</strong> low stock item{count === 1 ? "" : "s"} require reordering soon.</span>
    </div>
  );
}

```

File: src/components/inventory/inventory-stats.tsx

```tsx
import {
  AlertTriangle,
  Boxes,
  IndianRupee,
  PackageCheck,
  PackageX,
  TrendingUp,
} from "lucide-react";
import { Card } from "@/components/ui/primitives";
import { formatMoney, formatNumber } from "@/components/inventory/inventory-ui";
import type { InventoryStats } from "@/types/inventory";

const items = [
  { key: "total_products", label: "Total Products", note: "Active products", icon: PackageCheck },
  { key: "total_stock_units", label: "Total Stock Units", note: "Across all products", icon: Boxes },
  { key: "stock_investment", label: "Stock Investment", note: "At purchase cost", icon: IndianRupee },
  { key: "potential_sales_value", label: "Potential Sales Value", note: "At selling price", icon: TrendingUp },
  { key: "low_stock_count", label: "Low Stock", note: "Needs attention", icon: AlertTriangle },
  { key: "out_of_stock_count", label: "Out of Stock", note: "Currently unavailable", icon: PackageX },
] as const;

export function InventoryStatsCards({ stats }: { stats: InventoryStats }) {
  return (
    <div className="grid grid-cols-2 gap-2.5 md:grid-cols-3 xl:grid-cols-6">
      {items.map((item) => {
        const Icon = item.icon;
        const value = stats[item.key];
        const formatted = item.key.includes("investment") || item.key.includes("value")
          ? formatMoney(value)
          : formatNumber(value, 0);
        return (
          <Card key={item.key} className="p-3.5 shadow-sm">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[9px] font-medium text-slate-400">{item.label}</p>
                <p className="mt-1 truncate text-base font-semibold tracking-tight text-slate-900 dark:text-white">{formatted}</p>
                <p className="mt-1 text-[9px] text-slate-400">{item.note}</p>
              </div>
              <div className="grid size-8 shrink-0 place-items-center rounded-lg bg-indigo-50 text-indigo-600 dark:bg-indigo-500/10 dark:text-indigo-300">
                <Icon className="size-4" />
              </div>
            </div>
          </Card>
        );
      })}
    </div>
  );
}

```

File: src/components/inventory/inventory-filters.tsx

```tsx
"use client";

import { Filter, Search, X } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Input, Select } from "@/components/ui/primitives";
import type { InventoryFilterOptions } from "@/types/inventory";

export function InventoryFilters({ options }: { options: InventoryFilterOptions }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [query, setQuery] = useState(searchParams.get("query") ?? "");

  function setParam(key: string, value: string) {
    const params = new URLSearchParams(searchParams.toString());
    if (value && value !== "all") params.set(key, value);
    else params.delete(key);
    params.delete("page");
    router.replace(`${pathname}?${params.toString()}`);
  }

  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (query !== (searchParams.get("query") ?? "")) setParam("query", query.trim());
    }, 350);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query]);

  const hasFilters = ["query", "category", "supplier", "status", "sort"].some((key) => searchParams.has(key));

  return (
    <div className="flex flex-col gap-2 border-b border-slate-200 p-3 dark:border-slate-800 lg:flex-row lg:items-center">
      <div className="relative min-w-0 flex-1 lg:max-w-[280px]">
        <Search className="absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-slate-400" />
        <Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search product / SKU / barcode" className="pl-9 text-[11px]" />
      </div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:flex lg:flex-1">
        <Select value={searchParams.get("category") ?? "all"} onChange={(event) => setParam("category", event.target.value)} className="text-[11px] lg:max-w-[180px]">
          <option value="all">All Categories</option>
          {options.categories.map((option) => <option key={option.id} value={option.id}>{option.name}</option>)}
        </Select>
        <Select value={searchParams.get("status") ?? "all"} onChange={(event) => setParam("status", event.target.value)} className="text-[11px] lg:max-w-[165px]">
          <option value="all">All Stock Status</option>
          <option value="in_stock">In Stock</option>
          <option value="low_stock">Low Stock</option>
          <option value="out_of_stock">Out of Stock</option>
        </Select>
        <Select value={searchParams.get("supplier") ?? "all"} onChange={(event) => setParam("supplier", event.target.value)} className="text-[11px] lg:max-w-[180px]">
          <option value="all">All Suppliers</option>
          {options.suppliers.map((option) => <option key={option.id} value={option.id}>{option.name}</option>)}
        </Select>
        <Select value={searchParams.get("sort") ?? "name_asc"} onChange={(event) => setParam("sort", event.target.value)} className="text-[11px] lg:max-w-[170px]">
          <option value="name_asc">Name A–Z</option>
          <option value="name_desc">Name Z–A</option>
          <option value="stock_desc">Stock High–Low</option>
          <option value="stock_asc">Stock Low–High</option>
          <option value="investment_desc">Investment High–Low</option>
          <option value="updated_desc">Recently Updated</option>
        </Select>
      </div>
      <button type="button" onClick={() => router.replace(pathname)} disabled={!hasFilters} className="inline-flex h-9 items-center justify-center gap-1.5 rounded-md border border-slate-200 px-3 text-[11px] text-slate-600 disabled:opacity-40 dark:border-slate-700 dark:text-slate-300">
        {hasFilters ? <X className="size-3.5" /> : <Filter className="size-3.5" />} Clear
      </button>
    </div>
  );
}

```

File: src/components/inventory/inventory-table.tsx

```tsx
import { Eye, MoreVertical } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { InventoryEmptyState, StockStatusBadge, formatMoney, formatNumber } from "@/components/inventory/inventory-ui";
import type { InventoryListItem } from "@/types/inventory";

export function InventoryTable({
  products,
  filtered,
}: {
  products: InventoryListItem[];
  filtered: boolean;
}) {
  if (!products.length) return <InventoryEmptyState filtered={filtered} />;

  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[1080px] border-collapse text-left">
        <thead>
          <tr className="border-b border-slate-200 bg-slate-50/70 text-[9px] uppercase tracking-wide text-slate-400 dark:border-slate-800 dark:bg-slate-950/30">
            {[
              "Product",
              "SKU",
              "Category",
              "Available Stock",
              "Purchase Cost",
              "Selling Price",
              "Stock Investment",
              "Reorder Level",
              "Status",
              "Actions",
            ].map((heading) => (
              <th key={heading} className="whitespace-nowrap px-3 py-3 font-medium">{heading}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {products.map((product) => (
            <tr key={product.id} className="border-b border-slate-100 text-[11px] last:border-0 hover:bg-slate-50/70 dark:border-slate-800/70 dark:hover:bg-slate-800/30">
              <td className="px-3 py-2.5">
                <Link href={`/inventory/${product.id}`} className="flex items-center gap-2.5">
                  <div className="relative grid size-8 shrink-0 place-items-center overflow-hidden rounded-md bg-slate-100 text-[9px] font-semibold text-slate-400 dark:bg-slate-800">
                    {product.image_url ? (
                      <Image src={product.image_url} alt="" fill sizes="32px" className="object-cover" />
                    ) : (
                      product.name.slice(0, 2).toUpperCase()
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="max-w-[190px] truncate font-medium text-slate-800 dark:text-slate-100">{product.name}</p>
                    {product.barcode && <p className="mt-0.5 max-w-[190px] truncate text-[9px] text-slate-400">{product.barcode}</p>}
                  </div>
                </Link>
              </td>
              <td className="px-3 py-2.5 text-slate-500 dark:text-slate-400">{product.sku || "—"}</td>
              <td className="px-3 py-2.5 text-slate-500 dark:text-slate-400">{product.category_name || "—"}</td>
              <td className="px-3 py-2.5 font-medium">{formatNumber(product.current_stock)} {product.unit_name ?? ""}</td>
              <td className="px-3 py-2.5">{formatMoney(product.purchase_price)}</td>
              <td className="px-3 py-2.5">{formatMoney(product.selling_price)}</td>
              <td className="px-3 py-2.5 font-medium">{formatMoney(product.stock_investment)}</td>
              <td className="px-3 py-2.5">{formatNumber(product.minimum_stock)} {product.unit_name ?? ""}</td>
              <td className="px-3 py-2.5"><StockStatusBadge current={product.current_stock} minimum={product.minimum_stock} /></td>
              <td className="px-3 py-2.5">
                <Link href={`/inventory/${product.id}`} className="inline-flex size-8 items-center justify-center rounded-md border border-slate-200 text-slate-500 hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800" title="View stock detail">
                  <Eye className="size-3.5" />
                  <span className="sr-only">View {product.name}</span>
                </Link>
                <span className="ml-1 inline-flex size-8 items-center justify-center text-slate-300"><MoreVertical className="size-3.5" /></span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

```

File: src/components/inventory/pagination.tsx

```tsx
import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";

export function InventoryPagination({
  pathname,
  params,
  page,
  pageSize,
  count,
  totalPages,
}: {
  pathname: string;
  params: Record<string, string | undefined>;
  page: number;
  pageSize: number;
  count: number;
  totalPages: number;
}) {
  if (!count) return null;

  function href(nextPage: number) {
    const search = new URLSearchParams();
    Object.entries(params).forEach(([key, value]) => {
      if (key !== "page" && value) search.set(key, value);
    });
    search.set("page", String(nextPage));
    return `${pathname}?${search.toString()}`;
  }

  return (
    <div className="flex flex-col gap-2 border-t border-slate-200 px-3 py-3 sm:flex-row sm:items-center dark:border-slate-800">
      <p className="text-[9px] text-slate-400">
        Showing {(page - 1) * pageSize + 1} to {Math.min(page * pageSize, count)} of {count} records
      </p>
      <div className="flex items-center gap-1 sm:ml-auto">
        <Link href={href(Math.max(1, page - 1))} className={page <= 1 ? "pointer-events-none opacity-40" : ""}>
          <span className="grid size-8 place-items-center rounded-md border border-slate-200 dark:border-slate-700"><ChevronLeft className="size-3.5" /></span>
        </Link>
        <span className="grid size-8 place-items-center rounded-md bg-indigo-600 text-[10px] text-white">{page}</span>
        <span className="px-1 text-[9px] text-slate-400">of {totalPages}</span>
        <Link href={href(Math.min(totalPages, page + 1))} className={page >= totalPages ? "pointer-events-none opacity-40" : ""}>
          <span className="grid size-8 place-items-center rounded-md border border-slate-200 dark:border-slate-700"><ChevronRight className="size-3.5" /></span>
        </Link>
      </div>
    </div>
  );
}

```

File: src/components/inventory/stock-ledger-table.tsx

```tsx
import { Inbox } from "lucide-react";
import Link from "next/link";
import { MovementValue, formatNumber, transactionLabel } from "@/components/inventory/inventory-ui";
import type { StockLedgerEntry } from "@/types/inventory";

function dateTime(value: string) {
  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
}

export function StockLedgerTable({ entries, showProduct = false }: { entries: StockLedgerEntry[]; showProduct?: boolean }) {
  if (!entries.length) {
    return (
      <div className="grid min-h-56 place-items-center p-8 text-center">
        <div>
          <Inbox className="mx-auto size-8 text-slate-300" />
          <p className="mt-3 text-sm font-medium">No stock movements found</p>
          <p className="mt-1 text-xs text-slate-400">Stock ledger entries will appear here after inventory changes.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[930px] border-collapse text-left">
        <thead>
          <tr className="border-b border-slate-200 bg-slate-50/70 text-[9px] uppercase tracking-wide text-slate-400 dark:border-slate-800 dark:bg-slate-950/30">
            <th className="px-3 py-3 font-medium">Date</th>
            {showProduct && <th className="px-3 py-3 font-medium">Product</th>}
            <th className="px-3 py-3 font-medium">Transaction Type</th>
            <th className="px-3 py-3 font-medium">Reference</th>
            <th className="px-3 py-3 font-medium">Movement</th>
            <th className="px-3 py-3 font-medium">Balance</th>
            <th className="px-3 py-3 font-medium">User</th>
            <th className="px-3 py-3 font-medium">Notes</th>
          </tr>
        </thead>
        <tbody>
          {entries.map((entry) => (
            <tr key={entry.id} className="border-b border-slate-100 text-[10px] last:border-0 dark:border-slate-800/70">
              <td className="whitespace-nowrap px-3 py-2.5 text-slate-500 dark:text-slate-400">{dateTime(entry.created_at)}</td>
              {showProduct && (
                <td className="px-3 py-2.5">
                  <Link href={`/inventory/${entry.product_id}`} className="font-medium text-slate-800 hover:text-indigo-600 dark:text-slate-100">{entry.product_name}</Link>
                  <p className="mt-0.5 text-[9px] text-slate-400">{entry.sku || "No SKU"}</p>
                </td>
              )}
              <td className="whitespace-nowrap px-3 py-2.5 font-medium">{transactionLabel(entry.transaction_type)}</td>
              <td className="whitespace-nowrap px-3 py-2.5 text-slate-500 dark:text-slate-400">{entry.reference_number || "—"}</td>
              <td className="px-3 py-2.5"><MovementValue incoming={entry.quantity_in} outgoing={entry.quantity_out} /></td>
              <td className="whitespace-nowrap px-3 py-2.5 font-medium">{formatNumber(entry.balance_after)}</td>
              <td className="whitespace-nowrap px-3 py-2.5 text-slate-500 dark:text-slate-400">{entry.created_by_name || "System"}</td>
              <td className="max-w-[240px] truncate px-3 py-2.5 text-slate-500 dark:text-slate-400" title={entry.notes ?? ""}>{entry.notes || "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

```

File: src/components/inventory/stock-adjustment-form.tsx

```tsx
"use client";

import { AlertTriangle, Minus, Plus, Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, useTransition } from "react";
import { Button, Field, Input, Textarea } from "@/components/ui/primitives";
import { useBillnivo } from "@/providers/billnivo-provider";
import {
  adjustStockAction,
  searchAdjustmentProductsAction,
} from "@/services/inventory/mutations";
import type {
  AdjustmentDirection,
  AdjustmentReason,
  InventoryProductDetail,
  ProductAdjustmentSearchItem,
} from "@/types/inventory";
import { formatNumber } from "@/components/inventory/inventory-ui";

const decreaseReasons: Array<{ value: AdjustmentReason; label: string }> = [
  { value: "correction", label: "Correction" },
  { value: "damaged", label: "Damaged" },
  { value: "lost", label: "Lost" },
  { value: "expired", label: "Expired" },
  { value: "other", label: "Other" },
];

const increaseReasons: Array<{ value: AdjustmentReason; label: string }> = [
  { value: "correction", label: "Correction" },
  { value: "return", label: "Return / Restock" },
  { value: "other", label: "Other" },
];

export function StockAdjustmentForm({
  product,
  allowProductSearch = false,
  onSuccess,
  onCancel,
}: {
  product?: InventoryProductDetail | ProductAdjustmentSearchItem | null;
  allowProductSearch?: boolean;
  onSuccess?: () => void;
  onCancel?: () => void;
}) {
  const router = useRouter();
  const { addToast } = useBillnivo();
  const [pending, startTransition] = useTransition();
  const [selected, setSelected] = useState<ProductAdjustmentSearchItem | InventoryProductDetail | null>(product ?? null);
  const [direction, setDirection] = useState<AdjustmentDirection>("increase");
  const [quantity, setQuantity] = useState("1");
  const [reason, setReason] = useState<AdjustmentReason>("correction");
  const [notes, setNotes] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [search, setSearch] = useState("");
  const [results, setResults] = useState<ProductAdjustmentSearchItem[]>([]);
  const [searching, setSearching] = useState(false);

  useEffect(() => {
    if (!allowProductSearch || selected) return;
    const timer = window.setTimeout(async () => {
      setSearching(true);
      const result = await searchAdjustmentProductsAction(search);
      setResults(result.products);
      setSearching(false);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [allowProductSearch, search, selected]);

  useEffect(() => {
    setReason("correction");
  }, [direction]);

  const currentStock = Number(selected?.current_stock ?? 0);
  const quantityValue = Number(quantity || 0);
  const newStock = useMemo(
    () => currentStock + (direction === "increase" ? quantityValue : -quantityValue),
    [currentStock, direction, quantityValue],
  );
  const reasons = direction === "increase" ? increaseReasons : decreaseReasons;

  function submit() {
    if (!selected) {
      setErrors({ productId: "Select a product." });
      return;
    }

    startTransition(async () => {
      const result = await adjustStockAction({
        productId: selected.id,
        direction,
        quantity,
        reason,
        notes,
      });

      if (!result.ok) {
        setErrors(result.fieldErrors ?? {});
        addToast("Stock adjustment failed", "error", result.message);
        return;
      }

      setErrors({});
      addToast("Stock adjusted successfully", "success", `New stock: ${formatNumber(result.newStock ?? newStock)}`);
      router.refresh();
      onSuccess?.();
    });
  }

  return (
    <div className="space-y-4">
      {allowProductSearch && !selected ? (
        <div>
          <Field label="Product" required error={errors.productId}>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-slate-400" />
              <Input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search product, SKU or barcode" className="pl-9" />
            </div>
          </Field>
          <div className="mt-2 max-h-64 overflow-y-auto rounded-lg border border-slate-200 dark:border-slate-700">
            {searching ? (
              <p className="p-3 text-xs text-slate-400">Searching products…</p>
            ) : results.length ? (
              results.map((item) => (
                <button key={item.id} type="button" onClick={() => setSelected(item)} className="flex w-full items-center justify-between gap-3 border-b border-slate-100 px-3 py-2.5 text-left last:border-0 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/60">
                  <span>
                    <span className="block text-xs font-medium">{item.name}</span>
                    <span className="mt-0.5 block text-[10px] text-slate-400">{item.sku || item.barcode || "No SKU / barcode"}</span>
                  </span>
                  <span className="text-[10px] text-slate-500">{formatNumber(item.current_stock)} {item.unit_name ?? ""}</span>
                </button>
              ))
            ) : (
              <p className="p-3 text-xs text-slate-400">No matching products.</p>
            )}
          </div>
        </div>
      ) : selected ? (
        <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-950/40">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-semibold">{selected.name}</p>
              <p className="mt-0.5 text-[10px] text-slate-400">SKU: {selected.sku || "—"}</p>
            </div>
            {allowProductSearch && (
              <button type="button" onClick={() => setSelected(null)} className="text-[10px] font-medium text-indigo-600 dark:text-indigo-300">Change</button>
            )}
          </div>
          <div className="mt-3 flex items-center justify-between text-[10px]">
            <span className="text-slate-400">Current Stock</span>
            <strong>{formatNumber(selected.current_stock)} {selected.unit_name ?? ""}</strong>
          </div>
        </div>
      ) : null}

      <div>
        <p className="mb-1.5 text-[11px] font-medium text-slate-600 dark:text-slate-300">Adjustment Type</p>
        <div className="grid grid-cols-2 gap-2">
          <button type="button" onClick={() => setDirection("increase")} className={`flex h-10 items-center justify-center gap-2 rounded-md border text-xs font-medium ${direction === "increase" ? "border-emerald-500 bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300" : "border-slate-200 dark:border-slate-700"}`}>
            <Plus className="size-4" /> Increase
          </button>
          <button type="button" onClick={() => setDirection("decrease")} className={`flex h-10 items-center justify-center gap-2 rounded-md border text-xs font-medium ${direction === "decrease" ? "border-rose-500 bg-rose-50 text-rose-700 dark:bg-rose-500/10 dark:text-rose-300" : "border-slate-200 dark:border-slate-700"}`}>
            <Minus className="size-4" /> Decrease
          </button>
        </div>
        {errors.direction && <p className="mt-1 text-[11px] text-rose-500">{errors.direction}</p>}
      </div>

      <Field label="Quantity" required error={errors.quantity}>
        <Input type="number" min="0.001" step="0.001" value={quantity} onChange={(event) => setQuantity(event.target.value)} />
      </Field>

      <Field label="Reason" required error={errors.reason}>
        <select value={reason} onChange={(event) => setReason(event.target.value as AdjustmentReason)} className="h-9 w-full rounded-md border border-slate-200 bg-white px-3 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950/60">
          {reasons.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
        </select>
      </Field>

      <Field label="Notes" error={errors.notes} hint={`${notes.length}/500`}>
        <Textarea maxLength={500} value={notes} onChange={(event) => setNotes(event.target.value)} placeholder="Add context for this stock movement…" />
      </Field>

      {selected && (
        <div className={`rounded-lg border px-3 py-2.5 text-xs ${newStock < 0 ? "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-500/20 dark:bg-rose-500/10 dark:text-rose-300" : "border-sky-200 bg-sky-50 text-sky-700 dark:border-sky-500/20 dark:bg-sky-500/10 dark:text-sky-300"}`}>
          <div className="flex items-center justify-between gap-3"><span>Current stock</span><strong>{formatNumber(currentStock)}</strong></div>
          <div className="mt-1 flex items-center justify-between gap-3"><span>New stock after adjustment</span><strong>{formatNumber(newStock)}</strong></div>
          {newStock < 0 && <p className="mt-2 flex items-center gap-1.5"><AlertTriangle className="size-3.5" /> Adjustment quantity cannot exceed available stock.</p>}
        </div>
      )}

      <div className="flex justify-end gap-2 border-t border-slate-200 pt-4 dark:border-slate-800">
        {onCancel && <Button type="button" variant="secondary" onClick={onCancel} disabled={pending}>Cancel</Button>}
        <Button type="button" loading={pending} disabled={!selected || newStock < 0} onClick={submit}>Save Adjustment</Button>
      </div>
    </div>
  );
}

```

File: src/components/inventory/stock-adjustment-drawer.tsx

```tsx
"use client";

import { SlidersHorizontal, X } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/primitives";
import { StockAdjustmentForm } from "@/components/inventory/stock-adjustment-form";
import type { InventoryProductDetail } from "@/types/inventory";

export function StockAdjustmentDrawer({ product }: { product: InventoryProductDetail }) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <Button type="button" size="sm" onClick={() => setOpen(true)}>
        <SlidersHorizontal className="size-3.5" /> Adjust Stock
      </Button>
      {open && (
        <div className="fixed inset-0 z-[70]">
          <button type="button" className="absolute inset-0 bg-slate-950/45" onClick={() => setOpen(false)} aria-label="Close stock adjustment" />
          <aside className="absolute inset-y-0 right-0 w-full max-w-md overflow-y-auto border-l border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-[#0b1a26]">
            <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-200 bg-white px-5 py-4 dark:border-slate-800 dark:bg-[#0b1a26]">
              <div>
                <h2 className="text-sm font-semibold">Adjust Stock</h2>
                <p className="mt-0.5 text-[10px] text-slate-400">Create an audited inventory movement.</p>
              </div>
              <button type="button" onClick={() => setOpen(false)} className="grid size-8 place-items-center rounded-md hover:bg-slate-100 dark:hover:bg-slate-800"><X className="size-4" /></button>
            </div>
            <div className="p-5">
              <StockAdjustmentForm product={product} onCancel={() => setOpen(false)} onSuccess={() => setOpen(false)} />
            </div>
          </aside>
        </div>
      )}
    </>
  );
}

```

File: src/components/inventory/ledger-filters.tsx

```tsx
"use client";

import { Search, X } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Input, Select } from "@/components/ui/primitives";

export function LedgerFilters() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [query, setQuery] = useState(params.get("query") ?? "");

  function setParam(key: string, value: string) {
    const next = new URLSearchParams(params.toString());
    if (value && value !== "all") next.set(key, value);
    else next.delete(key);
    next.delete("page");
    router.replace(`${pathname}?${next.toString()}`);
  }

  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (query !== (params.get("query") ?? "")) setParam("query", query.trim());
    }, 350);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query]);

  return (
    <div className="flex flex-col gap-2 border-b border-slate-200 p-3 sm:flex-row dark:border-slate-800">
      <div className="relative flex-1 sm:max-w-sm">
        <Search className="absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-slate-400" />
        <Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search product, SKU or reference" className="pl-9 text-[11px]" />
      </div>
      <Select value={params.get("type") ?? "all"} onChange={(event) => setParam("type", event.target.value)} className="text-[11px] sm:max-w-[190px]">
        <option value="all">All Transactions</option>
        <option value="opening">Opening Stock</option>
        <option value="purchase">Purchase</option>
        <option value="sale">Sale</option>
        <option value="sales_return">Sales Return</option>
        <option value="purchase_return">Purchase Return</option>
        <option value="adjustment_in">Adjustment In</option>
        <option value="adjustment_out">Adjustment Out</option>
        <option value="damaged">Damaged</option>
        <option value="lost">Lost</option>
        <option value="expired">Expired</option>
        <option value="transfer_in">Transfer In</option>
        <option value="transfer_out">Transfer Out</option>
      </Select>
      <button type="button" onClick={() => router.replace(pathname)} className="inline-flex h-9 items-center justify-center gap-1.5 rounded-md border border-slate-200 px-3 text-[11px] dark:border-slate-700"><X className="size-3.5" /> Clear</button>
    </div>
  );
}

```

File: src/app/inventory/page.tsx

```tsx
import { Download, ListChecks, SlidersHorizontal } from "lucide-react";
import Link from "next/link";
import { InventoryFilters } from "@/components/inventory/inventory-filters";
import { InventoryPagination } from "@/components/inventory/pagination";
import { InventoryStatsCards } from "@/components/inventory/inventory-stats";
import { InventoryTable } from "@/components/inventory/inventory-table";
import { LowStockAlert } from "@/components/inventory/inventory-ui";
import { Card } from "@/components/ui/primitives";
import {
  getInventoryFilterOptions,
  getInventoryList,
  getInventoryStats,
} from "@/services/inventory/queries";
import type { InventorySort, InventoryStockStatus } from "@/types/inventory";

interface InventoryPageProps {
  searchParams: Promise<{
    query?: string;
    category?: string;
    supplier?: string;
    status?: InventoryStockStatus;
    sort?: InventorySort;
    page?: string;
  }>;
}

function exportHref(params: Awaited<InventoryPageProps["searchParams"]>) {
  const search = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (key !== "page" && value) search.set(key, String(value));
  });
  return `/inventory/export?${search.toString()}`;
}

export default async function InventoryPage({ searchParams }: InventoryPageProps) {
  const params = await searchParams;
  const [list, stats, options] = await Promise.all([
    getInventoryList({
      query: params.query,
      categoryId: params.category,
      supplierId: params.supplier,
      status: params.status ?? "all",
      sort: params.sort ?? "name_asc",
      page: Number(params.page ?? 1),
      pageSize: 20,
    }),
    getInventoryStats(),
    getInventoryFilterOptions(),
  ]);

  const filtered = Boolean(
    params.query || params.category || params.supplier || params.status || params.sort,
  );

  return (
    <div className="min-h-[calc(100vh-3.5rem)] bg-slate-50 p-3 dark:bg-[#071521] sm:p-4 md:p-5">
      <div className="mx-auto max-w-[1500px]">
        <div className="mb-4 flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
          <div>
            <div className="mb-2 flex items-center gap-2 text-[10px] text-slate-400"><span>Home</span><span>›</span><span>Inventory</span></div>
            <h1 className="text-xl font-semibold tracking-tight">Inventory</h1>
            <p className="mt-1 text-[11px] text-slate-400">Monitor stock levels, valuation and inventory movements.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link href={exportHref(params)} className="inline-flex h-8 items-center justify-center gap-2 rounded-md border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"><Download className="size-3.5" /> Export</Link>
            <Link href="/inventory/ledger" className="inline-flex h-8 items-center justify-center gap-2 rounded-md border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"><ListChecks className="size-3.5" /> Stock Ledger</Link>
            <Link href="/inventory/adjust" className="inline-flex h-8 items-center justify-center gap-2 rounded-md bg-gradient-to-r from-indigo-600 to-violet-600 px-3 text-xs font-medium text-white shadow-sm"><SlidersHorizontal className="size-3.5" /> Adjust Stock</Link>
          </div>
        </div>

        <InventoryStatsCards stats={stats} />
        <div className="mt-3"><LowStockAlert count={Number(stats.low_stock_count)} /></div>

        <Card className="overflow-hidden shadow-sm">
          <InventoryFilters options={options} />
          <InventoryTable products={list.products} filtered={filtered} />
          <InventoryPagination pathname="/inventory" params={params} page={list.page} pageSize={list.pageSize} count={list.count} totalPages={list.totalPages} />
        </Card>
      </div>
    </div>
  );
}

```

File: src/app/inventory/[productId]/page.tsx

```tsx
import { ArrowLeft, Boxes, IndianRupee, TrendingUp } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { StockAdjustmentDrawer } from "@/components/inventory/stock-adjustment-drawer";
import { StockLedgerTable } from "@/components/inventory/stock-ledger-table";
import { StockStatusBadge, formatMoney, formatNumber } from "@/components/inventory/inventory-ui";
import { Card } from "@/components/ui/primitives";
import { getInventoryProduct, getStockLedger } from "@/services/inventory/queries";

export default async function InventoryProductPage({ params }: { params: Promise<{ productId: string }> }) {
  const { productId } = await params;
  const [product, ledger] = await Promise.all([
    getInventoryProduct(productId),
    getStockLedger({ productId, page: 1, pageSize: 50 }),
  ]);

  if (!product) notFound();

  const overview = [
    { label: "Current Stock", value: `${formatNumber(product.current_stock)} ${product.unit_name ?? ""}`, icon: Boxes },
    { label: "Purchase Cost", value: formatMoney(product.purchase_price), icon: IndianRupee },
    { label: "Stock Investment", value: formatMoney(product.stock_investment), icon: IndianRupee },
    { label: "Selling Value", value: formatMoney(product.potential_sales_value), icon: TrendingUp },
    { label: "Reorder Level", value: `${formatNumber(product.minimum_stock)} ${product.unit_name ?? ""}`, icon: Boxes },
  ];

  return (
    <div className="min-h-[calc(100vh-3.5rem)] bg-slate-50 p-3 dark:bg-[#071521] sm:p-4 md:p-5">
      <div className="mx-auto max-w-[1450px]">
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <div className="mb-2 flex items-center gap-2 text-[10px] text-slate-400">
              <Link href="/inventory" className="hover:text-indigo-500">Inventory</Link><span>›</span><span>{product.name}</span>
            </div>
            <div className="flex items-center gap-3">
              <div className="relative grid size-12 place-items-center overflow-hidden rounded-xl bg-slate-100 text-xs font-bold text-slate-400 dark:bg-slate-800">
                {product.image_url ? <Image src={product.image_url} alt="" fill sizes="48px" className="object-cover" /> : product.name.slice(0, 2).toUpperCase()}
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2"><h1 className="text-lg font-semibold">{product.name}</h1><StockStatusBadge current={product.current_stock} minimum={product.minimum_stock} /></div>
                <p className="mt-1 text-[10px] text-slate-400">SKU: {product.sku || "—"}{product.category_name ? ` · ${product.category_name}` : ""}{product.brand_name ? ` · ${product.brand_name}` : ""}</p>
              </div>
            </div>
          </div>
          <div className="flex gap-2">
            <Link href="/inventory" className="inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 text-xs dark:border-slate-700 dark:bg-slate-900"><ArrowLeft className="size-3.5" /> Inventory</Link>
            <StockAdjustmentDrawer product={product} />
          </div>
        </div>

        <Card className="p-4 shadow-sm">
          <h2 className="text-xs font-semibold">Stock Overview</h2>
          <div className="mt-3 grid grid-cols-2 gap-2.5 md:grid-cols-3 xl:grid-cols-5">
            {overview.map((item) => {
              const Icon = item.icon;
              return <div key={item.label} className="rounded-lg border border-slate-200 p-3 dark:border-slate-800"><div className="flex items-center justify-between"><p className="text-[9px] text-slate-400">{item.label}</p><Icon className="size-3.5 text-indigo-500" /></div><p className="mt-1.5 text-sm font-semibold">{item.value}</p></div>;
            })}
          </div>
        </Card>

        <Card className="mt-3 overflow-hidden shadow-sm">
          <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3 dark:border-slate-800"><div><h2 className="text-xs font-semibold">Stock Ledger</h2><p className="mt-0.5 text-[9px] text-slate-400">Latest {Math.min(ledger.count, 50)} stock movements</p></div><Link href={`/inventory/ledger?query=${encodeURIComponent(product.sku || product.name)}`} className="text-[10px] font-medium text-indigo-600 dark:text-indigo-300">View full ledger</Link></div>
          <StockLedgerTable entries={ledger.entries} />
        </Card>
      </div>
    </div>
  );
}

```

File: src/app/inventory/[productId]/loading.tsx

```tsx
import { Skeleton } from "@/components/ui/primitives";

export default function InventoryProductLoading() {
  return <div className="min-h-[calc(100vh-3.5rem)] bg-slate-50 p-4 dark:bg-[#071521]"><div className="mx-auto max-w-[1450px] space-y-4"><Skeleton className="h-16 w-full" /><Skeleton className="h-32 w-full rounded-xl" /><Skeleton className="h-96 w-full rounded-xl" /></div></div>;
}

```

File: src/app/inventory/ledger/page.tsx

```tsx
import { ArrowLeft, ListChecks } from "lucide-react";
import Link from "next/link";
import { InventoryPagination } from "@/components/inventory/pagination";
import { LedgerFilters } from "@/components/inventory/ledger-filters";
import { StockLedgerTable } from "@/components/inventory/stock-ledger-table";
import { Card } from "@/components/ui/primitives";
import { getStockLedger } from "@/services/inventory/queries";
import type { StockTransactionType } from "@/types/inventory";

export default async function InventoryLedgerPage({ searchParams }: { searchParams: Promise<{ query?: string; type?: string; page?: string }> }) {
  const params = await searchParams;
  const ledger = await getStockLedger({
    query: params.query,
    transactionType: (params.type as StockTransactionType | "all" | undefined) ?? "all",
    page: Number(params.page ?? 1),
    pageSize: 25,
  });

  return (
    <div className="min-h-[calc(100vh-3.5rem)] bg-slate-50 p-3 dark:bg-[#071521] sm:p-4 md:p-5">
      <div className="mx-auto max-w-[1500px]">
        <div className="mb-4 flex items-end justify-between gap-3">
          <div><div className="mb-2 flex items-center gap-2 text-[10px] text-slate-400"><span>Home</span><span>›</span><span>Inventory</span><span>›</span><span>Stock Ledger</span></div><h1 className="flex items-center gap-2 text-xl font-semibold"><ListChecks className="size-5 text-indigo-500" /> Stock Ledger</h1><p className="mt-1 text-[11px] text-slate-400">Complete inventory movement history for your shop.</p></div>
          <Link href="/inventory" className="inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 text-xs dark:border-slate-700 dark:bg-slate-900"><ArrowLeft className="size-3.5" /> Inventory</Link>
        </div>
        <Card className="overflow-hidden shadow-sm">
          <LedgerFilters />
          <StockLedgerTable entries={ledger.entries} showProduct />
          <InventoryPagination pathname="/inventory/ledger" params={{ query: params.query, type: params.type, page: params.page }} page={ledger.page} pageSize={ledger.pageSize} count={ledger.count} totalPages={ledger.totalPages} />
        </Card>
      </div>
    </div>
  );
}

```

File: src/app/inventory/adjust/page.tsx

```tsx
import { ArrowLeft, SlidersHorizontal } from "lucide-react";
import Link from "next/link";
import { StockAdjustmentForm } from "@/components/inventory/stock-adjustment-form";
import { Card } from "@/components/ui/primitives";
import { requireInventoryContext } from "@/services/inventory/auth";

export default async function AdjustInventoryPage() {
  await requireInventoryContext("adjust");

  return (
    <div className="min-h-[calc(100vh-3.5rem)] bg-slate-50 p-3 dark:bg-[#071521] sm:p-4 md:p-5">
      <div className="mx-auto max-w-2xl">
        <div className="mb-4 flex items-end justify-between gap-3">
          <div><div className="mb-2 flex items-center gap-2 text-[10px] text-slate-400"><span>Inventory</span><span>›</span><span>Adjust Stock</span></div><h1 className="flex items-center gap-2 text-xl font-semibold"><SlidersHorizontal className="size-5 text-indigo-500" /> Adjust Stock</h1><p className="mt-1 text-[11px] text-slate-400">Increase or decrease inventory with a permanent audit trail.</p></div>
          <Link href="/inventory" className="inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 text-xs dark:border-slate-700 dark:bg-slate-900"><ArrowLeft className="size-3.5" /> Inventory</Link>
        </div>
        <Card className="p-4 shadow-sm sm:p-5"><StockAdjustmentForm allowProductSearch /></Card>
      </div>
    </div>
  );
}

```

File: src/app/inventory/export/route.ts

```ts
import { NextRequest } from "next/server";
import { getInventoryExportRows } from "@/services/inventory/queries";
import type { InventorySort, InventoryStockStatus } from "@/types/inventory";

function csvCell(value: unknown) {
  const text = String(value ?? "");
  return `"${text.replaceAll('"', '""')}"`;
}

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const rows = await getInventoryExportRows({
    query: params.get("query") ?? undefined,
    categoryId: params.get("category") ?? undefined,
    supplierId: params.get("supplier") ?? undefined,
    status: (params.get("status") as InventoryStockStatus | null) ?? "all",
    sort: (params.get("sort") as InventorySort | null) ?? "name_asc",
  });

  const header = ["Product", "SKU", "Barcode", "Category", "Current Stock", "Minimum Stock", "Purchase Price", "Selling Price", "Stock Investment", "Potential Sales Value"];
  const body = rows.map((row) => [row.name, row.sku, row.barcode, row.category_name, row.current_stock, row.minimum_stock, row.purchase_price, row.selling_price, row.stock_investment, row.potential_sales_value].map(csvCell).join(","));
  const csv = [header.map(csvCell).join(","), ...body].join("\r\n");

  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="billnivo-inventory-${new Date().toISOString().slice(0, 10)}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}

```

File: src/app/inventory/loading.tsx

```tsx
import { Skeleton } from "@/components/ui/primitives";

export default function InventoryLoading() {
  return (
    <div className="min-h-[calc(100vh-3.5rem)] bg-slate-50 p-3 dark:bg-[#071521] sm:p-4 md:p-5">
      <div className="mx-auto max-w-[1500px] space-y-4">
        <div className="flex items-end justify-between gap-4"><div><Skeleton className="h-3 w-24" /><Skeleton className="mt-3 h-6 w-36" /><Skeleton className="mt-2 h-3 w-64" /></div><Skeleton className="h-8 w-72" /></div>
        <div className="grid grid-cols-2 gap-2.5 md:grid-cols-3 xl:grid-cols-6">{Array.from({ length: 6 }).map((_, index) => <Skeleton key={index} className="h-24 rounded-xl" />)}</div>
        <div className="rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900/70"><Skeleton className="h-9 w-full" /><div className="mt-4 space-y-2">{Array.from({ length: 8 }).map((_, index) => <Skeleton key={index} className="h-11 w-full" />)}</div></div>
      </div>
    </div>
  );
}

```

File: src/app/inventory/error.tsx

```tsx
"use client";

import { AlertCircle, RotateCcw } from "lucide-react";
import { Button, Card } from "@/components/ui/primitives";

export default function InventoryError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="grid min-h-[calc(100vh-3.5rem)] place-items-center bg-slate-50 p-4 dark:bg-[#071521]">
      <Card className="w-full max-w-lg p-6 text-center shadow-sm">
        <div className="mx-auto grid size-12 place-items-center rounded-full bg-rose-50 text-rose-500 dark:bg-rose-500/10"><AlertCircle className="size-6" /></div>
        <h1 className="mt-4 text-base font-semibold">Unable to load inventory</h1>
        <p className="mt-2 text-xs leading-5 text-slate-500 dark:text-slate-400">{error.message || "A server error occurred while loading inventory."}</p>
        <Button type="button" className="mt-4" onClick={reset}><RotateCcw className="size-4" /> Try Again</Button>
      </Card>
    </div>
  );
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
  { label: "Dashboard", icon: Gauge, href: "#" },
  { label: "Sales / POS", icon: ShoppingCart, href: "#" },
  { label: "Products", icon: Package, href: "/products" },
  { label: "Purchases", icon: Receipt, href: "/purchases" },
  { label: "Inventory", icon: Boxes, href: "/inventory" },
  { label: "Customers", icon: Contact, href: "#" },
  { label: "Suppliers", icon: Truck, href: "/suppliers" },
  { label: "Payments", icon: CreditCard, href: "#" },
  { label: "Expenses", icon: HandCoins, href: "#" },
  { label: "Profit & Loss", icon: BarChart3, href: "#" },
  { label: "Reports", icon: FileBarChart, href: "#" },
  { label: "Users", icon: Users, href: "/" },
  { label: "Settings", icon: Settings, href: "#" },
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

File: supabase/migrations/20260811_inventory_stock_management.sql

```sql
-- ============================================================
-- BILLNIVO
-- Inventory & Stock Management support
-- ============================================================

-- Reuse the authorization helper introduced by supplier/purchase management.
-- This migration assumes public.billnivo_has_shop_role(uuid, text[]) exists.

alter table public.products enable row level security;
alter table public.stock_ledger enable row level security;

create index if not exists products_inventory_shop_category_idx
  on public.products(shop_id, category_id, is_active);

create index if not exists products_inventory_shop_stock_idx
  on public.products(shop_id, current_stock, minimum_stock)
  where is_active = true and track_stock = true;

create index if not exists stock_ledger_shop_product_created_idx
  on public.stock_ledger(shop_id, product_id, created_at desc);

create index if not exists stock_ledger_shop_type_created_idx
  on public.stock_ledger(shop_id, transaction_type, created_at desc);

-- ============================================================
-- Inventory list: database-side search/filter/sort/pagination
-- ============================================================

create or replace function public.billnivo_inventory_list(
  p_shop_id uuid,
  p_search text default null,
  p_category_id uuid default null,
  p_supplier_id uuid default null,
  p_stock_status text default 'all',
  p_sort text default 'name_asc',
  p_offset integer default 0,
  p_limit integer default 20
)
returns table (
  id uuid,
  name varchar,
  sku varchar,
  barcode varchar,
  image_url text,
  category_id uuid,
  category_name varchar,
  unit_name varchar,
  current_stock numeric,
  minimum_stock numeric,
  purchase_price numeric,
  selling_price numeric,
  stock_investment numeric,
  potential_sales_value numeric,
  track_stock boolean,
  is_active boolean,
  updated_at timestamptz,
  total_count bigint
)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
begin
  if not public.billnivo_has_shop_role(
    p_shop_id,
    array['owner','admin','manager','inventory','accountant']
  ) then
    raise exception 'permission denied' using errcode = '42501';
  end if;

  if p_stock_status not in ('all','in_stock','low_stock','out_of_stock') then
    raise exception 'invalid stock status' using errcode = '22023';
  end if;

  if p_sort not in ('name_asc','name_desc','stock_asc','stock_desc','investment_desc','updated_desc') then
    raise exception 'invalid sort' using errcode = '22023';
  end if;

  return query
  select
    p.id,
    p.name,
    p.sku,
    p.barcode,
    p.image_url,
    p.category_id,
    c.name as category_name,
    u.short_name as unit_name,
    p.current_stock,
    p.minimum_stock,
    p.purchase_price,
    p.selling_price,
    round(p.current_stock * p.purchase_price, 2) as stock_investment,
    round(p.current_stock * p.selling_price, 2) as potential_sales_value,
    p.track_stock,
    p.is_active,
    p.updated_at,
    count(*) over() as total_count
  from public.products p
  left join public.categories c
    on c.id = p.category_id and c.shop_id = p.shop_id
  left join public.units u
    on u.id = p.unit_id and u.shop_id = p.shop_id
  where p.shop_id = p_shop_id
    and p.is_active = true
    and (
      p_search is null
      or p.name ilike '%' || p_search || '%'
      or coalesce(p.sku, '') ilike '%' || p_search || '%'
      or coalesce(p.barcode, '') ilike '%' || p_search || '%'
    )
    and (p_category_id is null or p.category_id = p_category_id)
    and (
      p_supplier_id is null
      or exists (
        select 1
        from public.product_suppliers ps
        where ps.shop_id = p_shop_id
          and ps.product_id = p.id
          and ps.supplier_id = p_supplier_id
      )
      or exists (
        select 1
        from public.purchase_items pi
        join public.purchases pu
          on pu.id = pi.purchase_id
         and pu.shop_id = pi.shop_id
        where pi.shop_id = p_shop_id
          and pi.product_id = p.id
          and pu.supplier_id = p_supplier_id
          and pu.status <> 'cancelled'
      )
    )
    and (
      p_stock_status = 'all'
      or (p_stock_status = 'out_of_stock' and p.track_stock = true and p.current_stock <= 0)
      or (p_stock_status = 'low_stock' and p.track_stock = true and p.current_stock > 0 and p.current_stock <= p.minimum_stock)
      or (p_stock_status = 'in_stock' and (p.track_stock = false or p.current_stock > p.minimum_stock))
    )
  order by
    case when p_sort = 'name_asc' then lower(p.name) end asc,
    case when p_sort = 'name_desc' then lower(p.name) end desc,
    case when p_sort = 'stock_asc' then p.current_stock end asc,
    case when p_sort = 'stock_desc' then p.current_stock end desc,
    case when p_sort = 'investment_desc' then (p.current_stock * p.purchase_price) end desc,
    case when p_sort = 'updated_desc' then p.updated_at end desc,
    p.id
  offset greatest(p_offset, 0)
  limit least(greatest(p_limit, 1), 5000);
end;
$$;

revoke all on function public.billnivo_inventory_list(uuid,text,uuid,uuid,text,text,integer,integer) from public;
grant execute on function public.billnivo_inventory_list(uuid,text,uuid,uuid,text,text,integer,integer) to authenticated;

-- ============================================================
-- Inventory dashboard aggregates
-- ============================================================

create or replace function public.billnivo_inventory_stats(p_shop_id uuid)
returns table (
  total_products bigint,
  total_stock_units numeric,
  stock_investment numeric,
  potential_sales_value numeric,
  low_stock_count bigint,
  out_of_stock_count bigint
)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
begin
  if not public.billnivo_has_shop_role(
    p_shop_id,
    array['owner','admin','manager','inventory','accountant']
  ) then
    raise exception 'permission denied' using errcode = '42501';
  end if;

  return query
  select
    count(*)::bigint,
    coalesce(sum(case when p.track_stock then p.current_stock else 0 end), 0)::numeric,
    coalesce(sum(case when p.track_stock then p.current_stock * p.purchase_price else 0 end), 0)::numeric,
    coalesce(sum(case when p.track_stock then p.current_stock * p.selling_price else 0 end), 0)::numeric,
    count(*) filter (where p.track_stock and p.current_stock > 0 and p.current_stock <= p.minimum_stock)::bigint,
    count(*) filter (where p.track_stock and p.current_stock <= 0)::bigint
  from public.products p
  where p.shop_id = p_shop_id
    and p.is_active = true;
end;
$$;

revoke all on function public.billnivo_inventory_stats(uuid) from public;
grant execute on function public.billnivo_inventory_stats(uuid) to authenticated;

-- ============================================================
-- Stock ledger with product, user and human-readable reference
-- ============================================================

create or replace function public.billnivo_stock_ledger_list(
  p_shop_id uuid,
  p_product_id uuid default null,
  p_search text default null,
  p_transaction_type text default null,
  p_offset integer default 0,
  p_limit integer default 25
)
returns table (
  id uuid,
  product_id uuid,
  product_name varchar,
  sku varchar,
  transaction_type varchar,
  reference_type varchar,
  reference_id uuid,
  reference_number text,
  quantity_in numeric,
  quantity_out numeric,
  balance_after numeric,
  cost_price numeric,
  notes text,
  created_by uuid,
  created_by_name varchar,
  created_at timestamptz,
  total_count bigint
)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
begin
  if not public.billnivo_has_shop_role(
    p_shop_id,
    array['owner','admin','manager','inventory','accountant']
  ) then
    raise exception 'permission denied' using errcode = '42501';
  end if;

  return query
  select
    sl.id,
    sl.product_id,
    p.name as product_name,
    p.sku,
    sl.transaction_type,
    sl.reference_type,
    sl.reference_id,
    case
      when sl.reference_type = 'purchase' then (
        select pu.purchase_number::text from public.purchases pu
        where pu.id = sl.reference_id and pu.shop_id = p_shop_id
      )
      when sl.reference_type in ('invoice','sale') then (
        select i.invoice_number::text from public.invoices i
        where i.id = sl.reference_id and i.shop_id = p_shop_id
      )
      when sl.reference_type = 'manual_adjustment' then 'ADJ-' || upper(left(sl.id::text, 8))
      when sl.reference_id is not null then upper(coalesce(sl.reference_type, 'REF')) || '-' || upper(left(sl.reference_id::text, 8))
      else null
    end as reference_number,
    sl.quantity_in,
    sl.quantity_out,
    sl.balance_after,
    sl.cost_price,
    sl.notes,
    sl.created_by,
    su.full_name as created_by_name,
    sl.created_at,
    count(*) over() as total_count
  from public.stock_ledger sl
  join public.products p
    on p.id = sl.product_id and p.shop_id = sl.shop_id
  left join public.shop_users su
    on su.user_id = sl.created_by and su.shop_id = sl.shop_id
  where sl.shop_id = p_shop_id
    and (p_product_id is null or sl.product_id = p_product_id)
    and (p_transaction_type is null or sl.transaction_type = p_transaction_type)
    and (
      p_search is null
      or p.name ilike '%' || p_search || '%'
      or coalesce(p.sku, '') ilike '%' || p_search || '%'
      or coalesce(sl.reference_type, '') ilike '%' || p_search || '%'
      or coalesce(sl.notes, '') ilike '%' || p_search || '%'
      or sl.id::text ilike '%' || p_search || '%'
    )
  order by sl.created_at desc, sl.id desc
  offset greatest(p_offset, 0)
  limit least(greatest(p_limit, 1), 100);
end;
$$;

revoke all on function public.billnivo_stock_ledger_list(uuid,uuid,text,text,integer,integer) from public;
grant execute on function public.billnivo_stock_ledger_list(uuid,uuid,text,text,integer,integer) to authenticated;

-- ============================================================
-- Atomic manual stock adjustment
-- products.current_stock + stock_ledger succeed/fail together.
-- ============================================================

create or replace function public.billnivo_adjust_stock(
  p_shop_id uuid,
  p_branch_id uuid,
  p_product_id uuid,
  p_direction text,
  p_quantity numeric,
  p_reason text,
  p_notes text default null
)
returns table (
  ledger_id uuid,
  new_stock numeric
)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_product public.products%rowtype;
  v_new_stock numeric(14,3);
  v_type varchar(30);
  v_ledger_id uuid := gen_random_uuid();
  v_note text;
begin
  if not public.billnivo_has_shop_role(
    p_shop_id,
    array['owner','admin','manager','inventory']
  ) then
    raise exception 'permission denied' using errcode = '42501';
  end if;

  if p_direction not in ('increase','decrease') then
    raise exception 'invalid adjustment direction' using errcode = '22023';
  end if;

  if p_quantity is null or p_quantity <= 0 then
    raise exception 'quantity must be greater than zero' using errcode = '22023';
  end if;

  if p_reason not in ('correction','damaged','lost','expired','return','other') then
    raise exception 'invalid adjustment reason' using errcode = '22023';
  end if;

  select * into v_product
  from public.products
  where id = p_product_id
    and shop_id = p_shop_id
  for update;

  if not found then
    raise exception 'product not found' using errcode = 'P0002';
  end if;

  if not v_product.is_active then
    raise exception 'inactive product' using errcode = 'P0001';
  end if;

  if not v_product.track_stock then
    raise exception 'stock tracking is disabled for this product' using errcode = 'P0001';
  end if;

  if p_direction = 'decrease' and p_quantity > v_product.current_stock then
    raise exception 'insufficient stock' using errcode = 'P0001';
  end if;

  v_new_stock := case
    when p_direction = 'increase' then v_product.current_stock + p_quantity
    else v_product.current_stock - p_quantity
  end;

  v_type := case
    when p_direction = 'increase' then 'adjustment_in'
    when p_reason = 'damaged' then 'damaged'
    when p_reason = 'lost' then 'lost'
    when p_reason = 'expired' then 'expired'
    else 'adjustment_out'
  end;

  v_note := concat_ws(
    ' · ',
    'Reason: ' || initcap(replace(p_reason, '_', ' ')),
    nullif(btrim(coalesce(p_notes, '')), '')
  );

  update public.products
  set current_stock = v_new_stock,
      updated_at = now()
  where id = p_product_id
    and shop_id = p_shop_id;

  insert into public.stock_ledger (
    id,
    shop_id,
    branch_id,
    product_id,
    transaction_type,
    reference_type,
    reference_id,
    quantity_in,
    quantity_out,
    balance_after,
    cost_price,
    notes,
    created_by
  ) values (
    v_ledger_id,
    p_shop_id,
    p_branch_id,
    p_product_id,
    v_type,
    'manual_adjustment',
    v_ledger_id,
    case when p_direction = 'increase' then p_quantity else 0 end,
    case when p_direction = 'decrease' then p_quantity else 0 end,
    v_new_stock,
    v_product.purchase_price,
    v_note,
    auth.uid()
  );

  return query select v_ledger_id, v_new_stock;
end;
$$;

revoke all on function public.billnivo_adjust_stock(uuid,uuid,uuid,text,numeric,text,text) from public;
grant execute on function public.billnivo_adjust_stock(uuid,uuid,uuid,text,numeric,text,text) to authenticated;

```

