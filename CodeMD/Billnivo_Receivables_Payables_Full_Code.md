# Billnivo — Receivables & Payables Management — Full Implementation

## 1. Analyze the uploaded UI

The reference shows four coordinated states: a light receivables/payables dashboard, a light customer payment + reminder flow, a dark supplier-payables view, and a dark customer ledger with payment/reminder drawers. The implementation below follows that information hierarchy: shared Billnivo shell, tabbed Customer Receivables / Supplier Payables, four KPI cards, search/status/date filters, due tables, customer/supplier ledger pages, payment drawers, reminder history, light/dark styling, and responsive overflow behavior.

## 2. Identify the module and features

Module: **Receivables & Payables Management**. It implements the due dashboard, customer and supplier due lists, search/filter/date filtering, aggregate due/overdue metrics, invoice/purchase level outstanding details, customer/supplier ledgers, customer payment receiving, supplier payment recording, WhatsApp reminders, reminder history, validation/loading/error/empty states, CSV export and database pagination.

## 3. Existing Supabase tables required

- `shop_users` — authenticated user -> shop/branch/role
- `customers` — customer profile, opening balance and credit limit
- `invoices` — customer invoice total/paid/due/payment status
- `payments` — customer payment history
- `suppliers` — supplier profile and opening balance
- `purchases` — supplier purchase total/paid/due/due date
- `supplier_payments` — supplier payment history
- `invoice_deliveries` — reused for WhatsApp payment-reminder audit history

No duplicate receivable, payable, ledger or dashboard table is created.

## 4. Database relationships used

```text
auth.users
   -> shop_users -> shop_id / branch_id / role

customers -> invoices -> payments
     |                       |
     + opening_balance       + customer_id / invoice_id

suppliers -> purchases -> supplier_payments
     |
     + opening_balance

invoices -> invoice_deliveries (payment reminder history)
```

## 5. Complete file/folder structure

```text
src/
├── app/payments/
│   ├── page.tsx                         # updated integration link
│   └── dues/
│       ├── page.tsx
│       ├── loading.tsx
│       ├── error.tsx
│       ├── export/route.ts
│       ├── customers/[id]/page.tsx
│       └── suppliers/[id]/page.tsx
├── components/dues/
│   ├── dues-ui.tsx
│   ├── summary-cards.tsx
│   ├── due-filters.tsx
│   ├── pagination.tsx
│   ├── due-table.tsx
│   ├── due-actions.tsx
│   ├── receive-customer-payment-drawer.tsx
│   ├── make-supplier-payment-drawer.tsx
│   ├── reminder-drawer.tsx
│   ├── ledger-table.tsx
│   ├── detail-actions.tsx
│   └── reminder-history.tsx
├── services/dues/
│   ├── auth.ts
│   ├── queries.ts
│   └── mutations.ts
├── types/dues.ts
└── validations/dues.ts

supabase/migrations/
└── 20260811_receivables_payables.sql
```

## 6. Required npm packages

No new npm package is required. The existing Billnivo project already contains Next.js, React, TypeScript, Tailwind CSS, `@supabase/supabase-js`, `@supabase/ssr`, and Lucide React.

## 7. Installation commands

No installation command is required.

## 8. Environment variables

```env
NEXT_PUBLIC_SUPABASE_URL=...
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=...

# Required only for real WhatsApp reminder delivery through the existing Meta Cloud API integration:
WHATSAPP_ACCESS_TOKEN=...
WHATSAPP_PHONE_NUMBER_ID=...
WHATSAPP_GRAPH_API_VERSION=...
```

Never expose the WhatsApp access token or a Supabase service-role key in browser code.

## 9. Complete code file-by-file

### NEW FILE: `src/types/dues.ts`

Shared TypeScript types for receivables, payables, ledgers, payments, and reminders.

File: src/types/dues.ts

```ts
export type DueRole = "owner" | "admin" | "manager" | "cashier" | "inventory" | "accountant";
export type DueTab = "customers" | "suppliers";
export type DueStatus = "all" | "overdue" | "due_soon" | "partial" | "due" | "paid";
export type DuePaymentMethod = "cash" | "upi" | "card" | "bank";

export interface DueShopContext {
  userId: string;
  shopId: string;
  branchId: string | null;
  role: DueRole;
}

export interface DueFilters {
  query?: string;
  status?: DueStatus;
  dateFrom?: string;
  dateTo?: string;
  page?: number;
  pageSize?: number;
}

export interface DueStats {
  customer_due: string;
  overdue_customer_due: string;
  customer_overdue_count: number;
  supplier_payable: string;
  overdue_supplier_payable: string;
  supplier_overdue_count: number;
}

export interface CustomerDueRow {
  customer_id: string;
  customer_name: string;
  mobile: string | null;
  total_due: string;
  overdue_amount: string;
  oldest_due: string | null;
  last_payment: string | null;
  status: Exclude<DueStatus, "all">;
  total_count: number;
}

export interface SupplierDueRow {
  supplier_id: string;
  supplier_name: string;
  mobile: string | null;
  total_payable: string;
  overdue_amount: string;
  oldest_due: string | null;
  last_payment: string | null;
  status: Exclude<DueStatus, "all">;
  total_count: number;
}

export interface DueListResult<T> {
  rows: T[];
  count: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface DueInvoice {
  id: string;
  invoice_number: string;
  invoice_date: string;
  due_date: string | null;
  total_amount: string;
  paid_amount: string;
  due_amount: string;
  payment_status: string;
}

export interface DuePurchase {
  id: string;
  purchase_number: string;
  purchase_date: string;
  due_date: string | null;
  total_amount: string;
  paid_amount: string;
  due_amount: string;
  payment_status: string;
}

export interface DueLedgerRow {
  occurred_at: string;
  transaction_type: string;
  reference: string | null;
  debit: string;
  credit: string;
  balance: string;
  notes: string | null;
}

export interface ReminderRow {
  id: string;
  created_at: string;
  delivery_type: "whatsapp" | "sms";
  recipient: string | null;
  message: string | null;
  status: string;
  invoice_id: string;
  invoice_number: string;
  error_message: string | null;
}

export interface CustomerDueDetail {
  id: string;
  name: string;
  mobile: string | null;
  email: string | null;
  opening_balance: string;
  credit_limit: string;
  total_due: string;
  overdue_amount: string;
  last_payment: string | null;
}

export interface SupplierDueDetail {
  id: string;
  name: string;
  mobile: string | null;
  email: string | null;
  opening_balance: string;
  total_payable: string;
  overdue_amount: string;
  last_payment: string | null;
}

export interface ReceiveCustomerPaymentValues {
  customerId: string;
  invoiceId: string;
  amount: string;
  method: DuePaymentMethod;
  reference?: string;
  notes?: string;
  requestKey: string;
}

export interface SupplierPaymentValues {
  supplierId: string;
  purchaseId: string;
  amount: string;
  method: DuePaymentMethod;
  reference?: string;
  notes?: string;
}

export interface ReminderValues {
  customerId: string;
  invoiceId: string;
  mobile: string;
  message: string;
}

export interface DueActionResult {
  ok: boolean;
  message: string;
  id?: string;
  receiptNumber?: string;
  fieldErrors?: Record<string, string>;
}
```

### NEW FILE: `src/validations/dues.ts`

Reusable secure validation for customer payments, supplier payments, and WhatsApp reminders.

File: src/validations/dues.ts

```ts
import type { DuePaymentMethod, ReceiveCustomerPaymentValues, ReminderValues, SupplierPaymentValues } from "@/types/dues";

type ValidationResult<T> = { data?: T; errors?: Record<string, string> };
const paymentMethods: DuePaymentMethod[] = ["cash", "upi", "card", "bank"];

function money(value: string) {
  const cleaned = value.replace(/,/g, "").trim();
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) return null;
  const n = Number(cleaned);
  if (!Number.isFinite(n) || n <= 0) return null;
  return cleaned;
}

function text(value: string | undefined, max: number) {
  const v = (value ?? "").trim();
  return v ? v.slice(0, max) : undefined;
}

export function validateCustomerPayment(input: ReceiveCustomerPaymentValues): ValidationResult<ReceiveCustomerPaymentValues> {
  const errors: Record<string, string> = {};
  const amount = money(input.amount);
  if (!input.customerId) errors.customerId = "Select a customer.";
  if (!input.invoiceId) errors.invoiceId = "Select an outstanding invoice.";
  if (!amount) errors.amount = "Enter a valid payment amount greater than zero.";
  if (!paymentMethods.includes(input.method)) errors.method = "Select a valid payment mode.";
  if (!/^[0-9a-f-]{36}$/i.test(input.requestKey)) errors.requestKey = "Invalid payment request.";
  if (Object.keys(errors).length) return { errors };
  return { data: { ...input, amount: amount!, reference: text(input.reference, 150), notes: text(input.notes, 500) } };
}

export function validateSupplierPayment(input: SupplierPaymentValues): ValidationResult<SupplierPaymentValues> {
  const errors: Record<string, string> = {};
  const amount = money(input.amount);
  if (!input.supplierId) errors.supplierId = "Select a supplier.";
  if (!input.purchaseId) errors.purchaseId = "Select an outstanding purchase.";
  if (!amount) errors.amount = "Enter a valid payment amount greater than zero.";
  if (!paymentMethods.includes(input.method)) errors.method = "Select a valid payment mode.";
  if (Object.keys(errors).length) return { errors };
  return { data: { ...input, amount: amount!, reference: text(input.reference, 100), notes: text(input.notes, 500) } };
}

export function validateReminder(input: ReminderValues): ValidationResult<ReminderValues> {
  const errors: Record<string, string> = {};
  const digits = input.mobile.replace(/\D/g, "");
  if (!input.customerId) errors.customerId = "Customer is required.";
  if (!input.invoiceId) errors.invoiceId = "Select an outstanding invoice.";
  if (digits.length < 10 || digits.length > 15) errors.mobile = "Enter a valid WhatsApp mobile number.";
  const message = input.message.trim();
  if (!message) errors.message = "Reminder message is required.";
  if (message.length > 1000) errors.message = "Reminder message must be 1000 characters or fewer.";
  if (Object.keys(errors).length) return { errors };
  return { data: { ...input, mobile: `+${digits}`, message } };
}
```

### NEW FILE: `src/services/dues/auth.ts`

Server-side authentication, shop resolution, and role authorization.

File: src/services/dues/auth.ts

```ts
import "server-only";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { DueRole, DueShopContext } from "@/types/dues";

export type DuePermission = "read" | "customer_payment" | "supplier_payment" | "reminder";

const permissions: Record<DuePermission, DueRole[]> = {
  read: ["owner", "admin", "manager", "cashier", "accountant"],
  customer_payment: ["owner", "admin", "manager", "cashier", "accountant"],
  supplier_payment: ["owner", "admin", "manager", "accountant"],
  reminder: ["owner", "admin", "manager", "cashier", "accountant"],
};

export async function requireDueContext(permission: DuePermission = "read"): Promise<DueShopContext> {
  const supabase = await createClient();
  const { data: { user }, error: userError } = await supabase.auth.getUser();
  if (userError || !user) redirect("/login");

  const { data, error } = await supabase
    .from("shop_users")
    .select("shop_id,branch_id,role,is_active")
    .eq("user_id", user.id)
    .eq("is_active", true)
    .limit(1)
    .maybeSingle();

  if (error) {
    console.error("Due membership lookup failed", error);
    throw new Error("Unable to verify your Billnivo account.");
  }
  if (!data) throw new Error("No active shop is assigned to this account.");
  const role = data.role as DueRole;
  if (!permissions[permission].includes(role)) throw new Error("You do not have permission to perform this action.");
  return { userId: user.id, shopId: data.shop_id, branchId: data.branch_id, role };
}
```

### NEW FILE: `src/services/dues/queries.ts`

Shop-scoped Supabase reads, dashboard aggregates, due lists, ledgers, and reminder history.

File: src/services/dues/queries.ts

```ts
import "server-only";
import { createClient } from "@/lib/supabase/server";
import { requireDueContext } from "@/services/dues/auth";
import type { CustomerDueDetail, CustomerDueRow, DueFilters, DueInvoice, DueLedgerRow, DueListResult, DuePurchase, DueStats, ReminderRow, SupplierDueDetail, SupplierDueRow } from "@/types/dues";

function clean(value?: string) { return (value ?? "").replace(/[%,]/g, " ").trim(); }
function pageShape(page?: number, pageSize?: number) {
  const p = Math.max(1, page ?? 1);
  const size = Math.min(100, Math.max(10, pageSize ?? 20));
  return { page: p, pageSize: size, offset: (p - 1) * size };
}

export async function getDueStats(): Promise<DueStats> {
  const { shopId } = await requireDueContext("read");
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("billnivo_due_stats", { p_shop_id: shopId }).single();
  if (error || !data) { console.error("Due stats failed", error); throw new Error("Unable to load receivables and payables summary."); }
  return data as DueStats;
}

export async function getCustomerDueList(filters: DueFilters): Promise<DueListResult<CustomerDueRow>> {
  const { shopId } = await requireDueContext("read");
  const supabase = await createClient();
  const { page, pageSize, offset } = pageShape(filters.page, filters.pageSize);
  const { data, error } = await supabase.rpc("billnivo_customer_due_list", {
    p_shop_id: shopId,
    p_search: clean(filters.query) || null,
    p_status: filters.status ?? "all",
    p_date_from: filters.dateFrom || null,
    p_date_to: filters.dateTo || null,
    p_offset: offset,
    p_limit: pageSize,
  });
  if (error) { console.error("Customer due list failed", error); throw new Error("Unable to load customer receivables."); }
  const rows = (data ?? []) as CustomerDueRow[];
  const count = Number(rows[0]?.total_count ?? 0);
  return { rows, count, page, pageSize, totalPages: Math.max(1, Math.ceil(count / pageSize)) };
}

export async function getSupplierDueList(filters: DueFilters): Promise<DueListResult<SupplierDueRow>> {
  const { shopId } = await requireDueContext("read");
  const supabase = await createClient();
  const { page, pageSize, offset } = pageShape(filters.page, filters.pageSize);
  const { data, error } = await supabase.rpc("billnivo_supplier_due_list", {
    p_shop_id: shopId,
    p_search: clean(filters.query) || null,
    p_status: filters.status ?? "all",
    p_date_from: filters.dateFrom || null,
    p_date_to: filters.dateTo || null,
    p_offset: offset,
    p_limit: pageSize,
  });
  if (error) { console.error("Supplier due list failed", error); throw new Error("Unable to load supplier payables."); }
  const rows = (data ?? []) as SupplierDueRow[];
  const count = Number(rows[0]?.total_count ?? 0);
  return { rows, count, page, pageSize, totalPages: Math.max(1, Math.ceil(count / pageSize)) };
}

export async function getCustomerDueDetail(customerId: string): Promise<CustomerDueDetail | null> {
  const { shopId } = await requireDueContext("read");
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("billnivo_customer_due_detail", { p_shop_id: shopId, p_customer_id: customerId }).maybeSingle();
  if (error) { console.error("Customer due detail failed", error); throw new Error("Unable to load customer due details."); }
  return data as CustomerDueDetail | null;
}

export async function getSupplierDueDetail(supplierId: string): Promise<SupplierDueDetail | null> {
  const { shopId } = await requireDueContext("read");
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("billnivo_supplier_due_detail", { p_shop_id: shopId, p_supplier_id: supplierId }).maybeSingle();
  if (error) { console.error("Supplier due detail failed", error); throw new Error("Unable to load supplier due details."); }
  return data as SupplierDueDetail | null;
}

export async function getCustomerLedger(customerId: string): Promise<DueLedgerRow[]> {
  const { shopId } = await requireDueContext("read");
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("billnivo_customer_due_ledger", { p_shop_id: shopId, p_customer_id: customerId });
  if (error) { console.error("Customer due ledger failed", error); throw new Error("Unable to load customer ledger."); }
  return (data ?? []) as DueLedgerRow[];
}

export async function getSupplierLedger(supplierId: string): Promise<DueLedgerRow[]> {
  const { shopId } = await requireDueContext("read");
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("billnivo_supplier_due_ledger", { p_shop_id: shopId, p_supplier_id: supplierId });
  if (error) { console.error("Supplier due ledger failed", error); throw new Error("Unable to load supplier ledger."); }
  return (data ?? []) as DueLedgerRow[];
}

export async function getOutstandingCustomerInvoices(customerId: string): Promise<DueInvoice[]> {
  const { shopId } = await requireDueContext("read");
  const supabase = await createClient();
  const { data, error } = await supabase.from("invoices")
    .select("id,invoice_number,invoice_date,due_date,total_amount,paid_amount,due_amount,payment_status")
    .eq("shop_id", shopId).eq("customer_id", customerId).eq("status", "completed").gt("due_amount", 0)
    .order("due_date", { ascending: true, nullsFirst: false }).order("invoice_date", { ascending: true }).limit(200);
  if (error) { console.error("Outstanding customer invoices failed", error); throw new Error("Unable to load outstanding invoices."); }
  return (data ?? []) as DueInvoice[];
}

export async function getOutstandingSupplierPurchases(supplierId: string): Promise<DuePurchase[]> {
  const { shopId } = await requireDueContext("read");
  const supabase = await createClient();
  const { data, error } = await supabase.from("purchases")
    .select("id,purchase_number,purchase_date,due_date,total_amount,paid_amount,due_amount,payment_status")
    .eq("shop_id", shopId).eq("supplier_id", supplierId).neq("status", "cancelled").gt("due_amount", 0)
    .order("due_date", { ascending: true, nullsFirst: false }).order("purchase_date", { ascending: true }).limit(200);
  if (error) { console.error("Outstanding supplier purchases failed", error); throw new Error("Unable to load outstanding purchases."); }
  return (data ?? []) as DuePurchase[];
}

export async function getCustomerReminderHistory(customerId: string): Promise<ReminderRow[]> {
  const { shopId } = await requireDueContext("read");
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("billnivo_customer_reminder_history", { p_shop_id: shopId, p_customer_id: customerId });
  if (error) { console.error("Reminder history failed", error); throw new Error("Unable to load reminder history."); }
  return (data ?? []) as ReminderRow[];
}
```

### NEW FILE: `src/services/dues/mutations.ts`

Server Actions for atomic customer/supplier payments and WhatsApp reminders.

File: src/services/dues/mutations.ts

```ts
"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireDueContext } from "@/services/dues/auth";
import { validateCustomerPayment, validateReminder, validateSupplierPayment } from "@/validations/dues";
import type { DueActionResult, ReceiveCustomerPaymentValues, ReminderValues, SupplierPaymentValues } from "@/types/dues";

function friendly(error: unknown, fallback: string) {
  const message = error instanceof Error ? error.message : String(error ?? "");
  const lower = message.toLowerCase();
  if (lower.includes("permission") || lower.includes("row-level security")) return "You do not have permission to perform this action.";
  if (lower.includes("exceeds") || lower.includes("greater than balance")) return "Payment cannot exceed the outstanding balance.";
  if (lower.includes("no outstanding")) return "This invoice has no outstanding balance.";
  if (lower.includes("cancelled purchase")) return "A payment cannot be recorded against a cancelled purchase.";
  if (lower.includes("invoice not found")) return "The selected invoice could not be found.";
  if (lower.includes("purchase not found")) return "The selected purchase could not be found.";
  if (lower.includes("mobile")) return "Enter a valid WhatsApp mobile number.";
  return fallback;
}

export async function receiveCustomerDuePaymentAction(values: ReceiveCustomerPaymentValues): Promise<DueActionResult> {
  try {
    const context = await requireDueContext("customer_payment");
    const parsed = validateCustomerPayment(values);
    if (!parsed.data) return { ok: false, message: "Please correct the highlighted fields.", fieldErrors: parsed.errors };
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("billnivo_receive_payment", {
      p_shop_id: context.shopId,
      p_customer_id: parsed.data.customerId,
      p_invoice_id: parsed.data.invoiceId,
      p_payment_date: new Date().toISOString(),
      p_payment_lines: [{ method: parsed.data.method, amount: parsed.data.amount, reference_number: parsed.data.reference || null }],
      p_notes: parsed.data.notes || null,
      p_idempotency_key: parsed.data.requestKey,
    });
    if (error) { console.error("Receive due payment failed", error); return { ok: false, message: friendly(error, "Payment could not be completed. Please try again.") }; }
    const row = Array.isArray(data) ? data[0] : data;
    revalidatePath("/payments"); revalidatePath("/payments/dues"); revalidatePath(`/payments/dues/customers/${parsed.data.customerId}`); revalidatePath(`/customers/${parsed.data.customerId}`);
    return { ok: true, id: row?.payment_id, receiptNumber: row?.receipt_number, message: "Payment recorded successfully." };
  } catch (error) {
    console.error("Receive customer due payment action failed", error);
    return { ok: false, message: friendly(error, "Payment could not be completed.") };
  }
}

export async function makeSupplierDuePaymentAction(values: SupplierPaymentValues): Promise<DueActionResult> {
  try {
    const context = await requireDueContext("supplier_payment");
    const parsed = validateSupplierPayment(values);
    if (!parsed.data) return { ok: false, message: "Please correct the highlighted fields.", fieldErrors: parsed.errors };
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("billnivo_record_supplier_payment", {
      p_shop_id: context.shopId,
      p_purchase_id: parsed.data.purchaseId,
      p_amount: parsed.data.amount,
      p_payment_method: parsed.data.method,
      p_reference_number: parsed.data.reference || null,
      p_payment_date: new Date().toISOString().slice(0, 10),
      p_notes: parsed.data.notes || null,
    });
    if (error) { console.error("Supplier due payment failed", error); return { ok: false, message: friendly(error, "Supplier payment could not be completed. Please try again.") }; }
    revalidatePath("/payments/dues"); revalidatePath(`/payments/dues/suppliers/${parsed.data.supplierId}`); revalidatePath(`/purchases/${parsed.data.purchaseId}`);
    return { ok: true, id: String(data ?? ""), message: "Supplier payment recorded successfully." };
  } catch (error) {
    console.error("Supplier due payment action failed", error);
    return { ok: false, message: friendly(error, "Supplier payment could not be completed.") };
  }
}

async function graphSend(to: string, body: string) {
  const accessToken = process.env.WHATSAPP_ACCESS_TOKEN;
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID;
  const version = process.env.WHATSAPP_GRAPH_API_VERSION;
  if (!accessToken || !phoneNumberId || !version) throw new Error("WhatsApp Business API is not configured on the server.");
  const response = await fetch(`https://graph.facebook.com/${version}/${phoneNumberId}/messages`, {
    method: "POST",
    headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
    body: JSON.stringify({ messaging_product: "whatsapp", recipient_type: "individual", to: to.replace(/^\+/, ""), type: "text", text: { preview_url: false, body } }),
    cache: "no-store",
  });
  const result = (await response.json()) as { messages?: Array<{ id?: string }>; error?: { message?: string } };
  if (!response.ok) throw new Error(result.error?.message || "WhatsApp provider rejected the request.");
  return result.messages?.[0]?.id ?? null;
}

export async function sendDueReminderAction(values: ReminderValues): Promise<DueActionResult> {
  let deliveryId: string | null = null;
  try {
    const context = await requireDueContext("reminder");
    const parsed = validateReminder(values);
    if (!parsed.data) return { ok: false, message: "Please correct the highlighted fields.", fieldErrors: parsed.errors };
    const supabase = await createClient();
    const { data: invoice, error: invoiceError } = await supabase.from("invoices")
      .select("id,invoice_number,customer_id,due_amount,status")
      .eq("shop_id", context.shopId).eq("id", parsed.data.invoiceId).eq("customer_id", parsed.data.customerId).maybeSingle();
    if (invoiceError) throw invoiceError;
    if (!invoice) throw new Error("Invoice not found.");
    if (invoice.status !== "completed" || Number(invoice.due_amount) <= 0) throw new Error("Invoice has no outstanding balance.");

    const { data: delivery, error: insertError } = await supabase.from("invoice_deliveries").insert({
      shop_id: context.shopId,
      invoice_id: invoice.id,
      delivery_type: "whatsapp",
      purpose: "payment_reminder",
      recipient: parsed.data.mobile,
      message: parsed.data.message,
      status: "processing",
    }).select("id").single();
    if (insertError) throw insertError;
    deliveryId = delivery.id;

    const providerMessageId = await graphSend(parsed.data.mobile, parsed.data.message);
    const { error: updateError } = await supabase.from("invoice_deliveries").update({
      status: "sent", provider_message_id: providerMessageId, sent_at: new Date().toISOString(), error_message: null,
    }).eq("shop_id", context.shopId).eq("id", delivery.id);
    if (updateError) throw updateError;
    revalidatePath("/payments/dues"); revalidatePath(`/payments/dues/customers/${parsed.data.customerId}`);
    return { ok: true, id: delivery.id, message: "Reminder sent successfully." };
  } catch (error) {
    console.error("Due reminder send failed", error);
    if (deliveryId) {
      try {
        const context = await requireDueContext("reminder");
        const supabase = await createClient();
        await supabase.from("invoice_deliveries").update({ status: "failed", error_message: error instanceof Error ? error.message.slice(0, 500) : "Unknown provider error" }).eq("shop_id", context.shopId).eq("id", deliveryId);
      } catch (secondary) { console.error("Unable to mark reminder failed", secondary); }
    }
    return { ok: false, message: friendly(error, "Unable to send reminder. Please try again.") };
  }
}

export async function loadCustomerDueInvoicesAction(customerId: string) {
  try {
    const context = await requireDueContext("read");
    const supabase = await createClient();
    const [{ data: customer, error: customerError }, { data: invoices, error: invoiceError }] = await Promise.all([
      supabase.from("customers").select("id,name,mobile,email").eq("shop_id", context.shopId).eq("id", customerId).maybeSingle(),
      supabase.from("invoices").select("id,invoice_number,invoice_date,due_date,total_amount,paid_amount,due_amount,payment_status").eq("shop_id", context.shopId).eq("customer_id", customerId).eq("status", "completed").gt("due_amount", 0).order("due_date", { ascending: true, nullsFirst: false }).limit(100),
    ]);
    if (customerError) throw customerError; if (invoiceError) throw invoiceError;
    if (!customer) return { ok: false as const, customer: null, invoices: [], message: "Customer not found." };
    return { ok: true as const, customer, invoices: invoices ?? [] };
  } catch (error) { console.error("Load customer due invoices failed", error); return { ok: false as const, customer: null, invoices: [], message: "Unable to load customer dues." }; }
}

export async function loadSupplierDuePurchasesAction(supplierId: string) {
  try {
    const context = await requireDueContext("read");
    const supabase = await createClient();
    const [{ data: supplier, error: supplierError }, { data: purchases, error: purchaseError }] = await Promise.all([
      supabase.from("suppliers").select("id,name,mobile,email").eq("shop_id", context.shopId).eq("id", supplierId).maybeSingle(),
      supabase.from("purchases").select("id,purchase_number,purchase_date,due_date,total_amount,paid_amount,due_amount,payment_status").eq("shop_id", context.shopId).eq("supplier_id", supplierId).neq("status", "cancelled").gt("due_amount", 0).order("due_date", { ascending: true, nullsFirst: false }).limit(100),
    ]);
    if (supplierError) throw supplierError; if (purchaseError) throw purchaseError;
    if (!supplier) return { ok: false as const, supplier: null, purchases: [], message: "Supplier not found." };
    return { ok: true as const, supplier, purchases: purchases ?? [] };
  } catch (error) { console.error("Load supplier due purchases failed", error); return { ok: false as const, supplier: null, purchases: [], message: "Unable to load supplier payables." }; }
}
```

### NEW FILE: `src/components/dues/dues-ui.tsx`

Shared formatting and due status UI.

File: src/components/dues/dues-ui.tsx

```tsx
import { AlertTriangle, CheckCircle2, Clock3 } from "lucide-react";
import { cn } from "@/lib/utils";
import type { DueStatus } from "@/types/dues";

export function formatMoney(value: string | number | null | undefined) {
  const n = Number(value ?? 0);
  return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", minimumFractionDigits: 2 }).format(Number.isFinite(n) ? n : 0);
}
export function formatDate(value: string | null | undefined) {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
}
export function DueStatusBadge({ status }: { status: Exclude<DueStatus, "all"> }) {
  const map = {
    overdue: [AlertTriangle, "Overdue", "bg-rose-50 text-rose-600 dark:bg-rose-500/10 dark:text-rose-400"],
    due_soon: [Clock3, "Due Soon", "bg-amber-50 text-amber-600 dark:bg-amber-500/10 dark:text-amber-400"],
    partial: [Clock3, "Partially Paid", "bg-blue-50 text-blue-600 dark:bg-blue-500/10 dark:text-blue-400"],
    due: [Clock3, "Due", "bg-orange-50 text-orange-600 dark:bg-orange-500/10 dark:text-orange-400"],
    paid: [CheckCircle2, "Paid", "bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-400"],
  } as const;
  const [Icon, label, cls] = map[status];
  return <span className={cn("inline-flex items-center gap-1 rounded px-2 py-1 text-[10px] font-medium", cls)}><Icon className="size-3" />{label}</span>;
}
```

### NEW FILE: `src/components/dues/summary-cards.tsx`

Dashboard KPI cards matching the reference.

File: src/components/dues/summary-cards.tsx

```tsx
import { AlertCircle, HandCoins, ReceiptIndianRupee, WalletCards } from "lucide-react";
import { Card } from "@/components/ui/primitives";
import { formatMoney } from "@/components/dues/dues-ui";
import type { DueStats } from "@/types/dues";

export function DueSummaryCards({ stats }: { stats: DueStats }) {
  const cards = [
    { label: "Customer Due", value: stats.customer_due, note: "Total outstanding", icon: HandCoins, tone: "text-emerald-500 bg-emerald-50 dark:bg-emerald-500/10" },
    { label: "Overdue Customer Due", value: stats.overdue_customer_due, note: `Across ${stats.customer_overdue_count} customers`, icon: AlertCircle, tone: "text-rose-500 bg-rose-50 dark:bg-rose-500/10" },
    { label: "Supplier Payable", value: stats.supplier_payable, note: "Total outstanding", icon: WalletCards, tone: "text-blue-500 bg-blue-50 dark:bg-blue-500/10" },
    { label: "Overdue Supplier Payable", value: stats.overdue_supplier_payable, note: `Across ${stats.supplier_overdue_count} suppliers`, icon: ReceiptIndianRupee, tone: "text-orange-500 bg-orange-50 dark:bg-orange-500/10" },
  ];
  return <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{cards.map(({ label, value, note, icon: Icon, tone }) => <Card key={label} className="p-4"><div className="flex items-center gap-3"><div className={`grid size-9 place-items-center rounded-full ${tone}`}><Icon className="size-4" /></div><div><p className="text-[10px] text-slate-400">{label}</p><p className="mt-0.5 text-base font-semibold">{formatMoney(value)}</p><p className="mt-0.5 text-[9px] text-slate-400">{note}</p></div></div></Card>)}</div>;
}
```

### NEW FILE: `src/components/dues/due-filters.tsx`

URL-driven database search, status, and due-date filters.

File: src/components/dues/due-filters.tsx

```tsx
"use client";
import { useEffect, useState } from "react";
import { Search } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Input, Select } from "@/components/ui/primitives";
import type { DueTab } from "@/types/dues";

export function DueFilters({ tab }: { tab: DueTab }) {
  const router = useRouter(); const pathname = usePathname(); const params = useSearchParams();
  const [query, setQuery] = useState(params.get("query") ?? "");
  function update(key: string, value: string) { const next = new URLSearchParams(params.toString()); value ? next.set(key, value) : next.delete(key); next.delete("page"); router.push(`${pathname}?${next.toString()}`); }
  useEffect(() => { const id = window.setTimeout(() => { if (query !== (params.get("query") ?? "")) update("query", query); }, 350); return () => window.clearTimeout(id); // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query]);
  return <div className="grid gap-2 border-b border-slate-200 p-3 dark:border-slate-800 md:grid-cols-[minmax(220px,1fr)_180px_170px_170px]">
    <div className="relative"><Search className="absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-slate-400"/><Input className="pl-9" value={query} onChange={(e)=>setQuery(e.target.value)} placeholder={tab === "customers" ? "Search customer / mobile / email" : "Search supplier / mobile / email"}/></div>
    <Select value={params.get("status") ?? "all"} onChange={(e)=>update("status", e.target.value === "all" ? "" : e.target.value)}><option value="all">All Status</option><option value="overdue">Overdue</option><option value="due_soon">Due Soon</option><option value="partial">Partially Paid</option><option value="due">Due</option></Select>
    <Input type="date" value={params.get("from") ?? ""} onChange={(e)=>update("from",e.target.value)} aria-label="Due date from" />
    <Input type="date" value={params.get("to") ?? ""} onChange={(e)=>update("to",e.target.value)} aria-label="Due date to" />
  </div>;
}
```

### NEW FILE: `src/components/dues/pagination.tsx`

Database pagination controls.

File: src/components/dues/pagination.tsx

```tsx
import Link from "next/link";
export function DuePagination({ page, totalPages, count, pageSize, params }: { page:number; totalPages:number; count:number; pageSize:number; params:Record<string,string|undefined> }) {
  const href=(p:number)=>{const q=new URLSearchParams(Object.entries(params).filter(([,v])=>Boolean(v)) as [string,string][]);q.set("page",String(p));return `?${q.toString()}`;};
  const start=count?((page-1)*pageSize)+1:0; const end=Math.min(count,page*pageSize);
  return <div className="flex flex-col gap-2 border-t border-slate-200 px-3 py-3 text-[10px] text-slate-400 dark:border-slate-800 sm:flex-row sm:items-center sm:justify-between"><span>Showing {start} to {end} of {count}</span><div className="flex items-center gap-1"><Link className="rounded border border-slate-200 px-2 py-1 dark:border-slate-700" href={href(Math.max(1,page-1))}>‹</Link><span className="rounded bg-indigo-600 px-2 py-1 text-white">{page}</span><span>of {totalPages}</span><Link className="rounded border border-slate-200 px-2 py-1 dark:border-slate-700" href={href(Math.min(totalPages,page+1))}>›</Link></div></div>;
}
```

### NEW FILE: `src/components/dues/due-table.tsx`

Responsive customer receivable and supplier payable tables.

File: src/components/dues/due-table.tsx

```tsx
"use client";
import Link from "next/link";
import { MoreVertical } from "lucide-react";
import { DueStatusBadge, formatDate, formatMoney } from "@/components/dues/dues-ui";
import type { CustomerDueRow, SupplierDueRow } from "@/types/dues";

export function CustomerDueTable({ rows, onPay, onRemind }: { rows:CustomerDueRow[]; onPay:(id:string)=>void; onRemind:(id:string)=>void }) {
  if (!rows.length) return <Empty text="No customer receivables found"/>;
  return <div className="overflow-x-auto"><table className="w-full min-w-[850px] text-left text-[10px]"><thead className="bg-slate-50 text-slate-500 dark:bg-slate-900"><tr><Th>Customer</Th><Th>Mobile</Th><Th>Total Due</Th><Th>Overdue</Th><Th>Oldest Due</Th><Th>Last Payment</Th><Th>Status</Th><Th>Actions</Th></tr></thead><tbody>{rows.map(r=><tr key={r.customer_id} className="border-t border-slate-100 dark:border-slate-800"><Td><Link className="font-medium hover:text-indigo-600" href={`/payments/dues/customers/${r.customer_id}`}>{r.customer_name}</Link></Td><Td>{r.mobile ?? "—"}</Td><Td className="font-medium">{formatMoney(r.total_due)}</Td><Td className={Number(r.overdue_amount)>0?"text-rose-500":""}>{formatMoney(r.overdue_amount)}</Td><Td>{formatDate(r.oldest_due)}</Td><Td>{formatDate(r.last_payment)}</Td><Td><DueStatusBadge status={r.status}/></Td><Td><div className="flex gap-1"><button onClick={()=>onPay(r.customer_id)} className="h-7 rounded border border-slate-200 px-2 dark:border-slate-700">Receive Payment</button><button onClick={()=>onRemind(r.customer_id)} className="grid size-7 place-items-center rounded border border-slate-200 dark:border-slate-700" aria-label="Send reminder"><MoreVertical className="size-3"/></button></div></Td></tr>)}</tbody></table></div>;
}
export function SupplierDueTable({ rows, onPay }: { rows:SupplierDueRow[]; onPay:(id:string)=>void }) {
  if (!rows.length) return <Empty text="No supplier payables found"/>;
  return <div className="overflow-x-auto"><table className="w-full min-w-[850px] text-left text-[10px]"><thead className="bg-slate-50 text-slate-500 dark:bg-slate-900"><tr><Th>Supplier</Th><Th>Mobile</Th><Th>Total Payable</Th><Th>Overdue</Th><Th>Due Date</Th><Th>Last Payment</Th><Th>Status</Th><Th>Actions</Th></tr></thead><tbody>{rows.map(r=><tr key={r.supplier_id} className="border-t border-slate-100 dark:border-slate-800"><Td><Link className="font-medium hover:text-indigo-600" href={`/payments/dues/suppliers/${r.supplier_id}`}>{r.supplier_name}</Link></Td><Td>{r.mobile ?? "—"}</Td><Td className="font-medium">{formatMoney(r.total_payable)}</Td><Td className={Number(r.overdue_amount)>0?"text-rose-500":""}>{formatMoney(r.overdue_amount)}</Td><Td>{formatDate(r.oldest_due)}</Td><Td>{formatDate(r.last_payment)}</Td><Td><DueStatusBadge status={r.status}/></Td><Td><div className="flex gap-1"><button onClick={()=>onPay(r.supplier_id)} className="h-7 rounded border border-slate-200 px-2 dark:border-slate-700">Make Payment</button><Link href={`/payments/dues/suppliers/${r.supplier_id}`} className="h-7 rounded border border-slate-200 px-2 leading-7 dark:border-slate-700">View Ledger</Link></div></Td></tr>)}</tbody></table></div>;
}
function Th({children}:{children:React.ReactNode}){return <th className="whitespace-nowrap px-3 py-2.5 font-medium">{children}</th>}; function Td({children,className=""}:{children:React.ReactNode;className?:string}){return <td className={`whitespace-nowrap px-3 py-2.5 ${className}`}>{children}</td>};
function Empty({text}:{text:string}){return <div className="grid min-h-56 place-items-center p-8 text-center"><div><p className="text-sm font-semibold">{text}</p><p className="mt-1 text-xs text-slate-400">Try changing the search or filters.</p></div></div>}
```

### NEW FILE: `src/components/dues/due-actions.tsx`

Client orchestration for payment and reminder drawers.

File: src/components/dues/due-actions.tsx

```tsx
"use client";
import { useState } from "react";
import { ReceiveCustomerPaymentDrawer } from "@/components/dues/receive-customer-payment-drawer";
import { MakeSupplierPaymentDrawer } from "@/components/dues/make-supplier-payment-drawer";
import { ReminderDrawer } from "@/components/dues/reminder-drawer";
import { CustomerDueTable, SupplierDueTable } from "@/components/dues/due-table";
import type { CustomerDueRow, SupplierDueRow } from "@/types/dues";

export function CustomerDueActions({ rows }: { rows: CustomerDueRow[] }) {
  const [payId,setPayId]=useState<string|null>(null); const [remindId,setRemindId]=useState<string|null>(null);
  return <><CustomerDueTable rows={rows} onPay={setPayId} onRemind={setRemindId}/><ReceiveCustomerPaymentDrawer customerId={payId} onClose={()=>setPayId(null)}/><ReminderDrawer customerId={remindId} onClose={()=>setRemindId(null)}/></>;
}
export function SupplierDueActions({ rows }: { rows: SupplierDueRow[] }) {
  const [payId,setPayId]=useState<string|null>(null);
  return <><SupplierDueTable rows={rows} onPay={setPayId}/><MakeSupplierPaymentDrawer supplierId={payId} onClose={()=>setPayId(null)}/></>;
}
```

### NEW FILE: `src/components/dues/receive-customer-payment-drawer.tsx`

Customer payment drawer using real outstanding invoices.

File: src/components/dues/receive-customer-payment-drawer.tsx

```tsx
"use client";
import { useEffect, useMemo, useState, useTransition } from "react";
import { X } from "lucide-react";
import { Button, Field, Input, Select, Textarea } from "@/components/ui/primitives";
import { formatDate, formatMoney } from "@/components/dues/dues-ui";
import { useBillnivo } from "@/providers/billnivo-provider";
import { loadCustomerDueInvoicesAction, receiveCustomerDuePaymentAction } from "@/services/dues/mutations";
import type { DueInvoice, DuePaymentMethod } from "@/types/dues";

type Customer = { id:string; name:string; mobile:string|null; email:string|null };
export function ReceiveCustomerPaymentDrawer({ customerId, onClose }: { customerId:string|null; onClose:()=>void }) {
  const { addToast } = useBillnivo(); const [pending,startTransition]=useTransition();
  const [customer,setCustomer]=useState<Customer|null>(null); const [invoices,setInvoices]=useState<DueInvoice[]>([]); const [invoiceId,setInvoiceId]=useState(""); const [amount,setAmount]=useState(""); const [method,setMethod]=useState<DuePaymentMethod>("cash"); const [reference,setReference]=useState(""); const [notes,setNotes]=useState(""); const [requestKey,setRequestKey]=useState(()=>crypto.randomUUID());
  useEffect(()=>{ if(!customerId)return; startTransition(async()=>{const r=await loadCustomerDueInvoicesAction(customerId); if(!r.ok){addToast("Unable to load customer dues","error",r.message);return;} setCustomer(r.customer as Customer); setInvoices(r.invoices as DueInvoice[]); setInvoiceId(r.invoices[0]?.id??""); setAmount(r.invoices[0]?.due_amount??"");}); },[customerId,addToast]);
  const invoice=invoices.find(x=>x.id===invoiceId); const remaining=useMemo(()=>Math.max(0,Number(invoice?.due_amount??0)-(Number(amount)||0)),[invoice,amount]);
  useEffect(()=>{if(invoice)setAmount(invoice.due_amount)},[invoiceId]);
  if(!customerId)return null;
  function submit(){ if(!customer)return; startTransition(async()=>{const r=await receiveCustomerDuePaymentAction({customerId:customer.id,invoiceId,amount,method,reference,notes,requestKey}); if(!r.ok)return addToast("Payment failed","error",r.message); addToast("Payment recorded successfully","success"); setRequestKey(crypto.randomUUID()); onClose();}); }
  return <div className="fixed inset-0 z-[90] flex justify-end bg-slate-950/40"><div className="h-full w-full max-w-md overflow-y-auto border-l border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-800 dark:bg-[#0b1b28]"><div className="mb-5 flex items-center justify-between"><h2 className="text-lg font-semibold">Receive Payment</h2><button onClick={onClose}><X className="size-5"/></button></div><div className="space-y-4">
    <div className="grid grid-cols-2 gap-3"><div className="rounded-xl border border-slate-200 p-3 dark:border-slate-700"><p className="text-[10px] text-slate-400">Customer</p><p className="mt-1 text-sm font-semibold">{customer?.name??"Loading..."}</p><p className="text-[10px] text-slate-400">{customer?.mobile??""}</p></div><div className="rounded-xl border border-slate-200 p-3 dark:border-slate-700"><p className="text-[10px] text-slate-400">Outstanding</p><p className="mt-1 text-sm font-semibold text-rose-500">{formatMoney(invoice?.due_amount)}</p></div></div>
    <Field label="Outstanding Invoice" required><Select value={invoiceId} onChange={e=>setInvoiceId(e.target.value)}><option value="">Select invoice</option>{invoices.map(i=><option key={i.id} value={i.id}>{i.invoice_number} · {formatMoney(i.due_amount)} · {formatDate(i.due_date)}</option>)}</Select></Field>
    <Field label="Amount Received" required><Input inputMode="decimal" value={amount} onChange={e=>setAmount(e.target.value)} placeholder="0.00"/></Field>
    <Field label="Payment Mode" required><div className="grid grid-cols-4 gap-2">{(["cash","upi","card","bank"] as DuePaymentMethod[]).map(m=><button type="button" key={m} onClick={()=>setMethod(m)} className={`h-9 rounded-md border text-xs capitalize ${method===m?"border-indigo-500 bg-indigo-50 text-indigo-600 dark:bg-indigo-500/10":"border-slate-200 dark:border-slate-700"}`}>{m}</button>)}</div></Field>
    <Field label="Reference (Optional)"><Input value={reference} onChange={e=>setReference(e.target.value)} placeholder="Payment reference"/></Field>
    <Field label="Notes (Optional)"><Textarea maxLength={500} value={notes} onChange={e=>setNotes(e.target.value)} placeholder="Payment notes"/></Field>
    <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-900"><div className="flex items-center justify-between"><span className="text-xs text-slate-400">New Balance</span><span className="font-semibold text-emerald-500">{formatMoney(remaining)}</span></div></div>
    <div className="flex gap-2 pt-2"><Button variant="secondary" className="flex-1" onClick={onClose}>Cancel</Button><Button className="flex-1" loading={pending} onClick={submit}>Receive Payment</Button></div>
  </div></div></div>;
}
```

### NEW FILE: `src/components/dues/make-supplier-payment-drawer.tsx`

Supplier payment drawer using real outstanding purchases.

File: src/components/dues/make-supplier-payment-drawer.tsx

```tsx
"use client";
import { useEffect, useMemo, useState, useTransition } from "react";
import { X } from "lucide-react";
import { Button, Field, Input, Select, Textarea } from "@/components/ui/primitives";
import { formatDate, formatMoney } from "@/components/dues/dues-ui";
import { useBillnivo } from "@/providers/billnivo-provider";
import { loadSupplierDuePurchasesAction, makeSupplierDuePaymentAction } from "@/services/dues/mutations";
import type { DuePaymentMethod, DuePurchase } from "@/types/dues";

type Supplier={id:string;name:string;mobile:string|null;email:string|null};
export function MakeSupplierPaymentDrawer({ supplierId, onClose }: { supplierId:string|null; onClose:()=>void }) {
 const {addToast}=useBillnivo(); const [pending,startTransition]=useTransition(); const [supplier,setSupplier]=useState<Supplier|null>(null); const [purchases,setPurchases]=useState<DuePurchase[]>([]); const [purchaseId,setPurchaseId]=useState(""); const [amount,setAmount]=useState(""); const [method,setMethod]=useState<DuePaymentMethod>("bank"); const [reference,setReference]=useState(""); const [notes,setNotes]=useState("");
 useEffect(()=>{if(!supplierId)return;startTransition(async()=>{const r=await loadSupplierDuePurchasesAction(supplierId);if(!r.ok){addToast("Unable to load supplier payables","error",r.message);return;}setSupplier(r.supplier as Supplier);setPurchases(r.purchases as DuePurchase[]);setPurchaseId(r.purchases[0]?.id??"");setAmount(r.purchases[0]?.due_amount??"");});},[supplierId,addToast]);
 const purchase=purchases.find(x=>x.id===purchaseId); const remaining=useMemo(()=>Math.max(0,Number(purchase?.due_amount??0)-(Number(amount)||0)),[purchase,amount]); useEffect(()=>{if(purchase)setAmount(purchase.due_amount)},[purchaseId]); if(!supplierId)return null;
 function submit(){if(!supplier)return;startTransition(async()=>{const r=await makeSupplierDuePaymentAction({supplierId:supplier.id,purchaseId,amount,method,reference,notes});if(!r.ok)return addToast("Payment failed","error",r.message);addToast("Supplier payment recorded successfully","success");onClose();});}
 return <div className="fixed inset-0 z-[90] flex justify-end bg-slate-950/40"><div className="h-full w-full max-w-md overflow-y-auto border-l border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-800 dark:bg-[#0b1b28]"><div className="mb-5 flex items-center justify-between"><h2 className="text-lg font-semibold">Make Supplier Payment</h2><button onClick={onClose}><X className="size-5"/></button></div><div className="space-y-4">
 <div className="rounded-xl border border-slate-200 p-3 dark:border-slate-700"><p className="text-[10px] text-slate-400">Supplier</p><p className="mt-1 text-sm font-semibold">{supplier?.name??"Loading..."}</p><p className="text-[10px] text-slate-400">{supplier?.mobile??""}</p></div>
 <Field label="Outstanding Purchase" required><Select value={purchaseId} onChange={e=>setPurchaseId(e.target.value)}><option value="">Select purchase</option>{purchases.map(p=><option key={p.id} value={p.id}>{p.purchase_number} · {formatMoney(p.due_amount)} · {formatDate(p.due_date)}</option>)}</Select></Field>
 <Field label="Payment Amount" required><Input inputMode="decimal" value={amount} onChange={e=>setAmount(e.target.value)}/></Field>
 <Field label="Payment Mode" required><Select value={method} onChange={e=>setMethod(e.target.value as DuePaymentMethod)}><option value="cash">Cash</option><option value="upi">UPI</option><option value="card">Card</option><option value="bank">Bank Transfer</option></Select></Field>
 <Field label="Reference (Optional)"><Input value={reference} onChange={e=>setReference(e.target.value)}/></Field><Field label="Notes (Optional)"><Textarea value={notes} onChange={e=>setNotes(e.target.value)}/></Field>
 <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-900"><div className="flex justify-between"><span className="text-xs text-slate-400">New Balance</span><span className="font-semibold text-emerald-500">{formatMoney(remaining)}</span></div></div>
 <div className="flex gap-2"><Button variant="secondary" className="flex-1" onClick={onClose}>Cancel</Button><Button className="flex-1" loading={pending} onClick={submit}>Confirm Payment</Button></div>
 </div></div></div>;
}
```

### NEW FILE: `src/components/dues/reminder-drawer.tsx`

WhatsApp payment reminder drawer and provider-backed send state.

File: src/components/dues/reminder-drawer.tsx

```tsx
"use client";
import { useEffect, useState, useTransition } from "react";
import { MessageCircle, X } from "lucide-react";
import { Button, Field, Input, Select, Textarea } from "@/components/ui/primitives";
import { formatMoney } from "@/components/dues/dues-ui";
import { useBillnivo } from "@/providers/billnivo-provider";
import { loadCustomerDueInvoicesAction, sendDueReminderAction } from "@/services/dues/mutations";
import type { DueInvoice } from "@/types/dues";

type Customer={id:string;name:string;mobile:string|null;email:string|null};
export function ReminderDrawer({ customerId, onClose }: { customerId:string|null; onClose:()=>void }) {
 const {addToast}=useBillnivo(); const [pending,startTransition]=useTransition(); const [customer,setCustomer]=useState<Customer|null>(null); const [invoices,setInvoices]=useState<DueInvoice[]>([]); const [invoiceId,setInvoiceId]=useState(""); const [mobile,setMobile]=useState(""); const [message,setMessage]=useState("");
 useEffect(()=>{if(!customerId)return;startTransition(async()=>{const r=await loadCustomerDueInvoicesAction(customerId);if(!r.ok){addToast("Unable to load reminder details","error",r.message);return;}const c=r.customer as Customer;const inv=(r.invoices??[]) as DueInvoice[];setCustomer(c);setInvoices(inv);setMobile(c.mobile??"");setInvoiceId(inv[0]?.id??"");});},[customerId,addToast]);
 useEffect(()=>{const inv=invoices.find(i=>i.id===invoiceId);if(customer&&inv)setMessage(`Hello ${customer.name},\n\nThis is a reminder that ${formatMoney(inv.due_amount)} is due on invoice ${inv.invoice_number}. Please make payment at your earliest convenience.\n\n— Billnivo`);},[customer,invoiceId,invoices]);
 if(!customerId)return null;
 function submit(){if(!customer)return;startTransition(async()=>{const r=await sendDueReminderAction({customerId:customer.id,invoiceId,mobile,message});if(!r.ok)return addToast("Reminder failed","error",r.message);addToast("Reminder sent successfully","success");onClose();});}
 return <div className="fixed inset-0 z-[95] flex justify-end bg-slate-950/40"><div className="h-full w-full max-w-sm overflow-y-auto border-l border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-800 dark:bg-[#0b1b28]"><div className="mb-5 flex items-center justify-between"><h2 className="text-lg font-semibold">Send Reminder</h2><button onClick={onClose}><X className="size-5"/></button></div><div className="space-y-4"><Field label="Recipient"><Input value={customer?.name??"Loading..."} disabled/></Field><Field label="Outstanding Invoice" required><Select value={invoiceId} onChange={e=>setInvoiceId(e.target.value)}><option value="">Select invoice</option>{invoices.map(i=><option key={i.id} value={i.id}>{i.invoice_number} · {formatMoney(i.due_amount)}</option>)}</Select></Field><Field label="Channel"><div className="flex h-9 items-center gap-2 rounded-md border border-emerald-500 bg-emerald-50 px-3 text-xs text-emerald-700 dark:bg-emerald-500/10"><MessageCircle className="size-4"/>WhatsApp</div></Field><Field label="WhatsApp Mobile" required><Input value={mobile} onChange={e=>setMobile(e.target.value)} placeholder="+919876543210"/></Field><Field label="Message Preview" required><Textarea className="min-h-40" maxLength={1000} value={message} onChange={e=>setMessage(e.target.value)}/></Field><div className="flex gap-2"><Button variant="secondary" className="flex-1" onClick={onClose}>Cancel</Button><Button className="flex-1" loading={pending} onClick={submit}>Send Reminder</Button></div></div></div></div>;
}
```

### NEW FILE: `src/components/dues/ledger-table.tsx`

Reusable debit/credit/running-balance ledger table.

File: src/components/dues/ledger-table.tsx

```tsx
import { formatDate, formatMoney } from "@/components/dues/dues-ui";
import type { DueLedgerRow } from "@/types/dues";
export function DueLedgerTable({ rows }: { rows:DueLedgerRow[] }) {
 if(!rows.length)return <div className="grid min-h-44 place-items-center p-6 text-center"><div><p className="text-sm font-semibold">No ledger activity</p><p className="mt-1 text-xs text-slate-400">Transactions will appear here.</p></div></div>;
 return <div className="overflow-x-auto"><table className="w-full min-w-[720px] text-left text-[10px]"><thead className="bg-slate-50 text-slate-500 dark:bg-slate-900"><tr><Th>Date</Th><Th>Transaction</Th><Th>Reference</Th><Th>Debit</Th><Th>Credit</Th><Th>Balance</Th></tr></thead><tbody>{rows.map((r,i)=><tr key={`${r.occurred_at}-${r.reference}-${i}`} className="border-t border-slate-100 dark:border-slate-800"><Td>{formatDate(r.occurred_at)}</Td><Td>{r.transaction_type}</Td><Td>{r.reference??"—"}</Td><Td>{Number(r.debit)>0?formatMoney(r.debit):"—"}</Td><Td>{Number(r.credit)>0?formatMoney(r.credit):"—"}</Td><Td className="font-medium">{formatMoney(r.balance)}</Td></tr>)}</tbody></table></div>;
}
function Th({children}:{children:React.ReactNode}){return <th className="px-3 py-2.5 font-medium">{children}</th>} function Td({children,className=""}:{children:React.ReactNode;className?:string}){return <td className={`px-3 py-2.5 ${className}`}>{children}</td>}
```

### NEW FILE: `src/components/dues/detail-actions.tsx`

Customer/supplier ledger page payment actions.

File: src/components/dues/detail-actions.tsx

```tsx
"use client";
import { useState } from "react";
import { BellRing, HandCoins } from "lucide-react";
import { Button } from "@/components/ui/primitives";
import { ReceiveCustomerPaymentDrawer } from "@/components/dues/receive-customer-payment-drawer";
import { MakeSupplierPaymentDrawer } from "@/components/dues/make-supplier-payment-drawer";
import { ReminderDrawer } from "@/components/dues/reminder-drawer";
export function CustomerDetailActions({customerId}:{customerId:string}){const[pay,setPay]=useState(false);const[remind,setRemind]=useState(false);return <><div className="flex gap-2"><Button size="sm" onClick={()=>setPay(true)}><HandCoins className="size-3.5"/>Receive Payment</Button><Button size="sm" variant="secondary" onClick={()=>setRemind(true)}><BellRing className="size-3.5"/>Send Reminder</Button></div><ReceiveCustomerPaymentDrawer customerId={pay?customerId:null} onClose={()=>setPay(false)}/><ReminderDrawer customerId={remind?customerId:null} onClose={()=>setRemind(false)}/></>}
export function SupplierDetailActions({supplierId}:{supplierId:string}){const[pay,setPay]=useState(false);return <><Button size="sm" onClick={()=>setPay(true)}><HandCoins className="size-3.5"/>Make Payment</Button><MakeSupplierPaymentDrawer supplierId={pay?supplierId:null} onClose={()=>setPay(false)}/></>}
```

### NEW FILE: `src/components/dues/reminder-history.tsx`

Customer payment-reminder history.

File: src/components/dues/reminder-history.tsx

```tsx
import { MessageCircle } from "lucide-react";
import { formatDate } from "@/components/dues/dues-ui";
import type { ReminderRow } from "@/types/dues";
export function ReminderHistory({rows}:{rows:ReminderRow[]}){if(!rows.length)return <p className="p-4 text-xs text-slate-400">No payment reminders sent yet.</p>;return <div className="divide-y divide-slate-100 dark:divide-slate-800">{rows.map(r=><div key={r.id} className="flex items-start gap-3 p-3"><div className="grid size-8 place-items-center rounded-full bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10"><MessageCircle className="size-4"/></div><div className="min-w-0 flex-1"><div className="flex items-center justify-between gap-2"><p className="text-xs font-medium">{r.invoice_number}</p><span className={`rounded px-2 py-0.5 text-[9px] ${r.status==="sent"?"bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10":"bg-rose-50 text-rose-600 dark:bg-rose-500/10"}`}>{r.status}</span></div><p className="mt-1 text-[10px] text-slate-400">{formatDate(r.created_at)} · {r.recipient}</p><p className="mt-1 line-clamp-2 text-[10px] text-slate-500 dark:text-slate-300">{r.message}</p>{r.error_message&&<p className="mt-1 text-[10px] text-rose-500">{r.error_message}</p>}</div></div>)}</div>}
```

### NEW FILE: `src/app/payments/dues/page.tsx`

Receivables & Payables dashboard.

File: src/app/payments/dues/page.tsx

```tsx
import Link from "next/link";
import { Download, Plus } from "lucide-react";
import { Card } from "@/components/ui/primitives";
import { DueSummaryCards } from "@/components/dues/summary-cards";
import { DueFilters } from "@/components/dues/due-filters";
import { DuePagination } from "@/components/dues/pagination";
import { CustomerDueActions, SupplierDueActions } from "@/components/dues/due-actions";
import { getCustomerDueList, getDueStats, getSupplierDueList } from "@/services/dues/queries";
import type { CustomerDueRow, DueStatus, DueTab, SupplierDueRow } from "@/types/dues";

export default async function DuesPage({searchParams}:{searchParams:Promise<{tab?:DueTab;query?:string;status?:DueStatus;from?:string;to?:string;page?:string}>}){
 const p=await searchParams; const tab:DueTab=p.tab==="suppliers"?"suppliers":"customers"; const filters={query:p.query,status:p.status??"all",dateFrom:p.from,dateTo:p.to,page:Number(p.page??1),pageSize:20};
 const [stats,list]=await Promise.all([getDueStats(),tab==="customers"?getCustomerDueList(filters):getSupplierDueList(filters)]);
 const params:Record<string,string|undefined>={tab,query:p.query,status:p.status,from:p.from,to:p.to,page:p.page};
 return <div className="min-h-[calc(100vh-3.5rem)] bg-slate-50 p-3 dark:bg-[#071521] sm:p-4 md:p-5"><div className="mx-auto max-w-[1500px]"><div className="mb-4 flex flex-col gap-3 md:flex-row md:items-end md:justify-between"><div><div className="mb-2 text-[10px] text-slate-400">Home <span className="mx-1">›</span> Receivables & Payables</div><h1 className="text-xl font-semibold">Receivables & Payables</h1><p className="mt-1 text-[11px] text-slate-400">Track money due from customers and payable to suppliers.</p></div><div className="flex gap-2"><Link href={`/payments/dues/export?${new URLSearchParams(Object.entries(params).filter(([,v])=>Boolean(v)) as [string,string][]).toString()}`} className="inline-flex h-8 items-center gap-2 rounded-md border border-slate-200 bg-white px-3 text-xs dark:border-slate-700 dark:bg-slate-900"><Download className="size-3.5"/>Export</Link><Link href="/payments" className="inline-flex h-8 items-center gap-2 rounded-md bg-gradient-to-r from-indigo-600 to-violet-600 px-3 text-xs font-medium text-white"><Plus className="size-3.5"/>Receive Payment</Link></div></div>
 <div className="mb-3 flex gap-5 border-b border-slate-200 text-xs dark:border-slate-800"><Tab active={tab==="customers"} href="/payments/dues?tab=customers">Customer Receivables</Tab><Tab active={tab==="suppliers"} href="/payments/dues?tab=suppliers">Supplier Payables</Tab></div>
 <DueSummaryCards stats={stats}/><Card className="mt-3 overflow-hidden shadow-sm"><DueFilters tab={tab}/>{tab==="customers"?<CustomerDueActions rows={list.rows as CustomerDueRow[]}/>:<SupplierDueActions rows={list.rows as SupplierDueRow[]}/>}<DuePagination page={list.page} totalPages={list.totalPages} count={list.count} pageSize={list.pageSize} params={params}/></Card></div></div>;
}
function Tab({active,href,children}:{active:boolean;href:string;children:React.ReactNode}){return <Link href={href} className={`border-b-2 px-2 py-2 font-medium ${active?"border-indigo-600 text-indigo-600":"border-transparent text-slate-500"}`}>{children}</Link>}
```

### NEW FILE: `src/app/payments/dues/loading.tsx`

Dashboard loading skeleton.

File: src/app/payments/dues/loading.tsx

```tsx
import { Skeleton } from "@/components/ui/primitives";
export default function Loading(){return <div className="min-h-[calc(100vh-3.5rem)] bg-slate-50 p-5 dark:bg-[#071521]"><div className="mx-auto max-w-[1500px] space-y-4"><Skeleton className="h-16 w-80"/><div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{Array.from({length:4}).map((_,i)=><Skeleton key={i} className="h-24"/>)}</div><Skeleton className="h-[480px]"/></div></div>}
```

### NEW FILE: `src/app/payments/dues/error.tsx`

Dashboard error state.

File: src/app/payments/dues/error.tsx

```tsx
"use client";
import { AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/primitives";
export default function ErrorPage({reset}:{error:Error&{digest?:string};reset:()=>void}){return <div className="grid min-h-[calc(100vh-3.5rem)] place-items-center p-6"><div className="max-w-sm text-center"><AlertTriangle className="mx-auto size-10 text-rose-500"/><h2 className="mt-3 text-lg font-semibold">Unable to load dues</h2><p className="mt-2 text-sm text-slate-400">Something went wrong while loading receivables and payables.</p><Button className="mt-4" onClick={reset}>Try Again</Button></div></div>}
```

### NEW FILE: `src/app/payments/dues/customers/[id]/page.tsx`

Customer receivable ledger and invoice detail view.

File: src/app/payments/dues/customers/[id]/page.tsx

```tsx
import { notFound } from "next/navigation";
import Link from "next/link";
import { Card } from "@/components/ui/primitives";
import { CustomerDetailActions } from "@/components/dues/detail-actions";
import { DueLedgerTable } from "@/components/dues/ledger-table";
import { ReminderHistory } from "@/components/dues/reminder-history";
import { formatDate, formatMoney } from "@/components/dues/dues-ui";
import { getCustomerDueDetail, getCustomerLedger, getCustomerReminderHistory, getOutstandingCustomerInvoices } from "@/services/dues/queries";

export default async function CustomerDuePage({params}:{params:Promise<{id:string}>}){const{id}=await params;const[customer,ledger,invoices,reminders]=await Promise.all([getCustomerDueDetail(id),getCustomerLedger(id),getOutstandingCustomerInvoices(id),getCustomerReminderHistory(id)]);if(!customer)notFound();return <div className="min-h-[calc(100vh-3.5rem)] bg-slate-50 p-3 dark:bg-[#071521] sm:p-4 md:p-5"><div className="mx-auto max-w-[1500px]"><div className="mb-4 flex flex-col gap-3 md:flex-row md:items-end md:justify-between"><div><div className="mb-2 text-[10px] text-slate-400"><Link href="/payments/dues">Receivables & Payables</Link> <span className="mx-1">›</span> Customer Ledger</div><h1 className="text-xl font-semibold">{customer.name}</h1><p className="mt-1 text-[11px] text-slate-400">{customer.mobile??"No mobile"} · Customer receivables ledger</p></div><CustomerDetailActions customerId={customer.id}/></div>
<div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4"><Metric label="Total Due" value={formatMoney(customer.total_due)}/><Metric label="Overdue" value={formatMoney(customer.overdue_amount)} danger/><Metric label="Last Payment" value={formatDate(customer.last_payment)}/><Metric label="Credit Limit" value={formatMoney(customer.credit_limit)}/></div>
<div className="mt-3 grid gap-3 xl:grid-cols-[1fr_360px]"><div className="space-y-3"><Card className="overflow-hidden"><div className="border-b border-slate-200 px-4 py-3 dark:border-slate-800"><h2 className="text-sm font-semibold">Customer Ledger</h2><p className="mt-0.5 text-[10px] text-slate-400">Debit increases receivable. Credit reduces receivable.</p></div><DueLedgerTable rows={ledger}/></Card><Card className="overflow-hidden"><div className="border-b border-slate-200 px-4 py-3 dark:border-slate-800"><h2 className="text-sm font-semibold">Outstanding Invoices</h2></div><div className="overflow-x-auto"><table className="w-full min-w-[680px] text-left text-[10px]"><thead className="bg-slate-50 text-slate-500 dark:bg-slate-900"><tr><th className="px-3 py-2">Invoice</th><th>Date</th><th>Due Date</th><th>Total</th><th>Paid</th><th>Due</th></tr></thead><tbody>{invoices.map(i=><tr key={i.id} className="border-t border-slate-100 dark:border-slate-800"><td className="px-3 py-2"><Link className="text-indigo-600" href={`/invoices/${i.id}`}>{i.invoice_number}</Link></td><td>{formatDate(i.invoice_date)}</td><td>{formatDate(i.due_date)}</td><td>{formatMoney(i.total_amount)}</td><td>{formatMoney(i.paid_amount)}</td><td className="font-medium text-rose-500">{formatMoney(i.due_amount)}</td></tr>)}</tbody></table>{!invoices.length&&<p className="p-4 text-xs text-slate-400">No outstanding invoices.</p>}</div></Card></div><Card className="overflow-hidden self-start"><div className="border-b border-slate-200 px-4 py-3 dark:border-slate-800"><h2 className="text-sm font-semibold">Recent Reminders</h2></div><ReminderHistory rows={reminders}/></Card></div></div></div>}
function Metric({label,value,danger}:{label:string;value:string;danger?:boolean}){return <Card className="p-4"><p className="text-[10px] text-slate-400">{label}</p><p className={`mt-1 text-base font-semibold ${danger?"text-rose-500":""}`}>{value}</p></Card>}
```

### NEW FILE: `src/app/payments/dues/suppliers/[id]/page.tsx`

Supplier payable ledger and purchase detail view.

File: src/app/payments/dues/suppliers/[id]/page.tsx

```tsx
import { notFound } from "next/navigation";
import Link from "next/link";
import { Card } from "@/components/ui/primitives";
import { SupplierDetailActions } from "@/components/dues/detail-actions";
import { DueLedgerTable } from "@/components/dues/ledger-table";
import { formatDate, formatMoney } from "@/components/dues/dues-ui";
import { getOutstandingSupplierPurchases, getSupplierDueDetail, getSupplierLedger } from "@/services/dues/queries";

export default async function SupplierDuePage({params}:{params:Promise<{id:string}>}){const{id}=await params;const[supplier,ledger,purchases]=await Promise.all([getSupplierDueDetail(id),getSupplierLedger(id),getOutstandingSupplierPurchases(id)]);if(!supplier)notFound();return <div className="min-h-[calc(100vh-3.5rem)] bg-slate-50 p-3 dark:bg-[#071521] sm:p-4 md:p-5"><div className="mx-auto max-w-[1500px]"><div className="mb-4 flex flex-col gap-3 md:flex-row md:items-end md:justify-between"><div><div className="mb-2 text-[10px] text-slate-400"><Link href="/payments/dues?tab=suppliers">Receivables & Payables</Link> <span className="mx-1">›</span> Supplier Ledger</div><h1 className="text-xl font-semibold">{supplier.name}</h1><p className="mt-1 text-[11px] text-slate-400">{supplier.mobile??"No mobile"} · Supplier payable ledger</p></div><SupplierDetailActions supplierId={supplier.id}/></div>
<div className="grid gap-3 sm:grid-cols-3"><Metric label="Total Payable" value={formatMoney(supplier.total_payable)}/><Metric label="Overdue" value={formatMoney(supplier.overdue_amount)} danger/><Metric label="Last Payment" value={formatDate(supplier.last_payment)}/></div>
<div className="mt-3 space-y-3"><Card className="overflow-hidden"><div className="border-b border-slate-200 px-4 py-3 dark:border-slate-800"><h2 className="text-sm font-semibold">Supplier Ledger</h2><p className="mt-0.5 text-[10px] text-slate-400">Debit increases payable. Credit reduces payable.</p></div><DueLedgerTable rows={ledger}/></Card><Card className="overflow-hidden"><div className="border-b border-slate-200 px-4 py-3 dark:border-slate-800"><h2 className="text-sm font-semibold">Outstanding Purchases</h2></div><div className="overflow-x-auto"><table className="w-full min-w-[680px] text-left text-[10px]"><thead className="bg-slate-50 text-slate-500 dark:bg-slate-900"><tr><th className="px-3 py-2">Purchase</th><th>Date</th><th>Due Date</th><th>Total</th><th>Paid</th><th>Balance</th></tr></thead><tbody>{purchases.map(p=><tr key={p.id} className="border-t border-slate-100 dark:border-slate-800"><td className="px-3 py-2"><Link className="text-indigo-600" href={`/purchases/${p.id}`}>{p.purchase_number}</Link></td><td>{formatDate(p.purchase_date)}</td><td>{formatDate(p.due_date)}</td><td>{formatMoney(p.total_amount)}</td><td>{formatMoney(p.paid_amount)}</td><td className="font-medium text-rose-500">{formatMoney(p.due_amount)}</td></tr>)}</tbody></table>{!purchases.length&&<p className="p-4 text-xs text-slate-400">No outstanding purchases.</p>}</div></Card></div></div></div>}
function Metric({label,value,danger}:{label:string;value:string;danger?:boolean}){return <Card className="p-4"><p className="text-[10px] text-slate-400">{label}</p><p className={`mt-1 text-base font-semibold ${danger?"text-rose-500":""}`}>{value}</p></Card>}
```

### NEW FILE: `src/app/payments/dues/export/route.ts`

CSV export for customer or supplier dues.

File: src/app/payments/dues/export/route.ts

```ts
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { requireDueContext } from "@/services/dues/auth";

function csvCell(value: unknown) { const s=String(value??""); return `"${s.replace(/"/g,'""')}"`; }
export async function GET(request: Request){
 const context=await requireDueContext("read"); const url=new URL(request.url); const tab=url.searchParams.get("tab")==="suppliers"?"suppliers":"customers"; const supabase=await createClient();
 const common={p_shop_id:context.shopId,p_search:url.searchParams.get("query")||null,p_status:url.searchParams.get("status")||"all",p_date_from:url.searchParams.get("from")||null,p_date_to:url.searchParams.get("to")||null,p_offset:0,p_limit:5000};
 const {data,error}=await supabase.rpc(tab==="customers"?"billnivo_customer_due_list":"billnivo_supplier_due_list",common); if(error){console.error("Due export failed",error);return NextResponse.json({message:"Unable to export dues."},{status:500});}
 const rows=(data??[]) as Record<string,unknown>[]; const headers=tab==="customers"?["Customer","Mobile","Total Due","Overdue","Oldest Due","Last Payment","Status"]:["Supplier","Mobile","Total Payable","Overdue","Oldest Due","Last Payment","Status"];
 const keys=tab==="customers"?["customer_name","mobile","total_due","overdue_amount","oldest_due","last_payment","status"]:["supplier_name","mobile","total_payable","overdue_amount","oldest_due","last_payment","status"];
 const csv=[headers.map(csvCell).join(","),...rows.map(r=>keys.map(k=>csvCell(r[k])).join(","))].join("\n");
 return new NextResponse(csv,{headers:{"content-type":"text/csv; charset=utf-8","content-disposition":`attachment; filename="billnivo-${tab}-dues.csv"`}});
}
```

### UPDATE FILE: `src/app/payments/page.tsx`

Adds a direct Receivables & Payables entry point while preserving the existing Payments module.

File: src/app/payments/page.tsx

```tsx
import { Download, Landmark, Printer } from "lucide-react";
import Link from "next/link";
import { PaymentFilters } from "@/components/payments/payment-filters";
import { PaymentPagination } from "@/components/payments/payment-pagination";
import { PaymentStatsCards } from "@/components/payments/payment-stats";
import { PaymentTable } from "@/components/payments/payment-table";
import { PaymentsClientActions } from "@/components/payments/payments-client-actions";
import { Card } from "@/components/ui/primitives";
import { getPaymentCashiers, getPaymentList, getPaymentStats } from "@/services/payments/queries";
import type { PaymentDisplayStatus, PaymentMethod } from "@/types/payment";

export default async function PaymentsPage({searchParams}:{searchParams:Promise<{query?:string;status?:PaymentDisplayStatus;method?:PaymentMethod;from?:string;to?:string;cashier?:string;page?:string}>}){
 const p=await searchParams;
 const [list,stats,cashiers]=await Promise.all([
  getPaymentList({query:p.query,status:p.status??"all",method:p.method??"all",dateFrom:p.from,dateTo:p.to,cashierId:p.cashier,page:Number(p.page??1),pageSize:20}),
  getPaymentStats(),
  getPaymentCashiers(),
 ]);
 return <div className="min-h-[calc(100vh-3.5rem)] bg-slate-50 p-3 dark:bg-[#071521] sm:p-4 md:p-5"><div className="mx-auto max-w-[1500px]"><div className="mb-4 flex flex-col gap-3 md:flex-row md:items-end md:justify-between"><div><div className="mb-2 text-[10px] text-slate-400">Home <span className="mx-1">›</span> Payments</div><h1 className="text-xl font-semibold">Payments</h1><p className="mt-1 text-[11px] text-slate-400">Track received payments, pending dues and payment history.</p></div><div className="flex flex-wrap gap-2"><Link href="/payments/dues" className="inline-flex h-8 items-center gap-2 rounded-md border border-slate-200 bg-white px-3 text-xs dark:border-slate-700 dark:bg-slate-900"><Landmark className="size-3.5"/>Receivables & Payables</Link><Link href={`/payments/export?${new URLSearchParams(Object.entries(p).filter(([,v])=>Boolean(v)) as [string,string][]).toString()}`} className="inline-flex h-8 items-center gap-2 rounded-md border border-slate-200 bg-white px-3 text-xs dark:border-slate-700 dark:bg-slate-900"><Download className="size-3.5"/>Export</Link><Link href="/payments/print" target="_blank" className="inline-flex h-8 items-center gap-2 rounded-md border border-slate-200 bg-white px-3 text-xs dark:border-slate-700 dark:bg-slate-900"><Printer className="size-3.5"/>Print Receipts</Link><PaymentsClientActions/></div></div><PaymentStatsCards stats={stats}/><Card className="mt-3 overflow-hidden shadow-sm"><PaymentFilters cashiers={cashiers}/><PaymentTable payments={list.payments}/><PaymentPagination page={list.page} pageSize={list.pageSize} count={list.count} totalPages={list.totalPages} params={p}/></Card></div></div>
}
```

## 10. Exact path before every code block

Every code block above is preceded by its exact target path and whether it is a new or updated file.

## 11. Supabase SELECT logic

All reads first resolve the authenticated `shop_users` membership. Dashboard/list reads use PostgreSQL RPCs so sums, overdue classification, search and pagination happen in the database. Customer detail reads join the existing invoices/payments model; supplier detail reads use purchases/supplier_payments. No global business-data query is used.

## 12. Supabase INSERT logic

Customer payments reuse the existing atomic `billnivo_receive_payment` RPC, which inserts `payments` rows and updates invoice paid/due status together. Supplier payments reuse the existing atomic `billnivo_record_supplier_payment` RPC. Reminder sends insert `invoice_deliveries(status='processing', purpose='payment_reminder')`, call the existing server-side WhatsApp provider, then update the same delivery row to `sent` or `failed`.

## 13. Supabase UPDATE logic

The due module does not directly edit accounting history. Invoice and purchase balances are updated only by their existing transactional payment RPCs. Reminder rows are updated only to transition provider delivery state (`processing` -> `sent` / `failed`).

## 14. DELETE/archive logic

No accounting transaction is hard-deleted by this module. Invoices, purchases, payments and reminder history remain auditable. Customer/supplier archive behavior stays in the existing Customer/Supplier modules rather than being duplicated here.

## 15. Search/filter/pagination logic

Search runs in PostgreSQL against customer/supplier name, mobile and email. Due-status classification is database-side: overdue, due soon (next 7 days), partial, due and paid. Date filters target invoice/purchase due dates. Pagination uses `p_offset` + `p_limit`; the browser never downloads all records for normal list navigation.

## 16. Authentication and shop_id isolation

```text
Supabase Auth user
   -> shop_users (active membership)
   -> shop_id / branch_id / role
   -> server query / mutation
   -> existing RLS + RPC role verification
```

The browser never submits a trusted `shop_id`. Customer payments are allowed for owner/admin/manager/cashier/accountant. Supplier payments are restricted to owner/admin/manager/accountant. Inventory-only users are denied access to this accounting module.

## 17. Required RLS policies

The project already has RLS policies for payments, invoices, customers, purchases, suppliers, supplier payments and invoice deliveries from the existing Billnivo migrations. This migration does not weaken them. Its `SECURITY DEFINER` reporting functions independently call `billnivo_has_shop_role(...)` before reading tenant data.

## DATABASE CHANGES REQUIRED

The supplied base schema has `purchases.due_date`, but `invoices` does not contain a due date. A customer-overdue feature cannot be implemented correctly without one. This migration therefore adds `invoices.due_date`. Existing completed invoices are backfilled to their invoice date, meaning they are considered immediately due until you introduce a separate customer credit-term policy. Future invoices default to `current_date` unless POS/invoice creation supplies a more specific due date.

`invoice_deliveries` already stores channel, recipient, message and delivery state, but it cannot distinguish an invoice send from a payment reminder. The migration therefore adds a `purpose` discriminator instead of creating a duplicate reminders table.

File: supabase/migrations/20260811_receivables_payables.sql

```sql
-- BILLNIVO Receivables & Payables Management
-- This migration reuses customers/invoices/payments and suppliers/purchases/supplier_payments.
-- It adds the missing invoice due date and a purpose discriminator for reminder history.

alter table public.invoices add column if not exists due_date date;
update public.invoices set due_date = invoice_date::date where due_date is null and status = 'completed';
alter table public.invoices alter column due_date set default current_date;

alter table public.invoice_deliveries add column if not exists purpose varchar(30) not null default 'invoice';
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'invoice_deliveries_purpose_check') then
    alter table public.invoice_deliveries add constraint invoice_deliveries_purpose_check check (purpose in ('invoice','payment_reminder'));
  end if;
end $$;

create index if not exists invoices_shop_due_date_idx on public.invoices(shop_id, due_date, customer_id) where status='completed' and due_amount>0;
create index if not exists purchases_shop_due_date_idx on public.purchases(shop_id, due_date, supplier_id) where status<>'cancelled' and due_amount>0;
create index if not exists invoice_deliveries_shop_purpose_idx on public.invoice_deliveries(shop_id, purpose, created_at desc);

-- Existing RLS remains the final table-level boundary. These functions also verify auth.uid() membership.

create or replace function public.billnivo_due_stats(p_shop_id uuid)
returns table(
  customer_due numeric,
  overdue_customer_due numeric,
  customer_overdue_count bigint,
  supplier_payable numeric,
  overdue_supplier_payable numeric,
  supplier_overdue_count bigint
)
language plpgsql stable security definer set search_path=public,pg_temp as $$
begin
  if not public.billnivo_has_shop_role(p_shop_id,array['owner','admin','manager','cashier','accountant']) then
    raise exception 'permission denied' using errcode='42501';
  end if;
  return query
  with customer_balances as (
    select c.id,
      greatest(c.opening_balance
        + coalesce((select sum(i.due_amount) from public.invoices i where i.shop_id=p_shop_id and i.customer_id=c.id and i.status='completed'),0)
        - coalesce((select sum(p.amount) from public.payments p where p.shop_id=p_shop_id and p.customer_id=c.id and p.invoice_id is null and p.status='completed'),0),0) as total_due,
      coalesce((select sum(i.due_amount) from public.invoices i where i.shop_id=p_shop_id and i.customer_id=c.id and i.status='completed' and i.due_amount>0 and i.due_date<current_date),0) as overdue
    from public.customers c where c.shop_id=p_shop_id and c.is_active=true
  ), supplier_balances as (
    select s.id,
      greatest(s.opening_balance
        + coalesce((select sum(pu.due_amount) from public.purchases pu where pu.shop_id=p_shop_id and pu.supplier_id=s.id and pu.status<>'cancelled'),0)
        - coalesce((select sum(sp.amount) from public.supplier_payments sp where sp.shop_id=p_shop_id and sp.supplier_id=s.id and sp.purchase_id is null),0),0) as total_due,
      coalesce((select sum(pu.due_amount) from public.purchases pu where pu.shop_id=p_shop_id and pu.supplier_id=s.id and pu.status<>'cancelled' and pu.due_amount>0 and pu.due_date<current_date),0) as overdue
    from public.suppliers s where s.shop_id=p_shop_id and s.is_active=true
  )
  select
    coalesce((select sum(total_due) from customer_balances),0),
    coalesce((select sum(overdue) from customer_balances),0),
    coalesce((select count(*) from customer_balances where overdue>0),0),
    coalesce((select sum(total_due) from supplier_balances),0),
    coalesce((select sum(overdue) from supplier_balances),0),
    coalesce((select count(*) from supplier_balances where overdue>0),0);
end $$;

create or replace function public.billnivo_customer_due_list(
  p_shop_id uuid,p_search text default null,p_status text default 'all',p_date_from date default null,p_date_to date default null,p_offset integer default 0,p_limit integer default 20
) returns table(
  customer_id uuid,customer_name varchar,mobile varchar,total_due numeric,overdue_amount numeric,oldest_due date,last_payment timestamptz,status text,total_count bigint
) language plpgsql stable security definer set search_path=public,pg_temp as $$
begin
  if not public.billnivo_has_shop_role(p_shop_id,array['owner','admin','manager','cashier','accountant']) then raise exception 'permission denied' using errcode='42501'; end if;
  return query
  with base as (
    select c.id,c.name,c.mobile,
      greatest(c.opening_balance + coalesce(inv.total_due,0) - coalesce(unalloc.unallocated_paid,0),0) as due,
      coalesce(inv.overdue,0) as overdue,
      inv.oldest,
      pay.last_pay,
      coalesce(inv.has_due_soon,false) as has_due_soon,
      coalesce(inv.has_partial,false) as has_partial
    from public.customers c
    left join lateral (
      select
        sum(i.due_amount) as total_due,
        sum(i.due_amount) filter(where i.due_amount>0 and i.due_date<current_date) as overdue,
        min(i.due_date) filter(where i.due_amount>0) as oldest,
        bool_or(i.due_amount>0 and i.due_date between current_date and current_date+7) as has_due_soon,
        bool_or(i.due_amount>0 and i.paid_amount>0) as has_partial
      from public.invoices i
      where i.shop_id=p_shop_id and i.customer_id=c.id and i.status='completed'
        and (p_date_from is null or i.due_date>=p_date_from)
        and (p_date_to is null or i.due_date<=p_date_to)
    ) inv on true
    left join lateral (
      select sum(px.amount) as unallocated_paid from public.payments px
      where px.shop_id=p_shop_id and px.customer_id=c.id and px.invoice_id is null and px.status='completed'
    ) unalloc on true
    left join lateral (
      select max(pm.payment_date) as last_pay from public.payments pm
      where pm.shop_id=p_shop_id and pm.customer_id=c.id and pm.status='completed'
    ) pay on true
    where c.shop_id=p_shop_id and c.is_active=true
      and (p_search is null or c.name ilike '%'||p_search||'%' or c.mobile ilike '%'||p_search||'%' or c.email ilike '%'||p_search||'%')
  ), classified as (
    select *, case when due<=0 then 'paid' when overdue>0 then 'overdue' when has_due_soon then 'due_soon' when has_partial then 'partial' else 'due' end::text as due_status from base
  )
  select id,name,mobile,due,overdue,oldest,last_pay,due_status,count(*) over()
  from classified where (due>0 or p_status='paid') and (p_status='all' or due_status=p_status)
  order by case due_status when 'overdue' then 1 when 'due_soon' then 2 when 'partial' then 3 else 4 end, oldest nulls last, name
  offset greatest(p_offset,0) limit least(greatest(p_limit,1),5000);
end $$;

create or replace function public.billnivo_supplier_due_list(
  p_shop_id uuid,p_search text default null,p_status text default 'all',p_date_from date default null,p_date_to date default null,p_offset integer default 0,p_limit integer default 20
) returns table(
  supplier_id uuid,supplier_name varchar,mobile varchar,total_payable numeric,overdue_amount numeric,oldest_due date,last_payment timestamptz,status text,total_count bigint
) language plpgsql stable security definer set search_path=public,pg_temp as $$
begin
  if not public.billnivo_has_shop_role(p_shop_id,array['owner','admin','manager','cashier','accountant']) then raise exception 'permission denied' using errcode='42501'; end if;
  return query
  with base as (
    select s.id,s.name,s.mobile,
      greatest(s.opening_balance + coalesce(pur.total_due,0) - coalesce(unalloc.unallocated_paid,0),0) as due,
      coalesce(pur.overdue,0) as overdue,
      pur.oldest,
      pay.last_pay,
      coalesce(pur.has_due_soon,false) as has_due_soon,
      coalesce(pur.has_partial,false) as has_partial
    from public.suppliers s
    left join lateral (
      select
        sum(pu.due_amount) as total_due,
        sum(pu.due_amount) filter(where pu.due_amount>0 and pu.due_date<current_date) as overdue,
        min(pu.due_date) filter(where pu.due_amount>0) as oldest,
        bool_or(pu.due_amount>0 and pu.due_date between current_date and current_date+7) as has_due_soon,
        bool_or(pu.due_amount>0 and pu.paid_amount>0) as has_partial
      from public.purchases pu
      where pu.shop_id=p_shop_id and pu.supplier_id=s.id and pu.status<>'cancelled'
        and (p_date_from is null or pu.due_date>=p_date_from)
        and (p_date_to is null or pu.due_date<=p_date_to)
    ) pur on true
    left join lateral (
      select sum(spx.amount) as unallocated_paid from public.supplier_payments spx
      where spx.shop_id=p_shop_id and spx.supplier_id=s.id and spx.purchase_id is null
    ) unalloc on true
    left join lateral (
      select max(sp.payment_date) as last_pay from public.supplier_payments sp
      where sp.shop_id=p_shop_id and sp.supplier_id=s.id
    ) pay on true
    where s.shop_id=p_shop_id and s.is_active=true
      and (p_search is null or s.name ilike '%'||p_search||'%' or s.mobile ilike '%'||p_search||'%' or s.email ilike '%'||p_search||'%')
  ), classified as (
    select *, case when due<=0 then 'paid' when overdue>0 then 'overdue' when has_due_soon then 'due_soon' when has_partial then 'partial' else 'due' end::text as due_status from base
  )
  select id,name,mobile,due,overdue,oldest,last_pay,due_status,count(*) over()
  from classified where (due>0 or p_status='paid') and (p_status='all' or due_status=p_status)
  order by case due_status when 'overdue' then 1 when 'due_soon' then 2 when 'partial' then 3 else 4 end, oldest nulls last, name
  offset greatest(p_offset,0) limit least(greatest(p_limit,1),5000);
end $$;

create or replace function public.billnivo_customer_due_detail(p_shop_id uuid,p_customer_id uuid)
returns table(id uuid,name varchar,mobile varchar,email varchar,opening_balance numeric,credit_limit numeric,total_due numeric,overdue_amount numeric,last_payment timestamptz)
language plpgsql stable security definer set search_path=public,pg_temp as $$
begin
 if not public.billnivo_has_shop_role(p_shop_id,array['owner','admin','manager','cashier','accountant']) then raise exception 'permission denied' using errcode='42501'; end if;
 return query select c.id,c.name,c.mobile,c.email,c.opening_balance,c.credit_limit,
  greatest(c.opening_balance+coalesce((select sum(i.due_amount) from public.invoices i where i.shop_id=p_shop_id and i.customer_id=c.id and i.status='completed'),0)-coalesce((select sum(p.amount) from public.payments p where p.shop_id=p_shop_id and p.customer_id=c.id and p.invoice_id is null and p.status='completed'),0),0),
  coalesce((select sum(i.due_amount) from public.invoices i where i.shop_id=p_shop_id and i.customer_id=c.id and i.status='completed' and i.due_amount>0 and i.due_date<current_date),0),
  (select max(p.payment_date) from public.payments p where p.shop_id=p_shop_id and p.customer_id=c.id and p.status='completed')
 from public.customers c where c.shop_id=p_shop_id and c.id=p_customer_id;
end $$;

create or replace function public.billnivo_supplier_due_detail(p_shop_id uuid,p_supplier_id uuid)
returns table(id uuid,name varchar,mobile varchar,email varchar,opening_balance numeric,total_payable numeric,overdue_amount numeric,last_payment timestamptz)
language plpgsql stable security definer set search_path=public,pg_temp as $$
begin
 if not public.billnivo_has_shop_role(p_shop_id,array['owner','admin','manager','cashier','accountant']) then raise exception 'permission denied' using errcode='42501'; end if;
 return query select s.id,s.name,s.mobile,s.email,s.opening_balance,
  greatest(s.opening_balance+coalesce((select sum(pu.due_amount) from public.purchases pu where pu.shop_id=p_shop_id and pu.supplier_id=s.id and pu.status<>'cancelled'),0)-coalesce((select sum(sp.amount) from public.supplier_payments sp where sp.shop_id=p_shop_id and sp.supplier_id=s.id and sp.purchase_id is null),0),0),
  coalesce((select sum(pu.due_amount) from public.purchases pu where pu.shop_id=p_shop_id and pu.supplier_id=s.id and pu.status<>'cancelled' and pu.due_amount>0 and pu.due_date<current_date),0),
  (select max(sp.payment_date) from public.supplier_payments sp where sp.shop_id=p_shop_id and sp.supplier_id=s.id)
 from public.suppliers s where s.shop_id=p_shop_id and s.id=p_supplier_id;
end $$;

create or replace function public.billnivo_customer_due_ledger(p_shop_id uuid,p_customer_id uuid)
returns table(occurred_at timestamptz,transaction_type text,reference text,debit numeric,credit numeric,balance numeric,notes text)
language plpgsql stable security definer set search_path=public,pg_temp as $$
begin
 if not public.billnivo_has_shop_role(p_shop_id,array['owner','admin','manager','cashier','accountant']) then raise exception 'permission denied' using errcode='42501'; end if;
 return query
 with raw as (
  select c.created_at as at,'Opening Balance'::text as typ,'OPEN'::text as ref,c.opening_balance::numeric as dr,0::numeric as cr,'Opening balance'::text as nt,1 as seq from public.customers c where c.shop_id=p_shop_id and c.id=p_customer_id and c.opening_balance<>0
  union all
  select i.invoice_date,'Invoice',i.invoice_number::text,i.total_amount,0::numeric,i.notes,2 from public.invoices i where i.shop_id=p_shop_id and i.customer_id=p_customer_id and i.status='completed'
  union all
  select p.payment_date,'Payment Received',coalesce(p.payment_number,p.reference_number,'PAY')::text,0::numeric,p.amount,p.notes,3 from public.payments p where p.shop_id=p_shop_id and p.customer_id=p_customer_id and p.status='completed'
 )
 select at,typ,ref,dr,cr,sum(dr-cr) over(order by at,seq,ref rows unbounded preceding),nt from raw order by at,seq,ref;
end $$;

create or replace function public.billnivo_supplier_due_ledger(p_shop_id uuid,p_supplier_id uuid)
returns table(occurred_at timestamptz,transaction_type text,reference text,debit numeric,credit numeric,balance numeric,notes text)
language plpgsql stable security definer set search_path=public,pg_temp as $$
begin
 if not public.billnivo_has_shop_role(p_shop_id,array['owner','admin','manager','cashier','accountant']) then raise exception 'permission denied' using errcode='42501'; end if;
 return query
 with raw as (
  select s.created_at as at,'Opening Balance'::text as typ,'OPEN'::text as ref,s.opening_balance::numeric as dr,0::numeric as cr,'Opening balance'::text as nt,1 as seq from public.suppliers s where s.shop_id=p_shop_id and s.id=p_supplier_id and s.opening_balance<>0
  union all
  select pu.purchase_date::timestamptz,'Purchase',pu.purchase_number::text,pu.total_amount,0::numeric,pu.notes,2 from public.purchases pu where pu.shop_id=p_shop_id and pu.supplier_id=p_supplier_id and pu.status<>'cancelled'
  union all
  select sp.payment_date,'Supplier Payment',coalesce(sp.reference_number,'PAY')::text,0::numeric,sp.amount,sp.notes,3 from public.supplier_payments sp where sp.shop_id=p_shop_id and sp.supplier_id=p_supplier_id
 )
 select at,typ,ref,dr,cr,sum(dr-cr) over(order by at,seq,ref rows unbounded preceding),nt from raw order by at,seq,ref;
end $$;

create or replace function public.billnivo_customer_reminder_history(p_shop_id uuid,p_customer_id uuid)
returns table(id uuid,created_at timestamptz,delivery_type varchar,recipient varchar,message text,status varchar,invoice_id uuid,invoice_number varchar,error_message text)
language plpgsql stable security definer set search_path=public,pg_temp as $$
begin
 if not public.billnivo_has_shop_role(p_shop_id,array['owner','admin','manager','cashier','accountant']) then raise exception 'permission denied' using errcode='42501'; end if;
 return query select d.id,d.created_at,d.delivery_type,d.recipient,d.message,d.status,i.id,i.invoice_number,d.error_message
 from public.invoice_deliveries d join public.invoices i on i.id=d.invoice_id and i.shop_id=d.shop_id
 where d.shop_id=p_shop_id and i.customer_id=p_customer_id and d.purpose='payment_reminder'
 order by d.created_at desc limit 100;
end $$;

revoke all on function public.billnivo_due_stats(uuid) from public;
revoke all on function public.billnivo_customer_due_list(uuid,text,text,date,date,integer,integer) from public;
revoke all on function public.billnivo_supplier_due_list(uuid,text,text,date,date,integer,integer) from public;
revoke all on function public.billnivo_customer_due_detail(uuid,uuid) from public;
revoke all on function public.billnivo_supplier_due_detail(uuid,uuid) from public;
revoke all on function public.billnivo_customer_due_ledger(uuid,uuid) from public;
revoke all on function public.billnivo_supplier_due_ledger(uuid,uuid) from public;
revoke all on function public.billnivo_customer_reminder_history(uuid,uuid) from public;

grant execute on function public.billnivo_due_stats(uuid) to authenticated;
grant execute on function public.billnivo_customer_due_list(uuid,text,text,date,date,integer,integer) to authenticated;
grant execute on function public.billnivo_supplier_due_list(uuid,text,text,date,date,integer,integer) to authenticated;
grant execute on function public.billnivo_customer_due_detail(uuid,uuid) to authenticated;
grant execute on function public.billnivo_supplier_due_detail(uuid,uuid) to authenticated;
grant execute on function public.billnivo_customer_due_ledger(uuid,uuid) to authenticated;
grant execute on function public.billnivo_supplier_due_ledger(uuid,uuid) to authenticated;
grant execute on function public.billnivo_customer_reminder_history(uuid,uuid) to authenticated;
```

## 18. How to run/test the module

1. Make sure the existing Supplier/Purchase and Payment migrations are already applied because this module reuses `billnivo_record_supplier_payment`, `billnivo_receive_payment`, and `billnivo_has_shop_role`.
2. Apply `supabase/migrations/20260811_receivables_payables.sql`.
3. Keep the existing Supabase environment variables configured.
4. Configure the WhatsApp server variables if reminder sending should call Meta Cloud API.
5. Copy the supplied source files into the existing Billnivo project.
6. Run the existing development command: `npm run dev`.
7. Sign in and open `/payments/dues`.
8. Test both Customer Receivables and Supplier Payables tabs with two different shops to verify tenant isolation.

## 19. CRUD / workflow testing checklist

- [ ] Unauthenticated `/payments/dues` redirects to login.
- [ ] Inactive shop membership is rejected.
- [ ] Customer and supplier rows are restricted to authenticated `shop_id`.
- [ ] Total customer due uses real invoices/opening balances.
- [ ] Total supplier payable uses real purchases/opening balances.
- [ ] Overdue calculations use `due_date`.
- [ ] Due Soon status works for the next 7 days.
- [ ] Partial status works when a document has both paid and due amounts.
- [ ] Customer search runs in PostgreSQL.
- [ ] Supplier search runs in PostgreSQL.
- [ ] Status filter works.
- [ ] Due-date range works.
- [ ] Pagination queries only the current page.
- [ ] Customer payment cannot exceed invoice due.
- [ ] Customer payment updates `payments` and `invoices` atomically.
- [ ] Duplicate customer payment submission is protected by the existing idempotency key.
- [ ] Supplier payment cannot exceed purchase due.
- [ ] Supplier payment inserts `supplier_payments` and updates `purchases` atomically.
- [ ] Cashier cannot make supplier payments.
- [ ] Customer ledger debit/credit/running balance is correct.
- [ ] Supplier ledger debit/credit/running balance is correct.
- [ ] Reminder mobile validation works.
- [ ] Reminder stays `failed` if provider rejects the send.
- [ ] Success toast appears only after payment/reminder completion.
- [ ] Reminder history is retained for audit.
- [ ] CSV export is shop scoped.
- [ ] Empty state is shown when no dues match.
- [ ] Loading and error states render.
- [ ] Light and dark themes use existing Billnivo styling.
- [ ] Desktop/tablet/mobile layouts avoid page-level horizontal overflow.
- [ ] No service-role key is exposed.
- [ ] No mock customer/supplier/invoice/payment data is used.
