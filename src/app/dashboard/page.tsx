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
