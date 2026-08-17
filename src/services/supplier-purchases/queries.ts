import "server-only";

import { createClient } from "@/lib/supabase/server";
import { requireShopContext } from "./auth";
import type {
  ProductSearchResult,
  PurchaseDetail,
  PurchaseListItem,
  Supplier,
  SupplierLedgerEntry,
  SupplierStats,
  SupplierSummary,
} from "@/types/supplier-purchase";

export interface SupplierListParams {
  query?: string;
  status?: "all" | "active" | "inactive";
  sort?: "name_asc" | "name_desc" | "outstanding_desc";
  page?: number;
  pageSize?: number;
}

export interface PurchaseListParams {
  query?: string;
  supplierId?: string;
  paymentStatus?:
    | "all"
    | "paid"
    | "partial"
    | "unpaid";
  status?:
    | "all"
    | "completed"
    | "draft"
    | "cancelled";
  sort?: "newest" | "oldest" | "amount_desc";
  page?: number;
  pageSize?: number;
}

export async function getSupplierList(
  params: SupplierListParams,
) {
  const context = await requireShopContext("read");
  const supabase = await createClient();

  const page = Math.max(1, params.page ?? 1);
  const pageSize = Math.min(
    100,
    Math.max(5, params.pageSize ?? 20),
  );

  const { data, error } = await supabase.rpc(
    "billnivo_supplier_list",
    {
      p_shop_id: context.shopId,
      p_search: params.query?.trim() || null,
      p_status: params.status ?? "all",
      p_sort: params.sort ?? "name_asc",
      p_offset: (page - 1) * pageSize,
      p_limit: pageSize,
    },
  );

  if (error) {
    console.error("Supplier list query failed", error);
    throw new Error("Unable to load suppliers.");
  }

  const suppliers =
    (data ?? []) as SupplierSummary[];

  const count = Number(
    suppliers[0]?.total_count ?? 0,
  );

  return {
    suppliers,
    count,
    page,
    pageSize,
    totalPages: Math.max(
      1,
      Math.ceil(count / pageSize),
    ),
  };
}

export async function getSupplierStats(): Promise<SupplierStats> {
  const context = await requireShopContext("read");
  const supabase = await createClient();

  const { data, error } = await supabase.rpc(
    "billnivo_supplier_stats",
    {
      p_shop_id: context.shopId,
    },
  );

  if (error) {
    console.error("Supplier stats failed", error);
    throw new Error(
      "Unable to load supplier statistics.",
    );
  }

  const result = Array.isArray(data)
    ? data[0]
    : data;

  return {
    total_suppliers: Number(
      result?.total_suppliers ?? 0,
    ),
    active_suppliers: Number(
      result?.active_suppliers ?? 0,
    ),
    month_purchases:
      result?.month_purchases ?? 0,
    month_paid: result?.month_paid ?? 0,
    total_payable:
      result?.total_payable ?? 0,
    overdue_count: Number(
      result?.overdue_count ?? 0,
    ),
  };
}

export async function getSupplierById(
  id: string,
): Promise<Supplier | null> {
  const context = await requireShopContext("read");
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("suppliers")
    .select("*")
    .eq("shop_id", context.shopId)
    .eq("id", id)
    .maybeSingle();

  if (error) {
    console.error("Supplier detail failed", error);
    throw new Error("Unable to load supplier.");
  }

  return data as Supplier | null;
}

export async function getSupplierPurchaseHistory(
  supplierId: string,
) {
  const context = await requireShopContext("read");
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("purchases")
    .select(
      `
        id,
        purchase_number,
        supplier_invoice_number,
        purchase_date,
        due_date,
        total_amount,
        paid_amount,
        due_amount,
        payment_status,
        status
      `,
    )
    .eq("shop_id", context.shopId)
    .eq("supplier_id", supplierId)
    .order("purchase_date", {
      ascending: false,
    })
    .limit(100);

  if (error) {
    console.error(
      "Supplier purchase history failed",
      error,
    );
    throw new Error(
      "Unable to load supplier purchase history.",
    );
  }

  return data ?? [];
}

export async function getSupplierLedger(
  supplierId: string,
): Promise<SupplierLedgerEntry[]> {
  const context = await requireShopContext("read");
  const supabase = await createClient();

  const { data, error } = await supabase.rpc(
    "billnivo_supplier_ledger",
    {
      p_shop_id: context.shopId,
      p_supplier_id: supplierId,
    },
  );

  if (error) {
    console.error("Supplier ledger failed", error);
    throw new Error(
      "Unable to load supplier ledger.",
    );
  }

  return (data ?? []) as SupplierLedgerEntry[];
}

export async function getActiveSuppliers() {
  const context = await requireShopContext("read");
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("suppliers")
    .select("id,name,credit_days")
    .eq("shop_id", context.shopId)
    .eq("is_active", true)
    .order("name")
    .limit(500);

  if (error) {
    throw new Error("Unable to load suppliers.");
  }

  return data ?? [];
}

export async function getPurchaseList(
  params: PurchaseListParams,
) {
  const context = await requireShopContext("read");
  const supabase = await createClient();

  const page = Math.max(1, params.page ?? 1);
  const pageSize = Math.min(
    100,
    Math.max(5, params.pageSize ?? 20),
  );

  const { data, error } = await supabase.rpc(
    "billnivo_purchase_list",
    {
      p_shop_id: context.shopId,
      p_search: params.query?.trim() || null,
      p_supplier_id:
        params.supplierId || null,
      p_payment_status:
        params.paymentStatus ?? "all",
      p_status: params.status ?? "all",
      p_sort: params.sort ?? "newest",
      p_offset: (page - 1) * pageSize,
      p_limit: pageSize,
    },
  );

  if (error) {
    console.error("Purchase list failed", error);
    throw new Error("Unable to load purchases.");
  }

  const purchases =
    (data ?? []) as PurchaseListItem[];

  const count = Number(
    purchases[0]?.total_count ?? 0,
  );

  return {
    purchases,
    count,
    page,
    pageSize,
    totalPages: Math.max(
      1,
      Math.ceil(count / pageSize),
    ),
  };
}

interface RelatedSupplier {
  id: string;
  name: string;
  mobile: string | null;
  email: string | null;
  address: string | null;
}

interface RelatedProduct {
  id: string;
  name: string;
  sku: string | null;
  unit:
    | {
        short_name: string;
      }
    | Array<{
        short_name: string;
      }>
    | null;
}

export async function getPurchaseById(
  id: string,
): Promise<PurchaseDetail | null> {
  const context = await requireShopContext("read");
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("purchases")
    .select(
      `
      *,
      supplier:suppliers(
        id,
        name,
        mobile,
        email,
        address
      ),
      items:purchase_items(
        id,
        product_id,
        quantity,
        purchase_price,
        discount_amount,
        tax_rate,
        tax_amount,
        line_total,
        product:products(
          id,
          name,
          sku,
          unit:units(short_name)
        )
      ),
      payments:supplier_payments(
        id,
        amount,
        payment_method,
        reference_number,
        payment_date,
        notes
      )
      `,
    )
    .eq("shop_id", context.shopId)
    .eq("id", id)
    .maybeSingle();

  if (error) {
    console.error("Purchase detail failed", error);
    throw new Error("Unable to load purchase.");
  }

  if (!data) {
    return null;
  }

  const supplierRaw = Array.isArray(
    data.supplier,
  )
    ? data.supplier[0]
    : data.supplier;

  const supplier =
    supplierRaw as RelatedSupplier;

  const items = (
    (data.items ?? []) as Array<{
      id: string;
      product_id: string;
      quantity: string | number;
      purchase_price: string | number;
      discount_amount: string | number;
      tax_rate: string | number;
      tax_amount: string | number;
      line_total: string | number;
      product:
        | RelatedProduct
        | RelatedProduct[];
    }>
  ).map((item) => {
    const product = Array.isArray(item.product)
      ? item.product[0]
      : item.product;

    const unit = Array.isArray(product?.unit)
      ? product.unit[0]
      : product?.unit;

    return {
      id: item.id,
      product_id: item.product_id,
      product_name:
        product?.name ?? "Unknown product",
      sku: product?.sku ?? null,
      unit_name:
        unit?.short_name ?? null,
      quantity: item.quantity,
      purchase_price:
        item.purchase_price,
      discount_amount:
        item.discount_amount,
      tax_rate: item.tax_rate,
      tax_amount: item.tax_amount,
      line_total: item.line_total,
    };
  });

  return {
    id: data.id,
    shop_id: data.shop_id,
    branch_id: data.branch_id,
    supplier_id: data.supplier_id,
    purchase_number:
      data.purchase_number,
    supplier_invoice_number:
      data.supplier_invoice_number,
    purchase_date: data.purchase_date,
    due_date: data.due_date,
    subtotal: data.subtotal,
    discount_amount:
      data.discount_amount,
    tax_amount: data.tax_amount,
    other_charges: data.other_charges,
    total_amount: data.total_amount,
    paid_amount: data.paid_amount,
    due_amount: data.due_amount,
    payment_status:
      data.payment_status,
    status: data.status,
    notes: data.notes,
    created_at: data.created_at,
    updated_at: data.updated_at,
    supplier,
    items,
    payments: data.payments ?? [],
  };
}

export async function searchPurchaseProducts(
  search: string,
): Promise<ProductSearchResult[]> {
  const context = await requireShopContext("read");
  const supabase = await createClient();

  const clean = search
    .replace(/[,%()]/g, " ")
    .trim();

  if (clean.length < 2) {
    return [];
  }

  const { data, error } = await supabase
    .from("products")
    .select(
      `
      id,
      name,
      sku,
      barcode,
      purchase_price,
      tax_rate,
      current_stock,
      unit:units(short_name)
      `,
    )
    .eq("shop_id", context.shopId)
    .eq("is_active", true)
    .or(
      `name.ilike.%${clean}%,sku.ilike.%${clean}%,barcode.ilike.%${clean}%`,
    )
    .order("name")
    .limit(20);

  if (error) {
    console.error("Product search failed", error);
    throw new Error(
      "Unable to search products.",
    );
  }

  return (data ?? []).map((row) => {
    const unit = Array.isArray(row.unit)
      ? row.unit[0]
      : row.unit;

    return {
      id: row.id,
      name: row.name,
      sku: row.sku,
      barcode: row.barcode,
      purchase_price:
        row.purchase_price,
      tax_rate: row.tax_rate,
      current_stock:
        row.current_stock,
      unit_name:
        unit?.short_name ?? null,
    };
  });
}
