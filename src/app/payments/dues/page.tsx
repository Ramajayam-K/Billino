import Link from "next/link";
import { Download, Plus } from "lucide-react";
import { Card } from "@/components/ui/primitives";
import { DueSummaryCards } from "@/components/dues/summary-cards";
import { DueFilters } from "@/components/dues/due-filters";
import { DuePagination } from "@/components/dues/pagination";
import { CustomerDueActions, SupplierDueActions } from "@/components/dues/due-actions";
import { getCustomerDueList, getDueStats, getSupplierDueList } from "@/services/dues/queries";
import type { CustomerDueRow, DueStatus, DueTab, SupplierDueRow } from "@/types/dues";

export default async function DuesPage({searchParams}:{searchParams:Promise<{tab?:DueTab;query?:string;status?:DueStatus;from?:string;to?:string;page?:string}>}){
 const p=await searchParams; const tab:DueTab=p.tab==="suppliers"?"suppliers":"customers"; const filters={query:p.query,status:p.status??"all",dateFrom:p.from,dateTo:p.to,page:Number(p.page??1),pageSize:20};
 const [stats,list]=await Promise.all([getDueStats(),tab==="customers"?getCustomerDueList(filters):getSupplierDueList(filters)]);
 const params:Record<string,string|undefined>={tab,query:p.query,status:p.status,from:p.from,to:p.to,page:p.page};
 return <div className="min-h-[calc(100vh-3.5rem)] bg-slate-50 p-3 dark:bg-[#071521] sm:p-4 md:p-5"><div className="mx-auto max-w-[1500px]"><div className="mb-4 flex flex-col gap-3 md:flex-row md:items-end md:justify-between"><div><div className="mb-2 text-[10px] text-slate-400">Home <span className="mx-1">›</span> Receivables & Payables</div><h1 className="text-xl font-semibold">Receivables & Payables</h1><p className="mt-1 text-[11px] text-slate-400">Track money due from customers and payable to suppliers.</p></div><div className="flex gap-2"><Link href={`/payments/dues/export?${new URLSearchParams(Object.entries(params).filter(([,v])=>Boolean(v)) as [string,string][]).toString()}`} className="inline-flex h-8 items-center gap-2 rounded-md border border-slate-200 bg-white px-3 text-xs dark:border-slate-700 dark:bg-slate-900"><Download className="size-3.5"/>Export</Link><Link href="/payments" className="inline-flex h-8 items-center gap-2 rounded-md bg-gradient-to-r from-indigo-600 to-violet-600 px-3 text-xs font-medium text-white"><Plus className="size-3.5"/>Receive Payment</Link></div></div>
 <div className="mb-3 flex gap-5 border-b border-slate-200 text-xs dark:border-slate-800"><Tab active={tab==="customers"} href="/payments/dues?tab=customers">Customer Receivables</Tab><Tab active={tab==="suppliers"} href="/payments/dues?tab=suppliers">Supplier Payables</Tab></div>
 <DueSummaryCards stats={stats}/><Card className="mt-3 overflow-hidden shadow-sm"><DueFilters tab={tab}/>{tab==="customers"?<CustomerDueActions rows={list.rows as CustomerDueRow[]}/>:<SupplierDueActions rows={list.rows as SupplierDueRow[]}/>}<DuePagination page={list.page} totalPages={list.totalPages} count={list.count} pageSize={list.pageSize} params={params}/></Card></div></div>;
}
function Tab({active,href,children}:{active:boolean;href:string;children:React.ReactNode}){return <Link href={href} className={`border-b-2 px-2 py-2 font-medium ${active?"border-indigo-600 text-indigo-600":"border-transparent text-slate-500"}`}>{children}</Link>}
