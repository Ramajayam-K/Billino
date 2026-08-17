"use client";

import { LayoutDashboard, ShoppingCart, PackageOpen, Boxes, Monitor, UsersRound, ReceiptIndianRupee, ChartNoAxesCombined, FileBarChart2, Settings } from "lucide-react";
import { cn } from "@/lib/utils";
import { PERMISSION_OPTIONS } from "@/validations/shop-users";
import type { PermissionKey, PermissionValue } from "@/types/shop-users";

const icons: Record<PermissionKey, typeof LayoutDashboard> = {
  dashboard: LayoutDashboard,
  counters: Monitor,
  purchases: ShoppingCart,
  stock: Boxes,
  pos: PackageOpen,
  customers: UsersRound,
  expenses: ReceiptIndianRupee,
  profit: ChartNoAxesCombined,
  reports: FileBarChart2,
  settings: Settings,
};

export function PermissionGrid({ value, onChange, disabled = false }: { value: PermissionValue[]; onChange: (value: PermissionValue[]) => void; disabled?: boolean }) {
  const enabled = new Map(value.map((item) => [item.key, item.enabled]));
  const all = PERMISSION_OPTIONS.every((item) => enabled.get(item.key));

  const setOne = (key: PermissionKey, next: boolean) => {
    onChange(PERMISSION_OPTIONS.map((item) => ({ key: item.key, enabled: item.key === key ? next : Boolean(enabled.get(item.key)) })));
  };

  return (
    <div>
      <div className="mb-2 flex items-center justify-between">
        <div>
          <h3 className="text-[11px] font-semibold text-slate-700 dark:text-slate-200">Permissions</h3>
          <p className="mt-0.5 text-[9px] text-slate-400">Select permission groups for this user.</p>
        </div>
        <label className="flex items-center gap-2 text-[10px] text-slate-500">
          <input type="checkbox" checked={all} disabled={disabled} onChange={(event) => onChange(PERMISSION_OPTIONS.map((item) => ({ key: item.key, enabled: event.target.checked })))} className="accent-indigo-600" />
          Select All
        </label>
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        {PERMISSION_OPTIONS.map((item) => {
          const Icon = icons[item.key];
          const checked = Boolean(enabled.get(item.key));
          return (
            <button key={item.key} type="button" disabled={disabled} onClick={() => setOne(item.key, !checked)} className="flex h-9 items-center justify-between rounded-md border border-slate-200 px-2.5 text-left dark:border-slate-700 disabled:opacity-60">
              <span className="flex items-center gap-2 text-[10px] font-medium text-slate-600 dark:text-slate-300"><Icon className="size-3.5" />{item.label}</span>
              <span className={cn("relative h-4 w-7 rounded-full transition", checked ? "bg-indigo-600" : "bg-slate-200 dark:bg-slate-700")}>
                <span className={cn("absolute top-0.5 size-3 rounded-full bg-white transition", checked ? "left-3.5" : "left-0.5")} />
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
