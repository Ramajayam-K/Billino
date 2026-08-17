import Link from "next/link";
import {
  Box,
  CircleCheckBig,
  CircleOff,
  PackageCheck,
  Plus,
} from "lucide-react";
import { UnitFilters } from "@/components/units/unit-filters";
import { UnitPagination } from "@/components/units/unit-pagination";
import { UnitTable } from "@/components/units/unit-table";
import { UnitCard } from "@/components/units/unit-ui";
import {
  getUnitList,
  getUnitPagePermissions,
  getUnitStats,
} from "@/services/units/queries";
import type { UnitSort, UnitStatusFilter } from "@/types/unit";

interface PageProps {
  searchParams: Promise<{
    query?: string;
    status?: string;
    sort?: string;
    page?: string;
    pageSize?: string;
  }>;
}

export default async function UnitsPage({ searchParams }: PageProps) {
  const params = await searchParams;

  const page = Math.max(1, Number(params.page ?? 1) || 1);
  const pageSize = [10, 20, 50].includes(Number(params.pageSize))
    ? Number(params.pageSize)
    : 10;

  const status = (
    ["active", "inactive"].includes(params.status ?? "")
      ? params.status
      : "all"
  ) as UnitStatusFilter;

  const sort = (
    ["oldest", "name_asc", "name_desc", "products_desc", "products_asc"].includes(
      params.sort ?? "",
    )
      ? params.sort
      : "newest"
  ) as UnitSort;

  const [result, stats, permissions] = await Promise.all([
    getUnitList({
      query: params.query,
      status,
      sort,
      page,
      pageSize,
    }),
    getUnitStats(),
    getUnitPagePermissions(),
  ]);

  const activePercent =
    stats.totalUnits > 0
      ? Math.round((stats.activeUnits / stats.totalUnits) * 100)
      : 0;

  return (
    <div className="min-w-0 p-4 sm:p-5">
      <div className="mx-auto max-w-[1440px] space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <p className="text-[10px] text-slate-400">Home › Inventory › Units</p>
            <h1 className="mt-1 text-lg font-bold tracking-tight sm:text-xl">
              Unit Management
            </h1>
            <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
              Manage measurement and selling units for your products.
            </p>
          </div>

          {permissions.canCreate && (
            <Link
              href="/units/add"
              className="inline-flex h-9 items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-indigo-600 to-violet-600 px-4 text-xs font-semibold text-white shadow-sm"
            >
              <Plus className="size-4" />
              Add Unit
            </Link>
          )}
        </div>

        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard label="Total Units" value={stats.totalUnits} note="All units" icon={Box} tone="indigo" />
          <StatCard
            label="Active Units"
            value={stats.activeUnits}
            note={`${activePercent}% of total`}
            icon={CircleCheckBig}
            tone="emerald"
          />
          <StatCard
            label="Inactive Units"
            value={stats.inactiveUnits}
            note="Currently hidden"
            icon={CircleOff}
            tone="rose"
          />
          <StatCard
            label="Products Using Units"
            value={stats.productsUsingUnits}
            note="Across all units"
            icon={PackageCheck}
            tone="sky"
          />
        </div>

        <UnitCard>
          <div className="p-3 sm:p-4">
            <UnitFilters />
          </div>

          <UnitTable units={result.units} permissions={permissions} />

          <UnitPagination
            page={result.page}
            pageSize={result.pageSize}
            total={result.count}
            totalPages={result.totalPages}
            searchParams={{
              query: params.query,
              status: params.status,
              sort: params.sort,
              pageSize: params.pageSize,
            }}
          />
        </UnitCard>
      </div>
    </div>
  );
}

function StatCard({
  label,
  value,
  note,
  icon: Icon,
  tone,
}: {
  label: string;
  value: number;
  note: string;
  icon: typeof Box;
  tone: "indigo" | "emerald" | "rose" | "sky";
}) {
  const styles = {
    indigo: "bg-indigo-50 text-indigo-600 dark:bg-indigo-500/10 dark:text-violet-300",
    emerald: "bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-300",
    rose: "bg-rose-50 text-rose-600 dark:bg-rose-500/10 dark:text-rose-300",
    sky: "bg-sky-50 text-sky-600 dark:bg-sky-500/10 dark:text-sky-300",
  };

  return (
    <UnitCard className="p-4">
      <div className="flex items-center gap-3">
        <div className={`grid size-10 shrink-0 place-items-center rounded-xl ${styles[tone]}`}>
          <Icon className="size-4.5" />
        </div>

        <div>
          <p className="text-[10px] text-slate-400">{label}</p>
          <p className="mt-0.5 text-lg font-bold">{value.toLocaleString("en-IN")}</p>
          <p className="text-[9px] text-slate-400">{note}</p>
        </div>
      </div>
    </UnitCard>
  );
}
