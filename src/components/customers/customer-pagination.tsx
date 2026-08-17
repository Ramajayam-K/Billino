import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";

export function CustomerPagination({ page, totalPages, count, pageSize, params }: { page: number; totalPages: number; count: number; pageSize: number; params: Record<string, string | undefined> }) {
  const href = (target: number) => {
    const next = new URLSearchParams();
    Object.entries(params).forEach(([key, value]) => { if (value && key !== "page" && key !== "drawer" && key !== "edit") next.set(key, value); });
    next.set("page", String(target));
    return `/customers?${next.toString()}`;
  };
  const start = count === 0 ? 0 : (page - 1) * pageSize + 1;
  const end = Math.min(page * pageSize, count);
  return (
    <div className="flex flex-col gap-3 border-t border-slate-200 px-4 py-3 text-[10px] text-slate-500 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800">
      <span>Showing {start} to {end} of {count.toLocaleString("en-IN")} customers</span>
      <div className="flex items-center gap-1"><Link aria-disabled={page <= 1} href={page <= 1 ? href(1) : href(page - 1)} className="grid size-7 place-items-center rounded border border-slate-200 aria-disabled:pointer-events-none aria-disabled:opacity-40 dark:border-slate-700"><ChevronLeft className="size-3.5" /></Link><span className="grid size-7 place-items-center rounded bg-indigo-600 font-semibold text-white">{page}</span><span className="px-1 text-slate-400">of {totalPages}</span><Link aria-disabled={page >= totalPages} href={page >= totalPages ? href(totalPages) : href(page + 1)} className="grid size-7 place-items-center rounded border border-slate-200 aria-disabled:pointer-events-none aria-disabled:opacity-40 dark:border-slate-700"><ChevronRight className="size-3.5" /></Link></div>
    </div>
  );
}
