"use client";

import type {
  ButtonHTMLAttributes,
  InputHTMLAttributes,
  ReactNode,
  SelectHTMLAttributes,
  TextareaHTMLAttributes,
} from "react";
import { CheckCircle2, CircleAlert, LoaderCircle, X } from "lucide-react";

function cn(...values: Array<string | false | null | undefined>) {
  return values.filter(Boolean).join(" ");
}

export function UnitCard({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  return (
    <div
      className={cn(
        "rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-[#0b1d2b]",
        className,
      )}
    >
      {children}
    </div>
  );
}

export function UnitButton({
  variant = "primary",
  loading,
  className,
  children,
  disabled,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "ghost" | "danger";
  loading?: boolean;
}) {
  const variants = {
    primary:
      "bg-gradient-to-r from-indigo-600 to-violet-600 text-white hover:brightness-105",
    secondary:
      "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800",
    ghost:
      "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800",
    danger: "bg-rose-600 text-white hover:bg-rose-700",
  };

  return (
    <button
      {...props}
      disabled={disabled || loading}
      className={cn(
        "inline-flex h-9 items-center justify-center gap-2 rounded-lg px-3 text-xs font-semibold shadow-sm transition disabled:pointer-events-none disabled:opacity-50",
        variants[variant],
        className,
      )}
    >
      {loading && <LoaderCircle className="size-4 animate-spin" />}
      {children}
    </button>
  );
}

export function UnitInput({
  className,
  ...props
}: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      {...props}
      className={cn(
        "h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs outline-none transition placeholder:text-slate-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/10 dark:border-slate-700 dark:bg-slate-950/50 dark:text-slate-100 dark:hover:border-slate-600 dark:hover:border-slate-600",
        className,
      )}
    />
  );
}

export function UnitSelect({
  className,
  children,
  ...props
}: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      {...props}
      className={cn(
        "h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs outline-none transition hover:border-slate-300 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/10 dark:border-slate-700 dark:bg-slate-950/50 dark:text-slate-100 dark:hover:border-slate-600 dark:hover:border-slate-600",
        className,
      )}
    >
      {children}
    </select>
  );
}

export function UnitTextarea({
  className,
  ...props
}: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      {...props}
      className={cn(
        "min-h-28 w-full resize-y rounded-lg border border-slate-200 bg-white p-3 text-xs outline-none transition hover:border-slate-300 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/10 dark:border-slate-700 dark:bg-slate-950/50 dark:text-slate-100 dark:hover:border-slate-600 dark:hover:border-slate-600",
        className,
      )}
    />
  );
}

export function UnitField({
  label,
  required,
  error,
  hint,
  children,
}: {
  label: string;
  required?: boolean;
  error?: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-[11px] font-medium text-slate-700 dark:text-slate-300">
        {label}
        {required && <span className="ml-0.5 text-rose-500">*</span>}
      </span>

      {children}

      {error ? (
        <span className="mt-1 block text-[10px] text-rose-500">{error}</span>
      ) : hint ? (
        <span className="mt-1 block text-[10px] text-slate-400">{hint}</span>
      ) : null}
    </label>
  );
}

export function UnitStatusBadge({ active }: { active: boolean }) {
  return (
    <span
      className={
        active
          ? "inline-flex rounded-md bg-emerald-50 px-2 py-1 text-[10px] font-semibold text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-400"
          : "inline-flex rounded-md bg-rose-50 px-2 py-1 text-[10px] font-semibold text-rose-600 dark:bg-rose-500/10 dark:text-rose-400"
      }
    >
      {active ? "Active" : "Inactive"}
    </span>
  );
}

export function UnitIcon({
  shortName,
  large = false,
}: {
  shortName: string;
  large?: boolean;
}) {
  return (
    <div
      className={
        large
          ? "grid size-24 place-items-center rounded-3xl bg-gradient-to-br from-indigo-600 to-violet-600 text-xl font-bold text-white shadow-lg shadow-indigo-500/20"
          : "grid size-10 place-items-center rounded-xl bg-indigo-50 text-[10px] font-bold text-indigo-600 dark:bg-indigo-500/10 dark:text-violet-300"
      }
    >
      {shortName.slice(0, 4).toUpperCase()}
    </div>
  );
}

export function InlineMessage({
  tone,
  title,
  onClose,
}: {
  tone: "success" | "error";
  title: string;
  onClose?: () => void;
}) {
  const success = tone === "success";
  const Icon = success ? CheckCircle2 : CircleAlert;

  return (
    <div
      className={
        success
          ? "flex items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-emerald-700 shadow-sm dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300"
          : "flex items-center gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-rose-700 shadow-sm dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300"
      }
    >
      <Icon className="size-4 shrink-0" />
      <p className="min-w-0 flex-1 text-xs font-semibold">{title}</p>

      {onClose && (
        <button
          type="button"
          onClick={onClose}
          className="grid size-7 place-items-center rounded-md hover:bg-black/5 dark:hover:bg-white/5"
        >
          <X className="size-3.5" />
        </button>
      )}
    </div>
  );
}
