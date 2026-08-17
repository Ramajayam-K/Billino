"use client";
import { useEffect, useState } from "react";
import { Search } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Input, Select } from "@/components/ui/primitives";
import type { DueTab } from "@/types/dues";

export function DueFilters({ tab }: { tab: DueTab }) {
  const router = useRouter(); const pathname = usePathname(); const params = useSearchParams();
  const [query, setQuery] = useState(params.get("query") ?? "");
  function update(key: string, value: string) { const next = new URLSearchParams(params.toString()); value ? next.set(key, value) : next.delete(key); next.delete("page"); router.push(`${pathname}?${next.toString()}`); }
  useEffect(() => { const id = window.setTimeout(() => { if (query !== (params.get("query") ?? "")) update("query", query); }, 350); return () => window.clearTimeout(id); // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query]);
  return <div className="grid gap-2 border-b border-slate-200 p-3 dark:border-slate-800 md:grid-cols-[minmax(220px,1fr)_180px_170px_170px]">
    <div className="relative"><Search className="absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-slate-400"/><Input className="pl-9" value={query} onChange={(e)=>setQuery(e.target.value)} placeholder={tab === "customers" ? "Search customer / mobile / email" : "Search supplier / mobile / email"}/></div>
    <Select value={params.get("status") ?? "all"} onChange={(e)=>update("status", e.target.value === "all" ? "" : e.target.value)}><option value="all">All Status</option><option value="overdue">Overdue</option><option value="due_soon">Due Soon</option><option value="partial">Partially Paid</option><option value="due">Due</option></Select>
    <Input type="date" value={params.get("from") ?? ""} onChange={(e)=>update("from",e.target.value)} aria-label="Due date from" />
    <Input type="date" value={params.get("to") ?? ""} onChange={(e)=>update("to",e.target.value)} aria-label="Due date to" />
  </div>;
}
