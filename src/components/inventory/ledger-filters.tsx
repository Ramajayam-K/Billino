"use client";

import { Search, X } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Input, Select } from "@/components/ui/primitives";

export function LedgerFilters() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [query, setQuery] = useState(params.get("query") ?? "");

  function setParam(key: string, value: string) {
    const next = new URLSearchParams(params.toString());
    if (value && value !== "all") next.set(key, value);
    else next.delete(key);
    next.delete("page");
    router.replace(`${pathname}?${next.toString()}`);
  }

  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (query !== (params.get("query") ?? "")) setParam("query", query.trim());
    }, 350);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query]);

  return (
    <div className="flex flex-col gap-2 border-b border-slate-200 p-3 sm:flex-row dark:border-slate-800">
      <div className="relative flex-1 sm:max-w-sm">
        <Search className="absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-slate-400" />
        <Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search product, SKU or reference" className="pl-9 text-[11px]" />
      </div>
      <Select value={params.get("type") ?? "all"} onChange={(event) => setParam("type", event.target.value)} className="text-[11px] sm:max-w-[190px]">
        <option value="all">All Transactions</option>
        <option value="opening">Opening Stock</option>
        <option value="purchase">Purchase</option>
        <option value="sale">Sale</option>
        <option value="sales_return">Sales Return</option>
        <option value="purchase_return">Purchase Return</option>
        <option value="adjustment_in">Adjustment In</option>
        <option value="adjustment_out">Adjustment Out</option>
        <option value="damaged">Damaged</option>
        <option value="lost">Lost</option>
        <option value="expired">Expired</option>
        <option value="transfer_in">Transfer In</option>
        <option value="transfer_out">Transfer Out</option>
      </Select>
      <button type="button" onClick={() => router.replace(pathname)} className="inline-flex h-9 items-center justify-center gap-1.5 rounded-md border border-slate-200 px-3 text-[11px] dark:border-slate-700"><X className="size-3.5" /> Clear</button>
    </div>
  );
}
