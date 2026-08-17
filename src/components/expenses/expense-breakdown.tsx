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
