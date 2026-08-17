import {
  Banknote,
  Download,
  ChevronLeft,
  ChevronRight,
  Plus,
  ReceiptIndianRupee,
  UserRoundCheck,
  UsersRound,
} from "lucide-react";
import Link from "next/link";
import {
  SupplierFilters,
} from "@/components/suppliers/supplier-filters";
import {
  SupplierTable,
} from "@/components/suppliers/supplier-table";
import {
  ModuleButton,
  ModuleCard,
} from "@/components/supplier-purchases/module-ui";
import {
  getSupplierList,
  getSupplierStats,
} from "@/services/supplier-purchases/queries";
import { money } from "@/lib/money";

interface SuppliersPageProps {
  searchParams: Promise<{
    query?: string;
    status?: "all" | "active" | "inactive";
    sort?:
      | "name_asc"
      | "name_desc"
      | "outstanding_desc";
    page?: string;
  }>;
}

function pageHref(
  params: Record<
    string,
    string | undefined
  >,
  page: number,
) {
  const search =
    new URLSearchParams();

  for (const [key, value] of Object.entries(
    params,
  )) {
    if (
      key !== "page" &&
      value
    ) {
      search.set(key, value);
    }
  }

  search.set("page", String(page));

  return `/suppliers?${search.toString()}`;
}

export default async function SuppliersPage({
  searchParams,
}: SuppliersPageProps) {
  const params =
    await searchParams;

  const [list, stats] =
    await Promise.all([
      getSupplierList({
        query: params.query,
        status:
          params.status ?? "all",
        sort:
          params.sort ??
          "name_asc",
        page: Number(
          params.page ?? 1,
        ),
        pageSize: 20,
      }),
      getSupplierStats(),
    ]);

  const cards = [
    {
      label: "Total Suppliers",
      value:
        stats.total_suppliers.toLocaleString(
          "en-IN",
        ),
      note: `Active ${stats.active_suppliers}`,
      icon: UsersRound,
      iconClass:
        "bg-violet-50 text-violet-600 dark:bg-violet-500/10 dark:text-violet-400",
    },
    {
      label: "Total Purchases",
      value: money(
        stats.month_purchases,
      ),
      note: "This month",
      icon: ReceiptIndianRupee,
      iconClass:
        "bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-400",
    },
    {
      label: "Amount Paid",
      value: money(
        stats.month_paid,
      ),
      note: "This month",
      icon: Banknote,
      iconClass:
        "bg-green-50 text-green-600 dark:bg-green-500/10 dark:text-green-400",
    },
    {
      label: "Amount Payable",
      value: money(
        stats.total_payable,
      ),
      note: `Overdue ${stats.overdue_count}`,
      icon: UserRoundCheck,
      iconClass:
        "bg-red-50 text-red-600 dark:bg-red-500/10 dark:text-red-400",
    },
  ];

  return (
    <div className="min-h-[calc(100vh-3.5rem)] bg-slate-50 p-3 dark:bg-[#071521] sm:p-4 md:p-5">
      <div className="mx-auto max-w-[1450px]">
        <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <div className="mb-2 flex items-center gap-2 text-[10px] text-slate-400">
              <span>Home</span>
              <span>›</span>
              <span>Suppliers</span>
            </div>

            <h1 className="text-xl font-semibold tracking-tight">
              Suppliers
            </h1>

            <p className="mt-1 text-[11px] text-slate-400">
              Manage supplier details,
              purchase history and
              payables.
            </p>
          </div>

          <div className="flex gap-2">
          <a href={`/suppliers/export?${new URLSearchParams(Object.entries(params).filter(([,v]) => Boolean(v)) as Array<[string,string]>).toString()}`}><ModuleButton variant="secondary"><Download className="size-3.5"/>Export</ModuleButton></a>
          <Link href="/suppliers/add">
            <ModuleButton>
              <Plus className="size-3.5" />
              Add Supplier
            </ModuleButton>
          </Link>
          </div>
        </div>

        <div className="mb-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {cards.map((card) => {
            const Icon = card.icon;

            return (
              <ModuleCard
                key={card.label}
                className="flex min-h-24 items-center gap-3 p-4"
              >
                <div
                  className={`grid size-10 shrink-0 place-items-center rounded-full ${card.iconClass}`}
                >
                  <Icon className="size-4" />
                </div>

                <div>
                  <p className="text-[10px] text-slate-500">
                    {card.label}
                  </p>
                  <p className="mt-0.5 text-xl font-semibold">
                    {card.value}
                  </p>
                  <p className="mt-0.5 text-[9px] text-slate-400">
                    {card.note}
                  </p>
                </div>
              </ModuleCard>
            );
          })}
        </div>

        <ModuleCard className="overflow-visible">
          <SupplierFilters />
          <SupplierTable
            suppliers={
              list.suppliers
            }
          />

          {list.count > 0 && (
            <div className="flex items-center border-t border-slate-200 px-4 py-3 dark:border-slate-800">
              <p className="text-[9px] text-slate-400">
                Showing{" "}
                {(list.page - 1) *
                  list.pageSize +
                  1}{" "}
                to{" "}
                {Math.min(
                  list.page *
                    list.pageSize,
                  list.count,
                )}{" "}
                of {list.count} suppliers
              </p>

              <div className="ml-auto flex gap-1">
                <Link
                  href={pageHref(
                    params,
                    Math.max(
                      1,
                      list.page - 1,
                    ),
                  )}
                  className={
                    list.page <= 1
                      ? "pointer-events-none opacity-40"
                      : ""
                  }
                >
                  <span className="grid size-8 place-items-center rounded-md border border-slate-200 dark:border-slate-700">
                    <ChevronLeft className="size-3.5" />
                  </span>
                </Link>

                <span className="grid size-8 place-items-center rounded-md bg-indigo-600 text-[10px] text-white">
                  {list.page}
                </span>

                <Link
                  href={pageHref(
                    params,
                    Math.min(
                      list.totalPages,
                      list.page + 1,
                    ),
                  )}
                  className={
                    list.page >=
                    list.totalPages
                      ? "pointer-events-none opacity-40"
                      : ""
                  }
                >
                  <span className="grid size-8 place-items-center rounded-md border border-slate-200 dark:border-slate-700">
                    <ChevronRight className="size-3.5" />
                  </span>
                </Link>
              </div>
            </div>
          )}
        </ModuleCard>
      </div>
    </div>
  );
}
