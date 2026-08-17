"use client";

import { CheckCircle2, CircleDollarSign, UserRound } from "lucide-react";
import { cn } from "@/lib/utils";

export function formatMoney(value: string | number | null | undefined) {
  const numeric = Number(value ?? 0);
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number.isFinite(numeric) ? numeric : 0);
}

export function formatDate(value: string | null | undefined) {
  if (!value) return "—";
  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(new Date(value));
}

export function CustomerAvatar({ name, className }: { name: string; className?: string }) {
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");

  return (
    <span className={cn("grid size-8 shrink-0 place-items-center rounded-full bg-gradient-to-br from-indigo-100 to-violet-100 text-[10px] font-bold text-indigo-700 dark:from-indigo-500/20 dark:to-violet-500/20 dark:text-indigo-300", className)}>
      {initials || <UserRound className="size-4" />}
    </span>
  );
}

export function CustomerStatusBadge({ active }: { active: boolean }) {
  return (
    <span className={cn("inline-flex items-center gap-1 rounded px-2 py-1 text-[10px] font-medium", active ? "bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-400" : "bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-400")}>
      <span className={cn("size-1.5 rounded-full", active ? "bg-emerald-500" : "bg-amber-500")} />
      {active ? "Active" : "Inactive"}
    </span>
  );
}

export function BalanceBadge({ value }: { value: string | number }) {
  const amount = Number(value);
  if (amount > 0) {
    return <span className="inline-flex rounded bg-orange-50 px-1.5 py-0.5 text-[9px] font-medium text-orange-600 dark:bg-orange-500/10 dark:text-orange-400">On Credit</span>;
  }
  return <span className="inline-flex items-center gap-1 rounded bg-emerald-50 px-1.5 py-0.5 text-[9px] font-medium text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-400"><CheckCircle2 className="size-2.5" />Paid</span>;
}

export function EmptyCustomers() {
  return (
    <div className="grid min-h-[360px] place-items-center p-8 text-center">
      <div>
        <div className="mx-auto grid size-16 place-items-center rounded-full border border-slate-200 bg-slate-50 text-slate-400 dark:border-slate-700 dark:bg-slate-800/60">
          <UserRound className="size-8" />
        </div>
        <h3 className="mt-4 text-sm font-semibold">No customers yet</h3>
        <p className="mt-1 text-xs text-slate-500">Add your first customer to start billing.</p>
        <a href="/customers?drawer=add" className="mt-4 inline-flex h-9 items-center rounded-md bg-gradient-to-r from-indigo-600 to-violet-600 px-4 text-xs font-medium text-white">+ Add Customer</a>
      </div>
    </div>
  );
}

export function CustomerMetricIcon({ tone = "indigo" }: { tone?: "indigo" | "emerald" | "orange" | "rose" }) {
  const tones = {
    indigo: "bg-indigo-50 text-indigo-600 dark:bg-indigo-500/10 dark:text-indigo-400",
    emerald: "bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-400",
    orange: "bg-orange-50 text-orange-600 dark:bg-orange-500/10 dark:text-orange-400",
    rose: "bg-rose-50 text-rose-600 dark:bg-rose-500/10 dark:text-rose-400",
  };
  return <span className={cn("grid size-9 place-items-center rounded-full", tones[tone])}><CircleDollarSign className="size-4" /></span>;
}

export function Money({
  value,
}: {
  value: number | string | null | undefined;
}) {
  const amount = Number(value ?? 0);

  return (
    <>
      {new Intl.NumberFormat("en-IN", {
        style: "currency",
        currency: "INR",
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      }).format(
        Number.isFinite(amount)
          ? amount
          : 0,
      )}
    </>
  );
}