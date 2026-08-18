"use client";

import { Barcode, PackageSearch, Search } from "lucide-react";
import { useEffect, useRef, useState, useTransition } from "react";
import { searchProductsAction } from "@/services/pos/mutations";
import type { PosCategory, PosProduct } from "@/types/pos";
import { cn } from "@/lib/utils";
import { formatMoney } from "@/components/pos/pos-utils";

export function ProductBrowser({
  initialProducts,
  categories,
  onAdd,
  refreshKey = 0,
}: {
  initialProducts: PosProduct[];
  categories: PosCategory[];
  onAdd: (product: PosProduct) => void;
  refreshKey?: number;
}) {
  const [products, setProducts] = useState(initialProducts);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if (event.key === "F2") {
        event.preventDefault();
        inputRef.current?.focus();
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      startTransition(async () => {
        const result = await searchProductsAction({ query, categoryId: category });
        if (!result.ok || !result.data) {
          setError(result.error ?? "Unable to search products.");
          return;
        }
        setError(null);
        setProducts(result.data.items);
      });
    }, 250);
    return () => window.clearTimeout(timer);
  }, [query, category, refreshKey]);

  const handleEnter = () => {
    const normalized = query.trim().toLowerCase();
    if (!normalized) return;
    const exact = products.find(
      (product) => product.barcode?.toLowerCase() === normalized || product.sku?.toLowerCase() === normalized,
    );
    if (exact) onAdd(exact);
  };

  return (
    <section className="min-w-0">
      <div className="relative">
        <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
        <input
          ref={inputRef}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") handleEnter();
          }}
          placeholder="Search product, SKU or scan barcode"
          autoComplete="off"
          className="h-10 w-full rounded-lg border border-slate-200 bg-white pl-10 pr-20 text-xs outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/10 dark:border-slate-700 dark:bg-slate-900"
        />
        <span className="absolute right-2 top-1/2 flex -translate-y-1/2 items-center gap-1 rounded-md bg-slate-100 px-2 py-1 text-[9px] text-slate-500 dark:bg-slate-800">
          <Barcode className="size-3" /> F2
        </span>
      </div>

      <div className="mt-3 flex gap-2 overflow-x-auto pb-1">
        <button
          type="button"
          onClick={() => setCategory(null)}
          className={cn("h-8 shrink-0 rounded-full px-3 text-[10px] font-semibold", !category ? "bg-gradient-to-r from-indigo-600 to-violet-600 text-white" : "border border-slate-200 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300")}
        >
          All
        </button>
        {categories.map((item) => (
          <button
            type="button"
            key={item.id}
            onClick={() => setCategory(item.id)}
            className={cn("h-8 shrink-0 rounded-full px-3 text-[10px] font-medium", category === item.id ? "bg-gradient-to-r from-indigo-600 to-violet-600 text-white" : "border border-slate-200 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300")}
          >
            {item.name}
          </button>
        ))}
      </div>

      {error ? (
        <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-600 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">{error}</div>
      ) : products.length === 0 && !isPending ? (
        <div className="mt-4 grid min-h-64 place-items-center rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center dark:border-slate-700 dark:bg-slate-900/60">
          <div><PackageSearch className="mx-auto size-8 text-slate-300" /><p className="mt-3 text-sm font-semibold">No products found</p><p className="mt-1 text-xs text-slate-400">Try another product name, SKU or barcode.</p></div>
        </div>
      ) : (
        <div className={cn("mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-2 2xl:grid-cols-3", isPending && "opacity-60")}>
          {products.map((product) => {
            const stock = Number(product.current_stock ?? 0);
            const out = product.track_stock && stock <= 0;
            const low = product.track_stock && stock > 0 && stock <= Number(product.minimum_stock ?? 0);
            return (
              <button
                type="button"
                key={product.id}
                onClick={() => onAdd(product)}
                disabled={out}
                className="group min-h-28 rounded-xl border border-slate-200 bg-white p-3 text-left transition hover:border-indigo-300 hover:shadow-sm disabled:cursor-not-allowed disabled:opacity-55 dark:border-slate-800 dark:bg-slate-900/70 dark:hover:border-indigo-700"
              >
                <div className="flex items-start gap-3">
                  <div className="grid size-11 shrink-0 place-items-center overflow-hidden rounded-lg bg-slate-100 dark:bg-slate-800">
                    {product.image_url ? <img src={product.image_url} alt="" className="h-full w-full object-cover" /> : <PackageSearch className="size-5 text-slate-400" />}
                  </div>
                  <div className="min-w-0">
                    <p className="line-clamp-2 text-[11px] font-semibold text-slate-800 dark:text-slate-100">{product.name}</p>
                    <p className="mt-1 text-[10px] font-semibold text-slate-600 dark:text-slate-300">{formatMoney(product.selling_price)}</p>
                  </div>
                </div>
                <div className="mt-3 flex items-center justify-between gap-2">
                  <span className={cn("rounded px-1.5 py-0.5 text-[9px] font-medium", out ? "bg-rose-50 text-rose-600 dark:bg-rose-500/10 dark:text-rose-300" : low ? "bg-amber-50 text-amber-600 dark:bg-amber-500/10 dark:text-amber-300" : "bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-300")}>{out ? "Out of Stock" : low ? "Low Stock" : "In Stock"}</span>
                  <span className="text-[9px] text-slate-400">{stock} {product.unit_name ?? "pcs"}</span>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}
