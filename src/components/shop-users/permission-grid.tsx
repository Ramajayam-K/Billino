"use client";

import {
  BarChart3,
  Boxes,
  Building2,
  FileBarChart2,
  Gauge,
  GitBranch,
  Monitor,
  PackageOpen,
  ReceiptIndianRupee,
  Settings,
  ShoppingCart,
  Store,
  UsersRound,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { PERMISSION_OPTIONS } from "@/validations/shop-users";
import type { PermissionKey, PermissionValue } from "@/types/shop-users";

const icons: Record<PermissionKey, typeof Gauge> = {
  dashboard: Gauge,
  counters: Monitor,
  purchases: ShoppingCart,
  stock: Boxes,
  pos: PackageOpen,
  customers: UsersRound,
  expenses: ReceiptIndianRupee,
  profit: BarChart3,
  reports: FileBarChart2,
  settings: Settings,
  shops: Store,
  users: UsersRound,
  branches: GitBranch,
};

const emptyPermission = (key: PermissionKey): PermissionValue => ({
  key,
  enabled: false,
  canView: false,
  canCreate: false,
  canUpdate: false,
  canDelete: false,
});

export function PermissionGrid({
  value,
  onChange,
  disabled = false,
}: {
  value: PermissionValue[];
  onChange: (value: PermissionValue[]) => void;
  disabled?: boolean;
}) {
  const current = new Map(value.map((item) => [item.key, item]));
  const all = PERMISSION_OPTIONS.every((item) => current.get(item.key)?.enabled);

  const update = (key: PermissionKey, patch: Partial<PermissionValue>) => {
    onChange(
      PERMISSION_OPTIONS.map(({ key: optionKey }) => {
        const existing = current.get(optionKey) ?? emptyPermission(optionKey);
        if (optionKey !== key) return existing;

        const next = { ...existing, ...patch };
        if (!next.enabled) {
          return {
            ...next,
            canView: false,
            canCreate: false,
            canUpdate: false,
            canDelete: false,
          };
        }
        return next;
      }),
    );
  };

  const toggleAll = (checked: boolean) => {
    onChange(
      PERMISSION_OPTIONS.map(({ key }) => ({
        key,
        enabled: checked,
        canView: checked,
        canCreate: checked,
        canUpdate: checked,
        canDelete: checked,
      })),
    );
  };

  return (
    <div>
      <div className="mb-2 flex items-center justify-between gap-3">
        <div>
          <h3 className="text-[11px] font-semibold text-slate-700 dark:text-slate-200">Permissions</h3>
          <p className="mt-0.5 text-[9px] text-slate-400">Enable a module, then choose View/Create/Update/Delete access.</p>
        </div>
        <label className="flex shrink-0 items-center gap-2 text-[10px] text-slate-500">
          <input
            type="checkbox"
            checked={all}
            disabled={disabled}
            onChange={(event) => toggleAll(event.target.checked)}
            className="accent-indigo-600"
          />
          Select All
        </label>
      </div>

      <div className="space-y-2">
        {PERMISSION_OPTIONS.map((item) => {
          const Icon = icons[item.key] ?? Building2;
          const permission = current.get(item.key) ?? emptyPermission(item.key);

          return (
            <div key={item.key} className="rounded-lg border border-slate-200 p-2.5 dark:border-slate-700">
              <div className="flex items-center justify-between gap-3">
                <span className="flex items-center gap-2 text-[10px] font-medium text-slate-600 dark:text-slate-300">
                  <Icon className="size-3.5" />
                  {item.label}
                </span>
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() =>
                    update(item.key, {
                      enabled: !permission.enabled,
                      canView: !permission.enabled,
                      canCreate: !permission.enabled,
                      canUpdate: !permission.enabled,
                      canDelete: !permission.enabled,
                    })
                  }
                  className={cn(
                    "relative h-4 w-7 rounded-full transition disabled:opacity-60",
                    permission.enabled ? "bg-indigo-600" : "bg-slate-200 dark:bg-slate-700",
                  )}
                  aria-label={`${permission.enabled ? "Disable" : "Enable"} ${item.label}`}
                >
                  <span
                    className={cn(
                      "absolute top-0.5 size-3 rounded-full bg-white transition",
                      permission.enabled ? "left-3.5" : "left-0.5",
                    )}
                  />
                </button>
              </div>

              {permission.enabled && (
                <div className="mt-2 grid grid-cols-2 gap-2 border-t border-slate-100 pt-2 sm:grid-cols-4 dark:border-slate-800">
                  {(["canView", "canCreate", "canUpdate", "canDelete"] as const).map((field) => (
                    <label key={field} className="flex items-center gap-1.5 text-[9px] capitalize text-slate-500">
                      <input
                        type="checkbox"
                        checked={permission[field]}
                        disabled={disabled}
                        onChange={(event) => update(item.key, { [field]: event.target.checked })}
                        className="accent-indigo-600"
                      />
                      {field.replace("can", "")}
                    </label>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
