"use client";

import { Search } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import type { BranchShopOption } from "@/types/branch";

function setParam(params: URLSearchParams, key: string, value: string) {
  if (!value || value === "all") params.delete(key); else params.set(key, value);
  params.delete("page");
}

export function BranchFilters({ shops }: { shops: BranchShopOption[] }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const update = (key: string, value: string) => { const params = new URLSearchParams(searchParams.toString()); setParam(params, key, value); router.push(`${pathname}?${params.toString()}`); };
  return <div className="grid gap-2 rounded-xl border border-slate-200 bg-white p-3 shadow-sm dark:border-slate-800 dark:bg-[#0b1c29] lg:grid-cols-[minmax(240px,1fr)_180px_150px_160px_150px]">
    <label className="relative"><Search className="absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-slate-400" /><input defaultValue={searchParams.get("query") ?? ""} onKeyDown={(e) => { if (e.key === "Enter") update("query", e.currentTarget.value.trim()); }} placeholder="Search branch name, code, mobile, email or city..." className="h-9 w-full rounded-md border border-slate-200 bg-transparent pl-9 pr-3 text-[10px] outline-none focus:border-indigo-500 dark:border-slate-700" /></label>
    <select value={searchParams.get("shopId") ?? "all"} onChange={(e) => update("shopId", e.target.value)} className="h-9 rounded-md border border-slate-200 bg-transparent px-3 text-[10px] dark:border-slate-700"><option value="all">All Shops</option>{shops.map((shop) => <option value={shop.id} key={shop.id}>{shop.name}</option>)}</select>
    <select value={searchParams.get("status") ?? "all"} onChange={(e) => update("status", e.target.value)} className="h-9 rounded-md border border-slate-200 bg-transparent px-3 text-[10px] dark:border-slate-700"><option value="all">All Status</option><option value="active">Active</option><option value="inactive">Inactive</option></select>
    <select value={searchParams.get("branchType") ?? "all"} onChange={(e) => update("branchType", e.target.value)} className="h-9 rounded-md border border-slate-200 bg-transparent px-3 text-[10px] dark:border-slate-700"><option value="all">All Types</option><option value="main">Main Branch</option><option value="other">Other Branch</option></select>
    <select value={searchParams.get("sort") ?? "name_asc"} onChange={(e) => update("sort", e.target.value)} className="h-9 rounded-md border border-slate-200 bg-transparent px-3 text-[10px] dark:border-slate-700"><option value="name_asc">Name A–Z</option><option value="name_desc">Name Z–A</option><option value="created_desc">Newest</option><option value="created_asc">Oldest</option></select>
  </div>;
}
