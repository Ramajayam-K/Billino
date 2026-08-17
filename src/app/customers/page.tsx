import { CircleDollarSign, Download, Plus, UserCheck, UserPlus, UsersRound } from "lucide-react";
import Link from "next/link";
import { Card } from "@/components/ui/primitives";
import { CustomerFilters } from "@/components/customers/customer-filters";
import { CustomerFormDrawer } from "@/components/customers/customer-form-drawer";
import { CustomerPagination } from "@/components/customers/customer-pagination";
import { CustomerTable } from "@/components/customers/customer-table";
import { formatMoney } from "@/lib/format";
import { getCustomer, getCustomerList, getCustomerStats } from "@/services/customers/queries";
import type { CustomerSort, CustomerStatusFilter } from "@/types/customer";

interface Props {
  searchParams: Promise<{ query?: string; status?: string; sort?: string; page?: string; pageSize?: string; drawer?: string; edit?: string }>;
}

export default async function CustomersPage({ searchParams }: Props) {
  const params = await searchParams;
  const page = Number(params.page || 1);
  const pageSize = Number(params.pageSize || 20);
  const [list, stats, editCustomer] = await Promise.all([
    getCustomerList({ query: params.query, status: (params.status ?? "all") as CustomerStatusFilter, sort: (params.sort ?? "name_asc") as CustomerSort, page, pageSize }),
    getCustomerStats(),
    params.edit ? getCustomer(params.edit) : Promise.resolve(null),
  ]);

  const cards = [
    { label: "Total Customers", value: stats.total_customers.toLocaleString("en-IN"), note: "All time", icon: UsersRound, tone: "text-indigo-600 bg-indigo-50 dark:bg-indigo-500/10 dark:text-indigo-400" },
    { label: "Active Customers", value: stats.active_customers.toLocaleString("en-IN"), note: "Currently active", icon: UserCheck, tone: "text-emerald-600 bg-emerald-50 dark:bg-emerald-500/10 dark:text-emerald-400" },
    { label: "Total Receivable", value: formatMoney(stats.total_receivable), note: "From all customers", icon: CircleDollarSign, tone: "text-orange-600 bg-orange-50 dark:bg-orange-500/10 dark:text-orange-400" },
    { label: "New Customers This Month", value: stats.new_this_month.toLocaleString("en-IN"), note: "Joined this month", icon: UserPlus, tone: "text-rose-600 bg-rose-50 dark:bg-rose-500/10 dark:text-rose-400" },
  ];

  return (
    <div className="mx-auto w-full max-w-[1540px] px-4 py-5 sm:px-6 lg:px-7">
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between"><div><div className="mb-2 text-[10px] text-slate-400">Home <span className="mx-1">›</span> Customers</div><h1 className="text-lg font-semibold tracking-tight">Customers</h1><p className="mt-0.5 text-[10px] text-slate-500">Manage customers, balances and purchase history.</p></div><Link href="/customers?drawer=add" className="inline-flex h-9 items-center justify-center gap-2 rounded-md bg-gradient-to-r from-indigo-600 to-violet-600 px-4 text-xs font-medium text-white shadow-sm"><Plus className="size-3.5" />Add Customer</Link></div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{cards.map(({ label, value, note, icon: Icon, tone }) => <Card key={label} className="flex min-h-[88px] items-center gap-3 p-4"><span className={`grid size-9 place-items-center rounded-full ${tone}`}><Icon className="size-4" /></span><div><p className="text-[10px] text-slate-500">{label}</p><p className="mt-0.5 text-base font-semibold">{value}</p><p className="text-[9px] text-slate-400">{note}</p></div></Card>)}</div>
      <Card className="mt-4 overflow-visible"><div className="flex flex-col gap-3 border-b border-slate-200 p-3 md:flex-row md:items-center md:justify-between dark:border-slate-800"><CustomerFilters /><a href={`/customers/export?${new URLSearchParams(Object.entries(params).filter(([key, value]) => Boolean(value) && ["query", "status", "sort"].includes(key)) as [string, string][]).toString()}`} className="inline-flex h-9 items-center justify-center gap-2 rounded-md border border-slate-200 px-3 text-[10px] font-medium text-slate-600 dark:border-slate-700 dark:text-slate-300"><Download className="size-3.5" />Export</a></div><CustomerTable customers={list.customers} /><CustomerPagination page={list.page} totalPages={list.totalPages} count={list.count} pageSize={list.pageSize} params={params} /></Card>
      <CustomerFormDrawer open={params.drawer === "add" || Boolean(params.edit)} customer={editCustomer} />
    </div>
  );
}
