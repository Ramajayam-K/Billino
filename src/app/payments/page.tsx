import { Download, Landmark, Printer } from "lucide-react";
import Link from "next/link";
import { PaymentFilters } from "@/components/payments/payment-filters";
import { PaymentPagination } from "@/components/payments/payment-pagination";
import { PaymentStatsCards } from "@/components/payments/payment-stats";
import { PaymentTable } from "@/components/payments/payment-table";
import { PaymentsClientActions } from "@/components/payments/payments-client-actions";
import { Card } from "@/components/ui/primitives";
import { getPaymentCashiers, getPaymentList, getPaymentStats } from "@/services/payments/queries";
import type { PaymentDisplayStatus, PaymentMethod } from "@/types/payment";

export default async function PaymentsPage({searchParams}:{searchParams:Promise<{query?:string;status?:PaymentDisplayStatus;method?:PaymentMethod;from?:string;to?:string;cashier?:string;page?:string}>}){
 const p=await searchParams;
 const [list,stats,cashiers]=await Promise.all([
  getPaymentList({query:p.query,status:p.status??"all",method:p.method??"all",dateFrom:p.from,dateTo:p.to,cashierId:p.cashier,page:Number(p.page??1),pageSize:20}),
  getPaymentStats(),
  getPaymentCashiers(),
 ]);
 return <div className="min-h-[calc(100vh-3.5rem)] bg-slate-50 p-3 dark:bg-[#071521] sm:p-4 md:p-5"><div className="mx-auto max-w-[1500px]"><div className="mb-4 flex flex-col gap-3 md:flex-row md:items-end md:justify-between"><div><div className="mb-2 text-[10px] text-slate-400">Home <span className="mx-1">›</span> Payments</div><h1 className="text-xl font-semibold">Payments</h1><p className="mt-1 text-[11px] text-slate-400">Track received payments, pending dues and payment history.</p></div><div className="flex flex-wrap gap-2"><Link href="/payments/dues" className="inline-flex h-8 items-center gap-2 rounded-md border border-slate-200 bg-white px-3 text-xs dark:border-slate-700 dark:bg-slate-900"><Landmark className="size-3.5"/>Receivables & Payables</Link><Link href={`/payments/export?${new URLSearchParams(Object.entries(p).filter(([,v])=>Boolean(v)) as [string,string][]).toString()}`} className="inline-flex h-8 items-center gap-2 rounded-md border border-slate-200 bg-white px-3 text-xs dark:border-slate-700 dark:bg-slate-900"><Download className="size-3.5"/>Export</Link><Link href="/payments/print" target="_blank" className="inline-flex h-8 items-center gap-2 rounded-md border border-slate-200 bg-white px-3 text-xs dark:border-slate-700 dark:bg-slate-900"><Printer className="size-3.5"/>Print Receipts</Link><PaymentsClientActions/></div></div><PaymentStatsCards stats={stats}/><Card className="mt-3 overflow-hidden shadow-sm"><PaymentFilters cashiers={cashiers}/><PaymentTable payments={list.payments}/><PaymentPagination page={list.page} pageSize={list.pageSize} count={list.count} totalPages={list.totalPages} params={p}/></Card></div></div>
}
