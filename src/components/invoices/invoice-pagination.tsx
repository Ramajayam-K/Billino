import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";

export function InvoicePagination({ page, pageSize, count, totalPages, params }: { page:number; pageSize:number; count:number; totalPages:number; params:Record<string,string|undefined> }) {
  function href(nextPage:number){const q=new URLSearchParams();Object.entries(params).forEach(([k,v])=>{if(v && k!=="page")q.set(k,v)});q.set("page",String(nextPage));return `/invoices?${q.toString()}`;}
  const first=count===0?0:(page-1)*pageSize+1;const last=Math.min(count,page*pageSize);
  return <div className="flex flex-col gap-2 border-t border-slate-200 px-3 py-2 text-[10px] text-slate-400 dark:border-slate-800 sm:flex-row sm:items-center sm:justify-between"><span>Showing {first} to {last} of {count} invoices</span><div className="flex items-center gap-1"><Link aria-disabled={page<=1} href={page<=1?href(1):href(page-1)} className="inline-flex size-7 items-center justify-center rounded border border-slate-200 bg-white aria-disabled:pointer-events-none aria-disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900"><ChevronLeft className="size-3.5"/></Link><span className="min-w-20 text-center">Page {page} of {totalPages}</span><Link aria-disabled={page>=totalPages} href={page>=totalPages?href(totalPages):href(page+1)} className="inline-flex size-7 items-center justify-center rounded border border-slate-200 bg-white aria-disabled:pointer-events-none aria-disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900"><ChevronRight className="size-3.5"/></Link></div></div>;
}
