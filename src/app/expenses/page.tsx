import Link from "next/link";
import { Download, SlidersHorizontal } from "lucide-react";
import { Card } from "@/components/ui/primitives";
import { ExpenseActions } from "@/components/expenses/expense-actions";
import { ExpenseBreakdown } from "@/components/expenses/expense-breakdown";
import { ExpenseFilters } from "@/components/expenses/expense-filters";
import { ExpensePageFrame } from "@/components/expenses/expense-ui";
import { ExpensePagination } from "@/components/expenses/expense-pagination";
import { ExpenseStatsCards } from "@/components/expenses/expense-stats";
import { ExpenseTable } from "@/components/expenses/expense-table";
import { getExpenseCategories, getExpenseList, getExpenseStats } from "@/services/expenses/queries";
import type { ExpenseListFilters, ExpensePaymentMethod, ExpensePeriod } from "@/types/expense";

export default async function ExpensesPage({searchParams}:{searchParams:Promise<{query?:string;category?:string;method?:ExpensePaymentMethod;period?:ExpensePeriod;from?:string;to?:string;page?:string}>}){
 const p=await searchParams; const period=p.period??"month"; const filters: ExpenseListFilters={query:p.query,categoryId:p.category,paymentMethod:p.method??"all",period,dateFrom:p.from,dateTo:p.to,page:Number(p.page??1),pageSize:10}; const [categories,list,stats]=await Promise.all([getExpenseCategories(),getExpenseList(filters),getExpenseStats(filters)]);
 const exportParams=new URLSearchParams(); Object.entries(p).forEach(([k,v])=>{if(v)exportParams.set(k,v)});
 return <ExpensePageFrame><div className="mb-4 flex flex-col gap-3 md:flex-row md:items-end md:justify-between"><div><div className="mb-2 text-[10px] text-slate-400">Home <span className="mx-1">›</span> Expenses</div><h1 className="text-xl font-semibold">Expenses</h1><p className="mt-1 text-[11px] text-slate-400">Track and manage business expenses.</p></div><div className="flex flex-wrap gap-2"><Link href={`/expenses/export?${exportParams.toString()}`} className="inline-flex h-8 items-center gap-2 rounded-md border border-slate-200 bg-white px-3 text-xs dark:border-slate-700 dark:bg-slate-900"><Download className="size-3.5"/>Export</Link><ExpenseActions categories={categories}/></div></div><div className="mb-3 flex gap-2"><Link href="/expenses?period=today" className={`rounded-md border px-4 py-2 text-xs ${period==="today"?"border-indigo-500 bg-indigo-50 text-indigo-600 dark:bg-indigo-500/10":"border-slate-200 dark:border-slate-700"}`}>Today</Link><Link href="/expenses?period=month" className={`rounded-md border px-4 py-2 text-xs ${period==="month"?"border-indigo-500 bg-indigo-50 text-indigo-600 dark:bg-indigo-500/10":"border-slate-200 dark:border-slate-700"}`}>This Month</Link><span className={`rounded-md border px-4 py-2 text-xs ${period==="custom"?"border-indigo-500 bg-indigo-50 text-indigo-600 dark:bg-indigo-500/10":"border-slate-200 dark:border-slate-700"}`}><SlidersHorizontal className="mr-1 inline size-3"/>Custom Range</span></div><ExpenseStatsCards stats={stats}/><ExpenseBreakdown items={stats.breakdown} total={stats.period_total}/><Card className="mt-3 overflow-hidden shadow-sm"><ExpenseFilters categories={categories}/><ExpenseTable expenses={list.expenses} categories={categories}/><ExpensePagination page={list.page} totalPages={list.totalPages} count={list.count} pageSize={list.pageSize}/></Card></ExpensePageFrame>
}
