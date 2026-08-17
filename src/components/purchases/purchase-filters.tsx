"use client";

import {
  Filter,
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
  ModuleInput,
  ModuleSelect,
} from "@/components/supplier-purchases/module-ui";

export function PurchaseFilters({
  suppliers,
}: {
  suppliers: Array<{
    id: string;
    name: string;
  }>;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();

  const [query, setQuery] = useState(
    params.get("query") ?? "",
  );

  function update(
    key: string,
    value: string,
  ) {
    const next = new URLSearchParams(
      params.toString(),
    );

    if (
      !value ||
      value === "all" ||
      (key === "sort" &&
        value === "newest")
    ) {
      next.delete(key);
    } else {
      next.set(key, value);
    }

    next.delete("page");

    router.replace(
      `${pathname}?${next.toString()}`,
      {
        scroll: false,
      },
    );
  }

  useEffect(() => {
    const timeout =
      window.setTimeout(() => {
        if (
          query !==
          (params.get("query") ?? "")
        ) {
          update("query", query);
        }
      }, 350);

    return () =>
      window.clearTimeout(timeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query]);

  return (
    <div className="grid gap-2 border-b border-slate-200 p-3 dark:border-slate-800 sm:grid-cols-2 xl:grid-cols-[minmax(240px,1fr)_180px_145px_145px_145px_auto]">
      <div className="relative">
        <Search className="absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-slate-400" />

        <ModuleInput
          value={query}
          onChange={(event) =>
            setQuery(event.target.value)
          }
          placeholder="Search purchase no., supplier invoice or supplier..."
          className="pl-9"
        />
      </div>

      <ModuleSelect
        value={
          params.get("supplier") ??
          "all"
        }
        onChange={(event) =>
          update(
            "supplier",
            event.target.value,
          )
        }
      >
        <option value="all">
          All Suppliers
        </option>

        {suppliers.map(
          (supplier) => (
            <option
              key={supplier.id}
              value={supplier.id}
            >
              {supplier.name}
            </option>
          ),
        )}
      </ModuleSelect>

      <ModuleSelect
        value={
          params.get(
            "paymentStatus",
          ) ?? "all"
        }
        onChange={(event) =>
          update(
            "paymentStatus",
            event.target.value,
          )
        }
      >
        <option value="all">
          All Payments
        </option>
        <option value="paid">
          Paid
        </option>
        <option value="partial">
          Partial
        </option>
        <option value="unpaid">
          Unpaid
        </option>
      </ModuleSelect>

      <ModuleSelect
        value={
          params.get("status") ?? "all"
        }
        onChange={(event) =>
          update(
            "status",
            event.target.value,
          )
        }
      >
        <option value="all">
          All Status
        </option>
        <option value="completed">
          Completed
        </option>
        <option value="draft">
          Draft
        </option>
        <option value="cancelled">
          Cancelled
        </option>
      </ModuleSelect>

      <ModuleSelect
        value={
          params.get("sort") ??
          "newest"
        }
        onChange={(event) =>
          update(
            "sort",
            event.target.value,
          )
        }
      >
        <option value="newest">
          Newest
        </option>
        <option value="oldest">
          Oldest
        </option>
        <option value="amount_desc">
          Highest Amount
        </option>
      </ModuleSelect>

      <div className="flex h-9 items-center justify-center gap-2 rounded-md border border-slate-200 px-3 text-xs text-slate-500 dark:border-slate-700">
        <Filter className="size-3.5" />
        Filter
      </div>
    </div>
  );
}
