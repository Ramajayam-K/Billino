"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Search, X } from "lucide-react";
import { Button, Input, Select } from "@/components/ui/primitives";
import type { ExpenseCategory } from "@/types/expense";

export function ExpenseFilters({ categories }: { categories: ExpenseCategory[] }) {
  const router = useRouter(); const pathname = usePathname(); const params = useSearchParams();
  const [query, setQuery] = useState(params.get("query") ?? "");
  function update(key: string, value: string) { const next = new URLSearchParams(params.toString()); if (value) next.set(key, value); else next.delete(key); next.delete("page"); router.push(`${pathname}?${next.toString()}`); }
  useEffect(()=>{ const t=setTimeout(()=>{ if(query !== (params.get("query")??"")) update("query",query); },350); return ()=>clearTimeout(t); },[query]);
  function updateDate(key: "from"|"to", value: string) { const next = new URLSearchParams(params.toString()); if (value) next.set(key,value); else next.delete(key); next.set("period","custom"); next.delete("page"); router.push(`${pathname}?${next.toString()}`); }
  return <div className="flex flex-col gap-2 border-b border-slate-200 p-3 dark:border-slate-800 xl:flex-row"><div className="relative flex-1"><Search className="absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-slate-400"/><Input value={query} onChange={(e)=>setQuery(e.target.value)} placeholder="Search expenses..." className="pl-9"/></div><Select value={params.get("category")??""} onChange={(e)=>update("category",e.target.value)} className="md:w-44"><option value="">All Categories</option>{categories.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</Select><Select value={params.get("method")??""} onChange={(e)=>update("method",e.target.value)} className="md:w-44"><option value="">All Payment Modes</option><option value="cash">Cash</option><option value="upi">UPI</option><option value="card">Card</option><option value="bank">Bank Transfer</option><option value="wallet">Wallet</option><option value="other">Other</option></Select><Input type="date" value={params.get("from")??""} onChange={(e)=>updateDate("from",e.target.value)} aria-label="Expense date from" className="md:w-40"/><Input type="date" value={params.get("to")??""} onChange={(e)=>updateDate("to",e.target.value)} aria-label="Expense date to" className="md:w-40"/><Button variant="secondary" size="sm" onClick={()=>router.push(pathname)}><X className="size-3.5"/>Clear Filters</Button></div>;
}
