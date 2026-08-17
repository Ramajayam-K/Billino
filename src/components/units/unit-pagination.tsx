import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";

function pageHref(
  searchParams: Record<string, string | undefined>,
  page: number,
) {
  const params = new URLSearchParams();

  Object.entries(searchParams).forEach(([key, value]) => {
    if (value && key !== "page") params.set(key, value);
  });

  params.set("page", String(page));
  return `?${params.toString()}`;
}

export function UnitPagination({
  page,
  pageSize,
  total,
  totalPages,
  searchParams,
}: {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
  searchParams: Record<string, string | undefined>;
}) {
  const start = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const end = Math.min(total, page * pageSize);

  return (
    <div className="flex flex-col gap-3 border-t border-slate-200 px-4 py-3 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800">
      <p className="text-[10px] text-slate-400">
        Showing {start} to {end} of {total} units
      </p>

      <div className="flex items-center gap-1">
        <Link
          href={page <= 1 ? "#" : pageHref(searchParams, page - 1)}
          aria-disabled={page <= 1}
          className="grid size-8 place-items-center rounded-md border border-slate-200 text-slate-500 aria-disabled:pointer-events-none aria-disabled:opacity-40 dark:border-slate-700"
        >
          <ChevronLeft className="size-3.5" />
        </Link>

        <span className="grid size-8 place-items-center rounded-md bg-gradient-to-r from-indigo-600 to-violet-600 text-[10px] font-semibold text-white">
          {page}
        </span>

        <Link
          href={page >= totalPages ? "#" : pageHref(searchParams, page + 1)}
          aria-disabled={page >= totalPages}
          className="grid size-8 place-items-center rounded-md border border-slate-200 text-slate-500 aria-disabled:pointer-events-none aria-disabled:opacity-40 dark:border-slate-700"
        >
          <ChevronRight className="size-3.5" />
        </Link>
      </div>
    </div>
  );
}
