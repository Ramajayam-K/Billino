"use client";

import { CalendarDays } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import type { BranchOption } from "@/types/profit-loss";

const presets = [
  ["today", "Today"], ["week", "This Week"], ["month", "This Month"], ["year", "This Year"], ["custom", "Custom"],
] as const;

export function ProfitLossFilters({ branches, lockedBranchId }: { branches: BranchOption[]; lockedBranchId: string | null }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const active = params.get("preset") ?? "month";
  const [customOpen, setCustomOpen] = useState(active === "custom");
  const [start, setStart] = useState(params.get("start") ?? "");
  const [end, setEnd] = useState(params.get("end") ?? "");

  function update(next: Record<string, string | null>) {
    const p = new URLSearchParams(params.toString());
    Object.entries(next).forEach(([key, value]) => value ? p.set(key, value) : p.delete(key));
    router.push(`${pathname}?${p.toString()}`);
  }

  return <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
    <div className="flex flex-wrap gap-2">
      {presets.map(([value, label]) => <button key={value} onClick={() => { setCustomOpen(value === "custom"); if (value !== "custom") update({ preset: value, start: null, end: null }); }} className={`h-8 rounded-md border px-3 text-[11px] font-medium transition ${active === value ? "border-indigo-500 bg-indigo-50 text-indigo-700 dark:bg-indigo-500/10 dark:text-indigo-300" : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"}`}>{label}{value === "custom" && <CalendarDays className="ml-1 inline size-3" />}</button>)}
    </div>
    <div className="flex flex-wrap items-end gap-2">
      {customOpen && <><label className="text-[10px] text-slate-500">From<input className="mt-1 block h-8 rounded-md border border-slate-200 bg-white px-2 dark:border-slate-700 dark:bg-slate-950" type="date" value={start} onChange={(e) => setStart(e.target.value)} /></label><label className="text-[10px] text-slate-500">To<input className="mt-1 block h-8 rounded-md border border-slate-200 bg-white px-2 dark:border-slate-700 dark:bg-slate-950" type="date" value={end} onChange={(e) => setEnd(e.target.value)} /></label><button className="h-8 rounded-md bg-indigo-600 px-3 text-[11px] font-medium text-white" onClick={() => update({ preset: "custom", start, end })} disabled={!start || !end}>Apply</button></>}
      <select disabled={!!lockedBranchId} value={params.get("branch") ?? lockedBranchId ?? ""} onChange={(e) => update({ branch: e.target.value || null })} className="h-8 min-w-40 rounded-md border border-slate-200 bg-white px-2 text-[11px] dark:border-slate-700 dark:bg-slate-900">
        {!lockedBranchId && <option value="">All Branches</option>}
        {branches.map((branch) => <option key={branch.id} value={branch.id}>{branch.name}</option>)}
      </select>
    </div>
  </div>;
}
