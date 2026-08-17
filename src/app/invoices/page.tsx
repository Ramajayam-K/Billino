import { ReceiptText } from "lucide-react";
import { Card } from "@/components/ui/primitives";
import { InvoiceFilters } from "@/components/invoices/invoice-filters";
import { InvoicePagination } from "@/components/invoices/invoice-pagination";
import { InvoiceTable } from "@/components/invoices/invoice-table";
import { getInvoiceList } from "@/services/invoices/queries";
import type { InvoicePaymentStatus, InvoiceStatus } from "@/types/invoice-delivery";

export default async function InvoicesPage({ searchParams }: { searchParams: Promise<{ query?:string;paymentStatus?:InvoicePaymentStatus;status?:InvoiceStatus;from?:string;to?:string;page?:string }> }) {
  const p=await searchParams;
  const list=await getInvoiceList({query:p.query,paymentStatus:p.paymentStatus??"all",status:p.status??"all",dateFrom:p.from,dateTo:p.to,page:Number(p.page??1),pageSize:20});
  return <div className="min-h-[calc(100vh-3.5rem)] bg-slate-50 p-3 dark:bg-[#071521] sm:p-4 md:p-5"><div className="mx-auto max-w-[1500px]"><div className="mb-4 flex items-end justify-between gap-3"><div><div className="mb-2 text-[10px] text-slate-400">Home <span className="mx-1">›</span> Invoices</div><h1 className="flex items-center gap-2 text-xl font-semibold"><ReceiptText className="size-5 text-indigo-500"/>Invoices</h1><p className="mt-1 text-[11px] text-slate-400">View, print, download and securely share customer invoices.</p></div></div><Card className="overflow-hidden shadow-sm"><InvoiceFilters/><InvoiceTable invoices={list.invoices}/><InvoicePagination page={list.page} pageSize={list.pageSize} count={list.count} totalPages={list.totalPages} params={p}/></Card></div></div>;
}
