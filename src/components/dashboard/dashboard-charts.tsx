"use client";

import { useState } from "react";
import type { PaymentSlice, TrendPoint } from "@/types/dashboard-reports";
import { DashboardCard, Money } from "./dashboard-ui";

function linePoints(data: TrendPoint[], key: "sales"|"profit", w=560,h=180){const values=data.map(x=>x[key]);const max=Math.max(...values,1);return values.map((v,i)=>`${data.length<=1?w/2:(i/(data.length-1))*w},${h-15-(v/max)*(h-30)}`).join(" ");}

export function SalesProfitTrend({ data }: { data: TrendPoint[] }) {
  const [mode,setMode]=useState<"sales"|"profit">("sales");
  return <DashboardCard className="p-4"><div className="mb-3 flex items-center justify-between"><h3 className="text-xs font-semibold">{mode==="sales"?"Sales Overview":"Profit Trend"}</h3><div className="flex rounded-md border border-slate-200 p-0.5 text-[9px] dark:border-slate-700"><button className={`rounded px-2 py-1 ${mode==="sales"?"bg-indigo-600 text-white":""}`} onClick={()=>setMode("sales")}>Sales</button><button className={`rounded px-2 py-1 ${mode==="profit"?"bg-indigo-600 text-white":""}`} onClick={()=>setMode("profit")}>Profit</button></div></div>{data.length?<><svg viewBox="0 0 560 180" className="h-44 w-full" aria-label={`${mode} trend`}><line x1="0" y1="165" x2="560" y2="165" stroke="currentColor" className="text-slate-200 dark:text-slate-800"/><polyline points={linePoints(data,mode)} fill="none" stroke="currentColor" strokeWidth="3" className={mode==="sales"?"text-indigo-500":"text-emerald-500"}/>{data.map((p,i)=>{const pts=linePoints(data,mode).split(" ")[i]?.split(",");return pts?<circle key={p.date} cx={pts[0]} cy={pts[1]} r="3" fill="currentColor" className={mode==="sales"?"text-indigo-500":"text-emerald-500"}/>:null})}</svg><div className="flex justify-between text-[8px] text-slate-400"><span>{data[0]?.label}</span><span>{data[Math.floor(data.length/2)]?.label}</span><span>{data[data.length-1]?.label}</span></div></>:<div className="grid h-48 place-items-center text-xs text-slate-400">No sales data yet.</div>}</DashboardCard>;
}

export function PaymentBreakdown({ data }: { data: PaymentSlice[] }) {
  const total=data.reduce((s,x)=>s+x.amount,0);let offset=0;
  const segments=data.map((x)=>{const len=x.percentage;const dash=`${len} ${100-len}`;const o=-offset;offset+=len;return <circle key={x.method} cx="50" cy="50" r="35" fill="none" stroke="currentColor" strokeWidth="14" pathLength="100" strokeDasharray={dash} strokeDashoffset={o} className="text-indigo-500"/>});
  return <DashboardCard className="p-4"><h3 className="mb-3 text-xs font-semibold">Payment Breakdown</h3><div className="flex flex-col items-center gap-4 sm:flex-row"><div className="relative size-36 shrink-0"><svg viewBox="0 0 100 100" className="size-full -rotate-90"><circle cx="50" cy="50" r="35" fill="none" stroke="currentColor" strokeWidth="14" className="text-slate-100 dark:text-slate-800"/>{segments}</svg><div className="absolute inset-0 grid place-items-center text-center"><div><p className="text-[9px] text-slate-400">Collected</p><p className="text-xs font-semibold"><Money value={total}/></p></div></div></div><div className="w-full space-y-2">{data.map((x,i)=><div key={`${x.method}-${i}`} className="flex items-center justify-between text-[10px]"><span className="capitalize text-slate-500 dark:text-slate-300">{x.method}</span><span className="font-medium"><Money value={x.amount}/> <span className="ml-1 text-slate-400">{x.percentage.toFixed(1)}%</span></span></div>)}{!data.length&&<p className="text-xs text-slate-400">No collections today.</p>}</div></div></DashboardCard>;
}
