import { Building2, CheckCircle2, Crown, Plus, XCircle } from "lucide-react";
import Link from "next/link";
import { BranchFilters } from "@/components/branches/branch-filters";
import { BranchPagination } from "@/components/branches/branch-pagination";
import { BranchTable } from "@/components/branches/branch-table";
import { BranchStatCard } from "@/components/branches/branch-ui";
import { requireAnyBranchPermission } from "@/services/branches/auth";
import { getBranchList, getBranchShopOptions, getBranchStats } from "@/services/branches/queries";

export default async function BranchesPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const context = await requireAnyBranchPermission("view");
  const params = await searchParams;
  const value = (key: string) => typeof params[key] === "string" ? String(params[key]) : undefined;
  const filters = { query: value("query"), shopId: value("shopId"), status: value("status") as "all" | "active" | "inactive" | undefined, branchType: value("branchType") as "all" | "main" | "other" | undefined, sort: value("sort") as "name_asc" | "name_desc" | "created_desc" | "created_asc" | undefined, page: Number(value("page") ?? 1), pageSize: 10 };
  const [list, stats, shops] = await Promise.all([getBranchList(filters), getBranchStats(), getBranchShopOptions()]);
  const memberships = context.memberships.filter((m) => m.permissions.canView);
  const canCreate = context.memberships.some((m) => m.permissions.canCreate);
  const permissionsByShop = Object.fromEntries(
    [...new Set(list.rows.map((row) => row.shopId))].map((shopId) => {
      const shopMemberships = context.memberships.filter((m) => m.shopId === shopId);
      return [shopId, { canUpdate: shopMemberships.some((m) => m.permissions.canUpdate), canDelete: shopMemberships.some((m) => m.permissions.canDelete) }];
    }),
  );
  return <div className="p-4 sm:p-6"><div className="mx-auto max-w-[1450px]"><div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"><div><h1 className="text-xl font-semibold tracking-tight">Branch Management</h1><p className="mt-1 text-[10px] text-slate-500 dark:text-slate-400">Manage your business locations and branches.</p></div>{canCreate && <Link href="/branches/add" className="inline-flex h-9 items-center justify-center gap-2 rounded-md bg-gradient-to-r from-indigo-600 to-violet-600 px-4 text-[10px] font-semibold text-white shadow-sm"><Plus className="size-3.5" />Add Branch</Link>}</div>
  <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4"><BranchStatCard label="Total Branches" value={stats.total} note="All locations" icon={Building2} /><BranchStatCard label="Active Branches" value={stats.active} note={stats.total ? `${Math.round((stats.active / stats.total) * 100)}% of total` : "0% of total"} tone="emerald" icon={CheckCircle2} /><BranchStatCard label="Inactive Branches" value={stats.inactive} note={stats.total ? `${Math.round((stats.inactive / stats.total) * 100)}% of total` : "0% of total"} tone="rose" icon={XCircle} /><BranchStatCard label="Main Branch" value={stats.main} note="Primary location" tone="violet" icon={Crown} /></div>
  <div className="mt-4"><BranchFilters shops={shops} /></div><div className="mt-3 overflow-visible rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-[#0b1c29]"><BranchTable rows={list.rows} permissionsByShop={permissionsByShop} /><BranchPagination page={list.page} totalPages={list.totalPages} total={list.total} pageSize={list.pageSize} /></div></div></div>;
}
