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

export function SupplierFilters() {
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
      value === "name_asc"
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
    <div className="flex flex-col gap-2 border-b border-slate-200 p-3 dark:border-slate-800 sm:flex-row">
      <div className="relative flex-1">
        <Search className="absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-slate-400" />

        <ModuleInput
          value={query}
          onChange={(event) =>
            setQuery(event.target.value)
          }
          placeholder="Search suppliers by name, contact, mobile or email..."
          className="pl-9"
        />
      </div>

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
        className="sm:w-36"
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
      </ModuleSelect>

      <ModuleSelect
        value={
          params.get("sort") ??
          "name_asc"
        }
        onChange={(event) =>
          update(
            "sort",
            event.target.value,
          )
        }
        className="sm:w-44"
      >
        <option value="name_asc">
          Name A-Z
        </option>
        <option value="name_desc">
          Name Z-A
        </option>
        <option value="outstanding_desc">
          Highest Outstanding
        </option>
      </ModuleSelect>

      <div className="flex h-9 items-center justify-center gap-2 rounded-md border border-slate-200 px-3 text-xs text-slate-500 dark:border-slate-700">
        <Filter className="size-3.5" />
        Filter
      </div>
    </div>
  );
}
