import { Plus } from "lucide-react";
import Link from "next/link";
import { ShopFilters } from "@/components/shops/shop-filters";
import { ShopPagination } from "@/components/shops/shop-pagination";
import { ShopStatsCards } from "@/components/shops/shop-ui";
import { ShopTable } from "@/components/shops/shop-table";
import { requireShopPermission } from "@/services/shops/auth";
import { getShopFilterOptions, getShopList, getShopStats } from "@/services/shops/queries";
import type { ShopStatus } from "@/types/shop";

interface PageProps { searchParams: Promise<Record<string, string | string[] | undefined>>; }
function one(value: string | string[] | undefined) { return Array.isArray(value) ? value[0] : value; }

export default async function ShopsPage({ searchParams }: PageProps) {
  const params = await searchParams;
  const context = await requireShopPermission("view");
  const page = Math.max(Number(one(params.page) ?? 1) || 1, 1);
  const pageSize = Math.min(Math.max(Number(one(params.pageSize) ?? 10) || 10, 5), 50);
  const [result, stats, options] = await Promise.all([
    getShopList({
      page,
      pageSize,
      query: one(params.q) ?? "",
      businessType: one(params.businessType) ?? "all",
      status: (one(params.status) ?? "all") as ShopStatus | "all",
      city: one(params.city) ?? "all",
      sort: (one(params.sort) ?? "created_desc") as "created_desc" | "created_asc" | "name_asc" | "name_desc" | "city_asc",
    }),
    getShopStats(),
    getShopFilterOptions(),
  ]);

  return (
    <div className="p-4 md:p-5 xl:p-6">
      <div className="mx-auto max-w-[1500px] space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between"><div><h1 className="text-xl font-semibold tracking-tight">Shop Management</h1><p className="mt-1 text-[11px] text-slate-400">Manage your business profiles and shop settings.</p></div>{context.permissions.canCreate && <Link href="/shops/add" className="inline-flex h-9 items-center justify-center gap-2 rounded-md bg-gradient-to-r from-indigo-600 to-violet-600 px-4 text-xs font-medium text-white shadow-sm"><Plus className="size-3.5" />Add Shop</Link>}</div>
        <ShopStatsCards stats={stats} />
        <ShopFilters options={options} />
        <section className="overflow-visible rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900/70"><ShopTable shops={result.rows} permissions={context.permissions} /><ShopPagination page={result.page} totalPages={result.totalPages} total={result.total} pageSize={result.pageSize} /></section>
      </div>
    </div>
  );
}
