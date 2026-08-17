"use client";

import { Filter, Search } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import type { LookupOption } from "@/types/product";
import {
  ProductInput,
  ProductSelect,
} from "@/components/products/product-ui";

export function ProductFilters({
  categories,
  brands,
}: {
  categories: LookupOption[];
  brands: LookupOption[];
}) {
  const pathname = usePathname();
  const router = useRouter();
  const params = useSearchParams();

  const [query, setQuery] = useState(params.get("query") ?? "");

  function update(key: string, value: string) {
    const next = new URLSearchParams(params.toString());

    if (value && value !== "all") {
      next.set(key, value);
    } else {
      next.delete(key);
    }

    next.delete("page");

    router.replace(`${pathname}?${next.toString()}`, {
      scroll: false,
    });
  }

  useEffect(() => {
    const timeout = window.setTimeout(() => {
      if (query !== (params.get("query") ?? "")) {
        update("query", query);
      }
    }, 350);

    return () => window.clearTimeout(timeout);
    // params intentionally omitted to avoid resetting debounce on navigation.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query]);

  return (
    <div className="grid gap-2 border-b border-slate-200 p-3 dark:border-slate-800 sm:grid-cols-2 xl:grid-cols-[minmax(220px,1fr)_160px_160px_150px_140px_140px_auto]">
      <div className="relative">
        <Search className="absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-slate-400" />
        <ProductInput
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search name, SKU or barcode..."
          className="pl-9"
        />
      </div>

      <ProductSelect
        value={params.get("category") ?? "all"}
        onChange={(event) => update("category", event.target.value)}
      >
        <option value="all">All Categories</option>
        {categories.map((category) => (
          <option key={category.id} value={category.id}>
            {category.name}
          </option>
        ))}
      </ProductSelect>

      <ProductSelect
        value={params.get("brand") ?? "all"}
        onChange={(event) => update("brand", event.target.value)}
      >
        <option value="all">All Brands</option>
        {brands.map((brand) => (
          <option key={brand.id} value={brand.id}>
            {brand.name}
          </option>
        ))}
      </ProductSelect>

      <ProductSelect
        value={params.get("stock") ?? "all"}
        onChange={(event) => update("stock", event.target.value)}
      >
        <option value="all">All Stock Status</option>
        <option value="in_stock">In Stock</option>
        <option value="low_stock">Low Stock</option>
        <option value="out_of_stock">Out of Stock</option>
      </ProductSelect>

      <ProductSelect
        value={params.get("active") ?? "all"}
        onChange={(event) => update("active", event.target.value)}
      >
        <option value="all">All Status</option>
        <option value="active">Active</option>
        <option value="inactive">Inactive</option>
      </ProductSelect>

      <ProductSelect
        value={params.get("sort") ?? "newest"}
        onChange={(event) => update("sort", event.target.value)}
      >
        <option value="newest">Newest</option>
        <option value="oldest">Oldest</option>
        <option value="name_asc">Name A-Z</option>
        <option value="name_desc">Name Z-A</option>
        <option value="price_asc">Price Low-High</option>
        <option value="price_desc">Price High-Low</option>
        <option value="stock_asc">Stock Low-High</option>
        <option value="stock_desc">Stock High-Low</option>
      </ProductSelect>

      <div className="flex h-9 items-center justify-center gap-2 rounded-md border border-slate-200 px-3 text-xs text-slate-500 dark:border-slate-700">
        <Filter className="size-3.5" />
        Filter
      </div>
    </div>
  );
}
