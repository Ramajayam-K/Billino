"use client";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";

export function UserPagination({ page, totalPages, total, pageSize }: { page: number; totalPages: number; total: number; pageSize: number }) {
  const router = useRouter(); const params = useSearchParams();
  const go = (nextPage: number) => { const q = new URLSearchParams(params.toString()); q.set("page", String(nextPage)); router.push(`/users?${q.toString()}`); };
  const start = total ? (page - 1) * pageSize + 1 : 0; const end = Math.min(page * pageSize, total);
  return <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 px-4 py-3 text-[10px] text-slate-500 dark:border-slate-800"><span>Showing {start} to {end} of {total} users</span><div className="flex items-center gap-1"><button disabled={page <= 1} onClick={() => go(page - 1)} className="grid size-8 place-items-center rounded-md border border-slate-200 disabled:opacity-40 dark:border-slate-700"><ChevronLeft className="size-3.5"/></button><span className="grid size-8 place-items-center rounded-md bg-indigo-600 text-white">{page}</span><span className="px-2">of {totalPages}</span><button disabled={page >= totalPages} onClick={() => go(page + 1)} className="grid size-8 place-items-center rounded-md border border-slate-200 disabled:opacity-40 dark:border-slate-700"><ChevronRight className="size-3.5"/></button></div></div>;
}
