"use client";

import { Search } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { Input, Select } from "@/components/ui/primitives";
import { USER_ROLES } from "@/validations/user-management";
import type { UserBranchOption, UserShopOption } from "@/types/user-management";

export function UserFilters({ shops, branches }: { shops: UserShopOption[]; branches: UserBranchOption[] }) {
  const router = useRouter(); const params = useSearchParams(); const [query, setQuery] = useState(params.get("q") ?? "");
  const set = (key: string, value: string) => { const next = new URLSearchParams(params.toString()); if (!value || value === "all") next.delete(key); else next.set(key, value); next.delete("page"); router.push(`/users?${next.toString()}`); };
  const selectedShop = params.get("shop") ?? "";
  return <div className="grid gap-2 rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900/70 md:grid-cols-[minmax(220px,1.5fr)_repeat(4,minmax(120px,1fr))]">
    <form onSubmit={(e) => { e.preventDefault(); set("q", query.trim()); }} className="relative"><Search className="absolute left-3 top-2.5 size-4 text-slate-400"/><Input value={query} onChange={(e) => setQuery(e.target.value)} className="pl-9" placeholder="Search name, email or mobile..."/></form>
    <Select value={selectedShop} onChange={(e) => set("shop", e.target.value)}><option value="">All Shops</option>{shops.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</Select>
    <Select value={params.get("branch") ?? ""} onChange={(e) => set("branch", e.target.value)}><option value="">All Branches</option>{branches.filter((b) => !selectedShop || b.shopId === selectedShop).map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</Select>
    <Select value={params.get("role") ?? "all"} onChange={(e) => set("role", e.target.value)}><option value="all">All Roles</option>{USER_ROLES.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}</Select>
    <Select value={params.get("status") ?? "all"} onChange={(e) => set("status", e.target.value)}><option value="all">All Status</option><option value="active">Active</option><option value="inactive">Inactive</option></Select>
  </div>;
}
