# Billnivo — POS Billing & Invoice — Full-Stack Next.js + Supabase Implementation

## 1. Analyze the uploaded UI

The reference is a four-state POS collage: light desktop POS, light payment + success flow, dark desktop POS states, and dark tablet POS. The recurring visual system is Billnivo’s compact left navigation, fixed top header, indigo/violet primary actions, slim bordered cards, dense product/cart tables, rounded payment modals, error banners, and dark navy surfaces. The implementation below keeps the existing Billnivo `AppShell`, Sidebar, Header, theme, toast viewport and Tailwind design language instead of introducing another shell or UI framework.

The POS workspace is split into product browsing, customer/cart, and bill summary on wide desktops; it collapses into a two-column/tablet-friendly layout and then stacked mobile sections with horizontal table scrolling. Keyboard support includes F2 product search, Enter for scanner/SKU match, F4 payment, and Escape to close payment.

## 2. Identify the module and features

Module: **POS Billing & Invoice**. Implemented features include new sale; walk-in or selected customer; customer search and quick-add; product name/SKU/barcode search; category filtering; barcode-scanner-friendly Enter handling; stock availability; add/update/remove cart items; manual quantity; manager-authorized price override; item and invoice discounts; GST/tax; subtotal/round-off/grand total; cash/UPI/card/bank/credit; split payment; cash change; hold/resume/cancel held bills; complete sale; invoice numbering; recent bills; invoice print; actual PDF download; WhatsApp hand-off without fake delivery success; success/error/loading/empty/offline states; and atomic stock + invoice + payment persistence.

## 3. Identify the existing Supabase tables required

The module uses the existing `shops`, `branches`, `shop_users`, `categories`, `products`, `customers`, `invoices`, `invoice_items`, `payments`, `stock_ledger`, and `invoice_deliveries` tables. No duplicate product-stock, cart, dashboard or held-bill table is introduced. Held bills use the existing `invoices.status = 'held'` value plus `invoice_items`; held bills do not alter stock until completion.

## 4. Explain database relationships used

```text
auth.users
  -> shop_users (shop_id, branch_id, role)
      -> products -> categories / units
      -> customers
      -> invoices -> invoice_items -> products
                  -> payments
                  -> invoice_deliveries
      -> stock_ledger -> products
```

The browser never supplies a trusted `shop_id`. Every secure read/action resolves the authenticated user through `shop_users`; every RPC repeats that membership check inside PostgreSQL. Completed sales write the invoice, invoice items, payment rows, product stock reductions and stock-ledger rows in one database transaction.

## 5. Complete file/folder structure

```text
src/
├── app/
│   └── sales/
│       └── pos/
│           ├── page.tsx
│           ├── loading.tsx
│           ├── error.tsx
│           └── invoice/
│               └── [id]/
│                   ├── print/page.tsx
│                   └── pdf/route.ts
├── components/
│   ├── layout/
│   │   └── sidebar.tsx          # updated
│   └── pos/
│       ├── bill-dialogs.tsx
│       ├── bill-summary.tsx
│       ├── cart-panel.tsx
│       ├── customer-dialogs.tsx
│       ├── payment-dialog.tsx
│       ├── pos-utils.ts
│       ├── pos-workspace.tsx
│       ├── print-button.tsx
│       ├── product-browser.tsx
│       └── sale-success-dialog.tsx
├── lib/
│   └── pdf/simple-invoice-pdf.ts
├── services/
│   └── pos/
│       ├── auth.ts
│       ├── mutations.ts
│       └── queries.ts
├── types/pos.ts
└── validations/pos.ts

supabase/
└── migrations/
    └── 20260811_pos_billing_invoice.sql
```

## 6. Required npm packages

No new npm packages are required. The implementation uses the project’s existing Next.js, React, Tailwind CSS, Supabase packages and Lucide React. PDF generation is implemented server-side without another dependency.

## 7. Installation commands

No installation command is required for this module.

## 8. Environment variables required

```env
NEXT_PUBLIC_SUPABASE_URL=...
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=...
```

The implementation reuses the existing Supabase server/browser utilities. No service-role key or secret is used in client code.

## 9. Complete code file-by-file

### NEW FILE: `src/types/pos.ts`

Shared POS, payment, cart, held-bill and invoice types.

File: src/types/pos.ts

```ts
export type ShopRole =
  | "owner"
  | "admin"
  | "manager"
  | "cashier"
  | "inventory"
  | "accountant";

export interface PosShopContext {
  userId: string;
  shopId: string;
  branchId: string | null;
  role: ShopRole;
}

export interface PosCategory {
  id: string;
  name: string;
}

export interface PosProduct {
  id: string;
  name: string;
  sku: string | null;
  barcode: string | null;
  image_url: string | null;
  selling_price: string | number;
  tax_rate: string | number;
  current_stock: string | number;
  minimum_stock: string | number;
  track_stock: boolean;
  unit_name: string | null;
  category_id: string | null;
  category_name: string | null;
}

export interface PosCustomer {
  id: string;
  name: string;
  mobile: string | null;
  email: string | null;
  credit_limit?: string | number | null;
  outstanding?: string | number | null;
}

export interface PosCartItem {
  productId: string;
  name: string;
  sku: string | null;
  barcode: string | null;
  imageUrl: string | null;
  unitName: string | null;
  stock: string;
  quantity: string;
  unitPrice: string;
  defaultPrice: string;
  taxRate: string;
  discountPercent: string;
}

export type PosPaymentMethod = "cash" | "upi" | "card" | "bank" | "credit";

export interface PosPaymentInput {
  method: PosPaymentMethod;
  amount: string;
  referenceNumber?: string;
}

export interface PosSalePayload {
  customerId: string | null;
  items: Array<{
    productId: string;
    quantity: string;
    unitPrice: string;
    discountPercent: string;
  }>;
  invoiceDiscount: string;
  payments: PosPaymentInput[];
  notes?: string;
  heldInvoiceId?: string | null;
}

export interface HoldBillPayload {
  customerId: string | null;
  items: Array<{
    productId: string;
    quantity: string;
    unitPrice: string;
    discountPercent: string;
  }>;
  invoiceDiscount: string;
  notes?: string;
  heldInvoiceId?: string | null;
}

export interface CompletedSale {
  invoice_id: string;
  invoice_number: string;
  grand_total: string | number;
  paid_amount: string | number;
  due_amount: string | number;
  amount_tendered: string | number;
  change_return: string | number;
  payment_status: string;
  customer_name: string | null;
  customer_mobile: string | null;
  created_at: string;
}

export interface HeldBillSummary {
  id: string;
  invoice_number: string;
  invoice_date: string;
  total_amount: string | number;
  customer_id: string | null;
  customer_name: string | null;
  item_count: number;
}

export interface RecentBillSummary {
  id: string;
  invoice_number: string;
  invoice_date: string;
  total_amount: string | number;
  paid_amount: string | number;
  due_amount: string | number;
  payment_status: string;
  customer_name: string | null;
}

export interface HeldBillDetail {
  invoice: {
    id: string;
    invoice_number: string;
    customer_id: string | null;
    invoice_discount: string | number;
    notes: string | null;
  };
  customer: PosCustomer | null;
  items: PosCartItem[];
}

export interface InvoiceDetail {
  id: string;
  invoice_number: string;
  invoice_date: string;
  subtotal: string | number;
  item_discount: string | number;
  invoice_discount: string | number;
  tax_amount: string | number;
  round_off: string | number;
  total_amount: string | number;
  paid_amount: string | number;
  due_amount: string | number;
  payment_status: string;
  notes: string | null;
  customer: {
    id: string;
    name: string;
    mobile: string | null;
    email: string | null;
    address: string | null;
    gst_number: string | null;
    tax_number: string | null;
  } | null;
  shop: {
    name: string;
    mobile: string | null;
    email: string | null;
    address: string | null;
    city: string | null;
    state: string | null;
    postal_code: string | null;
    gst_number: string | null;
    tax_number: string | null;
    currency: string | null;
  };
  items: Array<{
    id: string;
    product_name: string;
    sku: string | null;
    quantity: string | number;
    selling_price: string | number;
    discount_amount: string | number;
    tax_rate: string | number;
    tax_amount: string | number;
    line_total: string | number;
  }>;
  payments: Array<{
    id: string;
    payment_method: string;
    amount: string | number;
    reference_number: string | null;
    payment_date: string;
  }>;
}

export interface PosInitialData {
  categories: PosCategory[];
  products: PosProduct[];
  initialCustomer: PosCustomer | null;
  cashierName: string;
  role: ShopRole;
}

export interface ActionResult<T = undefined> {
  ok: boolean;
  data?: T;
  error?: string;
  fieldErrors?: Record<string, string>;
}
```

### NEW FILE: `src/validations/pos.ts`

Reusable server-side validation for sale, hold-bill and quick-customer actions.

File: src/validations/pos.ts

```ts
import type {
  HoldBillPayload,
  PosPaymentMethod,
  PosSalePayload,
} from "@/types/pos";

const paymentMethods: PosPaymentMethod[] = [
  "cash",
  "upi",
  "card",
  "bank",
  "credit",
];

function decimalString(value: unknown, fallback = "0") {
  const text = String(value ?? "").trim();
  return /^\d+(?:\.\d{1,3})?$/.test(text) ? text : fallback;
}

function moneyString(value: unknown, fallback = "0") {
  const text = String(value ?? "").trim();
  return /^\d+(?:\.\d{1,2})?$/.test(text) ? text : fallback;
}

export function validateSalePayload(input: PosSalePayload) {
  const errors: Record<string, string> = {};

  if (!Array.isArray(input.items) || input.items.length === 0) {
    errors.items = "Add at least one product to the bill.";
  }

  const items = (input.items ?? []).map((item, index) => {
    const quantity = decimalString(item.quantity, "");
    const unitPrice = moneyString(item.unitPrice, "");
    const discountPercent = moneyString(item.discountPercent, "0");

    if (!item.productId) errors[`items.${index}.productId`] = "Product is required.";
    if (!quantity || Number(quantity) <= 0) errors[`items.${index}.quantity`] = "Quantity must be greater than zero.";
    if (!unitPrice || Number(unitPrice) < 0) errors[`items.${index}.unitPrice`] = "Price must be zero or greater.";
    if (Number(discountPercent) < 0 || Number(discountPercent) > 100) errors[`items.${index}.discountPercent`] = "Discount must be between 0 and 100.";

    return {
      productId: item.productId,
      quantity,
      unitPrice,
      discountPercent,
    };
  });

  const invoiceDiscount = moneyString(input.invoiceDiscount, "0");
  if (Number(invoiceDiscount) < 0) errors.invoiceDiscount = "Invoice discount cannot be negative.";

  if (!Array.isArray(input.payments) || input.payments.length === 0) {
    errors.payments = "Choose at least one payment method.";
  }

  const payments = (input.payments ?? []).map((payment, index) => {
    const amount = moneyString(payment.amount, "");
    if (!paymentMethods.includes(payment.method)) errors[`payments.${index}.method`] = "Invalid payment method.";
    if (!amount || Number(amount) <= 0) errors[`payments.${index}.amount`] = "Payment amount must be greater than zero.";
    return {
      method: payment.method,
      amount,
      referenceNumber: payment.referenceNumber?.trim() || undefined,
    };
  });

  return {
    success: Object.keys(errors).length === 0,
    errors,
    data: {
      customerId: input.customerId || null,
      items,
      invoiceDiscount,
      payments,
      notes: input.notes?.trim() || undefined,
      heldInvoiceId: input.heldInvoiceId || null,
    } satisfies PosSalePayload,
  };
}

export function validateHoldBillPayload(input: HoldBillPayload) {
  const errors: Record<string, string> = {};

  if (!Array.isArray(input.items) || input.items.length === 0) {
    errors.items = "Add at least one product before holding the bill.";
  }

  const items = (input.items ?? []).map((item, index) => {
    const quantity = decimalString(item.quantity, "");
    const unitPrice = moneyString(item.unitPrice, "");
    const discountPercent = moneyString(item.discountPercent, "0");

    if (!item.productId) errors[`items.${index}.productId`] = "Product is required.";
    if (!quantity || Number(quantity) <= 0) errors[`items.${index}.quantity`] = "Quantity must be greater than zero.";
    if (!unitPrice || Number(unitPrice) < 0) errors[`items.${index}.unitPrice`] = "Price must be zero or greater.";
    if (Number(discountPercent) < 0 || Number(discountPercent) > 100) errors[`items.${index}.discountPercent`] = "Discount must be between 0 and 100.";

    return {
      productId: item.productId,
      quantity,
      unitPrice,
      discountPercent,
    };
  });

  const invoiceDiscount = moneyString(input.invoiceDiscount, "0");

  return {
    success: Object.keys(errors).length === 0,
    errors,
    data: {
      customerId: input.customerId || null,
      items,
      invoiceDiscount,
      notes: input.notes?.trim() || undefined,
      heldInvoiceId: input.heldInvoiceId || null,
    } satisfies HoldBillPayload,
  };
}

export function validateQuickCustomer(input: {
  name: string;
  mobile?: string;
  email?: string;
}) {
  const errors: Record<string, string> = {};
  const name = input.name.trim();
  const mobile = input.mobile?.trim() || "";
  const email = input.email?.trim().toLowerCase() || "";

  if (name.length < 2) errors.name = "Customer name is required.";
  if (mobile && !/^[+\d][\d\s()-]{6,29}$/.test(mobile)) errors.mobile = "Enter a valid mobile number.";
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errors.email = "Enter a valid email address.";

  return {
    success: Object.keys(errors).length === 0,
    errors,
    data: { name, mobile: mobile || null, email: email || null },
  };
}
```

### NEW FILE: `src/services/pos/auth.ts`

Supabase Auth + shop membership + role authorization for POS.

File: src/services/pos/auth.ts

```ts
import "server-only";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { PosShopContext, ShopRole } from "@/types/pos";

export type PosPermission = "read" | "sale" | "hold" | "price_override";

const permissions: Record<PosPermission, ShopRole[]> = {
  read: ["owner", "admin", "manager", "cashier", "inventory", "accountant"],
  sale: ["owner", "admin", "manager", "cashier"],
  hold: ["owner", "admin", "manager", "cashier"],
  price_override: ["owner", "admin", "manager"],
};

export async function requirePosContext(
  permission: PosPermission = "read",
): Promise<PosShopContext> {
  const supabase = await createClient();
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) redirect("/login");

  const { data: membership, error } = await supabase
    .from("shop_users")
    .select("shop_id,branch_id,role,is_active")
    .eq("user_id", user.id)
    .eq("is_active", true)
    .limit(1)
    .maybeSingle();

  if (error) {
    console.error("POS shop membership lookup failed", error);
    throw new Error("Unable to verify your Billnivo account.");
  }

  if (!membership) throw new Error("No active shop is assigned to this account.");

  const role = membership.role as ShopRole;
  if (!permissions[permission].includes(role)) {
    throw new Error("You do not have permission to perform this action.");
  }

  return {
    userId: user.id,
    shopId: membership.shop_id,
    branchId: membership.branch_id,
    role,
  };
}

export function canOverridePrice(role: ShopRole) {
  return permissions.price_override.includes(role);
}
```

### NEW FILE: `src/services/pos/queries.ts`

Shop-scoped product/customer search, held bills, recent bills and invoice reads.

File: src/services/pos/queries.ts

```ts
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
```

### NEW FILE: `src/services/pos/mutations.ts`

Server Actions for search, customer quick-add, hold/cancel bills, atomic sale completion and WhatsApp preparation.

File: src/services/pos/mutations.ts

```ts
"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requirePosContext } from "@/services/pos/auth";
import { validateHoldBillPayload, validateQuickCustomer, validateSalePayload } from "@/validations/pos";
import type {
  ActionResult,
  CompletedSale,
  HoldBillPayload,
  PosCustomer,
  PosSalePayload,
} from "@/types/pos";

function friendlyDbError(message?: string) {
  const text = (message ?? "").toLowerCase();
  if (text.includes("insufficient stock")) return "Insufficient stock for one or more products.";
  if (text.includes("walk-in") && text.includes("credit")) return "Credit sales require a selected customer.";
  if (text.includes("payment") && text.includes("incomplete")) return "Payment is incomplete. Collect the remaining amount or add it as credit.";
  if (text.includes("price override")) return "You do not have permission to change the selling price.";
  if (text.includes("duplicate mobile")) return "This mobile number is already used by another customer.";
  if (text.includes("duplicate email")) return "This email address is already used by another customer.";
  if (text.includes("permission") || text.includes("not allowed")) return "You do not have permission to perform this action.";
  if (text.includes("held bill")) return "This held bill is no longer available.";
  return "Unable to complete the request. Please try again.";
}

export async function searchProductsAction(input: { query?: string; categoryId?: string | null; page?: number }) {
  const { searchPosProducts } = await import("@/services/pos/queries");
  try {
    return { ok: true, data: await searchPosProducts(input) };
  } catch (error) {
    console.error("POS product search action failed", error);
    return { ok: false, error: "Unable to search products." };
  }
}

export async function searchCustomersAction(query: string) {
  const { searchPosCustomers } = await import("@/services/pos/queries");
  try {
    return { ok: true, data: await searchPosCustomers(query) };
  } catch (error) {
    console.error("POS customer search action failed", error);
    return { ok: false, error: "Unable to search customers." };
  }
}

export async function quickAddCustomerAction(input: { name: string; mobile?: string; email?: string }): Promise<ActionResult<PosCustomer>> {
  await requirePosContext("sale");
  const parsed = validateQuickCustomer(input);
  if (!parsed.success) return { ok: false, error: "Please correct the highlighted fields.", fieldErrors: parsed.errors };

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("billnivo_pos_quick_add_customer", {
    p_name: parsed.data.name,
    p_mobile: parsed.data.mobile,
    p_email: parsed.data.email,
  });

  if (error) {
    console.error("Quick add customer failed", error);
    return { ok: false, error: friendlyDbError(error.message) };
  }

  return { ok: true, data: data as PosCustomer };
}

export async function holdBillAction(input: HoldBillPayload): Promise<ActionResult<{ invoiceId: string; invoiceNumber: string }>> {
  await requirePosContext("hold");
  const parsed = validateHoldBillPayload(input);
  if (!parsed.success) return { ok: false, error: "Please correct the bill before holding it.", fieldErrors: parsed.errors };

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("billnivo_hold_bill", {
    p_customer_id: parsed.data.customerId,
    p_items: parsed.data.items.map((item) => ({
      product_id: item.productId,
      quantity: item.quantity,
      unit_price: item.unitPrice,
      discount_percent: item.discountPercent,
    })),
    p_invoice_discount: parsed.data.invoiceDiscount,
    p_notes: parsed.data.notes ?? null,
    p_existing_invoice_id: parsed.data.heldInvoiceId,
  });

  if (error) {
    console.error("Hold bill failed", error);
    return { ok: false, error: friendlyDbError(error.message) };
  }

  revalidatePath("/sales/pos");
  return {
    ok: true,
    data: {
      invoiceId: String((data as { invoice_id: string }).invoice_id),
      invoiceNumber: String((data as { invoice_number: string }).invoice_number),
    },
  };
}

export async function completeSaleAction(input: PosSalePayload): Promise<ActionResult<CompletedSale>> {
  await requirePosContext("sale");
  const parsed = validateSalePayload(input);
  if (!parsed.success) return { ok: false, error: "Please correct the bill before completing the sale.", fieldErrors: parsed.errors };

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("billnivo_complete_sale", {
    p_customer_id: parsed.data.customerId,
    p_items: parsed.data.items.map((item) => ({
      product_id: item.productId,
      quantity: item.quantity,
      unit_price: item.unitPrice,
      discount_percent: item.discountPercent,
    })),
    p_invoice_discount: parsed.data.invoiceDiscount,
    p_payments: parsed.data.payments.map((payment) => ({
      method: payment.method,
      amount: payment.amount,
      reference_number: payment.referenceNumber ?? null,
    })),
    p_notes: parsed.data.notes ?? null,
    p_held_invoice_id: parsed.data.heldInvoiceId,
  });

  if (error) {
    console.error("Complete sale failed", error);
    return { ok: false, error: friendlyDbError(error.message) };
  }

  revalidatePath("/sales/pos");
  revalidatePath("/inventory");
  revalidatePath("/customers");
  return { ok: true, data: data as CompletedSale };
}

export async function getHeldBillsAction() {
  const { getHeldBills } = await import("@/services/pos/queries");
  try {
    return { ok: true, data: await getHeldBills() };
  } catch (error) {
    console.error("Held bills action failed", error);
    return { ok: false, error: "Unable to load held bills." };
  }
}

export async function getHeldBillAction(invoiceId: string) {
  const { getHeldBillDetail } = await import("@/services/pos/queries");
  try {
    const data = await getHeldBillDetail(invoiceId);
    return data ? { ok: true, data } : { ok: false, error: "Held bill not found." };
  } catch (error) {
    console.error("Held bill detail action failed", error);
    return { ok: false, error: "Unable to resume held bill." };
  }
}

export async function cancelHeldBillAction(invoiceId: string): Promise<ActionResult> {
  await requirePosContext("hold");
  const supabase = await createClient();
  const { error } = await supabase.rpc("billnivo_cancel_held_bill", { p_invoice_id: invoiceId });
  if (error) {
    console.error("Cancel held bill failed", error);
    return { ok: false, error: friendlyDbError(error.message) };
  }
  revalidatePath("/sales/pos");
  return { ok: true };
}

export async function getRecentBillsAction() {
  const { getRecentBills } = await import("@/services/pos/queries");
  try {
    return { ok: true, data: await getRecentBills() };
  } catch (error) {
    console.error("Recent bills action failed", error);
    return { ok: false, error: "Unable to load recent bills." };
  }
}

export async function prepareWhatsAppInvoiceAction(invoiceId: string): Promise<ActionResult<{ url: string }>> {
  const context = await requirePosContext("read");
  const { getInvoiceDetail } = await import("@/services/pos/queries");
  const invoice = await getInvoiceDetail(invoiceId);
  if (!invoice) return { ok: false, error: "Invoice not found." };
  if (!invoice.customer?.mobile) return { ok: false, error: "This customer does not have a mobile number." };

  const normalized = invoice.customer.mobile.replace(/\D/g, "");
  if (normalized.length < 7) return { ok: false, error: "Customer mobile number is invalid." };

  const supabase = await createClient();
  const message = `Thank you for shopping with ${invoice.shop.name}. Your invoice ${invoice.invoice_number} for INR ${Number(invoice.total_amount).toFixed(2)} is ready.`;
  const { error } = await supabase.from("invoice_deliveries").insert({
    shop_id: context.shopId,
    invoice_id: invoice.id,
    delivery_type: "whatsapp",
    recipient: invoice.customer.mobile,
    message,
    status: "pending",
  });

  if (error) {
    console.error("WhatsApp delivery log failed", error);
    return { ok: false, error: "Unable to prepare WhatsApp delivery." };
  }

  return { ok: true, data: { url: `https://wa.me/${normalized}?text=${encodeURIComponent(message)}` } };
}
```

### NEW FILE: `src/components/pos/pos-utils.ts`

Integer-minor-unit client preview calculations to avoid careless floating-point money arithmetic.

File: src/components/pos/pos-utils.ts

```ts
import type { PosCartItem } from "@/types/pos";

export function toMinor(value: string | number | null | undefined) {
  const text = String(value ?? "0").trim();
  if (!/^\d+(?:\.\d+)?$/.test(text)) return 0;
  const [whole, fraction = ""] = text.split(".");
  const padded = `${fraction}00`.slice(0, 2);
  return Number(whole) * 100 + Number(padded);
}

export function minorToMoney(minor: number) {
  return (minor / 100).toFixed(2);
}

export function formatMoney(value: string | number | null | undefined) {
  const amount = typeof value === "number" ? value : Number(value ?? 0);
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number.isFinite(amount) ? amount : 0);
}

export function calculateCart(items: PosCartItem[], invoiceDiscount: string) {
  let subtotal = 0;
  let itemDiscount = 0;
  let tax = 0;

  const lines = items.map((item) => {
    const quantityMilli = Math.round(Number(item.quantity || 0) * 1000);
    const priceMinor = toMinor(item.unitPrice);
    const grossMinor = Math.round((quantityMilli * priceMinor) / 1000);
    const discountBasisPoints = Math.round(Number(item.discountPercent || 0) * 100);
    const discountMinor = Math.round((grossMinor * discountBasisPoints) / 10000);
    const taxableMinor = Math.max(0, grossMinor - discountMinor);
    const taxBasisPoints = Math.round(Number(item.taxRate || 0) * 100);
    const taxMinor = Math.round((taxableMinor * taxBasisPoints) / 10000);
    const totalMinor = taxableMinor + taxMinor;

    subtotal += grossMinor;
    itemDiscount += discountMinor;
    tax += taxMinor;

    return { grossMinor, discountMinor, taxMinor, totalMinor };
  });

  const invoiceDiscountMinor = Math.max(0, toMinor(invoiceDiscount));
  const beforeRound = Math.max(0, subtotal - itemDiscount + tax - invoiceDiscountMinor);
  const roundedRupees = Math.round(beforeRound / 100);
  const grandTotal = roundedRupees * 100;
  const roundOff = grandTotal - beforeRound;

  return {
    lines,
    subtotal,
    itemDiscount,
    invoiceDiscount: invoiceDiscountMinor,
    tax,
    roundOff,
    grandTotal,
  };
}
```

### NEW FILE: `src/components/pos/product-browser.tsx`

Responsive database-backed product search, category filtering and barcode/SKU entry.

File: src/components/pos/product-browser.tsx

```tsx
"use client";

import { Barcode, PackageSearch, Search } from "lucide-react";
import { useEffect, useRef, useState, useTransition } from "react";
import { searchProductsAction } from "@/services/pos/mutations";
import type { PosCategory, PosProduct } from "@/types/pos";
import { cn } from "@/lib/utils";
import { formatMoney } from "@/components/pos/pos-utils";

export function ProductBrowser({
  initialProducts,
  categories,
  onAdd,
}: {
  initialProducts: PosProduct[];
  categories: PosCategory[];
  onAdd: (product: PosProduct) => void;
}) {
  const [products, setProducts] = useState(initialProducts);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if (event.key === "F2") {
        event.preventDefault();
        inputRef.current?.focus();
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      startTransition(async () => {
        const result = await searchProductsAction({ query, categoryId: category });
        if (!result.ok || !result.data) {
          setError(result.error ?? "Unable to search products.");
          return;
        }
        setError(null);
        setProducts(result.data.items);
      });
    }, 250);
    return () => window.clearTimeout(timer);
  }, [query, category]);

  const handleEnter = () => {
    const normalized = query.trim().toLowerCase();
    if (!normalized) return;
    const exact = products.find(
      (product) => product.barcode?.toLowerCase() === normalized || product.sku?.toLowerCase() === normalized,
    );
    if (exact) onAdd(exact);
  };

  return (
    <section className="min-w-0">
      <div className="relative">
        <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
        <input
          ref={inputRef}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") handleEnter();
          }}
          placeholder="Search product, SKU or scan barcode"
          autoComplete="off"
          className="h-10 w-full rounded-lg border border-slate-200 bg-white pl-10 pr-20 text-xs outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/10 dark:border-slate-700 dark:bg-slate-900"
        />
        <span className="absolute right-2 top-1/2 flex -translate-y-1/2 items-center gap-1 rounded-md bg-slate-100 px-2 py-1 text-[9px] text-slate-500 dark:bg-slate-800">
          <Barcode className="size-3" /> F2
        </span>
      </div>

      <div className="mt-3 flex gap-2 overflow-x-auto pb-1">
        <button
          type="button"
          onClick={() => setCategory(null)}
          className={cn("h-8 shrink-0 rounded-full px-3 text-[10px] font-semibold", !category ? "bg-gradient-to-r from-indigo-600 to-violet-600 text-white" : "border border-slate-200 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300")}
        >
          All
        </button>
        {categories.map((item) => (
          <button
            type="button"
            key={item.id}
            onClick={() => setCategory(item.id)}
            className={cn("h-8 shrink-0 rounded-full px-3 text-[10px] font-medium", category === item.id ? "bg-gradient-to-r from-indigo-600 to-violet-600 text-white" : "border border-slate-200 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300")}
          >
            {item.name}
          </button>
        ))}
      </div>

      {error ? (
        <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-600 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">{error}</div>
      ) : products.length === 0 && !isPending ? (
        <div className="mt-4 grid min-h-64 place-items-center rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center dark:border-slate-700 dark:bg-slate-900/60">
          <div><PackageSearch className="mx-auto size-8 text-slate-300" /><p className="mt-3 text-sm font-semibold">No products found</p><p className="mt-1 text-xs text-slate-400">Try another product name, SKU or barcode.</p></div>
        </div>
      ) : (
        <div className={cn("mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-2 2xl:grid-cols-3", isPending && "opacity-60")}>
          {products.map((product) => {
            const stock = Number(product.current_stock ?? 0);
            const out = product.track_stock && stock <= 0;
            const low = product.track_stock && stock > 0 && stock <= Number(product.minimum_stock ?? 0);
            return (
              <button
                type="button"
                key={product.id}
                onClick={() => onAdd(product)}
                disabled={out}
                className="group min-h-28 rounded-xl border border-slate-200 bg-white p-3 text-left transition hover:border-indigo-300 hover:shadow-sm disabled:cursor-not-allowed disabled:opacity-55 dark:border-slate-800 dark:bg-slate-900/70 dark:hover:border-indigo-700"
              >
                <div className="flex items-start gap-3">
                  <div className="grid size-11 shrink-0 place-items-center overflow-hidden rounded-lg bg-slate-100 dark:bg-slate-800">
                    {product.image_url ? <img src={product.image_url} alt="" className="h-full w-full object-cover" /> : <PackageSearch className="size-5 text-slate-400" />}
                  </div>
                  <div className="min-w-0">
                    <p className="line-clamp-2 text-[11px] font-semibold text-slate-800 dark:text-slate-100">{product.name}</p>
                    <p className="mt-1 text-[10px] font-semibold text-slate-600 dark:text-slate-300">{formatMoney(product.selling_price)}</p>
                  </div>
                </div>
                <div className="mt-3 flex items-center justify-between gap-2">
                  <span className={cn("rounded px-1.5 py-0.5 text-[9px] font-medium", out ? "bg-rose-50 text-rose-600 dark:bg-rose-500/10 dark:text-rose-300" : low ? "bg-amber-50 text-amber-600 dark:bg-amber-500/10 dark:text-amber-300" : "bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-300")}>{out ? "Out of Stock" : low ? "Low Stock" : "In Stock"}</span>
                  <span className="text-[9px] text-slate-400">{stock} {product.unit_name ?? "pcs"}</span>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}
```

### NEW FILE: `src/components/pos/customer-dialogs.tsx`

Customer search/select and POS quick-add dialogs.

File: src/components/pos/customer-dialogs.tsx

```tsx
"use client";

import { Search, UserPlus, Users, X } from "lucide-react";
import { useEffect, useState, useTransition } from "react";
import { Field, Input } from "@/components/ui/primitives";
import { quickAddCustomerAction, searchCustomersAction } from "@/services/pos/mutations";
import type { PosCustomer } from "@/types/pos";
import { formatMoney } from "@/components/pos/pos-utils";

function DialogShell({ title, children, onClose }: { title: string; children: React.ReactNode; onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-[80] grid place-items-center bg-slate-950/45 p-4" role="dialog" aria-modal="true">
      <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-[#0b1e2b]">
        <div className="flex h-12 items-center justify-between border-b border-slate-200 px-4 dark:border-slate-800"><h2 className="text-sm font-semibold">{title}</h2><button type="button" onClick={onClose} className="grid size-8 place-items-center rounded-md hover:bg-slate-100 dark:hover:bg-slate-800"><X className="size-4" /></button></div>
        {children}
      </div>
    </div>
  );
}

export function CustomerSelectDialog({ onClose, onSelect, onQuickAdd }: { onClose: () => void; onSelect: (customer: PosCustomer | null) => void; onQuickAdd: () => void }) {
  const [query, setQuery] = useState("");
  const [items, setItems] = useState<PosCustomer[]>([]);
  const [isPending, startTransition] = useTransition();

  useEffect(() => {
    const timer = window.setTimeout(() => {
      startTransition(async () => {
        const result = await searchCustomersAction(query);
        if (result.ok && result.data) setItems(result.data);
      });
    }, 250);
    return () => window.clearTimeout(timer);
  }, [query]);

  return (
    <DialogShell title="Select Customer" onClose={onClose}>
      <div className="p-4">
        <div className="relative"><Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" /><Input autoFocus value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Name / Mobile / Email" className="pl-9" /></div>
        <button type="button" onClick={() => { onSelect(null); onClose(); }} className="mt-3 flex w-full items-center gap-3 rounded-xl border border-slate-200 p-3 text-left hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"><span className="grid size-9 place-items-center rounded-full bg-indigo-50 text-indigo-600 dark:bg-indigo-500/10"><Users className="size-4" /></span><div><p className="text-xs font-semibold">Walk-in Customer</p><p className="text-[10px] text-slate-400">No customer account selected</p></div></button>
        <div className="mt-3 max-h-72 space-y-2 overflow-y-auto">
          {isPending && <p className="py-4 text-center text-xs text-slate-400">Searching customers...</p>}
          {!isPending && items.map((customer) => (
            <button type="button" key={customer.id} onClick={() => { onSelect(customer); onClose(); }} className="flex w-full items-center justify-between rounded-xl border border-slate-200 p-3 text-left hover:border-indigo-300 dark:border-slate-700 dark:hover:border-indigo-700">
              <div><p className="text-xs font-semibold">{customer.name}</p><p className="mt-0.5 text-[10px] text-slate-400">{customer.mobile || customer.email || "No contact details"}</p></div>
              <div className="text-right"><p className="text-[9px] text-slate-400">Outstanding</p><p className="text-[10px] font-semibold text-rose-500">{formatMoney(customer.outstanding ?? 0)}</p></div>
            </button>
          ))}
        </div>
        <button type="button" onClick={onQuickAdd} className="mt-4 inline-flex h-9 w-full items-center justify-center gap-2 rounded-lg border border-indigo-200 text-xs font-semibold text-indigo-600 hover:bg-indigo-50 dark:border-indigo-800 dark:text-indigo-300 dark:hover:bg-indigo-500/10"><UserPlus className="size-4" /> Quick Add Customer</button>
      </div>
    </DialogShell>
  );
}

export function QuickAddCustomerDialog({ onClose, onCreated }: { onClose: () => void; onCreated: (customer: PosCustomer) => void }) {
  const [values, setValues] = useState({ name: "", mobile: "", email: "" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const submit = () => {
    setServerError(null);
    startTransition(async () => {
      const result = await quickAddCustomerAction(values);
      if (!result.ok || !result.data) {
        setErrors(result.fieldErrors ?? {});
        setServerError(result.error ?? "Unable to add customer.");
        return;
      }
      onCreated(result.data);
      onClose();
    });
  };

  return (
    <DialogShell title="Quick Add Customer" onClose={onClose}>
      <div className="space-y-4 p-4">
        <Field label="Name" required error={errors.name}><Input autoFocus value={values.name} onChange={(event) => setValues((current) => ({ ...current, name: event.target.value }))} placeholder="Customer name" /></Field>
        <Field label="Mobile" error={errors.mobile}><Input value={values.mobile} onChange={(event) => setValues((current) => ({ ...current, mobile: event.target.value }))} placeholder="+91 98765 43210" /></Field>
        <Field label="Email" error={errors.email}><Input type="email" value={values.email} onChange={(event) => setValues((current) => ({ ...current, email: event.target.value }))} placeholder="customer@example.com" /></Field>
        {serverError && <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-600 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">{serverError}</div>}
        <div className="flex justify-end gap-2 border-t border-slate-200 pt-4 dark:border-slate-800"><button type="button" onClick={onClose} className="h-9 rounded-lg border border-slate-200 px-4 text-xs font-medium dark:border-slate-700">Cancel</button><button type="button" disabled={isPending} onClick={submit} className="h-9 rounded-lg bg-gradient-to-r from-indigo-600 to-violet-600 px-4 text-xs font-semibold text-white disabled:opacity-50">{isPending ? "Saving..." : "Add Customer"}</button></div>
      </div>
    </DialogShell>
  );
}
```

### NEW FILE: `src/components/pos/cart-panel.tsx`

Invoice cart with quantity, permission-aware price, discount, tax and remove controls.

File: src/components/pos/cart-panel.tsx

```tsx
"use client";

import { Minus, Plus, Trash2, UserRound } from "lucide-react";
import { calculateCart, formatMoney, minorToMoney } from "@/components/pos/pos-utils";
import type { PosCartItem, PosCustomer, ShopRole } from "@/types/pos";
import { cn } from "@/lib/utils";

export function CartPanel({
  customer,
  items,
  invoiceDiscount,
  notes,
  role,
  onCustomer,
  onQuickAdd,
  onChangeItem,
  onRemove,
  onDiscount,
  onNotes,
  onClear,
}: {
  customer: PosCustomer | null;
  items: PosCartItem[];
  invoiceDiscount: string;
  notes: string;
  role: ShopRole;
  onCustomer: () => void;
  onQuickAdd: () => void;
  onChangeItem: (index: number, patch: Partial<PosCartItem>) => void;
  onRemove: (index: number) => void;
  onDiscount: (value: string) => void;
  onNotes: (value: string) => void;
  onClear: () => void;
}) {
  const totals = calculateCart(items, invoiceDiscount);
  const canOverridePrice = ["owner", "admin", "manager"].includes(role);

  return (
    <section className="min-w-0 rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900/70">
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 p-3 dark:border-slate-800">
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <span className="grid size-9 shrink-0 place-items-center rounded-full bg-indigo-50 text-indigo-600 dark:bg-indigo-500/10 dark:text-indigo-300"><UserRound className="size-4" /></span>
          <div className="min-w-0"><p className="truncate text-xs font-semibold">{customer?.name ?? "Walk-in Customer"}</p><p className="truncate text-[9px] text-slate-400">{customer ? customer.mobile || customer.email || "Customer selected" : "No customer selected"}</p></div>
        </div>
        <button type="button" onClick={onCustomer} className="h-8 rounded-md border border-slate-200 px-2.5 text-[10px] font-medium text-indigo-600 dark:border-slate-700 dark:text-indigo-300">{customer ? "Change" : "Select Customer"}</button>
        <button type="button" onClick={onQuickAdd} className="h-8 rounded-md border border-slate-200 px-2.5 text-[10px] font-medium dark:border-slate-700">+ Quick Add</button>
      </div>

      {items.length === 0 ? (
        <div className="grid min-h-72 place-items-center p-8 text-center"><div><div className="mx-auto grid size-12 place-items-center rounded-full bg-slate-100 text-slate-400 dark:bg-slate-800"><Plus className="size-5" /></div><p className="mt-3 text-sm font-semibold">Cart is empty</p><p className="mt-1 text-xs text-slate-400">Search or scan a product to start a new sale.</p></div></div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[670px] text-left">
            <thead className="border-b border-slate-200 bg-slate-50/70 text-[9px] uppercase tracking-wide text-slate-400 dark:border-slate-800 dark:bg-slate-950/30"><tr><th className="px-3 py-2.5">Product</th><th className="px-2 py-2.5 text-center">Qty</th><th className="px-2 py-2.5">Rate</th><th className="px-2 py-2.5">Discount %</th><th className="px-2 py-2.5">Tax</th><th className="px-2 py-2.5 text-right">Total</th><th className="px-2 py-2.5"></th></tr></thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {items.map((item, index) => {
                const line = totals.lines[index];
                const stock = Number(item.stock);
                const insufficient = Number(item.quantity) > stock;
                return (
                  <tr key={item.productId} className="text-[10px]">
                    <td className="px-3 py-3"><p className="max-w-40 font-medium text-slate-800 dark:text-slate-100">{item.name}</p><p className="mt-0.5 text-[9px] text-slate-400">{item.sku || item.barcode || "No SKU"}</p>{insufficient && <p className="mt-1 text-[9px] font-medium text-rose-500">Insufficient stock. Only {stock} available.</p>}</td>
                    <td className="px-2 py-3"><div className="mx-auto flex w-fit items-center rounded-md border border-slate-200 dark:border-slate-700"><button type="button" aria-label="Decrease quantity" onClick={() => onChangeItem(index, { quantity: String(Math.max(0.001, Number(item.quantity) - 1)) })} className="grid size-7 place-items-center"><Minus className="size-3" /></button><input aria-label={`Quantity for ${item.name}`} value={item.quantity} onChange={(event) => onChangeItem(index, { quantity: event.target.value.replace(/[^\d.]/g, "") })} className="h-7 w-12 border-x border-slate-200 bg-transparent text-center text-[10px] outline-none dark:border-slate-700" /><button type="button" aria-label="Increase quantity" onClick={() => onChangeItem(index, { quantity: String(Number(item.quantity || 0) + 1) })} className="grid size-7 place-items-center"><Plus className="size-3" /></button></div></td>
                    <td className="px-2 py-3"><div className="relative"><span className="absolute left-2 top-1/2 -translate-y-1/2 text-[9px] text-slate-400">₹</span><input value={item.unitPrice} readOnly={!canOverridePrice} title={canOverridePrice ? "Change selling price" : "Price changes require manager permission"} onChange={(event) => onChangeItem(index, { unitPrice: event.target.value.replace(/[^\d.]/g, "") })} className={cn("h-8 w-20 rounded-md border border-slate-200 bg-transparent pl-5 pr-1 text-[10px] outline-none focus:border-indigo-500 dark:border-slate-700", !canOverridePrice && "cursor-not-allowed opacity-70")} /></div></td>
                    <td className="px-2 py-3"><input value={item.discountPercent} onChange={(event) => onChangeItem(index, { discountPercent: event.target.value.replace(/[^\d.]/g, "") })} className="h-8 w-16 rounded-md border border-slate-200 bg-transparent px-2 text-[10px] outline-none focus:border-indigo-500 dark:border-slate-700" /></td>
                    <td className="px-2 py-3 text-slate-500">{Number(item.taxRate).toFixed(2).replace(/\.?0+$/, "")}%</td>
                    <td className="px-2 py-3 text-right font-semibold">{formatMoney(minorToMoney(line?.totalMinor ?? 0))}</td>
                    <td className="px-2 py-3"><button type="button" onClick={() => onRemove(index)} aria-label={`Remove ${item.name}`} className="grid size-7 place-items-center rounded-md text-slate-400 hover:bg-rose-50 hover:text-rose-500 dark:hover:bg-rose-500/10"><Trash2 className="size-3.5" /></button></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <div className="flex flex-col gap-3 border-t border-slate-200 p-3 dark:border-slate-800 sm:flex-row sm:items-center">
        <input value={notes} onChange={(event) => onNotes(event.target.value)} placeholder="+ Add note" className="h-8 min-w-0 flex-1 rounded-md border border-transparent bg-slate-50 px-3 text-[10px] outline-none focus:border-indigo-400 dark:bg-slate-950/40" />
        <div className="flex items-center gap-2"><span className="text-[10px] text-slate-400">Invoice Discount</span><div className="relative"><span className="absolute left-2 top-1/2 -translate-y-1/2 text-[9px] text-slate-400">₹</span><input value={invoiceDiscount} onChange={(event) => onDiscount(event.target.value.replace(/[^\d.]/g, ""))} className="h-8 w-24 rounded-md border border-slate-200 bg-transparent pl-5 pr-2 text-[10px] outline-none focus:border-indigo-500 dark:border-slate-700" /></div><button type="button" onClick={onClear} disabled={items.length === 0} className="h-8 rounded-md px-2.5 text-[10px] text-slate-500 hover:bg-slate-100 disabled:opacity-50 dark:hover:bg-slate-800">Clear Cart</button></div>
      </div>
    </section>
  );
}
```

### NEW FILE: `src/components/pos/bill-summary.tsx`

Bill summary and primary Pay action.

File: src/components/pos/bill-summary.tsx

```tsx
"use client";

import { ArrowRight, LockKeyhole } from "lucide-react";
import { calculateCart, formatMoney, minorToMoney } from "@/components/pos/pos-utils";
import type { PosCartItem } from "@/types/pos";

export function BillSummary({ items, invoiceDiscount, onPay, disabled }: { items: PosCartItem[]; invoiceDiscount: string; onPay: () => void; disabled?: boolean }) {
  const totals = calculateCart(items, invoiceDiscount);
  return (
    <aside className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70">
      <h2 className="text-xs font-semibold">Bill Summary</h2>
      <div className="mt-4 space-y-3 text-[10px]">
        <div className="flex justify-between gap-3"><span className="text-slate-400">Subtotal ({items.length} items)</span><span className="font-medium">{formatMoney(minorToMoney(totals.subtotal))}</span></div>
        <div className="flex justify-between gap-3"><span className="text-slate-400">Item Discount</span><span className="font-medium text-emerald-600">- {formatMoney(minorToMoney(totals.itemDiscount))}</span></div>
        <div className="flex justify-between gap-3"><span className="text-slate-400">Invoice Discount</span><span className="font-medium text-emerald-600">- {formatMoney(minorToMoney(totals.invoiceDiscount))}</span></div>
        <div className="flex justify-between gap-3"><span className="text-slate-400">Tax / GST</span><span className="font-medium">{formatMoney(minorToMoney(totals.tax))}</span></div>
        <div className="flex justify-between gap-3"><span className="text-slate-400">Round Off</span><span className="font-medium">{totals.roundOff >= 0 ? "+ " : "- "}{formatMoney(minorToMoney(Math.abs(totals.roundOff)))}</span></div>
      </div>
      <div className="mt-4 border-t border-dashed border-slate-300 pt-4 text-right dark:border-slate-700"><p className="text-[9px] text-slate-400">Grand Total</p><p className="mt-1 text-2xl font-bold tracking-tight text-indigo-600 dark:text-indigo-400">{formatMoney(minorToMoney(totals.grandTotal))}</p></div>
      <button type="button" onClick={onPay} disabled={disabled || items.length === 0} className="mt-4 flex h-12 w-full items-center justify-center gap-3 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 text-sm font-semibold text-white shadow-lg shadow-indigo-500/15 transition hover:from-indigo-700 hover:to-violet-700 disabled:pointer-events-none disabled:opacity-50">Pay {formatMoney(minorToMoney(totals.grandTotal))}<ArrowRight className="size-4" /></button>
      <p className="mt-3 flex items-center justify-center gap-1.5 text-[9px] text-slate-400"><LockKeyhole className="size-3" /> Secure billing. Stock updates are transactional.</p>
    </aside>
  );
}
```

### NEW FILE: `src/components/pos/payment-dialog.tsx`

Cash/UPI/card/bank/credit and split-payment collection flow.

File: src/components/pos/payment-dialog.tsx

```tsx
"use client";

import { Building2, CreditCard, IndianRupee, Landmark, Plus, Trash2, WalletCards, X } from "lucide-react";
import { useMemo, useState, useTransition } from "react";
import { calculateCart, formatMoney, minorToMoney, toMinor } from "@/components/pos/pos-utils";
import { completeSaleAction } from "@/services/pos/mutations";
import type { CompletedSale, PosCartItem, PosCustomer, PosPaymentInput, PosPaymentMethod } from "@/types/pos";
import { cn } from "@/lib/utils";

const methods: Array<{ id: PosPaymentMethod; label: string; icon: typeof IndianRupee }> = [
  { id: "cash", label: "Cash", icon: IndianRupee },
  { id: "upi", label: "UPI", icon: WalletCards },
  { id: "card", label: "Card", icon: CreditCard },
  { id: "bank", label: "Bank", icon: Landmark },
  { id: "credit", label: "Credit", icon: Building2 },
];

export function PaymentDialog({
  customer,
  items,
  invoiceDiscount,
  notes,
  heldInvoiceId,
  onClose,
  onSuccess,
}: {
  customer: PosCustomer | null;
  items: PosCartItem[];
  invoiceDiscount: string;
  notes: string;
  heldInvoiceId: string | null;
  onClose: () => void;
  onSuccess: (sale: CompletedSale) => void;
}) {
  const totals = calculateCart(items, invoiceDiscount);
  const [split, setSplit] = useState(false);
  const [payments, setPayments] = useState<PosPaymentInput[]>([{ method: "cash", amount: minorToMoney(totals.grandTotal) }]);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const tenderedMinor = useMemo(() => payments.filter((item) => item.method !== "credit").reduce((sum, item) => sum + toMinor(item.amount), 0), [payments]);
  const creditMinor = useMemo(() => payments.filter((item) => item.method === "credit").reduce((sum, item) => sum + toMinor(item.amount), 0), [payments]);
  const allocatedMinor = tenderedMinor + creditMinor;
  const balanceMinor = Math.max(0, tenderedMinor - totals.grandTotal);
  const incompleteMinor = Math.max(0, totals.grandTotal - allocatedMinor);

  const chooseSingle = (method: PosPaymentMethod) => {
    setSplit(false);
    setPayments([{ method, amount: minorToMoney(totals.grandTotal) }]);
  };

  const updatePayment = (index: number, patch: Partial<PosPaymentInput>) => setPayments((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, ...patch } : item));

  const submit = () => {
    setError(null);
    if (incompleteMinor > 0) {
      setError(`Payment is incomplete by ${formatMoney(minorToMoney(incompleteMinor))}.`);
      return;
    }
    if (payments.some((payment) => payment.method === "credit") && !customer) {
      setError("Credit sales require a selected customer.");
      return;
    }

    startTransition(async () => {
      const result = await completeSaleAction({
        customerId: customer?.id ?? null,
        items: items.map((item) => ({ productId: item.productId, quantity: item.quantity, unitPrice: item.unitPrice, discountPercent: item.discountPercent })),
        invoiceDiscount,
        payments,
        notes,
        heldInvoiceId,
      });
      if (!result.ok || !result.data) {
        setError(result.error ?? "Payment failed. Please try again.");
        return;
      }
      onSuccess(result.data);
    });
  };

  return (
    <div className="fixed inset-0 z-[90] grid place-items-center bg-slate-950/50 p-4" role="dialog" aria-modal="true">
      <div className="w-full max-w-xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-[#0b1e2b]">
        <div className="flex h-12 items-center justify-between border-b border-slate-200 px-4 dark:border-slate-800"><h2 className="text-sm font-semibold">Collect Payment</h2><button type="button" onClick={onClose} disabled={isPending} className="grid size-8 place-items-center rounded-md hover:bg-slate-100 disabled:opacity-50 dark:hover:bg-slate-800"><X className="size-4" /></button></div>
        <div className="p-4">
          <div className="grid grid-cols-3 gap-2">
            <div className="rounded-xl border border-slate-200 p-3 dark:border-slate-700"><p className="text-[9px] text-slate-400">Total Amount</p><p className="mt-1 text-sm font-bold">{formatMoney(minorToMoney(totals.grandTotal))}</p></div>
            <div className="rounded-xl border border-slate-200 p-3 dark:border-slate-700"><p className="text-[9px] text-slate-400">Amount Received</p><p className="mt-1 text-sm font-bold text-emerald-600">{formatMoney(minorToMoney(tenderedMinor))}</p></div>
            <div className="rounded-xl border border-slate-200 p-3 dark:border-slate-700"><p className="text-[9px] text-slate-400">Balance to Return</p><p className="mt-1 text-sm font-bold text-emerald-600">{formatMoney(minorToMoney(balanceMinor))}</p></div>
          </div>

          <p className="mt-4 text-[10px] font-semibold text-slate-600 dark:text-slate-300">Payment Method</p>
          <div className="mt-2 grid grid-cols-5 gap-2">
            {methods.map((method) => { const Icon = method.icon; const active = !split && payments[0]?.method === method.id; return <button key={method.id} type="button" onClick={() => chooseSingle(method.id)} className={cn("flex h-10 items-center justify-center gap-1.5 rounded-lg border text-[10px] font-medium", active ? "border-indigo-500 bg-indigo-50 text-indigo-600 dark:bg-indigo-500/10 dark:text-indigo-300" : "border-slate-200 dark:border-slate-700")}><Icon className="size-3.5" />{method.label}</button>; })}
          </div>

          <div className="mt-4 flex items-center justify-between"><span className="text-[10px] font-semibold">Split Payment</span><button type="button" onClick={() => { setSplit((value) => !value); if (!split && payments.length === 1) setPayments([{ ...payments[0], amount: minorToMoney(Math.floor(totals.grandTotal / 2)) }, { method: "upi", amount: minorToMoney(totals.grandTotal - Math.floor(totals.grandTotal / 2)) }]); }} className={cn("relative h-6 w-11 rounded-full transition", split ? "bg-indigo-600" : "bg-slate-300 dark:bg-slate-700")}><span className={cn("absolute top-1 size-4 rounded-full bg-white transition", split ? "left-6" : "left-1")} /></button></div>

          {split && (
            <div className="mt-3 space-y-2">
              {payments.map((payment, index) => (
                <div key={`${payment.method}-${index}`} className="grid grid-cols-[1fr_1fr_auto] gap-2 rounded-lg border border-slate-200 p-2 dark:border-slate-700">
                  <select value={payment.method} onChange={(event) => updatePayment(index, { method: event.target.value as PosPaymentMethod })} className="h-9 rounded-md border border-slate-200 bg-transparent px-2 text-xs outline-none dark:border-slate-700"><option value="cash">Cash</option><option value="upi">UPI</option><option value="card">Card</option><option value="bank">Bank</option><option value="credit">Credit</option></select>
                  <div className="relative"><span className="absolute left-2 top-1/2 -translate-y-1/2 text-xs text-slate-400">₹</span><input value={payment.amount} onChange={(event) => updatePayment(index, { amount: event.target.value.replace(/[^\d.]/g, "") })} className="h-9 w-full rounded-md border border-slate-200 bg-transparent pl-6 pr-2 text-xs outline-none dark:border-slate-700" /></div>
                  <button type="button" disabled={payments.length === 1} onClick={() => setPayments((current) => current.filter((_, itemIndex) => itemIndex !== index))} className="grid size-9 place-items-center rounded-md text-rose-500 disabled:opacity-30"><Trash2 className="size-4" /></button>
                </div>
              ))}
              <button type="button" onClick={() => setPayments((current) => [...current, { method: "cash", amount: "0.00" }])} className="inline-flex h-8 items-center gap-1.5 rounded-md border border-indigo-200 px-3 text-[10px] font-medium text-indigo-600 dark:border-indigo-800 dark:text-indigo-300"><Plus className="size-3" /> Add Another Payment</button>
            </div>
          )}

          {!split && (
            <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2"><div><label className="mb-1 block text-[9px] text-slate-400">Amount</label><input value={payments[0]?.amount ?? ""} onChange={(event) => updatePayment(0, { amount: event.target.value.replace(/[^\d.]/g, "") })} className="h-9 w-full rounded-md border border-slate-200 bg-transparent px-3 text-xs outline-none dark:border-slate-700" /></div>{payments[0]?.method !== "cash" && payments[0]?.method !== "credit" && <div><label className="mb-1 block text-[9px] text-slate-400">Reference / UTR</label><input value={payments[0]?.referenceNumber ?? ""} onChange={(event) => updatePayment(0, { referenceNumber: event.target.value })} className="h-9 w-full rounded-md border border-slate-200 bg-transparent px-3 text-xs outline-none dark:border-slate-700" /></div>}</div>
          )}

          {creditMinor > 0 && customer && <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-[10px] text-amber-700 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300">{formatMoney(minorToMoney(creditMinor))} will remain outstanding for {customer.name}.</div>}
          {error && <div className="mt-3 rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-600 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">{error}</div>}

          <div className="mt-5 flex gap-2"><button type="button" onClick={onClose} disabled={isPending} className="h-10 flex-1 rounded-lg border border-slate-200 text-xs font-medium dark:border-slate-700">Cancel</button><button type="button" onClick={submit} disabled={isPending} className="h-10 flex-[1.4] rounded-lg bg-gradient-to-r from-indigo-600 to-violet-600 text-xs font-semibold text-white disabled:opacity-50">{isPending ? "Processing Sale..." : "Complete Sale"}</button></div>
        </div>
      </div>
    </div>
  );
}
```

### NEW FILE: `src/components/pos/bill-dialogs.tsx`

Held bill resume/cancel and recent bill dialogs.

File: src/components/pos/bill-dialogs.tsx

```tsx
"use client";

import { Clock3, Eye, FileText, PauseCircle, Play, ReceiptText, Trash2, X } from "lucide-react";
import { useEffect, useState, useTransition } from "react";
import { cancelHeldBillAction, getHeldBillAction, getHeldBillsAction, getRecentBillsAction } from "@/services/pos/mutations";
import type { HeldBillDetail, HeldBillSummary, RecentBillSummary } from "@/types/pos";
import { formatMoney } from "@/components/pos/pos-utils";

function Shell({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return <div className="fixed inset-0 z-[85] grid place-items-center bg-slate-950/45 p-4"><div className="w-full max-w-2xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-[#0b1e2b]"><div className="flex h-12 items-center justify-between border-b border-slate-200 px-4 dark:border-slate-800"><h2 className="text-sm font-semibold">{title}</h2><button type="button" onClick={onClose} className="grid size-8 place-items-center rounded-md hover:bg-slate-100 dark:hover:bg-slate-800"><X className="size-4" /></button></div>{children}</div></div>;
}

export function HeldBillsDialog({ onClose, onResume }: { onClose: () => void; onResume: (bill: HeldBillDetail) => void }) {
  const [items, setItems] = useState<HeldBillSummary[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const load = () => startTransition(async () => {
    const result = await getHeldBillsAction();
    if (!result.ok || !result.data) { setError(result.error ?? "Unable to load held bills."); return; }
    setError(null); setItems(result.data);
  });

  useEffect(() => { load(); }, []);

  const resume = (id: string) => startTransition(async () => {
    const result = await getHeldBillAction(id);
    if (!result.ok || !result.data) { setError(result.error ?? "Unable to resume held bill."); return; }
    onResume(result.data); onClose();
  });

  const cancel = (id: string) => startTransition(async () => {
    if (!window.confirm("Cancel this held bill? Its stock has not been changed.")) return;
    const result = await cancelHeldBillAction(id);
    if (!result.ok) { setError(result.error ?? "Unable to cancel held bill."); return; }
    setItems((current) => current.filter((item) => item.id !== id));
  });

  return <Shell title="Held Bills" onClose={onClose}><div className="max-h-[70vh] overflow-y-auto p-4">{error && <div className="mb-3 rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-600 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">{error}</div>}{isPending && items.length === 0 ? <p className="py-10 text-center text-xs text-slate-400">Loading held bills...</p> : items.length === 0 ? <div className="py-12 text-center"><PauseCircle className="mx-auto size-8 text-slate-300" /><p className="mt-3 text-sm font-semibold">No held bills</p><p className="mt-1 text-xs text-slate-400">Bills you hold will appear here.</p></div> : <div className="space-y-2">{items.map((item) => <div key={item.id} className="flex flex-col gap-3 rounded-xl border border-slate-200 p-3 dark:border-slate-700 sm:flex-row sm:items-center"><div className="min-w-0 flex-1"><p className="text-xs font-semibold">{item.invoice_number}</p><p className="mt-1 text-[10px] text-slate-400">{item.customer_name ?? "Walk-in Customer"} · {item.item_count} items · {new Date(item.invoice_date).toLocaleString("en-IN")}</p></div><p className="text-xs font-bold">{formatMoney(item.total_amount)}</p><div className="flex gap-2"><button type="button" onClick={() => resume(item.id)} className="inline-flex h-8 items-center gap-1 rounded-md bg-indigo-600 px-3 text-[10px] font-semibold text-white"><Play className="size-3" /> Resume</button><button type="button" onClick={() => cancel(item.id)} className="grid size-8 place-items-center rounded-md border border-rose-200 text-rose-500 dark:border-rose-500/30"><Trash2 className="size-3.5" /></button></div></div>)}</div>}</div></Shell>;
}

export function RecentBillsDialog({ onClose }: { onClose: () => void }) {
  const [items, setItems] = useState<RecentBillSummary[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  useEffect(() => { startTransition(async () => { const result = await getRecentBillsAction(); if (!result.ok || !result.data) setError(result.error ?? "Unable to load recent bills."); else setItems(result.data); }); }, []);

  return <Shell title="Recent Bills" onClose={onClose}><div className="max-h-[70vh] overflow-y-auto p-4">{error && <div className="mb-3 rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-600 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">{error}</div>}{isPending ? <p className="py-10 text-center text-xs text-slate-400">Loading recent bills...</p> : items.length === 0 ? <div className="py-12 text-center"><ReceiptText className="mx-auto size-8 text-slate-300" /><p className="mt-3 text-sm font-semibold">No completed bills yet</p></div> : <div className="space-y-2">{items.map((item) => <div key={item.id} className="flex flex-col gap-3 rounded-xl border border-slate-200 p-3 dark:border-slate-700 sm:flex-row sm:items-center"><div className="min-w-0 flex-1"><p className="text-xs font-semibold">{item.invoice_number}</p><p className="mt-1 text-[10px] text-slate-400">{item.customer_name ?? "Walk-in Customer"} · {new Date(item.invoice_date).toLocaleString("en-IN")}</p></div><div className="text-right"><p className="text-xs font-bold">{formatMoney(item.total_amount)}</p><p className="text-[9px] capitalize text-slate-400">{item.payment_status}</p></div><a href={`/sales/pos/invoice/${item.id}/print`} target="_blank" className="inline-flex h-8 items-center justify-center gap-1 rounded-md border border-slate-200 px-3 text-[10px] font-medium dark:border-slate-700"><Eye className="size-3" /> View</a></div>)}</div>}</div></Shell>;
}
```

### NEW FILE: `src/components/pos/sale-success-dialog.tsx`

Payment/invoice success popup with print, PDF, WhatsApp and New Sale actions.

File: src/components/pos/sale-success-dialog.tsx

```tsx
"use client";

import { Check, Download, MessageCircle, Printer, ShoppingCart, X } from "lucide-react";
import { useState, useTransition } from "react";
import { prepareWhatsAppInvoiceAction } from "@/services/pos/mutations";
import type { CompletedSale } from "@/types/pos";
import { formatMoney } from "@/components/pos/pos-utils";

export function SaleSuccessDialog({ sale, onNewSale }: { sale: CompletedSale; onNewSale: () => void }) {
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const whatsapp = () => startTransition(async () => {
    setError(null);
    const result = await prepareWhatsAppInvoiceAction(sale.invoice_id);
    if (!result.ok || !result.data) { setError(result.error ?? "Unable to prepare WhatsApp invoice."); return; }
    window.open(result.data.url, "_blank", "noopener,noreferrer");
  });

  return <div className="fixed inset-0 z-[100] grid place-items-center bg-slate-950/55 p-4"><div className="relative w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-2xl dark:border-slate-700 dark:bg-[#0b1e2b]"><button type="button" onClick={onNewSale} className="absolute right-3 top-3 grid size-8 place-items-center rounded-md hover:bg-slate-100 dark:hover:bg-slate-800"><X className="size-4" /></button><div className="mx-auto grid size-16 place-items-center rounded-full bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-300"><Check className="size-8" /></div><h2 className="mt-4 text-lg font-bold">Payment Successful</h2><p className="mt-1 text-xs text-slate-400">Your sale has been completed successfully.</p><div className="mt-5 rounded-xl border border-slate-200 text-left dark:border-slate-700"><div className="flex justify-between border-b border-slate-100 p-3 text-[10px] dark:border-slate-800"><span className="text-slate-400">Invoice Number</span><span className="font-semibold">{sale.invoice_number}</span></div><div className="flex justify-between border-b border-slate-100 p-3 text-[10px] dark:border-slate-800"><span className="text-slate-400">Total Amount</span><span className="font-semibold">{formatMoney(sale.grand_total)}</span></div><div className="flex justify-between p-3 text-[10px]"><span className="text-slate-400">Paid At</span><span className="font-semibold">{new Date(sale.created_at).toLocaleString("en-IN")}</span></div></div>{error && <div className="mt-3 rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-600 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">{error}</div>}<div className="mt-4 grid grid-cols-2 gap-2"><a href={`/sales/pos/invoice/${sale.invoice_id}/print`} target="_blank" className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-indigo-200 text-xs font-semibold text-indigo-600 dark:border-indigo-800 dark:text-indigo-300"><Printer className="size-4" /> Print Invoice</a><button type="button" disabled={isPending || !sale.customer_mobile} onClick={whatsapp} className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-emerald-200 text-xs font-semibold text-emerald-600 disabled:opacity-40 dark:border-emerald-800 dark:text-emerald-300"><MessageCircle className="size-4" /> WhatsApp</button><a href={`/sales/pos/invoice/${sale.invoice_id}/pdf`} className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-rose-200 text-xs font-semibold text-rose-600 dark:border-rose-800 dark:text-rose-300"><Download className="size-4" /> Download PDF</a><button type="button" onClick={onNewSale} className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-indigo-200 text-xs font-semibold text-indigo-600 dark:border-indigo-800 dark:text-indigo-300"><ShoppingCart className="size-4" /> New Sale</button></div><p className="mt-4 text-[9px] text-slate-400">WhatsApp opens a pre-filled message for you to send; Billnivo does not claim delivery until an external provider confirms it.</p></div></div>;
}
```

### NEW FILE: `src/components/pos/pos-workspace.tsx`

Main interactive POS workspace and keyboard/network state orchestration.

File: src/components/pos/pos-workspace.tsx

```tsx
"use client";

import { AlertTriangle, Clock3, PauseCircle, ReceiptText, UserRound } from "lucide-react";
import { useEffect, useMemo, useState, useTransition } from "react";
import { BillSummary } from "@/components/pos/bill-summary";
import { CartPanel } from "@/components/pos/cart-panel";
import { CustomerSelectDialog, QuickAddCustomerDialog } from "@/components/pos/customer-dialogs";
import { HeldBillsDialog, RecentBillsDialog } from "@/components/pos/bill-dialogs";
import { PaymentDialog } from "@/components/pos/payment-dialog";
import { ProductBrowser } from "@/components/pos/product-browser";
import { SaleSuccessDialog } from "@/components/pos/sale-success-dialog";
import { formatMoney } from "@/components/pos/pos-utils";
import { holdBillAction } from "@/services/pos/mutations";
import type { CompletedSale, HeldBillDetail, PosCartItem, PosInitialData, PosProduct } from "@/types/pos";
import { useBillnivo } from "@/providers/billnivo-provider";

export function PosWorkspace({ data }: { data: PosInitialData }) {
  const { addToast } = useBillnivo();
  const [items, setItems] = useState<PosCartItem[]>([]);
  const [customer, setCustomer] = useState(data.initialCustomer);
  const [invoiceDiscount, setInvoiceDiscount] = useState("0");
  const [notes, setNotes] = useState("");
  const [heldInvoiceId, setHeldInvoiceId] = useState<string | null>(null);
  const [paymentOpen, setPaymentOpen] = useState(false);
  const [selectCustomerOpen, setSelectCustomerOpen] = useState(false);
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [heldOpen, setHeldOpen] = useState(false);
  const [recentOpen, setRecentOpen] = useState(false);
  const [success, setSuccess] = useState<CompletedSale | null>(null);
  const [networkOnline, setNetworkOnline] = useState(true);
  const [isPending, startTransition] = useTransition();

  useEffect(() => {
    const online = () => setNetworkOnline(true);
    const offline = () => setNetworkOnline(false);
    setNetworkOnline(navigator.onLine);
    window.addEventListener("online", online);
    window.addEventListener("offline", offline);
    return () => { window.removeEventListener("online", online); window.removeEventListener("offline", offline); };
  }, []);

  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if (event.key === "F4") { event.preventDefault(); if (items.length) setPaymentOpen(true); }
      if (event.key === "Escape") setPaymentOpen(false);
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [items.length]);

  const addProduct = (product: PosProduct) => {
    const stock = Number(product.current_stock ?? 0);
    if (product.track_stock && stock <= 0) { addToast("Product is out of stock", "error", product.name); return; }
    setItems((current) => {
      const index = current.findIndex((item) => item.productId === product.id);
      if (index >= 0) {
        const existing = current[index];
        const nextQuantity = Number(existing.quantity) + 1;
        if (product.track_stock && nextQuantity > stock) { addToast("Insufficient stock", "error", `Only ${stock} available for ${product.name}.`); return current; }
        return current.map((item, itemIndex) => itemIndex === index ? { ...item, quantity: String(nextQuantity) } : item);
      }
      return [...current, { productId: product.id, name: product.name, sku: product.sku, barcode: product.barcode, imageUrl: product.image_url, unitName: product.unit_name, stock: String(product.current_stock), quantity: "1", unitPrice: String(product.selling_price), defaultPrice: String(product.selling_price), taxRate: String(product.tax_rate), discountPercent: "0" }];
    });
  };

  const changeItem = (index: number, patch: Partial<PosCartItem>) => setItems((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, ...patch } : item));
  const reset = () => { setItems([]); setCustomer(null); setInvoiceDiscount("0"); setNotes(""); setHeldInvoiceId(null); setPaymentOpen(false); setSuccess(null); };

  const hold = () => {
    if (!items.length) return;
    startTransition(async () => {
      const result = await holdBillAction({ customerId: customer?.id ?? null, items: items.map((item) => ({ productId: item.productId, quantity: item.quantity, unitPrice: item.unitPrice, discountPercent: item.discountPercent })), invoiceDiscount, notes, heldInvoiceId });
      if (!result.ok || !result.data) { addToast("Unable to hold bill", "error", result.error); return; }
      addToast("Bill held successfully", "success", result.data.invoiceNumber);
      reset();
    });
  };

  const resume = (bill: HeldBillDetail) => {
    setItems(bill.items);
    setCustomer(bill.customer);
    setInvoiceDiscount(String(bill.invoice.invoice_discount ?? "0"));
    setNotes(bill.invoice.notes ?? "");
    setHeldInvoiceId(bill.invoice.id);
    addToast("Held bill resumed", "info", bill.invoice.invoice_number);
  };

  const insufficient = useMemo(() => items.some((item) => Number(item.quantity) <= 0 || Number(item.quantity) > Number(item.stock)), [items]);

  return (
    <div className="min-h-[calc(100vh-3.5rem)] bg-slate-50 p-3 dark:bg-[#071521] sm:p-4">
      <div className="mx-auto max-w-[1700px]">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div><p className="text-[10px] text-slate-400">Home <span className="px-1">›</span> Sales / POS</p><h1 className="mt-1 text-lg font-semibold">New Sale</h1></div>
          <div className="flex flex-wrap gap-2"><div className="hidden items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-[10px] dark:border-slate-700 dark:bg-slate-900 md:flex"><UserRound className="size-3.5 text-indigo-500" /><span className="text-slate-400">Cashier</span><strong>{data.cashierName}</strong></div><button type="button" onClick={() => setHeldOpen(true)} className="inline-flex h-9 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-[10px] font-medium dark:border-slate-700 dark:bg-slate-900"><PauseCircle className="size-3.5" /> Hold Bills</button><button type="button" onClick={() => setRecentOpen(true)} className="inline-flex h-9 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-[10px] font-medium dark:border-slate-700 dark:bg-slate-900"><ReceiptText className="size-3.5" /> Recent Bills</button></div>
        </div>

        <div className="grid min-w-0 gap-3 xl:grid-cols-[330px_minmax(0,1fr)_260px] 2xl:grid-cols-[380px_minmax(0,1fr)_280px]">
          <ProductBrowser initialProducts={data.products} categories={data.categories} onAdd={addProduct} />
          <CartPanel customer={customer} items={items} invoiceDiscount={invoiceDiscount} notes={notes} role={data.role} onCustomer={() => setSelectCustomerOpen(true)} onQuickAdd={() => setQuickAddOpen(true)} onChangeItem={changeItem} onRemove={(index) => setItems((current) => current.filter((_, itemIndex) => itemIndex !== index))} onDiscount={setInvoiceDiscount} onNotes={setNotes} onClear={() => { if (items.length && window.confirm("Clear the current bill?")) { setItems([]); setHeldInvoiceId(null); } }} />
          <div className="space-y-3"><BillSummary items={items} invoiceDiscount={invoiceDiscount} onPay={() => setPaymentOpen(true)} disabled={insufficient || !networkOnline} /><button type="button" disabled={!items.length || isPending} onClick={hold} className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900"><Clock3 className="size-4" /> {isPending ? "Holding..." : heldInvoiceId ? "Update Held Bill" : "Hold Bill"}</button>{insufficient && <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-[10px] text-rose-600 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300"><AlertTriangle className="mb-1 size-4" /> Fix invalid or insufficient quantities before payment.</div>}</div>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 text-[9px] text-slate-400 dark:border-slate-800 dark:bg-slate-900/70"><span>Keyboard: F2 product search · Enter scanned barcode · F4 payment</span><span>All amounts in INR (₹)</span></div>
        {!networkOnline && <div className="mt-3 flex items-center justify-between rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-xs text-rose-600 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300"><span>Network disconnected. Completing a sale is unavailable until connectivity returns.</span><button type="button" onClick={() => setNetworkOnline(navigator.onLine)} className="rounded-md border border-current px-3 py-1.5 text-[10px]">Retry</button></div>}
      </div>

      {selectCustomerOpen && <CustomerSelectDialog onClose={() => setSelectCustomerOpen(false)} onSelect={setCustomer} onQuickAdd={() => { setSelectCustomerOpen(false); setQuickAddOpen(true); }} />}
      {quickAddOpen && <QuickAddCustomerDialog onClose={() => setQuickAddOpen(false)} onCreated={(created) => { setCustomer(created); addToast("Customer added successfully"); }} />}
      {heldOpen && <HeldBillsDialog onClose={() => setHeldOpen(false)} onResume={resume} />}
      {recentOpen && <RecentBillsDialog onClose={() => setRecentOpen(false)} />}
      {paymentOpen && <PaymentDialog customer={customer} items={items} invoiceDiscount={invoiceDiscount} notes={notes} heldInvoiceId={heldInvoiceId} onClose={() => setPaymentOpen(false)} onSuccess={(sale) => { setPaymentOpen(false); setSuccess(sale); addToast("Invoice created successfully"); }} />}
      {success && <SaleSuccessDialog sale={success} onNewSale={reset} />}
    </div>
  );
}
```

### NEW FILE: `src/components/pos/print-button.tsx`

Client print trigger used by the secure invoice print page.

File: src/components/pos/print-button.tsx

```tsx
"use client";

import { Printer } from "lucide-react";

export function PrintButton() {
  return <button type="button" onClick={() => window.print()} className="inline-flex h-9 items-center gap-2 rounded-lg bg-indigo-600 px-4 text-xs font-semibold text-white print:hidden"><Printer className="size-4" /> Print</button>;
}
```

### NEW FILE: `src/lib/pdf/simple-invoice-pdf.ts`

Dependency-free server-side PDF generator for invoice download.

File: src/lib/pdf/simple-invoice-pdf.ts

```ts
import "server-only";

import type { InvoiceDetail } from "@/types/pos";

function ascii(value: unknown) {
  return String(value ?? "")
    .normalize("NFKD")
    .replace(/[^\x20-\x7E]/g, "?")
    .replace(/\\/g, "\\\\")
    .replace(/\(/g, "\\(")
    .replace(/\)/g, "\\)");
}

function money(value: unknown) {
  const number = Number(value ?? 0);
  return `INR ${Number.isFinite(number) ? number.toFixed(2) : "0.00"}`;
}

export function createInvoicePdf(invoice: InvoiceDetail) {
  const lines: Array<{ text: string; size?: number; x?: number }> = [];
  lines.push({ text: invoice.shop.name, size: 18 });
  lines.push({ text: "TAX INVOICE", size: 14 });
  lines.push({ text: `Invoice: ${invoice.invoice_number}` });
  lines.push({ text: `Date: ${new Date(invoice.invoice_date).toLocaleString("en-IN")}` });
  lines.push({ text: `Customer: ${invoice.customer?.name ?? "Walk-in Customer"}` });
  if (invoice.customer?.mobile) lines.push({ text: `Mobile: ${invoice.customer.mobile}` });
  lines.push({ text: "" });
  lines.push({ text: "Items", size: 12 });
  invoice.items.forEach((item, index) => {
    lines.push({ text: `${index + 1}. ${item.product_name} | Qty ${item.quantity} | Rate ${money(item.selling_price)} | Total ${money(item.line_total)}` });
  });
  lines.push({ text: "" });
  lines.push({ text: `Subtotal: ${money(invoice.subtotal)}` });
  lines.push({ text: `Item Discount: ${money(invoice.item_discount)}` });
  lines.push({ text: `Invoice Discount: ${money(invoice.invoice_discount)}` });
  lines.push({ text: `Tax: ${money(invoice.tax_amount)}` });
  lines.push({ text: `Round Off: ${money(invoice.round_off)}` });
  lines.push({ text: `Grand Total: ${money(invoice.total_amount)}`, size: 13 });
  lines.push({ text: `Paid: ${money(invoice.paid_amount)} | Due: ${money(invoice.due_amount)}` });
  if (invoice.payments.length) {
    lines.push({ text: "" });
    lines.push({ text: "Payments", size: 12 });
    invoice.payments.forEach((payment) => lines.push({ text: `${payment.payment_method.toUpperCase()} - ${money(payment.amount)}${payment.reference_number ? ` - Ref ${payment.reference_number}` : ""}` }));
  }
  lines.push({ text: "" });
  lines.push({ text: "Thank you for shopping with us." });

  const contentParts: string[] = ["BT", "/F1 10 Tf", "50 790 Td"];
  let currentY = 790;
  for (const line of lines) {
    const size = line.size ?? 10;
    if (currentY < 60) break;
    contentParts.push(`/F1 ${size} Tf`);
    contentParts.push(`1 0 0 1 ${line.x ?? 50} ${currentY} Tm`);
    contentParts.push(`(${ascii(line.text)}) Tj`);
    currentY -= size + 7;
  }
  contentParts.push("ET");
  const stream = contentParts.join("\n");

  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>",
    `<< /Length ${Buffer.byteLength(stream, "utf8")} >>\nstream\n${stream}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];

  let body = "%PDF-1.4\n";
  const offsets = [0];
  objects.forEach((object, index) => {
    offsets.push(Buffer.byteLength(body, "utf8"));
    body += `${index + 1} 0 obj\n${object}\nendobj\n`;
  });
  const xrefOffset = Buffer.byteLength(body, "utf8");
  body += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let index = 1; index < offsets.length; index += 1) {
    body += `${String(offsets[index]).padStart(10, "0")} 00000 n \n`;
  }
  body += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;
  return Buffer.from(body, "utf8");
}
```

### NEW FILE: `src/app/sales/pos/page.tsx`

Protected POS route using Server Component data loading.

File: src/app/sales/pos/page.tsx

```tsx
import { PosWorkspace } from "@/components/pos/pos-workspace";
import { getPosInitialData } from "@/services/pos/queries";

interface PosPageProps {
  searchParams: Promise<{ customerId?: string }>;
}

export default async function PosPage({ searchParams }: PosPageProps) {
  const params = await searchParams;
  const data = await getPosInitialData(params.customerId);
  return <PosWorkspace data={data} />;
}
```

### NEW FILE: `src/app/sales/pos/loading.tsx`

POS skeleton loading state.

File: src/app/sales/pos/loading.tsx

```tsx
import { Skeleton } from "@/components/ui/primitives";

export default function PosLoading() {
  return <div className="min-h-[calc(100vh-3.5rem)] bg-slate-50 p-4 dark:bg-[#071521]"><div className="mx-auto max-w-[1700px]"><div className="mb-4 flex justify-between"><Skeleton className="h-8 w-40" /><Skeleton className="h-9 w-64" /></div><div className="grid gap-3 xl:grid-cols-[330px_minmax(0,1fr)_260px]"><div className="space-y-3"><Skeleton className="h-10 w-full" /><Skeleton className="h-8 w-full" /><Skeleton className="h-[520px] w-full" /></div><Skeleton className="h-[620px] w-full" /><Skeleton className="h-80 w-full" /></div></div></div>;
}
```

### NEW FILE: `src/app/sales/pos/error.tsx`

Recoverable POS page error state.

File: src/app/sales/pos/error.tsx

```tsx
"use client";

import { AlertTriangle, RotateCcw } from "lucide-react";

export default function PosError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <div className="grid min-h-[calc(100vh-3.5rem)] place-items-center bg-slate-50 p-6 dark:bg-[#071521]"><div className="w-full max-w-md rounded-2xl border border-rose-200 bg-white p-6 text-center dark:border-rose-500/30 dark:bg-slate-900"><AlertTriangle className="mx-auto size-8 text-rose-500" /><h2 className="mt-3 text-base font-semibold">Unable to load POS</h2><p className="mt-2 text-xs leading-5 text-slate-500 dark:text-slate-400">The billing workspace could not be loaded. Check your connection and try again.</p><button type="button" onClick={reset} className="mt-4 inline-flex h-9 items-center gap-2 rounded-lg bg-indigo-600 px-4 text-xs font-semibold text-white"><RotateCcw className="size-4" /> Retry</button></div></div>;
}
```

### NEW FILE: `src/app/sales/pos/invoice/[id]/print/page.tsx`

Shop-scoped printable invoice page.

File: src/app/sales/pos/invoice/[id]/print/page.tsx

```tsx
import { notFound } from "next/navigation";
import { PrintButton } from "@/components/pos/print-button";
import { getInvoiceDetail } from "@/services/pos/queries";

function money(value: unknown) {
  return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", minimumFractionDigits: 2 }).format(Number(value ?? 0));
}

export default async function InvoicePrintPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const invoice = await getInvoiceDetail(id);
  if (!invoice) notFound();

  return <div className="min-h-screen bg-slate-100 p-4 text-slate-900 print:bg-white print:p-0"><div className="mx-auto mb-4 flex max-w-[850px] justify-end gap-2 print:hidden"><a href={`/sales/pos/invoice/${id}/pdf`} className="inline-flex h-9 items-center rounded-lg border border-slate-300 bg-white px-4 text-xs font-semibold">Download PDF</a><PrintButton /></div><article className="mx-auto max-w-[850px] bg-white p-8 shadow-sm print:max-w-none print:shadow-none"><header className="flex items-start justify-between gap-6 border-b border-slate-200 pb-6"><div><h1 className="text-2xl font-bold">{invoice.shop.name}</h1><p className="mt-2 max-w-sm text-xs leading-5 text-slate-500">{[invoice.shop.address, invoice.shop.city, invoice.shop.state, invoice.shop.postal_code].filter(Boolean).join(", ")}</p>{invoice.shop.gst_number && <p className="mt-1 text-xs text-slate-500">GST: {invoice.shop.gst_number}</p>}</div><div className="text-right"><p className="text-xs font-semibold uppercase tracking-widest text-indigo-600">Tax Invoice</p><p className="mt-2 text-lg font-bold">{invoice.invoice_number}</p><p className="mt-1 text-xs text-slate-500">{new Date(invoice.invoice_date).toLocaleString("en-IN")}</p></div></header><section className="grid grid-cols-2 gap-6 py-6 text-xs"><div><p className="font-semibold text-slate-400">BILL TO</p><p className="mt-2 font-bold">{invoice.customer?.name ?? "Walk-in Customer"}</p>{invoice.customer?.mobile && <p className="mt-1 text-slate-500">{invoice.customer.mobile}</p>}{invoice.customer?.address && <p className="mt-1 text-slate-500">{invoice.customer.address}</p>}</div><div className="text-right"><p className="text-slate-400">Payment Status</p><p className="mt-1 font-semibold capitalize">{invoice.payment_status}</p></div></section><table className="w-full border-collapse text-xs"><thead><tr className="border-y border-slate-200 bg-slate-50"><th className="px-2 py-3 text-left">Item</th><th className="px-2 py-3 text-right">Qty</th><th className="px-2 py-3 text-right">Rate</th><th className="px-2 py-3 text-right">Discount</th><th className="px-2 py-3 text-right">Tax</th><th className="px-2 py-3 text-right">Total</th></tr></thead><tbody>{invoice.items.map((item) => <tr key={item.id} className="border-b border-slate-100"><td className="px-2 py-3"><p className="font-medium">{item.product_name}</p><p className="mt-0.5 text-[10px] text-slate-400">{item.sku}</p></td><td className="px-2 py-3 text-right">{item.quantity}</td><td className="px-2 py-3 text-right">{money(item.selling_price)}</td><td className="px-2 py-3 text-right">{money(item.discount_amount)}</td><td className="px-2 py-3 text-right">{money(item.tax_amount)}</td><td className="px-2 py-3 text-right font-semibold">{money(item.line_total)}</td></tr>)}</tbody></table><section className="ml-auto mt-6 w-full max-w-sm space-y-2 text-xs"><div className="flex justify-between"><span className="text-slate-500">Subtotal</span><span>{money(invoice.subtotal)}</span></div><div className="flex justify-between"><span className="text-slate-500">Item Discount</span><span>- {money(invoice.item_discount)}</span></div><div className="flex justify-between"><span className="text-slate-500">Invoice Discount</span><span>- {money(invoice.invoice_discount)}</span></div><div className="flex justify-between"><span className="text-slate-500">Tax</span><span>{money(invoice.tax_amount)}</span></div><div className="flex justify-between"><span className="text-slate-500">Round Off</span><span>{money(invoice.round_off)}</span></div><div className="flex justify-between border-t border-slate-200 pt-3 text-base font-bold"><span>Grand Total</span><span>{money(invoice.total_amount)}</span></div><div className="flex justify-between text-emerald-600"><span>Paid</span><span>{money(invoice.paid_amount)}</span></div>{Number(invoice.due_amount) > 0 && <div className="flex justify-between text-rose-600"><span>Due</span><span>{money(invoice.due_amount)}</span></div>}</section>{invoice.notes && <section className="mt-8 rounded-lg bg-slate-50 p-4 text-xs"><strong>Notes:</strong> {invoice.notes}</section>}<footer className="mt-10 border-t border-slate-200 pt-4 text-center text-[10px] text-slate-400">Thank you for shopping with {invoice.shop.name}.</footer></article></div>;
}
```

### NEW FILE: `src/app/sales/pos/invoice/[id]/pdf/route.ts`

Shop-scoped PDF download Route Handler.

File: src/app/sales/pos/invoice/[id]/pdf/route.ts

```ts
import { NextResponse } from "next/server";
import { createInvoicePdf } from "@/lib/pdf/simple-invoice-pdf";
import { getInvoiceDetail } from "@/services/pos/queries";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const invoice = await getInvoiceDetail(id);
  if (!invoice) return NextResponse.json({ error: "Invoice not found." }, { status: 404 });

  const pdf = createInvoicePdf(invoice);
  const safeName = invoice.invoice_number.replace(/[^a-zA-Z0-9_-]/g, "-");
  return new NextResponse(pdf, {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${safeName}.pdf"`,
      "Cache-Control": "private, no-store",
    },
  });
}
```

### UPDATE FILE: `src/components/layout/sidebar.tsx`

Makes the existing Sales / POS sidebar item route to /sales/pos while preserving the Billnivo shell.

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
  { label: "Sales / POS", icon: ShoppingCart, href: "/sales/pos" },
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

## 10. Exact path before every code block

Every code block above is preceded by its exact repository path and is marked `NEW FILE` or `UPDATE FILE`. The only existing application file changed is `src/components/layout/sidebar.tsx`; unrelated Billnivo files are not replaced.

## 11. Supabase SELECT logic

Server reads call `requirePosContext()` first, which resolves `auth.getUser()` and an active `shop_users` membership. Product search then queries only `products.shop_id = authenticated_shop`, supports product name/SKU/barcode filtering in PostgreSQL, category filtering and a bounded page size. Customer search similarly stays inside the shop and calculates outstanding amounts from completed invoices. Held bills, recent bills, invoice print and PDF reads are all shop-scoped and RLS-protected.

## 12. Supabase INSERT logic

Quick-add customer uses `billnivo_pos_quick_add_customer`, which derives the shop from `auth.uid()`, serializes duplicate checks per shop, checks duplicate normalized mobile/email, and inserts the customer. Sale inserts do not happen as separate browser requests: `billnivo_complete_sale` creates/reuses the invoice, inserts invoice items, inserts the actually-applied non-credit payment rows, reduces product stock and appends `stock_ledger` rows within a single PostgreSQL transaction.

## 13. Supabase UPDATE logic

A held bill can be resumed and updated through `billnivo_hold_bill`; its existing invoice items are replaced only while the invoice remains `held`. Completing a held bill converts the same invoice to `completed`. Product stock is updated only inside `billnivo_complete_sale` after product rows are locked and stock is revalidated. Client cart changes never directly mutate `products.current_stock`.

## 14. DELETE/archive logic

The POS does not hard-delete invoices, payments or stock history. A not-yet-persisted cart can simply be cleared in the browser. A persisted held bill is cancelled by changing `invoices.status` from `held` to `cancelled`, preserving its audit history and invoice items. Completed invoices are not exposed to a destructive delete action.

## 15. Search/filter/pagination logic

Product search is debounced by 250 ms and sent to Supabase, not applied to a preloaded full catalog. It searches product name, SKU and barcode, supports category filtering and server-side range pagination in `searchPosProducts`. Customer search is also debounced and database-backed. Initial POS products are capped at 40 rather than loading the entire catalog. Held/recent bill lists are bounded to 50 records for the POS dialogs.

## 16. Authentication and shop_id isolation

`src/services/pos/auth.ts` checks Supabase Auth, resolves the active `shop_users` row and returns `shopId`, `branchId`, `role` and `userId`. POS sales are allowed for owner/admin/manager/cashier; only owner/admin/manager can override a product selling price. The same role checks are repeated inside the security-definer PostgreSQL functions. No action accepts `shop_id` from the browser. RLS remains the final row-level boundary for direct reads.

## 17. Required RLS policies

The migration enables RLS on the POS-relevant business tables and adds authenticated shop-member SELECT policies. Invoice delivery insert is allowed only when the inserted row belongs to the caller’s shop. Critical writes happen through security-definer RPCs that independently validate `auth.uid()`, shop and role.

### DATABASE CHANGES REQUIRED

A migration is genuinely required because the base schema does not contain an atomic POS sale RPC. Without it, invoice/items/payments/stock/ledger would have to be separate requests and could partially fail. The migration does **not** create duplicate stock tables or a held-bill table.

NEW FILE: `supabase/migrations/20260811_pos_billing_invoice.sql`

File: supabase/migrations/20260811_pos_billing_invoice.sql

```sql
-- Billnivo POS Billing & Invoice
-- Uses existing products/current_stock, stock_ledger, customers, invoices,
-- invoice_items, payments and invoice_deliveries tables.

create extension if not exists pgcrypto;
create extension if not exists pg_trgm;

-- -----------------------------------------------------------------------------
-- Search / lookup indexes
-- -----------------------------------------------------------------------------
create index if not exists pos_products_shop_active_name_idx
  on public.products (shop_id, is_active, name);
create index if not exists pos_products_name_trgm_idx
  on public.products using gin (name gin_trgm_ops);
create index if not exists pos_products_sku_trgm_idx
  on public.products using gin (sku gin_trgm_ops) where sku is not null;
create index if not exists pos_products_barcode_idx
  on public.products (shop_id, barcode) where barcode is not null;
create index if not exists pos_customers_shop_active_name_idx
  on public.customers (shop_id, is_active, name);
create index if not exists pos_customers_name_trgm_idx
  on public.customers using gin (name gin_trgm_ops);
create index if not exists pos_customers_mobile_trgm_idx
  on public.customers using gin (mobile gin_trgm_ops) where mobile is not null;
create index if not exists pos_customers_email_trgm_idx
  on public.customers using gin (email gin_trgm_ops) where email is not null;
create index if not exists pos_invoices_shop_status_date_idx
  on public.invoices (shop_id, status, invoice_date desc);
create index if not exists pos_invoices_customer_date_idx
  on public.invoices (shop_id, customer_id, invoice_date desc);
create index if not exists pos_invoice_items_invoice_idx
  on public.invoice_items (shop_id, invoice_id);
create index if not exists pos_payments_invoice_idx
  on public.payments (shop_id, invoice_id, payment_date);
create index if not exists pos_stock_ledger_invoice_ref_idx
  on public.stock_ledger (shop_id, reference_type, reference_id);

-- -----------------------------------------------------------------------------
-- RLS. Policies are deliberately shop-scoped and derive tenancy from auth.uid().
-- Atomic writes happen through SECURITY DEFINER RPCs below, which independently
-- resolve the authenticated membership and never trust a browser supplied shop_id.
-- -----------------------------------------------------------------------------
alter table public.products enable row level security;
alter table public.customers enable row level security;
alter table public.invoices enable row level security;
alter table public.invoice_items enable row level security;
alter table public.payments enable row level security;
alter table public.stock_ledger enable row level security;
alter table public.invoice_deliveries enable row level security;

drop policy if exists billnivo_pos_products_select on public.products;
create policy billnivo_pos_products_select on public.products
for select to authenticated
using (exists (
  select 1 from public.shop_users su
  where su.user_id = auth.uid()
    and su.shop_id = products.shop_id
    and su.is_active = true
));

drop policy if exists billnivo_pos_customers_select on public.customers;
create policy billnivo_pos_customers_select on public.customers
for select to authenticated
using (exists (
  select 1 from public.shop_users su
  where su.user_id = auth.uid()
    and su.shop_id = customers.shop_id
    and su.is_active = true
));

drop policy if exists billnivo_pos_invoices_select on public.invoices;
create policy billnivo_pos_invoices_select on public.invoices
for select to authenticated
using (exists (
  select 1 from public.shop_users su
  where su.user_id = auth.uid()
    and su.shop_id = invoices.shop_id
    and su.is_active = true
));

drop policy if exists billnivo_pos_invoice_items_select on public.invoice_items;
create policy billnivo_pos_invoice_items_select on public.invoice_items
for select to authenticated
using (exists (
  select 1 from public.shop_users su
  where su.user_id = auth.uid()
    and su.shop_id = invoice_items.shop_id
    and su.is_active = true
));

drop policy if exists billnivo_pos_payments_select on public.payments;
create policy billnivo_pos_payments_select on public.payments
for select to authenticated
using (exists (
  select 1 from public.shop_users su
  where su.user_id = auth.uid()
    and su.shop_id = payments.shop_id
    and su.is_active = true
));

drop policy if exists billnivo_pos_stock_ledger_select on public.stock_ledger;
create policy billnivo_pos_stock_ledger_select on public.stock_ledger
for select to authenticated
using (exists (
  select 1 from public.shop_users su
  where su.user_id = auth.uid()
    and su.shop_id = stock_ledger.shop_id
    and su.is_active = true
));

drop policy if exists billnivo_pos_invoice_deliveries_select on public.invoice_deliveries;
create policy billnivo_pos_invoice_deliveries_select on public.invoice_deliveries
for select to authenticated
using (exists (
  select 1 from public.shop_users su
  where su.user_id = auth.uid()
    and su.shop_id = invoice_deliveries.shop_id
    and su.is_active = true
));

drop policy if exists billnivo_pos_invoice_deliveries_insert on public.invoice_deliveries;
create policy billnivo_pos_invoice_deliveries_insert on public.invoice_deliveries
for insert to authenticated
with check (exists (
  select 1 from public.shop_users su
  where su.user_id = auth.uid()
    and su.shop_id = invoice_deliveries.shop_id
    and su.is_active = true
));

-- -----------------------------------------------------------------------------
-- Internal invoice number helper. Not granted to clients.
-- -----------------------------------------------------------------------------
create or replace function public.billnivo_pos_invoice_number(p_shop_id uuid)
returns text
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_prefix text;
begin
  select coalesce(nullif(trim(invoice_prefix), ''), 'INV')
  into v_prefix
  from public.shops
  where id = p_shop_id;

  if v_prefix is null then
    raise exception 'Shop not found.';
  end if;

  return v_prefix || '-' || to_char(clock_timestamp(), 'YYYYMMDDHH24MISSMS') || '-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 5));
end;
$$;

revoke all on function public.billnivo_pos_invoice_number(uuid) from public;

-- -----------------------------------------------------------------------------
-- Quick-add customer with server-side duplicate checks serialized per shop.
-- -----------------------------------------------------------------------------
create or replace function public.billnivo_pos_quick_add_customer(
  p_name text,
  p_mobile text default null,
  p_email text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_shop_id uuid;
  v_role text;
  v_customer public.customers%rowtype;
  v_mobile text := nullif(trim(p_mobile), '');
  v_email text := nullif(lower(trim(p_email)), '');
begin
  select su.shop_id, su.role
  into v_shop_id, v_role
  from public.shop_users su
  where su.user_id = auth.uid()
    and su.is_active = true
  order by su.created_at
  limit 1;

  if v_shop_id is null then raise exception 'No active shop membership.'; end if;
  if v_role not in ('owner','admin','manager','cashier') then raise exception 'Permission denied.'; end if;
  if length(trim(coalesce(p_name, ''))) < 2 then raise exception 'Customer name is required.'; end if;

  perform pg_advisory_xact_lock(hashtext(v_shop_id::text || ':pos-customer'));

  if v_mobile is not null and exists (
    select 1 from public.customers c
    where c.shop_id = v_shop_id
      and c.is_active = true
      and regexp_replace(coalesce(c.mobile,''), '\D', '', 'g') = regexp_replace(v_mobile, '\D', '', 'g')
  ) then
    raise exception 'Duplicate mobile.';
  end if;

  if v_email is not null and exists (
    select 1 from public.customers c
    where c.shop_id = v_shop_id
      and c.is_active = true
      and lower(coalesce(c.email,'')) = v_email
  ) then
    raise exception 'Duplicate email.';
  end if;

  insert into public.customers (shop_id, name, mobile, email)
  values (v_shop_id, trim(p_name), v_mobile, v_email)
  returning * into v_customer;

  return jsonb_build_object(
    'id', v_customer.id,
    'name', v_customer.name,
    'mobile', v_customer.mobile,
    'email', v_customer.email,
    'credit_limit', v_customer.credit_limit,
    'outstanding', 0
  );
end;
$$;

revoke all on function public.billnivo_pos_quick_add_customer(text,text,text) from public;
grant execute on function public.billnivo_pos_quick_add_customer(text,text,text) to authenticated;

-- -----------------------------------------------------------------------------
-- Hold/update a held bill. No stock or payment rows are touched.
-- -----------------------------------------------------------------------------
create or replace function public.billnivo_hold_bill(
  p_customer_id uuid,
  p_items jsonb,
  p_invoice_discount numeric default 0,
  p_notes text default null,
  p_existing_invoice_id uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_shop_id uuid;
  v_branch_id uuid;
  v_role text;
  v_invoice_id uuid;
  v_invoice_number text;
  v_item jsonb;
  v_product public.products%rowtype;
  v_qty numeric(14,3);
  v_unit_price numeric(14,2);
  v_discount_pct numeric(6,3);
  v_gross numeric(14,2);
  v_discount numeric(14,2);
  v_taxable numeric(14,2);
  v_tax numeric(14,2);
  v_line_total numeric(14,2);
  v_subtotal numeric(14,2) := 0;
  v_item_discount numeric(14,2) := 0;
  v_tax_total numeric(14,2) := 0;
  v_before_round numeric(14,2);
  v_total numeric(14,2);
  v_round_off numeric(14,2);
begin
  select su.shop_id, su.branch_id, su.role
  into v_shop_id, v_branch_id, v_role
  from public.shop_users su
  where su.user_id = v_user_id and su.is_active = true
  order by su.created_at limit 1;

  if v_shop_id is null then raise exception 'No active shop membership.'; end if;
  if v_role not in ('owner','admin','manager','cashier') then raise exception 'Permission denied.'; end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then raise exception 'At least one item is required.'; end if;
  if coalesce(p_invoice_discount, 0) < 0 then raise exception 'Invoice discount cannot be negative.'; end if;

  if (select count(*) from jsonb_array_elements(p_items)) <>
     (select count(distinct (x->>'product_id')) from jsonb_array_elements(p_items) x) then
    raise exception 'Duplicate products are not allowed.';
  end if;

  if p_customer_id is not null and not exists (
    select 1 from public.customers c where c.id = p_customer_id and c.shop_id = v_shop_id and c.is_active = true
  ) then raise exception 'Customer not found.'; end if;

  perform 1
  from public.products p
  where p.shop_id = v_shop_id
    and p.id in (select (x->>'product_id')::uuid from jsonb_array_elements(p_items) x)
  order by p.id
  for update;

  if p_existing_invoice_id is not null then
    select i.id, i.invoice_number into v_invoice_id, v_invoice_number
    from public.invoices i
    where i.id = p_existing_invoice_id and i.shop_id = v_shop_id and i.status = 'held'
    for update;
    if v_invoice_id is null then raise exception 'Held bill not found.'; end if;
    delete from public.invoice_items where shop_id = v_shop_id and invoice_id = v_invoice_id;
  else
    v_invoice_id := gen_random_uuid();
    v_invoice_number := public.billnivo_pos_invoice_number(v_shop_id);
    insert into public.invoices (
      id, shop_id, branch_id, customer_id, invoice_number, invoice_date,
      subtotal, item_discount, invoice_discount, tax_amount, round_off,
      total_amount, paid_amount, due_amount, payment_status, status, notes, created_by
    ) values (
      v_invoice_id, v_shop_id, v_branch_id, p_customer_id, v_invoice_number, now(),
      0, 0, 0, 0, 0, 0, 0, 0, 'unpaid', 'held', nullif(trim(p_notes),''), v_user_id
    );
  end if;

  for v_item in select value from jsonb_array_elements(p_items)
  loop
    select * into v_product from public.products
    where id = (v_item->>'product_id')::uuid and shop_id = v_shop_id and is_active = true;
    if v_product.id is null then raise exception 'Product not found.'; end if;

    v_qty := round(coalesce((v_item->>'quantity')::numeric, 0), 3);
    v_unit_price := round(coalesce((v_item->>'unit_price')::numeric, v_product.selling_price), 2);
    v_discount_pct := round(coalesce((v_item->>'discount_percent')::numeric, 0), 3);
    if v_qty <= 0 then raise exception 'Invalid quantity.'; end if;
    if v_unit_price < 0 then raise exception 'Invalid selling price.'; end if;
    if v_discount_pct < 0 or v_discount_pct > 100 then raise exception 'Invalid discount.'; end if;
    if v_unit_price <> v_product.selling_price and v_role not in ('owner','admin','manager') then raise exception 'Price override permission denied.'; end if;

    v_gross := round(v_qty * v_unit_price, 2);
    v_discount := round(v_gross * v_discount_pct / 100, 2);
    v_taxable := greatest(v_gross - v_discount, 0);
    v_tax := round(v_taxable * v_product.tax_rate / 100, 2);
    v_line_total := round(v_taxable + v_tax, 2);
    v_subtotal := v_subtotal + v_gross;
    v_item_discount := v_item_discount + v_discount;
    v_tax_total := v_tax_total + v_tax;

    insert into public.invoice_items (
      shop_id, invoice_id, product_id, product_name, sku, quantity,
      cost_price, selling_price, discount_amount, tax_rate, tax_amount, line_total
    ) values (
      v_shop_id, v_invoice_id, v_product.id, v_product.name, v_product.sku, v_qty,
      v_product.purchase_price, v_unit_price, v_discount, v_product.tax_rate, v_tax, v_line_total
    );
  end loop;

  v_before_round := greatest(v_subtotal - v_item_discount + v_tax_total - coalesce(p_invoice_discount,0), 0);
  v_total := round(v_before_round, 0);
  v_round_off := round(v_total - v_before_round, 2);

  update public.invoices set
    branch_id = v_branch_id,
    customer_id = p_customer_id,
    subtotal = v_subtotal,
    item_discount = v_item_discount,
    invoice_discount = coalesce(p_invoice_discount,0),
    tax_amount = v_tax_total,
    round_off = v_round_off,
    total_amount = v_total,
    paid_amount = 0,
    due_amount = v_total,
    payment_status = 'unpaid',
    status = 'held',
    notes = nullif(trim(p_notes),''),
    updated_at = now()
  where id = v_invoice_id and shop_id = v_shop_id and status = 'held';

  return jsonb_build_object('invoice_id', v_invoice_id, 'invoice_number', v_invoice_number);
end;
$$;

revoke all on function public.billnivo_hold_bill(uuid,jsonb,numeric,text,uuid) from public;
grant execute on function public.billnivo_hold_bill(uuid,jsonb,numeric,text,uuid) to authenticated;

-- -----------------------------------------------------------------------------
-- Cancel a held bill. History is preserved; stock was never changed.
-- -----------------------------------------------------------------------------
create or replace function public.billnivo_cancel_held_bill(p_invoice_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_shop_id uuid;
  v_role text;
begin
  select su.shop_id, su.role into v_shop_id, v_role
  from public.shop_users su
  where su.user_id = auth.uid() and su.is_active = true
  order by su.created_at limit 1;

  if v_shop_id is null then raise exception 'No active shop membership.'; end if;
  if v_role not in ('owner','admin','manager','cashier') then raise exception 'Permission denied.'; end if;

  update public.invoices
  set status = 'cancelled', updated_at = now()
  where id = p_invoice_id and shop_id = v_shop_id and status = 'held';

  if not found then raise exception 'Held bill not found.'; end if;
end;
$$;

revoke all on function public.billnivo_cancel_held_bill(uuid) from public;
grant execute on function public.billnivo_cancel_held_bill(uuid) to authenticated;

-- -----------------------------------------------------------------------------
-- Atomic sale transaction:
-- invoice + invoice items + payments + stock reduction + stock ledger.
-- -----------------------------------------------------------------------------
create or replace function public.billnivo_complete_sale(
  p_customer_id uuid,
  p_items jsonb,
  p_invoice_discount numeric default 0,
  p_payments jsonb default '[]'::jsonb,
  p_notes text default null,
  p_held_invoice_id uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_shop_id uuid;
  v_branch_id uuid;
  v_role text;
  v_invoice_id uuid;
  v_invoice_number text;
  v_item jsonb;
  v_payment jsonb;
  v_product public.products%rowtype;
  v_customer public.customers%rowtype;
  v_qty numeric(14,3);
  v_unit_price numeric(14,2);
  v_discount_pct numeric(6,3);
  v_gross numeric(14,2);
  v_discount numeric(14,2);
  v_taxable numeric(14,2);
  v_tax numeric(14,2);
  v_line_total numeric(14,2);
  v_subtotal numeric(14,2) := 0;
  v_item_discount numeric(14,2) := 0;
  v_tax_total numeric(14,2) := 0;
  v_before_round numeric(14,2);
  v_total numeric(14,2);
  v_round_off numeric(14,2);
  v_noncredit_tender numeric(14,2) := 0;
  v_credit_allocated numeric(14,2) := 0;
  v_total_allocated numeric(14,2) := 0;
  v_paid numeric(14,2) := 0;
  v_due numeric(14,2) := 0;
  v_change numeric(14,2) := 0;
  v_payment_status text;
  v_remaining_paid numeric(14,2);
  v_payment_amount numeric(14,2);
  v_applied numeric(14,2);
  v_method text;
  v_reference text;
  v_customer_name text;
  v_customer_mobile text;
begin
  select su.shop_id, su.branch_id, su.role
  into v_shop_id, v_branch_id, v_role
  from public.shop_users su
  where su.user_id = v_user_id and su.is_active = true
  order by su.created_at limit 1;

  if v_shop_id is null then raise exception 'No active shop membership.'; end if;
  if v_role not in ('owner','admin','manager','cashier') then raise exception 'Permission denied.'; end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then raise exception 'At least one item is required.'; end if;
  if jsonb_typeof(p_payments) <> 'array' or jsonb_array_length(p_payments) = 0 then raise exception 'Payment is incomplete.'; end if;
  if coalesce(p_invoice_discount, 0) < 0 then raise exception 'Invoice discount cannot be negative.'; end if;

  if (select count(*) from jsonb_array_elements(p_items)) <>
     (select count(distinct (x->>'product_id')) from jsonb_array_elements(p_items) x) then
    raise exception 'Duplicate products are not allowed.';
  end if;

  if p_customer_id is not null then
    select * into v_customer from public.customers
    where id = p_customer_id and shop_id = v_shop_id and is_active = true;
    if v_customer.id is null then raise exception 'Customer not found.'; end if;
    v_customer_name := v_customer.name;
    v_customer_mobile := v_customer.mobile;
  end if;

  -- Deterministic row locking prevents overselling and reduces deadlock risk.
  perform 1
  from public.products p
  where p.shop_id = v_shop_id
    and p.id in (select (x->>'product_id')::uuid from jsonb_array_elements(p_items) x)
  order by p.id
  for update;

  if p_held_invoice_id is not null then
    select i.id, i.invoice_number into v_invoice_id, v_invoice_number
    from public.invoices i
    where i.id = p_held_invoice_id and i.shop_id = v_shop_id and i.status = 'held'
    for update;
    if v_invoice_id is null then raise exception 'Held bill not found.'; end if;
    delete from public.invoice_items where shop_id = v_shop_id and invoice_id = v_invoice_id;
  else
    v_invoice_id := gen_random_uuid();
    v_invoice_number := public.billnivo_pos_invoice_number(v_shop_id);
    insert into public.invoices (
      id, shop_id, branch_id, customer_id, invoice_number, invoice_date,
      subtotal, item_discount, invoice_discount, tax_amount, round_off,
      total_amount, paid_amount, due_amount, payment_status, status, notes, created_by
    ) values (
      v_invoice_id, v_shop_id, v_branch_id, p_customer_id, v_invoice_number, now(),
      0, 0, 0, 0, 0, 0, 0, 0, 'unpaid', 'held', nullif(trim(p_notes),''), v_user_id
    );
  end if;

  for v_item in select value from jsonb_array_elements(p_items)
  loop
    select * into v_product from public.products
    where id = (v_item->>'product_id')::uuid and shop_id = v_shop_id and is_active = true;
    if v_product.id is null then raise exception 'Product not found.'; end if;

    v_qty := round(coalesce((v_item->>'quantity')::numeric, 0), 3);
    v_unit_price := round(coalesce((v_item->>'unit_price')::numeric, v_product.selling_price), 2);
    v_discount_pct := round(coalesce((v_item->>'discount_percent')::numeric, 0), 3);
    if v_qty <= 0 then raise exception 'Invalid quantity.'; end if;
    if v_unit_price < 0 then raise exception 'Invalid selling price.'; end if;
    if v_discount_pct < 0 or v_discount_pct > 100 then raise exception 'Invalid discount.'; end if;
    if v_unit_price <> v_product.selling_price and v_role not in ('owner','admin','manager') then raise exception 'Price override permission denied.'; end if;
    if v_product.track_stock and v_qty > v_product.current_stock then
      raise exception 'Insufficient stock for % (available %, requested %).', v_product.name, v_product.current_stock, v_qty;
    end if;

    v_gross := round(v_qty * v_unit_price, 2);
    v_discount := round(v_gross * v_discount_pct / 100, 2);
    v_taxable := greatest(v_gross - v_discount, 0);
    v_tax := round(v_taxable * v_product.tax_rate / 100, 2);
    v_line_total := round(v_taxable + v_tax, 2);
    v_subtotal := v_subtotal + v_gross;
    v_item_discount := v_item_discount + v_discount;
    v_tax_total := v_tax_total + v_tax;

    insert into public.invoice_items (
      shop_id, invoice_id, product_id, product_name, sku, quantity,
      cost_price, selling_price, discount_amount, tax_rate, tax_amount, line_total
    ) values (
      v_shop_id, v_invoice_id, v_product.id, v_product.name, v_product.sku, v_qty,
      v_product.purchase_price, v_unit_price, v_discount, v_product.tax_rate, v_tax, v_line_total
    );
  end loop;

  v_before_round := greatest(v_subtotal - v_item_discount + v_tax_total - coalesce(p_invoice_discount,0), 0);
  v_total := round(v_before_round, 0);
  v_round_off := round(v_total - v_before_round, 2);

  for v_payment in select value from jsonb_array_elements(p_payments)
  loop
    v_method := lower(trim(coalesce(v_payment->>'method','')));
    v_payment_amount := round(coalesce((v_payment->>'amount')::numeric, 0), 2);
    if v_method not in ('cash','upi','card','bank','credit') then raise exception 'Invalid payment method.'; end if;
    if v_payment_amount <= 0 then raise exception 'Payment amount must be greater than zero.'; end if;
    if v_method = 'credit' then
      v_credit_allocated := v_credit_allocated + v_payment_amount;
    else
      v_noncredit_tender := v_noncredit_tender + v_payment_amount;
    end if;
  end loop;

  if v_credit_allocated > 0 and p_customer_id is null then raise exception 'Walk-in credit is not allowed.'; end if;
  v_total_allocated := v_noncredit_tender + v_credit_allocated;
  if v_total_allocated < v_total then raise exception 'Payment is incomplete.'; end if;

  v_paid := least(v_noncredit_tender, v_total);
  v_due := greatest(v_total - v_paid, 0);
  v_change := greatest(v_noncredit_tender - v_total, 0);
  v_payment_status := case when v_due = 0 then 'paid' when v_paid > 0 then 'partial' else 'unpaid' end;

  update public.invoices set
    branch_id = v_branch_id,
    customer_id = p_customer_id,
    subtotal = v_subtotal,
    item_discount = v_item_discount,
    invoice_discount = coalesce(p_invoice_discount,0),
    tax_amount = v_tax_total,
    round_off = v_round_off,
    total_amount = v_total,
    paid_amount = v_paid,
    due_amount = v_due,
    payment_status = v_payment_status,
    status = 'completed',
    notes = nullif(trim(p_notes),''),
    updated_at = now()
  where id = v_invoice_id and shop_id = v_shop_id and status = 'held';

  -- Apply only the amount actually due to non-credit payment rows. Cash tender
  -- above invoice total becomes change and is not recorded as revenue.
  v_remaining_paid := v_paid;
  for v_payment in select value from jsonb_array_elements(p_payments)
  loop
    v_method := lower(trim(coalesce(v_payment->>'method','')));
    v_payment_amount := round(coalesce((v_payment->>'amount')::numeric, 0), 2);
    v_reference := nullif(trim(v_payment->>'reference_number'), '');
    if v_method <> 'credit' and v_remaining_paid > 0 then
      v_applied := least(v_payment_amount, v_remaining_paid);
      if v_applied > 0 then
        insert into public.payments (
          shop_id, branch_id, invoice_id, customer_id, payment_number,
          payment_method, amount, reference_number, status, notes,
          payment_date, created_by
        ) values (
          v_shop_id, v_branch_id, v_invoice_id, p_customer_id,
          'PAY-' || to_char(clock_timestamp(), 'YYYYMMDDHH24MISSMS') || '-' || upper(substr(replace(gen_random_uuid()::text,'-',''),1,4)),
          v_method, v_applied, v_reference, 'completed', 'POS payment', now(), v_user_id
        );
        v_remaining_paid := v_remaining_paid - v_applied;
      end if;
    end if;
  end loop;

  -- Apply stock after invoice/payment validation. The transaction guarantees that
  -- every item, payment, stock update and ledger insert commits or rolls back together.
  for v_item in select value from jsonb_array_elements(p_items)
  loop
    select * into v_product from public.products
    where id = (v_item->>'product_id')::uuid and shop_id = v_shop_id
    for update;
    v_qty := round((v_item->>'quantity')::numeric, 3);

    if v_product.track_stock then
      update public.products
      set current_stock = current_stock - v_qty,
          updated_at = now()
      where id = v_product.id and shop_id = v_shop_id;

      insert into public.stock_ledger (
        shop_id, branch_id, product_id, transaction_type,
        reference_type, reference_id, quantity_in, quantity_out,
        balance_after, cost_price, notes, created_by
      ) values (
        v_shop_id, v_branch_id, v_product.id, 'sale',
        'invoice', v_invoice_id, 0, v_qty,
        v_product.current_stock - v_qty, v_product.purchase_price,
        'POS sale ' || v_invoice_number, v_user_id
      );
    end if;
  end loop;

  return jsonb_build_object(
    'invoice_id', v_invoice_id,
    'invoice_number', v_invoice_number,
    'grand_total', v_total,
    'paid_amount', v_paid,
    'due_amount', v_due,
    'amount_tendered', v_noncredit_tender,
    'change_return', v_change,
    'payment_status', v_payment_status,
    'customer_name', v_customer_name,
    'customer_mobile', v_customer_mobile,
    'created_at', now()
  );
end;
$$;

revoke all on function public.billnivo_complete_sale(uuid,jsonb,numeric,jsonb,text,uuid) from public;
grant execute on function public.billnivo_complete_sale(uuid,jsonb,numeric,jsonb,text,uuid) to authenticated;
```

**WhatsApp integration note:** the existing schema can record delivery attempts, but the supplied project does not include credentials/configuration for a WhatsApp Business provider or delivery webhook. The implementation therefore creates a `pending` `invoice_deliveries` record and opens a pre-filled `wa.me` hand-off. It deliberately does not display a fake “sent” confirmation. A provider-specific API/webhook can later update `pending` to `sent/delivered/failed`.

## 18. How to run/test the module

1. Copy the supplied files into the existing Billnivo repository, preserving paths.
2. Apply `supabase/migrations/20260811_pos_billing_invoice.sql` to the same Supabase project.
3. Keep the existing `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` values configured.
4. Start Billnivo with its existing development command (`npm run dev`).
5. Sign in as an active owner/admin/manager/cashier and visit `/sales/pos`.
6. Test product search, SKU/barcode Enter, cart quantity, discounts and price authorization.
7. Test a cash sale, over-tender/change, split payment and customer credit sale.
8. Confirm one completed sale creates exactly one completed invoice, invoice items, applied payment rows, stock reductions and matching stock-ledger rows.
9. Hold a bill, verify stock is unchanged, resume it, then complete it.
10. Test print, PDF download and WhatsApp hand-off.
11. Sign in as another shop and verify direct product/invoice IDs from the first shop are inaccessible.

The original uploaded project already contains unrelated parser errors in `src/app/suppliers/9.ts` and `src/components/purchases/purchase-table.tsx`; those can block a whole-repository TypeScript build until repaired. The POS files in this delivery were separately passed through the TypeScript parser with no syntax errors.

## 19. CRUD testing checklist

- [ ] Unauthenticated POS access redirects to login.

- [ ] Inactive shop membership is rejected.

- [ ] POS product reads are limited to the authenticated shop.

- [ ] Product name search works in PostgreSQL.

- [ ] SKU search works.

- [ ] Barcode search works.

- [ ] Scanner-style barcode + Enter adds the matching product.

- [ ] Category filter works.

- [ ] Out-of-stock product cannot be added.

- [ ] Increasing quantity above available stock is prevented in UI and revalidated in PostgreSQL.

- [ ] Manual quantity accepts valid positive quantities and rejects invalid values at completion.

- [ ] Cashier cannot override selling price.

- [ ] Owner/admin/manager can override selling price and the server authorizes it.

- [ ] Item discount is calculated and persisted.

- [ ] Invoice discount is calculated and persisted.

- [ ] GST/tax is recalculated by PostgreSQL.

- [ ] Round-off and grand total are persisted.

- [ ] Walk-in sale works.

- [ ] Customer search works by name/mobile/email.

- [ ] Quick-add customer creates a real customer.

- [ ] Duplicate mobile warning is returned server-side.

- [ ] Duplicate email warning is returned server-side.

- [ ] Cash payment works.

- [ ] UPI payment works.

- [ ] Card payment works.

- [ ] Bank payment works.

- [ ] Credit sale requires a selected customer.

- [ ] Split payment works.

- [ ] Over-tendered cash produces change without recording change as revenue.

- [ ] Incomplete payment is rejected.

- [ ] Double submit is blocked by processing state.

- [ ] Hold bill creates a held invoice without changing stock.

- [ ] Resume held bill restores items/customer/discount/notes.

- [ ] Cancel held bill preserves history by setting status cancelled.

- [ ] Complete sale writes invoice + items + payments + stock + ledger atomically.

- [ ] A failed stock check rolls back the entire sale.

- [ ] Recent bills load from Supabase.

- [ ] Print invoice is shop-scoped.

- [ ] PDF download returns an actual application/pdf response.

- [ ] WhatsApp hand-off does not fake provider delivery success.

- [ ] New Sale clears the completed cart.

- [ ] Offline state disables completion.

- [ ] F2 focuses product search.

- [ ] F4 opens payment.

- [ ] Light mode remains compatible with the existing theme.

- [ ] Dark mode remains compatible with the existing theme.

- [ ] Desktop three-pane layout works.

- [ ] Tablet layout adapts without page overflow.

- [ ] Mobile layout stacks and tables scroll internally.

- [ ] No service-role key is used.

- [ ] No mock product/customer/invoice data is present in the POS implementation.
