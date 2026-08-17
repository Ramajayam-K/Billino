import Link from "next/link";
export function DuePagination({ page, totalPages, count, pageSize, params }: { page:number; totalPages:number; count:number; pageSize:number; params:Record<string,string|undefined> }) {
  const href=(p:number)=>{const q=new URLSearchParams(Object.entries(params).filter(([,v])=>Boolean(v)) as [string,string][]);q.set("page",String(p));return `?${q.toString()}`;};
  const start=count?((page-1)*pageSize)+1:0; const end=Math.min(count,page*pageSize);
  return <div className="flex flex-col gap-2 border-t border-slate-200 px-3 py-3 text-[10px] text-slate-400 dark:border-slate-800 sm:flex-row sm:items-center sm:justify-between"><span>Showing {start} to {end} of {count}</span><div className="flex items-center gap-1"><Link className="rounded border border-slate-200 px-2 py-1 dark:border-slate-700" href={href(Math.max(1,page-1))}>‹</Link><span className="rounded bg-indigo-600 px-2 py-1 text-white">{page}</span><span>of {totalPages}</span><Link className="rounded border border-slate-200 px-2 py-1 dark:border-slate-700" href={href(Math.min(totalPages,page+1))}>›</Link></div></div>;
}
