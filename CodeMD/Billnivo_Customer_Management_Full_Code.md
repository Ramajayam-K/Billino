# Billnivo — Customer Management Full-Stack Module

## 1. Analyze the uploaded UI

The reference is a four-state Billnivo customer-management collage: light customer list, light customer profile, dark add-customer drawer, and dark customer profile with ledger/payment/archive flows. The implementation below preserves the existing Billnivo application shell, compact table typography, violet primary actions, light/dark surfaces, responsive drawer behavior, status badges, cards, tabs, toasts, confirmation dialog, and mobile-safe horizontal table scrolling.

## 2. Module and features

Implemented: customer list, add, edit, view/profile, archive/restore, search by name/mobile/email, status filtering, sorting, database pagination, customer balances, opening balance, credit limit, GST/tax/address/notes, invoice history, payment history, derived running ledger, outstanding totals, last purchase, receive payment, WhatsApp quick action, duplicate mobile/email validation, loading/empty/error/success states, and CSV export.

Walk-in support remains compatible with the existing schema because `invoices.customer_id` is nullable; a sale can remain a walk-in sale without creating a fake customer record.

The profile **New Invoice** action navigates to `/sales/pos?customerId=<id>` so the POS can preselect the customer. The uploaded project currently does not contain a `/sales/pos` route, so that single cross-module integration requires your POS module/route to exist. The Customer Management module itself does not invent a duplicate invoice/POS implementation.

## 3. Existing Supabase tables required

- `shop_users` — authenticated user → `shop_id`, optional `branch_id`, role, active status.
- `customers` — customer master data including opening balance, credit limit, notes and `is_active`.
- `invoices` — customer sales/invoice totals and due amounts.
- `payments` — customer receipts and invoice-linked/unallocated payments.
- `branches` / `shops` — tenant context already referenced by the above tables.

No `customer_ledger` or `customer_dashboard` table is created. The ledger and dashboard values are derived from existing business tables.

## 4. Database relationships used

```text
auth.users
   ↓
shop_users ──→ shops
   └────────→ branches

customers.shop_id ──→ shops.id
     ↑
     ├── invoices.customer_id
     └── payments.customer_id
             └── payments.invoice_id → invoices.id (optional)
```

Every application query resolves the authenticated membership first and scopes data to its `shop_id`. Payment branch attribution is resolved inside the secure RPC from `shop_users`; it is not trusted from browser input.

## 5. Complete file/folder structure

```text
src/
├── app/
│   └── customers/
│       ├── page.tsx
│       ├── loading.tsx
│       ├── error.tsx
│       ├── export/
│       │   └── route.ts
│       └── [id]/
│           ├── page.tsx
│           └── loading.tsx
├── components/
│   ├── customers/
│   │   ├── customer-ui.tsx
│   │   ├── customer-filters.tsx
│   │   ├── customer-table.tsx
│   │   ├── customer-pagination.tsx
│   │   ├── customer-form-drawer.tsx
│   │   ├── customer-profile-actions.tsx
│   │   ├── receive-payment-drawer.tsx
│   │   └── customer-history.tsx
│   └── layout/
│       └── sidebar.tsx              # updated
├── services/
│   └── customers/
│       ├── auth.ts
│       ├── queries.ts
│       └── mutations.ts
├── types/
│   └── customer.ts
└── validations/
    └── customer.ts

supabase/
└── migrations/
    └── 20260811_customer_management.sql
```

## 6. Required npm packages

No new package is required for this module. It reuses the project's existing Next.js, React, Tailwind, Supabase SSR/client, and Lucide React dependencies.

## 7. Installation commands

None required.

## 8. Environment variables

```env
NEXT_PUBLIC_SUPABASE_URL=...
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=...
```

No service-role key is used or exposed.

## 9–10. Complete code file-by-file


### NEW FILE: `src/types/customer.ts`

Customer-specific strong types for list, profile, ledger, forms and server-action results.

File: src/types/customer.ts

```ts
export type ShopRole =
  | "owner"
  | "admin"
  | "manager"
  | "cashier"
  | "inventory"
  | "accountant";

export interface CustomerShopContext {
  userId: string;
  shopId: string;
  branchId: string | null;
  role: ShopRole;
}

export type CustomerStatusFilter = "all" | "active" | "inactive" | "with_due";
export type CustomerSort = "name_asc" | "newest" | "outstanding_desc" | "last_purchase_desc";

export interface CustomerFilters {
  query?: string;
  status?: CustomerStatusFilter;
  sort?: CustomerSort;
  page?: number;
  pageSize?: number;
}

export interface CustomerListItem {
  id: string;
  name: string;
  mobile: string | null;
  email: string | null;
  opening_balance: string;
  credit_limit: string;
  is_active: boolean;
  total_purchases: string;
  total_paid: string;
  outstanding: string;
  last_purchase: string | null;
  invoice_count: number;
  total_count: number;
}

export interface CustomerListResult {
  customers: CustomerListItem[];
  count: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface CustomerStats {
  total_customers: number;
  active_customers: number;
  total_receivable: string;
  new_this_month: number;
}

export interface CustomerRecord {
  id: string;
  name: string;
  mobile: string | null;
  email: string | null;
  gst_number: string | null;
  tax_number: string | null;
  address: string | null;
  opening_balance: string;
  credit_limit: string;
  notes: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface CustomerProfile extends CustomerRecord {
  total_purchases: string;
  total_paid: string;
  outstanding: string;
  invoice_count: number;
  last_purchase: string | null;
}

export interface CustomerInvoice {
  id: string;
  invoice_number: string;
  invoice_date: string;
  total_amount: string;
  paid_amount: string;
  due_amount: string;
  payment_status: "paid" | "partial" | "unpaid" | "refunded";
  status: "draft" | "held" | "completed" | "cancelled";
}

export interface CustomerPayment {
  id: string;
  payment_number: string | null;
  payment_method: "cash" | "upi" | "card" | "bank" | "credit" | "wallet";
  amount: string;
  reference_number: string | null;
  status: "pending" | "completed" | "failed" | "refunded";
  notes: string | null;
  payment_date: string;
  invoice: { invoice_number: string } | null;
}

export interface CustomerLedgerEntry {
  entry_date: string;
  transaction: string;
  reference: string | null;
  debit: string;
  credit: string;
  balance: string;
  source_id: string | null;
}

export interface CustomerFormValues {
  name: string;
  mobile: string;
  email: string;
  gst_number: string;
  tax_number: string;
  address: string;
  opening_balance: string;
  credit_limit: string;
  notes: string;
  is_active: boolean;
}

export interface ReceivePaymentValues {
  customerId: string;
  invoiceId: string;
  amount: string;
  paymentDate: string;
  paymentMethod: CustomerPayment["payment_method"];
  referenceNumber: string;
  notes: string;
}

export type CustomerFieldErrors = Partial<Record<keyof CustomerFormValues, string>>;
export type PaymentFieldErrors = Partial<Record<keyof ReceivePaymentValues, string>>;

export type CustomerActionResult =
  | { ok: true; message: string; id?: string }
  | { ok: false; message: string; fieldErrors?: CustomerFieldErrors | PaymentFieldErrors };
```


### NEW FILE: `src/validations/customer.ts`

Shared customer and payment validation used before secure mutations.

File: src/validations/customer.ts

```ts
import type {
  CustomerFieldErrors,
  CustomerFormValues,
  PaymentFieldErrors,
  ReceivePaymentValues,
} from "@/types/customer";

function optional(value: string) {
  const cleaned = value.trim();
  return cleaned.length ? cleaned : null;
}

function money(value: string) {
  const cleaned = value.trim();
  if (!/^\d+(?:\.\d{1,2})?$/.test(cleaned || "0")) return null;
  return cleaned || "0";
}

export function validateCustomer(values: CustomerFormValues) {
  const errors: CustomerFieldErrors = {};
  const name = values.name.trim();

  if (!name) errors.name = "Customer name is required.";
  else if (name.length > 200) errors.name = "Customer name is too long.";

  const mobile = optional(values.mobile);
  if (mobile && !/^[+\d][\d\s()-]{6,29}$/.test(mobile)) {
    errors.mobile = "Enter a valid mobile number.";
  }

  const email = optional(values.email)?.toLowerCase() ?? null;
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    errors.email = "Enter a valid email address.";
  }

  const openingBalance = money(values.opening_balance);
  if (openingBalance === null) errors.opening_balance = "Enter a valid amount with up to 2 decimals.";

  const creditLimit = money(values.credit_limit);
  if (creditLimit === null) errors.credit_limit = "Enter a valid amount with up to 2 decimals.";

  if (values.notes.length > 4000) errors.notes = "Notes are too long.";

  if (Object.keys(errors).length) return { errors };

  return {
    data: {
      name,
      mobile,
      email,
      gst_number: optional(values.gst_number),
      tax_number: optional(values.tax_number),
      address: optional(values.address),
      opening_balance: openingBalance!,
      credit_limit: creditLimit!,
      notes: optional(values.notes),
      is_active: values.is_active,
    },
    errors: {},
  };
}

export function validateReceivePayment(values: ReceivePaymentValues) {
  const errors: PaymentFieldErrors = {};
  if (!values.customerId) errors.customerId = "Customer is required.";

  const amount = money(values.amount);
  if (amount === null || Number(amount) <= 0) errors.amount = "Amount must be greater than zero.";

  if (!/^\d{4}-\d{2}-\d{2}$/.test(values.paymentDate)) {
    errors.paymentDate = "Select a valid payment date.";
  }

  const allowed = ["cash", "upi", "card", "bank", "credit", "wallet"];
  if (!allowed.includes(values.paymentMethod)) errors.paymentMethod = "Select a valid payment method.";

  if (values.referenceNumber.length > 150) errors.referenceNumber = "Reference number is too long.";
  if (values.notes.length > 4000) errors.notes = "Notes are too long.";

  if (Object.keys(errors).length) return { errors };

  return {
    data: {
      customerId: values.customerId,
      invoiceId: values.invoiceId || null,
      amount: amount!,
      paymentDate: values.paymentDate,
      paymentMethod: values.paymentMethod,
      referenceNumber: optional(values.referenceNumber),
      notes: optional(values.notes),
    },
    errors: {},
  };
}
```


### NEW FILE: `src/services/customers/auth.ts`

Resolves Supabase Auth user to active shop/branch/role and enforces module permissions.

File: src/services/customers/auth.ts

```ts
import "server-only";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { CustomerShopContext, ShopRole } from "@/types/customer";

export type CustomerPermission = "read" | "write" | "archive" | "payment";

const permissions: Record<CustomerPermission, ShopRole[]> = {
  read: ["owner", "admin", "manager", "cashier", "inventory", "accountant"],
  write: ["owner", "admin", "manager", "cashier"],
  archive: ["owner", "admin", "manager"],
  payment: ["owner", "admin", "manager", "cashier", "accountant"],
};

export async function requireCustomerContext(
  permission: CustomerPermission = "read",
): Promise<CustomerShopContext> {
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

  if (error) {
    console.error("Customer membership lookup failed", error);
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
```


### NEW FILE: `src/services/customers/queries.ts`

Server-only shop-scoped SELECT/RPC queries for list, stats, profile, invoices, payments and ledger.

File: src/services/customers/queries.ts

```ts
import "server-only";

import { createClient } from "@/lib/supabase/server";
import { requireCustomerContext } from "@/services/customers/auth";
import type {
  CustomerFilters,
  CustomerInvoice,
  CustomerLedgerEntry,
  CustomerListItem,
  CustomerListResult,
  CustomerPayment,
  CustomerProfile,
  CustomerRecord,
  CustomerStats,
} from "@/types/customer";

function cleanSearch(value?: string) {
  return (value ?? "").replace(/[%,]/g, " ").trim();
}

export async function getCustomerList(filters: CustomerFilters): Promise<CustomerListResult> {
  const { shopId } = await requireCustomerContext("read");
  const supabase = await createClient();
  const page = Math.max(1, filters.page ?? 1);
  const pageSize = Math.min(100, Math.max(10, filters.pageSize ?? 20));

  const { data, error } = await supabase.rpc("billnivo_customer_list", {
    p_shop_id: shopId,
    p_search: cleanSearch(filters.query) || null,
    p_status: filters.status ?? "all",
    p_sort: filters.sort ?? "name_asc",
    p_offset: (page - 1) * pageSize,
    p_limit: pageSize,
  });

  if (error) {
    console.error("Customer list failed", error);
    throw new Error("Unable to load customers.");
  }

  const customers = (data ?? []) as CustomerListItem[];
  const count = Number(customers[0]?.total_count ?? 0);
  return { customers, count, page, pageSize, totalPages: Math.max(1, Math.ceil(count / pageSize)) };
}

export async function getCustomerStats(): Promise<CustomerStats> {
  const { shopId } = await requireCustomerContext("read");
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("billnivo_customer_stats", { p_shop_id: shopId }).single();
  if (error || !data) {
    console.error("Customer stats failed", error);
    throw new Error("Unable to load customer statistics.");
  }
  return data as CustomerStats;
}

export async function getCustomer(customerId: string): Promise<CustomerRecord | null> {
  const { shopId } = await requireCustomerContext("read");
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("customers")
    .select("id,name,mobile,email,gst_number,tax_number,address,opening_balance,credit_limit,notes,is_active,created_at,updated_at")
    .eq("shop_id", shopId)
    .eq("id", customerId)
    .maybeSingle();
  if (error) {
    console.error("Customer read failed", error);
    throw new Error("Unable to load customer.");
  }
  return data as CustomerRecord | null;
}

export async function getCustomerProfile(customerId: string): Promise<CustomerProfile | null> {
  const { shopId } = await requireCustomerContext("read");
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("billnivo_customer_profile", {
    p_shop_id: shopId,
    p_customer_id: customerId,
  }).maybeSingle();
  if (error) {
    console.error("Customer profile failed", error);
    throw new Error("Unable to load customer profile.");
  }
  return data as CustomerProfile | null;
}

export async function getCustomerInvoices(customerId: string): Promise<CustomerInvoice[]> {
  const { shopId } = await requireCustomerContext("read");
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("invoices")
    .select("id,invoice_number,invoice_date,total_amount,paid_amount,due_amount,payment_status,status")
    .eq("shop_id", shopId)
    .eq("customer_id", customerId)
    .order("invoice_date", { ascending: false })
    .limit(100);
  if (error) {
    console.error("Customer invoices failed", error);
    throw new Error("Unable to load customer invoices.");
  }
  return (data ?? []) as CustomerInvoice[];
}

export async function getCustomerPayments(customerId: string): Promise<CustomerPayment[]> {
  const { shopId } = await requireCustomerContext("read");
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("payments")
    .select("id,payment_number,payment_method,amount,reference_number,status,notes,payment_date,invoice:invoices(invoice_number)")
    .eq("shop_id", shopId)
    .eq("customer_id", customerId)
    .order("payment_date", { ascending: false })
    .limit(100);
  if (error) {
    console.error("Customer payments failed", error);
    throw new Error("Unable to load customer payments.");
  }

  return (data ?? []).map((row) => ({
    ...row,
    invoice: Array.isArray(row.invoice) ? row.invoice[0] ?? null : row.invoice,
  })) as CustomerPayment[];
}

export async function getCustomerLedger(customerId: string): Promise<CustomerLedgerEntry[]> {
  const { shopId } = await requireCustomerContext("read");
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("billnivo_customer_ledger", {
    p_shop_id: shopId,
    p_customer_id: customerId,
  });
  if (error) {
    console.error("Customer ledger failed", error);
    throw new Error("Unable to load customer ledger.");
  }
  return (data ?? []) as CustomerLedgerEntry[];
}

export async function getCustomerExportRows(filters: CustomerFilters): Promise<CustomerListItem[]> {
  const { shopId } = await requireCustomerContext("read");
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("billnivo_customer_list", {
    p_shop_id: shopId,
    p_search: cleanSearch(filters.query) || null,
    p_status: filters.status ?? "all",
    p_sort: filters.sort ?? "name_asc",
    p_offset: 0,
    p_limit: 5000,
  });
  if (error) {
    console.error("Customer export failed", error);
    throw new Error("Unable to export customers.");
  }
  return (data ?? []) as CustomerListItem[];
}
```


### NEW FILE: `src/services/customers/mutations.ts`

Server Actions for create/update/archive/restore and atomic customer payments.

File: src/services/customers/mutations.ts

```ts
"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireCustomerContext } from "@/services/customers/auth";
import { validateCustomer, validateReceivePayment } from "@/validations/customer";
import type { CustomerActionResult, CustomerFormValues, ReceivePaymentValues } from "@/types/customer";

function friendlyError(error: { code?: string; message?: string } | null, fallback: string) {
  const message = error?.message?.toLowerCase() ?? "";
  if (error?.code === "42501" || message.includes("permission denied")) return "You do not have permission to perform this action.";
  if (error?.code === "23505" && message.includes("mobile")) return "This mobile number is already used by another customer.";
  if (error?.code === "23505" && message.includes("email")) return "This email address is already used by another customer.";
  if (message.includes("payment exceeds outstanding")) return "Payment cannot exceed the customer's outstanding balance.";
  if (message.includes("invoice payment exceeds due")) return "Payment cannot exceed the selected invoice due amount.";
  if (message.includes("invoice not found")) return "The selected invoice could not be found.";
  if (message.includes("inactive customer")) return "Payments cannot be recorded for an inactive customer.";
  return fallback;
}

async function duplicateCheck(shopId: string, id: string | null, mobile: string | null, email: string | null) {
  const supabase = await createClient();
  if (mobile) {
    let query = supabase.from("customers").select("id").eq("shop_id", shopId).eq("mobile", mobile).limit(1);
    if (id) query = query.neq("id", id);
    const { data, error } = await query;
    if (error) throw error;
    if (data?.length) return { field: "mobile" as const, message: "This mobile number already exists." };
  }
  if (email) {
    let query = supabase.from("customers").select("id").eq("shop_id", shopId).ilike("email", email).limit(1);
    if (id) query = query.neq("id", id);
    const { data, error } = await query;
    if (error) throw error;
    if (data?.length) return { field: "email" as const, message: "This email address already exists." };
  }
  return null;
}

export async function createCustomerAction(values: CustomerFormValues): Promise<CustomerActionResult> {
  try {
    const context = await requireCustomerContext("write");
    const parsed = validateCustomer(values);
    if (!parsed.data) return { ok: false, message: "Please correct the highlighted fields.", fieldErrors: parsed.errors };

    const duplicate = await duplicateCheck(context.shopId, null, parsed.data.mobile, parsed.data.email);
    if (duplicate) return { ok: false, message: duplicate.message, fieldErrors: { [duplicate.field]: duplicate.message } };

    const supabase = await createClient();
    const { data, error } = await supabase
      .from("customers")
      .insert({ shop_id: context.shopId, ...parsed.data })
      .select("id")
      .single();

    if (error || !data) {
      console.error("Create customer failed", error);
      return { ok: false, message: friendlyError(error, "Unable to save customer. Please try again.") };
    }

    revalidatePath("/customers");
    return { ok: true, id: data.id, message: "Customer added successfully" };
  } catch (error) {
    console.error("Create customer action failed", error);
    return { ok: false, message: error instanceof Error ? error.message : "Unable to save customer." };
  }
}

export async function updateCustomerAction(id: string, values: CustomerFormValues): Promise<CustomerActionResult> {
  try {
    const context = await requireCustomerContext("write");
    const parsed = validateCustomer(values);
    if (!parsed.data) return { ok: false, message: "Please correct the highlighted fields.", fieldErrors: parsed.errors };

    const duplicate = await duplicateCheck(context.shopId, id, parsed.data.mobile, parsed.data.email);
    if (duplicate) return { ok: false, message: duplicate.message, fieldErrors: { [duplicate.field]: duplicate.message } };

    const supabase = await createClient();
    const { error } = await supabase.from("customers").update(parsed.data).eq("shop_id", context.shopId).eq("id", id);
    if (error) {
      console.error("Update customer failed", error);
      return { ok: false, message: friendlyError(error, "Unable to update customer. Please try again.") };
    }

    revalidatePath("/customers");
    revalidatePath(`/customers/${id}`);
    return { ok: true, id, message: "Customer updated successfully" };
  } catch (error) {
    console.error("Update customer action failed", error);
    return { ok: false, message: error instanceof Error ? error.message : "Unable to update customer." };
  }
}

export async function archiveCustomerAction(id: string): Promise<CustomerActionResult> {
  try {
    const context = await requireCustomerContext("archive");
    const supabase = await createClient();
    const { error } = await supabase.from("customers").update({ is_active: false }).eq("shop_id", context.shopId).eq("id", id);
    if (error) throw error;
    revalidatePath("/customers");
    revalidatePath(`/customers/${id}`);
    return { ok: true, id, message: "Customer archived successfully" };
  } catch (error) {
    console.error("Archive customer failed", error);
    return { ok: false, message: error instanceof Error ? error.message : "Unable to archive customer." };
  }
}

export async function restoreCustomerAction(id: string): Promise<CustomerActionResult> {
  try {
    const context = await requireCustomerContext("archive");
    const supabase = await createClient();
    const { error } = await supabase.from("customers").update({ is_active: true }).eq("shop_id", context.shopId).eq("id", id);
    if (error) throw error;
    revalidatePath("/customers");
    revalidatePath(`/customers/${id}`);
    return { ok: true, id, message: "Customer restored successfully" };
  } catch (error) {
    console.error("Restore customer failed", error);
    return { ok: false, message: error instanceof Error ? error.message : "Unable to restore customer." };
  }
}

export async function receiveCustomerPaymentAction(values: ReceivePaymentValues): Promise<CustomerActionResult> {
  try {
    const context = await requireCustomerContext("payment");
    const parsed = validateReceivePayment(values);
    if (!parsed.data) return { ok: false, message: "Please correct the highlighted fields.", fieldErrors: parsed.errors };

    const supabase = await createClient();
    const { data, error } = await supabase.rpc("billnivo_receive_customer_payment", {
      p_shop_id: context.shopId,
      p_customer_id: parsed.data.customerId,
      p_invoice_id: parsed.data.invoiceId,
      p_amount: parsed.data.amount,
      p_payment_date: parsed.data.paymentDate,
      p_payment_method: parsed.data.paymentMethod,
      p_reference_number: parsed.data.referenceNumber,
      p_notes: parsed.data.notes,
    });

    if (error) {
      console.error("Receive customer payment failed", { code: error.code, message: error.message });
      return { ok: false, message: friendlyError(error, "Unable to record payment. Please try again.") };
    }

    const payment = Array.isArray(data) ? data[0] : data;
    revalidatePath("/customers");
    revalidatePath(`/customers/${parsed.data.customerId}`);
    return { ok: true, id: payment?.payment_id, message: "Payment received successfully" };
  } catch (error) {
    console.error("Receive payment action failed", error);
    return { ok: false, message: error instanceof Error ? error.message : "Unable to record payment." };
  }
}
```


### NEW FILE: `src/components/customers/customer-ui.tsx`

Reusable customer avatar, status/balance badges, money/date formatting and empty state.

File: src/components/customers/customer-ui.tsx

```tsx
"use client";

import { CheckCircle2, CircleDollarSign, UserRound } from "lucide-react";
import { cn } from "@/lib/utils";

export function formatMoney(value: string | number | null | undefined) {
  const numeric = Number(value ?? 0);
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number.isFinite(numeric) ? numeric : 0);
}

export function formatDate(value: string | null | undefined) {
  if (!value) return "—";
  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(new Date(value));
}

export function CustomerAvatar({ name, className }: { name: string; className?: string }) {
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");

  return (
    <span className={cn("grid size-8 shrink-0 place-items-center rounded-full bg-gradient-to-br from-indigo-100 to-violet-100 text-[10px] font-bold text-indigo-700 dark:from-indigo-500/20 dark:to-violet-500/20 dark:text-indigo-300", className)}>
      {initials || <UserRound className="size-4" />}
    </span>
  );
}

export function CustomerStatusBadge({ active }: { active: boolean }) {
  return (
    <span className={cn("inline-flex items-center gap-1 rounded px-2 py-1 text-[10px] font-medium", active ? "bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-400" : "bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-400")}>
      <span className={cn("size-1.5 rounded-full", active ? "bg-emerald-500" : "bg-amber-500")} />
      {active ? "Active" : "Inactive"}
    </span>
  );
}

export function BalanceBadge({ value }: { value: string | number }) {
  const amount = Number(value);
  if (amount > 0) {
    return <span className="inline-flex rounded bg-orange-50 px-1.5 py-0.5 text-[9px] font-medium text-orange-600 dark:bg-orange-500/10 dark:text-orange-400">On Credit</span>;
  }
  return <span className="inline-flex items-center gap-1 rounded bg-emerald-50 px-1.5 py-0.5 text-[9px] font-medium text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-400"><CheckCircle2 className="size-2.5" />Paid</span>;
}

export function EmptyCustomers() {
  return (
    <div className="grid min-h-[360px] place-items-center p-8 text-center">
      <div>
        <div className="mx-auto grid size-16 place-items-center rounded-full border border-slate-200 bg-slate-50 text-slate-400 dark:border-slate-700 dark:bg-slate-800/60">
          <UserRound className="size-8" />
        </div>
        <h3 className="mt-4 text-sm font-semibold">No customers yet</h3>
        <p className="mt-1 text-xs text-slate-500">Add your first customer to start billing.</p>
        <a href="/customers?drawer=add" className="mt-4 inline-flex h-9 items-center rounded-md bg-gradient-to-r from-indigo-600 to-violet-600 px-4 text-xs font-medium text-white">+ Add Customer</a>
      </div>
    </div>
  );
}

export function CustomerMetricIcon({ tone = "indigo" }: { tone?: "indigo" | "emerald" | "orange" | "rose" }) {
  const tones = {
    indigo: "bg-indigo-50 text-indigo-600 dark:bg-indigo-500/10 dark:text-indigo-400",
    emerald: "bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-400",
    orange: "bg-orange-50 text-orange-600 dark:bg-orange-500/10 dark:text-orange-400",
    rose: "bg-rose-50 text-rose-600 dark:bg-rose-500/10 dark:text-rose-400",
  };
  return <span className={cn("grid size-9 place-items-center rounded-full", tones[tone])}><CircleDollarSign className="size-4" /></span>;
}
```


### NEW FILE: `src/components/customers/customer-filters.tsx`

Debounced URL-driven database search, status filter and sorting controls.

File: src/components/customers/customer-filters.tsx

```tsx
"use client";

import { Filter, Search } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Select } from "@/components/ui/primitives";

export function CustomerFilters() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [query, setQuery] = useState(params.get("query") ?? "");

  useEffect(() => {
    const handle = window.setTimeout(() => {
      const next = new URLSearchParams(params.toString());
      const cleaned = query.trim();
      if (cleaned) next.set("query", cleaned); else next.delete("query");
      next.delete("page");
      if (next.toString() !== params.toString()) router.replace(`${pathname}?${next.toString()}`, { scroll: false });
    }, 350);
    return () => window.clearTimeout(handle);
  }, [query, params, pathname, router]);

  function setParam(key: string, value: string) {
    const next = new URLSearchParams(params.toString());
    if (!value || value === "all") next.delete(key); else next.set(key, value);
    next.delete("page");
    router.replace(`${pathname}?${next.toString()}`, { scroll: false });
  }

  return (
    <div className="flex flex-col gap-2 md:flex-row md:items-center">
      <div className="relative min-w-0 flex-1 md:max-w-[320px]">
        <Search className="absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-slate-400" />
        <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Name / Mobile / Email" className="h-9 w-full rounded-md border border-slate-200 bg-white pl-9 pr-3 text-xs outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/10 dark:border-slate-700 dark:bg-slate-950/60" />
      </div>
      <div className="flex items-center gap-2">
        <Filter className="size-3.5 text-slate-400" />
        <Select value={params.get("status") ?? "all"} onChange={(event) => setParam("status", event.target.value)} className="w-[150px] text-xs">
          <option value="all">All Customers</option>
          <option value="active">Active</option>
          <option value="inactive">Inactive</option>
          <option value="with_due">With Outstanding</option>
        </Select>
        <Select value={params.get("sort") ?? "name_asc"} onChange={(event) => setParam("sort", event.target.value)} className="w-[170px] text-xs">
          <option value="name_asc">Name A–Z</option>
          <option value="newest">Newest first</option>
          <option value="outstanding_desc">Highest outstanding</option>
          <option value="last_purchase_desc">Recent purchase</option>
        </Select>
      </div>
    </div>
  );
}
```


### NEW FILE: `src/components/customers/customer-table.tsx`

Responsive customer table with real aggregate values and row actions.

File: src/components/customers/customer-table.tsx

```tsx
"use client";

import { MoreVertical, Pencil, UserRoundSearch } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { CustomerAvatar, CustomerStatusBadge, BalanceBadge, formatDate, formatMoney, EmptyCustomers } from "@/components/customers/customer-ui";
import type { CustomerListItem } from "@/types/customer";

export function CustomerTable({ customers }: { customers: CustomerListItem[] }) {
  const [open, setOpen] = useState<string | null>(null);
  if (!customers.length) return <EmptyCustomers />;

  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[920px] border-collapse text-left">
        <thead>
          <tr className="border-b border-slate-200 bg-slate-50/70 text-[10px] uppercase tracking-wide text-slate-400 dark:border-slate-800 dark:bg-slate-950/30">
            <th className="px-4 py-3 font-medium">Customer</th><th className="px-3 py-3 font-medium">Mobile</th><th className="px-3 py-3 font-medium">Email</th><th className="px-3 py-3 font-medium">Total Purchases</th><th className="px-3 py-3 font-medium">Outstanding</th><th className="px-3 py-3 font-medium">Last Purchase</th><th className="px-3 py-3 font-medium">Status</th><th className="px-3 py-3 text-right font-medium">Actions</th>
          </tr>
        </thead>
        <tbody>
          {customers.map((customer) => (
            <tr key={customer.id} className="border-b border-slate-100 text-[11px] transition hover:bg-slate-50 dark:border-slate-800/80 dark:hover:bg-slate-800/40">
              <td className="px-4 py-2.5"><Link href={`/customers/${customer.id}`} className="flex items-center gap-2.5"><CustomerAvatar name={customer.name} /><span><span className="font-semibold text-slate-800 dark:text-slate-100">{customer.name}</span>{Number(customer.credit_limit) > 0 && <span className="ml-1 rounded bg-violet-50 px-1 py-0.5 text-[8px] font-bold text-violet-600 dark:bg-violet-500/10">VIP</span>}</span></Link></td>
              <td className="px-3 py-2.5 text-slate-500">{customer.mobile || "—"}</td>
              <td className="max-w-[200px] truncate px-3 py-2.5 text-slate-500">{customer.email || "—"}</td>
              <td className="px-3 py-2.5 font-medium">{formatMoney(customer.total_purchases)}</td>
              <td className="px-3 py-2.5"><div className="font-medium text-rose-600 dark:text-rose-400">{formatMoney(customer.outstanding)}</div><div className="mt-0.5"><BalanceBadge value={customer.outstanding} /></div></td>
              <td className="px-3 py-2.5 text-slate-500">{formatDate(customer.last_purchase)}</td>
              <td className="px-3 py-2.5"><CustomerStatusBadge active={customer.is_active} /></td>
              <td className="relative px-3 py-2.5 text-right"><button type="button" onClick={() => setOpen(open === customer.id ? null : customer.id)} className="grid size-7 place-items-center rounded-md border border-slate-200 text-slate-400 hover:text-slate-700 dark:border-slate-700"><MoreVertical className="size-3.5" /></button>{open === customer.id && <div className="absolute right-3 top-9 z-20 w-36 rounded-lg border border-slate-200 bg-white p-1 text-left shadow-lg dark:border-slate-700 dark:bg-slate-900"><Link href={`/customers/${customer.id}`} className="flex items-center gap-2 rounded px-2 py-2 text-xs hover:bg-slate-50 dark:hover:bg-slate-800"><UserRoundSearch className="size-3.5" />View profile</Link><Link href={`/customers?edit=${customer.id}`} className="flex items-center gap-2 rounded px-2 py-2 text-xs hover:bg-slate-50 dark:hover:bg-slate-800"><Pencil className="size-3.5" />Edit customer</Link></div>}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
```


### NEW FILE: `src/components/customers/customer-pagination.tsx`

Database-page navigation and record range display.

File: src/components/customers/customer-pagination.tsx

```tsx
import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";

export function CustomerPagination({ page, totalPages, count, pageSize, params }: { page: number; totalPages: number; count: number; pageSize: number; params: Record<string, string | undefined> }) {
  const href = (target: number) => {
    const next = new URLSearchParams();
    Object.entries(params).forEach(([key, value]) => { if (value && key !== "page" && key !== "drawer" && key !== "edit") next.set(key, value); });
    next.set("page", String(target));
    return `/customers?${next.toString()}`;
  };
  const start = count === 0 ? 0 : (page - 1) * pageSize + 1;
  const end = Math.min(page * pageSize, count);
  return (
    <div className="flex flex-col gap-3 border-t border-slate-200 px-4 py-3 text-[10px] text-slate-500 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800">
      <span>Showing {start} to {end} of {count.toLocaleString("en-IN")} customers</span>
      <div className="flex items-center gap-1"><Link aria-disabled={page <= 1} href={page <= 1 ? href(1) : href(page - 1)} className="grid size-7 place-items-center rounded border border-slate-200 aria-disabled:pointer-events-none aria-disabled:opacity-40 dark:border-slate-700"><ChevronLeft className="size-3.5" /></Link><span className="grid size-7 place-items-center rounded bg-indigo-600 font-semibold text-white">{page}</span><span className="px-1 text-slate-400">of {totalPages}</span><Link aria-disabled={page >= totalPages} href={page >= totalPages ? href(totalPages) : href(page + 1)} className="grid size-7 place-items-center rounded border border-slate-200 aria-disabled:pointer-events-none aria-disabled:opacity-40 dark:border-slate-700"><ChevronRight className="size-3.5" /></Link></div>
    </div>
  );
}
```


### NEW FILE: `src/components/customers/customer-form-drawer.tsx`

Reusable Add/Edit drawer with inline validation, duplicate warnings and toasts.

File: src/components/customers/customer-form-drawer.tsx

```tsx
"use client";

import { X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { Button, Field, Input, Select, Textarea } from "@/components/ui/primitives";
import { useBillnivo } from "@/providers/billnivo-provider";
import { createCustomerAction, updateCustomerAction } from "@/services/customers/mutations";
import type { CustomerFormValues, CustomerRecord } from "@/types/customer";

const emptyValues: CustomerFormValues = {
  name: "",
  mobile: "",
  email: "",
  gst_number: "",
  tax_number: "",
  address: "",
  opening_balance: "0.00",
  credit_limit: "0.00",
  notes: "",
  is_active: true,
};

function fromCustomer(customer?: CustomerRecord | null): CustomerFormValues {
  if (!customer) return emptyValues;
  return {
    name: customer.name,
    mobile: customer.mobile ?? "",
    email: customer.email ?? "",
    gst_number: customer.gst_number ?? "",
    tax_number: customer.tax_number ?? "",
    address: customer.address ?? "",
    opening_balance: String(customer.opening_balance ?? "0.00"),
    credit_limit: String(customer.credit_limit ?? "0.00"),
    notes: customer.notes ?? "",
    is_active: customer.is_active,
  };
}

export function CustomerFormDrawer({ open, customer, closeHref = "/customers" }: { open: boolean; customer?: CustomerRecord | null; closeHref?: string }) {
  const router = useRouter();
  const { addToast } = useBillnivo();
  const initial = useMemo(() => fromCustomer(customer), [customer]);
  const [values, setValues] = useState<CustomerFormValues>(initial);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState("");
  const [pending, startTransition] = useTransition();

  if (!open) return null;

  const set = (key: keyof CustomerFormValues, value: string | boolean) => {
    setValues((current) => ({ ...current, [key]: value }));
    setFieldErrors((current) => ({ ...current, [key]: "" }));
  };

  function close() { router.push(closeHref); }

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError("");
    startTransition(async () => {
      const result = customer ? await updateCustomerAction(customer.id, values) : await createCustomerAction(values);
      if (!result.ok) {
        setFormError(result.message);
        setFieldErrors((result.fieldErrors ?? {}) as Record<string, string>);
        return;
      }
      addToast(result.message, "success");
      router.push(customer ? `/customers/${customer.id}` : "/customers");
      router.refresh();
    });
  }

  return (
    <div className="fixed inset-0 z-[70] bg-slate-950/35 backdrop-blur-[1px]" onMouseDown={(event) => { if (event.target === event.currentTarget && !pending) close(); }}>
      <aside className="ml-auto flex h-full w-full max-w-[500px] flex-col border-l border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-[#0b1c29]">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800"><div><h2 className="text-sm font-semibold">{customer ? "Edit Customer" : "Add Customer"}</h2><p className="mt-0.5 text-[10px] text-slate-400">Manage contact, tax and credit details.</p></div><button type="button" onClick={close} disabled={pending} className="grid size-8 place-items-center rounded-md hover:bg-slate-100 dark:hover:bg-slate-800" aria-label="Close"><X className="size-4" /></button></div>
        <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
          <div className="flex-1 space-y-4 overflow-y-auto p-5">
            {formError && <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">{formError}</div>}
            <Field label="Name" required error={fieldErrors.name}><Input value={values.name} onChange={(e) => set("name", e.target.value)} placeholder="Customer or business name" /></Field>
            <div className="grid gap-4 sm:grid-cols-2"><Field label="Mobile" error={fieldErrors.mobile}><Input value={values.mobile} onChange={(e) => set("mobile", e.target.value)} placeholder="+91 98765 43210" /></Field><Field label="Email" error={fieldErrors.email}><Input type="email" value={values.email} onChange={(e) => set("email", e.target.value)} placeholder="customer@example.com" /></Field></div>
            <div className="grid gap-4 sm:grid-cols-2"><Field label="GST Number" error={fieldErrors.gst_number}><Input value={values.gst_number} onChange={(e) => set("gst_number", e.target.value)} placeholder="27ABCDE1234F1Z5" /></Field><Field label="Tax Number" error={fieldErrors.tax_number}><Input value={values.tax_number} onChange={(e) => set("tax_number", e.target.value)} placeholder="Optional" /></Field></div>
            <Field label="Address" error={fieldErrors.address}><Textarea value={values.address} onChange={(e) => set("address", e.target.value)} placeholder="Billing address" className="min-h-24" /></Field>
            <div className="grid gap-4 sm:grid-cols-2"><Field label="Opening Balance (₹)" error={fieldErrors.opening_balance} hint="Existing amount owed before Billnivo."><Input inputMode="decimal" value={values.opening_balance} onChange={(e) => set("opening_balance", e.target.value)} /></Field><Field label="Credit Limit (₹)" error={fieldErrors.credit_limit}><Input inputMode="decimal" value={values.credit_limit} onChange={(e) => set("credit_limit", e.target.value)} /></Field></div>
            <Field label="Status"><Select value={values.is_active ? "active" : "inactive"} onChange={(e) => set("is_active", e.target.value === "active")}><option value="active">Active</option><option value="inactive">Inactive</option></Select></Field>
            <Field label="Notes" error={fieldErrors.notes}><Textarea value={values.notes} onChange={(e) => set("notes", e.target.value)} placeholder="Preferences, delivery instructions, internal notes..." className="min-h-24" /></Field>
          </div>
          <div className="grid grid-cols-2 gap-2 border-t border-slate-200 p-4 dark:border-slate-800"><Button type="button" variant="secondary" onClick={close} disabled={pending}>Cancel</Button><Button type="submit" loading={pending}>{customer ? "Update Customer" : "Save Customer"}</Button></div>
        </form>
      </aside>
    </div>
  );
}
```


### NEW FILE: `src/components/customers/customer-profile-actions.tsx`

Profile quick actions including receive payment, WhatsApp, edit and archive/restore.

File: src/components/customers/customer-profile-actions.tsx

```tsx
"use client";

import { Archive, FilePlus2, MessageCircle, Pencil, RotateCcw, WalletCards } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/primitives";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { useBillnivo } from "@/providers/billnivo-provider";
import { archiveCustomerAction, restoreCustomerAction } from "@/services/customers/mutations";

export function CustomerProfileActions({ customerId, customerName, mobile, active }: { customerId: string; customerName: string; mobile: string | null; active: boolean }) {
  const router = useRouter();
  const { addToast } = useBillnivo();
  const [confirm, setConfirm] = useState(false);
  const [pending, startTransition] = useTransition();
  const whatsapp = mobile ? `https://wa.me/${mobile.replace(/\D/g, "")}` : null;

  function archiveOrRestore() {
    startTransition(async () => {
      const result = active ? await archiveCustomerAction(customerId) : await restoreCustomerAction(customerId);
      if (!result.ok) { addToast(result.message, "error"); return; }
      addToast(result.message, "success");
      setConfirm(false);
      router.refresh();
    });
  }

  return (
    <>
      <div className="flex flex-wrap gap-2">
        <a href={`/sales/pos?customerId=${customerId}`} className="inline-flex h-8 items-center gap-1.5 rounded-md bg-gradient-to-r from-indigo-600 to-violet-600 px-3 text-[10px] font-medium text-white"><FilePlus2 className="size-3.5" />New Invoice</a>
        <a href={`/customers/${customerId}?receive=1`} className="inline-flex h-8 items-center gap-1.5 rounded-md bg-emerald-600 px-3 text-[10px] font-medium text-white hover:bg-emerald-700"><WalletCards className="size-3.5" />Receive Payment</a>
        {whatsapp ? <a href={whatsapp} target="_blank" rel="noreferrer" className="inline-flex h-8 items-center gap-1.5 rounded-md bg-green-600 px-3 text-[10px] font-medium text-white hover:bg-green-700"><MessageCircle className="size-3.5" />WhatsApp</a> : <Button size="sm" variant="secondary" disabled><MessageCircle className="size-3.5" />WhatsApp</Button>}
        <a href={`/customers/${customerId}?edit=1`} className="inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 text-[10px] font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"><Pencil className="size-3.5" />Edit Customer</a>
        <Button size="sm" variant={active ? "danger" : "secondary"} onClick={() => active ? setConfirm(true) : archiveOrRestore()} loading={!active && pending}>{active ? <Archive className="size-3.5" /> : <RotateCcw className="size-3.5" />}{active ? "Archive" : "Restore"}</Button>
      </div>
      <ConfirmDialog open={confirm} title="Archive this customer?" description={`Existing invoices and payment history for ${customerName} will be preserved. The customer will no longer appear as active.`} confirmLabel="Archive Customer" loading={pending} onClose={() => setConfirm(false)} onConfirm={archiveOrRestore} />
    </>
  );
}
```


### NEW FILE: `src/components/customers/receive-payment-drawer.tsx`

Receive-payment drawer backed by an atomic PostgreSQL RPC.

File: src/components/customers/receive-payment-drawer.tsx

```tsx
"use client";

import { CalendarDays, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { Button, Field, Input, Select, Textarea } from "@/components/ui/primitives";
import { formatMoney } from "@/components/customers/customer-ui";
import { useBillnivo } from "@/providers/billnivo-provider";
import { receiveCustomerPaymentAction } from "@/services/customers/mutations";
import type { CustomerInvoice, ReceivePaymentValues } from "@/types/customer";

export function ReceivePaymentDrawer({ open, customerId, outstanding, invoices }: { open: boolean; customerId: string; outstanding: string; invoices: CustomerInvoice[] }) {
  const router = useRouter();
  const { addToast } = useBillnivo();
  const dueInvoices = useMemo(() => invoices.filter((invoice) => invoice.status !== "cancelled" && Number(invoice.due_amount) > 0), [invoices]);
  const [values, setValues] = useState<ReceivePaymentValues>({ customerId, invoiceId: "", amount: "", paymentDate: new Date().toISOString().slice(0, 10), paymentMethod: "upi", referenceNumber: "", notes: "" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState("");
  const [pending, startTransition] = useTransition();
  if (!open) return null;

  const close = () => router.push(`/customers/${customerId}`);
  const set = (key: keyof ReceivePaymentValues, value: string) => { setValues((current) => ({ ...current, [key]: value })); setErrors((current) => ({ ...current, [key]: "" })); };

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError("");
    startTransition(async () => {
      const result = await receiveCustomerPaymentAction(values);
      if (!result.ok) { setFormError(result.message); setErrors((result.fieldErrors ?? {}) as Record<string, string>); return; }
      addToast(result.message, "success");
      close();
      router.refresh();
    });
  }

  return (
    <div className="fixed inset-0 z-[75] bg-slate-950/35 backdrop-blur-[1px]">
      <aside className="ml-auto flex h-full w-full max-w-[430px] flex-col border-l border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-[#0b1c29]">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800"><div><h2 className="text-sm font-semibold">Receive Payment</h2><p className="mt-0.5 text-[10px] text-slate-400">Outstanding {formatMoney(outstanding)}</p></div><button onClick={close} className="grid size-8 place-items-center rounded-md hover:bg-slate-100 dark:hover:bg-slate-800"><X className="size-4" /></button></div>
        <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
          <div className="flex-1 space-y-4 overflow-y-auto p-5">
            {formError && <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">{formError}</div>}
            <Field label="Apply to Invoice" hint="Leave as customer balance payment to reduce the oldest outstanding balance."><Select value={values.invoiceId} onChange={(e) => { set("invoiceId", e.target.value); const invoice = dueInvoices.find((item) => item.id === e.target.value); if (invoice) set("amount", invoice.due_amount); }}><option value="">Customer balance / unallocated</option>{dueInvoices.map((invoice) => <option key={invoice.id} value={invoice.id}>{invoice.invoice_number} — due {formatMoney(invoice.due_amount)}</option>)}</Select></Field>
            <Field label="Amount (₹)" required error={errors.amount}><Input inputMode="decimal" value={values.amount} onChange={(e) => set("amount", e.target.value)} placeholder="0.00" /></Field>
            <Field label="Payment Date" required error={errors.paymentDate}><div className="relative"><Input type="date" value={values.paymentDate} onChange={(e) => set("paymentDate", e.target.value)} /><CalendarDays className="pointer-events-none absolute right-3 top-1/2 size-3.5 -translate-y-1/2 text-slate-400" /></div></Field>
            <Field label="Payment Method" required error={errors.paymentMethod}><Select value={values.paymentMethod} onChange={(e) => set("paymentMethod", e.target.value)}><option value="cash">Cash</option><option value="upi">UPI</option><option value="card">Card</option><option value="bank">Bank</option><option value="wallet">Wallet</option><option value="credit">Credit Adjustment</option></Select></Field>
            <Field label="Reference / UTR No." error={errors.referenceNumber}><Input value={values.referenceNumber} onChange={(e) => set("referenceNumber", e.target.value)} placeholder="Optional reference" /></Field>
            <Field label="Notes" error={errors.notes}><Textarea value={values.notes} onChange={(e) => set("notes", e.target.value)} placeholder="Payment notes" /></Field>
          </div>
          <div className="grid grid-cols-2 gap-2 border-t border-slate-200 p-4 dark:border-slate-800"><Button type="button" variant="secondary" onClick={close} disabled={pending}>Cancel</Button><Button type="submit" loading={pending}>Record Payment</Button></div>
        </form>
      </aside>
    </div>
  );
}
```


### NEW FILE: `src/components/customers/customer-history.tsx`

Invoice, payment and derived running-ledger tables.

File: src/components/customers/customer-history.tsx

```tsx
import Link from "next/link";
import { FileText, WalletCards } from "lucide-react";
import { CustomerStatusBadge, formatDate, formatMoney } from "@/components/customers/customer-ui";
import type { CustomerInvoice, CustomerLedgerEntry, CustomerPayment } from "@/types/customer";

export function CustomerInvoicesTable({ invoices }: { invoices: CustomerInvoice[] }) {
  if (!invoices.length) return <HistoryEmpty icon={<FileText className="size-5" />} title="No invoices found" text="Invoices created for this customer will appear here." />;
  return (
    <div className="overflow-x-auto"><table className="w-full min-w-[700px] text-left text-[11px]"><thead><tr className="border-b border-slate-200 bg-slate-50/70 text-[10px] uppercase text-slate-400 dark:border-slate-800 dark:bg-slate-950/30"><th className="px-4 py-3 font-medium">Date</th><th className="px-3 py-3 font-medium">Invoice</th><th className="px-3 py-3 font-medium">Total</th><th className="px-3 py-3 font-medium">Paid</th><th className="px-3 py-3 font-medium">Outstanding</th><th className="px-3 py-3 font-medium">Payment</th></tr></thead><tbody>{invoices.map((invoice) => <tr key={invoice.id} className="border-b border-slate-100 dark:border-slate-800/80"><td className="px-4 py-3 text-slate-500">{formatDate(invoice.invoice_date)}</td><td className="px-3 py-3 font-medium">{invoice.invoice_number}</td><td className="px-3 py-3">{formatMoney(invoice.total_amount)}</td><td className="px-3 py-3 text-emerald-600">{formatMoney(invoice.paid_amount)}</td><td className="px-3 py-3 text-rose-600">{formatMoney(invoice.due_amount)}</td><td className="px-3 py-3 capitalize">{invoice.payment_status}</td></tr>)}</tbody></table></div>
  );
}

export function CustomerPaymentsTable({ payments }: { payments: CustomerPayment[] }) {
  if (!payments.length) return <HistoryEmpty icon={<WalletCards className="size-5" />} title="No payments found" text="Customer payments will appear here after they are recorded." />;
  return (
    <div className="overflow-x-auto"><table className="w-full min-w-[760px] text-left text-[11px]"><thead><tr className="border-b border-slate-200 bg-slate-50/70 text-[10px] uppercase text-slate-400 dark:border-slate-800 dark:bg-slate-950/30"><th className="px-4 py-3 font-medium">Date</th><th className="px-3 py-3 font-medium">Payment</th><th className="px-3 py-3 font-medium">Invoice</th><th className="px-3 py-3 font-medium">Method</th><th className="px-3 py-3 font-medium">Reference</th><th className="px-3 py-3 font-medium">Amount</th><th className="px-3 py-3 font-medium">Status</th></tr></thead><tbody>{payments.map((payment) => <tr key={payment.id} className="border-b border-slate-100 dark:border-slate-800/80"><td className="px-4 py-3 text-slate-500">{formatDate(payment.payment_date)}</td><td className="px-3 py-3 font-medium">{payment.payment_number || "Payment"}</td><td className="px-3 py-3">{payment.invoice?.invoice_number ?? "—"}</td><td className="px-3 py-3 capitalize">{payment.payment_method}</td><td className="px-3 py-3 text-slate-500">{payment.reference_number || "—"}</td><td className="px-3 py-3 font-medium text-emerald-600">{formatMoney(payment.amount)}</td><td className="px-3 py-3 capitalize">{payment.status}</td></tr>)}</tbody></table></div>
  );
}

export function CustomerLedgerTable({ entries }: { entries: CustomerLedgerEntry[] }) {
  if (!entries.length) return <HistoryEmpty icon={<FileText className="size-5" />} title="No ledger activity" text="Opening balance, invoices and payments will appear here." />;
  return (
    <div className="overflow-x-auto"><table className="w-full min-w-[720px] text-left text-[11px]"><thead><tr className="border-b border-slate-200 bg-slate-50/70 text-[10px] uppercase text-slate-400 dark:border-slate-800 dark:bg-slate-950/30"><th className="px-4 py-3 font-medium">Date</th><th className="px-3 py-3 font-medium">Transaction</th><th className="px-3 py-3 font-medium">Reference</th><th className="px-3 py-3 text-right font-medium">Debit (₹)</th><th className="px-3 py-3 text-right font-medium">Credit (₹)</th><th className="px-4 py-3 text-right font-medium">Balance (₹)</th></tr></thead><tbody>{entries.map((entry, index) => <tr key={`${entry.source_id ?? "opening"}-${index}`} className="border-b border-slate-100 dark:border-slate-800/80"><td className="px-4 py-3 text-slate-500">{formatDate(entry.entry_date)}</td><td className="px-3 py-3 font-medium">{entry.transaction}</td><td className="px-3 py-3 text-slate-500">{entry.reference || "—"}</td><td className="px-3 py-3 text-right">{Number(entry.debit) ? formatMoney(entry.debit) : "—"}</td><td className="px-3 py-3 text-right text-emerald-600">{Number(entry.credit) ? formatMoney(entry.credit) : "—"}</td><td className="px-4 py-3 text-right font-semibold">{formatMoney(entry.balance)}</td></tr>)}</tbody></table></div>
  );
}

function HistoryEmpty({ icon, title, text }: { icon: React.ReactNode; title: string; text: string }) {
  return <div className="grid min-h-56 place-items-center p-8 text-center"><div><div className="mx-auto grid size-10 place-items-center rounded-full bg-slate-100 text-slate-400 dark:bg-slate-800">{icon}</div><h3 className="mt-3 text-sm font-semibold">{title}</h3><p className="mt-1 text-xs text-slate-500">{text}</p></div></div>;
}
```


### NEW FILE: `src/app/customers/page.tsx`

Customer dashboard/list page matching the supplied Billnivo UI.

File: src/app/customers/page.tsx

```tsx
import { CircleDollarSign, Download, Plus, UserCheck, UserPlus, UsersRound } from "lucide-react";
import Link from "next/link";
import { Card } from "@/components/ui/primitives";
import { CustomerFilters } from "@/components/customers/customer-filters";
import { CustomerFormDrawer } from "@/components/customers/customer-form-drawer";
import { CustomerPagination } from "@/components/customers/customer-pagination";
import { CustomerTable } from "@/components/customers/customer-table";
import { formatMoney } from "@/components/customers/customer-ui";
import { getCustomer, getCustomerList, getCustomerStats } from "@/services/customers/queries";
import type { CustomerSort, CustomerStatusFilter } from "@/types/customer";

interface Props {
  searchParams: Promise<{ query?: string; status?: string; sort?: string; page?: string; pageSize?: string; drawer?: string; edit?: string }>;
}

export default async function CustomersPage({ searchParams }: Props) {
  const params = await searchParams;
  const page = Number(params.page || 1);
  const pageSize = Number(params.pageSize || 20);
  const [list, stats, editCustomer] = await Promise.all([
    getCustomerList({ query: params.query, status: (params.status ?? "all") as CustomerStatusFilter, sort: (params.sort ?? "name_asc") as CustomerSort, page, pageSize }),
    getCustomerStats(),
    params.edit ? getCustomer(params.edit) : Promise.resolve(null),
  ]);

  const cards = [
    { label: "Total Customers", value: stats.total_customers.toLocaleString("en-IN"), note: "All time", icon: UsersRound, tone: "text-indigo-600 bg-indigo-50 dark:bg-indigo-500/10 dark:text-indigo-400" },
    { label: "Active Customers", value: stats.active_customers.toLocaleString("en-IN"), note: "Currently active", icon: UserCheck, tone: "text-emerald-600 bg-emerald-50 dark:bg-emerald-500/10 dark:text-emerald-400" },
    { label: "Total Receivable", value: formatMoney(stats.total_receivable), note: "From all customers", icon: CircleDollarSign, tone: "text-orange-600 bg-orange-50 dark:bg-orange-500/10 dark:text-orange-400" },
    { label: "New Customers This Month", value: stats.new_this_month.toLocaleString("en-IN"), note: "Joined this month", icon: UserPlus, tone: "text-rose-600 bg-rose-50 dark:bg-rose-500/10 dark:text-rose-400" },
  ];

  return (
    <div className="mx-auto w-full max-w-[1540px] px-4 py-5 sm:px-6 lg:px-7">
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between"><div><div className="mb-2 text-[10px] text-slate-400">Home <span className="mx-1">›</span> Customers</div><h1 className="text-lg font-semibold tracking-tight">Customers</h1><p className="mt-0.5 text-[10px] text-slate-500">Manage customers, balances and purchase history.</p></div><Link href="/customers?drawer=add" className="inline-flex h-9 items-center justify-center gap-2 rounded-md bg-gradient-to-r from-indigo-600 to-violet-600 px-4 text-xs font-medium text-white shadow-sm"><Plus className="size-3.5" />Add Customer</Link></div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{cards.map(({ label, value, note, icon: Icon, tone }) => <Card key={label} className="flex min-h-[88px] items-center gap-3 p-4"><span className={`grid size-9 place-items-center rounded-full ${tone}`}><Icon className="size-4" /></span><div><p className="text-[10px] text-slate-500">{label}</p><p className="mt-0.5 text-base font-semibold">{value}</p><p className="text-[9px] text-slate-400">{note}</p></div></Card>)}</div>
      <Card className="mt-4 overflow-visible"><div className="flex flex-col gap-3 border-b border-slate-200 p-3 md:flex-row md:items-center md:justify-between dark:border-slate-800"><CustomerFilters /><a href={`/customers/export?${new URLSearchParams(Object.entries(params).filter(([key, value]) => Boolean(value) && ["query", "status", "sort"].includes(key)) as [string, string][]).toString()}`} className="inline-flex h-9 items-center justify-center gap-2 rounded-md border border-slate-200 px-3 text-[10px] font-medium text-slate-600 dark:border-slate-700 dark:text-slate-300"><Download className="size-3.5" />Export</a></div><CustomerTable customers={list.customers} /><CustomerPagination page={list.page} totalPages={list.totalPages} count={list.count} pageSize={list.pageSize} params={params} /></Card>
      <CustomerFormDrawer open={params.drawer === "add" || Boolean(params.edit)} customer={editCustomer} />
    </div>
  );
}
```


### NEW FILE: `src/app/customers/loading.tsx`

Customer-list loading skeleton.

File: src/app/customers/loading.tsx

```tsx
import { Skeleton } from "@/components/ui/primitives";

export default function Loading() {
  return <div className="mx-auto w-full max-w-[1540px] px-4 py-5 sm:px-6 lg:px-7"><Skeleton className="h-12 w-52" /><div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-[88px] rounded-xl" />)}</div><Skeleton className="mt-4 h-[520px] rounded-xl" /></div>;
}
```


### NEW FILE: `src/app/customers/error.tsx`

Customer-list recoverable error state.

File: src/app/customers/error.tsx

```tsx
"use client";

import { AlertTriangle, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/primitives";

export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <div className="grid min-h-[70vh] place-items-center p-6 text-center"><div><div className="mx-auto grid size-12 place-items-center rounded-full bg-rose-50 text-rose-600 dark:bg-rose-500/10"><AlertTriangle className="size-5" /></div><h2 className="mt-4 text-base font-semibold">Unable to load customers</h2><p className="mt-1 text-xs text-slate-500">Something went wrong. Please try again.</p><Button className="mt-4" onClick={reset}><RotateCcw className="size-4" />Try again</Button></div></div>;
}
```


### NEW FILE: `src/app/customers/export/route.ts`

Authenticated CSV export using the same database filters.

File: src/app/customers/export/route.ts

```ts
import { NextRequest } from "next/server";
import { getCustomerExportRows } from "@/services/customers/queries";
import type { CustomerSort, CustomerStatusFilter } from "@/types/customer";

function csvCell(value: unknown) {
  const text = String(value ?? "");
  return `"${text.replaceAll('"', '""')}"`;
}

export async function GET(request: NextRequest) {
  const search = request.nextUrl.searchParams;
  const customers = await getCustomerExportRows({
    query: search.get("query") ?? undefined,
    status: (search.get("status") ?? "all") as CustomerStatusFilter,
    sort: (search.get("sort") ?? "name_asc") as CustomerSort,
  });

  const rows = [
    ["Customer", "Mobile", "Email", "Total Purchases", "Total Paid", "Outstanding", "Last Purchase", "Status"],
    ...customers.map((customer) => [customer.name, customer.mobile, customer.email, customer.total_purchases, customer.total_paid, customer.outstanding, customer.last_purchase, customer.is_active ? "Active" : "Inactive"]),
  ];

  const body = rows.map((row) => row.map(csvCell).join(",")).join("\r\n");
  return new Response(body, {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="billnivo-customers-${new Date().toISOString().slice(0, 10)}.csv"`,
    },
  });
}
```


### NEW FILE: `src/app/customers/[id]/page.tsx`

Customer profile with overview, invoices, payments and ledger tabs.

File: src/app/customers/[id]/page.tsx

```tsx
import { CreditCard, FileText, Mail, MapPin, NotebookText, Phone, ReceiptText, UserRoundCheck, WalletCards } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Card } from "@/components/ui/primitives";
import { CustomerAvatar, CustomerStatusBadge, formatDate, formatMoney } from "@/components/customers/customer-ui";
import { CustomerFormDrawer } from "@/components/customers/customer-form-drawer";
import { CustomerInvoicesTable, CustomerLedgerTable, CustomerPaymentsTable } from "@/components/customers/customer-history";
import { CustomerProfileActions } from "@/components/customers/customer-profile-actions";
import { ReceivePaymentDrawer } from "@/components/customers/receive-payment-drawer";
import { getCustomerInvoices, getCustomerLedger, getCustomerPayments, getCustomerProfile } from "@/services/customers/queries";

interface Props { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string; edit?: string; receive?: string }> }

export default async function CustomerProfilePage({ params, searchParams }: Props) {
  const { id } = await params;
  const query = await searchParams;
  const tab = ["overview", "invoices", "payments", "ledger"].includes(query.tab ?? "") ? query.tab! : "overview";
  const [customer, invoices, payments, ledger] = await Promise.all([
    getCustomerProfile(id), getCustomerInvoices(id), getCustomerPayments(id), getCustomerLedger(id),
  ]);
  if (!customer) notFound();

  const tabs = [{ key: "overview", label: "Overview" }, { key: "invoices", label: `Invoices ${customer.invoice_count}` }, { key: "payments", label: `Payments ${payments.length}` }, { key: "ledger", label: "Ledger" }];
  const recentInvoices = invoices.slice(0, 5);
  const recentPayments = payments.slice(0, 5);

  return (
    <div className="mx-auto w-full max-w-[1540px] px-4 py-5 sm:px-6 lg:px-7">
      <div className="mb-3 text-[10px] text-slate-400">Home <span className="mx-1">›</span> Customers <span className="mx-1">›</span> {customer.name}</div>
      <div className="flex flex-col gap-4 xl:flex-row xl:items-start xl:justify-between">
        <div className="flex items-center gap-3"><CustomerAvatar name={customer.name} className="size-12 text-sm" /><div><div className="flex items-center gap-2"><h1 className="text-lg font-semibold">{customer.name}</h1><CustomerStatusBadge active={customer.is_active} /></div><div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-[10px] text-slate-500">{customer.mobile && <span className="flex items-center gap-1"><Phone className="size-3" />{customer.mobile}</span>}{customer.email && <span className="flex items-center gap-1"><Mail className="size-3" />{customer.email}</span>}</div></div></div>
        <div className="flex flex-col gap-2 xl:items-end"><div className="rounded-lg border border-slate-200 bg-white px-5 py-2.5 text-center dark:border-slate-800 dark:bg-slate-900/70"><p className="text-[9px] text-slate-400">Outstanding Balance</p><p className="mt-0.5 text-base font-bold text-rose-600">{formatMoney(customer.outstanding)}</p><p className="text-[8px] text-slate-400">On Credit</p></div><CustomerProfileActions customerId={customer.id} customerName={customer.name} mobile={customer.mobile} active={customer.is_active} /></div>
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{[
        ["Total Purchases", formatMoney(customer.total_purchases), `Across ${customer.invoice_count} invoices`, ReceiptText, "text-indigo-600 bg-indigo-50 dark:bg-indigo-500/10"],
        ["Total Paid", formatMoney(customer.total_paid), "Received payments", WalletCards, "text-emerald-600 bg-emerald-50 dark:bg-emerald-500/10"],
        ["Outstanding", formatMoney(customer.outstanding), "Customer receivable", CreditCard, "text-rose-600 bg-rose-50 dark:bg-rose-500/10"],
        ["Invoices", String(customer.invoice_count), "Total invoices", FileText, "text-violet-600 bg-violet-50 dark:bg-violet-500/10"],
      ].map(([label, value, note, Icon, tone]) => <Card key={String(label)} className="flex items-center gap-3 p-4"><span className={`grid size-9 place-items-center rounded-full ${tone}`}><Icon className="size-4" /></span><div><p className="text-[10px] text-slate-500">{label}</p><p className="mt-0.5 text-base font-semibold">{value}</p><p className="text-[9px] text-slate-400">{note}</p></div></Card>)}</div>

      <div className="mt-4 flex gap-1 overflow-x-auto border-b border-slate-200 dark:border-slate-800">{tabs.map((item) => <Link key={item.key} href={`/customers/${id}?tab=${item.key}`} className={`whitespace-nowrap border-b-2 px-4 py-2.5 text-[10px] font-medium ${tab === item.key ? "border-indigo-600 text-indigo-600 dark:text-indigo-400" : "border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"}`}>{item.label}</Link>)}</div>

      {tab === "overview" && <div className="mt-4 grid gap-4 xl:grid-cols-[280px_1fr]">
        <Card className="p-4"><h2 className="text-xs font-semibold">Customer Information</h2><div className="mt-4 space-y-3 text-[10px]"><Info label="Full Name" value={customer.name} /><Info label="Mobile" value={customer.mobile || "—"} /><Info label="Email" value={customer.email || "—"} /><Info label="GST / Tax Number" value={[customer.gst_number, customer.tax_number].filter(Boolean).join(" / ") || "—"} /><Info label="Address" value={customer.address || "—"} icon={<MapPin className="size-3" />} /><Info label="Customer Since" value={formatDate(customer.created_at)} /><Info label="Credit Limit" value={formatMoney(customer.credit_limit)} /><Info label="Opening Balance" value={formatMoney(customer.opening_balance)} /></div></Card>
        <div className="grid gap-4 lg:grid-cols-2"><Card className="p-4"><div className="flex items-center gap-2"><NotebookText className="size-4 text-indigo-500" /><h2 className="text-xs font-semibold">Notes</h2></div><p className="mt-3 min-h-16 text-[10px] leading-5 text-slate-500">{customer.notes || "No customer notes."}</p><p className="mt-3 text-[9px] text-slate-400">Last updated {formatDate(customer.updated_at)}</p></Card><Card className="overflow-hidden"><div className="border-b border-slate-200 px-4 py-3 text-xs font-semibold dark:border-slate-800">Recent Activity</div><div className="divide-y divide-slate-100 dark:divide-slate-800">{[...recentPayments.map((p) => ({ date: p.payment_date, label: "Payment received", amount: p.amount, type: "payment" })), ...recentInvoices.map((i) => ({ date: i.invoice_date, label: `Invoice ${i.invoice_number}`, amount: i.total_amount, type: "invoice" }))].sort((a,b)=>+new Date(b.date)-+new Date(a.date)).slice(0,6).map((entry, idx) => <div key={`${entry.label}-${idx}`} className="flex items-center justify-between px-4 py-3 text-[10px]"><span><span className={`mr-2 inline-block size-1.5 rounded-full ${entry.type === "payment" ? "bg-emerald-500" : "bg-indigo-500"}`} />{entry.label}<span className="ml-2 text-slate-400">{formatDate(entry.date)}</span></span><strong>{formatMoney(entry.amount)}</strong></div>)}</div></Card></div>
      </div>}
      {tab === "invoices" && <Card className="mt-4 overflow-hidden"><CustomerInvoicesTable invoices={invoices} /></Card>}
      {tab === "payments" && <Card className="mt-4 overflow-hidden"><CustomerPaymentsTable payments={payments} /></Card>}
      {tab === "ledger" && <Card className="mt-4 overflow-hidden"><CustomerLedgerTable entries={ledger} /></Card>}

      <CustomerFormDrawer open={query.edit === "1"} customer={customer} closeHref={`/customers/${id}`} />
      <ReceivePaymentDrawer open={query.receive === "1"} customerId={customer.id} outstanding={customer.outstanding} invoices={invoices} />
    </div>
  );
}

function Info({ label, value, icon }: { label: string; value: string; icon?: React.ReactNode }) {
  return <div><p className="text-[9px] text-slate-400">{label}</p><p className="mt-0.5 flex items-start gap-1 font-medium text-slate-700 dark:text-slate-200">{icon}{value}</p></div>;
}
```


### NEW FILE: `src/app/customers/[id]/loading.tsx`

Profile loading skeleton.

File: src/app/customers/[id]/loading.tsx

```tsx
import { Skeleton } from "@/components/ui/primitives";
export default function Loading() { return <div className="mx-auto w-full max-w-[1540px] px-4 py-5 sm:px-6 lg:px-7"><div className="flex gap-3"><Skeleton className="size-12 rounded-full" /><div><Skeleton className="h-5 w-40" /><Skeleton className="mt-2 h-3 w-56" /></div></div><div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-24 rounded-xl" />)}</div><Skeleton className="mt-4 h-[480px] rounded-xl" /></div>; }
```


### UPDATE FILE: `src/components/layout/sidebar.tsx`

Makes the existing Customers sidebar item route to /customers and reuse pathname active state.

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
  { label: "Customers", icon: Contact, href: "/customers" },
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


### NEW FILE: `supabase/migrations/20260811_customer_management.sql`

RLS, indexes, aggregates, ledger RPC and atomic payment RPC required by this module.

File: supabase/migrations/20260811_customer_management.sql

```sql
-- ============================================================
-- BILLNIVO - Customer Management
-- Uses existing customers, invoices, payments and shop_users.
-- No duplicate customer ledger/dashboard tables are created.
-- ============================================================

create or replace function public.billnivo_has_shop_role(
  p_shop_id uuid,
  p_roles text[]
)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.shop_users su
    where su.user_id = auth.uid()
      and su.shop_id = p_shop_id
      and su.is_active = true
      and su.role = any(p_roles)
  );
$$;

revoke all on function public.billnivo_has_shop_role(uuid, text[]) from public;
grant execute on function public.billnivo_has_shop_role(uuid, text[]) to authenticated;

-- Duplicate warnings need database-level race protection.
-- If these indexes fail on an existing database, first resolve duplicate
-- non-empty mobile/email values within the same shop, then re-run migration.
create unique index if not exists customers_shop_mobile_unique
on public.customers(shop_id, mobile)
where mobile is not null and btrim(mobile) <> '';

create unique index if not exists customers_shop_email_unique
on public.customers(shop_id, lower(email))
where email is not null and btrim(email) <> '';

create index if not exists customers_shop_active_name_idx
on public.customers(shop_id, is_active, name);

create index if not exists invoices_shop_customer_date_idx
on public.invoices(shop_id, customer_id, invoice_date desc);

create index if not exists payments_shop_customer_date_idx
on public.payments(shop_id, customer_id, payment_date desc);

alter table public.customers enable row level security;
alter table public.invoices enable row level security;
alter table public.payments enable row level security;

-- Customers: all active staff can read. Owner/admin/manager/cashier may create/edit.
drop policy if exists billnivo_customers_select on public.customers;
create policy billnivo_customers_select on public.customers
for select to authenticated
using (public.billnivo_has_shop_role(shop_id, array['owner','admin','manager','cashier','inventory','accountant']));

drop policy if exists billnivo_customers_insert on public.customers;
create policy billnivo_customers_insert on public.customers
for insert to authenticated
with check (public.billnivo_has_shop_role(shop_id, array['owner','admin','manager','cashier']));

drop policy if exists billnivo_customers_update on public.customers;
create policy billnivo_customers_update on public.customers
for update to authenticated
using (public.billnivo_has_shop_role(shop_id, array['owner','admin','manager','cashier']))
with check (public.billnivo_has_shop_role(shop_id, array['owner','admin','manager','cashier']));

-- No normal customer hard-delete policy is granted. Archive with is_active=false.

-- Customer profile needs invoice/payment reads for the same tenant.
drop policy if exists billnivo_invoices_customer_select on public.invoices;
create policy billnivo_invoices_customer_select on public.invoices
for select to authenticated
using (public.billnivo_has_shop_role(shop_id, array['owner','admin','manager','cashier','inventory','accountant']));

drop policy if exists billnivo_payments_customer_select on public.payments;
create policy billnivo_payments_customer_select on public.payments
for select to authenticated
using (public.billnivo_has_shop_role(shop_id, array['owner','admin','manager','cashier','inventory','accountant']));

-- ------------------------------------------------------------
-- Customer list + aggregate values, paged in PostgreSQL.
-- ------------------------------------------------------------
create or replace function public.billnivo_customer_list(
  p_shop_id uuid,
  p_search text default null,
  p_status text default 'all',
  p_sort text default 'name_asc',
  p_offset integer default 0,
  p_limit integer default 20
)
returns table (
  id uuid,
  name varchar,
  mobile varchar,
  email varchar,
  opening_balance numeric,
  credit_limit numeric,
  is_active boolean,
  total_purchases numeric,
  total_paid numeric,
  outstanding numeric,
  last_purchase timestamptz,
  invoice_count bigint,
  total_count bigint
)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
begin
  if not public.billnivo_has_shop_role(p_shop_id, array['owner','admin','manager','cashier','inventory','accountant']) then
    raise exception 'permission denied' using errcode = '42501';
  end if;

  return query
  with invoice_totals as (
    select i.customer_id,
      coalesce(sum(i.total_amount) filter (where i.status <> 'cancelled'), 0)::numeric as purchases,
      max(i.invoice_date) filter (where i.status <> 'cancelled') as last_purchase,
      count(*) filter (where i.status <> 'cancelled') as invoices
    from public.invoices i
    where i.shop_id = p_shop_id and i.customer_id is not null
    group by i.customer_id
  ),
  payment_totals as (
    select p.customer_id,
      coalesce(sum(p.amount) filter (where p.status = 'completed'), 0)::numeric as paid
    from public.payments p
    where p.shop_id = p_shop_id and p.customer_id is not null
    group by p.customer_id
  ),
  filtered as (
    select c.id, c.name, c.mobile, c.email, c.opening_balance, c.credit_limit, c.is_active, c.created_at,
      coalesce(i.purchases, 0)::numeric as purchases,
      coalesce(pay.paid, 0)::numeric as paid,
      (c.opening_balance + coalesce(i.purchases, 0) - coalesce(pay.paid, 0))::numeric as balance,
      i.last_purchase,
      coalesce(i.invoices, 0)::bigint as invoices
    from public.customers c
    left join invoice_totals i on i.customer_id = c.id
    left join payment_totals pay on pay.customer_id = c.id
    where c.shop_id = p_shop_id
      and (
        p_status = 'all'
        or (p_status = 'active' and c.is_active)
        or (p_status = 'inactive' and not c.is_active)
        or (p_status = 'with_due' and (c.opening_balance + coalesce(i.purchases,0) - coalesce(pay.paid,0)) > 0)
      )
      and (
        p_search is null or p_search = ''
        or c.name ilike '%' || p_search || '%'
        or coalesce(c.mobile,'') ilike '%' || p_search || '%'
        or coalesce(c.email,'') ilike '%' || p_search || '%'
      )
  )
  select f.id, f.name, f.mobile, f.email, f.opening_balance, f.credit_limit, f.is_active,
    f.purchases, f.paid, f.balance, f.last_purchase, f.invoices,
    count(*) over()::bigint
  from filtered f
  order by
    case when p_sort = 'name_asc' then lower(f.name) end asc,
    case when p_sort = 'newest' then f.created_at end desc,
    case when p_sort = 'outstanding_desc' then f.balance end desc,
    case when p_sort = 'last_purchase_desc' then f.last_purchase end desc nulls last,
    lower(f.name) asc
  offset greatest(p_offset, 0)
  limit least(greatest(p_limit, 1), 5000);
end;
$$;

revoke all on function public.billnivo_customer_list(uuid,text,text,text,integer,integer) from public;
grant execute on function public.billnivo_customer_list(uuid,text,text,text,integer,integer) to authenticated;

-- ------------------------------------------------------------
-- Customer dashboard stats.
-- ------------------------------------------------------------
create or replace function public.billnivo_customer_stats(p_shop_id uuid)
returns table (
  total_customers bigint,
  active_customers bigint,
  total_receivable numeric,
  new_this_month bigint
)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
begin
  if not public.billnivo_has_shop_role(p_shop_id, array['owner','admin','manager','cashier','inventory','accountant']) then
    raise exception 'permission denied' using errcode = '42501';
  end if;

  return query
  with invoice_totals as (
    select customer_id, coalesce(sum(total_amount) filter (where status <> 'cancelled'),0)::numeric total
    from public.invoices where shop_id = p_shop_id and customer_id is not null group by customer_id
  ), payment_totals as (
    select customer_id, coalesce(sum(amount) filter (where status = 'completed'),0)::numeric total
    from public.payments where shop_id = p_shop_id and customer_id is not null group by customer_id
  ), balances as (
    select c.id, c.is_active, c.created_at,
      greatest(c.opening_balance + coalesce(i.total,0) - coalesce(p.total,0), 0)::numeric balance
    from public.customers c
    left join invoice_totals i on i.customer_id = c.id
    left join payment_totals p on p.customer_id = c.id
    where c.shop_id = p_shop_id
  )
  select count(*)::bigint,
    count(*) filter (where is_active)::bigint,
    coalesce(sum(balance),0)::numeric,
    count(*) filter (where created_at >= date_trunc('month', now()))::bigint
  from balances;
end;
$$;

revoke all on function public.billnivo_customer_stats(uuid) from public;
grant execute on function public.billnivo_customer_stats(uuid) to authenticated;

-- ------------------------------------------------------------
-- Customer profile aggregate.
-- ------------------------------------------------------------
create or replace function public.billnivo_customer_profile(p_shop_id uuid, p_customer_id uuid)
returns table (
  id uuid, name varchar, mobile varchar, email varchar, gst_number varchar, tax_number varchar,
  address text, opening_balance numeric, credit_limit numeric, notes text, is_active boolean,
  created_at timestamptz, updated_at timestamptz,
  total_purchases numeric, total_paid numeric, outstanding numeric, invoice_count bigint, last_purchase timestamptz
)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
begin
  if not public.billnivo_has_shop_role(p_shop_id, array['owner','admin','manager','cashier','inventory','accountant']) then
    raise exception 'permission denied' using errcode = '42501';
  end if;

  return query
  select c.id,c.name,c.mobile,c.email,c.gst_number,c.tax_number,c.address,c.opening_balance,c.credit_limit,c.notes,c.is_active,c.created_at,c.updated_at,
    coalesce((select sum(i.total_amount) from public.invoices i where i.shop_id=p_shop_id and i.customer_id=c.id and i.status<>'cancelled'),0)::numeric,
    coalesce((select sum(p.amount) from public.payments p where p.shop_id=p_shop_id and p.customer_id=c.id and p.status='completed'),0)::numeric,
    (c.opening_balance
      + coalesce((select sum(i.total_amount) from public.invoices i where i.shop_id=p_shop_id and i.customer_id=c.id and i.status<>'cancelled'),0)
      - coalesce((select sum(p.amount) from public.payments p where p.shop_id=p_shop_id and p.customer_id=c.id and p.status='completed'),0))::numeric,
    (select count(*) from public.invoices i where i.shop_id=p_shop_id and i.customer_id=c.id and i.status<>'cancelled')::bigint,
    (select max(i.invoice_date) from public.invoices i where i.shop_id=p_shop_id and i.customer_id=c.id and i.status<>'cancelled')
  from public.customers c
  where c.shop_id=p_shop_id and c.id=p_customer_id;
end;
$$;

revoke all on function public.billnivo_customer_profile(uuid,uuid) from public;
grant execute on function public.billnivo_customer_profile(uuid,uuid) to authenticated;

-- ------------------------------------------------------------
-- Ledger derived from existing business tables.
-- Debit = opening/invoice. Credit = completed customer payment.
-- ------------------------------------------------------------
create or replace function public.billnivo_customer_ledger(p_shop_id uuid, p_customer_id uuid)
returns table (
  entry_date timestamptz,
  transaction text,
  reference text,
  debit numeric,
  credit numeric,
  balance numeric,
  source_id uuid
)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
begin
  if not public.billnivo_has_shop_role(p_shop_id, array['owner','admin','manager','cashier','inventory','accountant']) then
    raise exception 'permission denied' using errcode = '42501';
  end if;

  return query
  with customer_row as (
    select c.created_at, c.opening_balance from public.customers c where c.shop_id=p_shop_id and c.id=p_customer_id
  ), entries as (
    select cr.created_at as dt, 'Opening Balance'::text as tx, null::text as ref,
      cr.opening_balance::numeric as dr, 0::numeric as cr_amount, null::uuid as sid, 0 as ord
    from customer_row cr where cr.opening_balance <> 0
    union all
    select i.invoice_date, 'Invoice'::text, i.invoice_number::text,
      i.total_amount::numeric, 0::numeric, i.id, 1
    from public.invoices i where i.shop_id=p_shop_id and i.customer_id=p_customer_id and i.status<>'cancelled'
    union all
    select p.payment_date, 'Payment'::text, coalesce(p.payment_number,p.reference_number,'Payment')::text,
      0::numeric, p.amount::numeric, p.id, 2
    from public.payments p where p.shop_id=p_shop_id and p.customer_id=p_customer_id and p.status='completed'
  ), running as (
    select e.*, sum(e.dr - e.cr_amount) over(order by e.dt, e.ord, e.sid nulls first rows unbounded preceding)::numeric as bal
    from entries e
  )
  select r.dt,r.tx,r.ref,r.dr,r.cr_amount,r.bal,r.sid from running r order by r.dt desc, r.ord desc, r.sid desc nulls last;
end;
$$;

revoke all on function public.billnivo_customer_ledger(uuid,uuid) from public;
grant execute on function public.billnivo_customer_ledger(uuid,uuid) to authenticated;

-- ------------------------------------------------------------
-- Atomic customer payment.
-- The function resolves branch from authenticated shop_users; browser input
-- never controls shop or branch authority.
-- ------------------------------------------------------------
create or replace function public.billnivo_receive_customer_payment(
  p_shop_id uuid,
  p_customer_id uuid,
  p_invoice_id uuid default null,
  p_amount numeric default 0,
  p_payment_date date default current_date,
  p_payment_method text default 'cash',
  p_reference_number text default null,
  p_notes text default null
)
returns table (payment_id uuid, payment_number text)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_branch_id uuid;
  v_role text;
  v_customer public.customers%rowtype;
  v_invoice public.invoices%rowtype;
  v_outstanding numeric;
  v_payment_id uuid;
  v_payment_number text;
begin
  select su.branch_id, su.role into v_branch_id, v_role
  from public.shop_users su
  where su.user_id=v_user_id and su.shop_id=p_shop_id and su.is_active=true
  limit 1;

  if v_role is null or v_role <> all(array['owner','admin','manager','cashier','accountant']) then
    raise exception 'permission denied' using errcode='42501';
  end if;
  if p_amount <= 0 then raise exception 'payment amount must be greater than zero'; end if;
  if p_payment_method <> all(array['cash','upi','card','bank','credit','wallet']) then raise exception 'invalid payment method'; end if;

  select * into v_customer from public.customers c where c.id=p_customer_id and c.shop_id=p_shop_id for update;
  if not found then raise exception 'customer not found'; end if;
  if not v_customer.is_active then raise exception 'inactive customer'; end if;

  select (v_customer.opening_balance
    + coalesce((select sum(i.total_amount) from public.invoices i where i.shop_id=p_shop_id and i.customer_id=p_customer_id and i.status<>'cancelled'),0)
    - coalesce((select sum(p.amount) from public.payments p where p.shop_id=p_shop_id and p.customer_id=p_customer_id and p.status='completed'),0))
  into v_outstanding;

  if p_amount > v_outstanding then raise exception 'payment exceeds outstanding'; end if;

  if p_invoice_id is not null then
    select * into v_invoice from public.invoices i
    where i.id=p_invoice_id and i.shop_id=p_shop_id and i.customer_id=p_customer_id and i.status<>'cancelled'
    for update;
    if not found then raise exception 'invoice not found'; end if;
    if p_amount > v_invoice.due_amount then raise exception 'invoice payment exceeds due'; end if;

    update public.invoices
    set paid_amount = paid_amount + p_amount,
        due_amount = greatest(due_amount - p_amount, 0),
        payment_status = case when greatest(due_amount - p_amount, 0)=0 then 'paid' else 'partial' end,
        updated_at = now()
    where id=v_invoice.id;
  end if;

  v_payment_number := 'PAY-' || to_char(clock_timestamp(),'YYYYMMDDHH24MISSMS');
  insert into public.payments(shop_id,branch_id,invoice_id,customer_id,payment_number,payment_method,amount,reference_number,status,notes,payment_date,created_by)
  values(p_shop_id,v_branch_id,p_invoice_id,p_customer_id,v_payment_number,p_payment_method,p_amount,nullif(btrim(p_reference_number),''),'completed',nullif(btrim(p_notes),''),p_payment_date::timestamptz,v_user_id)
  returning id into v_payment_id;

  return query select v_payment_id, v_payment_number;
end;
$$;

revoke all on function public.billnivo_receive_customer_payment(uuid,uuid,uuid,numeric,date,text,text,text) from public;
grant execute on function public.billnivo_receive_customer_payment(uuid,uuid,uuid,numeric,date,text,text,text) to authenticated;
```


## 11. Supabase SELECT logic

The page never downloads all customers and filters in JavaScript. `getCustomerList()` calls `billnivo_customer_list` with search, status, sort, offset and limit. PostgreSQL aggregates invoice totals, completed payments, outstanding balance, last purchase and invoice count before pagination. Profile reads are shop-scoped, while invoice/payment history is ordered and limited on the server. The derived ledger is generated by `billnivo_customer_ledger` from opening balance + invoices − completed payments.

## 12. Supabase INSERT logic

Customer creation is a Server Action. It validates fields, resolves the authenticated user's shop, checks duplicate mobile/email for immediate UX feedback, inserts only with the server-resolved `shop_id`, revalidates the list, and returns a user-friendly success/error result. Database unique indexes provide race-safe duplicate protection in addition to the UX check.

Payment creation uses `billnivo_receive_customer_payment`. It resolves the authenticated membership and branch inside PostgreSQL, locks the customer (and selected invoice when applicable), verifies outstanding/due limits, updates the invoice when selected, inserts the payment, and commits or rolls back as one transaction.

## 13. Supabase UPDATE logic

Customer edit uses the same reusable form/validation and updates only rows matching both authenticated `shop_id` and customer `id`. Archive/restore updates `is_active`. Invoice paid/due/payment status is changed only inside the atomic payment RPC when a payment is explicitly allocated to an invoice.

## 14. DELETE/archive logic

Customer history must remain referentially useful, so the normal UI never hard-deletes customers. Archive sets `customers.is_active=false`; restore reverses it. The migration intentionally does not grant a normal customer DELETE policy. Existing invoices/payments remain intact.

## 15. Search/filter/pagination logic

Search is URL-driven and debounced by 350 ms. The browser sends only the query state; PostgreSQL performs `ILIKE` matching against customer name, mobile and email. Status supports all/active/inactive/with outstanding. Sort supports name, newest, highest outstanding and latest purchase. Pagination uses offset/limit in the RPC and returns `count(*) over()` for total records. CSV export reuses the same database filters.

## 16. Authentication and shop_id isolation

Every service begins with `requireCustomerContext()`: Supabase Auth → active `shop_users` membership → server-side `shop_id`, `branch_id`, role. The browser never supplies a trusted tenant identifier. Server Actions check permissions again, while PostgreSQL RLS/RPC authorization is the final boundary.

Roles used by this module:
- Read: owner, admin, manager, cashier, inventory, accountant.
- Create/edit: owner, admin, manager, cashier.
- Archive/restore: owner, admin, manager.
- Receive payment: owner, admin, manager, cashier, accountant.

## 17. Required RLS policies

### DATABASE CHANGES REQUIRED

Apply `supabase/migrations/20260811_customer_management.sql`. It enables/defines tenant RLS for customers and customer-facing invoice/payment reads, adds duplicate indexes, indexes common customer history access, creates paged aggregate RPCs, creates a derived customer ledger function, and creates the transactional payment RPC.

Important: the two unique indexes intentionally protect non-empty `(shop_id, mobile)` and `(shop_id, lower(email))`. If your current database already contains duplicates, PostgreSQL will reject those indexes. Resolve the duplicate values first, then re-run the migration.

## 18. Run/test the module

1. Copy the provided files into the existing Billnivo project, preserving paths.
2. Apply `supabase/migrations/20260811_customer_management.sql` to the existing Supabase database.
3. Confirm `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` are present.
4. Start the existing app with `npm run dev`.
5. Sign in with a real `shop_users` user.
6. Open `/customers`.
7. Test add/edit/archive/restore, search, filters, pagination and CSV export.
8. Open `/customers/<uuid>` and test the profile tabs.
9. Record a payment and verify both `payments` and the allocated invoice's paid/due values when an invoice is selected.
10. Sign in under another shop and verify that neither customer IDs nor aggregate RPCs expose the first shop's data.

The uploaded project already contains unrelated parser errors in `src/app/suppliers/9.ts` and `src/components/purchases/purchase-table.tsx`. Those existing errors prevent a clean whole-project TypeScript build until they are fixed; they are outside this Customer module.

## 19. CRUD testing checklist

- [ ] Unauthenticated `/customers` redirects to login.
- [ ] Cross-shop customer UUID returns no customer.
- [ ] Total Customers uses real DB data.
- [ ] Active Customers uses real DB data.
- [ ] Total Receivable is derived from opening balance + invoices − completed payments.
- [ ] New This Month is calculated in PostgreSQL.
- [ ] Search finds name.
- [ ] Search finds mobile.
- [ ] Search finds email.
- [ ] Active/inactive/outstanding filters work server-side.
- [ ] Sort and pagination work server-side.
- [ ] Add customer inserts real row.
- [ ] Duplicate mobile returns inline warning.
- [ ] Duplicate email returns inline warning.
- [ ] Edit updates only authenticated shop row.
- [ ] Archive preserves invoices/payments.
- [ ] Restore works for authorized roles.
- [ ] Customer profile shows real totals.
- [ ] Invoice history uses real invoices.
- [ ] Payment history uses real payments.
- [ ] Ledger shows debit/credit/running balance.
- [ ] Receive payment rejects zero/negative amount.
- [ ] Receive payment rejects amount above outstanding.
- [ ] Invoice-specific payment rejects amount above invoice due.
- [ ] Successful allocated payment atomically updates invoice and inserts payment.
- [ ] Failed payment does not partially update invoice.
- [ ] Payment success toast appears only after database success.
- [ ] WhatsApp is disabled when no mobile exists.
- [ ] Light theme remains consistent with Billnivo.
- [ ] Dark theme remains consistent with Billnivo.
- [ ] Drawer fits mobile viewport.
- [ ] Customer tables scroll inside their container on narrow screens.
- [ ] No service-role key is used.
- [ ] No mock customer/invoice/payment records are included.
- [ ] CSV export respects current search/status/sort filters.
- [ ] POS `/sales/pos?customerId=...` route exists before relying on New Invoice quick action.

## Final verification

The module uses the existing Billnivo shell/theme/Supabase utilities, real database records, Server Components for secure reads, Server Actions for mutations, RLS-compatible tenant scoping, PostgreSQL aggregate RPCs for efficient dashboard/list work, and an atomic PostgreSQL function for receiving customer payments. No duplicate customer-stock/dashboard/ledger table is introduced.
