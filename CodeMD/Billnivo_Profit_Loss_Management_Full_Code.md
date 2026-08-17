# Billnivo — Profit & Loss Management — Full Implementation

## 1. Analyze the uploaded UI

The supplied design shows four Profit & Loss states: a light-theme dashboard, a light-theme export/help drawer, a dark-theme profit dashboard, and dark-theme loading/error/empty states. The visual system uses the existing Billnivo shell, compact KPI cards, date presets, branch context, equation-style profit summary, trend charts, expense donut breakdown, profitable-product table, export controls, and responsive empty/error states.

The implementation below follows that structure while using only real Supabase data. No sample sales, products, expenses, or dashboard values are hardcoded.

## 2. Identify the module and features

**Module:** Profit & Loss Management

Implemented features: Revenue, Total Sales, COGS, Gross Profit, Gross Margin, Expenses, Net Profit, Net Profit Margin, Today/Week/Month/Year/Custom filters, branch filter, Revenue/Gross Profit/Net Profit trends, expense-category breakdown, top and low-profit products, previous-period comparison, calculation explanations/tooltips, PDF export, Excel-compatible export, browser print report, positive/loss styling, loading state, no-data state, server error state, authentication, tenant isolation, and role authorization.

## 3. Existing Supabase tables required

- `shop_users` — authenticated user to shop/branch/role resolution
- `shops` — shop name/currency context
- `branches` — branch filter and access validation
- `invoices` — completed sales totals/date/branch/payment state
- `invoice_items` — historical sale quantities, selling prices, discounts and `cost_price` for COGS/product profitability
- `expenses` — business operating expenses
- `expense_categories` — expense grouping/breakdown

No dashboard table is created.

## 4. Database relationships used

```text
auth.users
   ↓
shop_users
   ├── shop_id → shops
   └── branch_id → branches

shops
   ├── invoices ──→ invoice_items
   └── expenses ──→ expense_categories
```

For a completed invoice, revenue is calculated before GST using `subtotal - item_discount - invoice_discount + round_off`. COGS uses `invoice_items.quantity * invoice_items.cost_price`, preserving historical cost rather than today's product purchase price. Gross Profit = Revenue − COGS. Net Profit = Gross Profit − Expenses. Cancelled/refunded invoices are excluded.

## 5. Complete file/folder structure

```text
src/
├── app/profit-loss/
│   ├── page.tsx
│   ├── loading.tsx
│   ├── error.tsx
│   ├── export/
│   │   ├── pdf/route.ts
│   │   └── excel/route.ts
│   └── print/route.ts
├── components/profit-loss/
│   ├── profit-loss-ui.tsx
│   ├── profit-loss-filters.tsx
│   ├── metric-cards.tsx
│   ├── profit-equation.tsx
│   ├── trend-chart.tsx
│   ├── expense-breakdown.tsx
│   ├── comparison-card.tsx
│   ├── product-profit-table.tsx
│   └── export-panel.tsx
├── services/profit-loss/
│   ├── auth.ts
│   └── queries.ts
├── lib/profit-loss/pdf.ts
├── types/profit-loss.ts
└── components/layout/sidebar.tsx   (updated)

supabase/migrations/
└── 20260811_profit_loss_management.sql
```

## 6. Required npm packages

The existing Billnivo package set is sufficient: Next.js, React, TypeScript, Tailwind CSS, `@supabase/supabase-js`, `@supabase/ssr`, and `lucide-react`. No extra chart, PDF, or spreadsheet package is required. Charts are responsive SVG/CSS; PDF is generated server-side; Excel export uses SpreadsheetML.

## 7. Installation commands

No new packages are required, so there is no installation command.

## 8. Environment variables required

```env
NEXT_PUBLIC_SUPABASE_URL=...
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=...
```

No service-role key is required or exposed.

## 9. Complete code file-by-file

File: src/types/profit-loss.ts

```ts
export type ShopRole =
  | "owner"
  | "admin"
  | "manager"
  | "cashier"
  | "inventory"
  | "accountant";

export interface ProfitLossContext {
  userId: string;
  shopId: string;
  branchId: string | null;
  role: ShopRole;
}

export interface ProfitLossQuery {
  preset?: "today" | "week" | "month" | "year" | "custom";
  start?: string;
  end?: string;
  branch?: string;
}

export interface ProfitLossSummary {
  revenue: number;
  cogs: number;
  grossProfit: number;
  grossMargin: number;
  expenses: number;
  netProfit: number;
  netMargin: number;
  invoiceCount: number;
  unitsSold: number;
}

export interface ProfitLossComparison {
  revenue: number | null;
  grossProfit: number | null;
  expenses: number | null;
  netProfit: number | null;
}

export interface TrendPoint {
  label: string;
  date: string;
  revenue: number;
  grossProfit: number;
  expenses: number;
  netProfit: number;
}

export interface ExpenseBreakdownItem {
  categoryId: string | null;
  category: string;
  amount: number;
  percentage: number;
}

export interface ProductProfitItem {
  productId: string | null;
  product: string;
  sku: string | null;
  unitsSold: number;
  revenue: number;
  cogs: number;
  profit: number;
  margin: number;
}

export interface ProfitLossReport {
  shopName: string;
  startDate: string;
  endDate: string;
  branchId: string | null;
  summary: ProfitLossSummary;
  previousPeriod: ProfitLossSummary;
  comparison: ProfitLossComparison;
  trend: TrendPoint[];
  expenseBreakdown: ExpenseBreakdownItem[];
  topProducts: ProductProfitItem[];
  lowProfitProducts: ProductProfitItem[];
  generatedAt: string;
}

export interface BranchOption {
  id: string;
  name: string;
}

```

File: src/services/profit-loss/auth.ts

```ts
import "server-only";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { ProfitLossContext, ShopRole } from "@/types/profit-loss";

const allowedRoles: ShopRole[] = ["owner", "admin", "manager", "accountant"];

export async function requireProfitLossContext(): Promise<ProfitLossContext> {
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
    console.error("profit-loss shop_users lookup failed", error);
    throw new Error("Unable to verify your Billnivo account.");
  }
  if (!membership) throw new Error("No active shop is assigned to this account.");

  const role = membership.role as ShopRole;
  if (!allowedRoles.includes(role)) {
    throw new Error("You do not have permission to view Profit & Loss reports.");
  }

  return {
    userId: user.id,
    shopId: membership.shop_id,
    branchId: membership.branch_id,
    role,
  };
}

```

File: src/services/profit-loss/queries.ts

```ts
import "server-only";

import { createClient } from "@/lib/supabase/server";
import { requireProfitLossContext } from "@/services/profit-loss/auth";
import type { BranchOption, ProfitLossQuery, ProfitLossReport } from "@/types/profit-loss";

function isoDate(date: Date) {
  return date.toISOString().slice(0, 10);
}

export function resolveDateRange(query: ProfitLossQuery) {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const preset = query.preset ?? "month";
  let start = new Date(today);
  let end = new Date(today);

  if (preset === "week") {
    const day = (today.getDay() + 6) % 7;
    start.setDate(today.getDate() - day);
  } else if (preset === "month") {
    start = new Date(today.getFullYear(), today.getMonth(), 1);
    end = new Date(today.getFullYear(), today.getMonth() + 1, 0);
  } else if (preset === "year") {
    start = new Date(today.getFullYear(), 0, 1);
    end = new Date(today.getFullYear(), 11, 31);
  } else if (preset === "custom") {
    if (!query.start || !query.end) throw new Error("Select both start and end dates.");
    start = new Date(`${query.start}T00:00:00`);
    end = new Date(`${query.end}T00:00:00`);
    if (Number.isNaN(start.valueOf()) || Number.isNaN(end.valueOf())) {
      throw new Error("Invalid custom date range.");
    }
    if (start > end) throw new Error("Start date cannot be after end date.");
  }

  return { preset, startDate: isoDate(start), endDate: isoDate(end) };
}

function num(value: unknown) {
  const parsed = Number(value ?? 0);
  return Number.isFinite(parsed) ? parsed : 0;
}

function normalizeReport(raw: Record<string, unknown>): ProfitLossReport {
  const summary = (raw.summary ?? {}) as Record<string, unknown>;
  const previous = (raw.previousPeriod ?? raw.previous_period ?? {}) as Record<string, unknown>;
  const comparison = (raw.comparison ?? {}) as Record<string, unknown>;
  const normalizeSummary = (x: Record<string, unknown>) => ({
    revenue: num(x.revenue), cogs: num(x.cogs), grossProfit: num(x.grossProfit ?? x.gross_profit),
    grossMargin: num(x.grossMargin ?? x.gross_margin), expenses: num(x.expenses),
    netProfit: num(x.netProfit ?? x.net_profit), netMargin: num(x.netMargin ?? x.net_margin),
    invoiceCount: num(x.invoiceCount ?? x.invoice_count), unitsSold: num(x.unitsSold ?? x.units_sold),
  });
  return {
    shopName: String(raw.shopName ?? raw.shop_name ?? "Billnivo"),
    startDate: String(raw.startDate ?? raw.start_date ?? ""),
    endDate: String(raw.endDate ?? raw.end_date ?? ""),
    branchId: (raw.branchId ?? raw.branch_id ?? null) as string | null,
    summary: normalizeSummary(summary),
    previousPeriod: normalizeSummary(previous),
    comparison: {
      revenue: comparison.revenue == null ? null : num(comparison.revenue),
      grossProfit: comparison.grossProfit == null && comparison.gross_profit == null ? null : num(comparison.grossProfit ?? comparison.gross_profit),
      expenses: comparison.expenses == null ? null : num(comparison.expenses),
      netProfit: comparison.netProfit == null && comparison.net_profit == null ? null : num(comparison.netProfit ?? comparison.net_profit),
    },
    trend: Array.isArray(raw.trend) ? raw.trend.map((v) => {
      const x = v as Record<string, unknown>;
      return { label: String(x.label ?? ""), date: String(x.date ?? ""), revenue: num(x.revenue), grossProfit: num(x.grossProfit ?? x.gross_profit), expenses: num(x.expenses), netProfit: num(x.netProfit ?? x.net_profit) };
    }) : [],
    expenseBreakdown: Array.isArray(raw.expenseBreakdown ?? raw.expense_breakdown) ? ((raw.expenseBreakdown ?? raw.expense_breakdown) as unknown[]).map((v) => {
      const x = v as Record<string, unknown>;
      return { categoryId: (x.categoryId ?? x.category_id ?? null) as string | null, category: String(x.category ?? "Uncategorized"), amount: num(x.amount), percentage: num(x.percentage) };
    }) : [],
    topProducts: normalizeProducts(raw.topProducts ?? raw.top_products),
    lowProfitProducts: normalizeProducts(raw.lowProfitProducts ?? raw.low_profit_products),
    generatedAt: String(raw.generatedAt ?? raw.generated_at ?? new Date().toISOString()),
  };
}

function normalizeProducts(value: unknown) {
  if (!Array.isArray(value)) return [];
  return value.map((v) => {
    const x = v as Record<string, unknown>;
    return { productId: (x.productId ?? x.product_id ?? null) as string | null, product: String(x.product ?? "Unknown product"), sku: (x.sku ?? null) as string | null, unitsSold: num(x.unitsSold ?? x.units_sold), revenue: num(x.revenue), cogs: num(x.cogs), profit: num(x.profit), margin: num(x.margin) };
  });
}

export async function getProfitLossReport(query: ProfitLossQuery): Promise<ProfitLossReport> {
  const context = await requireProfitLossContext();
  const range = resolveDateRange(query);
  const supabase = await createClient();

  const branchId = context.branchId ?? query.branch ?? null;
  const { data, error } = await supabase.rpc("billnivo_profit_loss_report", {
    p_start_date: range.startDate,
    p_end_date: range.endDate,
    p_branch_id: branchId,
  });
  if (error) {
    console.error("billnivo_profit_loss_report failed", error);
    throw new Error("Unable to calculate Profit & Loss. Please try again.");
  }
  return normalizeReport((data ?? {}) as Record<string, unknown>);
}

export async function getProfitLossBranches(): Promise<BranchOption[]> {
  const context = await requireProfitLossContext();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("billnivo_profit_loss_branches");
  if (error) {
    console.error("profit-loss branches failed", error);
    throw new Error("Unable to load branches.");
  }
  const branches = Array.isArray(data) ? data : [];
  const normalized = branches.map((row) => {
    const value = row as Record<string, unknown>;
    return { id: String(value.id ?? ""), name: String(value.name ?? "") };
  }).filter((row) => row.id && row.name);
  return context.branchId ? normalized.filter((row) => row.id === context.branchId) : normalized;
}

```

File: src/components/profit-loss/profit-loss-ui.tsx

```tsx
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export function PLCard({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900/70", className)}>{children}</div>;
}

export function Money({ value, className }: { value: number; className?: string }) {
  return <span className={className}>{new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(value)}</span>;
}

export function HelpDot({ text }: { text: string }) {
  return <span title={text} aria-label={text} className="ml-1 inline-grid size-4 cursor-help place-items-center rounded-full border border-slate-300 text-[9px] text-slate-500 dark:border-slate-700 dark:text-slate-400">?</span>;
}

```

File: src/components/profit-loss/profit-loss-filters.tsx

```tsx
"use client";

import { CalendarDays } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import type { BranchOption } from "@/types/profit-loss";

const presets = [
  ["today", "Today"], ["week", "This Week"], ["month", "This Month"], ["year", "This Year"], ["custom", "Custom"],
] as const;

export function ProfitLossFilters({ branches, lockedBranchId }: { branches: BranchOption[]; lockedBranchId: string | null }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const active = params.get("preset") ?? "month";
  const [customOpen, setCustomOpen] = useState(active === "custom");
  const [start, setStart] = useState(params.get("start") ?? "");
  const [end, setEnd] = useState(params.get("end") ?? "");

  function update(next: Record<string, string | null>) {
    const p = new URLSearchParams(params.toString());
    Object.entries(next).forEach(([key, value]) => value ? p.set(key, value) : p.delete(key));
    router.push(`${pathname}?${p.toString()}`);
  }

  return <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
    <div className="flex flex-wrap gap-2">
      {presets.map(([value, label]) => <button key={value} onClick={() => { setCustomOpen(value === "custom"); if (value !== "custom") update({ preset: value, start: null, end: null }); }} className={`h-8 rounded-md border px-3 text-[11px] font-medium transition ${active === value ? "border-indigo-500 bg-indigo-50 text-indigo-700 dark:bg-indigo-500/10 dark:text-indigo-300" : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"}`}>{label}{value === "custom" && <CalendarDays className="ml-1 inline size-3" />}</button>)}
    </div>
    <div className="flex flex-wrap items-end gap-2">
      {customOpen && <><label className="text-[10px] text-slate-500">From<input className="mt-1 block h-8 rounded-md border border-slate-200 bg-white px-2 dark:border-slate-700 dark:bg-slate-950" type="date" value={start} onChange={(e) => setStart(e.target.value)} /></label><label className="text-[10px] text-slate-500">To<input className="mt-1 block h-8 rounded-md border border-slate-200 bg-white px-2 dark:border-slate-700 dark:bg-slate-950" type="date" value={end} onChange={(e) => setEnd(e.target.value)} /></label><button className="h-8 rounded-md bg-indigo-600 px-3 text-[11px] font-medium text-white" onClick={() => update({ preset: "custom", start, end })} disabled={!start || !end}>Apply</button></>}
      <select disabled={!!lockedBranchId} value={params.get("branch") ?? lockedBranchId ?? ""} onChange={(e) => update({ branch: e.target.value || null })} className="h-8 min-w-40 rounded-md border border-slate-200 bg-white px-2 text-[11px] dark:border-slate-700 dark:bg-slate-900">
        {!lockedBranchId && <option value="">All Branches</option>}
        {branches.map((branch) => <option key={branch.id} value={branch.id}>{branch.name}</option>)}
      </select>
    </div>
  </div>;
}

```

File: src/components/profit-loss/metric-cards.tsx

```tsx
import { BadgeIndianRupee, CirclePercent, HandCoins, PackageCheck, TrendingDown, TrendingUp } from "lucide-react";
import type { ProfitLossReport } from "@/types/profit-loss";
import { HelpDot, Money, PLCard } from "./profit-loss-ui";

export function MetricCards({ report }: { report: ProfitLossReport }) {
  const s = report.summary;
  const cards = [
    { label: "Revenue", value: s.revenue, icon: BadgeIndianRupee, help: "Net sales before GST: invoice subtotal minus item and invoice discounts, plus round-off." },
    { label: "Cost of Goods Sold", value: s.cogs, icon: PackageCheck, help: "Quantity sold multiplied by the cost_price captured on each invoice item." },
    { label: "Gross Profit", value: s.grossProfit, icon: TrendingUp, help: "Revenue minus Cost of Goods Sold." },
    { label: "Expenses", value: s.expenses, icon: HandCoins, help: "Business expenses recorded for the selected period and branch." },
    { label: "Net Profit", value: s.netProfit, icon: s.netProfit >= 0 ? TrendingUp : TrendingDown, help: "Gross Profit minus Expenses." },
  ];
  return <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-7">
    {cards.map((card) => { const Icon = card.icon; return <PLCard key={card.label} className="p-3.5"><div className="flex items-center gap-2"><span className="grid size-8 place-items-center rounded-lg bg-indigo-50 text-indigo-600 dark:bg-indigo-500/10 dark:text-indigo-300"><Icon className="size-4" /></span><p className="text-[10px] text-slate-500">{card.label}<HelpDot text={card.help} /></p></div><p className={`mt-2 text-lg font-semibold ${card.label === "Net Profit" && s.netProfit < 0 ? "text-rose-500" : ""}`}><Money value={card.value} /></p></PLCard>; })}
    <PLCard className="p-3.5"><div className="flex items-center gap-2"><span className="grid size-8 place-items-center rounded-lg bg-violet-50 text-violet-600 dark:bg-violet-500/10 dark:text-violet-300"><CirclePercent className="size-4" /></span><p className="text-[10px] text-slate-500">Gross Margin<HelpDot text="Gross Profit divided by Revenue." /></p></div><p className="mt-2 text-lg font-semibold">{s.grossMargin.toFixed(1)}%</p></PLCard>
    <PLCard className="p-3.5"><div className="flex items-center gap-2"><span className="grid size-8 place-items-center rounded-lg bg-violet-50 text-violet-600 dark:bg-violet-500/10 dark:text-violet-300"><CirclePercent className="size-4" /></span><p className="text-[10px] text-slate-500">Net Margin<HelpDot text="Net Profit divided by Revenue." /></p></div><p className="mt-2 text-lg font-semibold">{s.netMargin.toFixed(1)}%</p></PLCard>
  </div>;
}

```

File: src/components/profit-loss/profit-equation.tsx

```tsx
import type { ProfitLossSummary } from "@/types/profit-loss";
import { Money, PLCard } from "./profit-loss-ui";

export function ProfitEquation({ summary }: { summary: ProfitLossSummary }) {
  const items = [
    [summary.revenue, "Revenue"], [summary.cogs, "Cost of Goods Sold"], [summary.grossProfit, "Gross Profit"], [summary.expenses, "Expenses"], [summary.netProfit, "Net Profit"],
  ] as const;
  return <div className="grid grid-cols-[1fr_auto_1fr_auto_1fr_auto_1fr_auto_1fr] items-stretch gap-2 overflow-x-auto pb-1">
    {items.map(([value, label], index) => <div key={label} className="contents"><PLCard className={`min-w-36 p-3 text-center ${label === "Net Profit" ? "border-emerald-300 bg-emerald-50/70 dark:border-emerald-700 dark:bg-emerald-500/10" : ""}`}><p className="text-base font-semibold"><Money value={value} /></p><p className="mt-1 text-[9px] text-slate-500">{label}</p></PLCard>{index < items.length - 1 && <span className="self-center text-slate-400">{index === 1 || index === 3 ? "=" : "−"}</span>}</div>)}
  </div>;
}

```

File: src/components/profit-loss/trend-chart.tsx

```tsx
import type { TrendPoint } from "@/types/profit-loss";
import { PLCard } from "./profit-loss-ui";

function points(values: number[], width = 520, height = 170) {
  const max = Math.max(...values.map(Math.abs), 1);
  const min = Math.min(...values, 0);
  const range = Math.max(max - min, 1);
  return values.map((value, i) => {
    const x = values.length <= 1 ? width / 2 : (i / (values.length - 1)) * width;
    const y = height - ((value - min) / range) * (height - 20) - 10;
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  }).join(" ");
}

export function TrendChart({ title, data, field }: { title: string; data: TrendPoint[]; field: "revenue" | "grossProfit" | "netProfit" }) {
  const values = data.map((p) => p[field]);
  return <PLCard className="p-4"><div className="mb-3 flex items-center justify-between"><h3 className="text-xs font-semibold">{title}</h3><span className="text-[9px] text-slate-400">{data.length} periods</span></div>{data.length === 0 ? <div className="grid h-44 place-items-center text-xs text-slate-400">No trend data</div> : <><svg viewBox="0 0 520 170" className="h-44 w-full" role="img" aria-label={title}><line x1="0" y1="160" x2="520" y2="160" stroke="currentColor" className="text-slate-200 dark:text-slate-800"/><polyline fill="none" stroke="currentColor" strokeWidth="3" className="text-indigo-500" points={points(values)} /></svg><div className="flex justify-between text-[8px] text-slate-400"><span>{data[0]?.label}</span><span>{data[Math.floor(data.length / 2)]?.label}</span><span>{data[data.length - 1]?.label}</span></div></>}</PLCard>;
}

```

File: src/components/profit-loss/expense-breakdown.tsx

```tsx
import type { ExpenseBreakdownItem } from "@/types/profit-loss";
import { Money, PLCard } from "./profit-loss-ui";

export function ExpenseBreakdown({ items, total }: { items: ExpenseBreakdownItem[]; total: number }) {
  const stops: string[] = [];
  let cursor = 0;
  const palette = ["#6366f1", "#8b5cf6", "#f59e0b", "#14b8a6", "#ef4444", "#0ea5e9", "#a855f7", "#64748b"];
  items.forEach((item, i) => { const next = cursor + item.percentage; stops.push(`${palette[i % palette.length]} ${cursor}% ${next}%`); cursor = next; });
  return <PLCard className="p-4"><h3 className="text-xs font-semibold">Expense Breakdown</h3><div className="mt-4 flex flex-col gap-4 sm:flex-row sm:items-center"><div className="relative mx-auto size-32 shrink-0 rounded-full" style={{ background: items.length ? `conic-gradient(${stops.join(",")})` : "#e2e8f0" }}><div className="absolute inset-5 grid place-items-center rounded-full bg-white text-center dark:bg-slate-900"><div><p className="text-sm font-semibold"><Money value={total} /></p><p className="text-[8px] text-slate-400">Expenses</p></div></div></div><div className="grid flex-1 gap-2 sm:grid-cols-2">{items.slice(0, 8).map((item, i) => <div key={`${item.categoryId}-${item.category}`} className="flex items-center justify-between gap-2 text-[10px]"><span className="flex min-w-0 items-center gap-2"><span className="size-2 shrink-0 rounded-full" style={{ background: palette[i % palette.length] }} /><span className="truncate">{item.category}</span></span><span className="shrink-0 text-slate-500">{item.percentage.toFixed(1)}% · <Money value={item.amount} /></span></div>)}</div></div></PLCard>;
}

```

File: src/components/profit-loss/comparison-card.tsx

```tsx
import { ArrowDownRight, ArrowUpRight } from "lucide-react";
import type { ProfitLossReport } from "@/types/profit-loss";
import { Money, PLCard } from "./profit-loss-ui";

export function ComparisonCard({ report }: { report: ProfitLossReport }) {
  const rows = [
    ["Revenue", report.summary.revenue, report.previousPeriod.revenue, report.comparison.revenue],
    ["Gross Profit", report.summary.grossProfit, report.previousPeriod.grossProfit, report.comparison.grossProfit],
    ["Expenses", report.summary.expenses, report.previousPeriod.expenses, report.comparison.expenses],
    ["Net Profit", report.summary.netProfit, report.previousPeriod.netProfit, report.comparison.netProfit],
  ] as const;
  return <PLCard className="p-4"><h3 className="text-xs font-semibold">Previous Period Comparison</h3><div className="mt-3 space-y-2">{rows.map(([label, current, previous, delta]) => <div key={label} className="grid grid-cols-[1fr_auto_auto] items-center gap-3 rounded-lg bg-slate-50 px-3 py-2 text-[10px] dark:bg-slate-950/40"><span>{label}</span><span className="text-slate-500"><Money value={previous} /> → <Money value={current} /></span><span className={`inline-flex items-center gap-1 font-medium ${delta != null && delta < 0 ? "text-rose-500" : "text-emerald-600 dark:text-emerald-400"}`}>{delta == null ? "—" : <>{delta >= 0 ? <ArrowUpRight className="size-3" /> : <ArrowDownRight className="size-3" />}{Math.abs(delta).toFixed(1)}%</>}</span></div>)}</div></PLCard>;
}

```

File: src/components/profit-loss/product-profit-table.tsx

```tsx
import type { ProductProfitItem } from "@/types/profit-loss";
import { Money, PLCard } from "./profit-loss-ui";

export function ProductProfitTable({ title, products }: { title: string; products: ProductProfitItem[] }) {
  return <PLCard className="overflow-hidden"><div className="border-b border-slate-200 px-4 py-3 dark:border-slate-800"><h3 className="text-xs font-semibold">{title}</h3></div><div className="overflow-x-auto"><table className="w-full min-w-[700px] text-left text-[10px]"><thead className="bg-slate-50 text-slate-500 dark:bg-slate-950/40"><tr><th className="px-4 py-2">#</th><th className="px-4 py-2">Product</th><th className="px-4 py-2 text-right">Units Sold</th><th className="px-4 py-2 text-right">Revenue</th><th className="px-4 py-2 text-right">COGS</th><th className="px-4 py-2 text-right">Profit</th><th className="px-4 py-2 text-right">Margin</th></tr></thead><tbody>{products.length ? products.map((p, i) => <tr key={`${p.productId}-${p.product}-${i}`} className="border-t border-slate-100 dark:border-slate-800/70"><td className="px-4 py-2 text-slate-400">{i + 1}</td><td className="px-4 py-2"><p className="font-medium">{p.product}</p>{p.sku && <p className="text-[8px] text-slate-400">{p.sku}</p>}</td><td className="px-4 py-2 text-right">{p.unitsSold.toLocaleString("en-IN")}</td><td className="px-4 py-2 text-right"><Money value={p.revenue} /></td><td className="px-4 py-2 text-right"><Money value={p.cogs} /></td><td className={`px-4 py-2 text-right font-medium ${p.profit < 0 ? "text-rose-500" : "text-emerald-600 dark:text-emerald-400"}`}><Money value={p.profit} /></td><td className="px-4 py-2 text-right">{p.margin.toFixed(1)}%</td></tr>) : <tr><td colSpan={7} className="px-4 py-10 text-center text-slate-400">No product profitability data for this period.</td></tr>}</tbody></table></div></PLCard>;
}

```

File: src/components/profit-loss/export-panel.tsx

```tsx
"use client";

import { Download, FileSpreadsheet, FileText, Printer, X } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useState } from "react";

export function ExportPanel() {
  const [open, setOpen] = useState(false);
  const params = useSearchParams();
  const qs = params.toString();
  const suffix = qs ? `?${qs}` : "";
  return <><div className="flex flex-wrap gap-2"><button onClick={() => setOpen(true)} className="inline-flex h-8 items-center gap-2 rounded-md border border-slate-200 bg-white px-3 text-[10px] font-medium dark:border-slate-700 dark:bg-slate-900"><Download className="size-3.5"/>Export</button><a href={`/profit-loss/print${suffix}`} target="_blank" className="inline-flex h-8 items-center gap-2 rounded-md border border-slate-200 bg-white px-3 text-[10px] font-medium dark:border-slate-700 dark:bg-slate-900"><Printer className="size-3.5"/>Print</a></div>{open && <><button aria-label="Close export" className="fixed inset-0 z-40 bg-slate-950/35" onClick={() => setOpen(false)} /><aside className="fixed inset-y-0 right-0 z-50 w-full max-w-sm overflow-y-auto border-l border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-800 dark:bg-[#0b1b28]"><div className="flex items-center justify-between"><h2 className="text-base font-semibold">Export Profit & Loss</h2><button onClick={() => setOpen(false)}><X className="size-4"/></button></div><p className="mt-1 text-[10px] text-slate-400">Export the currently selected date range and branch.</p><div className="mt-5 space-y-2"><a href={`/profit-loss/export/pdf${suffix}`} className="flex items-center gap-3 rounded-lg border border-slate-200 p-3 text-sm hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"><FileText className="size-5 text-rose-500"/><div><p className="font-medium">Export as PDF</p><p className="text-[10px] text-slate-400">Printable financial summary</p></div></a><a href={`/profit-loss/export/excel${suffix}`} className="flex items-center gap-3 rounded-lg border border-slate-200 p-3 text-sm hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"><FileSpreadsheet className="size-5 text-emerald-600"/><div><p className="font-medium">Export as Excel</p><p className="text-[10px] text-slate-400">SpreadsheetML workbook</p></div></a><a href={`/profit-loss/print${suffix}`} target="_blank" className="flex items-center gap-3 rounded-lg border border-slate-200 p-3 text-sm hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"><Printer className="size-5 text-indigo-500"/><div><p className="font-medium">Print Report</p><p className="text-[10px] text-slate-400">Browser print preview</p></div></a></div></aside></>}</>;
}

```

File: src/app/profit-loss/page.tsx

```tsx
import { AlertTriangle, BarChart3, RefreshCw } from "lucide-react";
import Link from "next/link";
import { ComparisonCard } from "@/components/profit-loss/comparison-card";
import { ExpenseBreakdown } from "@/components/profit-loss/expense-breakdown";
import { ExportPanel } from "@/components/profit-loss/export-panel";
import { MetricCards } from "@/components/profit-loss/metric-cards";
import { ProductProfitTable } from "@/components/profit-loss/product-profit-table";
import { ProfitEquation } from "@/components/profit-loss/profit-equation";
import { ProfitLossFilters } from "@/components/profit-loss/profit-loss-filters";
import { PLCard } from "@/components/profit-loss/profit-loss-ui";
import { TrendChart } from "@/components/profit-loss/trend-chart";
import { requireProfitLossContext } from "@/services/profit-loss/auth";
import { getProfitLossBranches, getProfitLossReport } from "@/services/profit-loss/queries";
import type { ProfitLossQuery } from "@/types/profit-loss";

export const dynamic = "force-dynamic";

export default async function ProfitLossPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const params = await searchParams;
  const query: ProfitLossQuery = { preset: (params.preset as ProfitLossQuery["preset"]) ?? "month", start: params.start, end: params.end, branch: params.branch };
  const context = await requireProfitLossContext();
  const [report, branches] = await Promise.all([getProfitLossReport(query), getProfitLossBranches()]);
  const noData = report.summary.revenue === 0 && report.summary.expenses === 0;

  return <div className="min-h-[calc(100vh-3.5rem)] bg-slate-50 p-3 dark:bg-[#071521] sm:p-4 md:p-5"><div className="mx-auto max-w-[1500px]">
    <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between"><div><div className="mb-2 flex gap-2 text-[10px] text-slate-400"><span>Home</span><span>›</span><span>Profit & Loss</span></div><h1 className="text-xl font-semibold tracking-tight">Profit & Loss</h1><p className="mt-1 text-[11px] text-slate-400">Understand business performance with simple profit insights.</p></div><ExportPanel /></div>
    <PLCard className="mb-3 p-3"><ProfitLossFilters branches={branches} lockedBranchId={context.branchId} /></PLCard>
    {noData ? <PLCard className="grid min-h-[430px] place-items-center p-8 text-center"><div><span className="mx-auto grid size-14 place-items-center rounded-xl bg-slate-100 text-slate-400 dark:bg-slate-800"><BarChart3 className="size-6"/></span><h2 className="mt-4 text-base font-semibold">No profit data yet</h2><p className="mx-auto mt-1 max-w-sm text-xs text-slate-400">Complete sales and record expenses to see your Profit & Loss report for this range.</p><div className="mt-4 flex justify-center gap-2"><Link href="/sales/pos" className="rounded-md bg-indigo-600 px-4 py-2 text-xs font-medium text-white">Go to Sales</Link><Link href="/expenses" className="rounded-md border border-slate-200 px-4 py-2 text-xs font-medium dark:border-slate-700">View Expenses</Link></div></div></PLCard> : <div className="space-y-3"><MetricCards report={report}/><ProfitEquation summary={report.summary}/><div className="grid gap-3 xl:grid-cols-3"><TrendChart title="Revenue Trend" data={report.trend} field="revenue"/><TrendChart title="Gross Profit Trend" data={report.trend} field="grossProfit"/><TrendChart title="Net Profit Trend" data={report.trend} field="netProfit"/></div><div className="grid gap-3 xl:grid-cols-[1.2fr_1fr]"><ExpenseBreakdown items={report.expenseBreakdown} total={report.summary.expenses}/><ComparisonCard report={report}/></div><ProductProfitTable title="Top Profitable Products" products={report.topProducts}/><ProductProfitTable title="Low Profit Products" products={report.lowProfitProducts}/></div>}
    <div className="mt-3 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-[10px] text-amber-800 dark:border-amber-800 dark:bg-amber-500/10 dark:text-amber-300"><AlertTriangle className="mt-0.5 size-3.5 shrink-0"/><p><strong>Calculation:</strong> Revenue excludes GST, COGS uses the historical cost captured on invoice items, Gross Profit = Revenue − COGS, and Net Profit = Gross Profit − Expenses. Refunded and cancelled invoices are excluded.</p><RefreshCw className="ml-auto size-3.5"/></div>
  </div></div>;
}

```

File: src/app/profit-loss/loading.tsx

```tsx
import { Skeleton } from "@/components/ui/primitives";

export default function Loading() {
  return <div className="min-h-[calc(100vh-3.5rem)] bg-slate-50 p-5 dark:bg-[#071521]"><div className="mx-auto max-w-[1500px] space-y-4"><div className="flex justify-between"><div><Skeleton className="h-5 w-36"/><Skeleton className="mt-2 h-3 w-72"/></div><Skeleton className="h-8 w-28"/></div><Skeleton className="h-12 w-full"/><div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-6">{Array.from({length:6}).map((_,i)=><Skeleton key={i} className="h-24"/>)}</div><div className="grid gap-3 xl:grid-cols-2"><Skeleton className="h-64"/><Skeleton className="h-64"/></div><div className="grid gap-3 xl:grid-cols-2"><Skeleton className="h-56"/><Skeleton className="h-56"/></div><Skeleton className="h-72"/></div></div>;
}

```

File: src/app/profit-loss/error.tsx

```tsx
"use client";
import { AlertTriangle, RotateCcw } from "lucide-react";

export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <div className="min-h-[calc(100vh-3.5rem)] bg-slate-50 p-5 dark:bg-[#071521]"><div className="mx-auto grid max-w-3xl min-h-[500px] place-items-center"><div className="w-full rounded-xl border border-rose-200 bg-white p-10 text-center dark:border-rose-900 dark:bg-slate-900"><span className="mx-auto grid size-14 place-items-center rounded-full bg-rose-50 text-rose-500 dark:bg-rose-500/10"><AlertTriangle className="size-6"/></span><h2 className="mt-4 text-lg font-semibold">Something went wrong. Please try again.</h2><p className="mt-2 text-xs text-slate-400">We&apos;re having trouble loading your profit data.</p><button onClick={reset} className="mt-5 inline-flex h-9 items-center gap-2 rounded-md bg-rose-600 px-4 text-xs font-medium text-white"><RotateCcw className="size-3.5"/>Retry</button></div></div></div>;
}

```

File: src/lib/profit-loss/pdf.ts

```ts
import type { ProfitLossReport } from "@/types/profit-loss";

function esc(text: string) { return text.replace(/[\\()]/g, (m) => `\\${m}`); }
function money(value: number) { return `INR ${Math.round(value).toLocaleString("en-IN")}`; }

export function buildProfitLossPdf(report: ProfitLossReport, shopName: string) {
  const lines = [
    "BILLNIVO - PROFIT & LOSS", shopName, `${report.startDate} to ${report.endDate}`, "",
    `Revenue: ${money(report.summary.revenue)}`, `COGS: ${money(report.summary.cogs)}`,
    `Gross Profit: ${money(report.summary.grossProfit)}`, `Gross Margin: ${report.summary.grossMargin.toFixed(2)}%`,
    `Expenses: ${money(report.summary.expenses)}`, `Net Profit: ${money(report.summary.netProfit)}`,
    `Net Margin: ${report.summary.netMargin.toFixed(2)}%`, "", "Top Profitable Products",
    ...report.topProducts.slice(0, 10).map((p, i) => `${i + 1}. ${p.product} | Revenue ${money(p.revenue)} | Profit ${money(p.profit)} | ${p.margin.toFixed(1)}%`),
    "", "Expense Breakdown", ...report.expenseBreakdown.slice(0, 10).map((e) => `${e.category}: ${money(e.amount)} (${e.percentage.toFixed(1)}%)`),
    "", `Generated ${new Date(report.generatedAt).toLocaleString("en-IN")}`,
  ];
  const stream = [`BT /F1 16 Tf 50 790 Td (${esc(lines[0])}) Tj`, "/F1 10 Tf"].concat(lines.slice(1).map((line) => `0 -18 Td (${esc(line)}) Tj`)).concat(["ET"]).join("\n");
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>", "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>",
    `<< /Length ${Buffer.byteLength(stream)} >>\nstream\n${stream}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];
  let pdf = "%PDF-1.4\n"; const offsets = [0];
  objects.forEach((obj, i) => { offsets.push(Buffer.byteLength(pdf)); pdf += `${i + 1} 0 obj\n${obj}\nendobj\n`; });
  const xref = Buffer.byteLength(pdf); pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  offsets.slice(1).forEach((o) => { pdf += `${String(o).padStart(10, "0")} 00000 n \n`; });
  pdf += `trailer << /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return Buffer.from(pdf, "binary");
}

```

File: src/app/profit-loss/export/pdf/route.ts

```ts
import { NextRequest, NextResponse } from "next/server";
import { buildProfitLossPdf } from "@/lib/profit-loss/pdf";
import { getProfitLossReport } from "@/services/profit-loss/queries";
import type { ProfitLossQuery } from "@/types/profit-loss";

export async function GET(request: NextRequest) {
  const sp = request.nextUrl.searchParams;
  const query: ProfitLossQuery = { preset: (sp.get("preset") as ProfitLossQuery["preset"]) ?? "month", start: sp.get("start") ?? undefined, end: sp.get("end") ?? undefined, branch: sp.get("branch") ?? undefined };
  const report = await getProfitLossReport(query);
  const pdf = buildProfitLossPdf(report, report.shopName);
  return new NextResponse(pdf, { headers: { "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="profit-loss-${report.startDate}-to-${report.endDate}.pdf"`, "Cache-Control": "private, no-store" } });
}

```

File: src/app/profit-loss/export/excel/route.ts

```ts
import { NextRequest, NextResponse } from "next/server";
import { getProfitLossReport } from "@/services/profit-loss/queries";
import type { ProfitLossQuery } from "@/types/profit-loss";

function xml(value: string) { return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); }
function cell(value: string | number, type: "String" | "Number" = typeof value === "number" ? "Number" : "String") { return `<Cell><Data ss:Type="${type}">${xml(String(value))}</Data></Cell>`; }

export async function GET(request: NextRequest) {
  const sp = request.nextUrl.searchParams;
  const query: ProfitLossQuery = { preset: (sp.get("preset") as ProfitLossQuery["preset"]) ?? "month", start: sp.get("start") ?? undefined, end: sp.get("end") ?? undefined, branch: sp.get("branch") ?? undefined };
  const report = await getProfitLossReport(query);
  const summaryRows = [["Metric","Amount"],["Revenue",report.summary.revenue],["COGS",report.summary.cogs],["Gross Profit",report.summary.grossProfit],["Gross Margin %",report.summary.grossMargin],["Expenses",report.summary.expenses],["Net Profit",report.summary.netProfit],["Net Margin %",report.summary.netMargin]];
  const productRows = [["Product","SKU","Units Sold","Revenue","COGS","Profit","Margin %"], ...report.topProducts.map((p) => [p.product,p.sku ?? "",p.unitsSold,p.revenue,p.cogs,p.profit,p.margin])];
  const expenseRows = [["Category","Amount","Percentage"], ...report.expenseBreakdown.map((e) => [e.category,e.amount,e.percentage])];
  const sheet = (name: string, rows: (string | number)[][]) => `<Worksheet ss:Name="${name}"><Table>${rows.map((r) => `<Row>${r.map((v) => cell(v)).join("")}</Row>`).join("")}</Table></Worksheet>`;
  const body = `<?xml version="1.0"?><Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">${sheet("Summary",summaryRows)}${sheet("Top Products",productRows)}${sheet("Expenses",expenseRows)}</Workbook>`;
  return new NextResponse(body, { headers: { "Content-Type": "application/vnd.ms-excel; charset=utf-8", "Content-Disposition": `attachment; filename="profit-loss-${report.startDate}-to-${report.endDate}.xls"`, "Cache-Control": "private, no-store" } });
}

```

File: src/app/profit-loss/print/route.ts

```ts
import { NextRequest, NextResponse } from "next/server";
import { getProfitLossReport } from "@/services/profit-loss/queries";
import type { ProfitLossQuery } from "@/types/profit-loss";

function esc(value: string) { return value.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;"); }
function money(value: number) { return new Intl.NumberFormat("en-IN",{style:"currency",currency:"INR",maximumFractionDigits:0}).format(value); }

export async function GET(request: NextRequest) {
  const sp=request.nextUrl.searchParams;
  const report=await getProfitLossReport({preset:(sp.get("preset") as ProfitLossQuery["preset"])??"month",start:sp.get("start")??undefined,end:sp.get("end")??undefined,branch:sp.get("branch")??undefined});
  const rows=[["Revenue",report.summary.revenue],["Cost of Goods Sold",report.summary.cogs],["Gross Profit",report.summary.grossProfit],["Expenses",report.summary.expenses],["Net Profit",report.summary.netProfit]] as const;
  const products=report.topProducts.map((p)=>`<tr><td>${esc(p.product)}</td><td>${p.unitsSold}</td><td>${money(p.revenue)}</td><td>${money(p.profit)}</td><td>${p.margin.toFixed(1)}%</td></tr>`).join("");
  const html=`<!doctype html><html><head><meta charset="utf-8"><title>Profit & Loss</title><style>body{font-family:Arial,sans-serif;padding:32px;color:#111}table{width:100%;border-collapse:collapse;margin-top:20px}th,td{padding:9px;border-bottom:1px solid #ddd;text-align:left}.num{text-align:right}@media print{button{display:none}}</style></head><body><header><h1>${esc(report.shopName)} — Profit & Loss</h1><p>${report.startDate} to ${report.endDate}</p></header><button onclick="window.print()">Print</button><table>${rows.map(([l,v])=>`<tr><td>${l}</td><td class="num"><strong>${money(v)}</strong></td></tr>`).join("")}</table><h2>Top Profitable Products</h2><table><thead><tr><th>Product</th><th>Units</th><th>Revenue</th><th>Profit</th><th>Margin</th></tr></thead><tbody>${products}</tbody></table><script>window.addEventListener('load',()=>window.print())</script></body></html>`;
  return new NextResponse(html,{headers:{"Content-Type":"text/html; charset=utf-8","Cache-Control":"private, no-store"}});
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
  { label: "Dashboard", icon: Gauge, href: "/" },
  { label: "Sales / POS", icon: ShoppingCart, href: "/sales/pos" },
  { label: "Products", icon: Package, href: "/products" },
  { label: "Purchases", icon: Receipt, href: "/purchases" },
  { label: "Inventory", icon: Boxes, href: "/inventory" },
  { label: "Customers", icon: Contact, href: "/customers" },
  { label: "Suppliers", icon: Truck, href: "/suppliers" },
  { label: "Payments", icon: CreditCard, href: "/payments" },
  { label: "Expenses", icon: HandCoins, href: "/expenses" },
  { label: "Profit & Loss", icon: BarChart3, href: "/profit-loss" },
  { label: "Reports", icon: FileBarChart, href: "/reports" },
  { label: "Users", icon: Users, href: "/users" },
  { label: "Settings", icon: Settings, href: "/settings" },
];

export function Sidebar({
  mobileOpen,
  onClose,
}: {
  mobileOpen: boolean;
  onClose: () => void;
}) {
  const pathname = usePathname();

  return (
    <>
      {mobileOpen && (
        <button
          className="fixed inset-0 z-40 bg-slate-950/40 lg:hidden"
          onClick={onClose}
          aria-label="Close navigation"
        />
      )}

      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-50 flex w-[142px] flex-col border-r border-slate-200 bg-white transition-transform dark:border-slate-800 dark:bg-[#071521] lg:translate-x-0",
          mobileOpen
            ? "translate-x-0"
            : "-translate-x-full"
        )}
      >
        <div className="flex h-14 items-center justify-between px-5">
          <Link href="/">
            <BillnivoLogo />
          </Link>

          <button
            className="lg:hidden"
            onClick={onClose}
            aria-label="Close sidebar"
          >
            <X className="size-4" />
          </button>
        </div>

        <nav className="flex-1 space-y-0.5 overflow-y-auto px-2 py-3">
          {navigation.map((item) => {
            const Icon = item.icon;
            const active = item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);

            return (
              <Link
                href={item.href}
                key={item.label}
                onClick={onClose}
                className={cn(
                  "flex h-8 items-center gap-2.5 rounded-md px-3 text-[11px] font-medium transition",
                  active
                    ? "bg-gradient-to-r from-indigo-600 to-violet-600 text-white shadow-sm"
                    : "text-slate-500 hover:bg-slate-100 hover:text-slate-950 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
                )}
              >
                <Icon className="size-3.5" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="m-3 rounded-xl border border-slate-200 p-3 dark:border-slate-800">
          <div className="flex gap-2">
            <CircleDollarSign className="size-4 text-indigo-500" />
            <div>
              <p className="text-[10px] font-semibold text-slate-700 dark:text-slate-200">
                Need Help?
              </p>
              <p className="mt-0.5 text-[9px] text-slate-400">
                We&apos;re here for you
              </p>
            </div>
          </div>

          <button
            type="button"
            className="mt-3 h-8 w-full rounded-md border border-slate-200 text-[10px] font-medium text-indigo-600 dark:border-slate-700 dark:text-indigo-400"
          >
            Contact Support
          </button>
        </div>
      </aside>
    </>
  );
}
```

### DATABASE CHANGES REQUIRED: `supabase/migrations/20260811_profit_loss_management.sql`

This migration adds read-only reporting RPCs and indexes. It does not create a duplicate report/dashboard table.

```sql
-- Billnivo Profit & Loss Management
-- Read-only reporting RPC. No duplicate dashboard/report tables are created.

create index if not exists invoices_shop_branch_date_status_idx
  on public.invoices(shop_id, branch_id, invoice_date, status, payment_status);
create index if not exists invoice_items_invoice_product_idx
  on public.invoice_items(invoice_id, product_id);
create index if not exists expenses_shop_branch_date_idx
  on public.expenses(shop_id, branch_id, expense_date);

create or replace function public.billnivo_profit_loss_report(
  p_start_date date,
  p_end_date date,
  p_branch_id uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user uuid := auth.uid();
  v_shop uuid;
  v_member_branch uuid;
  v_role text;
  v_branch uuid;
  v_days integer;
  v_prev_start date;
  v_prev_end date;
  v_result jsonb;
begin
  if v_user is null then raise exception 'Authentication required'; end if;
  if p_start_date is null or p_end_date is null or p_start_date > p_end_date then raise exception 'Invalid date range'; end if;
  if p_end_date - p_start_date > 1095 then raise exception 'Date range cannot exceed three years'; end if;

  select su.shop_id, su.branch_id, su.role into v_shop, v_member_branch, v_role
  from public.shop_users su where su.user_id = v_user and su.is_active = true limit 1;
  if v_shop is null then raise exception 'No active shop membership'; end if;
  if v_role not in ('owner','admin','manager','accountant') then raise exception 'Permission denied'; end if;

  if v_member_branch is not null then
    if p_branch_id is not null and p_branch_id <> v_member_branch then raise exception 'Branch access denied'; end if;
    v_branch := v_member_branch;
  else
    v_branch := p_branch_id;
  end if;
  if v_branch is not null and not exists(select 1 from public.branches b where b.id=v_branch and b.shop_id=v_shop and b.is_active=true) then raise exception 'Invalid branch'; end if;

  v_days := (p_end_date - p_start_date) + 1;
  v_prev_end := p_start_date - 1;
  v_prev_start := v_prev_end - (v_days - 1);

  with
  current_invoices as (
    select i.* from public.invoices i
    where i.shop_id=v_shop and (v_branch is null or i.branch_id=v_branch)
      and i.status='completed' and i.payment_status <> 'refunded'
      and i.invoice_date >= p_start_date::timestamptz and i.invoice_date < (p_end_date + 1)::timestamptz
  ),
  previous_invoices as (
    select i.* from public.invoices i
    where i.shop_id=v_shop and (v_branch is null or i.branch_id=v_branch)
      and i.status='completed' and i.payment_status <> 'refunded'
      and i.invoice_date >= v_prev_start::timestamptz and i.invoice_date < (v_prev_end + 1)::timestamptz
  ),
  cur_sales as (
    select coalesce(sum(greatest(i.subtotal-i.item_discount-i.invoice_discount+i.round_off,0)),0)::numeric as revenue,
           count(*)::numeric as invoice_count
    from current_invoices i
  ),
  cur_cogs as (
    select coalesce(sum(ii.quantity*ii.cost_price),0)::numeric as cogs,
           coalesce(sum(ii.quantity),0)::numeric as units_sold
    from public.invoice_items ii join current_invoices i on i.id=ii.invoice_id
  ),
  cur_exp as (
    select coalesce(sum(e.amount),0)::numeric as expenses
    from public.expenses e where e.shop_id=v_shop and (v_branch is null or e.branch_id=v_branch)
      and e.expense_date between p_start_date and p_end_date
      and (to_jsonb(e)->>'deleted_at') is null
  ),
  prev_sales as (
    select coalesce(sum(greatest(i.subtotal-i.item_discount-i.invoice_discount+i.round_off,0)),0)::numeric as revenue,
           count(*)::numeric as invoice_count from previous_invoices i
  ),
  prev_cogs as (
    select coalesce(sum(ii.quantity*ii.cost_price),0)::numeric as cogs,
           coalesce(sum(ii.quantity),0)::numeric as units_sold
    from public.invoice_items ii join previous_invoices i on i.id=ii.invoice_id
  ),
  prev_exp as (
    select coalesce(sum(e.amount),0)::numeric as expenses from public.expenses e
    where e.shop_id=v_shop and (v_branch is null or e.branch_id=v_branch)
      and e.expense_date between v_prev_start and v_prev_end and (to_jsonb(e)->>'deleted_at') is null
  ),
  cur_summary as (
    select s.revenue,c.cogs,(s.revenue-c.cogs) gross_profit,
      case when s.revenue=0 then 0 else ((s.revenue-c.cogs)/s.revenue)*100 end gross_margin,
      x.expenses,(s.revenue-c.cogs-x.expenses) net_profit,
      case when s.revenue=0 then 0 else ((s.revenue-c.cogs-x.expenses)/s.revenue)*100 end net_margin,
      s.invoice_count,c.units_sold from cur_sales s cross join cur_cogs c cross join cur_exp x
  ),
  prev_summary as (
    select s.revenue,c.cogs,(s.revenue-c.cogs) gross_profit,
      case when s.revenue=0 then 0 else ((s.revenue-c.cogs)/s.revenue)*100 end gross_margin,
      x.expenses,(s.revenue-c.cogs-x.expenses) net_profit,
      case when s.revenue=0 then 0 else ((s.revenue-c.cogs-x.expenses)/s.revenue)*100 end net_margin,
      s.invoice_count,c.units_sold from prev_sales s cross join prev_cogs c cross join prev_exp x
  ),
  raw_buckets as (
    select gs::date d from generate_series(p_start_date,p_end_date,case when v_days>180 then interval '1 month' when v_days>60 then interval '1 week' else interval '1 day' end) gs
  ),
  buckets as (
    select d, lead(d,1,p_end_date+1) over(order by d) next_d from raw_buckets
  ),
  trend as (
    select b.d,
      coalesce((select sum(greatest(i.subtotal-i.item_discount-i.invoice_discount+i.round_off,0)) from current_invoices i where i.invoice_date::date >= b.d and i.invoice_date::date < b.next_d),0) revenue,
      coalesce((select sum(ii.quantity*ii.cost_price) from public.invoice_items ii join current_invoices i on i.id=ii.invoice_id where i.invoice_date::date >= b.d and i.invoice_date::date < b.next_d),0) cogs,
      coalesce((select sum(e.amount) from public.expenses e where e.shop_id=v_shop and (v_branch is null or e.branch_id=v_branch) and e.expense_date >= b.d and e.expense_date < b.next_d and (to_jsonb(e)->>'deleted_at') is null),0) expenses
    from buckets b
  ),
  expense_breakdown as (
    select e.category_id,coalesce(ec.name,'Uncategorized') category,sum(e.amount)::numeric amount
    from public.expenses e left join public.expense_categories ec on ec.id=e.category_id
    where e.shop_id=v_shop and (v_branch is null or e.branch_id=v_branch) and e.expense_date between p_start_date and p_end_date and (to_jsonb(e)->>'deleted_at') is null
    group by e.category_id,ec.name
  ),
  expense_breakdown_pct as (
    select eb.*, case when sum(eb.amount) over()=0 then 0 else eb.amount/sum(eb.amount) over()*100 end percentage
    from expense_breakdown eb
  ),
  product_base as (
    select ii.product_id,ii.product_name product,ii.sku,sum(ii.quantity)::numeric units_sold,
      sum(greatest(ii.quantity*ii.selling_price-ii.discount_amount,0) - case when i.subtotal-i.item_discount=0 then 0 else i.invoice_discount*(greatest(ii.quantity*ii.selling_price-ii.discount_amount,0)/(i.subtotal-i.item_discount)) end)::numeric revenue,
      sum(ii.quantity*ii.cost_price)::numeric cogs
    from public.invoice_items ii join current_invoices i on i.id=ii.invoice_id
    group by ii.product_id,ii.product_name,ii.sku
  ),
  product_profit as (
    select *, (revenue-cogs)::numeric profit, case when revenue=0 then 0 else ((revenue-cogs)/revenue)*100 end::numeric margin from product_base
  )
  select jsonb_build_object(
    'shopName',(select name from public.shops where id=v_shop),'startDate',p_start_date,'endDate',p_end_date,'branchId',v_branch,'generatedAt',now(),
    'summary',(select jsonb_build_object('revenue',revenue,'cogs',cogs,'grossProfit',gross_profit,'grossMargin',gross_margin,'expenses',expenses,'netProfit',net_profit,'netMargin',net_margin,'invoiceCount',invoice_count,'unitsSold',units_sold) from cur_summary),
    'previousPeriod',(select jsonb_build_object('revenue',revenue,'cogs',cogs,'grossProfit',gross_profit,'grossMargin',gross_margin,'expenses',expenses,'netProfit',net_profit,'netMargin',net_margin,'invoiceCount',invoice_count,'unitsSold',units_sold) from prev_summary),
    'comparison',(select jsonb_build_object(
      'revenue',case when p.revenue=0 then null else ((c.revenue-p.revenue)/abs(p.revenue))*100 end,
      'grossProfit',case when p.gross_profit=0 then null else ((c.gross_profit-p.gross_profit)/abs(p.gross_profit))*100 end,
      'expenses',case when p.expenses=0 then null else ((c.expenses-p.expenses)/abs(p.expenses))*100 end,
      'netProfit',case when p.net_profit=0 then null else ((c.net_profit-p.net_profit)/abs(p.net_profit))*100 end) from cur_summary c cross join prev_summary p),
    'trend',coalesce((select jsonb_agg(jsonb_build_object('date',d,'label',to_char(d,case when v_days>180 then 'Mon' else 'DD Mon' end),'revenue',revenue,'grossProfit',revenue-cogs,'expenses',expenses,'netProfit',revenue-cogs-expenses) order by d) from trend),'[]'::jsonb),
    'expenseBreakdown',coalesce((select jsonb_agg(jsonb_build_object('categoryId',category_id,'category',category,'amount',amount,'percentage',percentage) order by amount desc) from expense_breakdown_pct),'[]'::jsonb),
    'topProducts',coalesce((select jsonb_agg(to_jsonb(x)) from (select product_id "productId",product,sku,units_sold "unitsSold",revenue,cogs,profit,margin from product_profit order by profit desc limit 10) x),'[]'::jsonb),
    'lowProfitProducts',coalesce((select jsonb_agg(to_jsonb(x)) from (select product_id "productId",product,sku,units_sold "unitsSold",revenue,cogs,profit,margin from product_profit order by margin asc,profit asc limit 10) x),'[]'::jsonb)
  ) into v_result;

  return v_result;
end;
$$;

revoke all on function public.billnivo_profit_loss_report(date,date,uuid) from public;
grant execute on function public.billnivo_profit_loss_report(date,date,uuid) to authenticated;


create or replace function public.billnivo_profit_loss_branches()
returns table(id uuid, name text)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user uuid := auth.uid();
  v_shop uuid;
  v_member_branch uuid;
  v_role text;
begin
  if v_user is null then raise exception 'Authentication required'; end if;
  select su.shop_id,su.branch_id,su.role into v_shop,v_member_branch,v_role
  from public.shop_users su where su.user_id=v_user and su.is_active=true limit 1;
  if v_shop is null or v_role not in ('owner','admin','manager','accountant') then raise exception 'Permission denied'; end if;
  return query select b.id,b.name::text from public.branches b
    where b.shop_id=v_shop and b.is_active=true and (v_member_branch is null or b.id=v_member_branch)
    order by b.is_main desc,b.name;
end;
$$;

revoke all on function public.billnivo_profit_loss_branches() from public;
grant execute on function public.billnivo_profit_loss_branches() to authenticated;

```

## 10. Exact path before every code block

Every code block above is preceded by its exact `NEW FILE`, `UPDATE FILE`, or `DATABASE CHANGES REQUIRED` path. The only existing application file modified is `src/components/layout/sidebar.tsx`, to make Profit & Loss routing active-state aware while preserving the existing shell.

## 11. Supabase SELECT logic

The page does not download invoices and calculate profit in the browser. `getProfitLossReport()` calls the secure PostgreSQL RPC `billnivo_profit_loss_report(start, end, branch)`. The RPC resolves `auth.uid()` → `shop_users`, validates role and branch access, then performs database-side aggregates over completed, non-refunded invoices, invoice items and expenses. Branch options are loaded through the tenant-safe `billnivo_profit_loss_branches()` RPC.

## 12. Supabase INSERT logic

Profit & Loss is a reporting module and therefore should not INSERT accounting transactions. Sales are created by POS/Invoice logic and expenses by Expense Management. This report reads those authoritative records. Export/print actions also do not mutate financial data.

## 13. Supabase UPDATE logic

No financial records are updated by Profit & Loss. A reporting screen should never rewrite invoices, invoice items, cost prices or expenses merely to display a report.

## 14. DELETE/archive logic

No DELETE operation belongs in Profit & Loss. Existing invoice/expense lifecycle rules remain in their owning modules. The report excludes cancelled/refunded sales. If the Expense Management soft-delete migration is present, the RPC also excludes rows whose JSON representation contains a non-null `deleted_at`.

## 15. Search/filter/pagination logic

This module is an aggregate report rather than a transaction list, so text search and row pagination are not appropriate to the main dashboard. Filtering is database-side by date preset/custom range and branch. Trend bucketing changes automatically: daily for short ranges, weekly for medium ranges, and monthly for long ranges. Top/low-product result sets are limited in PostgreSQL, not after downloading all rows.

## 16. Authentication and `shop_id` isolation

Both Next.js and PostgreSQL independently enforce access. The server validates the Supabase Auth user and active `shop_users` membership. The reporting RPC again reads `auth.uid()`, resolves `shop_id`, restricts roles to Owner/Admin/Manager/Accountant, forces branch-bound users to their assigned branch, validates optional shop-wide branch filters, and never accepts a browser-supplied `shop_id`.

## 17. Required RLS / security policies

### DATABASE CHANGES REQUIRED

Apply `supabase/migrations/20260811_profit_loss_management.sql`. The report RPC is `SECURITY DEFINER` but has explicit tenant/role/branch checks, a fixed `search_path`, revoked `public` execution, and execute permission only for `authenticated`. Existing RLS on the underlying business tables remains the database security boundary for direct table access elsewhere in Billnivo.

The migration adds only indexes and two reporting RPCs; it does not change accounting table design.

## 18. How to run/test the module

1. Apply the SQL migration in Supabase.
2. Copy the ZIP overlay into the existing Billnivo project root.
3. Confirm the existing Supabase environment variables are configured.
4. Start the existing app with its normal `npm run dev`.
5. Sign in as Owner/Admin/Manager/Accountant and visit `/profit-loss`.
6. Test Today, This Week, This Month, This Year and a custom range.
7. Test All Branches and a specific branch with a shop-level user.
8. Test a branch-bound user and verify other branches cannot be selected or queried.
9. Compare Revenue/COGS/Gross Profit/Expenses/Net Profit with direct SQL totals for the same period.
10. Test PDF, Excel and Print exports with the same query-string filters.
11. Test a period with no sales/expenses and confirm the empty state.
12. Test a role such as Cashier and confirm Profit & Loss access is denied.

## 19. CRUD / reporting testing checklist

- [ ] Unauthenticated user is redirected to login.
- [ ] Cashier cannot view Profit & Loss.
- [ ] Inventory-only user cannot view Profit & Loss.
- [ ] Owner/Admin/Manager/Accountant can view the report.
- [ ] Report is always scoped to the authenticated user's shop.
- [ ] Branch-bound users cannot query another branch.
- [ ] Shop-wide users can filter valid branches only.
- [ ] Revenue excludes cancelled and refunded invoices.
- [ ] Revenue excludes GST from profit revenue calculation.
- [ ] COGS uses invoice-item historical `cost_price`.
- [ ] Gross Profit equals Revenue minus COGS.
- [ ] Expenses come from real `expenses` rows.
- [ ] Net Profit equals Gross Profit minus Expenses.
- [ ] Gross Margin is correct.
- [ ] Net Profit Margin is correct.
- [ ] Today filter works.
- [ ] This Week filter works.
- [ ] This Month filter works.
- [ ] This Year filter works.
- [ ] Custom range validates start/end dates.
- [ ] Previous-period comparison uses an equal-length preceding range.
- [ ] Revenue trend is populated from real invoices.
- [ ] Gross Profit trend is populated from real invoice items.
- [ ] Net Profit trend subtracts real expenses.
- [ ] Expense category breakdown sums to the period expense total.
- [ ] Top profitable products are calculated in PostgreSQL.
- [ ] Low-profit products are calculated in PostgreSQL.
- [ ] No-data period shows the designed empty state.
- [ ] Server failure shows retry state.
- [ ] Loading route shows skeletons.
- [ ] PDF export uses the current filters.
- [ ] Excel export uses the current filters.
- [ ] Print report uses the current filters.
- [ ] Light theme remains compatible with the Billnivo shell.
- [ ] Dark theme remains compatible with the Billnivo shell.
- [ ] Mobile/tablet layouts do not create page-level horizontal overflow.
- [ ] No service-role key exists in browser code.
- [ ] No mock business records exist.

### Verification performed

All 20 TypeScript/TSX files in this overlay were passed through the installed TypeScript parser using `transpileModule` and produced **zero syntax diagnostics**. A full project build is not claimed here because the original uploaded ZIP does not include its installed `node_modules`, and unrelated pre-existing project files may have their own errors.
