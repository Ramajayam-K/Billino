"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Select } from "@/components/ui/primitives";

export function ShopPagination({ page, totalPages, total, pageSize }: { page: number; totalPages: number; total: number; pageSize: number }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const start = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const end = Math.min(page * pageSize, total);

  function go(nextPage: number, nextSize = pageSize) {
    const next = new URLSearchParams(params.toString());
    next.set("page", String(Math.max(1, Math.min(nextPage, totalPages))));
    next.set("pageSize", String(nextSize));
    router.push(`${pathname}?${next.toString()}`);
  }

  return (
    <div className="flex flex-col gap-3 border-t border-slate-200 px-4 py-3 text-[10px] text-slate-500 dark:border-slate-800 sm:flex-row sm:items-center">
      <span>Showing {start} to {end} of {total} shops</span>
      <div className="ml-auto flex items-center gap-1">
        <button type="button" onClick={() => go(page - 1)} disabled={page <= 1} className="grid size-8 place-items-center rounded-md border border-slate-200 disabled:opacity-40 dark:border-slate-700"><ChevronLeft className="size-3.5" /></button>
        {Array.from({ length: Math.min(totalPages, 5) }, (_, index) => {
          const first = Math.max(1, Math.min(page - 2, totalPages - 4));
          const number = first + index;
          if (number > totalPages) return null;
          return <button key={number} type="button" onClick={() => go(number)} className={number === page ? "size-8 rounded-md bg-indigo-600 text-white" : "size-8 rounded-md border border-slate-200 dark:border-slate-700"}>{number}</button>;
        })}
        <button type="button" onClick={() => go(page + 1)} disabled={page >= totalPages} className="grid size-8 place-items-center rounded-md border border-slate-200 disabled:opacity-40 dark:border-slate-700"><ChevronRight className="size-3.5" /></button>
      </div>
      <Select value={String(pageSize)} onChange={(event) => go(1, Number(event.target.value))} className="h-8 w-[95px] text-[10px]"><option value="5">5 / page</option><option value="10">10 / page</option><option value="20">20 / page</option><option value="50">50 / page</option></Select>
    </div>
  );
}
