# Billnivo — Expense Management — Full Next.js + Supabase Implementation

## 1. Analyze the uploaded UI

The reference contains four coordinated Expense Management states: a light-theme dashboard/list, a light-theme Add Expense drawer, a dark-theme dashboard, and a dark-theme Edit/Delete flow. The visual system uses the existing Billnivo shell, compact KPI cards, a category donut/breakdown, a filterable expense table, right-side drawers, receipt attachments, confirmation dialogs, inline validation, toast feedback, and responsive light/dark treatment.

The implementation below keeps those interaction patterns while using real Supabase data. It does not add a second application shell, sidebar, header, theme provider, or Supabase client.

## 2. Identify the module and features

Module: **Expense Management**. Implemented features include dashboard KPIs, expense list, add/edit/view/delete-as-archive, title/reference/notes search, category/payment/date filters, private receipt upload/view, category creation, today/month totals, selected-period category breakdown, created-by display, audit history, loading/error/empty states, server pagination, CSV export, validation and success/error toasts.

The standard category names (Rent, Salary, Electricity, Internet, Transport, Maintenance, Marketing, Miscellaneous) are **not hardcoded as fake database rows**. The UI reads `expense_categories` from Supabase and allows authorized users to create those or any custom category.

## 3. Identify the existing Supabase tables required

Primary existing tables:

```text
shops
branches
shop_users
expense_categories
expenses
```

The existing `expenses` schema already supplies `shop_id`, `branch_id`, `category_id`, `title`, PostgreSQL `numeric(14,2)` amount, date, payment method, reference, notes, receipt field, creator and timestamps. The migration below adds only the pieces the supplied schema cannot represent safely: soft deletion and a detailed expense audit trail.

## 4. Explain database relationships used

```text
auth.users
   │
   ▼
shop_users ──► shops
   │             │
   └─branch_id   ├──► expense_categories
                 │
                 └──► expenses ──► expense_activity
                          │
                          └── category_id ──► expense_categories
```

`shop_users` is the trusted bridge between `auth.uid()` and tenant context. The browser never supplies a trusted `shop_id`. Branch-assigned users are restricted to their branch in application reads and secure RPC mutations.

## 5. Complete file/folder structure

```text
src/
├── app/
│   └── expenses/
│       ├── page.tsx
│       ├── loading.tsx
│       ├── error.tsx
│       ├── export/
│       │   └── route.ts
│       └── [id]/
│           ├── page.tsx
│           └── receipt/
│               └── route.ts
├── components/
│   ├── expenses/
│   │   ├── expense-actions.tsx
│   │   ├── expense-breakdown.tsx
│   │   ├── expense-filters.tsx
│   │   ├── expense-form-drawer.tsx
│   │   ├── expense-pagination.tsx
│   │   ├── expense-stats.tsx
│   │   ├── expense-table.tsx
│   │   └── expense-ui.tsx
│   └── layout/
│       └── sidebar.tsx                # small existing-file update
├── services/
│   └── expenses/
│       ├── auth.ts
│       ├── queries.ts
│       └── mutations.ts
├── types/
│   └── expense.ts
└── validations/
    └── expense.ts

supabase/
└── migrations/
    └── 20260811_expense_management.sql
```

## 6. Required npm packages

No new package is required. This module reuses the project dependencies already present: Next.js, React, TypeScript, Tailwind CSS, `@supabase/supabase-js`, `@supabase/ssr`, and `lucide-react`.

## 7. Installation commands

No installation command is required.

## 8. Environment variables required

```env
NEXT_PUBLIC_SUPABASE_URL=...
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=...
```

No service-role key is used by this module. Receipts are stored in a private Supabase Storage bucket and accessed through authenticated, short-lived signed URLs.

## 9. Complete code file-by-file

The complete implementation is below. No mock expense/business records are used.

## 10. Exact path before every code block

### NEW FILE: `src/types/expense.ts`

**Why:** Shared TypeScript types for expense list, dashboard, detail, audit and mutation results.

File: `src/types/expense.ts`

```ts
export type ExpenseShopRole = "owner" | "admin" | "manager" | "cashier" | "inventory" | "accountant";
export type ExpensePaymentMethod = "cash" | "upi" | "card" | "bank" | "wallet" | "other";
export type ExpensePeriod = "today" | "month" | "custom";

export interface ExpenseShopContext {
  userId: string;
  shopId: string;
  branchId: string | null;
  role: ExpenseShopRole;
}

export interface ExpenseCategory {
  id: string;
  name: string;
  is_active: boolean;
}

export interface ExpenseListFilters {
  query?: string;
  categoryId?: string;
  paymentMethod?: ExpensePaymentMethod | "all";
  dateFrom?: string;
  dateTo?: string;
  period?: ExpensePeriod;
  page?: number;
  pageSize?: number;
}

export interface ExpenseListItem {
  id: string;
  title: string;
  amount: string;
  expense_date: string;
  payment_method: string | null;
  reference_number: string | null;
  notes: string | null;
  receipt_url: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
  category_id: string | null;
  category_name: string | null;
  created_by_name: string | null;
}

export interface ExpenseListResult {
  expenses: ExpenseListItem[];
  count: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface ExpenseBreakdownItem {
  category_id: string | null;
  category_name: string;
  amount: string;
  percentage: number;
}

export interface ExpenseStats {
  today_total: string;
  today_count: number;
  month_total: string;
  month_count: number;
  period_total: string;
  period_count: number;
  largest_category_name: string | null;
  largest_category_amount: string;
  largest_category_percentage: number;
  breakdown: ExpenseBreakdownItem[];
}

export interface ExpenseDetail extends ExpenseListItem {
  branch_id: string | null;
  shop_id: string;
  activity: ExpenseActivity[];
}

export interface ExpenseActivity {
  id: string;
  action: "created" | "updated" | "deleted" | "receipt_uploaded";
  actor_name: string | null;
  created_at: string;
  metadata: Record<string, unknown>;
}

export interface ExpenseActionResult {
  ok: boolean;
  message: string;
  id?: string;
  fieldErrors?: Record<string, string>;
}
```

### NEW FILE: `src/validations/expense.ts`

**Why:** Reusable server/client-safe expense and receipt validation.

File: `src/validations/expense.ts`

```ts
import type { ExpensePaymentMethod } from "@/types/expense";

const PAYMENT_METHODS = new Set<ExpensePaymentMethod>(["cash", "upi", "card", "bank", "wallet", "other"]);
const ALLOWED_RECEIPT_TYPES = new Set(["application/pdf", "image/jpeg", "image/png"]);
export const MAX_EXPENSE_RECEIPT_BYTES = 5 * 1024 * 1024;

export interface ParsedExpenseInput {
  title: string;
  categoryId: string;
  amount: string;
  expenseDate: string;
  paymentMethod: ExpensePaymentMethod;
  referenceNumber: string | null;
  notes: string | null;
}

export function validateExpenseFormData(formData: FormData): {
  value?: ParsedExpenseInput;
  fieldErrors: Record<string, string>;
} {
  const fieldErrors: Record<string, string> = {};
  const title = String(formData.get("title") ?? "").trim();
  const categoryId = String(formData.get("categoryId") ?? "").trim();
  const amount = String(formData.get("amount") ?? "").trim();
  const expenseDate = String(formData.get("expenseDate") ?? "").trim();
  const paymentMethod = String(formData.get("paymentMethod") ?? "").trim() as ExpensePaymentMethod;
  const referenceNumber = String(formData.get("referenceNumber") ?? "").trim() || null;
  const notes = String(formData.get("notes") ?? "").trim() || null;

  if (!title) fieldErrors.title = "Expense title is required.";
  if (title.length > 200) fieldErrors.title = "Expense title must be 200 characters or fewer.";
  if (!categoryId) fieldErrors.categoryId = "Expense category is required.";
  if (!/^[0-9a-f-]{36}$/i.test(categoryId)) fieldErrors.categoryId = "Select a valid expense category.";

  const amountNumber = Number(amount);
  if (!amount || !Number.isFinite(amountNumber) || amountNumber <= 0) fieldErrors.amount = "Amount must be greater than zero.";
  if (amountNumber > 999999999999.99) fieldErrors.amount = "Amount is too large.";

  if (!/^\d{4}-\d{2}-\d{2}$/.test(expenseDate)) fieldErrors.expenseDate = "A valid expense date is required.";
  if (!PAYMENT_METHODS.has(paymentMethod)) fieldErrors.paymentMethod = "Select a valid payment method.";
  if (referenceNumber && referenceNumber.length > 150) fieldErrors.referenceNumber = "Reference must be 150 characters or fewer.";
  if (notes && notes.length > 2000) fieldErrors.notes = "Notes must be 2,000 characters or fewer.";

  return Object.keys(fieldErrors).length
    ? { fieldErrors }
    : { value: { title, categoryId, amount, expenseDate, paymentMethod, referenceNumber, notes }, fieldErrors };
}

export function validateReceipt(file: File | null): string | null {
  if (!file || file.size === 0) return null;
  if (!ALLOWED_RECEIPT_TYPES.has(file.type)) return "Receipt must be a PDF, JPG, or PNG file.";
  if (file.size > MAX_EXPENSE_RECEIPT_BYTES) return "Receipt must be 5 MB or smaller.";
  return null;
}

export function validateCategoryName(raw: string) {
  const name = raw.trim();
  if (!name) return { error: "Category name is required." };
  if (name.length > 100) return { error: "Category name must be 100 characters or fewer." };
  return { name };
}
```

### NEW FILE: `src/services/expenses/auth.ts`

**Why:** Server-only authenticated shop/branch/role resolution.

File: `src/services/expenses/auth.ts`

```ts
import "server-only";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { ExpenseShopContext, ExpenseShopRole } from "@/types/expense";

export type ExpensePermission = "read" | "write" | "delete" | "category";
const permissions: Record<ExpensePermission, ExpenseShopRole[]> = {
  read: ["owner", "admin", "manager", "accountant"],
  write: ["owner", "admin", "manager", "accountant"],
  delete: ["owner", "admin", "manager"],
  category: ["owner", "admin", "manager", "accountant"],
};

export async function requireExpenseContext(permission: ExpensePermission = "read"): Promise<ExpenseShopContext> {
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) redirect("/login");

  const { data: membership, error } = await supabase
    .from("shop_users")
    .select("shop_id,branch_id,role,is_active")
    .eq("user_id", user.id)
    .eq("is_active", true)
    .limit(1)
    .maybeSingle();

  if (error) {
    console.error("Expense membership lookup failed", error);
    throw new Error("Unable to verify your Billnivo account.");
  }
  if (!membership) throw new Error("No active shop is assigned to this account.");

  const role = membership.role as ExpenseShopRole;
  if (!permissions[permission].includes(role)) throw new Error("You do not have permission to perform this action.");

  return { userId: user.id, shopId: membership.shop_id, branchId: membership.branch_id, role };
}
```

### NEW FILE: `src/services/expenses/queries.ts`

**Why:** Shop-scoped expense SELECT, search, filtering, pagination, dashboard stats and detail queries.

File: `src/services/expenses/queries.ts`

```ts
import "server-only";
import { createClient } from "@/lib/supabase/server";
import { requireExpenseContext } from "@/services/expenses/auth";
import type { ExpenseCategory, ExpenseDetail, ExpenseListFilters, ExpenseListItem, ExpenseListResult, ExpenseStats } from "@/types/expense";

function periodDates(filters: ExpenseListFilters) {
  const now = new Date();
  const local = new Date(now.getTime() - now.getTimezoneOffset() * 60000);
  const today = local.toISOString().slice(0, 10);
  if (filters.period === "today") return { from: today, to: today };
  if (filters.period === "month" || (!filters.dateFrom && !filters.dateTo && !filters.period)) {
    return { from: `${today.slice(0, 7)}-01`, to: today };
  }
  return { from: filters.dateFrom, to: filters.dateTo };
}

function safeSearch(value: string) {
  return value.replace(/[,%()]/g, " ").trim();
}

export async function getExpenseCategories(): Promise<ExpenseCategory[]> {
  const ctx = await requireExpenseContext("read");
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("expense_categories")
    .select("id,name,is_active")
    .eq("shop_id", ctx.shopId)
    .eq("is_active", true)
    .order("name");
  if (error) throw new Error("Unable to load expense categories.");
  return data ?? [];
}

export async function getExpenseList(filters: ExpenseListFilters = {}): Promise<ExpenseListResult> {
  const ctx = await requireExpenseContext("read");
  const supabase = await createClient();
  const pageSize = Math.min(Math.max(Number(filters.pageSize ?? 10), 5), 100);
  const page = Math.max(Number(filters.page ?? 1), 1);
  const fromIndex = (page - 1) * pageSize;
  const { from, to } = periodDates(filters);

  let query = supabase
    .from("expenses")
    .select("id,title,amount,expense_date,payment_method,reference_number,notes,receipt_url,created_by,created_at,updated_at,category_id,expense_categories(name)", { count: "exact" })
    .eq("shop_id", ctx.shopId)
    .is("deleted_at", null);

  if (ctx.branchId) query = query.eq("branch_id", ctx.branchId);
  if (filters.categoryId) query = query.eq("category_id", filters.categoryId);
  if (filters.paymentMethod && filters.paymentMethod !== "all") query = query.eq("payment_method", filters.paymentMethod);
  if (from) query = query.gte("expense_date", from);
  if (to) query = query.lte("expense_date", to);
  if (filters.query?.trim()) {
    const q = safeSearch(filters.query);
    query = query.or(`title.ilike.%${q}%,reference_number.ilike.%${q}%,notes.ilike.%${q}%`);
  }

  const { data, count, error } = await query.order("expense_date", { ascending: false }).order("created_at", { ascending: false }).range(fromIndex, fromIndex + pageSize - 1);
  if (error) {
    console.error("Expense list failed", error);
    throw new Error("Unable to load expenses.");
  }

  const userIds = [...new Set((data ?? []).map((row) => row.created_by).filter(Boolean))] as string[];
  const names = new Map<string, string>();
  if (userIds.length) {
    const { data: users } = await supabase.from("shop_users").select("user_id,full_name").eq("shop_id", ctx.shopId).in("user_id", userIds);
    for (const user of users ?? []) names.set(user.user_id, user.full_name);
  }

  const expenses: ExpenseListItem[] = (data ?? []).map((row) => {
    const relation = row.expense_categories as unknown as { name: string } | { name: string }[] | null;
    const categoryName = Array.isArray(relation) ? relation[0]?.name ?? null : relation?.name ?? null;
    return {
      id: row.id,
      title: row.title,
      amount: String(row.amount),
      expense_date: row.expense_date,
      payment_method: row.payment_method,
      reference_number: row.reference_number,
      notes: row.notes,
      receipt_url: row.receipt_url,
      created_by: row.created_by,
      created_at: row.created_at,
      updated_at: row.updated_at,
      category_id: row.category_id,
      category_name: categoryName,
      created_by_name: row.created_by ? names.get(row.created_by) ?? null : null,
    };
  });

  const total = count ?? 0;
  return { expenses, count: total, page, pageSize, totalPages: Math.max(1, Math.ceil(total / pageSize)) };
}

export async function getExpenseStats(filters: ExpenseListFilters = {}): Promise<ExpenseStats> {
  const ctx = await requireExpenseContext("read");
  const supabase = await createClient();
  const { from, to } = periodDates(filters);
  const { data, error } = await supabase.rpc("billnivo_expense_stats", {
    p_shop_id: ctx.shopId,
    p_branch_id: ctx.branchId,
    p_from: from ?? null,
    p_to: to ?? null,
  });
  if (error) {
    console.error("Expense stats failed", error);
    throw new Error("Unable to load expense totals.");
  }
  const value = (Array.isArray(data) ? data[0] : data) as ExpenseStats | null;
  return value ?? { today_total: "0", today_count: 0, month_total: "0", month_count: 0, period_total: "0", period_count: 0, largest_category_name: null, largest_category_amount: "0", largest_category_percentage: 0, breakdown: [] };
}

export async function getExpenseDetail(id: string): Promise<ExpenseDetail | null> {
  const ctx = await requireExpenseContext("read");
  const supabase = await createClient();
  let query = supabase.from("expenses").select("id,shop_id,branch_id,title,amount,expense_date,payment_method,reference_number,notes,receipt_url,created_by,created_at,updated_at,category_id,expense_categories(name)").eq("id", id).eq("shop_id", ctx.shopId).is("deleted_at", null);
  if (ctx.branchId) query = query.eq("branch_id", ctx.branchId);
  const { data, error } = await query.maybeSingle();
  if (error) throw new Error("Unable to load this expense.");
  if (!data) return null;

  const { data: activityRows } = await supabase
    .from("expense_activity")
    .select("id,action,actor_user_id,created_at,metadata")
    .eq("expense_id", id)
    .eq("shop_id", ctx.shopId)
    .order("created_at", { ascending: false });

  const actorIds = [...new Set((activityRows ?? []).map((x) => x.actor_user_id).filter(Boolean))] as string[];
  const actorNames = new Map<string, string>();
  if (actorIds.length) {
    const { data: actors } = await supabase.from("shop_users").select("user_id,full_name").eq("shop_id", ctx.shopId).in("user_id", actorIds);
    for (const actor of actors ?? []) actorNames.set(actor.user_id, actor.full_name);
  }
  let createdByName: string | null = null;
  if (data.created_by) {
    const { data: creator } = await supabase.from("shop_users").select("full_name").eq("shop_id", ctx.shopId).eq("user_id", data.created_by).maybeSingle();
    createdByName = creator?.full_name ?? null;
  }
  const relation = data.expense_categories as unknown as { name: string } | { name: string }[] | null;
  const categoryName = Array.isArray(relation) ? relation[0]?.name ?? null : relation?.name ?? null;

  return {
    id: data.id,
    shop_id: data.shop_id,
    branch_id: data.branch_id,
    title: data.title,
    amount: String(data.amount),
    expense_date: data.expense_date,
    payment_method: data.payment_method,
    reference_number: data.reference_number,
    notes: data.notes,
    receipt_url: data.receipt_url,
    created_by: data.created_by,
    created_at: data.created_at,
    updated_at: data.updated_at,
    category_id: data.category_id,
    category_name: categoryName,
    created_by_name: createdByName,
    activity: (activityRows ?? []).map((row) => ({
      id: row.id,
      action: row.action,
      actor_name: row.actor_user_id ? actorNames.get(row.actor_user_id) ?? null : null,
      created_at: row.created_at,
      metadata: (row.metadata ?? {}) as Record<string, unknown>,
    })),
  };
}
```

### NEW FILE: `src/services/expenses/mutations.ts`

**Why:** Server Actions for add/edit/delete, category creation and private receipt upload.

File: `src/services/expenses/mutations.ts`

```ts
"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireExpenseContext } from "@/services/expenses/auth";
import { validateCategoryName, validateExpenseFormData, validateReceipt } from "@/validations/expense";
import type { ExpenseActionResult } from "@/types/expense";

const RECEIPT_BUCKET = "expense-receipts";

function safeFileName(name: string) {
  const base = name.split(/[\\/]/).pop() ?? "receipt";
  return base.replace(/[^a-zA-Z0-9._-]/g, "-").replace(/-+/g, "-").slice(-120);
}

async function uploadReceipt(shopId: string, expenseId: string, file: File) {
  const supabase = await createClient();
  const path = `${shopId}/${expenseId}/${crypto.randomUUID()}-${safeFileName(file.name)}`;
  const bytes = new Uint8Array(await file.arrayBuffer());
  const { error } = await supabase.storage.from(RECEIPT_BUCKET).upload(path, bytes, { contentType: file.type, upsert: false });
  if (error) {
    console.error("Expense receipt upload failed", error);
    throw new Error("Unable to upload the receipt. Please try again.");
  }
  return path;
}

export async function saveExpenseAction(formData: FormData): Promise<ExpenseActionResult> {
  try {
    const ctx = await requireExpenseContext("write");
    const { value, fieldErrors } = validateExpenseFormData(formData);
    const file = formData.get("receipt") instanceof File ? formData.get("receipt") as File : null;
    const fileError = validateReceipt(file);
    if (fileError) fieldErrors.receipt = fileError;
    if (!value || Object.keys(fieldErrors).length) return { ok: false, message: "Please correct the highlighted fields.", fieldErrors };

    const supabase = await createClient();
    const requestedId = String(formData.get("id") ?? "").trim();
    const expenseId = requestedId || crypto.randomUUID();
    let receiptPath: string | null = null;
    if (file && file.size > 0) receiptPath = await uploadReceipt(ctx.shopId, expenseId, file);

    const { data, error } = await supabase.rpc("billnivo_save_expense", {
      p_expense_id: expenseId,
      p_title: value.title,
      p_category_id: value.categoryId,
      p_amount: value.amount,
      p_expense_date: value.expenseDate,
      p_payment_method: value.paymentMethod,
      p_reference_number: value.referenceNumber,
      p_notes: value.notes,
      p_receipt_path: receiptPath,
    });

    if (error) {
      if (receiptPath) await supabase.storage.from(RECEIPT_BUCKET).remove([receiptPath]);
      console.error("Save expense failed", error);
      const message = error.message.includes("permission") ? "You do not have permission to save expenses." : error.message.includes("category") ? "Select a valid expense category." : "Unable to save expense. Please try again.";
      return { ok: false, message };
    }

    revalidatePath("/expenses");
    revalidatePath(`/expenses/${expenseId}`);
    return { ok: true, id: expenseId, message: requestedId ? "Expense updated successfully" : "Expense added successfully" };
  } catch (error) {
    console.error("Expense action failed", error);
    return { ok: false, message: error instanceof Error ? error.message : "Unable to save expense. Please try again." };
  }
}

export async function deleteExpenseAction(id: string): Promise<ExpenseActionResult> {
  try {
    await requireExpenseContext("delete");
    const supabase = await createClient();
    const { error } = await supabase.rpc("billnivo_delete_expense", { p_expense_id: id });
    if (error) {
      console.error("Delete expense failed", error);
      return { ok: false, message: "Unable to delete expense. Please try again." };
    }
    revalidatePath("/expenses");
    revalidatePath(`/expenses/${id}`);
    return { ok: true, id, message: "Expense deleted successfully" };
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : "Unable to delete expense." };
  }
}

export async function createExpenseCategoryAction(nameValue: string): Promise<ExpenseActionResult> {
  try {
    const ctx = await requireExpenseContext("category");
    const validation = validateCategoryName(nameValue);
    if (validation.error || !validation.name) return { ok: false, message: validation.error ?? "Invalid category." };
    const supabase = await createClient();
    const { data, error } = await supabase.from("expense_categories").insert({ shop_id: ctx.shopId, name: validation.name, is_active: true }).select("id").single();
    if (error) {
      const message = error.code === "23505" ? "This expense category already exists." : "Unable to add expense category.";
      return { ok: false, message };
    }
    revalidatePath("/expenses");
    return { ok: true, id: data.id, message: "Expense category added successfully" };
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : "Unable to add category." };
  }
}
```

### NEW FILE: `src/components/expenses/expense-ui.tsx`

**Why:** Small reusable expense formatting and page-shell helpers.

File: `src/components/expenses/expense-ui.tsx`

```tsx
"use client";

import { ReactNode } from "react";
import { IndianRupee } from "lucide-react";

export function ExpensePageFrame({ children }: { children: ReactNode }) {
  return <div className="min-h-[calc(100vh-3.5rem)] bg-slate-50 p-3 text-slate-900 dark:bg-[#071521] dark:text-slate-100 sm:p-4 md:p-5"><div className="mx-auto max-w-[1500px]">{children}</div></div>;
}

export function Money({ value, className = "" }: { value: string | number; className?: string }) {
  const number = Number(value || 0);
  return <span className={className}><IndianRupee className="mr-0.5 inline size-3" />{number.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>;
}

export function paymentMethodLabel(method: string | null) {
  if (!method) return "—";
  const labels: Record<string, string> = { cash: "Cash", upi: "UPI", card: "Card", bank: "Bank Transfer", wallet: "Wallet", other: "Other" };
  return labels[method] ?? method;
}
```

### NEW FILE: `src/components/expenses/expense-stats.tsx`

**Why:** Dashboard KPI cards.

File: `src/components/expenses/expense-stats.tsx`

```tsx
import { CalendarDays, CircleDollarSign, Tags } from "lucide-react";
import { Card } from "@/components/ui/primitives";
import { Money } from "@/components/expenses/expense-ui";
import type { ExpenseStats } from "@/types/expense";

export function ExpenseStatsCards({ stats }: { stats: ExpenseStats }) {
  const cards = [
    { label: "Expenses Today", value: stats.today_total, hint: `${stats.today_count} expenses`, icon: CalendarDays, tone: "amber" },
    { label: "Expenses This Month", value: stats.month_total, hint: `${stats.month_count} expenses`, icon: CircleDollarSign, tone: "indigo" },
    { label: "Largest Expense Category", value: stats.largest_category_amount, hint: stats.largest_category_name ? `${stats.largest_category_name} (${stats.largest_category_percentage.toFixed(1)}%)` : "No expenses", icon: Tags, tone: "rose" },
  ] as const;
  const tones = { amber: "bg-amber-50 text-amber-600 dark:bg-amber-500/10 dark:text-amber-400", indigo: "bg-indigo-50 text-indigo-600 dark:bg-indigo-500/10 dark:text-indigo-400", rose: "bg-rose-50 text-rose-600 dark:bg-rose-500/10 dark:text-rose-400" };
  return <div className="grid gap-3 md:grid-cols-3">{cards.map(({label,value,hint,icon:Icon,tone})=><Card key={label} className="flex min-h-24 items-center gap-3 p-4 shadow-sm"><div className={`grid size-11 shrink-0 place-items-center rounded-full ${tones[tone]}`}><Icon className="size-5"/></div><div><p className="text-[11px] text-slate-500 dark:text-slate-400">{label}</p><p className="mt-1 text-lg font-semibold"><Money value={value}/></p><p className="mt-0.5 text-[10px] text-slate-400">{hint}</p></div></Card>)}</div>;
}
```

### NEW FILE: `src/components/expenses/expense-breakdown.tsx`

**Why:** Responsive category breakdown/donut UI using real aggregate data.

File: `src/components/expenses/expense-breakdown.tsx`

```tsx
import { Card } from "@/components/ui/primitives";
import { Money } from "@/components/expenses/expense-ui";
import type { ExpenseBreakdownItem } from "@/types/expense";

export function ExpenseBreakdown({ items, total }: { items: ExpenseBreakdownItem[]; total: string }) {
  const colors = ["#4f46e5", "#8b5cf6", "#f59e0b", "#06b6d4", "#10b981", "#ef4444", "#ec4899", "#64748b"];
  let offset = 0;
  const stops = items.map((item, index) => { const start = offset; offset += item.percentage; return `${colors[index % colors.length]} ${start}% ${offset}%`; });
  const background = items.length ? `conic-gradient(${stops.join(",")})` : "conic-gradient(#e2e8f0 0 100%)";
  return <Card className="mt-3 p-4 shadow-sm"><h2 className="text-xs font-semibold">Category Breakdown</h2><div className="mt-4 grid items-center gap-5 md:grid-cols-[180px_1fr]"><div className="relative mx-auto size-32 rounded-full" style={{background}}><div className="absolute inset-5 grid place-items-center rounded-full bg-white text-center dark:bg-slate-900"><div><p className="text-[10px] text-slate-400">Total Expenses</p><p className="text-sm font-semibold"><Money value={total}/></p></div></div></div><div className="grid gap-x-6 gap-y-3 sm:grid-cols-2 lg:grid-cols-4">{items.length ? items.map((item,index)=><div key={`${item.category_id}-${index}`} className="flex items-center gap-2"><span className="size-2 rounded-full" style={{backgroundColor:colors[index%colors.length]}}/><div className="min-w-0"><p className="truncate text-[11px] font-medium">{item.category_name}</p><p className="text-[10px] text-slate-400">{item.percentage.toFixed(1)}% · <Money value={item.amount}/></p></div></div>) : <p className="text-xs text-slate-400">No expense data for this period.</p>}</div></div></Card>;
}
```

### NEW FILE: `src/components/expenses/expense-filters.tsx`

**Why:** Debounced search, category/payment/date filters backed by URL parameters.

File: `src/components/expenses/expense-filters.tsx`

```tsx
"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Search, X } from "lucide-react";
import { Button, Input, Select } from "@/components/ui/primitives";
import type { ExpenseCategory } from "@/types/expense";

export function ExpenseFilters({ categories }: { categories: ExpenseCategory[] }) {
  const router = useRouter(); const pathname = usePathname(); const params = useSearchParams();
  const [query, setQuery] = useState(params.get("query") ?? "");
  function update(key: string, value: string) { const next = new URLSearchParams(params.toString()); if (value) next.set(key, value); else next.delete(key); next.delete("page"); router.push(`${pathname}?${next.toString()}`); }
  useEffect(()=>{ const t=setTimeout(()=>{ if(query !== (params.get("query")??"")) update("query",query); },350); return ()=>clearTimeout(t); },[query]);
  function updateDate(key: "from"|"to", value: string) { const next = new URLSearchParams(params.toString()); if (value) next.set(key,value); else next.delete(key); next.set("period","custom"); next.delete("page"); router.push(`${pathname}?${next.toString()}`); }
  return <div className="flex flex-col gap-2 border-b border-slate-200 p-3 dark:border-slate-800 xl:flex-row"><div className="relative flex-1"><Search className="absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-slate-400"/><Input value={query} onChange={(e)=>setQuery(e.target.value)} placeholder="Search expenses..." className="pl-9"/></div><Select value={params.get("category")??""} onChange={(e)=>update("category",e.target.value)} className="md:w-44"><option value="">All Categories</option>{categories.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</Select><Select value={params.get("method")??""} onChange={(e)=>update("method",e.target.value)} className="md:w-44"><option value="">All Payment Modes</option><option value="cash">Cash</option><option value="upi">UPI</option><option value="card">Card</option><option value="bank">Bank Transfer</option><option value="wallet">Wallet</option><option value="other">Other</option></Select><Input type="date" value={params.get("from")??""} onChange={(e)=>updateDate("from",e.target.value)} aria-label="Expense date from" className="md:w-40"/><Input type="date" value={params.get("to")??""} onChange={(e)=>updateDate("to",e.target.value)} aria-label="Expense date to" className="md:w-40"/><Button variant="secondary" size="sm" onClick={()=>router.push(pathname)}><X className="size-3.5"/>Clear Filters</Button></div>;
}
```

### NEW FILE: `src/components/expenses/expense-pagination.tsx`

**Why:** Database-pagination controls.

File: `src/components/expenses/expense-pagination.tsx`

```tsx
"use client";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

export function ExpensePagination({page,totalPages,count,pageSize}:{page:number;totalPages:number;count:number;pageSize:number}){
 const router=useRouter(); const pathname=usePathname(); const params=useSearchParams();
 function go(nextPage:number){const q=new URLSearchParams(params.toString());q.set("page",String(nextPage));router.push(`${pathname}?${q.toString()}`)}
 const start=count ? (page-1)*pageSize+1 : 0; const end=Math.min(page*pageSize,count);
 return <div className="flex flex-col gap-2 border-t border-slate-200 px-3 py-3 text-[10px] text-slate-500 dark:border-slate-800 sm:flex-row sm:items-center sm:justify-between"><span>Showing {start} to {end} of {count} expenses</span><div className="flex items-center gap-1"><button disabled={page<=1} onClick={()=>go(page-1)} className="grid size-7 place-items-center rounded border border-slate-200 disabled:opacity-40 dark:border-slate-700"><ChevronLeft className="size-3"/></button>{Array.from({length:Math.min(totalPages,5)},(_,i)=>{const n=Math.max(1,Math.min(totalPages-4,page-2))+i;if(n>totalPages)return null;return <button key={n} onClick={()=>go(n)} className={`size-7 rounded text-[10px] ${n===page?"bg-indigo-600 text-white":"border border-slate-200 dark:border-slate-700"}`}>{n}</button>})}<button disabled={page>=totalPages} onClick={()=>go(page+1)} className="grid size-7 place-items-center rounded border border-slate-200 disabled:opacity-40 dark:border-slate-700"><ChevronRight className="size-3"/></button></div></div>
}
```

### NEW FILE: `src/components/expenses/expense-table.tsx`

**Why:** Responsive expense table, detail links, receipt links and edit actions.

File: `src/components/expenses/expense-table.tsx`

```tsx
"use client";

import Link from "next/link";
import { MoreVertical, Paperclip, ReceiptText } from "lucide-react";
import { useState } from "react";
import { ExpenseFormDrawer } from "@/components/expenses/expense-form-drawer";
import { Money, paymentMethodLabel } from "@/components/expenses/expense-ui";
import type { ExpenseCategory, ExpenseListItem } from "@/types/expense";

function fmtDate(date:string){return new Intl.DateTimeFormat("en-IN",{day:"2-digit",month:"short",year:"numeric"}).format(new Date(`${date}T00:00:00`))}
export function ExpenseTable({expenses,categories}:{expenses:ExpenseListItem[];categories:ExpenseCategory[]}){
 const [editing,setEditing]=useState<ExpenseListItem|null>(null);
 if(!expenses.length)return <div className="grid min-h-64 place-items-center p-8 text-center"><div><div className="mx-auto grid size-12 place-items-center rounded-full bg-indigo-50 text-indigo-600 dark:bg-indigo-500/10"><ReceiptText className="size-5"/></div><h3 className="mt-3 text-sm font-semibold">No expenses found</h3><p className="mt-1 text-xs text-slate-400">Add an expense or change the current filters.</p></div></div>;
 return <><div className="overflow-x-auto"><table className="w-full min-w-[900px] text-left text-[11px]"><thead className="bg-slate-50 text-[10px] uppercase tracking-wide text-slate-400 dark:bg-slate-950/40"><tr><th className="px-3 py-2.5">Date</th><th className="px-3 py-2.5">Expense</th><th className="px-3 py-2.5">Category</th><th className="px-3 py-2.5">Payment Mode</th><th className="px-3 py-2.5 text-right">Amount</th><th className="px-3 py-2.5">Created By</th><th className="px-3 py-2.5">Attachment</th><th className="px-3 py-2.5 text-right">Actions</th></tr></thead><tbody>{expenses.map(e=><tr key={e.id} className="border-t border-slate-100 hover:bg-slate-50/70 dark:border-slate-800 dark:hover:bg-slate-800/40"><td className="px-3 py-2.5 whitespace-nowrap">{fmtDate(e.expense_date)}</td><td className="px-3 py-2.5 font-medium"><Link href={`/expenses/${e.id}`} className="hover:text-indigo-600">{e.title}</Link></td><td className="px-3 py-2.5">{e.category_name??"Uncategorized"}</td><td className="px-3 py-2.5">{paymentMethodLabel(e.payment_method)}</td><td className="px-3 py-2.5 text-right font-medium"><Money value={e.amount}/></td><td className="px-3 py-2.5">{e.created_by_name??"—"}</td><td className="px-3 py-2.5">{e.receipt_url?<Link href={`/expenses/${e.id}/receipt`} target="_blank" className="inline-flex items-center gap-1 text-indigo-600"><Paperclip className="size-3"/>View</Link>:"—"}</td><td className="px-3 py-2.5 text-right"><button onClick={()=>setEditing(e)} className="grid size-7 place-items-center rounded border border-slate-200 dark:border-slate-700" aria-label={`Edit ${e.title}`}><MoreVertical className="size-3"/></button></td></tr>)}</tbody></table></div><ExpenseFormDrawer open={Boolean(editing)} onClose={()=>setEditing(null)} categories={categories} expense={editing}/></>
}
```

### NEW FILE: `src/components/expenses/expense-form-drawer.tsx`

**Why:** Reusable Add/Edit drawer with receipt upload, category creation and delete confirmation.

File: `src/components/expenses/expense-form-drawer.tsx`

```tsx
"use client";

import { FormEvent, useEffect, useRef, useState, useTransition } from "react";
import { FileText, Plus, Upload, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { Button, Field, Input, Select, Textarea } from "@/components/ui/primitives";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { useBillnivo } from "@/providers/billnivo-provider";
import { createExpenseCategoryAction, deleteExpenseAction, saveExpenseAction } from "@/services/expenses/mutations";
import type { ExpenseCategory, ExpenseListItem } from "@/types/expense";

export function ExpenseFormDrawer({open,onClose,categories,expense}:{open:boolean;onClose:()=>void;categories:ExpenseCategory[];expense?:ExpenseListItem|null}){
 const router=useRouter(); const {addToast}=useBillnivo(); const [pending,startTransition]=useTransition(); const [errors,setErrors]=useState<Record<string,string>>({}); const [deleteOpen,setDeleteOpen]=useState(false); const [categoryName,setCategoryName]=useState(""); const [addingCategory,setAddingCategory]=useState(false); const fileRef=useRef<HTMLInputElement>(null);
 useEffect(()=>{if(open)setErrors({})},[open,expense?.id]); if(!open)return null;
 async function submit(e:FormEvent<HTMLFormElement>){e.preventDefault();const fd=new FormData(e.currentTarget);if(expense?.id)fd.set("id",expense.id);startTransition(async()=>{const result=await saveExpenseAction(fd);if(!result.ok){setErrors(result.fieldErrors??{});addToast(result.message,"error");return;}addToast(result.message);onClose();router.refresh();})}
 async function remove(){if(!expense)return;startTransition(async()=>{const result=await deleteExpenseAction(expense.id);addToast(result.message,result.ok?"success":"error");if(result.ok){setDeleteOpen(false);onClose();router.refresh();}})}
 async function addCategory(){startTransition(async()=>{const result=await createExpenseCategoryAction(categoryName);addToast(result.message,result.ok?"success":"error");if(result.ok){setCategoryName("");setAddingCategory(false);router.refresh();}})}
 return <><div className="fixed inset-0 z-[70] bg-slate-950/35" onClick={onClose}/><aside className="fixed inset-y-0 right-0 z-[75] flex w-full max-w-[430px] flex-col border-l border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-[#0b1c2a]"><div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800"><h2 className="text-sm font-semibold">{expense?"Edit Expense":"Add Expense"}</h2><button onClick={onClose}><X className="size-4"/></button></div><form onSubmit={submit} className="flex min-h-0 flex-1 flex-col"><div className="flex-1 space-y-4 overflow-y-auto p-5"><Field label="Expense Title" required error={errors.title}><Input name="title" defaultValue={expense?.title??""} placeholder="e.g. Office Supplies"/></Field><Field label="Category" required error={errors.categoryId}><div className="flex gap-2"><Select name="categoryId" defaultValue={expense?.category_id??""}><option value="">Select category</option>{categories.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</Select><Button type="button" variant="secondary" size="sm" onClick={()=>setAddingCategory(v=>!v)}><Plus className="size-3"/></Button></div></Field>{addingCategory&&<div className="flex gap-2"><Input value={categoryName} onChange={e=>setCategoryName(e.target.value)} placeholder="New category name"/><Button type="button" size="sm" onClick={addCategory} loading={pending}>Add</Button></div>}<Field label="Amount" required error={errors.amount}><Input name="amount" type="number" min="0.01" step="0.01" defaultValue={expense?.amount??""} placeholder="0.00"/></Field><div className="grid grid-cols-2 gap-3"><Field label="Date" required error={errors.expenseDate}><Input name="expenseDate" type="date" defaultValue={expense?.expense_date??new Date().toISOString().slice(0,10)}/></Field><Field label="Payment Method" required error={errors.paymentMethod}><Select name="paymentMethod" defaultValue={expense?.payment_method??"upi"}><option value="cash">Cash</option><option value="upi">UPI</option><option value="card">Card</option><option value="bank">Bank Transfer</option><option value="wallet">Wallet</option><option value="other">Other</option></Select></Field></div><Field label="Reference" error={errors.referenceNumber}><Input name="referenceNumber" defaultValue={expense?.reference_number??""} placeholder="Transaction ID / Cheque No."/></Field><Field label="Notes" error={errors.notes}><Textarea name="notes" defaultValue={expense?.notes??""} maxLength={2000} placeholder="Expense notes..."/></Field><Field label="Upload Receipt" error={errors.receipt} hint="PDF, JPG, PNG. Maximum 5 MB."><button type="button" onClick={()=>fileRef.current?.click()} className="flex min-h-24 w-full flex-col items-center justify-center rounded-lg border border-dashed border-slate-300 text-xs text-slate-400 hover:border-indigo-400 dark:border-slate-700"><Upload className="mb-2 size-5"/>Choose receipt file</button><input ref={fileRef} className="hidden" name="receipt" type="file" accept="application/pdf,image/jpeg,image/png"/></Field>{expense?.receipt_url&&<a href={`/expenses/${expense.id}/receipt`} target="_blank" className="flex items-center gap-2 rounded-lg border border-slate-200 p-3 text-xs text-indigo-600 dark:border-slate-700"><FileText className="size-4"/>View current receipt</a>}<div className="rounded-lg bg-sky-50 p-3 text-[10px] text-sky-700 dark:bg-sky-500/10 dark:text-sky-300">Expense changes are recorded with timestamp and user in the expense audit trail.</div></div><div className="flex items-center justify-between gap-2 border-t border-slate-200 p-4 dark:border-slate-800"><div>{expense&&<Button type="button" variant="danger" size="sm" onClick={()=>setDeleteOpen(true)}>Delete</Button>}</div><div className="flex gap-2"><Button type="button" variant="secondary" onClick={onClose}>Cancel</Button><Button type="submit" loading={pending}>{expense?"Update Expense":"Save Expense"}</Button></div></div></form></aside><ConfirmDialog open={deleteOpen} title="Delete this expense?" description={expense?`“${expense.title}” will be removed from active expense reports while its audit record is preserved.`:""} confirmLabel="Delete Expense" loading={pending} onClose={()=>setDeleteOpen(false)} onConfirm={remove}/></>
}
```

### NEW FILE: `src/components/expenses/expense-actions.tsx`

**Why:** Add Expense action and drawer controller.

File: `src/components/expenses/expense-actions.tsx`

```tsx
"use client";
import { useState } from "react";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/primitives";
import { ExpenseFormDrawer } from "@/components/expenses/expense-form-drawer";
import type { ExpenseCategory } from "@/types/expense";
export function ExpenseActions({categories}:{categories:ExpenseCategory[]}){const [open,setOpen]=useState(false);return <><Button size="sm" onClick={()=>setOpen(true)}><Plus className="size-3.5"/>Add Expense</Button><ExpenseFormDrawer open={open} onClose={()=>setOpen(false)} categories={categories}/></>}
```

### NEW FILE: `src/app/expenses/page.tsx`

**Why:** Main Expense Management dashboard route.

File: `src/app/expenses/page.tsx`

```tsx
import Link from "next/link";
import { Download, SlidersHorizontal } from "lucide-react";
import { Card } from "@/components/ui/primitives";
import { ExpenseActions } from "@/components/expenses/expense-actions";
import { ExpenseBreakdown } from "@/components/expenses/expense-breakdown";
import { ExpenseFilters } from "@/components/expenses/expense-filters";
import { ExpensePageFrame } from "@/components/expenses/expense-ui";
import { ExpensePagination } from "@/components/expenses/expense-pagination";
import { ExpenseStatsCards } from "@/components/expenses/expense-stats";
import { ExpenseTable } from "@/components/expenses/expense-table";
import { getExpenseCategories, getExpenseList, getExpenseStats } from "@/services/expenses/queries";
import type { ExpensePaymentMethod, ExpensePeriod } from "@/types/expense";

export default async function ExpensesPage({searchParams}:{searchParams:Promise<{query?:string;category?:string;method?:ExpensePaymentMethod;period?:ExpensePeriod;from?:string;to?:string;page?:string}>}){
 const p=await searchParams; const period=p.period??"month"; const filters={query:p.query,categoryId:p.category,paymentMethod:p.method??"all",period,dateFrom:p.from,dateTo:p.to,page:Number(p.page??1),pageSize:10}; const [categories,list,stats]=await Promise.all([getExpenseCategories(),getExpenseList(filters),getExpenseStats(filters)]);
 const exportParams=new URLSearchParams(); Object.entries(p).forEach(([k,v])=>{if(v)exportParams.set(k,v)});
 return <ExpensePageFrame><div className="mb-4 flex flex-col gap-3 md:flex-row md:items-end md:justify-between"><div><div className="mb-2 text-[10px] text-slate-400">Home <span className="mx-1">›</span> Expenses</div><h1 className="text-xl font-semibold">Expenses</h1><p className="mt-1 text-[11px] text-slate-400">Track and manage business expenses.</p></div><div className="flex flex-wrap gap-2"><Link href={`/expenses/export?${exportParams.toString()}`} className="inline-flex h-8 items-center gap-2 rounded-md border border-slate-200 bg-white px-3 text-xs dark:border-slate-700 dark:bg-slate-900"><Download className="size-3.5"/>Export</Link><ExpenseActions categories={categories}/></div></div><div className="mb-3 flex gap-2"><Link href="/expenses?period=today" className={`rounded-md border px-4 py-2 text-xs ${period==="today"?"border-indigo-500 bg-indigo-50 text-indigo-600 dark:bg-indigo-500/10":"border-slate-200 dark:border-slate-700"}`}>Today</Link><Link href="/expenses?period=month" className={`rounded-md border px-4 py-2 text-xs ${period==="month"?"border-indigo-500 bg-indigo-50 text-indigo-600 dark:bg-indigo-500/10":"border-slate-200 dark:border-slate-700"}`}>This Month</Link><span className={`rounded-md border px-4 py-2 text-xs ${period==="custom"?"border-indigo-500 bg-indigo-50 text-indigo-600 dark:bg-indigo-500/10":"border-slate-200 dark:border-slate-700"}`}><SlidersHorizontal className="mr-1 inline size-3"/>Custom Range</span></div><ExpenseStatsCards stats={stats}/><ExpenseBreakdown items={stats.breakdown} total={stats.period_total}/><Card className="mt-3 overflow-hidden shadow-sm"><ExpenseFilters categories={categories}/><ExpenseTable expenses={list.expenses} categories={categories}/><ExpensePagination page={list.page} totalPages={list.totalPages} count={list.count} pageSize={list.pageSize}/></Card></ExpensePageFrame>
}
```

### NEW FILE: `src/app/expenses/loading.tsx`

**Why:** Expense dashboard skeleton state.

File: `src/app/expenses/loading.tsx`

```tsx
import { Card, Skeleton } from "@/components/ui/primitives";
export default function Loading(){return <div className="min-h-[calc(100vh-3.5rem)] bg-slate-50 p-5 dark:bg-[#071521]"><div className="mx-auto max-w-[1500px]"><Skeleton className="h-7 w-40"/><Skeleton className="mt-2 h-3 w-64"/><div className="mt-5 grid gap-3 md:grid-cols-3">{Array.from({length:3},(_,i)=><Card key={i} className="p-4"><Skeleton className="h-16 w-full"/></Card>)}</div><Card className="mt-3 p-4"><Skeleton className="h-40 w-full"/></Card><Card className="mt-3 p-4"><Skeleton className="h-10 w-full"/><Skeleton className="mt-4 h-64 w-full"/></Card></div></div>}
```

### NEW FILE: `src/app/expenses/error.tsx`

**Why:** Expense route error boundary.

File: `src/app/expenses/error.tsx`

```tsx
"use client";
import { AlertCircle, RotateCcw } from "lucide-react";
import { Button, Card } from "@/components/ui/primitives";
export default function ExpensesError({error,reset}:{error:Error&{digest?:string};reset:()=>void}){return <div className="grid min-h-[calc(100vh-3.5rem)] place-items-center bg-slate-50 p-4 dark:bg-[#071521]"><Card className="w-full max-w-lg p-6 text-center"><div className="mx-auto grid size-12 place-items-center rounded-full bg-rose-50 text-rose-500 dark:bg-rose-500/10"><AlertCircle className="size-6"/></div><h1 className="mt-4 text-base font-semibold">Unable to load expenses</h1><p className="mt-2 text-xs text-slate-500">{error.message||"A server error occurred while loading expenses."}</p><Button className="mt-4" onClick={reset}><RotateCcw className="size-4"/>Try Again</Button></Card></div>}
```

### NEW FILE: `src/app/expenses/[id]/page.tsx`

**Why:** Real expense detail and audit history page.

File: `src/app/expenses/[id]/page.tsx`

```tsx
import { notFound } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, FileText } from "lucide-react";
import { Card } from "@/components/ui/primitives";
import { ExpensePageFrame, Money, paymentMethodLabel } from "@/components/expenses/expense-ui";
import { getExpenseDetail } from "@/services/expenses/queries";
export default async function ExpenseDetailPage({params}:{params:Promise<{id:string}>}){const {id}=await params;const expense=await getExpenseDetail(id);if(!expense)notFound();return <ExpensePageFrame><Link href="/expenses" className="inline-flex items-center gap-1 text-xs text-slate-500"><ArrowLeft className="size-3"/>Back to expenses</Link><div className="mt-3 grid gap-3 lg:grid-cols-[1fr_360px]"><Card className="p-5"><div className="flex items-start justify-between gap-3"><div><p className="text-[10px] text-slate-400">Expense</p><h1 className="mt-1 text-xl font-semibold">{expense.title}</h1><p className="mt-1 text-xs text-slate-400">{expense.category_name??"Uncategorized"}</p></div><p className="text-xl font-semibold"><Money value={expense.amount}/></p></div><div className="mt-6 grid gap-4 border-t border-slate-200 pt-5 sm:grid-cols-2 dark:border-slate-800"><Info label="Date" value={expense.expense_date}/><Info label="Payment Method" value={paymentMethodLabel(expense.payment_method)}/><Info label="Reference" value={expense.reference_number??"—"}/><Info label="Created By" value={expense.created_by_name??"—"}/></div>{expense.notes&&<div className="mt-5"><p className="text-[10px] font-medium uppercase tracking-wide text-slate-400">Notes</p><p className="mt-2 whitespace-pre-wrap text-sm">{expense.notes}</p></div>}{expense.receipt_url&&<Link href={`/expenses/${expense.id}/receipt`} target="_blank" className="mt-5 inline-flex items-center gap-2 rounded-md border border-slate-200 px-3 py-2 text-xs text-indigo-600 dark:border-slate-700"><FileText className="size-4"/>View Receipt</Link>}</Card><Card className="p-5"><h2 className="text-sm font-semibold">Expense Activity</h2><div className="mt-4 space-y-4">{expense.activity.length?expense.activity.map(a=><div key={a.id} className="border-l-2 border-indigo-200 pl-3 dark:border-indigo-800"><p className="text-xs font-medium capitalize">{a.action.replace("_"," ")}</p><p className="mt-1 text-[10px] text-slate-400">{a.actor_name??"System"} · {new Intl.DateTimeFormat("en-IN",{dateStyle:"medium",timeStyle:"short"}).format(new Date(a.created_at))}</p></div>):<p className="text-xs text-slate-400">No activity recorded.</p>}</div></Card></div></ExpensePageFrame>}
function Info({label,value}:{label:string;value:string}){return <div><p className="text-[10px] text-slate-400">{label}</p><p className="mt-1 text-sm font-medium">{value}</p></div>}
```

### NEW FILE: `src/app/expenses/[id]/receipt/route.ts`

**Why:** Authenticated short-lived signed URL redirect for private receipts.

File: `src/app/expenses/[id]/receipt/route.ts`

```ts
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { requireExpenseContext } from "@/services/expenses/auth";
export async function GET(_:Request,{params}:{params:Promise<{id:string}>}){const {id}=await params;const ctx=await requireExpenseContext("read");const supabase=await createClient();let q=supabase.from("expenses").select("receipt_url,branch_id").eq("id",id).eq("shop_id",ctx.shopId).is("deleted_at",null);if(ctx.branchId)q=q.eq("branch_id",ctx.branchId);const {data}=await q.maybeSingle();if(!data?.receipt_url)return new NextResponse("Receipt not found",{status:404});const {data:signed,error}=await supabase.storage.from("expense-receipts").createSignedUrl(data.receipt_url,60);if(error||!signed?.signedUrl)return new NextResponse("Unable to open receipt",{status:500});return NextResponse.redirect(signed.signedUrl)}
```

### NEW FILE: `src/app/expenses/export/route.ts`

**Why:** Shop-scoped filtered CSV export.

File: `src/app/expenses/export/route.ts`

```ts
import { NextRequest, NextResponse } from "next/server";
import { getExpenseList } from "@/services/expenses/queries";
import type { ExpensePaymentMethod, ExpensePeriod } from "@/types/expense";
function csv(value:unknown){const text=String(value??"");return `"${text.replace(/"/g,'""')}"`}
export async function GET(req:NextRequest){const p=req.nextUrl.searchParams;const list=await getExpenseList({query:p.get("query")??undefined,categoryId:p.get("category")??undefined,paymentMethod:(p.get("method") as ExpensePaymentMethod)||"all",period:(p.get("period") as ExpensePeriod)||"month",dateFrom:p.get("from")??undefined,dateTo:p.get("to")??undefined,page:1,pageSize:100});const rows=["Date,Expense,Category,Payment Mode,Amount,Created By,Reference",...list.expenses.map(e=>[csv(e.expense_date),csv(e.title),csv(e.category_name),csv(e.payment_method),csv(e.amount),csv(e.created_by_name),csv(e.reference_number)].join(","))];return new NextResponse(rows.join("\n"),{headers:{"content-type":"text/csv; charset=utf-8","content-disposition":`attachment; filename="billnivo-expenses.csv"`}})}
```

### UPDATE FILE: `src/components/layout/sidebar.tsx`

**Why:** Connect the existing Billnivo Expenses navigation item to /expenses while preserving the existing shell.

File: `src/components/layout/sidebar.tsx`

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
  { label: "Dashboard", icon: Gauge, href: "#" },
  { label: "Sales / POS", icon: ShoppingCart, href: "/sales/pos" },
  { label: "Products", icon: Package, href: "/products" },
  { label: "Purchases", icon: Receipt, href: "/purchases" },
  { label: "Inventory", icon: Boxes, href: "/inventory" },
  { label: "Customers", icon: Contact, href: "/customers" },
  { label: "Suppliers", icon: Truck, href: "/suppliers" },
  { label: "Invoices", icon: FileText, href: "/invoices" },
  { label: "Payments", icon: CreditCard, href: "/payments" },
  { label: "Expenses", icon: HandCoins, href: "/expenses" },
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

### NEW FILE: `supabase/migrations/20260811_expense_management.sql`

**Why:** Required database support: RLS, private receipt storage, audit trail, soft delete, indexes and secure RPCs.

File: `supabase/migrations/20260811_expense_management.sql`

```sql
-- ============================================================
-- BILLNIVO - Expense Management
-- Adds soft-delete/audit support, private receipts, RLS and RPCs.
-- ============================================================

create or replace function public.billnivo_has_shop_role(p_shop_id uuid, p_roles text[])
returns boolean language sql stable security definer set search_path=public,pg_temp as $$
  select exists(select 1 from public.shop_users su where su.user_id=auth.uid() and su.shop_id=p_shop_id and su.is_active=true and su.role=any(p_roles));
$$;
revoke all on function public.billnivo_has_shop_role(uuid,text[]) from public;
grant execute on function public.billnivo_has_shop_role(uuid,text[]) to authenticated;

alter table public.expenses add column if not exists deleted_at timestamptz;
alter table public.expenses add column if not exists deleted_by uuid references auth.users(id);

create table if not exists public.expense_activity (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops(id) on delete cascade,
  branch_id uuid references public.branches(id) on delete set null,
  expense_id uuid not null references public.expenses(id) on delete cascade,
  action varchar(30) not null check(action in('created','updated','deleted','receipt_uploaded')),
  actor_user_id uuid references auth.users(id),
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists expenses_shop_date_idx on public.expenses(shop_id,expense_date desc) where deleted_at is null;
create index if not exists expenses_shop_category_idx on public.expenses(shop_id,category_id) where deleted_at is null;
create index if not exists expenses_shop_payment_idx on public.expenses(shop_id,payment_method) where deleted_at is null;
create index if not exists expenses_title_trgm_idx on public.expenses using gin(title gin_trgm_ops);
create index if not exists expense_activity_expense_idx on public.expense_activity(expense_id,created_at desc);

alter table public.expenses enable row level security;
alter table public.expense_categories enable row level security;
alter table public.expense_activity enable row level security;

drop policy if exists billnivo_expenses_select on public.expenses;
create policy billnivo_expenses_select on public.expenses for select to authenticated using (public.billnivo_has_shop_role(shop_id,array['owner','admin','manager','accountant']));
drop policy if exists billnivo_expense_categories_select on public.expense_categories;
create policy billnivo_expense_categories_select on public.expense_categories for select to authenticated using (public.billnivo_has_shop_role(shop_id,array['owner','admin','manager','accountant']));
drop policy if exists billnivo_expense_categories_insert on public.expense_categories;
create policy billnivo_expense_categories_insert on public.expense_categories for insert to authenticated with check (public.billnivo_has_shop_role(shop_id,array['owner','admin','manager','accountant']));
drop policy if exists billnivo_expense_categories_update on public.expense_categories;
create policy billnivo_expense_categories_update on public.expense_categories for update to authenticated using (public.billnivo_has_shop_role(shop_id,array['owner','admin','manager','accountant'])) with check (public.billnivo_has_shop_role(shop_id,array['owner','admin','manager','accountant']));
drop policy if exists billnivo_expense_activity_select on public.expense_activity;
create policy billnivo_expense_activity_select on public.expense_activity for select to authenticated using (public.billnivo_has_shop_role(shop_id,array['owner','admin','manager','accountant']));

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('expense-receipts','expense-receipts',false,5242880,array['application/pdf','image/jpeg','image/png'])
on conflict(id) do update set public=false,file_size_limit=excluded.file_size_limit,allowed_mime_types=excluded.allowed_mime_types;

drop policy if exists billnivo_expense_receipts_select on storage.objects;
create policy billnivo_expense_receipts_select on storage.objects for select to authenticated using (bucket_id='expense-receipts' and public.billnivo_has_shop_role(((storage.foldername(name))[1])::uuid,array['owner','admin','manager','accountant']));
drop policy if exists billnivo_expense_receipts_insert on storage.objects;
create policy billnivo_expense_receipts_insert on storage.objects for insert to authenticated with check (bucket_id='expense-receipts' and public.billnivo_has_shop_role(((storage.foldername(name))[1])::uuid,array['owner','admin','manager','accountant']));
drop policy if exists billnivo_expense_receipts_delete on storage.objects;
create policy billnivo_expense_receipts_delete on storage.objects for delete to authenticated using (bucket_id='expense-receipts' and public.billnivo_has_shop_role(((storage.foldername(name))[1])::uuid,array['owner','admin','manager','accountant']));

create or replace function public.billnivo_expense_stats(p_shop_id uuid,p_branch_id uuid default null,p_from date default null,p_to date default null)
returns jsonb language plpgsql stable security definer set search_path=public,pg_temp as $$
declare v_today_total numeric(14,2);v_today_count integer;v_month_total numeric(14,2);v_month_count integer;v_period_total numeric(14,2);v_period_count integer;v_breakdown jsonb;v_largest jsonb;
begin
 if not public.billnivo_has_shop_role(p_shop_id,array['owner','admin','manager','accountant']) then raise exception 'permission denied'; end if;
 select coalesce(sum(amount),0),count(*) into v_today_total,v_today_count from public.expenses where shop_id=p_shop_id and deleted_at is null and expense_date=current_date and (p_branch_id is null or branch_id=p_branch_id);
 select coalesce(sum(amount),0),count(*) into v_month_total,v_month_count from public.expenses where shop_id=p_shop_id and deleted_at is null and expense_date>=date_trunc('month',current_date)::date and expense_date<=current_date and (p_branch_id is null or branch_id=p_branch_id);
 select coalesce(sum(amount),0),count(*) into v_period_total,v_period_count from public.expenses where shop_id=p_shop_id and deleted_at is null and (p_branch_id is null or branch_id=p_branch_id) and (p_from is null or expense_date>=p_from) and (p_to is null or expense_date<=p_to);
 with grouped as (select e.category_id,coalesce(c.name,'Uncategorized') category_name,sum(e.amount)::numeric(14,2) amount from public.expenses e left join public.expense_categories c on c.id=e.category_id where e.shop_id=p_shop_id and e.deleted_at is null and (p_branch_id is null or e.branch_id=p_branch_id) and (p_from is null or e.expense_date>=p_from) and (p_to is null or e.expense_date<=p_to) group by e.category_id,c.name), ranked as (select *,case when v_period_total>0 then round((amount/v_period_total*100)::numeric,2) else 0 end percentage from grouped)
 select coalesce(jsonb_agg(jsonb_build_object('category_id',category_id,'category_name',category_name,'amount',amount::text,'percentage',percentage) order by amount desc),'[]'::jsonb), (select jsonb_build_object('category_name',category_name,'amount',amount::text,'percentage',percentage) from ranked order by amount desc limit 1) into v_breakdown,v_largest from ranked;
 return jsonb_build_object('today_total',v_today_total::text,'today_count',v_today_count,'month_total',v_month_total::text,'month_count',v_month_count,'period_total',v_period_total::text,'period_count',v_period_count,'largest_category_name',v_largest->>'category_name','largest_category_amount',coalesce(v_largest->>'amount','0'),'largest_category_percentage',coalesce((v_largest->>'percentage')::numeric,0),'breakdown',v_breakdown);
end;$$;
grant execute on function public.billnivo_expense_stats(uuid,uuid,date,date) to authenticated;

create or replace function public.billnivo_save_expense(p_expense_id uuid,p_title text,p_category_id uuid,p_amount numeric,p_expense_date date,p_payment_method text,p_reference_number text default null,p_notes text default null,p_receipt_path text default null)
returns uuid language plpgsql security definer set search_path=public,pg_temp as $$
declare v_user auth.users%rowtype;v_shop_id uuid;v_branch_id uuid;v_role text;v_existing public.expenses%rowtype;v_is_update boolean=false;v_old_receipt text;
begin
 select * into v_user from auth.users where id=auth.uid(); if v_user.id is null then raise exception 'not authenticated'; end if;
 select shop_id,branch_id,role into v_shop_id,v_branch_id,v_role from public.shop_users where user_id=auth.uid() and is_active=true limit 1;
 if v_shop_id is null or v_role<>all(array['owner','admin','manager','accountant']) then raise exception 'permission denied'; end if;
 if p_amount<=0 then raise exception 'amount must be greater than zero'; end if;
 if not exists(select 1 from public.expense_categories where id=p_category_id and shop_id=v_shop_id and is_active=true) then raise exception 'invalid category'; end if;
 select * into v_existing from public.expenses where id=p_expense_id and shop_id=v_shop_id and deleted_at is null for update;
 if found then v_is_update=true;v_old_receipt=v_existing.receipt_url;if v_branch_id is not null and v_existing.branch_id is distinct from v_branch_id then raise exception 'permission denied';end if;
  update public.expenses set title=btrim(p_title),category_id=p_category_id,amount=p_amount,expense_date=p_expense_date,payment_method=p_payment_method,reference_number=nullif(btrim(p_reference_number),''),notes=nullif(btrim(p_notes),''),receipt_url=coalesce(p_receipt_path,receipt_url) where id=p_expense_id;
 else
  insert into public.expenses(id,shop_id,branch_id,category_id,title,amount,expense_date,payment_method,reference_number,notes,receipt_url,created_by) values(p_expense_id,v_shop_id,v_branch_id,p_category_id,btrim(p_title),p_amount,p_expense_date,p_payment_method,nullif(btrim(p_reference_number),''),nullif(btrim(p_notes),''),p_receipt_path,auth.uid());
 end if;
 insert into public.expense_activity(shop_id,branch_id,expense_id,action,actor_user_id,metadata) values(v_shop_id,v_branch_id,p_expense_id,case when v_is_update then 'updated' else 'created' end,auth.uid(),jsonb_build_object('amount',p_amount,'category_id',p_category_id));
 if p_receipt_path is not null then insert into public.expense_activity(shop_id,branch_id,expense_id,action,actor_user_id,metadata) values(v_shop_id,v_branch_id,p_expense_id,'receipt_uploaded',auth.uid(),jsonb_build_object('path',p_receipt_path,'replaced',v_old_receipt)); end if;
 return p_expense_id;
end;$$;
revoke all on function public.billnivo_save_expense(uuid,text,uuid,numeric,date,text,text,text,text) from public;grant execute on function public.billnivo_save_expense(uuid,text,uuid,numeric,date,text,text,text,text) to authenticated;

create or replace function public.billnivo_delete_expense(p_expense_id uuid)
returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare v_shop_id uuid;v_branch_id uuid;v_role text;v_exp public.expenses%rowtype;
begin
 select shop_id,branch_id,role into v_shop_id,v_branch_id,v_role from public.shop_users where user_id=auth.uid() and is_active=true limit 1;
 if v_shop_id is null or v_role<>all(array['owner','admin','manager']) then raise exception 'permission denied'; end if;
 select * into v_exp from public.expenses where id=p_expense_id and shop_id=v_shop_id and deleted_at is null for update; if not found then raise exception 'expense not found'; end if;
 if v_branch_id is not null and v_exp.branch_id is distinct from v_branch_id then raise exception 'permission denied'; end if;
 update public.expenses set deleted_at=now(),deleted_by=auth.uid() where id=p_expense_id;
 insert into public.expense_activity(shop_id,branch_id,expense_id,action,actor_user_id,metadata) values(v_shop_id,v_exp.branch_id,p_expense_id,'deleted',auth.uid(),jsonb_build_object('title',v_exp.title,'amount',v_exp.amount));
end;$$;
revoke all on function public.billnivo_delete_expense(uuid) from public;grant execute on function public.billnivo_delete_expense(uuid) to authenticated;
```

## 11. Supabase SELECT logic

Every read begins with `requireExpenseContext()` which calls `supabase.auth.getUser()`, resolves the active `shop_users` row and obtains `shop_id`, optional `branch_id`, and role. Expense list reads always apply `shop_id`, `deleted_at IS NULL`, optional branch scope, server-side date/category/payment filters, PostgreSQL `ILIKE` search, sorting and `.range()` pagination.

Dashboard financial aggregation is done in PostgreSQL through `billnivo_expense_stats`, so the browser does not download the expense table to calculate monetary totals. Created-by names are resolved only for the users represented on the current page.

## 12. Supabase INSERT logic

Add Expense validates title/category/amount/date/payment mode on the server. If a receipt exists it is uploaded to the private `expense-receipts` bucket under a path beginning with the authenticated user's resolved `shop_id`. Then `billnivo_save_expense` validates the authenticated role/category again, inserts the expense with the trusted shop/branch/user values, and inserts its audit entry.

Category creation inserts only into the authenticated shop's `expense_categories` row set under RLS.

## 13. Supabase UPDATE logic

The same reusable drawer and `billnivo_save_expense` RPC handle editing. The RPC locks and verifies the existing expense belongs to the resolved shop/branch before changing it. `updated_at` continues to use the existing schema trigger. An `expense_activity` row records who changed the expense and when.

When a replacement receipt is supplied, the new private storage path is persisted and a `receipt_uploaded` audit event is recorded.

## 14. DELETE/archive logic

Expenses are accounting records, so the implementation does **not** physically destroy them. The UI says Delete Expense, but `billnivo_delete_expense` performs a soft delete by setting `deleted_at` and `deleted_by`, then writes an audit event. Active expense queries exclude those rows. This preserves accounting traceability while matching the user's delete workflow.

## 15. Search/filter/pagination logic

Search is debounced for 350 ms and is sent to PostgreSQL for `title`, `reference_number`, and `notes`. Category and payment mode filters are database predicates. From/to date inputs set the dashboard to a custom period. Today and This Month shortcuts use URL parameters. Pagination uses Supabase `.range()` with an exact row count; the browser never downloads the full expense table to paginate locally.

## 16. Authentication and shop_id isolation

```text
Supabase Auth user
      ↓
shop_users.user_id
      ↓
active membership
      ↓
trusted shop_id + branch_id + role
      ↓
Expense query / secure RPC
```

The browser never submits a trusted tenant identifier. Owner/admin/manager/accountant can read and write expenses; owner/admin/manager can delete/archive. An assigned `branch_id` is enforced for expense reads and mutations. Both application authorization and database RLS/RPC authorization are used.

## 17. Required RLS policies

# DATABASE CHANGES REQUIRED

Apply `supabase/migrations/20260811_expense_management.sql`.

The supplied base schema has `expense_categories` and `expenses`, but does not provide fields that can preserve deleted accounting records or a detailed create/update/delete audit trail. The migration therefore adds `expenses.deleted_at`, `expenses.deleted_by`, and the non-duplicative `expense_activity` audit table. It also creates the private `expense-receipts` Storage bucket, tenant-aware Storage policies, expense/category/activity RLS, useful indexes, `billnivo_expense_stats`, `billnivo_save_expense`, and `billnivo_delete_expense`.

No duplicate expense, dashboard, receipt, or category business table is created.

## 18. How to run/test the module

1. Add the files above to the existing Billnivo project, preserving paths.
2. Apply `supabase/migrations/20260811_expense_management.sql` with your normal Supabase migration process.
3. Confirm `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` are present.
4. Start the existing project with its normal `npm run dev` command.
5. Sign in as an Owner/Admin/Manager/Accountant and open `/expenses`.
6. Add at least one real expense category if the shop has none.
7. Create an expense with and without a receipt.
8. Verify dashboard totals, list, filters, search and pagination.
9. Open the expense detail page and confirm audit activity.
10. Edit the expense and verify the audit timestamp/user.
11. Delete it and confirm it disappears from active reports but remains in the database with `deleted_at`.
12. Sign into another shop and verify it cannot access the first shop's expense or receipt URL.

## 19. CRUD testing checklist

- [ ] Unauthenticated `/expenses` redirects to login.
- [ ] Inactive shop user cannot access expenses.
- [ ] Another shop's expense cannot be fetched by UUID.
- [ ] Branch-assigned user cannot read/write another branch's expense.
- [ ] Total Expenses Today uses real rows.
- [ ] Total Expenses This Month uses real rows.
- [ ] Category breakdown uses real PostgreSQL aggregates.
- [ ] Largest category is correct for the selected period.
- [ ] Expense title search runs in PostgreSQL.
- [ ] Reference/notes search runs in PostgreSQL.
- [ ] Category filter works.
- [ ] Payment-mode filter works.
- [ ] Date range filter works.
- [ ] Pagination runs in PostgreSQL.
- [ ] Empty state appears with no matching rows.
- [ ] Add Expense rejects blank title.
- [ ] Add Expense rejects missing category.
- [ ] Amount `0` and negative amounts are rejected.
- [ ] Valid numeric amount preserves two-decimal PostgreSQL precision.
- [ ] Add Expense writes the authenticated `shop_id`, branch and `created_by`.
- [ ] Custom category creation is shop-scoped.
- [ ] Duplicate category returns friendly error.
- [ ] PDF/JPG/PNG receipt upload works.
- [ ] Receipt above 5 MB is rejected.
- [ ] Unsupported receipt file type is rejected.
- [ ] Receipt bucket is private.
- [ ] Receipt view uses a short-lived signed URL.
- [ ] Another shop cannot access receipt objects.
- [ ] Edit form loads real database values.
- [ ] Update writes an audit event.
- [ ] Replacement receipt writes a receipt audit event.
- [ ] Delete confirmation is shown.
- [ ] Delete performs soft deletion rather than hard deletion.
- [ ] Deleted rows disappear from active expense reports.
- [ ] Delete writes `deleted_by` and an audit event.
- [ ] Unauthorized roles cannot bypass UI by invoking RPCs directly.
- [ ] Loading skeleton works.
- [ ] Error boundary works.
- [ ] Add/update/delete success toast works.
- [ ] Validation/server errors are user-friendly and do not expose raw PostgreSQL objects.
- [ ] Light theme is readable and matches Billnivo styling.
- [ ] Dark theme is readable and matches Billnivo styling.
- [ ] Desktop table/drawer layout works.
- [ ] Tablet layout remains usable.
- [ ] Mobile drawer fits the viewport and table scroll does not overflow the page.
- [ ] No service-role key is exposed.
- [ ] No mock expense records are present.

### Final verification

The new TypeScript/TSX files were syntax-checked with the installed TypeScript compiler API and returned zero syntax diagnostics. The implementation reuses the existing Billnivo Supabase utilities, shared UI primitives, toast system, theme and application shell rather than creating competing versions.
