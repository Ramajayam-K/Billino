"use client";

import {
  RotateCcw,
  Search,
} from "lucide-react";
import {
  usePathname,
  useRouter,
  useSearchParams,
} from "next/navigation";
import {
  useEffect,
  useState,
} from "react";
import {
  BrandButton,
  BrandSelect,
} from "@/components/brands/brand-ui";

export function BrandFilters() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();

  const [query, setQuery] =
    useState(
      params.get("query") ?? "",
    );

  useEffect(() => {
    const timeout =
      window.setTimeout(() => {
        const next =
          new URLSearchParams(
            params.toString(),
          );

        if (query.trim()) {
          next.set(
            "query",
            query.trim(),
          );
        } else {
          next.delete("query");
        }

        next.delete("page");

        router.replace(
          `${pathname}?${next.toString()}`,
        );
      }, 350);

    return () =>
      window.clearTimeout(timeout);
  }, [
    query,
    pathname,
    router,
    params,
  ]);

  function setParam(
    key: string,
    value: string,
  ) {
    const next =
      new URLSearchParams(
        params.toString(),
      );

    if (
      !value ||
      value === "all" ||
      value === "newest"
    ) {
      next.delete(key);
    } else {
      next.set(key, value);
    }

    next.delete("page");

    router.replace(
      `${pathname}?${next.toString()}`,
    );
  }

  function reset() {
    setQuery("");
    router.replace(pathname);
  }

  return (
    <div className="grid gap-2 md:grid-cols-[minmax(220px,1fr)_160px_170px_auto]">
      <div className="relative">
        <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />

        <input
          value={query}
          onChange={(event) =>
            setQuery(
              event.target.value,
            )
          }
          placeholder="Search brand name or code..."
          className="h-10 w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 text-xs outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/10 dark:border-slate-700 dark:bg-slate-950/50"
        />
      </div>

      <BrandSelect
        value={
          params.get("status") ??
          "all"
        }
        onChange={(event) =>
          setParam(
            "status",
            event.target.value,
          )
        }
      >
        <option value="all">
          All Status
        </option>
        <option value="active">
          Active
        </option>
        <option value="inactive">
          Inactive
        </option>
      </BrandSelect>

      <BrandSelect
        value={
          params.get("sort") ??
          "newest"
        }
        onChange={(event) =>
          setParam(
            "sort",
            event.target.value,
          )
        }
      >
        <option value="newest">
          Newest First
        </option>
        <option value="oldest">
          Oldest First
        </option>
        <option value="name_asc">
          Name A-Z
        </option>
        <option value="name_desc">
          Name Z-A
        </option>
        <option value="products_desc">
          Most Products
        </option>
        <option value="products_asc">
          Fewest Products
        </option>
      </BrandSelect>

      <BrandButton
        type="button"
        variant="secondary"
        onClick={reset}
      >
        <RotateCcw className="size-3.5" />
        Reset
      </BrandButton>
    </div>
  );
}
