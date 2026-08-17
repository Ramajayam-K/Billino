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
