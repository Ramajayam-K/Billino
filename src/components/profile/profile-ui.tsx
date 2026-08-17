import type { ReactNode } from "react";
import type { AuthRole } from "@/types/auth";

export function ProfileCard({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      className={`rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-[#0b1d2b] ${className}`}
    >
      {children}
    </section>
  );
}

export function ProfileSectionTitle({
  title,
  action,
}: {
  title: string;
  action?: ReactNode;
}) {
  return (
    <div className="mb-4 flex items-center justify-between gap-3">
      <h2 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
        {title}
      </h2>
      {action}
    </div>
  );
}

export function DetailRow({
  label,
  value,
  children,
}: {
  label: string;
  value?: string | null;
  children?: ReactNode;
}) {
  return (
    <div className="grid grid-cols-[minmax(95px,0.8fr)_minmax(0,1.2fr)] gap-3 py-2 text-[10px]">
      <span className="text-slate-400">{label}</span>
      <span className="min-w-0 break-words text-right font-medium text-slate-700 dark:text-slate-200">
        {children ?? value ?? "—"}
      </span>
    </div>
  );
}

export function roleLabel(role: AuthRole) {
  if (role === "inventory") return "Inventory Staff";
  return role.charAt(0).toUpperCase() + role.slice(1);
}

export function RoleBadge({ role }: { role: AuthRole }) {
  return (
    <span className="inline-flex rounded-md border border-indigo-200 bg-indigo-50 px-2 py-1 text-[9px] font-semibold text-indigo-600 dark:border-indigo-500/20 dark:bg-indigo-500/10 dark:text-violet-300">
      {roleLabel(role)}
    </span>
  );
}

export function ActiveBadge({ active }: { active: boolean }) {
  return (
    <span
      className={
        active
          ? "inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2 py-1 text-[9px] font-semibold text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-300"
          : "inline-flex items-center gap-1 rounded-md bg-rose-50 px-2 py-1 text-[9px] font-semibold text-rose-600 dark:bg-rose-500/10 dark:text-rose-300"
      }
    >
      <span className="size-1.5 rounded-full bg-current" />
      {active ? "Active" : "Inactive"}
    </span>
  );
}

export function formatProfileDate(
  value: string | null,
  withTime = true,
) {
  if (!value) return "Not available";

  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    ...(withTime
      ? {
          hour: "2-digit",
          minute: "2-digit",
        }
      : {}),
  }).format(new Date(value));
}
