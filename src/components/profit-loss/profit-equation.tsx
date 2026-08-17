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
