# Billnivo — Payment Management — Full Next.js + Supabase Implementation

## 1. Analyze the uploaded UI
The reference has four coordinated states: a light Payment dashboard, light Receive Payment + receipt/success state, dark Credit Management dashboard with receive-payment drawer, and dark receipt/processing/failure states. The visual language matches the existing Billnivo shell: compact sidebar/header, indigo primary actions, small KPI cards, dense tables, right-side drawers, rounded bordered cards, status pills, light/dark themes, and responsive tablet handling.

## 2. Identify the module and features
This implementation covers the Payment Dashboard, payment transaction list, database search/filter/date/method/cashier filters, dashboard totals, paid/partial/pending/failed/refunded display states, customer lookup, outstanding-invoice selection, cash/UPI/card/bank/credit/wallet and split payment, remaining balance, duplicate-payment protection, receipt view/print, processing/error/success feedback, empty/loading/error states, CSV export and database pagination.

## 3. Existing Supabase tables required
`shop_users`, `customers`, `invoices`, and `payments` are directly required. `branches` is used through `shop_users.branch_id`. No duplicate payment or customer table is added.

## 4. Database relationships used
`auth.users.id -> shop_users.user_id -> shop_id/branch_id/role`. `customers.id -> invoices.customer_id`. `invoices.id -> payments.invoice_id`. `customers.id -> payments.customer_id`. `payments.created_by -> shop_users.user_id` provides the cashier/receiver name.

## 5. Complete file/folder structure
```text
src/app/payments/
├── page.tsx
├── loading.tsx
├── error.tsx
├── export/route.ts
├── print/page.tsx
└── receipt/[id]/
    ├── page.tsx
    └── print/page.tsx
src/components/payments/
├── payment-ui.tsx
├── payment-stats.tsx
├── payment-filters.tsx
├── payment-table.tsx
├── payment-pagination.tsx
├── receive-payment-drawer.tsx
└── payments-client-actions.tsx
src/services/payments/
├── auth.ts
├── queries.ts
└── mutations.ts
src/types/payment.ts
src/validations/payment.ts
supabase/migrations/20260811_payment_management.sql
```

## 6. Required npm packages
No new package is required. The implementation reuses Next.js, React, Tailwind, Supabase SSR/client and Lucide React already present in Billnivo.

## 7. Installation commands
No installation command is required.

## 8. Environment variables
```env
NEXT_PUBLIC_SUPABASE_URL=...
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=...
```
No service-role key is used or exposed.

## 9. Complete code file-by-file

### NEW FILE: `src/types/payment.ts`
Shared payment, receipt, filter and action types.

File: src/types/payment.ts
```ts
export type ShopRole = "owner" | "admin" | "manager" | "cashier" | "inventory" | "accountant";
export type PaymentMethod = "cash" | "upi" | "card" | "bank" | "credit" | "wallet";
export type PaymentDisplayStatus = "paid" | "partial" | "pending" | "failed" | "refunded";

export interface PaymentShopContext { userId: string; shopId: string; branchId: string | null; role: ShopRole }
export interface PaymentFilters { query?: string; status?: PaymentDisplayStatus | "all"; method?: PaymentMethod | "all"; dateFrom?: string; dateTo?: string; cashierId?: string; page?: number; pageSize?: number }
export interface PaymentListItem {
  id: string; payment_number: string | null; payment_date: string; payment_method: PaymentMethod; amount: string;
  reference_number: string | null; status: string; notes: string | null; invoice_id: string | null; invoice_number: string | null;
  invoice_payment_status: string | null; customer_id: string | null; customer_name: string | null; cashier_name: string | null;
  display_status: PaymentDisplayStatus; total_count: number;
}
export interface PaymentListResult { payments: PaymentListItem[]; count: number; page: number; pageSize: number; totalPages: number }
export interface PaymentStats { total_received: string; cash_total: string; upi_total: string; card_total: string; bank_total: string; credit_outstanding: string; payment_count: number }
export interface PaymentCustomer { id: string; name: string; mobile: string | null; email: string | null; outstanding: string }
export interface OutstandingInvoice { id: string; invoice_number: string; invoice_date: string; total_amount: string; paid_amount: string; due_amount: string; payment_status: string }
export interface PaymentSplit { method: PaymentMethod; amount: string; referenceNumber?: string }
export interface ReceivePaymentValues { customerId: string; invoiceId: string; paymentDate: string; payments: PaymentSplit[]; notes?: string; requestKey: string }
export interface PaymentActionResult { ok: boolean; message: string; id?: string; receiptNumber?: string; fieldErrors?: Record<string, string> }
export interface PaymentReceipt {
  receipt_number: string; payment_date: string; customer_id: string | null; customer_name: string | null; customer_mobile: string | null;
  invoice_id: string | null; invoice_number: string | null; invoice_total: string | null; invoice_paid_amount: string | null;
  invoice_due_amount: string | null; received_by: string | null; total_received: string;
  lines: Array<{ id: string; payment_method: PaymentMethod; amount: string; reference_number: string | null; status: string }>;
}
```

### NEW FILE: `src/validations/payment.ts`
Server-safe receive-payment validation.

File: src/validations/payment.ts
```ts
import type { ReceivePaymentValues } from "@/types/payment";

const methods = new Set(["cash", "upi", "card", "bank", "credit", "wallet"]);
export function validateReceivePayment(values: ReceivePaymentValues) {
  const errors: Record<string, string> = {};
  if (!values.customerId) errors.customerId = "Select a customer.";
  if (!/^[0-9a-f-]{36}$/i.test(values.requestKey ?? "")) errors.requestKey = "Invalid payment request.";
  if (!values.invoiceId) errors.invoiceId = "Select an outstanding invoice.";
  if (!values.paymentDate || Number.isNaN(Date.parse(values.paymentDate))) errors.paymentDate = "Enter a valid payment date.";
  if (!Array.isArray(values.payments) || values.payments.length === 0) errors.payments = "Add at least one payment.";
  let total = 0;
  values.payments?.forEach((line, index) => {
    if (!methods.has(line.method)) errors[`payments.${index}.method`] = "Select a valid payment method.";
    const amount = Number(line.amount);
    if (!Number.isFinite(amount) || amount <= 0) errors[`payments.${index}.amount`] = "Amount must be greater than zero.";
    total += Number.isFinite(amount) ? amount : 0;
  });
  if (total <= 0) errors.payments = "Payment amount must be greater than zero.";
  if ((values.notes ?? "").length > 500) errors.notes = "Notes must be 500 characters or fewer.";
  return Object.keys(errors).length ? { errors } : { data: { ...values, notes: values.notes?.trim() || null } };
}
```

### NEW FILE: `src/services/payments/auth.ts`
Authenticated shop/branch/role resolution for payments.

File: src/services/payments/auth.ts
```ts
import "server-only";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { PaymentShopContext, ShopRole } from "@/types/payment";

export type PaymentPermission = "read" | "receive" | "refund";
const permissions: Record<PaymentPermission, ShopRole[]> = {
  read: ["owner", "admin", "manager", "cashier", "accountant"],
  receive: ["owner", "admin", "manager", "cashier", "accountant"],
  refund: ["owner", "admin", "manager"],
};
export async function requirePaymentContext(permission: PaymentPermission = "read"): Promise<PaymentShopContext> {
  const supabase = await createClient();
  const { data: { user }, error: userError } = await supabase.auth.getUser();
  if (userError || !user) redirect("/login");
  const { data: membership, error } = await supabase.from("shop_users").select("shop_id,branch_id,role,is_active").eq("user_id", user.id).eq("is_active", true).limit(1).maybeSingle();
  if (error) { console.error("Payment membership lookup failed", error); throw new Error("Unable to verify your Billnivo account."); }
  if (!membership) throw new Error("No active shop is assigned to this account.");
  const role = membership.role as ShopRole;
  if (!permissions[permission].includes(role)) throw new Error("You do not have permission to perform this action.");
  return { userId: user.id, shopId: membership.shop_id, branchId: membership.branch_id, role };
}
```

### NEW FILE: `src/services/payments/queries.ts`
Shop-scoped payment reads, dashboard data, customer/invoice lookup and receipts.

File: src/services/payments/queries.ts
```ts
import "server-only";
import { createClient } from "@/lib/supabase/server";
import { requirePaymentContext } from "@/services/payments/auth";
import type { PaymentCustomer, PaymentFilters, PaymentListItem, PaymentListResult, PaymentReceipt, PaymentStats, OutstandingInvoice } from "@/types/payment";

function clean(value?: string) { return (value ?? "").replace(/[%,]/g, " ").trim(); }

export async function getPaymentList(filters: PaymentFilters): Promise<PaymentListResult> {
  const { shopId } = await requirePaymentContext("read");
  const supabase = await createClient();
  const page = Math.max(1, filters.page ?? 1);
  const pageSize = Math.min(100, Math.max(10, filters.pageSize ?? 20));
  const { data, error } = await supabase.rpc("billnivo_payment_list", {
    p_shop_id: shopId,
    p_search: clean(filters.query) || null,
    p_status: filters.status ?? "all",
    p_method: filters.method ?? "all",
    p_date_from: filters.dateFrom || null,
    p_date_to: filters.dateTo || null,
    p_cashier_id: filters.cashierId || null,
    p_offset: (page - 1) * pageSize,
    p_limit: pageSize,
  });
  if (error) { console.error("Payment list failed", error); throw new Error("Unable to load payments."); }
  const payments = (data ?? []) as PaymentListItem[];
  const count = Number(payments[0]?.total_count ?? 0);
  return { payments, count, page, pageSize, totalPages: Math.max(1, Math.ceil(count / pageSize)) };
}

export async function getPaymentStats(): Promise<PaymentStats> {
  const { shopId } = await requirePaymentContext("read");
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("billnivo_payment_stats", { p_shop_id: shopId }).single();
  if (error || !data) { console.error("Payment stats failed", error); throw new Error("Unable to load payment statistics."); }
  return data as PaymentStats;
}

export async function searchPaymentCustomers(query: string): Promise<PaymentCustomer[]> {
  const { shopId } = await requirePaymentContext("read");
  const supabase = await createClient();
  const term = clean(query);
  if (!term) return [];
  const { data, error } = await supabase.rpc("billnivo_payment_customer_search", { p_shop_id: shopId, p_search: term, p_limit: 15 });
  if (error) { console.error("Customer payment search failed", error); throw new Error("Unable to search customers."); }
  return (data ?? []) as PaymentCustomer[];
}

export async function getOutstandingInvoices(customerId: string): Promise<OutstandingInvoice[]> {
  const { shopId } = await requirePaymentContext("read");
  const supabase = await createClient();
  const { data, error } = await supabase.from("invoices").select("id,invoice_number,invoice_date,total_amount,paid_amount,due_amount,payment_status").eq("shop_id", shopId).eq("customer_id", customerId).eq("status", "completed").gt("due_amount", 0).order("invoice_date", { ascending: true }).limit(100);
  if (error) { console.error("Outstanding invoice load failed", error); throw new Error("Unable to load outstanding invoices."); }
  return (data ?? []) as OutstandingInvoice[];
}

export async function getPaymentReceipt(receiptNumber: string): Promise<PaymentReceipt | null> {
  const { shopId } = await requirePaymentContext("read");
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("billnivo_payment_receipt", { p_shop_id: shopId, p_receipt_number: receiptNumber }).maybeSingle();
  if (error) { console.error("Payment receipt failed", error); throw new Error("Unable to load payment receipt."); }
  return data as PaymentReceipt | null;
}

export async function getPaymentCashiers() {
  const { shopId } = await requirePaymentContext("read");
  const supabase = await createClient();
  const { data, error } = await supabase.from("shop_users").select("user_id,full_name").eq("shop_id", shopId).eq("is_active", true).order("full_name");
  if (error) throw new Error("Unable to load cashiers.");
  return data ?? [];
}
```

### NEW FILE: `src/services/payments/mutations.ts`
Server Actions for atomic customer payment recording and interactive lookups.

File: src/services/payments/mutations.ts
```ts
"use server";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requirePaymentContext } from "@/services/payments/auth";
import { validateReceivePayment } from "@/validations/payment";
import type { PaymentActionResult, ReceivePaymentValues } from "@/types/payment";

function friendly(error: { code?: string; message?: string } | null, fallback: string) {
  const m = error?.message?.toLowerCase() ?? "";
  if (error?.code === "42501" || m.includes("permission")) return "You do not have permission to perform this action.";
  if (m.includes("invoice not found")) return "The selected invoice could not be found.";
  if (m.includes("invoice has no outstanding")) return "This invoice has no outstanding balance.";
  if (m.includes("payment exceeds")) return "Payment cannot exceed the selected invoice outstanding amount.";
  if (m.includes("duplicate payment request")) return "This payment was already processed. Refresh before trying again.";
  if (m.includes("customer mismatch")) return "The selected invoice does not belong to this customer.";
  return fallback;
}

export async function receivePaymentAction(values: ReceivePaymentValues): Promise<PaymentActionResult> {
  try {
    const context = await requirePaymentContext("receive");
    const parsed = validateReceivePayment(values);
    if (!parsed.data) return { ok: false, message: "Please correct the highlighted fields.", fieldErrors: parsed.errors };
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("billnivo_receive_payment", {
      p_shop_id: context.shopId,
      p_customer_id: parsed.data.customerId,
      p_invoice_id: parsed.data.invoiceId,
      p_payment_date: parsed.data.paymentDate,
      p_payment_lines: parsed.data.payments.map((line) => ({ method: line.method, amount: line.amount, reference_number: line.referenceNumber?.trim() || null })),
      p_notes: parsed.data.notes,
      p_idempotency_key: parsed.data.requestKey,
    });
    if (error) { console.error("Receive payment failed", { code: error.code, message: error.message }); return { ok: false, message: friendly(error, "Payment could not be completed. Please try again.") }; }
    const row = Array.isArray(data) ? data[0] : data;
    revalidatePath("/payments"); revalidatePath(`/customers/${parsed.data.customerId}`);
    return { ok: true, id: row?.payment_id, receiptNumber: row?.receipt_number, message: "Payment recorded successfully" };
  } catch (error) {
    console.error("Receive payment action failed", error);
    return { ok: false, message: error instanceof Error ? error.message : "Payment could not be completed." };
  }
}

export async function searchPaymentCustomersAction(query: string) {
  try {
    const context = await requirePaymentContext("read");
    const supabase = await createClient();
    const term = query.replace(/[%,]/g, " ").trim();
    if (term.length < 2) return { ok: true as const, customers: [] };
    const { data, error } = await supabase.rpc("billnivo_payment_customer_search", { p_shop_id: context.shopId, p_search: term, p_limit: 15 });
    if (error) throw error;
    return { ok: true as const, customers: data ?? [] };
  } catch (error) { console.error("Payment customer search action failed", error); return { ok: false as const, customers: [], message: "Unable to search customers." }; }
}

export async function loadOutstandingInvoicesAction(customerId: string) {
  try {
    const context = await requirePaymentContext("read");
    const supabase = await createClient();
    const { data, error } = await supabase.from("invoices").select("id,invoice_number,invoice_date,total_amount,paid_amount,due_amount,payment_status").eq("shop_id", context.shopId).eq("customer_id", customerId).eq("status", "completed").gt("due_amount", 0).order("invoice_date", { ascending: true }).limit(100);
    if (error) throw error;
    return { ok: true as const, invoices: data ?? [] };
  } catch (error) { console.error("Outstanding invoice action failed", error); return { ok: false as const, invoices: [], message: "Unable to load outstanding invoices." }; }
}
```

### NEW FILE: `src/components/payments/payment-ui.tsx`
Payment formatting and status presentation helpers.

File: src/components/payments/payment-ui.tsx
```tsx
import { CheckCircle2, Clock3, RotateCcw, XCircle } from "lucide-react";
import { cn } from "@/lib/utils";
import type { PaymentDisplayStatus, PaymentMethod } from "@/types/payment";

export function formatMoney(value: string | number | null | undefined) {
  const n = Number(value ?? 0);
  return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", minimumFractionDigits: 2 }).format(Number.isFinite(n) ? n : 0);
}
export function formatDateTime(value: string) {
  const d = new Date(value); return { date: d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }), time: d.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }) };
}
export function PaymentStatusBadge({ status }: { status: PaymentDisplayStatus }) {
  const map = {
    paid: [CheckCircle2, "Paid", "bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-400"],
    partial: [Clock3, "Partial", "bg-amber-50 text-amber-600 dark:bg-amber-500/10 dark:text-amber-400"],
    pending: [Clock3, "Pending", "bg-orange-50 text-orange-600 dark:bg-orange-500/10 dark:text-orange-400"],
    failed: [XCircle, "Failed", "bg-rose-50 text-rose-600 dark:bg-rose-500/10 dark:text-rose-400"],
    refunded: [RotateCcw, "Refunded", "bg-violet-50 text-violet-600 dark:bg-violet-500/10 dark:text-violet-400"],
  } as const;
  const [Icon, label, cls] = map[status];
  return <span className={cn("inline-flex items-center gap-1 rounded px-2 py-1 text-[10px] font-medium", cls)}><Icon className="size-3" />{label}</span>;
}
export function methodLabel(method: PaymentMethod) { return ({ cash: "Cash", upi: "UPI", card: "Card", bank: "Bank Transfer", credit: "Credit", wallet: "Wallet" })[method]; }
```

### NEW FILE: `src/components/payments/payment-stats.tsx`
Dashboard summary cards.

File: src/components/payments/payment-stats.tsx
```tsx
import { Banknote, Building2, CreditCard, IndianRupee, Landmark, WalletCards } from "lucide-react";
import { Card } from "@/components/ui/primitives";
import { formatMoney } from "@/components/payments/payment-ui";
import type { PaymentStats } from "@/types/payment";

export function PaymentStatsCards({ stats }: { stats: PaymentStats }) {
  const items = [
    [IndianRupee, "Total Received", stats.total_received, `${stats.payment_count} payments`],
    [Banknote, "Cash", stats.cash_total, "Completed cash"],
    [WalletCards, "UPI", stats.upi_total, "Completed UPI"],
    [CreditCard, "Card", stats.card_total, "Completed card"],
    [Landmark, "Bank", stats.bank_total, "Completed bank"],
    [Building2, "Credit Outstanding", stats.credit_outstanding, "Customer receivables"],
  ] as const;
  return <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">{items.map(([Icon,label,value,hint]) => <Card key={label} className="p-3"><div className="flex items-center gap-2"><span className="grid size-8 place-items-center rounded-full bg-indigo-50 text-indigo-600 dark:bg-indigo-500/10 dark:text-indigo-400"><Icon className="size-4" /></span><div className="min-w-0"><p className="text-[10px] text-slate-400">{label}</p><p className="truncate text-sm font-semibold">{formatMoney(value)}</p><p className="text-[9px] text-slate-400">{hint}</p></div></div></Card>)}</div>;
}
```

### NEW FILE: `src/components/payments/payment-filters.tsx`
Debounced database-backed payment filters.

File: src/components/payments/payment-filters.tsx
```tsx
"use client";
import { useEffect, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Filter, Search } from "lucide-react";
import { Input, Select } from "@/components/ui/primitives";

export function PaymentFilters({ cashiers }: { cashiers: Array<{ user_id: string; full_name: string }> }) {
  const router = useRouter(); const pathname = usePathname(); const params = useSearchParams();
  const [query, setQuery] = useState(params.get("query") ?? "");
  function setParam(key: string, value: string) { const next = new URLSearchParams(params.toString()); if (value) next.set(key, value); else next.delete(key); next.delete("page"); router.replace(`${pathname}?${next.toString()}`); }
  useEffect(() => { const id = setTimeout(() => setParam("query", query.trim()), 350); return () => clearTimeout(id); // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query]);
  return <div className="grid gap-2 border-b border-slate-200 p-3 dark:border-slate-800 md:grid-cols-[minmax(240px,1fr)_140px_150px_150px_150px_160px_auto]">
    <div className="relative"><Search className="absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-slate-400" /><Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search invoice, payment ID or customer..." className="pl-9" /></div>
    <Select value={params.get("status") ?? "all"} onChange={(e) => setParam("status", e.target.value === "all" ? "" : e.target.value)}><option value="all">All Status</option><option value="paid">Paid</option><option value="partial">Partial</option><option value="pending">Pending</option><option value="failed">Failed</option><option value="refunded">Refunded</option></Select>
    <Select value={params.get("method") ?? "all"} onChange={(e) => setParam("method", e.target.value === "all" ? "" : e.target.value)}><option value="all">Payment Mode</option><option value="cash">Cash</option><option value="upi">UPI</option><option value="card">Card</option><option value="bank">Bank Transfer</option><option value="credit">Credit</option></Select>
    <Input type="date" value={params.get("from") ?? ""} onChange={(e) => setParam("from", e.target.value)} aria-label="From date" />
    <Input type="date" value={params.get("to") ?? ""} onChange={(e) => setParam("to", e.target.value)} aria-label="To date" />
    <Select value={params.get("cashier") ?? ""} onChange={(e) => setParam("cashier", e.target.value)}><option value="">All Cashiers</option>{cashiers.map((c) => <option key={c.user_id} value={c.user_id}>{c.full_name}</option>)}</Select>
    <button type="button" onClick={() => router.replace(pathname)} className="inline-flex h-9 items-center justify-center gap-2 rounded-md border border-slate-200 px-3 text-xs dark:border-slate-700"><Filter className="size-3.5" /> Clear</button>
  </div>;
}
```

### NEW FILE: `src/components/payments/payment-table.tsx`
Responsive transaction table.

File: src/components/payments/payment-table.tsx
```tsx
import Link from "next/link";
import { MoreVertical } from "lucide-react";
import { formatDateTime, formatMoney, methodLabel, PaymentStatusBadge } from "@/components/payments/payment-ui";
import type { PaymentListItem } from "@/types/payment";

export function PaymentTable({ payments }: { payments: PaymentListItem[] }) {
  if (!payments.length) return <div className="grid min-h-72 place-items-center p-8 text-center"><div><p className="text-sm font-semibold">No payments found</p><p className="mt-1 text-xs text-slate-400">Try changing the filters or record a new payment.</p></div></div>;
  return <div className="overflow-x-auto"><table className="w-full min-w-[1050px] text-left text-[11px]"><thead className="bg-slate-50 text-[10px] uppercase tracking-wide text-slate-400 dark:bg-slate-950/50"><tr>{["Date / Time","Payment ID","Invoice","Customer","Payment Mode","Amount","Status","Cashier","Actions"].map((h) => <th key={h} className="px-3 py-2.5 font-medium">{h}</th>)}</tr></thead><tbody className="divide-y divide-slate-100 dark:divide-slate-800">{payments.map((p) => { const dt = formatDateTime(p.payment_date); return <tr key={p.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30"><td className="px-3 py-2.5"><div>{dt.date}</div><div className="text-[9px] text-slate-400">{dt.time}</div></td><td className="px-3 py-2.5 font-medium">{p.payment_number ?? "—"}</td><td className="px-3 py-2.5">{p.invoice_number ?? "—"}</td><td className="px-3 py-2.5">{p.customer_name ?? "Walk-in"}</td><td className="px-3 py-2.5">{methodLabel(p.payment_method)}</td><td className="px-3 py-2.5 font-medium">{formatMoney(p.amount)}</td><td className="px-3 py-2.5"><PaymentStatusBadge status={p.display_status} /></td><td className="px-3 py-2.5">{p.cashier_name ?? "—"}</td><td className="px-3 py-2.5"><Link href={`/payments/receipt/${encodeURIComponent(p.payment_number ?? p.id)}`} className="inline-grid size-7 place-items-center rounded-md border border-slate-200 dark:border-slate-700" title="View receipt"><MoreVertical className="size-3.5" /></Link></td></tr>; })}</tbody></table></div>;
}
```

### NEW FILE: `src/components/payments/payment-pagination.tsx`
Database pagination controls.

File: src/components/payments/payment-pagination.tsx
```tsx
import Link from "next/link";
export function PaymentPagination({ page, pageSize, count, totalPages, params }: { page: number; pageSize: number; count: number; totalPages: number; params: Record<string, string | undefined> }) {
  function href(nextPage: number) { const s = new URLSearchParams(); Object.entries(params).forEach(([k,v]) => v && s.set(k,v)); s.set("page", String(nextPage)); return `/payments?${s}`; }
  const start = count ? (page - 1) * pageSize + 1 : 0, end = Math.min(page * pageSize, count);
  return <div className="flex flex-col gap-3 border-t border-slate-200 px-3 py-3 text-[10px] text-slate-400 dark:border-slate-800 sm:flex-row sm:items-center sm:justify-between"><span>Showing {start} to {end} of {count} payments</span><div className="flex items-center gap-1"><Link aria-disabled={page <= 1} href={page > 1 ? href(page-1) : "#"} className="rounded border border-slate-200 px-2 py-1 dark:border-slate-700">‹</Link><span className="rounded bg-indigo-600 px-2 py-1 text-white">{page}</span><span>of {totalPages}</span><Link aria-disabled={page >= totalPages} href={page < totalPages ? href(page+1) : "#"} className="rounded border border-slate-200 px-2 py-1 dark:border-slate-700">›</Link></div></div>;
}
```

### NEW FILE: `src/components/payments/receive-payment-drawer.tsx`
Receive-payment and split-payment drawer.

File: src/components/payments/receive-payment-drawer.tsx
```tsx
"use client";
import { useMemo, useState, useTransition } from "react";
import { X, Plus, Trash2 } from "lucide-react";
import { Button, Field, Input, Select, Textarea } from "@/components/ui/primitives";
import { useBillnivo } from "@/providers/billnivo-provider";
import { loadOutstandingInvoicesAction, receivePaymentAction, searchPaymentCustomersAction } from "@/services/payments/mutations";
import { formatMoney } from "@/components/payments/payment-ui";
import type { OutstandingInvoice, PaymentCustomer, PaymentMethod, PaymentSplit } from "@/types/payment";

const emptyLine = (): PaymentSplit => ({ method: "cash", amount: "", referenceNumber: "" });
export function ReceivePaymentDrawer({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { addToast } = useBillnivo(); const [pending, startTransition] = useTransition();
  const [customerSearch, setCustomerSearch] = useState(""); const [customers,setCustomers]=useState<PaymentCustomer[]>([]); const [customer,setCustomer]=useState<PaymentCustomer|null>(null);
  const [requestKey,setRequestKey]=useState(()=>crypto.randomUUID()); const [invoices,setInvoices]=useState<OutstandingInvoice[]>([]); const [invoiceId,setInvoiceId]=useState(""); const [lines,setLines]=useState<PaymentSplit[]>([emptyLine()]); const [notes,setNotes]=useState(""); const [paymentDate,setPaymentDate]=useState(new Date().toISOString().slice(0,16));
  const invoice = invoices.find((x)=>x.id===invoiceId); const total = useMemo(()=>lines.reduce((s,l)=>s+(Number(l.amount)||0),0),[lines]); const remaining = Math.max(0, Number(invoice?.due_amount ?? 0)-total);
  function searchCustomers(value:string){setCustomerSearch(value); if(value.trim().length<2){setCustomers([]);return;} startTransition(async()=>{const r=await searchPaymentCustomersAction(value); if(r.ok) setCustomers(r.customers as PaymentCustomer[]);});}
  function chooseCustomer(c:PaymentCustomer){setCustomer(c);setCustomerSearch(c.name);setCustomers([]);setInvoiceId("");startTransition(async()=>{const r=await loadOutstandingInvoicesAction(c.id);if(r.ok)setInvoices(r.invoices as OutstandingInvoice[]);});}
  function updateLine(i:number,key:keyof PaymentSplit,value:string){setLines((cur)=>cur.map((l,idx)=>idx===i?{...l,[key]:value}:l));}
  function submit(){ if(!customer||!invoiceId)return addToast("Select a customer and invoice","error"); startTransition(async()=>{const r=await receivePaymentAction({customerId:customer.id,invoiceId,paymentDate,payments:lines,notes,requestKey}); if(!r.ok)return addToast("Payment failed","error",r.message); addToast("Payment recorded successfully","success"); setRequestKey(crypto.randomUUID()); onClose(); if(r.receiptNumber) window.location.href=`/payments/receipt/${encodeURIComponent(r.receiptNumber)}`;}); }
  if(!open)return null;
  return <div className="fixed inset-0 z-[80] flex justify-end bg-slate-950/40"><div className="h-full w-full max-w-xl overflow-y-auto border-l border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-800 dark:bg-[#0b1b28]"><div className="mb-5 flex items-center justify-between"><div><h2 className="text-lg font-semibold">Receive Payment</h2><p className="text-xs text-slate-400">Record customer dues securely.</p></div><button onClick={onClose}><X className="size-5"/></button></div>
  <div className="space-y-4"><Field label="Customer" required><Input value={customerSearch} onChange={(e)=>searchCustomers(e.target.value)} placeholder="Search name, mobile or email" /></Field>{customers.length>0&&<div className="rounded-lg border border-slate-200 dark:border-slate-700">{customers.map(c=><button key={c.id} onClick={()=>chooseCustomer(c)} className="flex w-full items-center justify-between px-3 py-2 text-left text-xs hover:bg-slate-50 dark:hover:bg-slate-800"><span>{c.name}<span className="ml-2 text-slate-400">{c.mobile}</span></span><span className="text-rose-500">{formatMoney(c.outstanding)}</span></button>)}</div>}
  <Field label="Outstanding Invoice" required><Select value={invoiceId} onChange={(e)=>setInvoiceId(e.target.value)} disabled={!customer}><option value="">Select invoice</option>{invoices.map(i=><option key={i.id} value={i.id}>{i.invoice_number} — Due {formatMoney(i.due_amount)}</option>)}</Select></Field>
  {invoice&&<div className="grid grid-cols-3 gap-2 rounded-xl border border-slate-200 p-3 text-xs dark:border-slate-700"><div><p className="text-slate-400">Invoice</p><p className="font-semibold">{formatMoney(invoice.total_amount)}</p></div><div><p className="text-slate-400">Paid</p><p className="font-semibold">{formatMoney(invoice.paid_amount)}</p></div><div><p className="text-slate-400">Outstanding</p><p className="font-semibold text-rose-500">{formatMoney(invoice.due_amount)}</p></div></div>}
  <Field label="Payment Date" required><Input type="datetime-local" value={paymentDate} onChange={(e)=>setPaymentDate(e.target.value)}/></Field>
  <div><div className="mb-2 flex items-center justify-between"><p className="text-xs font-semibold">Payment Breakdown</p><button className="text-xs text-indigo-600" onClick={()=>setLines((c)=>[...c,emptyLine()])}><Plus className="mr-1 inline size-3"/>Add payment</button></div>{lines.map((l,i)=><div key={i} className="mb-2 grid grid-cols-[130px_1fr_1fr_32px] gap-2"><Select value={l.method} onChange={(e)=>updateLine(i,"method",e.target.value as PaymentMethod)}><option value="cash">Cash</option><option value="upi">UPI</option><option value="card">Card</option><option value="bank">Bank</option><option value="credit">Credit</option></Select><Input inputMode="decimal" placeholder="Amount" value={l.amount} onChange={(e)=>updateLine(i,"amount",e.target.value)}/><Input placeholder="Reference" value={l.referenceNumber??""} onChange={(e)=>updateLine(i,"referenceNumber",e.target.value)}/><button onClick={()=>setLines((c)=>c.length===1?c:c.filter((_,idx)=>idx!==i))} className="grid place-items-center text-rose-500"><Trash2 className="size-4"/></button></div>)}</div>
  <div className="grid grid-cols-2 gap-2 rounded-xl bg-slate-50 p-3 text-sm dark:bg-slate-900"><div><p className="text-xs text-slate-400">Amount Received</p><p className="font-semibold text-emerald-500">{formatMoney(total)}</p></div><div className="text-right"><p className="text-xs text-slate-400">Remaining</p><p className="font-semibold">{formatMoney(remaining)}</p></div></div>
  <Field label="Notes"><Textarea value={notes} onChange={(e)=>setNotes(e.target.value)} placeholder="Payment notes"/></Field>
  <div className="flex gap-2 pt-2"><Button variant="secondary" className="flex-1" onClick={onClose}>Cancel</Button><Button className="flex-1" loading={pending} onClick={submit}>Record Payment</Button></div></div></div></div>;
}
```

### NEW FILE: `src/components/payments/payments-client-actions.tsx`
Client action launcher for the payment drawer.

File: src/components/payments/payments-client-actions.tsx
```tsx
"use client";
import { useState } from "react";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/primitives";
import { ReceivePaymentDrawer } from "@/components/payments/receive-payment-drawer";
export function PaymentsClientActions(){const[open,setOpen]=useState(false);return <><Button size="sm" onClick={()=>setOpen(true)}><Plus className="size-3.5"/>Receive Payment</Button><ReceivePaymentDrawer open={open} onClose={()=>setOpen(false)}/></>}
```

### NEW FILE: `src/app/payments/page.tsx`
Payment dashboard route.

File: src/app/payments/page.tsx
```tsx
import { Download, Printer } from "lucide-react";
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
 const p=await searchParams; const [list,stats,cashiers]=await Promise.all([getPaymentList({query:p.query,status:p.status??"all",method:p.method??"all",dateFrom:p.from,dateTo:p.to,cashierId:p.cashier,page:Number(p.page??1),pageSize:20}),getPaymentStats(),getPaymentCashiers()]);
 return <div className="min-h-[calc(100vh-3.5rem)] bg-slate-50 p-3 dark:bg-[#071521] sm:p-4 md:p-5"><div className="mx-auto max-w-[1500px]"><div className="mb-4 flex flex-col gap-3 md:flex-row md:items-end md:justify-between"><div><div className="mb-2 text-[10px] text-slate-400">Home <span className="mx-1">›</span> Payments</div><h1 className="text-xl font-semibold">Payments</h1><p className="mt-1 text-[11px] text-slate-400">Track received payments, pending dues and payment history.</p></div><div className="flex gap-2"><Link href={`/payments/export?${new URLSearchParams(Object.entries(p).filter(([,v])=>Boolean(v)) as [string,string][]).toString()}`} className="inline-flex h-8 items-center gap-2 rounded-md border border-slate-200 bg-white px-3 text-xs dark:border-slate-700 dark:bg-slate-900"><Download className="size-3.5"/>Export</Link><Link href="/payments/print" target="_blank" className="inline-flex h-8 items-center gap-2 rounded-md border border-slate-200 bg-white px-3 text-xs dark:border-slate-700 dark:bg-slate-900"><Printer className="size-3.5"/>Print Receipts</Link><PaymentsClientActions/></div></div><PaymentStatsCards stats={stats}/><Card className="mt-3 overflow-hidden shadow-sm"><PaymentFilters cashiers={cashiers}/><PaymentTable payments={list.payments}/><PaymentPagination page={list.page} pageSize={list.pageSize} count={list.count} totalPages={list.totalPages} params={p}/></Card></div></div>
}
```

### NEW FILE: `src/app/payments/loading.tsx`
Payment page loading skeleton.

File: src/app/payments/loading.tsx
```tsx
import { Skeleton } from "@/components/ui/primitives";
export default function Loading(){return <div className="p-5"><div className="mx-auto max-w-[1500px] space-y-4"><Skeleton className="h-12 w-64"/><div className="grid grid-cols-2 gap-2 lg:grid-cols-6">{Array.from({length:6}).map((_,i)=><Skeleton key={i} className="h-20"/>)}</div><Skeleton className="h-[520px]"/></div></div>}
```

### NEW FILE: `src/app/payments/error.tsx`
Payment page error boundary.

File: src/app/payments/error.tsx
```tsx
"use client";
import { Button } from "@/components/ui/primitives";
export default function ErrorPage({reset}:{reset:()=>void}){return <div className="grid min-h-[60vh] place-items-center p-6 text-center"><div><h2 className="text-lg font-semibold">Unable to load payments</h2><p className="mt-1 text-sm text-slate-400">Something went wrong. Please try again.</p><Button className="mt-4" onClick={reset}>Retry</Button></div></div>}
```

### NEW FILE: `src/app/payments/export/route.ts`
CSV export route using authenticated server-side queries.

File: src/app/payments/export/route.ts
```ts
import { NextRequest } from "next/server";
import { getPaymentList } from "@/services/payments/queries";
import type { PaymentDisplayStatus, PaymentMethod } from "@/types/payment";
function csv(value: unknown){const s=String(value??"");return `"${s.replaceAll('"','""')}"`;}
export async function GET(request:NextRequest){const p=request.nextUrl.searchParams;const list=await getPaymentList({query:p.get("query")??undefined,status:(p.get("status")??"all") as PaymentDisplayStatus|"all",method:(p.get("method")??"all") as PaymentMethod|"all",dateFrom:p.get("from")??undefined,dateTo:p.get("to")??undefined,cashierId:p.get("cashier")??undefined,page:1,pageSize:100});const rows=[["Date","Payment ID","Invoice","Customer","Method","Amount","Status","Cashier","Reference"],...list.payments.map(x=>[x.payment_date,x.payment_number,x.invoice_number,x.customer_name,x.payment_method,x.amount,x.display_status,x.cashier_name,x.reference_number])];const body=rows.map(r=>r.map(csv).join(",")).join("\r\n");return new Response(body,{headers:{"content-type":"text/csv; charset=utf-8","content-disposition":"attachment; filename=payments.csv"}});}
```

### NEW FILE: `src/app/payments/print/page.tsx`
Printable transaction listing.

File: src/app/payments/print/page.tsx
```tsx
import { getPaymentList } from "@/services/payments/queries";
import { formatDateTime, formatMoney, methodLabel } from "@/components/payments/payment-ui";
export default async function PrintPayments(){const list=await getPaymentList({page:1,pageSize:100});return <div className="bg-white p-8 text-black"><h1 className="text-xl font-bold">Billnivo — Payment Receipts</h1><p className="mb-5 text-sm">Latest {list.payments.length} payment transactions</p><table className="w-full text-left text-xs"><thead><tr><th>Date</th><th>Payment</th><th>Invoice</th><th>Customer</th><th>Mode</th><th>Amount</th></tr></thead><tbody>{list.payments.map(p=>{const d=formatDateTime(p.payment_date);return <tr key={p.id} className="border-t"><td className="py-2">{d.date} {d.time}</td><td>{p.payment_number}</td><td>{p.invoice_number}</td><td>{p.customer_name}</td><td>{methodLabel(p.payment_method)}</td><td>{formatMoney(p.amount)}</td></tr>})}</tbody></table><script dangerouslySetInnerHTML={{__html:"window.onload=()=>window.print()"}}/></div>}
```

### NEW FILE: `src/app/payments/receipt/[id]/page.tsx`
Payment receipt detail route.

File: src/app/payments/receipt/[id]/page.tsx
```tsx
import Link from "next/link";
import { ArrowLeft, Printer } from "lucide-react";
import { notFound } from "next/navigation";
import { Card } from "@/components/ui/primitives";
import { formatDateTime, formatMoney, methodLabel } from "@/components/payments/payment-ui";
import { getPaymentReceipt } from "@/services/payments/queries";
export default async function ReceiptPage({params}:{params:Promise<{id:string}>}){const{id}=await params;const r=await getPaymentReceipt(decodeURIComponent(id));if(!r)notFound();const dt=formatDateTime(r.payment_date);return <div className="min-h-[calc(100vh-3.5rem)] bg-slate-50 p-4 dark:bg-[#071521]"><div className="mx-auto max-w-3xl"><div className="mb-4 flex items-center justify-between"><Link href="/payments" className="inline-flex items-center gap-2 text-sm"><ArrowLeft className="size-4"/>Back</Link><Link href={`/payments/receipt/${encodeURIComponent(r.receipt_number)}/print`} target="_blank" className="inline-flex h-9 items-center gap-2 rounded-md border border-slate-200 bg-white px-3 text-xs dark:border-slate-700 dark:bg-slate-900"><Printer className="size-4"/>Print Receipt</Link></div><Card className="p-6 md:p-8"><div className="flex justify-between border-b border-slate-200 pb-5 dark:border-slate-800"><div><h1 className="text-xl font-bold">Billnivo</h1><p className="mt-1 text-xs text-slate-400">Payment Receipt</p></div><div className="text-right text-xs"><p className="font-semibold">{r.receipt_number}</p><p className="text-slate-400">{dt.date}, {dt.time}</p></div></div><div className="grid gap-4 border-b border-slate-200 py-5 text-sm dark:border-slate-800 md:grid-cols-2"><div><p className="text-xs text-slate-400">Customer</p><p className="font-semibold">{r.customer_name??"—"}</p><p className="text-xs text-slate-400">{r.customer_mobile??""}</p></div><div className="md:text-right"><p className="text-xs text-slate-400">Invoice</p><p className="font-semibold">{r.invoice_number??"—"}</p><p className="text-xs text-slate-400">Received by {r.received_by??"—"}</p></div></div><div className="py-5"><div className="mb-3 flex justify-between"><span>Invoice Total</span><b>{formatMoney(r.invoice_total)}</b></div><div className="mb-3 flex justify-between"><span>Paid Amount</span><b>{formatMoney(r.invoice_paid_amount)}</b></div><div className="mb-5 flex justify-between"><span>Outstanding</span><b className="text-emerald-500">{formatMoney(r.invoice_due_amount)}</b></div><p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">Payment Breakdown</p>{r.lines.map(l=><div key={l.id} className="flex justify-between border-t border-slate-100 py-2 text-sm dark:border-slate-800"><span>{methodLabel(l.payment_method)} {l.reference_number&&<span className="text-xs text-slate-400">· {l.reference_number}</span>}</span><b>{formatMoney(l.amount)}</b></div>)}<div className="mt-4 flex justify-between border-t border-slate-200 pt-4 text-base dark:border-slate-700"><b>Total Received</b><b className="text-emerald-500">{formatMoney(r.total_received)}</b></div></div><p className="text-center text-xs text-slate-400">Thank you for your payment!</p></Card></div></div>}
```

### NEW FILE: `src/app/payments/receipt/[id]/print/page.tsx`
Printable individual payment receipt.

File: src/app/payments/receipt/[id]/print/page.tsx
```tsx
import { notFound } from "next/navigation";
import { getPaymentReceipt } from "@/services/payments/queries";
import { formatMoney, methodLabel } from "@/components/payments/payment-ui";
export default async function PrintReceipt({params}:{params:Promise<{id:string}>}){const{id}=await params;const r=await getPaymentReceipt(decodeURIComponent(id));if(!r)notFound();return <html><body className="bg-white p-8 text-black"><main className="mx-auto max-w-lg"><div className="text-center"><h1 className="text-2xl font-bold">Billnivo</h1><p>PAYMENT RECEIPT</p></div><hr className="my-5"/><div className="space-y-2 text-sm"><p><b>Receipt:</b> {r.receipt_number}</p><p><b>Date:</b> {new Date(r.payment_date).toLocaleString("en-IN")}</p><p><b>Customer:</b> {r.customer_name??"—"}</p><p><b>Invoice:</b> {r.invoice_number??"—"}</p></div><hr className="my-5"/>{r.lines.map(l=><div key={l.id} className="flex justify-between py-1"><span>{methodLabel(l.payment_method)}</span><b>{formatMoney(l.amount)}</b></div>)}<hr className="my-5"/><div className="flex justify-between text-lg"><b>Total</b><b>{formatMoney(r.total_received)}</b></div><script dangerouslySetInnerHTML={{__html:"window.onload=()=>window.print()"}}/></main></body></html>}
```

### UPDATE FILE: `src/components/layout/sidebar.tsx`
Activates the existing Payments navigation item at /payments.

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
  { label: "Payments", icon: CreditCard, href: "/payments" },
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
Every implementation block above is preceded by its exact Billnivo project path and NEW FILE / UPDATE FILE classification.

## 11. Supabase SELECT logic
The payment page resolves the authenticated user first, derives the permitted `shop_id`, then calls `billnivo_payment_list` and `billnivo_payment_stats`. Search and filtering execute in PostgreSQL. Customer search is also server-side and invoice lookup is restricted to completed invoices for the selected customer with `due_amount > 0`. Receipt queries group split-payment rows by their shared `payment_number`.

## 12. Supabase INSERT logic
`billnivo_receive_payment` inserts one `payments` row per split-payment method, all with the same receipt/payment number. It locks the invoice, validates ownership and due balance, validates every line, inserts the rows and updates the invoice inside one PostgreSQL transaction. A payment attempt therefore cannot partially insert rows while leaving the invoice balance unchanged.

## 13. Supabase UPDATE logic
Successful receipt updates `invoices.paid_amount`, `invoices.due_amount`, and `invoices.payment_status` in the same transaction. When the remaining due reaches zero, status becomes `paid`; otherwise it becomes `partial`. Existing payment rows are not edited by normal receive-payment operations.

## 14. DELETE/archive logic
Payments are accounting/audit records and are never hard-deleted by this module. The existing `refunded` payment status is preserved for refund workflows; implementing a financial refund should be a separate authorized transaction that reverses the invoice/accounting effect rather than deleting history.

## 15. Search/filter/pagination logic
Search supports payment number, invoice number, customer name and customer mobile. Filters include derived status, payment method, date-from/date-to and cashier. `p_offset`/`p_limit` are applied in PostgreSQL with a window count, so the browser never downloads the whole payments table. The search input is debounced by 350ms.

## 16. Authentication and shop_id isolation
Every query/action calls `requirePaymentContext`. The server reads Supabase Auth, resolves an active `shop_users` membership and obtains `shop_id`, optional `branch_id` and role. Browser-supplied `shop_id` is never accepted. Every query or RPC receives the server-resolved shop and each SQL RPC independently verifies membership with `billnivo_has_shop_role`.

## 17. RLS policies
The migration enables RLS for `payments`, `invoices`, and `customers`, adds payment-specific select/insert/update policies, and relies on the existing `billnivo_has_shop_role` helper created by the Billnivo supplier/purchase migration. Read/receive permissions are allowed for owner/admin/manager/cashier/accountant; direct payment updates are restricted to owner/admin/manager.

## DATABASE CHANGES REQUIRED
The following migration is genuinely required because the base schema has tables but no Payment Management aggregate/list/receipt/split-payment RPCs or payment-specific indexes/policies. It does not create a duplicate payment table.

File: supabase/migrations/20260811_payment_management.sql
```sql
-- BILLNIVO Payment Management
create index if not exists payments_shop_date_idx on public.payments(shop_id, payment_date desc);
create index if not exists payments_shop_customer_idx on public.payments(shop_id, customer_id, payment_date desc);
create index if not exists payments_shop_invoice_idx on public.payments(shop_id, invoice_id, payment_date desc);
create index if not exists payments_shop_number_idx on public.payments(shop_id, payment_number);
create index if not exists invoices_shop_customer_due_idx on public.invoices(shop_id, customer_id, due_amount) where status = 'completed';
create index if not exists customers_shop_name_idx on public.customers(shop_id, lower(name));

alter table public.payments enable row level security;
alter table public.invoices enable row level security;
alter table public.customers enable row level security;

drop policy if exists billnivo_payments_select on public.payments;
create policy billnivo_payments_select on public.payments for select to authenticated using (
  public.billnivo_has_shop_role(shop_id, array['owner','admin','manager','cashier','accountant'])
);
drop policy if exists billnivo_payments_insert on public.payments;
create policy billnivo_payments_insert on public.payments for insert to authenticated with check (
  public.billnivo_has_shop_role(shop_id, array['owner','admin','manager','cashier','accountant'])
);
drop policy if exists billnivo_payments_update on public.payments;
create policy billnivo_payments_update on public.payments for update to authenticated using (
  public.billnivo_has_shop_role(shop_id, array['owner','admin','manager'])
) with check (public.billnivo_has_shop_role(shop_id, array['owner','admin','manager']));

drop policy if exists billnivo_customers_payment_select on public.customers;
create policy billnivo_customers_payment_select on public.customers for select to authenticated using (
  public.billnivo_has_shop_role(shop_id, array['owner','admin','manager','cashier','accountant'])
);
drop policy if exists billnivo_invoices_payment_select on public.invoices;
create policy billnivo_invoices_payment_select on public.invoices for select to authenticated using (
  public.billnivo_has_shop_role(shop_id, array['owner','admin','manager','cashier','accountant'])
);

create or replace function public.billnivo_payment_list(
 p_shop_id uuid, p_search text default null, p_status text default 'all', p_method text default 'all',
 p_date_from date default null, p_date_to date default null, p_cashier_id uuid default null,
 p_offset integer default 0, p_limit integer default 20
) returns table(
 id uuid,payment_number varchar,payment_date timestamptz,payment_method varchar,amount numeric,reference_number varchar,status varchar,notes text,
 invoice_id uuid,invoice_number varchar,invoice_payment_status varchar,customer_id uuid,customer_name varchar,cashier_name varchar,display_status text,total_count bigint
) language plpgsql stable security definer set search_path=public,pg_temp as $$
begin
 if not public.billnivo_has_shop_role(p_shop_id,array['owner','admin','manager','cashier','accountant']) then raise exception 'permission denied' using errcode='42501'; end if;
 return query
 with q as (
  select p.id,p.payment_number,p.payment_date,p.payment_method,p.amount,p.reference_number,p.status,p.notes,p.invoice_id,i.invoice_number,i.payment_status as invoice_payment_status,p.customer_id,c.name as customer_name,su.full_name as cashier_name,
   case when p.status='failed' then 'failed' when p.status='refunded' then 'refunded' when p.status='pending' then 'pending' when i.payment_status='partial' then 'partial' else 'paid' end::text as display_status
  from public.payments p
  left join public.invoices i on i.id=p.invoice_id and i.shop_id=p.shop_id
  left join public.customers c on c.id=p.customer_id and c.shop_id=p.shop_id
  left join public.shop_users su on su.user_id=p.created_by and su.shop_id=p.shop_id
  where p.shop_id=p_shop_id
   and (p_search is null or p.payment_number ilike '%'||p_search||'%' or i.invoice_number ilike '%'||p_search||'%' or c.name ilike '%'||p_search||'%' or c.mobile ilike '%'||p_search||'%')
   and (p_method='all' or p.payment_method=p_method)
   and (p_date_from is null or p.payment_date::date>=p_date_from)
   and (p_date_to is null or p.payment_date::date<=p_date_to)
   and (p_cashier_id is null or p.created_by=p_cashier_id)
 ) select q.*,count(*) over() from q where p_status='all' or q.display_status=p_status order by q.payment_date desc offset greatest(p_offset,0) limit least(greatest(p_limit,1),100);
end $$;

create or replace function public.billnivo_payment_stats(p_shop_id uuid)
returns table(total_received numeric,cash_total numeric,upi_total numeric,card_total numeric,bank_total numeric,credit_outstanding numeric,payment_count bigint)
language plpgsql stable security definer set search_path=public,pg_temp as $$
begin
 if not public.billnivo_has_shop_role(p_shop_id,array['owner','admin','manager','cashier','accountant']) then raise exception 'permission denied' using errcode='42501'; end if;
 return query select
  coalesce(sum(p.amount) filter(where p.status='completed'),0),
  coalesce(sum(p.amount) filter(where p.status='completed' and p.payment_method='cash'),0),
  coalesce(sum(p.amount) filter(where p.status='completed' and p.payment_method='upi'),0),
  coalesce(sum(p.amount) filter(where p.status='completed' and p.payment_method='card'),0),
  coalesce(sum(p.amount) filter(where p.status='completed' and p.payment_method='bank'),0),
  coalesce((select sum(i.due_amount) from public.invoices i where i.shop_id=p_shop_id and i.status='completed' and i.due_amount>0),0),
  count(*) filter(where p.status='completed')
 from public.payments p where p.shop_id=p_shop_id;
end $$;

create or replace function public.billnivo_payment_customer_search(p_shop_id uuid,p_search text,p_limit integer default 15)
returns table(id uuid,name varchar,mobile varchar,email varchar,outstanding numeric)
language plpgsql stable security definer set search_path=public,pg_temp as $$
begin
 if not public.billnivo_has_shop_role(p_shop_id,array['owner','admin','manager','cashier','accountant']) then raise exception 'permission denied' using errcode='42501'; end if;
 return query select c.id,c.name,c.mobile,c.email,coalesce(sum(i.due_amount) filter(where i.status='completed'),0) outstanding
 from public.customers c left join public.invoices i on i.customer_id=c.id and i.shop_id=c.shop_id
 where c.shop_id=p_shop_id and c.is_active=true and (c.name ilike '%'||p_search||'%' or c.mobile ilike '%'||p_search||'%' or c.email ilike '%'||p_search||'%')
 group by c.id order by c.name limit least(greatest(p_limit,1),50);
end $$;

create or replace function public.billnivo_receive_payment(
 p_shop_id uuid,p_customer_id uuid,p_invoice_id uuid,p_payment_date timestamptz,p_payment_lines jsonb,p_notes text,p_idempotency_key uuid
) returns table(payment_id uuid,receipt_number text)
language plpgsql security definer set search_path=public,pg_temp as $$
declare v_user uuid:=auth.uid(); v_branch uuid; v_invoice public.invoices%rowtype; v_total numeric(14,2); v_receipt text; v_first uuid; v_line jsonb; v_method text; v_amount numeric(14,2); v_ref text; v_existing uuid;
begin
 if not public.billnivo_has_shop_role(p_shop_id,array['owner','admin','manager','cashier','accountant']) then raise exception 'permission denied' using errcode='42501'; end if;
 select branch_id into v_branch from public.shop_users where user_id=v_user and shop_id=p_shop_id and is_active=true limit 1;
 v_receipt := 'RCPT-'||upper(substr(replace(p_idempotency_key::text,'-',''),1,12));
 select id into v_existing from public.payments where shop_id=p_shop_id and payment_number=v_receipt limit 1;
 if v_existing is not null then return query select v_existing,v_receipt; return; end if;
 select * into v_invoice from public.invoices where id=p_invoice_id and shop_id=p_shop_id for update;
 if not found then raise exception 'invoice not found'; end if;
 if v_invoice.customer_id is distinct from p_customer_id then raise exception 'customer mismatch'; end if;
 if v_invoice.status<>'completed' or v_invoice.due_amount<=0 then raise exception 'invoice has no outstanding'; end if;
 if jsonb_typeof(p_payment_lines)<>'array' or jsonb_array_length(p_payment_lines)=0 then raise exception 'payment lines required'; end if;
 select coalesce(sum((x->>'amount')::numeric),0) into v_total from jsonb_array_elements(p_payment_lines) x;
 if v_total<=0 then raise exception 'payment amount invalid'; end if;
 if v_total>v_invoice.due_amount then raise exception 'payment exceeds invoice due'; end if;
 for v_line in select * from jsonb_array_elements(p_payment_lines) loop
  v_method:=v_line->>'method'; v_amount:=(v_line->>'amount')::numeric; v_ref:=nullif(btrim(v_line->>'reference_number'),'');
  if v_method not in ('cash','upi','card','bank','credit','wallet') or v_amount<=0 then raise exception 'invalid payment line'; end if;
  insert into public.payments(shop_id,branch_id,invoice_id,customer_id,payment_number,payment_method,amount,reference_number,status,notes,payment_date,created_by)
  values(p_shop_id,v_branch,p_invoice_id,p_customer_id,v_receipt,v_method,v_amount,v_ref,'completed',nullif(btrim(p_notes),''),p_payment_date,v_user) returning id into v_first;
 end loop;
 update public.invoices set paid_amount=paid_amount+v_total,due_amount=greatest(due_amount-v_total,0),payment_status=case when due_amount-v_total<=0 then 'paid' else 'partial' end where id=p_invoice_id and shop_id=p_shop_id;
 return query select v_first,v_receipt;
end $$;

create or replace function public.billnivo_payment_receipt(p_shop_id uuid,p_receipt_number text)
returns table(receipt_number text,payment_date timestamptz,customer_id uuid,customer_name text,customer_mobile text,invoice_id uuid,invoice_number text,invoice_total numeric,invoice_paid_amount numeric,invoice_due_amount numeric,received_by text,total_received numeric,lines jsonb)
language plpgsql stable security definer set search_path=public,pg_temp as $$
begin
 if not public.billnivo_has_shop_role(p_shop_id,array['owner','admin','manager','cashier','accountant']) then raise exception 'permission denied' using errcode='42501'; end if;
 return query select p.payment_number::text,min(p.payment_date),c.id,c.name::text,c.mobile::text,i.id,i.invoice_number::text,i.total_amount,i.paid_amount,i.due_amount,max(su.full_name)::text,sum(p.amount),
 jsonb_agg(jsonb_build_object('id',p.id,'payment_method',p.payment_method,'amount',p.amount,'reference_number',p.reference_number,'status',p.status) order by p.created_at)
 from public.payments p left join public.customers c on c.id=p.customer_id left join public.invoices i on i.id=p.invoice_id left join public.shop_users su on su.user_id=p.created_by and su.shop_id=p.shop_id
 where p.shop_id=p_shop_id and p.payment_number=p_receipt_number group by p.payment_number,c.id,c.name,c.mobile,i.id,i.invoice_number,i.total_amount,i.paid_amount,i.due_amount;
end $$;

revoke all on function public.billnivo_payment_list(uuid,text,text,text,date,date,uuid,integer,integer) from public;
revoke all on function public.billnivo_payment_stats(uuid) from public;
revoke all on function public.billnivo_payment_customer_search(uuid,text,integer) from public;
revoke all on function public.billnivo_receive_payment(uuid,uuid,uuid,timestamptz,jsonb,text,uuid) from public;
revoke all on function public.billnivo_payment_receipt(uuid,text) from public;
grant execute on function public.billnivo_payment_list(uuid,text,text,text,date,date,uuid,integer,integer) to authenticated;
grant execute on function public.billnivo_payment_stats(uuid) to authenticated;
grant execute on function public.billnivo_payment_customer_search(uuid,text,integer) to authenticated;
grant execute on function public.billnivo_receive_payment(uuid,uuid,uuid,timestamptz,jsonb,text,uuid) to authenticated;
grant execute on function public.billnivo_payment_receipt(uuid,text) to authenticated;
```

## 18. How to run/test the module
1. Apply existing Billnivo migrations first, including the migration that defines `billnivo_has_shop_role`. 2. Apply `20260811_payment_management.sql`. 3. Confirm the two existing public Supabase environment variables. 4. Start the existing application with `npm run dev`. 5. Sign in as an active shop user and open `/payments`. 6. Test filtering and pagination. 7. Choose Receive Payment, search a real customer, choose an outstanding invoice, record single and split payments, and verify both `payments` and invoice balances. 8. Open/print the generated receipt. 9. Sign in to a different shop and confirm tenant isolation.

## 19. CRUD testing checklist
- [ ] Unauthenticated users are redirected to login.
- [ ] Inactive shop users are rejected.
- [ ] Payments are isolated by authenticated `shop_id`.
- [ ] Total Received/Cash/UPI/Card/Bank totals use real completed payment rows.
- [ ] Credit Outstanding uses real invoice dues.
- [ ] Search works for payment ID, invoice, customer name and mobile.
- [ ] Status, method, date and cashier filters work in PostgreSQL.
- [ ] Pagination is database-side.
- [ ] Customer search uses real data.
- [ ] Only outstanding completed invoices can be selected.
- [ ] Single payment works.
- [ ] Split payment works.
- [ ] Amount <= 0 is rejected.
- [ ] Payment greater than invoice due is rejected.
- [ ] Customer/invoice mismatch is rejected server-side.
- [ ] Double-submit UI is disabled while processing.
- [ ] Request-key receipt grouping makes a repeated identical request idempotent.
- [ ] Invoice paid/due/payment status update atomically with payment inserts.
- [ ] Payment receipt groups split rows correctly.
- [ ] Receipt print works.
- [ ] CSV export works.
- [ ] No payment hard-delete is exposed.
- [ ] Light/dark styles reuse Billnivo classes.
- [ ] Drawer is usable on mobile.
- [ ] Table scrolls instead of causing page overflow.
- [ ] No service-role key is exposed.
- [ ] No mock payment/customer/invoice data is present.
- [ ] New Payment module TS/TSX files pass TypeScript syntax parsing.

### Verification note
The newly created Payment Management TS/TSX files were parsed with the installed TypeScript compiler and reported zero syntax diagnostics. A full-project `tsc` remains blocked by unrelated pre-existing syntax errors in `src/app/suppliers/9.ts` and `src/components/purchases/purchase-table.tsx`; those files are not modified by this module.
