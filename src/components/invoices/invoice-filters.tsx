"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Filter, Search, X } from "lucide-react";
import { Input, Select } from "@/components/ui/primitives";

export function InvoiceFilters() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [query, setQuery] = useState(params.get("query") ?? "");

  function update(key: string, value: string) {
    const next = new URLSearchParams(params.toString());
    if (value && value !== "all") next.set(key, value); else next.delete(key);
    next.delete("page");
    router.replace(`${pathname}?${next.toString()}`);
  }

  useEffect(() => {
    const handle = window.setTimeout(() => update("query", query.trim()), 350);
    return () => window.clearTimeout(handle);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query]);

  const hasFilters = ["query", "paymentStatus", "status", "from", "to"].some((key) => params.has(key));

  return <div className="flex flex-col gap-2 border-b border-slate-200 p-3 dark:border-slate-800 lg:flex-row lg:items-center">
    <div className="relative min-w-0 flex-1 lg:max-w-md"><Search className="absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-slate-400"/><Input value={query} onChange={(event)=>setQuery(event.target.value)} placeholder="Search invoice number, customer or mobile" className="pl-9"/></div>
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:flex lg:flex-1">
      <Select value={params.get("paymentStatus") ?? "all"} onChange={(e)=>update("paymentStatus",e.target.value)} className="lg:w-36"><option value="all">Payment Status</option><option value="paid">Paid</option><option value="partial">Partial</option><option value="unpaid">Unpaid</option><option value="refunded">Refunded</option></Select>
      <Select value={params.get("status") ?? "all"} onChange={(e)=>update("status",e.target.value)} className="lg:w-32"><option value="all">Invoice Status</option><option value="completed">Completed</option><option value="held">Held</option><option value="draft">Draft</option><option value="cancelled">Cancelled</option></Select>
      <Input type="date" value={params.get("from") ?? ""} onChange={(e)=>update("from",e.target.value)} aria-label="From date" className="lg:w-36"/>
      <Input type="date" value={params.get("to") ?? ""} onChange={(e)=>update("to",e.target.value)} aria-label="To date" className="lg:w-36"/>
    </div>
    <div className="flex items-center gap-2 text-[10px] text-slate-400"><Filter className="size-3.5"/>Filters{hasFilters && <button type="button" onClick={()=>router.replace(pathname)} className="inline-flex items-center gap-1 rounded px-2 py-1 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-500/10"><X className="size-3"/>Clear</button>}</div>
  </div>;
}
