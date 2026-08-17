"use client";

import { Search, SlidersHorizontal } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { Input, Select } from "@/components/ui/primitives";
import type { ShopFilterOptions } from "@/types/shop";

export function ShopFilters({ options }: { options: ShopFilterOptions }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [query, setQuery] = useState(params.get("q") ?? "");

  function setParam(key: string, value: string) {
    const next = new URLSearchParams(params.toString());
    if (!value || value === "all") next.delete(key); else next.set(key, value);
    next.delete("page");
    router.push(`${pathname}?${next.toString()}`);
  }

  return (
    <div className="grid gap-2 rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900/70 lg:grid-cols-[minmax(240px,1fr)_180px_140px_160px_170px]">
      <form onSubmit={(event) => { event.preventDefault(); setParam("q", query.trim()); }} className="relative">
        <Search className="absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-slate-400" />
        <Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search shop, owner, mobile, email or GST..." className="pl-9" />
      </form>
      <Select value={params.get("businessType") ?? "all"} onChange={(event) => setParam("businessType", event.target.value)}><option value="all">Business Type: All</option>{options.businessTypes.map((value) => <option key={value} value={value}>{value}</option>)}</Select>
      <Select value={params.get("status") ?? "all"} onChange={(event) => setParam("status", event.target.value)}><option value="all">Status: All</option><option value="active">Active</option><option value="inactive">Inactive</option><option value="suspended">Suspended</option></Select>
      <Select value={params.get("city") ?? "all"} onChange={(event) => setParam("city", event.target.value)}><option value="all">City: All</option>{options.cities.map((value) => <option key={value} value={value}>{value}</option>)}</Select>
      <Select value={params.get("sort") ?? "created_desc"} onChange={(event) => setParam("sort", event.target.value)} aria-label="Sort shops"><option value="created_desc">Newest first</option><option value="created_asc">Oldest first</option><option value="name_asc">Name A-Z</option><option value="name_desc">Name Z-A</option><option value="city_asc">City A-Z</option></Select>
      <div className="hidden items-center gap-1 text-[10px] text-slate-400 lg:col-span-5 lg:flex"><SlidersHorizontal className="size-3" />Filters use database queries and reset pagination automatically.</div>
    </div>
  );
}
