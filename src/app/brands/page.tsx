import Link from "next/link";
import {
  CircleCheckBig,
  CircleOff,
  PackageCheck,
  Plus,
  Tags,
} from "lucide-react";
import {
  BrandFilters,
} from "@/components/brands/brand-filters";
import {
  BrandPagination,
} from "@/components/brands/brand-pagination";
import {
  BrandTable,
} from "@/components/brands/brand-table";
import {
  BrandCard,
} from "@/components/brands/brand-ui";
import {
  getBrandList,
  getBrandPagePermissions,
  getBrandStats,
} from "@/services/brands/queries";
import type {
  BrandSort,
  BrandStatusFilter,
} from "@/types/brand";

interface PageProps {
  searchParams: Promise<{
    query?: string;
    status?: string;
    sort?: string;
    page?: string;
    pageSize?: string;
  }>;
}

function parsePage(value?: string) {
  const page = Number(value);
  return Number.isFinite(page)
    ? Math.max(1, page)
    : 1;
}

function parsePageSize(
  value?: string,
) {
  const size = Number(value);

  return [10, 20, 50].includes(size)
    ? size
    : 10;
}

export default async function BrandsPage({
  searchParams,
}: PageProps) {
  const params = await searchParams;

  const filters = {
    query: params.query,
    status: (
      ["active", "inactive"].includes(
        params.status ?? "",
      )
        ? params.status
        : "all"
    ) as BrandStatusFilter,
    sort: (
      [
        "oldest",
        "name_asc",
        "name_desc",
        "products_desc",
        "products_asc",
      ].includes(
        params.sort ?? "",
      )
        ? params.sort
        : "newest"
    ) as BrandSort,
    page: parsePage(
      params.page,
    ),
    pageSize:
      parsePageSize(
        params.pageSize,
      ),
  };

  const [
    result,
    stats,
    permissions,
  ] = await Promise.all([
    getBrandList(filters),
    getBrandStats(),
    getBrandPagePermissions(),
  ]);

  if (
    !permissions.enabled ||
    !permissions.canView
  ) {
    throw new Error(
      "You do not have permission to view Brand Management.",
    );
  }

  const activePercent =
    stats.totalBrands > 0
      ? Math.round(
          (stats.activeBrands /
            stats.totalBrands) *
            100,
        )
      : 0;

  return (
    <div className="min-w-0 p-4 sm:p-5">
      <div className="mx-auto max-w-[1440px] space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h1 className="text-lg font-bold tracking-tight sm:text-xl">
              Brand Management
            </h1>

            <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
              Manage product brands used across your inventory.
            </p>
          </div>

          {permissions.canCreate && (
            <Link
              href="/brands/add"
              className="inline-flex h-9 items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-indigo-600 to-violet-600 px-4 text-xs font-semibold text-white shadow-sm"
            >
              <Plus className="size-4" />
              Add Brand
            </Link>
          )}
        </div>

        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard
            label="Total Brands"
            value={stats.totalBrands}
            note="All brands"
            icon={Tags}
            tone="indigo"
          />

          <StatCard
            label="Active Brands"
            value={stats.activeBrands}
            note={`${activePercent}% of total`}
            icon={CircleCheckBig}
            tone="emerald"
          />

          <StatCard
            label="Inactive Brands"
            value={stats.inactiveBrands}
            note="Currently hidden"
            icon={CircleOff}
            tone="rose"
          />

          <StatCard
            label="Products with Brands"
            value={
              stats.productsWithBrands
            }
            note="Across all brands"
            icon={PackageCheck}
            tone="sky"
          />
        </div>

        <BrandCard>
          <div className="p-3 sm:p-4">
            <BrandFilters />
          </div>

          <BrandTable
            brands={
              result.brands
            }
            permissions={
              permissions
            }
          />

          <BrandPagination
            page={result.page}
            pageSize={
              result.pageSize
            }
            total={result.count}
            totalPages={
              result.totalPages
            }
            searchParams={{
              query:
                params.query,
              status:
                params.status,
              sort:
                params.sort,
              pageSize:
                params.pageSize,
            }}
          />
        </BrandCard>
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
  icon: typeof Tags;
  tone:
    | "indigo"
    | "emerald"
    | "rose"
    | "sky";
}) {
  const styles = {
    indigo:
      "bg-indigo-50 text-indigo-600 dark:bg-indigo-500/10 dark:text-violet-300",
    emerald:
      "bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-300",
    rose:
      "bg-rose-50 text-rose-600 dark:bg-rose-500/10 dark:text-rose-300",
    sky:
      "bg-sky-50 text-sky-600 dark:bg-sky-500/10 dark:text-sky-300",
  };

  return (
    <BrandCard className="p-4">
      <div className="flex items-center gap-3">
        <div
          className={`grid size-10 shrink-0 place-items-center rounded-xl ${styles[tone]}`}
        >
          <Icon className="size-4.5" />
        </div>

        <div className="min-w-0">
          <p className="text-[10px] text-slate-400">
            {label}
          </p>

          <p className="mt-0.5 text-lg font-bold">
            {value.toLocaleString(
              "en-IN",
            )}
          </p>

          <p className="text-[9px] text-slate-400">
            {note}
          </p>
        </div>
      </div>
    </BrandCard>
  );
}
