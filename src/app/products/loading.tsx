import { ProductSkeleton } from "@/components/products/product-ui";

export default function ProductsLoading() {
  return (
    <div className="min-h-screen bg-slate-50 p-4 dark:bg-[#071521] md:p-5">
      <div className="mx-auto max-w-[1450px]">
        <div className="mb-5 h-16 animate-pulse rounded-xl bg-slate-100 dark:bg-slate-800" />

        <div className="mb-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, index) => (
            <div
              key={index}
              className="h-24 animate-pulse rounded-xl bg-slate-100 dark:bg-slate-800"
            />
          ))}
        </div>

        <div className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#0b1d2b]">
          <ProductSkeleton />
        </div>
      </div>
    </div>
  );
}
