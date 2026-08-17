"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

export function BranchPagination({ page, totalPages, total, pageSize }: { page: number; totalPages: number; total: number; pageSize: number }) {
  const router = useRouter(); const pathname = usePathname(); const searchParams = useSearchParams();
  const go = (next: number) => { const params = new URLSearchParams(searchParams.toString()); params.set("page", String(next)); router.push(`${pathname}?${params.toString()}`); };
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1; const to = Math.min(page * pageSize, total);
  return <div className="flex flex-col gap-3 border-t border-slate-200 px-4 py-3 text-[10px] text-slate-500 dark:border-slate-800 sm:flex-row sm:items-center sm:justify-between"><span>Showing {from} to {to} of {total} branches</span><div className="flex items-center gap-1"><button disabled={page <= 1} onClick={() => go(page - 1)} className="grid size-7 place-items-center rounded border border-slate-200 disabled:opacity-40 dark:border-slate-700"><ChevronLeft className="size-3" /></button><span className="grid size-7 place-items-center rounded bg-indigo-600 font-semibold text-white">{page}</span><button disabled={page >= totalPages} onClick={() => go(page + 1)} className="grid size-7 place-items-center rounded border border-slate-200 disabled:opacity-40 dark:border-slate-700"><ChevronRight className="size-3" /></button></div></div>;
}
