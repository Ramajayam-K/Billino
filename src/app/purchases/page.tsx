import {
  ChevronLeft,
  ChevronRight,
  Download,
  Plus,
} from "lucide-react";
import Link from "next/link";
import {
  ModuleButton,
  ModuleCard,
} from "@/components/supplier-purchases/module-ui";
import {
  PurchaseFilters,
} from "@/components/purchases/purchase-filters";
import {
  PurchaseTable,
} from "@/components/purchases/purchase-table";
import {
  getActiveSuppliers,
  getPurchaseList,
} from "@/services/supplier-purchases/queries";

interface PurchasesPageProps {
  searchParams: Promise<{
    query?: string;
    supplier?: string;
    paymentStatus?:
      | "all"
      | "paid"
      | "partial"
      | "unpaid";
    status?:
      | "all"
      | "completed"
      | "draft"
      | "cancelled";
    sort?:
      | "newest"
      | "oldest"
      | "amount_desc";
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

  return `/purchases?${search.toString()}`;
}

export default async function PurchasesPage({
  searchParams,
}: PurchasesPageProps) {
  const params =
    await searchParams;

  const [list, suppliers] =
    await Promise.all([
      getPurchaseList({
        query: params.query,
        supplierId:
          params.supplier,
        paymentStatus:
          params.paymentStatus ??
          "all",
        status:
          params.status ?? "all",
        sort:
          params.sort ?? "newest",
        page: Number(
          params.page ?? 1,
        ),
        pageSize: 20,
      }),
      getActiveSuppliers(),
    ]);

  return (
    <div className="min-h-[calc(100vh-3.5rem)] bg-slate-50 p-3 dark:bg-[#071521] sm:p-4 md:p-5">
      <div className="mx-auto max-w-[1450px]">
        <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <div className="mb-2 flex items-center gap-2 text-[10px] text-slate-400">
              <span>Home</span>
              <span>›</span>
              <span>Purchases</span>
            </div>

            <h1 className="text-xl font-semibold tracking-tight">
              Purchases
            </h1>

            <p className="mt-1 text-[11px] text-slate-400">
              Track supplier purchases,
              bills and payment status.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <a href={`/purchases/export?${new URLSearchParams(Object.entries(params).filter(([,v]) => Boolean(v)) as Array<[string,string]>).toString()}`}>
              <ModuleButton variant="secondary">
                <Download className="size-3.5" />
                Export
              </ModuleButton>
            </a>

            <Link href="/purchases/add">
              <ModuleButton>
                <Plus className="size-3.5" />
                New Purchase
              </ModuleButton>
            </Link>
          </div>
        </div>

        <ModuleCard className="overflow-visible">
          <PurchaseFilters
            suppliers={suppliers}
          />

          <PurchaseTable
            purchases={
              list.purchases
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
                of {list.count} purchases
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
