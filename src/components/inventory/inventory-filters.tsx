"use client";

import { Filter, Search, X } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Input, Select } from "@/components/ui/primitives";
import type { InventoryFilterOptions } from "@/types/inventory";

export function InventoryFilters({ options }: { options: InventoryFilterOptions }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [query, setQuery] = useState(searchParams.get("query") ?? "");

  function setParam(key: string, value: string) {
    const params = new URLSearchParams(searchParams.toString());
    if (value && value !== "all") params.set(key, value);
    else params.delete(key);
    params.delete("page");
    router.replace(`${pathname}?${params.toString()}`);
  }

  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (query !== (searchParams.get("query") ?? "")) setParam("query", query.trim());
    }, 350);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query]);

  const hasFilters = ["query", "category", "supplier", "status", "sort"].some((key) => searchParams.has(key));

  return (
    <div className="flex flex-col gap-2 border-b border-slate-200 p-3 dark:border-slate-800 lg:flex-row lg:items-center">
      <div className="relative min-w-0 flex-1 lg:max-w-[280px]">
        <Search className="absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-slate-400" />
        <Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search product / SKU / barcode" className="pl-9 text-[11px]" />
      </div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:flex lg:flex-1">
        <Select value={searchParams.get("category") ?? "all"} onChange={(event) => setParam("category", event.target.value)} className="text-[11px] lg:max-w-[180px]">
          <option value="all">All Categories</option>
          {options.categories.map((option) => <option key={option.id} value={option.id}>{option.name}</option>)}
        </Select>
        <Select value={searchParams.get("status") ?? "all"} onChange={(event) => setParam("status", event.target.value)} className="text-[11px] lg:max-w-[165px]">
          <option value="all">All Stock Status</option>
          <option value="in_stock">In Stock</option>
          <option value="low_stock">Low Stock</option>
          <option value="out_of_stock">Out of Stock</option>
        </Select>
        <Select value={searchParams.get("supplier") ?? "all"} onChange={(event) => setParam("supplier", event.target.value)} className="text-[11px] lg:max-w-[180px]">
          <option value="all">All Suppliers</option>
          {options.suppliers.map((option) => <option key={option.id} value={option.id}>{option.name}</option>)}
        </Select>
        <Select value={searchParams.get("sort") ?? "name_asc"} onChange={(event) => setParam("sort", event.target.value)} className="text-[11px] lg:max-w-[170px]">
          <option value="name_asc">Name A–Z</option>
          <option value="name_desc">Name Z–A</option>
          <option value="stock_desc">Stock High–Low</option>
          <option value="stock_asc">Stock Low–High</option>
          <option value="investment_desc">Investment High–Low</option>
          <option value="updated_desc">Recently Updated</option>
        </Select>
      </div>
      <button type="button" onClick={() => router.replace(pathname)} disabled={!hasFilters} className="inline-flex h-9 items-center justify-center gap-1.5 rounded-md border border-slate-200 px-3 text-[11px] text-slate-600 disabled:opacity-40 dark:border-slate-700 dark:text-slate-300">
        {hasFilters ? <X className="size-3.5" /> : <Filter className="size-3.5" />} Clear
      </button>
    </div>
  );
}
