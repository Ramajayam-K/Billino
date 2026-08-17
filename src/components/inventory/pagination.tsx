import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";

export function InventoryPagination({
  pathname,
  params,
  page,
  pageSize,
  count,
  totalPages,
}: {
  pathname: string;
  params: Record<string, string | undefined>;
  page: number;
  pageSize: number;
  count: number;
  totalPages: number;
}) {
  if (!count) return null;

  function href(nextPage: number) {
    const search = new URLSearchParams();
    Object.entries(params).forEach(([key, value]) => {
      if (key !== "page" && value) search.set(key, value);
    });
    search.set("page", String(nextPage));
    return `${pathname}?${search.toString()}`;
  }

  return (
    <div className="flex flex-col gap-2 border-t border-slate-200 px-3 py-3 sm:flex-row sm:items-center dark:border-slate-800">
      <p className="text-[9px] text-slate-400">
        Showing {(page - 1) * pageSize + 1} to {Math.min(page * pageSize, count)} of {count} records
      </p>
      <div className="flex items-center gap-1 sm:ml-auto">
        <Link href={href(Math.max(1, page - 1))} className={page <= 1 ? "pointer-events-none opacity-40" : ""}>
          <span className="grid size-8 place-items-center rounded-md border border-slate-200 dark:border-slate-700"><ChevronLeft className="size-3.5" /></span>
        </Link>
        <span className="grid size-8 place-items-center rounded-md bg-indigo-600 text-[10px] text-white">{page}</span>
        <span className="px-1 text-[9px] text-slate-400">of {totalPages}</span>
        <Link href={href(Math.min(totalPages, page + 1))} className={page >= totalPages ? "pointer-events-none opacity-40" : ""}>
          <span className="grid size-8 place-items-center rounded-md border border-slate-200 dark:border-slate-700"><ChevronRight className="size-3.5" /></span>
        </Link>
      </div>
    </div>
  );
}
