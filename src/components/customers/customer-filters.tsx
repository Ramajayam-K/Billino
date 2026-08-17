"use client";

import { Filter, Search } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Select } from "@/components/ui/primitives";

export function CustomerFilters() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [query, setQuery] = useState(params.get("query") ?? "");

  useEffect(() => {
    const handle = window.setTimeout(() => {
      const next = new URLSearchParams(params.toString());
      const cleaned = query.trim();
      if (cleaned) next.set("query", cleaned); else next.delete("query");
      next.delete("page");
      if (next.toString() !== params.toString()) router.replace(`${pathname}?${next.toString()}`, { scroll: false });
    }, 350);
    return () => window.clearTimeout(handle);
  }, [query, params, pathname, router]);

  function setParam(key: string, value: string) {
    const next = new URLSearchParams(params.toString());
    if (!value || value === "all") next.delete(key); else next.set(key, value);
    next.delete("page");
    router.replace(`${pathname}?${next.toString()}`, { scroll: false });
  }

  return (
    <div className="flex flex-col gap-2 md:flex-row md:items-center">
      <div className="relative min-w-0 flex-1 md:max-w-[320px]">
        <Search className="absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-slate-400" />
        <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Name / Mobile / Email" className="h-9 w-full rounded-md border border-slate-200 bg-white pl-9 pr-3 text-xs outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/10 dark:border-slate-700 dark:bg-slate-950/60" />
      </div>
      <div className="flex items-center gap-2">
        <Filter className="size-3.5 text-slate-400" />
        <Select value={params.get("status") ?? "all"} onChange={(event) => setParam("status", event.target.value)} className="w-[150px] text-xs">
          <option value="all">All Customers</option>
          <option value="active">Active</option>
          <option value="inactive">Inactive</option>
          <option value="with_due">With Outstanding</option>
        </Select>
        <Select value={params.get("sort") ?? "name_asc"} onChange={(event) => setParam("sort", event.target.value)} className="w-[170px] text-xs">
          <option value="name_asc">Name A–Z</option>
          <option value="newest">Newest first</option>
          <option value="outstanding_desc">Highest outstanding</option>
          <option value="last_purchase_desc">Recent purchase</option>
        </Select>
      </div>
    </div>
  );
}
