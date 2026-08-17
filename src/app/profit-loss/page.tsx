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
