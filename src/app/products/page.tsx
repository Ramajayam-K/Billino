import {
  Archive,
  Barcode,
  Boxes,
  ChevronLeft,
  ChevronRight,
  Download,
  Package,
  Plus,
  Tags,
  TriangleAlert,
  WalletCards,
} from "lucide-react";
import Link from "next/link";
import { ProductTable } from "@/components/products/product-table";
import { ProductFilters } from "@/components/products/product-filters";
import { ImportProductsButton } from "@/components/products/import-products-button";
import { ServerDataError } from "@/components/ui/server-data-error";
import { friendlyDataError, logSupabaseError } from "@/lib/supabase-error";
import {
  ProductButton,
  ProductCard,
} from "@/components/products/product-ui";
import {
  getProductFormOptions,
  getProductList,
  getProductStats,
} from "@/services/products/queries";
import type {
  ActiveFilter,
  ProductSort,
  StockFilter,
} from "@/types/product";

interface ProductsPageProps {
  searchParams: Promise<{
    query?: string;
    category?: string;
    brand?: string;
    stock?: string;
    active?: string;
    sort?: string;
    page?: string;
    pageSize?: string;
  }>;
}

function money(value: number) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(value);
}

function makePageHref(
  current: Record<string, string | undefined>,
  page: number,
) {
  const params = new URLSearchParams();

  Object.entries(current).forEach(([key, value]) => {
    if (value && key !== "page") {
      params.set(key, value);
    }
  });

  params.set("page", String(page));

  return `/products?${params.toString()}`;
}

export default async function ProductsPage({
  searchParams,
}: ProductsPageProps) {
  const params = await searchParams;

  let list; let stats; let options;
  try {
    [list, stats, options] = await Promise.all([
      getProductList({
        query: params.query,
        category: params.category,
        brand: params.brand,
        stock: (params.stock ?? "all") as StockFilter,
        active: (params.active ?? "all") as ActiveFilter,
        sort: (params.sort ?? "newest") as ProductSort,
        page: Number(params.page || 1),
        pageSize: Number(params.pageSize || 20),
      }),
      getProductStats(),
      getProductFormOptions(),
    ]);
  } catch (error) {
    logSupabaseError("Products page load failed", error);
    const friendly = friendlyDataError(error, "products");
    return <div className="min-h-[calc(100vh-3.5rem)] bg-slate-50 dark:bg-[#071521]"><ServerDataError title={friendly.title} description={friendly.description} technicalCode={friendly.technicalCode} retryHref="/products" kind={friendly.title.includes("database") ? "database" : "data"}/></div>;
  }

  const cards = [
    {
      label: "Total Products",
      value: stats.totalProducts.toLocaleString("en-IN"),
      note: "Active products",
      icon: Package,
      className:
        "bg-violet-50 text-violet-600 dark:bg-violet-500/10 dark:text-violet-400",
    },
    {
      label: "Inventory Value",
      value: money(stats.inventoryValue),
      note: "Total stock value",
      icon: WalletCards,
      className:
        "bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-400",
    },
    {
      label: "Low Stock",
      value: String(stats.lowStock),
      note: "Needs attention",
      icon: TriangleAlert,
      className:
        "bg-orange-50 text-orange-600 dark:bg-orange-500/10 dark:text-orange-400",
    },
    {
      label: "Out of Stock",
      value: String(stats.outOfStock),
      note: "Currently unavailable",
      icon: Archive,
      className:
        "bg-red-50 text-red-600 dark:bg-red-500/10 dark:text-red-400",
    },
  ];

  return (
    <div className="min-h-[calc(100vh-3.5rem)] bg-slate-50 p-3 dark:bg-[#071521] sm:p-4 md:p-5">
      <div className="mx-auto max-w-[1500px]">
        <div className="mb-5 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <div className="mb-2 flex items-center gap-2 text-[10px] text-slate-400">
              <span>Home</span>
              <span>›</span>
              <span>Products</span>
            </div>

            <h1 className="text-xl font-semibold tracking-tight">
              Products
            </h1>

            <p className="mt-1 text-[11px] text-slate-400">
              Manage products, pricing and inventory.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <ImportProductsButton />

            <a href="/products/export">
              <ProductButton variant="secondary">
                <Download className="size-3.5" />
                Export
              </ProductButton>
            </a>

            <Link href="/products/categories">
              <ProductButton variant="secondary">
                <Tags className="size-3.5" />
                Categories
              </ProductButton>
            </Link>

            <Link href="/products/barcodes">
              <ProductButton variant="secondary">
                <Barcode className="size-3.5" />
                Print Barcodes
              </ProductButton>
            </Link>

            <Link href="/products/add">
              <ProductButton>
                <Plus className="size-3.5" />
                Add Product
              </ProductButton>
            </Link>
          </div>
        </div>

        <div className="mb-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {cards.map((card) => {
            const Icon = card.icon;

            return (
              <ProductCard
                key={card.label}
                className="flex min-h-24 items-center gap-3 p-4"
              >
                <div
                  className={`grid size-10 shrink-0 place-items-center rounded-full ${card.className}`}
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
              </ProductCard>
            );
          })}
        </div>

        <ProductCard className="overflow-visible">
          <ProductFilters
            categories={options.categories}
            brands={options.brands}
          />

          <ProductTable products={list.products} />

          {list.count > 0 && (
            <div className="flex flex-col gap-3 border-t border-slate-200 px-4 py-3 text-xs dark:border-slate-800 sm:flex-row sm:items-center">
              <p className="text-[10px] text-slate-400">
                Showing{" "}
                {(list.page - 1) * list.pageSize + 1} to{" "}
                {Math.min(list.page * list.pageSize, list.count)} of{" "}
                {list.count.toLocaleString("en-IN")} products
              </p>

              <div className="flex items-center gap-1 sm:ml-auto">
                <Link
                  href={makePageHref(params, Math.max(1, list.page - 1))}
                  aria-disabled={list.page <= 1}
                  className={`grid size-8 place-items-center rounded-md border border-slate-200 dark:border-slate-700 ${
                    list.page <= 1
                      ? "pointer-events-none opacity-40"
                      : ""
                  }`}
                >
                  <ChevronLeft className="size-3.5" />
                </Link>

                {Array.from({
                  length: Math.min(5, list.totalPages),
                }).map((_, index) => {
                  let pageNumber = index + 1;

                  if (list.totalPages > 5 && list.page > 3) {
                    pageNumber = Math.min(
                      list.totalPages - 4 + index,
                      list.page - 2 + index,
                    );
                  }

                  return (
                    <Link
                      key={pageNumber}
                      href={makePageHref(params, pageNumber)}
                      className={`grid size-8 place-items-center rounded-md text-[10px] ${
                        pageNumber === list.page
                          ? "bg-indigo-600 text-white"
                          : "hover:bg-slate-100 dark:hover:bg-slate-800"
                      }`}
                    >
                      {pageNumber}
                    </Link>
                  );
                })}

                <Link
                  href={makePageHref(
                    params,
                    Math.min(list.totalPages, list.page + 1),
                  )}
                  aria-disabled={list.page >= list.totalPages}
                  className={`grid size-8 place-items-center rounded-md border border-slate-200 dark:border-slate-700 ${
                    list.page >= list.totalPages
                      ? "pointer-events-none opacity-40"
                      : ""
                  }`}
                >
                  <ChevronRight className="size-3.5" />
                </Link>
              </div>
            </div>
          )}
        </ProductCard>
      </div>
    </div>
  );
}
