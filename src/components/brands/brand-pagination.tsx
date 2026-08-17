import Link from "next/link";
import {
  ChevronLeft,
  ChevronRight,
} from "lucide-react";

function hrefForPage(
  searchParams: Record<
    string,
    string | undefined
  >,
  page: number,
) {
  const params =
    new URLSearchParams();

  Object.entries(
    searchParams,
  ).forEach(([key, value]) => {
    if (
      value &&
      key !== "page"
    ) {
      params.set(key, value);
    }
  });

  params.set(
    "page",
    String(page),
  );

  return `?${params.toString()}`;
}

export function BrandPagination({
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
  searchParams: Record<
    string,
    string | undefined
  >;
}) {
  const start =
    total === 0
      ? 0
      : (page - 1) *
          pageSize +
        1;

  const end = Math.min(
    total,
    page * pageSize,
  );

  const pages =
    Array.from(
      {
        length:
          totalPages,
      },
      (_, index) =>
        index + 1,
    ).filter(
      (value) =>
        value === 1 ||
        value === totalPages ||
        Math.abs(
          value - page,
        ) <= 1,
    );

  return (
    <div className="flex flex-col gap-3 border-t border-slate-200 px-4 py-3 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800">
      <p className="text-[10px] text-slate-400">
        Showing {start} to {end} of{" "}
        {total} brands
      </p>

      <div className="flex items-center gap-1">
        <Link
          aria-disabled={
            page <= 1
          }
          href={
            page <= 1
              ? "#"
              : hrefForPage(
                  searchParams,
                  page - 1,
                )
          }
          className="grid size-8 place-items-center rounded-md border border-slate-200 text-slate-500 aria-disabled:pointer-events-none aria-disabled:opacity-40 dark:border-slate-700"
        >
          <ChevronLeft className="size-3.5" />
        </Link>

        {pages.map(
          (value) => (
            <Link
              key={value}
              href={hrefForPage(
                searchParams,
                value,
              )}
              className={
                value === page
                  ? "grid size-8 place-items-center rounded-md bg-gradient-to-r from-indigo-600 to-violet-600 text-[10px] font-semibold text-white"
                  : "grid size-8 place-items-center rounded-md text-[10px] font-medium text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              }
            >
              {value}
            </Link>
          ),
        )}

        <Link
          aria-disabled={
            page >= totalPages
          }
          href={
            page >= totalPages
              ? "#"
              : hrefForPage(
                  searchParams,
                  page + 1,
                )
          }
          className="grid size-8 place-items-center rounded-md border border-slate-200 text-slate-500 aria-disabled:pointer-events-none aria-disabled:opacity-40 dark:border-slate-700"
        >
          <ChevronRight className="size-3.5" />
        </Link>
      </div>
    </div>
  );
}
