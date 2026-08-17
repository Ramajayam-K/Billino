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
