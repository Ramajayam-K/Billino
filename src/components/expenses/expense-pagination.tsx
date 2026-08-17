"use client";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

export function ExpensePagination({page,totalPages,count,pageSize}:{page:number;totalPages:number;count:number;pageSize:number}){
 const router=useRouter(); const pathname=usePathname(); const params=useSearchParams();
 function go(nextPage:number){const q=new URLSearchParams(params.toString());q.set("page",String(nextPage));router.push(`${pathname}?${q.toString()}`)}
 const start=count ? (page-1)*pageSize+1 : 0; const end=Math.min(page*pageSize,count);
 return <div className="flex flex-col gap-2 border-t border-slate-200 px-3 py-3 text-[10px] text-slate-500 dark:border-slate-800 sm:flex-row sm:items-center sm:justify-between"><span>Showing {start} to {end} of {count} expenses</span><div className="flex items-center gap-1"><button disabled={page<=1} onClick={()=>go(page-1)} className="grid size-7 place-items-center rounded border border-slate-200 disabled:opacity-40 dark:border-slate-700"><ChevronLeft className="size-3"/></button>{Array.from({length:Math.min(totalPages,5)},(_,i)=>{const n=Math.max(1,Math.min(totalPages-4,page-2))+i;if(n>totalPages)return null;return <button key={n} onClick={()=>go(n)} className={`size-7 rounded text-[10px] ${n===page?"bg-indigo-600 text-white":"border border-slate-200 dark:border-slate-700"}`}>{n}</button>})}<button disabled={page>=totalPages} onClick={()=>go(page+1)} className="grid size-7 place-items-center rounded border border-slate-200 disabled:opacity-40 dark:border-slate-700"><ChevronRight className="size-3"/></button></div></div>
}
