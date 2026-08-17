# Billnivo — Server Error UI, User Create Permissions & Runtime RPC Hotfix — Full Implementation

## Project inspection findings

This patch is based on the uploaded `fff.zip` source tree. The current project already has the Users/Permissions module, granular `shop_user_permissions` columns, Dashboard/Reports and Profit & Loss RPC code, Product RPC code, shared toast UI, and module error boundaries. The reported failures come from four concrete problems in the current source/deployment:

1. Handled Supabase errors are logged with `console.error`, so Next.js development mode opens a red Console Error overlay even when the application intends to handle the failure.
2. Dashboard/Reports, Profit & Loss and Product pages throw query failures directly from Server Components. The user sees a runtime error instead of a clean Billnivo state.
3. Add User currently does not include the existing module + View/Create/Update/Delete permission matrix. Permissions can only be edited after creation.
4. `createUserAction()` calls the Supabase Admin API before entering its `try/catch`. If `SUPABASE_SERVICE_ROLE_KEY` is missing, invalid, or actually contains a public/anon key, Supabase returns `AuthApiError: User not allowed` and the raw server error escapes.
5. `src/components/branches/branch-detail-actions.tsx` references `permission.canUpdate`, but the component only receives `canUpdate` and `canDelete`, producing `ReferenceError: permission is not defined`.
6. The project contains runtime repair migrations, but the running Supabase database is still behaving as if one or more required RPCs are missing/out of sync. This patch adds one combined hotfix migration so the currently referenced RPCs can be re-applied in one deployment.

## Important secure configuration

For Add User to create or invite Supabase Auth users, configure this **server-only** environment variable in `.env.local` / your hosting provider and restart the app:

```env
SUPABASE_SERVICE_ROLE_KEY=your_real_supabase_service_role_key
```

Do **not** prefix it with `NEXT_PUBLIC_`. Do not put the publishable/anon key in `SUPABASE_SERVICE_ROLE_KEY`. The service-role key must only exist on the trusted server.

## Database action required

After this Markdown creates the migration file, apply the migration to the same Supabase project used by `NEXT_PUBLIC_SUPABASE_URL`. For a linked Supabase CLI project, use:

```bash
supabase db push
```

If you do not use Supabase CLI migrations, open the generated `supabase/migrations/20260813_runtime_rpc_permissions_hotfix.sql` in the Supabase SQL Editor and run it once.

## NPM packages

No additional package is required. The uploaded `package.json` already contains Next.js, React, Supabase SSR/client, Lucide React, Decimal.js and pdf-lib required by this patch.

## Files to create / update

- UPDATE FILE: `src/lib/supabase-error.ts`
- NEW FILE: `src/components/ui/server-data-error.tsx`
- UPDATE FILE: `src/services/dashboard-reports/queries.ts`
- UPDATE FILE: `src/app/dashboard/page.tsx`
- UPDATE FILE: `src/app/reports/page.tsx`
- UPDATE FILE: `src/services/profit-loss/queries.ts`
- UPDATE FILE: `src/app/profit-loss/page.tsx`
- UPDATE FILE: `src/services/products/queries.ts`
- UPDATE FILE: `src/app/products/page.tsx`
- UPDATE FILE: `src/components/branches/branch-detail-actions.tsx`
- UPDATE FILE: `src/types/user-management.ts`
- UPDATE FILE: `src/components/users/permission-matrix.tsx`
- UPDATE FILE: `src/components/users/user-form.tsx`
- UPDATE FILE: `src/services/users/mutations.ts`
- NEW FILE: `supabase/migrations/20260813_runtime_rpc_permissions_hotfix.sql`

## Complete code

==================================================
UPDATE FILE: src/lib/supabase-error.ts
==================================================

File: src/lib/supabase-error.ts

```ts
import "server-only";

export interface SupabaseLikeError {
  code?: string | null;
  message?: string | null;
  details?: string | null;
  hint?: string | null;
  status?: number | null;
  name?: string | null;
}

export interface FriendlyDataError {
  title: string;
  description: string;
  technicalCode?: string;
}

export function getSupabaseError(error: unknown): SupabaseLikeError {
  if (error instanceof Error) {
    const value = error as Error & SupabaseLikeError;
    return {
      name: value.name,
      code: value.code ?? null,
      message: value.message || "Unknown error",
      details: value.details ?? null,
      hint: value.hint ?? null,
      status: value.status ?? null,
    };
  }

  if (error && typeof error === "object") {
    const value = error as SupabaseLikeError;
    return {
      name: value.name ?? null,
      code: value.code ?? null,
      message: value.message ?? "Unknown error",
      details: value.details ?? null,
      hint: value.hint ?? null,
      status: value.status ?? null,
    };
  }

  return { message: String(error ?? "Unknown error") };
}

export function logSupabaseError(context: string, error: unknown) {
  const value = getSupabaseError(error);
  const parts = [
    `[Billnivo] ${context}`,
    value.code ? `code=${value.code}` : null,
    value.status ? `status=${value.status}` : null,
    value.message ? `message=${value.message}` : null,
    value.details ? `details=${value.details}` : null,
    value.hint ? `hint=${value.hint}` : null,
  ].filter(Boolean);

  // console.error is intentionally avoided for handled data/API errors because
  // Next.js development mode displays console.error as a red error overlay.
  console.warn(parts.join(" | "));
}

export function makeDataError(message: string, error: unknown): Error & SupabaseLikeError {
  const source = getSupabaseError(error);
  const wrapped = new Error(message) as Error & SupabaseLikeError;
  wrapped.code = source.code ?? null;
  wrapped.details = source.details ?? source.message ?? null;
  wrapped.hint = source.hint ?? null;
  wrapped.status = source.status ?? null;
  return wrapped;
}

export function friendlyDataError(error: unknown, area: string): FriendlyDataError {
  const value = getSupabaseError(error);
  const text = `${value.code ?? ""} ${value.message ?? ""} ${value.details ?? ""}`.toLowerCase();

  if (text.includes("pgrst202") || text.includes("could not find the function") || text.includes("schema cache")) {
    return {
      title: `${area} needs a database update`,
      description: "A required Billnivo database function is not installed yet. Apply the included Supabase runtime migration and refresh this page.",
      technicalCode: value.code ?? undefined,
    };
  }

  if (text.includes("permission denied") || text.includes("not authorized") || text.includes("42501")) {
    return {
      title: `Unable to open ${area}`,
      description: "Your account does not have access to this data. Ask an Owner or Admin to review your module and action permissions.",
      technicalCode: value.code ?? undefined,
    };
  }

  if (text.includes("no active shop") || text.includes("no active shop membership")) {
    return {
      title: "No active shop access",
      description: "Your account is not assigned to an active shop. Ask an Owner or Admin to update your shop assignment.",
      technicalCode: value.code ?? undefined,
    };
  }

  return {
    title: `Unable to load ${area}`,
    description: "We could not load this information right now. Please retry. If the problem continues, ask an administrator to verify the Supabase migrations and permissions.",
    technicalCode: value.code ?? undefined,
  };
}

export function isMissingRpc(error: unknown) {
  const value = getSupabaseError(error);
  const message = `${value.message ?? ""} ${value.details ?? ""}`.toLowerCase();
  return value.code === "PGRST202" || value.code === "42883" || message.includes("could not find the function") || message.includes("does not exist");
}
```

==================================================
NEW FILE: src/components/ui/server-data-error.tsx
==================================================

File: src/components/ui/server-data-error.tsx

```tsx
import { AlertTriangle, DatabaseZap, RefreshCw, ShieldAlert } from "lucide-react";
import Link from "next/link";

export function ServerDataError({
  title,
  description,
  technicalCode,
  retryHref,
  kind = "data",
}: {
  title: string;
  description: string;
  technicalCode?: string;
  retryHref: string;
  kind?: "data" | "permission" | "database";
}) {
  const Icon = kind === "permission" ? ShieldAlert : kind === "database" ? DatabaseZap : AlertTriangle;

  return (
    <div className="grid min-h-[52vh] place-items-center p-4 sm:p-6">
      <div className="w-full max-w-lg overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-[0_18px_55px_-30px_rgba(15,23,42,.45)] dark:border-slate-800 dark:bg-[#0b1d2b]">
        <div className="h-1 bg-gradient-to-r from-indigo-500 via-violet-500 to-fuchsia-500" />
        <div className="p-6 text-center sm:p-8">
          <div className="mx-auto grid size-14 place-items-center rounded-2xl bg-amber-50 text-amber-600 ring-1 ring-amber-100 dark:bg-amber-500/10 dark:text-amber-300 dark:ring-amber-500/20">
            <Icon className="size-6" />
          </div>
          <h2 className="mt-5 text-lg font-semibold tracking-tight text-slate-900 dark:text-white">{title}</h2>
          <p className="mx-auto mt-2 max-w-md text-xs leading-5 text-slate-500 dark:text-slate-400">{description}</p>
          {technicalCode ? <p className="mt-3 text-[10px] font-medium text-slate-400">Reference: {technicalCode}</p> : null}
          <div className="mt-6 flex flex-wrap justify-center gap-2">
            <Link href={retryHref} className="inline-flex h-9 items-center gap-2 rounded-lg bg-gradient-to-r from-indigo-600 to-violet-600 px-4 text-xs font-semibold text-white shadow-sm hover:opacity-95">
              <RefreshCw className="size-3.5" /> Retry
            </Link>
            <Link href="/" className="inline-flex h-9 items-center rounded-lg border border-slate-200 px-4 text-xs font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800">
              Go to Home
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
```

==================================================
UPDATE FILE: src/services/dashboard-reports/queries.ts
==================================================

File: src/services/dashboard-reports/queries.ts

```ts
import "server-only";

import { createClient } from "@/lib/supabase/server";
import { logSupabaseError, makeDataError } from "@/lib/supabase-error";
import { requireDashboardContext, requireReportsContext } from "@/services/dashboard-reports/auth";
import type { BranchOption, DashboardData, DatePreset, ReportInsights, ReportQuery, ReportResult, ReportType } from "@/types/dashboard-reports";

function n(value: unknown) { const x = Number(value ?? 0); return Number.isFinite(x) ? x : 0; }
function s(value: unknown) { return value == null ? "" : String(value); }
function iso(d: Date) { return d.toISOString().slice(0, 10); }

export function resolveReportRange(query: ReportQuery) {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const preset: DatePreset = query.preset ?? "month";
  let start = new Date(today); let end = new Date(today);
  if (preset === "yesterday") { start.setDate(start.getDate() - 1); end = new Date(start); }
  if (preset === "week") { const day = (today.getDay() + 6) % 7; start.setDate(today.getDate() - day); }
  if (preset === "month") { start = new Date(today.getFullYear(), today.getMonth(), 1); end = new Date(today.getFullYear(), today.getMonth() + 1, 0); }
  if (preset === "year") { start = new Date(today.getFullYear(), 0, 1); end = new Date(today.getFullYear(), 11, 31); }
  if (preset === "custom") {
    if (!query.start || !query.end) throw new Error("Select both start and end dates.");
    start = new Date(`${query.start}T00:00:00`); end = new Date(`${query.end}T00:00:00`);
    if (Number.isNaN(start.valueOf()) || Number.isNaN(end.valueOf()) || start > end) throw new Error("Invalid custom date range.");
  }
  return { preset, startDate: iso(start), endDate: iso(end) };
}

export async function getDashboardBranches(): Promise<BranchOption[]> {
  const context = await requireDashboardContext();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("billnivo_dashboard_branches");
  if (error) { logSupabaseError("billnivo_dashboard_branches failed", error); throw makeDataError("Unable to load branches.", error); }
  const rows = (Array.isArray(data) ? data : []).map((x) => {
    const r = x as Record<string, unknown>;
    return { id: s(r.id), name: s(r.name), code: r.code == null ? null : s(r.code) };
  }).filter((x) => x.id && x.name);
  return context.branchId ? rows.filter((x) => x.id === context.branchId) : rows;
}

export async function getDashboardData(branch?: string): Promise<DashboardData> {
  const context = await requireDashboardContext();
  const supabase = await createClient();
  const branchId = context.branchId ?? branch ?? null;
  const { data, error } = await supabase.rpc("billnivo_dashboard_summary", { p_branch_id: branchId });
  if (error) {
    logSupabaseError("billnivo_dashboard_summary failed", error);
    throw makeDataError("Unable to load dashboard data. Please try again.", error);
  }
  const raw = (data ?? {}) as Record<string, unknown>;
  const metric = (key: string) => {
    const x = (raw[key] ?? {}) as Record<string, unknown>;
    return { value: n(x.value), previous: n(x.previous), changePercent: x.change_percent == null ? null : n(x.change_percent) };
  };
  const product = (v: unknown) => { const x = v as Record<string, unknown>; return { id: x.id == null ? null : s(x.id), name: s(x.name), sku: x.sku == null ? null : s(x.sku), quantity: n(x.quantity), revenue: n(x.revenue), stock: n(x.stock), minimumStock: n(x.minimum_stock) }; };
  return {
    shopName: s(raw.shop_name || "Billnivo"), branchName: raw.branch_name == null ? null : s(raw.branch_name), generatedAt: s(raw.generated_at || new Date().toISOString()),
    todaySales: metric("today_sales"), todayProfit: metric("today_profit"), todayExpenses: metric("today_expenses"), todayInvoices: metric("today_invoices"),
    customerDue: n(raw.customer_due), supplierDue: n(raw.supplier_due), stockInvestment: n(raw.stock_investment), totalProducts: n(raw.total_products), lowStockCount: n(raw.low_stock_count), outOfStockCount: n(raw.out_of_stock_count),
    salesTrend: (Array.isArray(raw.sales_trend) ? raw.sales_trend : []).map((v) => { const x = v as Record<string, unknown>; return { date: s(x.date), label: s(x.label), sales: n(x.sales), profit: n(x.profit) }; }),
    paymentBreakdown: (Array.isArray(raw.payment_breakdown) ? raw.payment_breakdown : []).map((v) => { const x = v as Record<string, unknown>; return { method: s(x.method), amount: n(x.amount), percentage: n(x.percentage) }; }),
    recentInvoices: (Array.isArray(raw.recent_invoices) ? raw.recent_invoices : []).map((v) => { const x = v as Record<string, unknown>; return { id: s(x.id), invoiceNumber: s(x.invoice_number), customer: s(x.customer), amount: n(x.amount), paymentMethod: s(x.payment_method), paymentStatus: s(x.payment_status), invoiceDate: s(x.invoice_date) }; }),
    topProducts: (Array.isArray(raw.top_products) ? raw.top_products : []).map(product), lowStockProducts: (Array.isArray(raw.low_stock_products) ? raw.low_stock_products : []).map(product), outOfStockProducts: (Array.isArray(raw.out_of_stock_products) ? raw.out_of_stock_products : []).map(product),
    alerts: (Array.isArray(raw.alerts) ? raw.alerts : []).map((v) => { const x = v as Record<string, unknown>; return { type: s(x.type) as "low_stock" | "customer_due" | "supplier_due", title: s(x.title), detail: s(x.detail), amount: n(x.amount), count: n(x.count), href: s(x.href) }; }),
  };
}

const REPORT_TYPES: ReportType[] = ["sales","purchases","inventory","stock_investment","product_sales","customer_sales","payment_modes","expenses","customer_due","supplier_due","profit_loss"];
export async function getReport(query: ReportQuery): Promise<ReportResult> {
  const context = await requireReportsContext();
  const range = resolveReportRange(query);
  const type = REPORT_TYPES.includes(query.type as ReportType) ? query.type as ReportType : "sales";
  const branchId = context.branchId ?? query.branch ?? null;
  const page = Math.max(1, Math.floor(query.page ?? 1));
  const pageSize = Math.min(1000, Math.max(10, Math.floor(query.pageSize ?? 10)));
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("billnivo_report_data", {
    p_report_type: type,
    p_start_date: range.startDate,
    p_end_date: range.endDate,
    p_branch_id: branchId,
    p_search: query.search?.trim() || null,
    p_sort: query.sort || null,
    p_direction: query.direction ?? "desc",
    p_page: page,
    p_page_size: pageSize,
  });
  if (error) { logSupabaseError("billnivo_report_data failed", error); throw makeDataError("Unable to load report data. Please try again.", error); }
  const raw = (data ?? {}) as Record<string, unknown>;
  const total = n(raw.total);
  return {
    type, title: s(raw.title || "Report"), startDate: s(raw.start_date || range.startDate), endDate: s(raw.end_date || range.endDate), branchId, branchName: raw.branch_name == null ? null : s(raw.branch_name),
    columns: Array.isArray(raw.columns) ? raw.columns as ReportResult["columns"] : [], summary: Array.isArray(raw.summary) ? raw.summary as ReportResult["summary"] : [], rows: Array.isArray(raw.rows) ? raw.rows as ReportResult["rows"] : [], total, page, pageSize, totalPages: Math.max(1, Math.ceil(total / pageSize)), generatedAt: s(raw.generated_at || new Date().toISOString()),
  };
}

export async function getReportInsights(query: ReportQuery): Promise<ReportInsights> {
  const context = await requireReportsContext();
  const range = resolveReportRange(query);
  const branchId = context.branchId ?? query.branch ?? null;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("billnivo_report_insights", { p_start_date: range.startDate, p_end_date: range.endDate, p_branch_id: branchId });
  if (error) { logSupabaseError("billnivo_report_insights failed", error); throw makeDataError("Unable to load report charts.", error); }
  const raw = (data ?? {}) as Record<string, unknown>;
  return {
    trend: (Array.isArray(raw.trend) ? raw.trend : []).map((v) => { const x=v as Record<string,unknown>; return { date:s(x.date),label:s(x.label),sales:n(x.sales),profit:n(x.profit) }; }),
    paymentBreakdown: (Array.isArray(raw.payment_breakdown) ? raw.payment_breakdown : []).map((v) => { const x=v as Record<string,unknown>; return { method:s(x.method),amount:n(x.amount),percentage:n(x.percentage) }; }),
  };
}
```

==================================================
UPDATE FILE: src/app/dashboard/page.tsx
==================================================

File: src/app/dashboard/page.tsx

```tsx
import { DashboardFrame } from "@/components/dashboard/dashboard-ui";
import { DashboardMetricCards } from "@/components/dashboard/metric-cards";
import { PaymentBreakdown, SalesProfitTrend } from "@/components/dashboard/dashboard-charts";
import { Alerts, RecentInvoices, StockMiniTable, TopProducts } from "@/components/dashboard/dashboard-tables";
import { BranchSelector, QuickActions } from "@/components/dashboard/dashboard-controls";
import { getDashboardBranches, getDashboardData } from "@/services/dashboard-reports/queries";
import { requireDashboardContext } from "@/services/dashboard-reports/auth";
import { ServerDataError } from "@/components/ui/server-data-error";
import { friendlyDataError, logSupabaseError } from "@/lib/supabase-error";

export default async function DashboardPage({searchParams}:{searchParams:Promise<{branch?:string}>}){
  const p=await searchParams; const context=await requireDashboardContext();
  let data; let branches;
  try {
    [data, branches] = await Promise.all([getDashboardData(p.branch), getDashboardBranches()]);
  } catch (error) {
    logSupabaseError("Dashboard page load failed", error);
    const friendly = friendlyDataError(error, "dashboard");
    return <DashboardFrame><ServerDataError title={friendly.title} description={friendly.description} technicalCode={friendly.technicalCode} retryHref="/dashboard" kind={friendly.title.includes("database") ? "database" : "data"}/></DashboardFrame>;
  }
  return <DashboardFrame><div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between"><div><div className="mb-2 text-[10px] text-slate-400">Home <span className="mx-1">›</span> Dashboard</div><p className="text-xs text-slate-500 dark:text-slate-400">Good Morning, {context.fullName.split(" ")[0]}! 👋</p><div className="mt-1 flex flex-wrap items-center gap-2"><h1 className="text-xl font-semibold">{data.shopName}</h1>{data.branchName&&<span className="rounded bg-indigo-50 px-2 py-1 text-[9px] font-medium text-indigo-600 dark:bg-indigo-500/10">{data.branchName}</span>}<span className="text-[9px] text-slate-400">{new Date(data.generatedAt).toLocaleDateString("en-IN",{weekday:"long",day:"2-digit",month:"short",year:"numeric"})}</span></div></div><div className="flex gap-2">{!context.branchId&&<BranchSelector branches={branches} value={p.branch}/>}<QuickActions/></div></div><DashboardMetricCards data={data}/><div className="mt-3 grid gap-3 xl:grid-cols-[1.55fr_.85fr_.8fr]"><SalesProfitTrend data={data.salesTrend}/><PaymentBreakdown data={data.paymentBreakdown}/><Alerts rows={data.alerts}/></div><div className="mt-3 grid gap-3 xl:grid-cols-3"><StockMiniTable title="Low Stock Products" rows={data.lowStockProducts}/><StockMiniTable title="Out of Stock Products" rows={data.outOfStockProducts} out/><RecentInvoices rows={data.recentInvoices}/></div><div className="mt-3"><TopProducts rows={data.topProducts}/></div></DashboardFrame>;
}
```

==================================================
UPDATE FILE: src/app/reports/page.tsx
==================================================

File: src/app/reports/page.tsx

```tsx
import { ReportFrame,ReportCard } from "@/components/reports/report-ui";import { ReportNav } from "@/components/reports/report-nav";import { ReportFilters } from "@/components/reports/report-filters";import { ReportSummary } from "@/components/reports/report-summary";import { ReportTable } from "@/components/reports/report-table";import { ReportPagination } from "@/components/reports/report-pagination";import { ReportActions } from "@/components/reports/report-actions";import { getDashboardBranches,getReport,getReportInsights } from "@/services/dashboard-reports/queries";import { ReportInsights } from "@/components/reports/report-insights";import { requireReportsContext } from "@/services/dashboard-reports/auth";import type { DatePreset,ReportType,SortDirection } from "@/types/dashboard-reports";import { ServerDataError } from "@/components/ui/server-data-error";import { friendlyDataError,logSupabaseError } from "@/lib/supabase-error";
export default async function ReportsPage({searchParams}:{searchParams:Promise<Record<string,string|undefined>>}){const p=await searchParams;const context=await requireReportsContext();const query={type:(p.type as ReportType)||"sales",preset:(p.preset as DatePreset)||"month",start:p.start,end:p.end,branch:p.branch,search:p.search,sort:p.sort,direction:(p.direction as SortDirection)||"desc",page:Number(p.page??1),pageSize:Number(p.pageSize??10)};let report;let branches;let insights;try{[report,branches,insights]=await Promise.all([getReport(query),getDashboardBranches(),query.type==="sales"?getReportInsights(query):Promise.resolve(null)]);}catch(error){logSupabaseError("Reports page load failed",error);const friendly=friendlyDataError(error,"reports");return <ReportFrame><ServerDataError title={friendly.title} description={friendly.description} technicalCode={friendly.technicalCode} retryHref="/reports" kind={friendly.title.includes("database")?"database":"data"}/></ReportFrame>;}const exportP=new URLSearchParams();Object.entries(p).forEach(([k,v])=>{if(v&&k!=="page")exportP.set(k,v)});exportP.set("type",report.type);exportP.set("preset",query.preset);return <ReportFrame><div className="mb-4 flex flex-col gap-3 md:flex-row md:items-end md:justify-between"><div><div className="mb-2 text-[10px] text-slate-400">Home <span className="mx-1">›</span> Reports <span className="mx-1">›</span> {report.title}</div><h1 className="text-xl font-semibold">{report.title}</h1><p className="mt-1 text-[11px] text-slate-400">Detailed overview of Billnivo business transactions.</p></div><ReportActions query={exportP.toString()}/></div><ReportFilters branches={branches} lockedBranch={Boolean(context.branchId)}/><div className="mt-3"><ReportNav active={report.type}/></div><div className="mt-3"><ReportSummary items={report.summary}/></div>{insights&&<div className="mt-3"><ReportInsights data={insights}/></div>}<ReportCard className="mt-3 overflow-hidden"><div className="flex items-center justify-between border-b border-slate-100 px-4 py-3 text-[10px] dark:border-slate-800"><span>{report.startDate} — {report.endDate}{report.branchName?` · ${report.branchName}`:""}</span><span className="text-slate-400">Updated {new Date(report.generatedAt).toLocaleString("en-IN")}</span></div><ReportTable columns={report.columns} rows={report.rows}/><ReportPagination page={report.page} totalPages={report.totalPages} total={report.total} pageSize={report.pageSize} params={p}/></ReportCard></ReportFrame>}
```

==================================================
UPDATE FILE: src/services/profit-loss/queries.ts
==================================================

File: src/services/profit-loss/queries.ts

```ts
import "server-only";

import { createClient } from "@/lib/supabase/server";
import { logSupabaseError, makeDataError } from "@/lib/supabase-error";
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
    logSupabaseError("billnivo_profit_loss_report failed", error);
    throw makeDataError("Unable to calculate Profit & Loss. Please try again.", error);
  }
  return normalizeReport((data ?? {}) as Record<string, unknown>);
}

export async function getProfitLossBranches(): Promise<BranchOption[]> {
  const context = await requireProfitLossContext();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("billnivo_profit_loss_branches");
  if (error) {
    logSupabaseError("profit-loss branches failed", error);
    throw makeDataError("Unable to load branches.", error);
  }
  const branches = Array.isArray(data) ? data : [];
  const normalized = branches.map((row) => {
    const value = row as Record<string, unknown>;
    return { id: String(value.id ?? ""), name: String(value.name ?? "") };
  }).filter((row) => row.id && row.name);
  return context.branchId ? normalized.filter((row) => row.id === context.branchId) : normalized;
}
```

==================================================
UPDATE FILE: src/app/profit-loss/page.tsx
==================================================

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
import { ServerDataError } from "@/components/ui/server-data-error";
import { friendlyDataError, logSupabaseError } from "@/lib/supabase-error";

export const dynamic = "force-dynamic";

export default async function ProfitLossPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const params = await searchParams;
  const query: ProfitLossQuery = { preset: (params.preset as ProfitLossQuery["preset"]) ?? "month", start: params.start, end: params.end, branch: params.branch };
  const context = await requireProfitLossContext();
  let report; let branches;
  try {
    [report, branches] = await Promise.all([getProfitLossReport(query), getProfitLossBranches()]);
  } catch (error) {
    logSupabaseError("Profit & Loss page load failed", error);
    const friendly = friendlyDataError(error, "Profit & Loss");
    return <div className="min-h-[calc(100vh-3.5rem)] bg-slate-50 dark:bg-[#071521]"><ServerDataError title={friendly.title} description={friendly.description} technicalCode={friendly.technicalCode} retryHref="/profit-loss" kind={friendly.title.includes("database") ? "database" : "data"}/></div>;
  }
  const noData = report.summary.revenue === 0 && report.summary.expenses === 0;

  return <div className="min-h-[calc(100vh-3.5rem)] bg-slate-50 p-3 dark:bg-[#071521] sm:p-4 md:p-5"><div className="mx-auto max-w-[1500px]">
    <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between"><div><div className="mb-2 flex gap-2 text-[10px] text-slate-400"><span>Home</span><span>›</span><span>Profit & Loss</span></div><h1 className="text-xl font-semibold tracking-tight">Profit & Loss</h1><p className="mt-1 text-[11px] text-slate-400">Understand business performance with simple profit insights.</p></div><ExportPanel /></div>
    <PLCard className="mb-3 p-3"><ProfitLossFilters branches={branches} lockedBranchId={context.branchId} /></PLCard>
    {noData ? <PLCard className="grid min-h-[430px] place-items-center p-8 text-center"><div><span className="mx-auto grid size-14 place-items-center rounded-xl bg-slate-100 text-slate-400 dark:bg-slate-800"><BarChart3 className="size-6"/></span><h2 className="mt-4 text-base font-semibold">No profit data yet</h2><p className="mx-auto mt-1 max-w-sm text-xs text-slate-400">Complete sales and record expenses to see your Profit & Loss report for this range.</p><div className="mt-4 flex justify-center gap-2"><Link href="/sales/pos" className="rounded-md bg-indigo-600 px-4 py-2 text-xs font-medium text-white">Go to Sales</Link><Link href="/expenses" className="rounded-md border border-slate-200 px-4 py-2 text-xs font-medium dark:border-slate-700">View Expenses</Link></div></div></PLCard> : <div className="space-y-3"><MetricCards report={report}/><ProfitEquation summary={report.summary}/><div className="grid gap-3 xl:grid-cols-3"><TrendChart title="Revenue Trend" data={report.trend} field="revenue"/><TrendChart title="Gross Profit Trend" data={report.trend} field="grossProfit"/><TrendChart title="Net Profit Trend" data={report.trend} field="netProfit"/></div><div className="grid gap-3 xl:grid-cols-[1.2fr_1fr]"><ExpenseBreakdown items={report.expenseBreakdown} total={report.summary.expenses}/><ComparisonCard report={report}/></div><ProductProfitTable title="Top Profitable Products" products={report.topProducts}/><ProductProfitTable title="Low Profit Products" products={report.lowProfitProducts}/></div>}
    <div className="mt-3 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-[10px] text-amber-800 dark:border-amber-800 dark:bg-amber-500/10 dark:text-amber-300"><AlertTriangle className="mt-0.5 size-3.5 shrink-0"/><p><strong>Calculation:</strong> Revenue excludes GST, COGS uses the historical cost captured on invoice items, Gross Profit = Revenue − COGS, and Net Profit = Gross Profit − Expenses. Refunded and cancelled invoices are excluded.</p><RefreshCw className="ml-auto size-3.5"/></div>
  </div></div>;
}
```

==================================================
UPDATE FILE: src/services/products/queries.ts
==================================================

File: src/services/products/queries.ts

```ts
import "server-only";

import { createClient } from "@/lib/supabase/server";
import { isMissingRpc, logSupabaseError, makeDataError } from "@/lib/supabase-error";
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

  if (error) { logSupabaseError("billnivo_product_list failed", error); throw makeDataError("Unable to load products.", error); }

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
  const { shopId } = await requireShopContext();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("billnivo_product_stats");
  if (!error) {
    const payload = (data ?? {}) as Record<string, unknown>;
    return { totalProducts: Number(payload.total_products ?? 0), inventoryValue: Number(payload.inventory_value ?? 0), lowStock: Number(payload.low_stock ?? 0), outOfStock: Number(payload.out_of_stock ?? 0) };
  }
  logSupabaseError("billnivo_product_stats failed", error);
  if (!isMissingRpc(error)) throw makeDataError("Unable to load product statistics.", error);

  // Compatibility fallback so the Products page still loads before the repair migration is applied.
  const { data: rows, error: fallbackError } = await supabase.from("products").select("purchase_price,current_stock,minimum_stock,track_stock,is_active").eq("shop_id", shopId);
  if (fallbackError) { logSupabaseError("product statistics fallback failed", fallbackError); throw makeDataError("Unable to load product statistics.", fallbackError); }
  return (rows ?? []).reduce<ProductStats>((stats, row) => {
    if (!row.is_active) return stats;
    const stock = Number(row.current_stock ?? 0);
    const minimum = Number(row.minimum_stock ?? 0);
    stats.totalProducts += 1;
    stats.inventoryValue += Number(row.purchase_price ?? 0) * stock;
    if (row.track_stock && stock <= 0) stats.outOfStock += 1;
    else if (row.track_stock && stock <= minimum) stats.lowStock += 1;
    return stats;
  }, { totalProducts: 0, inventoryValue: 0, lowStock: 0, outOfStock: 0 });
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

==================================================
UPDATE FILE: src/app/products/page.tsx
==================================================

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
import { ServerDataError } from "@/components/ui/server-data-error";
import { friendlyDataError, logSupabaseError } from "@/lib/supabase-error";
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

  let list; let stats; let options;
  try {
    [list, stats, options] = await Promise.all([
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
  } catch (error) {
    logSupabaseError("Products page load failed", error);
    const friendly = friendlyDataError(error, "products");
    return <div className="min-h-[calc(100vh-3.5rem)] bg-slate-50 dark:bg-[#071521]"><ServerDataError title={friendly.title} description={friendly.description} technicalCode={friendly.technicalCode} retryHref="/products" kind={friendly.title.includes("database") ? "database" : "data"}/></div>;
  }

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

==================================================
UPDATE FILE: src/components/branches/branch-detail-actions.tsx
==================================================

File: src/components/branches/branch-detail-actions.tsx

```tsx
"use client";

import { Crown, Pencil, Power, UserRoundCog } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { BranchStatusDialog } from "@/components/branches/branch-status-dialog";
import type { BranchRecord } from "@/types/branch";

export function BranchDetailActions({ branch, canUpdate, canDelete }: { branch: BranchRecord; canUpdate: boolean; canDelete: boolean }) {
  const [mode, setMode] = useState<"main" | "activate" | "deactivate" | null>(null);

  return <>
    <div className="flex flex-wrap gap-2">
      {canUpdate && <Link href={`/branches/${branch.id}/edit`} className="inline-flex h-9 items-center gap-2 rounded-md bg-gradient-to-r from-indigo-600 to-violet-600 px-4 text-[10px] font-semibold text-white"><Pencil className="size-3"/>Edit Branch</Link>}
      <Link href={`/users?branch=${branch.id}`} className="inline-flex h-9 items-center gap-2 rounded-md border border-slate-200 px-4 text-[10px] font-medium dark:border-slate-700"><UserRoundCog className="size-3"/>Manage Users</Link>
      {canUpdate && !branch.isMain && <button type="button" onClick={() => setMode("main")} className="inline-flex h-9 items-center gap-2 rounded-md border border-slate-200 px-4 text-[10px] font-medium dark:border-slate-700"><Crown className="size-3"/>Set as Main Branch</button>}
      {(canUpdate || canDelete) && !branch.isMain && <button type="button" onClick={() => setMode(branch.isActive ? "deactivate" : "activate")} className="inline-flex h-9 items-center gap-2 rounded-md border border-slate-200 px-4 text-[10px] font-medium dark:border-slate-700"><Power className="size-3"/>{branch.isActive ? "Deactivate" : "Activate"}</button>}
    </div>
    {mode && <BranchStatusDialog branch={branch} mode={mode} onClose={() => setMode(null)} />}
  </>;
}
```

==================================================
UPDATE FILE: src/types/user-management.ts
==================================================

File: src/types/user-management.ts

```ts
export type UserRole = "owner" | "admin" | "manager" | "cashier" | "inventory" | "accountant";
export type UserStatus = "active" | "inactive";
export type UserPermissionAction = "view" | "create" | "update" | "delete";

export type UserPermissionKey =
  | "dashboard" | "counters" | "purchases" | "stock" | "pos" | "customers"
  | "expenses" | "profit" | "reports" | "shops" | "users" | "branches"
  | "products" | "suppliers" | "invoices" | "payments";

export interface UserPermissionValue {
  key: UserPermissionKey;
  enabled: boolean;
  canView: boolean;
  canCreate: boolean;
  canUpdate: boolean;
  canDelete: boolean;
}

export interface UserModulePermissions {
  enabled: boolean;
  canView: boolean;
  canCreate: boolean;
  canUpdate: boolean;
  canDelete: boolean;
}

export interface UserMembershipAccess {
  shopUserId: string;
  shopId: string;
  branchId: string | null;
  role: UserRole;
  permissions: UserModulePermissions;
}

export interface UserAccessContext {
  userId: string;
  memberships: UserMembershipAccess[];
}

export interface UserShopOption { id: string; name: string; }
export interface UserBranchOption { id: string; shopId: string; name: string; code: string | null; isMain: boolean; }

export interface ManagedUser {
  id: string;
  userId: string;
  shopId: string;
  shopName: string;
  branchId: string | null;
  branchName: string;
  fullName: string;
  email: string;
  mobile: string;
  role: UserRole;
  isActive: boolean;
  lastLoginAt: string | null;
  createdAt: string;
  updatedAt: string;
  permissions: UserPermissionValue[];
}

export interface UserStats {
  total: number;
  active: number;
  adminsOwners: number;
  managers: number;
  cashiers: number;
}

export interface UserFilters {
  query?: string;
  shopId?: string;
  branchId?: string;
  role?: UserRole | "all";
  status?: UserStatus | "all";
  page?: number;
  pageSize?: number;
  sort?: "name_asc" | "name_desc" | "created_desc" | "last_login_desc";
}

export interface UserListResult {
  rows: ManagedUser[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface UserFormInput {
  fullName: string;
  email: string;
  mobile: string;
  shopId: string;
  branchId: string | null;
  role: UserRole;
  isActive: boolean;
  initialPassword?: string;
  permissions?: UserPermissionValue[];
}

export interface ActionResult<T = undefined> {
  ok: boolean;
  message: string;
  data?: T;
  fieldErrors?: Record<string, string>;
}
```

==================================================
UPDATE FILE: src/components/users/permission-matrix.tsx
==================================================

File: src/components/users/permission-matrix.tsx

```tsx
"use client";

import { useEffect, useMemo, useState } from "react";
import { RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/primitives";
import { cn } from "@/lib/utils";
import { USER_PERMISSION_OPTIONS, permissionsForRole } from "@/validations/user-management";
import type { UserPermissionKey, UserPermissionValue, UserRole } from "@/types/user-management";

type Feature = "enabled" | "canView" | "canCreate" | "canUpdate" | "canDelete";

function Toggle({ checked, disabled, onChange, label }: { checked: boolean; disabled?: boolean; onChange: (value: boolean) => void; label: string }) {
  return <button type="button" role="switch" aria-checked={checked} aria-label={label} disabled={disabled} onClick={() => onChange(!checked)} className={cn("relative h-5 w-9 rounded-full transition disabled:cursor-not-allowed disabled:opacity-40", checked ? "bg-indigo-600" : "bg-slate-200 dark:bg-slate-700")}><span className={cn("absolute top-0.5 size-4 rounded-full bg-white shadow-sm transition", checked ? "left-[18px]" : "left-0.5")}/></button>;
}

export function PermissionMatrix({
  initial,
  role,
  disabled = false,
  showSave = true,
  onChange,
  onSave,
}: {
  initial: UserPermissionValue[];
  role: UserRole;
  disabled?: boolean;
  showSave?: boolean;
  onChange?: (permissions: UserPermissionValue[]) => void;
  onSave?: (permissions: UserPermissionValue[]) => Promise<void>;
}) {
  const [values, setValues] = useState(initial);
  const [saving, setSaving] = useState(false);
  const map = useMemo(() => new Map(values.map((v) => [v.key, v])), [values]);

  useEffect(() => { onChange?.(values); }, [values, onChange]);

  const setFeature = (key: UserPermissionKey, feature: Feature, checked: boolean) => setValues(USER_PERMISSION_OPTIONS.map((option) => {
    const old = map.get(option.key) ?? { key: option.key, enabled: false, canView: false, canCreate: false, canUpdate: false, canDelete: false };
    if (option.key !== key) return old;
    if (feature === "enabled") return checked ? { ...old, enabled: true, canView: true } : { ...old, enabled: false, canView: false, canCreate: false, canUpdate: false, canDelete: false };
    const next = { ...old, [feature]: checked };
    if (feature !== "canView" && checked) { next.enabled = true; next.canView = true; }
    if (feature === "canView" && !checked) { next.canCreate = false; next.canUpdate = false; next.canDelete = false; }
    next.enabled = next.canView || next.canCreate || next.canUpdate || next.canDelete;
    return next;
  }));

  const selectAll = (checked: boolean) => setValues(USER_PERMISSION_OPTIONS.map(({ key }) => ({ key, enabled: checked, canView: checked, canCreate: checked, canUpdate: checked, canDelete: checked })));
  const resetToRole = () => setValues(permissionsForRole(role));
  const save = async () => {
    if (!onSave) return;
    setSaving(true);
    try { await onSave(values); } finally { setSaving(false); }
  };

  return <div className="space-y-4">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div className="flex flex-wrap gap-2">
        <Button type="button" size="sm" variant="secondary" disabled={disabled} onClick={() => selectAll(true)}>Select All</Button>
        <Button type="button" size="sm" variant="secondary" disabled={disabled} onClick={() => selectAll(false)}>Clear All</Button>
        <Button type="button" size="sm" variant="secondary" disabled={disabled} onClick={resetToRole}><RotateCcw className="size-3.5"/>Reset to Role Default</Button>
      </div>
      <span className="text-[10px] text-slate-400">{USER_PERMISSION_OPTIONS.length} modules</span>
    </div>

    <div className="hidden overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800 md:block">
      <table className="w-full text-left text-[10px]">
        <thead className="bg-slate-50 text-slate-500 dark:bg-slate-900"><tr><th className="px-3 py-2.5">Module</th>{["Access","View","Create","Update","Delete"].map((x) => <th key={x} className="px-3 py-2.5 text-center">{x}</th>)}</tr></thead>
        <tbody>{USER_PERMISSION_OPTIONS.map(({ key, label }) => { const p = map.get(key) ?? { key, enabled: false, canView: false, canCreate: false, canUpdate: false, canDelete: false }; return <tr key={key} className="border-t border-slate-100 dark:border-slate-800"><td className="px-3 py-2.5 font-medium">{label}</td>{(["enabled","canView","canCreate","canUpdate","canDelete"] as Feature[]).map((feature) => <td key={feature} className="px-3 py-2 text-center"><Toggle checked={Boolean(p[feature])} disabled={disabled || (feature !== "enabled" && !p.enabled)} onChange={(value) => setFeature(key, feature, value)} label={`${label} ${feature}`}/></td>)}</tr>; })}</tbody>
      </table>
    </div>

    <div className="space-y-3 md:hidden">{USER_PERMISSION_OPTIONS.map(({ key, label }) => { const p = map.get(key) ?? { key, enabled: false, canView: false, canCreate: false, canUpdate: false, canDelete: false }; return <div key={key} className="rounded-xl border border-slate-200 p-4 dark:border-slate-800"><div className="flex items-center justify-between"><h3 className="text-sm font-semibold">{label}</h3><Toggle checked={p.enabled} disabled={disabled} onChange={(v) => setFeature(key, "enabled", v)} label={`${label} access`}/></div><div className="mt-3 space-y-2">{(["canView","canCreate","canUpdate","canDelete"] as Feature[]).map((feature) => <div key={feature} className="flex items-center justify-between text-xs text-slate-500"><span>{feature.replace("can", "")}</span><Toggle checked={Boolean(p[feature])} disabled={disabled || !p.enabled} onChange={(v) => setFeature(key, feature, v)} label={`${label} ${feature}`}/></div>)}</div></div>; })}</div>

    {showSave && !disabled && onSave ? <div className="flex justify-end"><Button type="button" loading={saving} onClick={save}>{saving ? "Saving permissions..." : "Save Permissions"}</Button></div> : null}
  </div>;
}
```

==================================================
UPDATE FILE: src/components/users/user-form.tsx
==================================================

File: src/components/users/user-form.tsx

```tsx
"use client";

import { useCallback, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button, Field, Input, Select } from "@/components/ui/primitives";
import { PermissionMatrix } from "@/components/users/permission-matrix";
import { useBillnivo } from "@/providers/billnivo-provider";
import { permissionsForRole, USER_ROLES } from "@/validations/user-management";
import type { ActionResult, ManagedUser, UserBranchOption, UserFormInput, UserPermissionValue, UserRole, UserShopOption } from "@/types/user-management";

export function UserForm({ user, shops, branches, action }: { user?: ManagedUser; shops: UserShopOption[]; branches: UserBranchOption[]; action: (input: UserFormInput) => Promise<ActionResult> }) {
  const router = useRouter();
  const { addToast } = useBillnivo();
  const [pending, startTransition] = useTransition();
  const [shopId, setShopId] = useState(user?.shopId ?? shops[0]?.id ?? "");
  const [role, setRole] = useState<UserRole>(user?.role ?? "cashier");
  const [permissions, setPermissions] = useState<UserPermissionValue[]>(() => user?.permissions ?? permissionsForRole(role));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState("");
  const shopBranches = useMemo(() => branches.filter((b) => b.shopId === shopId), [branches, shopId]);
  const handlePermissionsChange = useCallback((next: UserPermissionValue[]) => setPermissions(next), []);

  const handleRoleChange = (next: UserRole) => {
    setRole(next);
    if (!user) setPermissions(permissionsForRole(next));
  };

  return <form action={(formData) => startTransition(async () => {
    setErrors({}); setMessage("");
    const input: UserFormInput = {
      fullName: String(formData.get("fullName") ?? ""), email: String(formData.get("email") ?? ""), mobile: String(formData.get("mobile") ?? ""),
      shopId: String(formData.get("shopId") ?? ""), branchId: String(formData.get("branchId") ?? "") || null,
      role: String(formData.get("role") ?? "cashier") as UserRole, isActive: formData.get("isActive") === "on",
      initialPassword: String(formData.get("initialPassword") ?? "") || undefined,
      permissions: !user ? permissions : undefined,
    };

    try {
      const result = await action(input);
      if (!result.ok) {
        setErrors(result.fieldErrors ?? {});
        setMessage(result.message || "Something went wrong. Please try again.");
        addToast("Unable to save user", "error", result.message);
        return;
      }
      addToast(result.message, "success");
      router.push(result.data && typeof result.data === "object" && "id" in result.data ? `/users/${String(result.data.id)}` : user ? `/users/${user.id}` : "/users");
      router.refresh();
    } catch {
      const fallback = "Something went wrong while saving the user. Please try again.";
      setMessage(fallback);
      addToast("Unable to save user", "error", fallback);
    }
  })} className="flex min-h-0 flex-1 flex-col">
    <div className="flex-1 space-y-5 overflow-y-auto p-5">
      {message && <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs leading-5 text-rose-700 shadow-sm dark:border-rose-900/70 dark:bg-rose-500/10 dark:text-rose-300">{message}</div>}

      <section><h3 className="mb-3 text-xs font-semibold">User Information</h3><div className="grid gap-3 sm:grid-cols-2">
        <Field label="Full Name" required error={errors.fullName}><Input name="fullName" defaultValue={user?.fullName ?? ""} placeholder="Ravi Kumar"/></Field>
        <Field label="Email" required error={errors.email}><Input name="email" type="email" defaultValue={user?.email ?? ""} placeholder="ravi@example.com"/></Field>
        <Field label="Mobile Number" error={errors.mobile}><Input name="mobile" defaultValue={user?.mobile ?? ""} placeholder="+91 98765 43210"/></Field>
        <Field label="Role" required error={errors.role}><Select name="role" value={role} onChange={(e) => handleRoleChange(e.target.value as UserRole)}>{USER_ROLES.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}</Select></Field>
      </div></section>

      <section><h3 className="mb-3 text-xs font-semibold">Shop & Branch Assignment</h3><div className="grid gap-3 sm:grid-cols-2">
        <Field label="Shop" required error={errors.shopId}><Select name="shopId" value={shopId} onChange={(e) => setShopId(e.target.value)}>{shops.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</Select></Field>
        <Field label="Branch" error={errors.branchId}><Select name="branchId" defaultValue={user?.branchId ?? ""}><option value="">All branches / unassigned</option>{shopBranches.map((b) => <option key={b.id} value={b.id}>{b.name}{b.isMain ? " (Main)" : ""}</option>)}</Select></Field>
      </div></section>

      {!user && <section><h3 className="mb-3 text-xs font-semibold">Authentication</h3><Field label="Initial Password" error={errors.initialPassword} hint="Optional. Leave blank to send a Supabase invitation email."><Input name="initialPassword" type="password" autoComplete="new-password" placeholder="Minimum 8 characters"/></Field><p className="mt-2 text-[10px] text-slate-400">User creation runs only on the trusted server. SUPABASE_SERVICE_ROLE_KEY must never use a NEXT_PUBLIC_ prefix.</p></section>}

      {!user && <section className="rounded-2xl border border-slate-200 bg-slate-50/60 p-4 dark:border-slate-800 dark:bg-slate-900/40"><div className="mb-3"><h3 className="text-xs font-semibold">Permissions</h3><p className="mt-1 text-[10px] text-slate-400">Choose module access and View/Create/Update/Delete actions now. You can change them later from Manage Permissions.</p></div><PermissionMatrix key={role} initial={permissions} role={role} showSave={false} onChange={handlePermissionsChange}/></section>}

      <section className="rounded-xl border border-slate-200 p-4 dark:border-slate-800"><label className="flex items-center justify-between gap-3"><span><span className="block text-xs font-medium">Active Status</span><span className="text-[10px] text-slate-400">Inactive users cannot access Billnivo.</span></span><input name="isActive" type="checkbox" defaultChecked={user?.isActive ?? true} className="size-4 accent-indigo-600"/></label></section>
    </div>
    <div className="flex justify-end gap-2 border-t border-slate-200 p-4 dark:border-slate-800"><Button type="button" variant="secondary" disabled={pending} onClick={() => router.back()}>Cancel</Button><Button type="submit" loading={pending}>{user ? "Save Changes" : "Create User"}</Button></div>
  </form>;
}
```

==================================================
UPDATE FILE: src/services/users/mutations.ts
==================================================

File: src/services/users/mutations.ts

```ts
"use server";

import { revalidatePath } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { requireUserPermissionForShop } from "@/services/users/auth";
import { normalizeUserPermissions, permissionsForRole, validateUserForm } from "@/validations/user-management";
import type { ActionResult, UserFormInput, UserPermissionValue } from "@/types/user-management";

function failure<T = undefined>(error: unknown, fallback: string): ActionResult<T> {
  console.warn(`[Billnivo] ${fallback}`, error instanceof Error ? error.message : String(error ?? "Unknown error"));
  const message = error instanceof Error ? error.message : String(error ?? "");
  if (/permission|authorized|forbidden/i.test(message)) return { ok: false, message: "You do not have permission to perform this action." };
  if (/duplicate|already exists|already registered|unique/i.test(message)) return { ok: false, message: "User already exists." };
  if (/branch/i.test(message)) return { ok: false, message: "Select a valid branch for the selected shop." };
  if (/owner/i.test(message) || /your own account/i.test(message)) return { ok: false, message };
  return { ok: false, message: fallback };
}

async function findAuthUserByEmail(email: string) {
  const admin = createAdminClient();
  for (let page = 1; page <= 20; page += 1) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 100 });
    if (error) throw error;
    const found = data.users.find((user) => user.email?.toLowerCase() === email.toLowerCase());
    if (found) return found;
    if (data.users.length < 100) break;
  }
  return null;
}

export async function createUserAction(input: UserFormInput): Promise<ActionResult<{ id: string }>> {
  const normalized: UserFormInput = {
    ...input,
    fullName: input.fullName.trim(), email: input.email.trim().toLowerCase(), mobile: input.mobile.trim(),
    branchId: input.branchId || null,
  };
  const fieldErrors = validateUserForm(normalized, true);
  if (Object.keys(fieldErrors).length) return { ok: false, message: "Please correct the highlighted fields.", fieldErrors };

  await requireUserPermissionForShop("create", normalized.shopId);
  const supabase = await createClient();
  let authUser: Awaited<ReturnType<typeof findAuthUserByEmail>> = null;
  let createdAuthUser = false;
  let createdMembershipId: string | null = null;

  try {
    const admin = createAdminClient();
    authUser = await findAuthUserByEmail(normalized.email);
    if (!authUser) {
      if (normalized.initialPassword) {
        const { data, error } = await admin.auth.admin.createUser({
          email: normalized.email,
          password: normalized.initialPassword,
          email_confirm: true,
          user_metadata: { full_name: normalized.fullName },
        });
        if (error) throw error;
        authUser = data.user;
      } else {
        const appUrl = process.env.NEXT_PUBLIC_APP_URL;
        const redirectTo = appUrl ? `${appUrl.replace(/\/$/, "")}/auth/callback?next=/reset-password` : undefined;
        const { data, error } = await admin.auth.admin.inviteUserByEmail(normalized.email, {
          data: { full_name: normalized.fullName }, redirectTo,
        });
        if (error) throw error;
        authUser = data.user;
      }
      createdAuthUser = true;
    }
    if (!authUser) throw new Error("Unable to create authentication account.");

    const { data, error } = await supabase.rpc("billnivo_user_create_membership", {
      p_user_id: authUser.id,
      p_shop_id: normalized.shopId,
      p_branch_id: normalized.branchId,
      p_full_name: normalized.fullName,
      p_email: normalized.email,
      p_mobile: normalized.mobile || null,
      p_role: normalized.role,
      p_is_active: normalized.isActive,
    });
    if (error) throw error;
    createdMembershipId = String(data);

    const permissions = normalizeUserPermissions(normalized.permissions ?? permissionsForRole(normalized.role));
    if (permissions.length) {
      const payload = permissions.map((p) => ({ permission_key: p.key, enabled: p.enabled, can_view: p.canView, can_create: p.canCreate, can_update: p.canUpdate, can_delete: p.canDelete }));
      const { error: permissionError } = await supabase.rpc("billnivo_user_permissions_set", {
        p_staff_id: createdMembershipId,
        p_shop_id: normalized.shopId,
        p_permissions: payload,
      });
      if (permissionError) throw permissionError;
    }

    revalidatePath("/users");
    return { ok: true, message: "User added successfully", data: { id: createdMembershipId } };
  } catch (error) {
    if (createdMembershipId) {
      const { error: membershipCleanupError } = await supabase.from("shop_users").delete().eq("id", createdMembershipId).eq("shop_id", normalized.shopId);
      if (membershipCleanupError) console.warn("[Billnivo] Unable to rollback membership after user creation failure");
    }

    if (createdAuthUser && authUser) {
      try {
        const admin = createAdminClient();
        const { error: cleanupError } = await admin.auth.admin.deleteUser(authUser.id);
        if (cleanupError) console.warn("[Billnivo] Unable to rollback Auth user after membership failure");
      } catch {
        console.warn("[Billnivo] Auth rollback skipped because secure admin access is unavailable");
      }
    }

    const message = error instanceof Error ? error.message : String(error ?? "");
    if (/user not allowed|not allowed|service role|secure user administration/i.test(message)) {
      return {
        ok: false,
        message: "Secure user creation is not configured. Add SUPABASE_SERVICE_ROLE_KEY to the server environment, restart Billnivo, and try again.",
      };
    }

    return failure<{ id: string }>(error, "Unable to save user. Please try again.");
  }
}

export async function updateUserAction(id: string, input: UserFormInput): Promise<ActionResult> {
  const normalized: UserFormInput = {
    ...input,
    fullName: input.fullName.trim(), email: input.email.trim().toLowerCase(), mobile: input.mobile.trim(), branchId: input.branchId || null,
  };
  const fieldErrors = validateUserForm(normalized, false);
  if (Object.keys(fieldErrors).length) return { ok: false, message: "Please correct the highlighted fields.", fieldErrors };
  await requireUserPermissionForShop("update", normalized.shopId);

  const supabase = await createClient();
  const { data: target, error: targetError } = await supabase.from("shop_users").select("user_id").eq("id", id).eq("shop_id", normalized.shopId).maybeSingle();
  if (targetError || !target) return { ok: false, message: "User could not be found." };

  const { error } = await supabase.rpc("billnivo_user_update_membership", {
    p_staff_id: id, p_shop_id: normalized.shopId, p_branch_id: normalized.branchId,
    p_full_name: normalized.fullName, p_email: normalized.email, p_mobile: normalized.mobile || null,
    p_role: normalized.role, p_is_active: normalized.isActive,
  });
  if (error) return failure(error, "Unable to update user. Please try again.");

  try {
    const admin = createAdminClient();
    const { error: authError } = await admin.auth.admin.updateUserById(target.user_id, { email: normalized.email, user_metadata: { full_name: normalized.fullName } });
    if (authError) throw authError;
  } catch (error) {
    console.warn("[Billnivo] Auth profile update failed", error instanceof Error ? error.message : String(error ?? "Unknown error"));
    return { ok: false, message: "User membership was updated, but the Supabase Auth email could not be updated. Please retry." };
  }

  revalidatePath("/users"); revalidatePath(`/users/${id}`);
  return { ok: true, message: "User updated successfully" };
}

export async function saveUserPermissionsAction(id: string, shopId: string, permissions: UserPermissionValue[]): Promise<ActionResult> {
  await requireUserPermissionForShop("update", shopId);
  const normalized = normalizeUserPermissions(permissions);
  const payload = normalized.map((p) => ({ permission_key: p.key, enabled: p.enabled, can_view: p.canView, can_create: p.canCreate, can_update: p.canUpdate, can_delete: p.canDelete }));
  const supabase = await createClient();
  const { error } = await supabase.rpc("billnivo_user_permissions_set", { p_staff_id: id, p_shop_id: shopId, p_permissions: payload });
  if (error) return failure(error, "Unable to update permissions. Please try again.");
  revalidatePath(`/users/${id}`); revalidatePath(`/users/${id}/permissions`); revalidatePath("/users");
  return { ok: true, message: "Permissions updated successfully" };
}

export async function changeUserBranchAction(id: string, shopId: string, branchId: string | null): Promise<ActionResult> {
  await requireUserPermissionForShop("update", shopId);
  const supabase = await createClient();
  const { error } = await supabase.rpc("billnivo_user_change_branch", { p_staff_id: id, p_shop_id: shopId, p_branch_id: branchId });
  if (error) return failure(error, "Unable to update branch assignment.");
  revalidatePath("/users"); revalidatePath(`/users/${id}`);
  return { ok: true, message: "Branch assignment updated successfully" };
}

export async function setUserStatusAction(id: string, shopId: string, active: boolean): Promise<ActionResult> {
  await requireUserPermissionForShop("delete", shopId);
  const supabase = await createClient();
  const { error } = await supabase.rpc("billnivo_user_set_status", { p_staff_id: id, p_shop_id: shopId, p_active: active });
  if (error) return failure(error, active ? "Unable to activate user." : "Unable to deactivate user.");
  revalidatePath("/users"); revalidatePath(`/users/${id}`);
  return { ok: true, message: active ? "User activated successfully" : "User deactivated successfully" };
}

export async function sendUserPasswordResetAction(id: string, shopId: string): Promise<ActionResult> {
  await requireUserPermissionForShop("update", shopId);
  const supabase = await createClient();
  const { data: target, error: readError } = await supabase.from("shop_users").select("email").eq("id", id).eq("shop_id", shopId).is("deleted_at", null).maybeSingle();
  if (readError || !target?.email) return { ok: false, message: "User email could not be found." };
  const appUrl = process.env.NEXT_PUBLIC_APP_URL;
  const redirectTo = appUrl ? `${appUrl.replace(/\/$/, "")}/auth/callback?next=/reset-password` : undefined;
  const { error } = await supabase.auth.resetPasswordForEmail(target.email, { redirectTo });
  if (error) return failure(error, "Unable to send password reset instructions.");
  return { ok: true, message: "Password reset instructions sent successfully" };
}
```

==================================================
NEW FILE: supabase/migrations/20260813_runtime_rpc_permissions_hotfix.sql
==================================================

File: supabase/migrations/20260813_runtime_rpc_permissions_hotfix.sql

```sql
-- Billnivo Dashboard & Reports
-- Read-only reporting functions. No dashboard/report storage tables are created.

create index if not exists invoices_shop_branch_date_report_idx on public.invoices(shop_id, branch_id, invoice_date desc) where status = 'completed';
create index if not exists invoice_items_shop_invoice_product_report_idx on public.invoice_items(shop_id, invoice_id, product_id);
create index if not exists payments_shop_branch_date_report_idx on public.payments(shop_id, branch_id, payment_date desc) where status = 'completed';
create index if not exists purchases_shop_branch_date_report_idx on public.purchases(shop_id, branch_id, purchase_date desc) where status = 'completed';
create index if not exists expenses_shop_branch_date_report_idx on public.expenses(shop_id, branch_id, expense_date desc);
create index if not exists products_shop_stock_report_idx on public.products(shop_id, is_active, current_stock, minimum_stock);

create or replace function public.billnivo_dashboard_branches()
returns table(id uuid, name text, code text)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user uuid := auth.uid();
  v_shop uuid;
  v_branch uuid;
  v_role text;
begin
  if v_user is null then raise exception 'Authentication required'; end if;
  select su.shop_id, su.branch_id, su.role into v_shop, v_branch, v_role
  from public.shop_users su where su.user_id=v_user and su.is_active=true order by su.created_at limit 1;
  if v_shop is null then raise exception 'No active shop membership'; end if;
  if v_branch is not null then
    return query select b.id, b.name::text, b.code::text from public.branches b where b.id=v_branch and b.shop_id=v_shop and b.is_active=true;
  else
    return query select b.id, b.name::text, b.code::text from public.branches b where b.shop_id=v_shop and b.is_active=true order by b.is_main desc,b.name;
  end if;
end;$$;

create or replace function public.billnivo_dashboard_summary(p_branch_id uuid default null)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user uuid := auth.uid(); v_shop uuid; v_member_branch uuid; v_role text; v_branch uuid; v_shop_name text; v_branch_name text;
  v_today date := current_date; v_yesterday date := current_date-1;
  sales_today numeric:=0; sales_prev numeric:=0; profit_today numeric:=0; profit_prev numeric:=0; expense_today numeric:=0; expense_prev numeric:=0; inv_today bigint:=0; inv_prev bigint:=0;
  customer_due numeric:=0; supplier_due numeric:=0; stock_investment numeric:=0; total_products bigint:=0; low_count bigint:=0; out_count bigint:=0;
  sales_trend jsonb:='[]'; pay_break jsonb:='[]'; recent jsonb:='[]'; top_products jsonb:='[]'; low_products jsonb:='[]'; out_products jsonb:='[]'; alerts jsonb:='[]';
  cogs_today numeric:=0; cogs_prev numeric:=0;
begin
  if v_user is null then raise exception 'Authentication required'; end if;
  select su.shop_id,su.branch_id,su.role into v_shop,v_member_branch,v_role from public.shop_users su where su.user_id=v_user and su.is_active=true order by su.created_at limit 1;
  if v_shop is null then raise exception 'No active shop membership'; end if;
  if v_role not in ('owner','admin','manager','cashier','inventory','accountant') then raise exception 'Permission denied'; end if;
  v_branch := coalesce(v_member_branch,p_branch_id);
  if v_member_branch is not null and p_branch_id is not null and p_branch_id<>v_member_branch then raise exception 'Branch access denied'; end if;
  if v_branch is not null and not exists(select 1 from public.branches b where b.id=v_branch and b.shop_id=v_shop and b.is_active=true) then raise exception 'Invalid branch'; end if;
  select s.name into v_shop_name from public.shops s where s.id=v_shop;
  if v_branch is not null then select b.name into v_branch_name from public.branches b where b.id=v_branch; end if;

  select coalesce(sum(i.total_amount),0),count(*) into sales_today,inv_today from public.invoices i where i.shop_id=v_shop and i.status='completed' and i.payment_status<>'refunded' and i.invoice_date::date=v_today and (v_branch is null or i.branch_id=v_branch);
  select coalesce(sum(i.total_amount),0),count(*) into sales_prev,inv_prev from public.invoices i where i.shop_id=v_shop and i.status='completed' and i.payment_status<>'refunded' and i.invoice_date::date=v_yesterday and (v_branch is null or i.branch_id=v_branch);
  select coalesce(sum(e.amount),0) into expense_today from public.expenses e where e.shop_id=v_shop and e.expense_date=v_today and (v_branch is null or e.branch_id=v_branch);
  select coalesce(sum(e.amount),0) into expense_prev from public.expenses e where e.shop_id=v_shop and e.expense_date=v_yesterday and (v_branch is null or e.branch_id=v_branch);
  select coalesce(sum(ii.quantity*ii.cost_price),0) into cogs_today from public.invoice_items ii join public.invoices i on i.id=ii.invoice_id where ii.shop_id=v_shop and i.status='completed' and i.payment_status<>'refunded' and i.invoice_date::date=v_today and (v_branch is null or i.branch_id=v_branch);
  select coalesce(sum(ii.quantity*ii.cost_price),0) into cogs_prev from public.invoice_items ii join public.invoices i on i.id=ii.invoice_id where ii.shop_id=v_shop and i.status='completed' and i.payment_status<>'refunded' and i.invoice_date::date=v_yesterday and (v_branch is null or i.branch_id=v_branch);
  profit_today := sales_today-cogs_today-expense_today; profit_prev:=sales_prev-cogs_prev-expense_prev;

  select coalesce(sum(i.due_amount),0) into customer_due from public.invoices i where i.shop_id=v_shop and i.status='completed' and i.due_amount>0 and (v_branch is null or i.branch_id=v_branch);
  select coalesce(sum(p.due_amount),0) into supplier_due from public.purchases p where p.shop_id=v_shop and p.status='completed' and p.due_amount>0 and (v_branch is null or p.branch_id=v_branch);
  select coalesce(sum(pr.current_stock*pr.purchase_price),0),count(*),count(*) filter(where pr.track_stock and pr.current_stock>0 and pr.current_stock<=pr.minimum_stock),count(*) filter(where pr.track_stock and pr.current_stock<=0)
    into stock_investment,total_products,low_count,out_count from public.products pr where pr.shop_id=v_shop and pr.is_active=true;

  select coalesce(jsonb_agg(jsonb_build_object('date',x.d,'label',to_char(x.d,'DD Mon'),'sales',x.sales,'profit',x.profit) order by x.d),'[]'::jsonb) into sales_trend
  from (select d::date d,coalesce((select sum(i.total_amount) from public.invoices i where i.shop_id=v_shop and i.status='completed' and i.payment_status<>'refunded' and i.invoice_date::date=d and (v_branch is null or i.branch_id=v_branch)),0) sales,
    coalesce((select sum(i.total_amount) from public.invoices i where i.shop_id=v_shop and i.status='completed' and i.payment_status<>'refunded' and i.invoice_date::date=d and (v_branch is null or i.branch_id=v_branch)),0)
    -coalesce((select sum(ii.quantity*ii.cost_price) from public.invoice_items ii join public.invoices i on i.id=ii.invoice_id where ii.shop_id=v_shop and i.status='completed' and i.payment_status<>'refunded' and i.invoice_date::date=d and (v_branch is null or i.branch_id=v_branch)),0)
    -coalesce((select sum(e.amount) from public.expenses e where e.shop_id=v_shop and e.expense_date=d and (v_branch is null or e.branch_id=v_branch)),0) profit
    from generate_series(v_today-6,v_today,'1 day') d) x;

  with methods as (select p.payment_method method,sum(p.amount) amount from public.payments p where p.shop_id=v_shop and p.status='completed' and p.payment_method<>'credit' and p.payment_date::date=v_today and (v_branch is null or p.branch_id=v_branch) group by p.payment_method union all select 'credit',coalesce(sum(i.due_amount),0) from public.invoices i where i.shop_id=v_shop and i.status='completed' and i.payment_status<>'refunded' and i.invoice_date::date=v_today and (v_branch is null or i.branch_id=v_branch) having coalesce(sum(i.due_amount),0)>0), totals as(select coalesce(sum(amount),0) t from methods)
  select coalesce(jsonb_agg(jsonb_build_object('method',m.method,'amount',m.amount,'percentage',case when t.t=0 then 0 else round(m.amount*100/t.t,2) end) order by m.amount desc),'[]'::jsonb) into pay_break from methods m cross join totals t;

  select coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) into recent from (select i.id,i.invoice_number,coalesce(c.name,'Walk-in Customer') customer,i.total_amount amount,coalesce((select string_agg(distinct p.payment_method,', ') from public.payments p where p.invoice_id=i.id and p.status='completed'),'credit') payment_method,i.payment_status,i.invoice_date from public.invoices i left join public.customers c on c.id=i.customer_id where i.shop_id=v_shop and i.status='completed' and (v_branch is null or i.branch_id=v_branch) order by i.invoice_date desc limit 5) x;
  select coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) into top_products from (select ii.product_id id,ii.product_name name,max(ii.sku) sku,sum(ii.quantity) quantity,sum(ii.line_total) revenue from public.invoice_items ii join public.invoices i on i.id=ii.invoice_id where ii.shop_id=v_shop and i.status='completed' and i.payment_status<>'refunded' and i.invoice_date>=now()-interval '30 days' and (v_branch is null or i.branch_id=v_branch) group by ii.product_id,ii.product_name order by sum(ii.quantity) desc limit 5) x;
  select coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) into low_products from (select p.id,p.name,p.sku,p.current_stock stock,p.minimum_stock from public.products p where p.shop_id=v_shop and p.is_active=true and p.track_stock and p.current_stock>0 and p.current_stock<=p.minimum_stock order by p.current_stock asc limit 5) x;
  select coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) into out_products from (select p.id,p.name,p.sku,p.current_stock stock,p.minimum_stock from public.products p where p.shop_id=v_shop and p.is_active=true and p.track_stock and p.current_stock<=0 order by p.name limit 5) x;
  alerts:=jsonb_build_array(
    jsonb_build_object('type','low_stock','title','Low Stock Alert','detail',low_count||' products are low on stock.','count',low_count,'href','/inventory?status=low_stock'),
    jsonb_build_object('type','customer_due','title','Customer Payment Due','detail','Outstanding from customers','amount',customer_due,'href','/payments/dues?tab=customers'),
    jsonb_build_object('type','supplier_due','title','Supplier Payment Due','detail','Outstanding to suppliers','amount',supplier_due,'href','/payments/dues?tab=suppliers')
  );
  return jsonb_build_object('shop_name',v_shop_name,'branch_name',v_branch_name,'generated_at',now(),
    'today_sales',jsonb_build_object('value',sales_today,'previous',sales_prev,'change_percent',case when sales_prev=0 then null else round((sales_today-sales_prev)*100/sales_prev,2) end),
    'today_profit',jsonb_build_object('value',profit_today,'previous',profit_prev,'change_percent',case when profit_prev=0 then null else round((profit_today-profit_prev)*100/abs(profit_prev),2) end),
    'today_expenses',jsonb_build_object('value',expense_today,'previous',expense_prev,'change_percent',case when expense_prev=0 then null else round((expense_today-expense_prev)*100/expense_prev,2) end),
    'today_invoices',jsonb_build_object('value',inv_today,'previous',inv_prev,'change_percent',case when inv_prev=0 then null else round((inv_today-inv_prev)*100.0/inv_prev,2) end),
    'customer_due',customer_due,'supplier_due',supplier_due,'stock_investment',stock_investment,'total_products',total_products,'low_stock_count',low_count,'out_of_stock_count',out_count,
    'sales_trend',sales_trend,'payment_breakdown',pay_break,'recent_invoices',recent,'top_products',top_products,'low_stock_products',low_products,'out_of_stock_products',out_products,'alerts',alerts);
end;$$;

create or replace function public.billnivo_report_data(
  p_report_type text,
  p_start_date date,
  p_end_date date,
  p_branch_id uuid default null,
  p_search text default null,
  p_sort text default null,
  p_direction text default 'desc',
  p_page integer default 1,
  p_page_size integer default 10
) returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user uuid:=auth.uid();v_shop uuid;v_member_branch uuid;v_role text;v_branch uuid;v_branch_name text;
  v_type text:=lower(coalesce(p_report_type,'sales'));v_dir text:=case when lower(p_direction)='asc' then 'asc' else 'desc' end;v_sort text;v_limit int:=least(1000,greatest(10,coalesce(p_page_size,10)));v_offset int:=(greatest(1,coalesce(p_page,1))-1)*least(1000,greatest(10,coalesce(p_page_size,10)));
  q text;v_total bigint:=0;v_rows jsonb:='[]';v_columns jsonb:='[]';v_summary jsonb:='[]';v_title text:='Report';
  v_revenue numeric:=0; v_cogs numeric:=0; v_expenses numeric:=0; v_gross_profit numeric:=0; v_net_profit numeric:=0;
begin
  if v_user is null then raise exception 'Authentication required'; end if;
  if p_start_date is null or p_end_date is null or p_start_date>p_end_date then raise exception 'Invalid date range'; end if;
  select su.shop_id,su.branch_id,su.role into v_shop,v_member_branch,v_role from public.shop_users su where su.user_id=v_user and su.is_active=true order by su.created_at limit 1;
  if v_shop is null then raise exception 'No active shop membership'; end if;
  if v_role not in ('owner','admin','manager','accountant') then raise exception 'Permission denied'; end if;
  v_branch:=coalesce(v_member_branch,p_branch_id);
  if v_member_branch is not null and p_branch_id is not null and p_branch_id<>v_member_branch then raise exception 'Branch access denied'; end if;
  if v_branch is not null and not exists(select 1 from public.branches b where b.id=v_branch and b.shop_id=v_shop and b.is_active=true) then raise exception 'Invalid branch'; end if;
  if v_branch is not null then select name into v_branch_name from public.branches where id=v_branch; end if;

  if v_type='sales' then
    v_title:='Sales Report';v_columns:='[{"key":"invoice_number","label":"Invoice","kind":"text"},{"key":"invoice_date","label":"Date","kind":"date"},{"key":"customer","label":"Customer"},{"key":"payment","label":"Payment"},{"key":"amount","label":"Amount","kind":"money"},{"key":"due","label":"Due","kind":"money"},{"key":"status","label":"Status","kind":"status"}]';
    select jsonb_build_array(jsonb_build_object('key','sales','label','Total Sales','value',coalesce(sum(total_amount),0),'kind','money'),jsonb_build_object('key','profit','label','Gross Profit','value',coalesce(sum(total_amount),0)-coalesce((select sum(ii.quantity*ii.cost_price) from public.invoice_items ii join public.invoices x on x.id=ii.invoice_id where ii.shop_id=v_shop and x.status='completed' and x.payment_status<>'refunded' and x.invoice_date::date between p_start_date and p_end_date and (v_branch is null or x.branch_id=v_branch)),0),'kind','money'),jsonb_build_object('key','count','label','Total Invoices','value',count(*),'kind','number'),jsonb_build_object('key','aov','label','Avg. Order Value','value',case when count(*)=0 then 0 else sum(total_amount)/count(*) end,'kind','money')) into v_summary from public.invoices i where i.shop_id=v_shop and i.status='completed' and i.payment_status<>'refunded' and i.invoice_date::date between p_start_date and p_end_date and (v_branch is null or i.branch_id=v_branch);
    v_sort:=case p_sort when 'invoice_number' then 'invoice_number' when 'invoice_date' then 'invoice_date' when 'customer' then 'customer' when 'amount' then 'amount' when 'due' then 'due' else 'invoice_date' end;
    q:=format($Q$select coalesce(max(__total),0),coalesce(jsonb_agg(to_jsonb(t)-'__total'),'[]'::jsonb) from (select i.id,i.invoice_number,i.invoice_date,coalesce(c.name,'Walk-in Customer') customer,coalesce((select string_agg(distinct p.payment_method,', ') from public.payments p where p.invoice_id=i.id and p.status='completed'),'credit') payment,i.total_amount amount,i.due_amount due,i.payment_status status,count(*) over() __total from public.invoices i left join public.customers c on c.id=i.customer_id where i.shop_id=$1 and i.status='completed' and i.payment_status<>'refunded' and i.invoice_date::date between $2 and $3 and ($4 is null or i.branch_id=$4) and ($5 is null or i.invoice_number ilike '%%'||$5||'%%' or c.name ilike '%%'||$5||'%%') order by %I %s limit $6 offset $7)t$Q$,v_sort,v_dir);
  elsif v_type='purchases' then
    v_title:='Purchase Report';v_columns:='[{"key":"purchase_number","label":"Purchase"},{"key":"purchase_date","label":"Date","kind":"date"},{"key":"supplier","label":"Supplier"},{"key":"amount","label":"Amount","kind":"money"},{"key":"paid","label":"Paid","kind":"money"},{"key":"due","label":"Due","kind":"money"},{"key":"status","label":"Status","kind":"status"}]';
    select jsonb_build_array(jsonb_build_object('key','purchases','label','Total Purchases','value',coalesce(sum(total_amount),0),'kind','money'),jsonb_build_object('key','paid','label','Paid','value',coalesce(sum(paid_amount),0),'kind','money'),jsonb_build_object('key','due','label','Supplier Due','value',coalesce(sum(due_amount),0),'kind','money'),jsonb_build_object('key','count','label','Purchases','value',count(*),'kind','number')) into v_summary from public.purchases p where p.shop_id=v_shop and p.status='completed' and p.purchase_date between p_start_date and p_end_date and (v_branch is null or p.branch_id=v_branch);
    v_sort:=case p_sort when 'purchase_number' then 'purchase_number' when 'purchase_date' then 'purchase_date' when 'supplier' then 'supplier' when 'amount' then 'amount' when 'due' then 'due' else 'purchase_date' end;
    q:=format($Q$select coalesce(max(__total),0),coalesce(jsonb_agg(to_jsonb(t)-'__total'),'[]'::jsonb) from (select p.id,p.purchase_number,p.purchase_date,s.name supplier,p.total_amount amount,p.paid_amount paid,p.due_amount due,p.payment_status status,count(*) over() __total from public.purchases p join public.suppliers s on s.id=p.supplier_id where p.shop_id=$1 and p.status='completed' and p.purchase_date between $2 and $3 and ($4 is null or p.branch_id=$4) and ($5 is null or p.purchase_number ilike '%%'||$5||'%%' or p.supplier_invoice_number ilike '%%'||$5||'%%' or s.name ilike '%%'||$5||'%%') order by %I %s limit $6 offset $7)t$Q$,v_sort,v_dir);
  elsif v_type in ('inventory','stock_investment') then
    v_title:=case when v_type='inventory' then 'Inventory Report' else 'Stock Investment Report' end;v_columns:='[{"key":"name","label":"Product"},{"key":"sku","label":"SKU"},{"key":"stock","label":"Current Stock","kind":"number"},{"key":"minimum","label":"Minimum","kind":"number"},{"key":"purchase_price","label":"Purchase Cost","kind":"money"},{"key":"selling_price","label":"Selling Price","kind":"money"},{"key":"investment","label":"Investment","kind":"money"},{"key":"status","label":"Status","kind":"status"}]';
    select jsonb_build_array(jsonb_build_object('key','products','label','Total Products','value',count(*),'kind','number'),jsonb_build_object('key','units','label','Stock Units','value',coalesce(sum(current_stock),0),'kind','number'),jsonb_build_object('key','investment','label','Stock Investment','value',coalesce(sum(current_stock*purchase_price),0),'kind','money'),jsonb_build_object('key','low','label','Low / Out Stock','value',count(*) filter(where track_stock and current_stock<=minimum_stock),'kind','number')) into v_summary from public.products where shop_id=v_shop and is_active=true;
    v_sort:=case p_sort when 'name' then 'name' when 'sku' then 'sku' when 'stock' then 'stock' when 'purchase_price' then 'purchase_price' when 'selling_price' then 'selling_price' when 'investment' then 'investment' else case when v_type='stock_investment' then 'investment' else 'name' end end;
    q:=format($Q$select coalesce(max(__total),0),coalesce(jsonb_agg(to_jsonb(t)-'__total'),'[]'::jsonb) from (select p.id,p.name,p.sku,p.current_stock stock,p.minimum_stock minimum,p.purchase_price,p.selling_price,p.current_stock*p.purchase_price investment,case when not p.track_stock then 'Not Tracked' when p.current_stock<=0 then 'Out of Stock' when p.current_stock<=p.minimum_stock then 'Low Stock' else 'In Stock' end status,count(*) over() __total from public.products p where p.shop_id=$1 and p.is_active=true and ($5 is null or p.name ilike '%%'||$5||'%%' or p.sku ilike '%%'||$5||'%%' or p.barcode ilike '%%'||$5||'%%') order by %I %s limit $6 offset $7)t$Q$,v_sort,v_dir);
  elsif v_type='product_sales' then
    v_title:='Product-wise Sales Report';v_columns:='[{"key":"product","label":"Product"},{"key":"sku","label":"SKU"},{"key":"units","label":"Units Sold","kind":"number"},{"key":"revenue","label":"Revenue","kind":"money"},{"key":"profit","label":"Profit","kind":"money"},{"key":"margin","label":"Margin","kind":"number"}]';
    select jsonb_build_array(jsonb_build_object('key','revenue','label','Product Revenue','value',coalesce(sum(i.total_amount),0),'kind','money'),jsonb_build_object('key','units','label','Units Sold','value',coalesce((select sum(ii.quantity) from public.invoice_items ii join public.invoices x on x.id=ii.invoice_id where ii.shop_id=v_shop and x.status='completed' and x.payment_status<>'refunded' and x.invoice_date::date between p_start_date and p_end_date and (v_branch is null or x.branch_id=v_branch)),0),'kind','number')) into v_summary from public.invoices i where i.shop_id=v_shop and i.status='completed' and i.payment_status<>'refunded' and i.invoice_date::date between p_start_date and p_end_date and (v_branch is null or i.branch_id=v_branch);
    v_sort:=case p_sort when 'product' then 'product' when 'sku' then 'sku' when 'units' then 'units' when 'revenue' then 'revenue' when 'profit' then 'profit' when 'margin' then 'margin' else 'revenue' end;
    q:=format($Q$select coalesce(max(__total),0),coalesce(jsonb_agg(to_jsonb(t)-'__total'),'[]'::jsonb) from (select min(ii.product_id::text) id,ii.product_name product,max(ii.sku) sku,sum(ii.quantity) units,sum(ii.line_total-ii.tax_amount) revenue,sum((ii.line_total-ii.tax_amount)-(ii.quantity*ii.cost_price)) profit,case when sum(ii.line_total-ii.tax_amount)=0 then 0 else round(sum((ii.line_total-ii.tax_amount)-(ii.quantity*ii.cost_price))*100/sum(ii.line_total-ii.tax_amount),2) end margin,count(*) over() __total from public.invoice_items ii join public.invoices i on i.id=ii.invoice_id where ii.shop_id=$1 and i.status='completed' and i.payment_status<>'refunded' and i.invoice_date::date between $2 and $3 and ($4 is null or i.branch_id=$4) and ($5 is null or ii.product_name ilike '%%'||$5||'%%' or ii.sku ilike '%%'||$5||'%%') group by ii.product_id,ii.product_name order by %I %s limit $6 offset $7)t$Q$,v_sort,v_dir);
  elsif v_type='customer_sales' then
    v_title:='Customer-wise Sales Report';v_columns:='[{"key":"customer","label":"Customer"},{"key":"mobile","label":"Mobile"},{"key":"invoices","label":"Invoices","kind":"number"},{"key":"sales","label":"Sales","kind":"money"},{"key":"paid","label":"Paid","kind":"money"},{"key":"due","label":"Due","kind":"money"}]';
    v_summary:=jsonb_build_array();v_sort:=case p_sort when 'customer' then 'customer' when 'invoices' then 'invoices' when 'sales' then 'sales' when 'paid' then 'paid' when 'due' then 'due' else 'sales' end;
    q:=format($Q$select coalesce(max(__total),0),coalesce(jsonb_agg(to_jsonb(t)-'__total'),'[]'::jsonb) from (select coalesce(c.id::text,'walk-in') id,coalesce(c.name,'Walk-in Customer') customer,c.mobile,count(i.id) invoices,sum(i.total_amount) sales,sum(i.paid_amount) paid,sum(i.due_amount) due,count(*) over() __total from public.invoices i left join public.customers c on c.id=i.customer_id where i.shop_id=$1 and i.status='completed' and i.payment_status<>'refunded' and i.invoice_date::date between $2 and $3 and ($4 is null or i.branch_id=$4) and ($5 is null or coalesce(c.name,'Walk-in Customer') ilike '%%'||$5||'%%' or c.mobile ilike '%%'||$5||'%%') group by c.id,c.name,c.mobile order by %I %s limit $6 offset $7)t$Q$,v_sort,v_dir);
  elsif v_type='payment_modes' then
    v_title:='Payment Mode Report';v_columns:='[{"key":"method","label":"Payment Mode"},{"key":"transactions","label":"Transactions","kind":"number"},{"key":"amount","label":"Amount","kind":"money"},{"key":"share","label":"Share %","kind":"number"}]';
    v_summary:=jsonb_build_array();v_sort:=case p_sort when 'method' then 'method' when 'transactions' then 'transactions' when 'amount' then 'amount' when 'share' then 'share' else 'amount' end;
    q:=format($Q$select coalesce(max(__total),0),coalesce(jsonb_agg(to_jsonb(t)-'__total'),'[]'::jsonb) from (select p.payment_method method,count(*) transactions,sum(p.amount) amount,round(sum(p.amount)*100/nullif(sum(sum(p.amount)) over(),0),2) share,count(*) over() __total from public.payments p where p.shop_id=$1 and p.status='completed' and p.payment_date::date between $2 and $3 and ($4 is null or p.branch_id=$4) and ($5 is null or p.payment_method ilike '%%'||$5||'%%' or p.payment_number ilike '%%'||$5||'%%') group by p.payment_method order by %I %s limit $6 offset $7)t$Q$,v_sort,v_dir);
  elsif v_type='expenses' then
    v_title:='Expense Report';v_columns:='[{"key":"date","label":"Date","kind":"date"},{"key":"title","label":"Expense"},{"key":"category","label":"Category"},{"key":"method","label":"Payment Mode"},{"key":"amount","label":"Amount","kind":"money"}]';
    select jsonb_build_array(jsonb_build_object('key','expenses','label','Total Expenses','value',coalesce(sum(amount),0),'kind','money'),jsonb_build_object('key','count','label','Expense Count','value',count(*),'kind','number')) into v_summary from public.expenses e where e.shop_id=v_shop and e.expense_date between p_start_date and p_end_date and (v_branch is null or e.branch_id=v_branch);
    v_sort:=case p_sort when 'date' then 'date' when 'title' then 'title' when 'category' then 'category' when 'method' then 'method' when 'amount' then 'amount' else 'date' end;
    q:=format($Q$select coalesce(max(__total),0),coalesce(jsonb_agg(to_jsonb(t)-'__total'),'[]'::jsonb) from (select e.id,e.expense_date date,e.title,coalesce(ec.name,'Uncategorized') category,e.payment_method method,e.amount,count(*) over() __total from public.expenses e left join public.expense_categories ec on ec.id=e.category_id where e.shop_id=$1 and e.expense_date between $2 and $3 and ($4 is null or e.branch_id=$4) and ($5 is null or e.title ilike '%%'||$5||'%%' or ec.name ilike '%%'||$5||'%%') order by %I %s limit $6 offset $7)t$Q$,v_sort,v_dir);
  elsif v_type='customer_due' then
    v_title:='Customer Due Report';v_columns:='[{"key":"customer","label":"Customer"},{"key":"mobile","label":"Mobile"},{"key":"invoices","label":"Invoices","kind":"number"},{"key":"total","label":"Invoice Total","kind":"money"},{"key":"paid","label":"Paid","kind":"money"},{"key":"due","label":"Outstanding","kind":"money"}]';
    v_summary:=jsonb_build_array();v_sort:=case p_sort when 'customer' then 'customer' when 'invoices' then 'invoices' when 'total' then 'total' when 'paid' then 'paid' when 'due' then 'due' else 'due' end;
    q:=format($Q$select coalesce(max(__total),0),coalesce(jsonb_agg(to_jsonb(t)-'__total'),'[]'::jsonb) from (select c.id,c.name customer,c.mobile,count(i.id) invoices,sum(i.total_amount) total,sum(i.paid_amount) paid,sum(i.due_amount) due,count(*) over() __total from public.customers c join public.invoices i on i.customer_id=c.id and i.shop_id=c.shop_id where c.shop_id=$1 and i.status='completed' and i.due_amount>0 and i.invoice_date::date between $2 and $3 and ($4 is null or i.branch_id=$4) and ($5 is null or c.name ilike '%%'||$5||'%%' or c.mobile ilike '%%'||$5||'%%') group by c.id,c.name,c.mobile order by %I %s limit $6 offset $7)t$Q$,v_sort,v_dir);
  elsif v_type='supplier_due' then
    v_title:='Supplier Due Report';v_columns:='[{"key":"supplier","label":"Supplier"},{"key":"mobile","label":"Mobile"},{"key":"purchases","label":"Purchases","kind":"number"},{"key":"total","label":"Purchase Total","kind":"money"},{"key":"paid","label":"Paid","kind":"money"},{"key":"due","label":"Outstanding","kind":"money"}]';
    v_summary:=jsonb_build_array();v_sort:=case p_sort when 'supplier' then 'supplier' when 'purchases' then 'purchases' when 'total' then 'total' when 'paid' then 'paid' when 'due' then 'due' else 'due' end;
    q:=format($Q$select coalesce(max(__total),0),coalesce(jsonb_agg(to_jsonb(t)-'__total'),'[]'::jsonb) from (select s.id,s.name supplier,s.mobile,count(p.id) purchases,sum(p.total_amount) total,sum(p.paid_amount) paid,sum(p.due_amount) due,count(*) over() __total from public.suppliers s join public.purchases p on p.supplier_id=s.id and p.shop_id=s.shop_id where s.shop_id=$1 and p.status='completed' and p.due_amount>0 and p.purchase_date between $2 and $3 and ($4 is null or p.branch_id=$4) and ($5 is null or s.name ilike '%%'||$5||'%%' or s.mobile ilike '%%'||$5||'%%') group by s.id,s.name,s.mobile order by %I %s limit $6 offset $7)t$Q$,v_sort,v_dir);
  elsif v_type='profit_loss' then
    v_title:='Profit & Loss Report';v_columns:='[{"key":"metric","label":"Metric"},{"key":"amount","label":"Amount","kind":"money"}]';
    select coalesce(sum(i.subtotal-i.item_discount-i.invoice_discount+i.round_off),0) into v_revenue from public.invoices i where i.shop_id=v_shop and i.status='completed' and i.payment_status<>'refunded' and i.invoice_date::date between p_start_date and p_end_date and (v_branch is null or i.branch_id=v_branch);
    select coalesce(sum(ii.quantity*ii.cost_price),0) into v_cogs from public.invoice_items ii join public.invoices i on i.id=ii.invoice_id where ii.shop_id=v_shop and i.status='completed' and i.payment_status<>'refunded' and i.invoice_date::date between p_start_date and p_end_date and (v_branch is null or i.branch_id=v_branch);
    select coalesce(sum(e.amount),0) into v_expenses from public.expenses e where e.shop_id=v_shop and e.expense_date between p_start_date and p_end_date and (v_branch is null or e.branch_id=v_branch);
    v_gross_profit:=v_revenue-v_cogs; v_net_profit:=v_gross_profit-v_expenses;
    v_summary:=jsonb_build_array(jsonb_build_object('key','revenue','label','Revenue','value',v_revenue,'kind','money'),jsonb_build_object('key','gross_profit','label','Gross Profit','value',v_gross_profit,'kind','money'),jsonb_build_object('key','expenses','label','Expenses','value',v_expenses,'kind','money'),jsonb_build_object('key','net_profit','label','Net Profit','value',v_net_profit,'kind','money'));
    v_rows:=jsonb_build_array(jsonb_build_object('metric','Revenue','amount',v_revenue),jsonb_build_object('metric','Cost of Goods Sold','amount',v_cogs),jsonb_build_object('metric','Gross Profit','amount',v_gross_profit),jsonb_build_object('metric','Expenses','amount',v_expenses),jsonb_build_object('metric','Net Profit','amount',v_net_profit)); v_total:=5;
    return jsonb_build_object('type',v_type,'title',v_title,'start_date',p_start_date,'end_date',p_end_date,'branch_name',v_branch_name,'columns',v_columns,'summary',v_summary,'rows',v_rows,'total',v_total,'generated_at',now());
  else raise exception 'Unsupported report type';
  end if;

  execute q into v_total,v_rows using v_shop,p_start_date,p_end_date,v_branch,nullif(trim(coalesce(p_search,'')),''),v_limit,v_offset;
  return jsonb_build_object('type',v_type,'title',v_title,'start_date',p_start_date,'end_date',p_end_date,'branch_name',v_branch_name,'columns',v_columns,'summary',v_summary,'rows',v_rows,'total',v_total,'generated_at',now());
end;$$;


create or replace function public.billnivo_report_insights(p_start_date date,p_end_date date,p_branch_id uuid default null)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare v_user uuid:=auth.uid();v_shop uuid;v_member_branch uuid;v_role text;v_branch uuid;v_trend jsonb:='[]';v_pay jsonb:='[]';begin
 if v_user is null then raise exception 'Authentication required'; end if;
 select su.shop_id,su.branch_id,su.role into v_shop,v_member_branch,v_role from public.shop_users su where su.user_id=v_user and su.is_active=true order by su.created_at limit 1;
 if v_shop is null or v_role not in ('owner','admin','manager','accountant') then raise exception 'Permission denied'; end if;
 v_branch:=coalesce(v_member_branch,p_branch_id);
 if v_member_branch is not null and p_branch_id is not null and p_branch_id<>v_member_branch then raise exception 'Branch access denied'; end if;
 select coalesce(jsonb_agg(jsonb_build_object('date',x.d,'label',to_char(x.d,'DD Mon'),'sales',x.sales,'profit',x.profit) order by x.d),'[]'::jsonb) into v_trend from (select d::date d,coalesce(sum(i.total_amount),0) sales,coalesce(sum(i.total_amount),0)-coalesce((select sum(ii.quantity*ii.cost_price) from public.invoice_items ii join public.invoices ix on ix.id=ii.invoice_id where ii.shop_id=v_shop and ix.status='completed' and ix.payment_status<>'refunded' and ix.invoice_date::date=d and (v_branch is null or ix.branch_id=v_branch)),0)-coalesce((select sum(e.amount) from public.expenses e where e.shop_id=v_shop and e.expense_date=d and (v_branch is null or e.branch_id=v_branch)),0) profit from generate_series(p_start_date,p_end_date,'1 day') d left join public.invoices i on i.shop_id=v_shop and i.status='completed' and i.payment_status<>'refunded' and i.invoice_date::date=d and (v_branch is null or i.branch_id=v_branch) group by d) x;
 with m as(select p.payment_method method,sum(p.amount) amount from public.payments p where p.shop_id=v_shop and p.status='completed' and p.payment_method<>'credit' and p.payment_date::date between p_start_date and p_end_date and (v_branch is null or p.branch_id=v_branch) group by p.payment_method union all select 'credit',coalesce(sum(i.due_amount),0) from public.invoices i where i.shop_id=v_shop and i.status='completed' and i.payment_status<>'refunded' and i.invoice_date::date between p_start_date and p_end_date and (v_branch is null or i.branch_id=v_branch) having coalesce(sum(i.due_amount),0)>0),t as(select coalesce(sum(amount),0) total from m) select coalesce(jsonb_agg(jsonb_build_object('method',m.method,'amount',m.amount,'percentage',case when t.total=0 then 0 else round(m.amount*100/t.total,2) end) order by m.amount desc),'[]'::jsonb) into v_pay from m cross join t;
 return jsonb_build_object('trend',v_trend,'payment_breakdown',v_pay);
end;$$;

revoke all on function public.billnivo_dashboard_branches() from public;
revoke all on function public.billnivo_dashboard_summary(uuid) from public;
revoke all on function public.billnivo_report_data(text,date,date,uuid,text,text,text,integer,integer) from public;
revoke all on function public.billnivo_report_insights(date,date,uuid) from public;
grant execute on function public.billnivo_dashboard_branches() to authenticated;
grant execute on function public.billnivo_dashboard_summary(uuid) to authenticated;
grant execute on function public.billnivo_report_data(text,date,date,uuid,text,text,text,integer,integer) to authenticated;
grant execute on function public.billnivo_report_insights(date,date,uuid) to authenticated;

-- RLS remains the database boundary for direct table access. Create only missing policies.
alter table public.invoices enable row level security;
alter table public.invoice_items enable row level security;
alter table public.payments enable row level security;
alter table public.purchases enable row level security;
alter table public.purchase_items enable row level security;
alter table public.products enable row level security;
alter table public.expenses enable row level security;
alter table public.expense_categories enable row level security;
alter table public.customers enable row level security;
alter table public.suppliers enable row level security;
alter table public.branches enable row level security;

do $$ declare t text; begin
  foreach t in array array['invoices','invoice_items','payments','purchases','purchase_items','products','expenses','expense_categories','customers','suppliers','branches'] loop
    if not exists(select 1 from pg_policies where schemaname='public' and tablename=t and policyname='billnivo_tenant_select') then
      execute format('create policy billnivo_tenant_select on public.%I for select to authenticated using (exists (select 1 from public.shop_users su where su.user_id=auth.uid() and su.is_active=true and su.shop_id=%I.shop_id))',t,t);
    end if;
  end loop;
end $$;
-- Runtime repair for Product Management.
-- Recreates the stats RPC and adds an atomic tenant-safe category save RPC.

create or replace function public.billnivo_product_stats()
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_shop_id uuid;
begin
  select su.shop_id into v_shop_id from public.shop_users su where su.user_id=auth.uid() and su.is_active=true order by su.created_at asc limit 1;
  if v_shop_id is null then raise exception 'No active shop access'; end if;
  return (select jsonb_build_object(
    'total_products', count(*) filter (where p.is_active),
    'inventory_value', coalesce(sum(p.purchase_price*p.current_stock) filter (where p.is_active),0),
    'low_stock', count(*) filter (where p.is_active and p.track_stock and p.current_stock>0 and p.current_stock<=p.minimum_stock),
    'out_of_stock', count(*) filter (where p.is_active and p.track_stock and p.current_stock<=0)
  ) from public.products p where p.shop_id=v_shop_id);
end; $$;

revoke all on function public.billnivo_product_stats() from public;
grant execute on function public.billnivo_product_stats() to authenticated;

create or replace function public.billnivo_save_category(p_category_id uuid, p_name text, p_description text default null, p_is_active boolean default true)
returns uuid language plpgsql security definer set search_path = public, pg_temp as $$
declare v_shop_id uuid; v_role text; v_id uuid;
begin
  select su.shop_id,su.role into v_shop_id,v_role from public.shop_users su where su.user_id=auth.uid() and su.is_active=true order by su.created_at asc limit 1;
  if v_shop_id is null then raise exception 'No active shop access'; end if;
  if v_role not in ('owner','admin','manager','inventory') then raise exception 'Permission denied'; end if;
  if nullif(btrim(p_name),'') is null then raise exception 'Category name is required'; end if;
  if p_category_id is null then
    insert into public.categories(shop_id,name,description,is_active) values(v_shop_id,btrim(p_name),nullif(btrim(coalesce(p_description,'')),''),coalesce(p_is_active,true)) returning id into v_id;
  else
    update public.categories set name=btrim(p_name),description=nullif(btrim(coalesce(p_description,'')),''),is_active=coalesce(p_is_active,true),updated_at=now() where id=p_category_id and shop_id=v_shop_id returning id into v_id;
    if v_id is null then raise exception 'Category not found'; end if;
  end if;
  return v_id;
exception when unique_violation then raise exception 'Category already exists';
end; $$;

revoke all on function public.billnivo_save_category(uuid,text,text,boolean) from public;
grant execute on function public.billnivo_save_category(uuid,text,text,boolean) to authenticated;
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

## Expected result after applying this patch

- Dashboard, Reports, Profit & Loss and Products no longer expose raw Server Runtime Error screens for handled data failures.
- Users see a modern Billnivo card explaining what happened and how to retry.
- Supabase diagnostics are still available in the server console, but handled failures use a compact warning string instead of a Next.js `console.error` overlay.
- Add User again displays the complete 16-module permission matrix with Access/View/Create/Update/Delete.
- Selected permissions are persisted immediately after the `shop_users` membership is created.
- Role defaults remain available and can be customized before creating the user.
- Invalid/missing Supabase Admin credentials return a safe user-facing message instead of `AuthApiError: User not allowed`.
- Branch Details no longer crashes because of the undefined `permission` variable.
- The combined Supabase migration re-applies the Dashboard/Reports, Product and Profit & Loss RPC definitions currently expected by this project.

## Verification

After creating the files and applying the Supabase migration, restart the Next.js server and test Dashboard, Reports, Profit & Loss, Products, Add User, Manage Permissions and Branch Details with Owner/Admin plus one non-admin user.
