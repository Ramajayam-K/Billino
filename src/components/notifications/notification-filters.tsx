"use client";

import { Filter, RotateCcw, Search } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import type { NotificationBranchOption } from "@/types/notification";

export function NotificationFilters({
  branches,
}: {
  branches: NotificationBranchOption[];
}) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [query, setQuery] = useState(params.get("query") ?? "");
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const next = new URLSearchParams(params.toString());

      if (query.trim()) next.set("query", query.trim());
      else next.delete("query");

      next.delete("page");
      router.replace(`${pathname}?${next.toString()}`);
    }, 350);

    return () => window.clearTimeout(timer);
  }, [query, pathname, router, params]);

  function change(key: string, value: string) {
    const next = new URLSearchParams(params.toString());

    if (!value || value === "all") next.delete(key);
    else next.set(key, value);

    next.delete("page");
    router.replace(`${pathname}?${next.toString()}`);
  }

  function reset() {
    setQuery("");
    setMobileOpen(false);

    const category = params.get("category");
    router.replace(category ? `${pathname}?category=${category}` : pathname);
  }

  const selectClass =
    "h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-[10px] outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950/40";

  return (
    <>
      <div className="flex gap-2">
        <div className="relative min-w-0 flex-1">
          <Search className="absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-slate-400" />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search notifications..."
            className="h-9 w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 text-[10px] outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950/40"
          />
        </div>

        <button
          type="button"
          onClick={() => setMobileOpen((value) => !value)}
          className="inline-flex size-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 md:hidden dark:border-slate-700"
        >
          <Filter className="size-4" />
        </button>
      </div>

      <div className={`${mobileOpen ? "grid" : "hidden"} gap-2 md:grid md:grid-cols-5`}>
        <select
          className={selectClass}
          value={params.get("priority") ?? "all"}
          onChange={(event) => change("priority", event.target.value)}
        >
          <option value="all">All Priorities</option>
          <option value="low">Low</option>
          <option value="normal">Normal</option>
          <option value="high">High</option>
          <option value="critical">Critical</option>
        </select>

        <select
          className={selectClass}
          value={params.get("status") ?? "all"}
          onChange={(event) => change("status", event.target.value)}
        >
          <option value="all">All Status</option>
          <option value="unread">Unread</option>
          <option value="read">Read</option>
        </select>

        <select
          className={selectClass}
          value={params.get("date") ?? "all"}
          onChange={(event) => change("date", event.target.value)}
        >
          <option value="all">All Dates</option>
          <option value="today">Today</option>
          <option value="7days">Last 7 Days</option>
          <option value="30days">Last 30 Days</option>
        </select>

        <select
          className={selectClass}
          value={params.get("branch") ?? "all"}
          onChange={(event) => change("branch", event.target.value)}
        >
          <option value="all">All Branches</option>
          {branches.map((branch) => (
            <option key={branch.id} value={branch.id}>
              {branch.name}
            </option>
          ))}
        </select>

        <button
          type="button"
          onClick={reset}
          className="inline-flex h-9 items-center justify-center gap-2 rounded-lg border border-slate-200 px-3 text-[10px] font-semibold dark:border-slate-700"
        >
          <RotateCcw className="size-3.5" />
          Clear Filters
        </button>
      </div>
    </>
  );
}
