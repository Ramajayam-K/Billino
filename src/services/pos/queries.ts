import "server-only";

import { createClient } from "@/lib/supabase/server";
import { requirePosContext } from "@/services/pos/auth";
import type {
  HeldBillDetail,
  HeldBillSummary,
  InvoiceDetail,
  PosCategory,
  PosCustomer,
  PosInitialData,
  PosProduct,
  RecentBillSummary,
} from "@/types/pos";

function cleanSearch(value?: string) {
  return (value ?? "").replace(/[%,]/g, " ").trim();
}

function one<T>(value: T | T[] | null): T | null {
  return Array.isArray(value) ? (value[0] ?? null) : value;
}

export async function getPosInitialData(customerId?: string): Promise<PosInitialData> {
  const context = await requirePosContext("read");
  const supabase = await createClient();

  const [categoriesResult, productsResult, profileResult] = await Promise.all([
    supabase
      .from("categories")
      .select("id,name")
      .eq("shop_id", context.shopId)
      .eq("is_active", true)
      .order("name"),
    supabase
      .from("products")
      .select("id,name,sku,barcode,image_url,selling_price,tax_rate,current_stock,minimum_stock,track_stock,category_id,category:categories(name),unit:units(short_name)")
      .eq("shop_id", context.shopId)
      .eq("is_active", true)
      .order("name")
      .limit(40),
    supabase
      .from("shop_users")
      .select("full_name")
      .eq("shop_id", context.shopId)
      .eq("user_id", context.userId)
      .maybeSingle(),
  ]);

  if (categoriesResult.error || productsResult.error || profileResult.error) {
    console.error("POS initial data failed", categoriesResult.error ?? productsResult.error ?? profileResult.error);
    throw new Error("Unable to load the POS workspace.");
  }

  let initialCustomer: PosCustomer | null = null;
  if (customerId) {
    const { data, error } = await supabase
      .from("customers")
      .select("id,name,mobile,email,credit_limit")
      .eq("shop_id", context.shopId)
      .eq("id", customerId)
      .eq("is_active", true)
      .maybeSingle();
    if (error) console.error("POS initial customer failed", error);
    if (data) initialCustomer = data as PosCustomer;
  }

  const products: PosProduct[] = (productsResult.data ?? []).map((row) => ({
    id: row.id,
    name: row.name,
    sku: row.sku,
    barcode: row.barcode,
    image_url: row.image_url,
    selling_price: row.selling_price,
    tax_rate: row.tax_rate,
    current_stock: row.current_stock,
    minimum_stock: row.minimum_stock,
    track_stock: row.track_stock,
    category_id: row.category_id,
    category_name: one(row.category)?.name ?? null,
    unit_name: one(row.unit)?.short_name ?? null,
  }));

  return {
    categories: (categoriesResult.data ?? []) as PosCategory[],
    products,
    initialCustomer,
    cashierName: profileResult.data?.full_name ?? "Cashier",
    role: context.role,
  };
}

export async function searchPosProducts(input: {
  query?: string;
  categoryId?: string | null;
  page?: number;
  pageSize?: number;
}) {
  const context = await requirePosContext("read");
  const supabase = await createClient();
  const query = cleanSearch(input.query);
  const page = Math.max(1, input.page ?? 1);
  const pageSize = Math.min(60, Math.max(12, input.pageSize ?? 40));

  let request = supabase
    .from("products")
    .select("id,name,sku,barcode,image_url,selling_price,tax_rate,current_stock,minimum_stock,track_stock,category_id,category:categories(name),unit:units(short_name)", { count: "exact" })
    .eq("shop_id", context.shopId)
    .eq("is_active", true)
    .order("name")
    .range((page - 1) * pageSize, page * pageSize - 1);

  if (input.categoryId) request = request.eq("category_id", input.categoryId);
  if (query) {
    request = request.or(`name.ilike.%${query}%,sku.ilike.%${query}%,barcode.ilike.%${query}%`);
  }

  const { data, error, count } = await request;
  if (error) {
    console.error("POS product search failed", error);
    throw new Error("Unable to search products.");
  }

  return {
    items: (data ?? []).map((row) => ({
      id: row.id,
      name: row.name,
      sku: row.sku,
      barcode: row.barcode,
      image_url: row.image_url,
      selling_price: row.selling_price,
      tax_rate: row.tax_rate,
      current_stock: row.current_stock,
      minimum_stock: row.minimum_stock,
      track_stock: row.track_stock,
      category_id: row.category_id,
      category_name: one(row.category)?.name ?? null,
      unit_name: one(row.unit)?.short_name ?? null,
    })) as PosProduct[],
    count: count ?? 0,
    page,
    pageSize,
  };
}

export async function searchPosCustomers(queryValue: string): Promise<PosCustomer[]> {
  const context = await requirePosContext("read");
  const supabase = await createClient();
  const query = cleanSearch(queryValue);

  let request = supabase
    .from("customers")
    .select("id,name,mobile,email,credit_limit")
    .eq("shop_id", context.shopId)
    .eq("is_active", true)
    .order("name")
    .limit(20);

  if (query) request = request.or(`name.ilike.%${query}%,mobile.ilike.%${query}%,email.ilike.%${query}%`);

  const { data, error } = await request;
  if (error) {
    console.error("POS customer search failed", error);
    throw new Error("Unable to search customers.");
  }

  if (!data?.length) return [];
  const ids = data.map((item) => item.id);
  const { data: dueRows, error: dueError } = await supabase
    .from("invoices")
    .select("customer_id,due_amount")
    .eq("shop_id", context.shopId)
    .in("customer_id", ids)
    .in("status", ["completed"])
    .gt("due_amount", 0);

  if (dueError) console.error("POS customer outstanding lookup failed", dueError);
  const outstanding = new Map<string, number>();
  for (const row of dueRows ?? []) {
    if (!row.customer_id) continue;
    outstanding.set(row.customer_id, (outstanding.get(row.customer_id) ?? 0) + Number(row.due_amount ?? 0));
  }

  return data.map((item) => ({ ...item, outstanding: outstanding.get(item.id) ?? 0 })) as PosCustomer[];
}

export async function getHeldBills(): Promise<HeldBillSummary[]> {
  const context = await requirePosContext("read");
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("invoices")
    .select("id,invoice_number,invoice_date,total_amount,customer_id,customer:customers(name),invoice_items(id)")
    .eq("shop_id", context.shopId)
    .eq("status", "held")
    .order("invoice_date", { ascending: false })
    .limit(50);

  if (error) {
    console.error("Held bills failed", error);
    throw new Error("Unable to load held bills.");
  }

  return (data ?? []).map((row) => ({
    id: row.id,
    invoice_number: row.invoice_number,
    invoice_date: row.invoice_date,
    total_amount: row.total_amount,
    customer_id: row.customer_id,
    customer_name: one(row.customer)?.name ?? null,
    item_count: Array.isArray(row.invoice_items) ? row.invoice_items.length : 0,
  }));
}

export async function getHeldBillDetail(invoiceId: string): Promise<HeldBillDetail | null> {
  const context = await requirePosContext("read");
  const supabase = await createClient();
  const { data: invoice, error } = await supabase
    .from("invoices")
    .select("id,invoice_number,customer_id,invoice_discount,notes,customer:customers(id,name,mobile,email,credit_limit)")
    .eq("shop_id", context.shopId)
    .eq("id", invoiceId)
    .eq("status", "held")
    .maybeSingle();

  if (error) {
    console.error("Held bill detail failed", error);
    throw new Error("Unable to resume this held bill.");
  }
  if (!invoice) return null;

  const { data: items, error: itemsError } = await supabase
    .from("invoice_items")
    .select("product_id,product_name,sku,quantity,selling_price,discount_amount,tax_rate,product:products(id,barcode,image_url,current_stock,selling_price,unit:units(short_name))")
    .eq("shop_id", context.shopId)
    .eq("invoice_id", invoiceId)
    .order("created_at");

  if (itemsError) {
    console.error("Held bill items failed", itemsError);
    throw new Error("Unable to load held bill items.");
  }

  return {
    invoice: {
      id: invoice.id,
      invoice_number: invoice.invoice_number,
      customer_id: invoice.customer_id,
      invoice_discount: invoice.invoice_discount,
      notes: invoice.notes,
    },
    customer: one(invoice.customer) as PosCustomer | null,
    items: (items ?? []).map((row) => {
      const product = one(row.product);
      const gross = Number(row.quantity) * Number(row.selling_price);
      const discountPercent = gross > 0 ? (Number(row.discount_amount) / gross) * 100 : 0;
      return {
        productId: row.product_id ?? product?.id ?? "",
        name: row.product_name,
        sku: row.sku,
        barcode: product?.barcode ?? null,
        imageUrl: product?.image_url ?? null,
        unitName: one(product?.unit ?? null)?.short_name ?? null,
        stock: String(product?.current_stock ?? "0"),
        quantity: String(row.quantity),
        unitPrice: String(row.selling_price),
        defaultPrice: String(product?.selling_price ?? row.selling_price),
        taxRate: String(row.tax_rate),
        discountPercent: discountPercent.toFixed(2).replace(/\.?0+$/, ""),
      };
    }),
  };
}

export async function getRecentBills(): Promise<RecentBillSummary[]> {
  const context = await requirePosContext("read");
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("invoices")
    .select("id,invoice_number,invoice_date,total_amount,paid_amount,due_amount,payment_status,customer:customers(name)")
    .eq("shop_id", context.shopId)
    .eq("status", "completed")
    .order("invoice_date", { ascending: false })
    .limit(50);

  if (error) {
    console.error("Recent bills failed", error);
    throw new Error("Unable to load recent bills.");
  }

  return (data ?? []).map((row) => ({
    id: row.id,
    invoice_number: row.invoice_number,
    invoice_date: row.invoice_date,
    total_amount: row.total_amount,
    paid_amount: row.paid_amount,
    due_amount: row.due_amount,
    payment_status: row.payment_status,
    customer_name: one(row.customer)?.name ?? null,
  }));
}

export async function getInvoiceDetail(invoiceId: string): Promise<InvoiceDetail | null> {
  const context = await requirePosContext("read");
  const supabase = await createClient();

  const { data: invoice, error } = await supabase
    .from("invoices")
    .select("id,invoice_number,invoice_date,subtotal,item_discount,invoice_discount,tax_amount,round_off,total_amount,paid_amount,due_amount,payment_status,notes,customer:customers(id,name,mobile,email,address,gst_number,tax_number)")
    .eq("shop_id", context.shopId)
    .eq("id", invoiceId)
    .in("status", ["completed", "held"])
    .maybeSingle();

  if (error) {
    console.error("Invoice detail failed", error);
    throw new Error("Unable to load invoice.");
  }
  if (!invoice) return null;

  const [shopResult, itemsResult, paymentsResult] = await Promise.all([
    supabase
      .from("shops")
      .select("name,mobile,email,address,city,state,postal_code,gst_number,tax_number,currency")
      .eq("id", context.shopId)
      .single(),
    supabase
      .from("invoice_items")
      .select("id,product_name,sku,quantity,selling_price,discount_amount,tax_rate,tax_amount,line_total")
      .eq("shop_id", context.shopId)
      .eq("invoice_id", invoiceId)
      .order("created_at"),
    supabase
      .from("payments")
      .select("id,payment_method,amount,reference_number,payment_date")
      .eq("shop_id", context.shopId)
      .eq("invoice_id", invoiceId)
      .eq("status", "completed")
      .order("payment_date"),
  ]);

  if (shopResult.error || itemsResult.error || paymentsResult.error) {
    console.error("Invoice relations failed", shopResult.error ?? itemsResult.error ?? paymentsResult.error);
    throw new Error("Unable to load invoice details.");
  }

  return {
    ...invoice,
    customer: one(invoice.customer),
    shop: shopResult.data,
    items: itemsResult.data ?? [],
    payments: paymentsResult.data ?? [],
  } as InvoiceDetail;
}
