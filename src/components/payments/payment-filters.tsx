"use client";
import { useEffect, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Filter, Search } from "lucide-react";
import { Input, Select } from "@/components/ui/primitives";

export function PaymentFilters({ cashiers }: { cashiers: Array<{ user_id: string; full_name: string }> }) {
  const router = useRouter(); const pathname = usePathname(); const params = useSearchParams();
  const [query, setQuery] = useState(params.get("query") ?? "");
  function setParam(key: string, value: string) { const next = new URLSearchParams(params.toString()); if (value) next.set(key, value); else next.delete(key); next.delete("page"); router.replace(`${pathname}?${next.toString()}`); }
  useEffect(() => { const id = setTimeout(() => setParam("query", query.trim()), 350); return () => clearTimeout(id); // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query]);
  return <div className="grid gap-2 border-b border-slate-200 p-3 dark:border-slate-800 md:grid-cols-[minmax(240px,1fr)_140px_150px_150px_150px_160px_auto]">
    <div className="relative"><Search className="absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-slate-400" /><Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search invoice, payment ID or customer..." className="pl-9" /></div>
    <Select value={params.get("status") ?? "all"} onChange={(e) => setParam("status", e.target.value === "all" ? "" : e.target.value)}><option value="all">All Status</option><option value="paid">Paid</option><option value="partial">Partial</option><option value="pending">Pending</option><option value="failed">Failed</option><option value="refunded">Refunded</option></Select>
    <Select value={params.get("method") ?? "all"} onChange={(e) => setParam("method", e.target.value === "all" ? "" : e.target.value)}><option value="all">Payment Mode</option><option value="cash">Cash</option><option value="upi">UPI</option><option value="card">Card</option><option value="bank">Bank Transfer</option><option value="credit">Credit</option></Select>
    <Input type="date" value={params.get("from") ?? ""} onChange={(e) => setParam("from", e.target.value)} aria-label="From date" />
    <Input type="date" value={params.get("to") ?? ""} onChange={(e) => setParam("to", e.target.value)} aria-label="To date" />
    <Select value={params.get("cashier") ?? ""} onChange={(e) => setParam("cashier", e.target.value)}><option value="">All Cashiers</option>{cashiers.map((c) => <option key={c.user_id} value={c.user_id}>{c.full_name}</option>)}</Select>
    <button type="button" onClick={() => router.replace(pathname)} className="inline-flex h-9 items-center justify-center gap-2 rounded-md border border-slate-200 px-3 text-xs dark:border-slate-700"><Filter className="size-3.5" /> Clear</button>
  </div>;
}
