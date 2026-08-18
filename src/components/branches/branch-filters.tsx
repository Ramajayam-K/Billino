"use client";

import { Search } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Input, Select } from "@/components/ui/primitives";
import type { BranchShopOption } from "@/types/branch";

function setParam(params: URLSearchParams, key: string, value: string) {
  if (!value || value === "all") params.delete(key);
  else params.set(key, value);
  params.delete("page");
}

export function BranchFilters({ shops }: { shops: BranchShopOption[] }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const update = (key: string, value: string) => {
    const params = new URLSearchParams(searchParams.toString());
    setParam(params, key, value);
    const query = params.toString();
    router.push(query ? `${pathname}?${query}` : pathname);
  };

  return (
    <div className="grid min-w-0 gap-2 rounded-xl border border-slate-200 bg-white p-3 shadow-sm dark:border-slate-800 dark:bg-[#0b1c29] sm:grid-cols-2 xl:grid-cols-[minmax(260px,1fr)_180px_150px_160px_150px]">
      <label className="relative min-w-0 sm:col-span-2 xl:col-span-1">
        <span className="sr-only">Search branches</span>
        <Search className="pointer-events-none absolute left-3 top-1/2 z-10 size-3.5 -translate-y-1/2 text-slate-400" />
        <Input
          defaultValue={searchParams.get("query") ?? ""}
          onKeyDown={(event) => {
            if (event.key === "Enter") update("query", event.currentTarget.value.trim());
          }}
          placeholder="Search name, code, mobile, email or city..."
          className="h-9 pl-9 text-[11px]"
        />
      </label>

      <Select
        aria-label="Filter by shop"
        value={searchParams.get("shopId") ?? "all"}
        onChange={(event) => update("shopId", event.target.value)}
        className="h-9 text-[11px]"
      >
        <option value="all">All Shops</option>
        {shops.map((shop) => <option value={shop.id} key={shop.id}>{shop.name}</option>)}
      </Select>

      <Select
        aria-label="Filter by status"
        value={searchParams.get("status") ?? "all"}
        onChange={(event) => update("status", event.target.value)}
        className="h-9 text-[11px]"
      >
        <option value="all">All Status</option>
        <option value="active">Active</option>
        <option value="inactive">Inactive</option>
      </Select>

      <Select
        aria-label="Filter by branch type"
        value={searchParams.get("branchType") ?? "all"}
        onChange={(event) => update("branchType", event.target.value)}
        className="h-9 text-[11px]"
      >
        <option value="all">All Types</option>
        <option value="main">Main Branch</option>
        <option value="other">Other Branch</option>
      </Select>

      <Select
        aria-label="Sort branches"
        value={searchParams.get("sort") ?? "name_asc"}
        onChange={(event) => update("sort", event.target.value)}
        className="h-9 text-[11px]"
      >
        <option value="name_asc">Name A-Z</option>
        <option value="name_desc">Name Z-A</option>
        <option value="created_desc">Newest</option>
        <option value="created_asc">Oldest</option>
      </Select>
    </div>
  );
}
