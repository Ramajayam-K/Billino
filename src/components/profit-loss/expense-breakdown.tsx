import type { ExpenseBreakdownItem } from "@/types/profit-loss";
import { Money, PLCard } from "./profit-loss-ui";

export function ExpenseBreakdown({ items, total }: { items: ExpenseBreakdownItem[]; total: number }) {
  const stops: string[] = [];
  let cursor = 0;
  const palette = ["#6366f1", "#8b5cf6", "#f59e0b", "#14b8a6", "#ef4444", "#0ea5e9", "#a855f7", "#64748b"];
  items.forEach((item, i) => { const next = cursor + item.percentage; stops.push(`${palette[i % palette.length]} ${cursor}% ${next}%`); cursor = next; });
  return <PLCard className="p-4"><h3 className="text-xs font-semibold">Expense Breakdown</h3><div className="mt-4 flex flex-col gap-4 sm:flex-row sm:items-center"><div className="relative mx-auto size-32 shrink-0 rounded-full" style={{ background: items.length ? `conic-gradient(${stops.join(",")})` : "#e2e8f0" }}><div className="absolute inset-5 grid place-items-center rounded-full bg-white text-center dark:bg-slate-900"><div><p className="text-sm font-semibold"><Money value={total} /></p><p className="text-[8px] text-slate-400">Expenses</p></div></div></div><div className="grid flex-1 gap-2 sm:grid-cols-2">{items.slice(0, 8).map((item, i) => <div key={`${item.categoryId}-${item.category}`} className="flex items-center justify-between gap-2 text-[10px]"><span className="flex min-w-0 items-center gap-2"><span className="size-2 shrink-0 rounded-full" style={{ background: palette[i % palette.length] }} /><span className="truncate">{item.category}</span></span><span className="shrink-0 text-slate-500">{item.percentage.toFixed(1)}% · <Money value={item.amount} /></span></div>)}</div></div></PLCard>;
}
