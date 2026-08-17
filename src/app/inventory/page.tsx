import { Download, ListChecks, SlidersHorizontal } from "lucide-react";
import Link from "next/link";
import { InventoryFilters } from "@/components/inventory/inventory-filters";
import { InventoryPagination } from "@/components/inventory/pagination";
import { InventoryStatsCards } from "@/components/inventory/inventory-stats";
import { InventoryTable } from "@/components/inventory/inventory-table";
import { LowStockAlert } from "@/components/inventory/inventory-ui";
import { Card } from "@/components/ui/primitives";
import {
  getInventoryFilterOptions,
  getInventoryList,
  getInventoryStats,
} from "@/services/inventory/queries";
import type { InventorySort, InventoryStockStatus } from "@/types/inventory";

interface InventoryPageProps {
  searchParams: Promise<{
    query?: string;
    category?: string;
    supplier?: string;
    status?: InventoryStockStatus;
    sort?: InventorySort;
    page?: string;
  }>;
}

function exportHref(params: Awaited<InventoryPageProps["searchParams"]>) {
  const search = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (key !== "page" && value) search.set(key, String(value));
  });
  return `/inventory/export?${search.toString()}`;
}

export default async function InventoryPage({ searchParams }: InventoryPageProps) {
  const params = await searchParams;
  const [list, stats, options] = await Promise.all([
    getInventoryList({
      query: params.query,
      categoryId: params.category,
      supplierId: params.supplier,
      status: params.status ?? "all",
      sort: params.sort ?? "name_asc",
      page: Number(params.page ?? 1),
      pageSize: 20,
    }),
    getInventoryStats(),
    getInventoryFilterOptions(),
  ]);

  const filtered = Boolean(
    params.query || params.category || params.supplier || params.status || params.sort,
  );

  return (
    <div className="min-h-[calc(100vh-3.5rem)] bg-slate-50 p-3 dark:bg-[#071521] sm:p-4 md:p-5">
      <div className="mx-auto max-w-[1500px]">
        <div className="mb-4 flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
          <div>
            <div className="mb-2 flex items-center gap-2 text-[10px] text-slate-400"><span>Home</span><span>›</span><span>Inventory</span></div>
            <h1 className="text-xl font-semibold tracking-tight">Inventory</h1>
            <p className="mt-1 text-[11px] text-slate-400">Monitor stock levels, valuation and inventory movements.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link href={exportHref(params)} className="inline-flex h-8 items-center justify-center gap-2 rounded-md border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"><Download className="size-3.5" /> Export</Link>
            <Link href="/inventory/ledger" className="inline-flex h-8 items-center justify-center gap-2 rounded-md border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"><ListChecks className="size-3.5" /> Stock Ledger</Link>
            <Link href="/inventory/adjust" className="inline-flex h-8 items-center justify-center gap-2 rounded-md bg-gradient-to-r from-indigo-600 to-violet-600 px-3 text-xs font-medium text-white shadow-sm"><SlidersHorizontal className="size-3.5" /> Adjust Stock</Link>
          </div>
        </div>

        <InventoryStatsCards stats={stats} />
        <div className="mt-3"><LowStockAlert count={Number(stats.low_stock_count)} /></div>

        <Card className="overflow-hidden shadow-sm">
          <InventoryFilters options={options} />
          <InventoryTable products={list.products} filtered={filtered} />
          <InventoryPagination pathname="/inventory" params={params} page={list.page} pageSize={list.pageSize} count={list.count} totalPages={list.totalPages} />
        </Card>
      </div>
    </div>
  );
}
