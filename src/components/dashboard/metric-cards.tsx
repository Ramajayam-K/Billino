import { CircleDollarSign, FileText, HandCoins, Package, ShoppingCart, TrendingUp, TriangleAlert, Users } from "lucide-react";
import type { DashboardData } from "@/types/dashboard-reports";
import { DashboardCard, Money } from "./dashboard-ui";

const items = [
  ["Today's Sales", "todaySales", ShoppingCart, "emerald"], ["Today's Profit", "todayProfit", TrendingUp, "emerald"], ["Today's Expenses", "todayExpenses", HandCoins, "rose"], ["Invoices Today", "todayInvoices", FileText, "indigo"],
] as const;

export function DashboardMetricCards({ data }: { data: DashboardData }) {
  return <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
    {items.map(([label,key,Icon,tone]) => { const m=data[key]; const money=key!=="todayInvoices"; return <DashboardCard key={key} className="p-4"><div className="flex items-start gap-3"><div className={`grid size-9 place-items-center rounded-full ${tone==="emerald"?"bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-400":tone==="rose"?"bg-rose-50 text-rose-600 dark:bg-rose-500/10 dark:text-rose-400":"bg-indigo-50 text-indigo-600 dark:bg-indigo-500/10 dark:text-indigo-400"}`}><Icon className="size-4"/></div><div className="min-w-0"><p className="text-[10px] text-slate-400">{label}</p><p className="mt-1 text-lg font-semibold">{money?<Money value={m.value}/>:Math.round(m.value).toLocaleString("en-IN")}</p>{m.changePercent!=null&&<p className={`mt-1 text-[9px] ${m.changePercent>=0?"text-emerald-500":"text-rose-500"}`}>{m.changePercent>=0?"▲":"▼"} {Math.abs(m.changePercent).toFixed(1)}% vs yesterday</p>}</div></div></DashboardCard>; })}
    <DashboardCard className="p-4"><div className="flex gap-3"><Users className="mt-1 size-4 text-violet-500"/><div><p className="text-[10px] text-slate-400">Customer Due</p><p className="mt-1 text-lg font-semibold"><Money value={data.customerDue}/></p></div></div></DashboardCard>
    <DashboardCard className="p-4"><div className="flex gap-3"><CircleDollarSign className="mt-1 size-4 text-rose-500"/><div><p className="text-[10px] text-slate-400">Supplier Due</p><p className="mt-1 text-lg font-semibold"><Money value={data.supplierDue}/></p></div></div></DashboardCard>
    <DashboardCard className="p-4"><div className="flex gap-3"><Package className="mt-1 size-4 text-sky-500"/><div><p className="text-[10px] text-slate-400">Stock Investment</p><p className="mt-1 text-lg font-semibold"><Money value={data.stockInvestment}/></p><p className="mt-1 text-[9px] text-slate-400">{data.totalProducts.toLocaleString("en-IN")} products</p></div></div></DashboardCard>
    <DashboardCard className="p-4"><div className="flex gap-3"><TriangleAlert className="mt-1 size-4 text-amber-500"/><div><p className="text-[10px] text-slate-400">Low Stock</p><p className="mt-1 text-lg font-semibold">{data.lowStockCount}</p><p className="mt-1 text-[9px] text-slate-400">{data.outOfStockCount} out of stock</p></div></div></DashboardCard>
  </div>;
}
