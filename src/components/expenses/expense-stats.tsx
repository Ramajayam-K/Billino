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
