"use client";

import type {
  ButtonHTMLAttributes,
  InputHTMLAttributes,
  ReactNode,
  SelectHTMLAttributes,
  TextareaHTMLAttributes,
} from "react";
import {
  CheckCircle2,
  CircleAlert,
  Info,
  LoaderCircle,
  X,
} from "lucide-react";

function cn(
  ...values: Array<
    string | false | null | undefined
  >
) {
  return values
    .filter(Boolean)
    .join(" ");
}

export function BrandCard({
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

export function BrandButton({
  variant = "primary",
  loading,
  className,
  children,
  disabled,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?:
    | "primary"
    | "secondary"
    | "ghost"
    | "danger";
  loading?: boolean;
}) {
  const variants = {
    primary:
      "bg-gradient-to-r from-indigo-600 to-violet-600 text-white hover:brightness-105",
    secondary:
      "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800",
    ghost:
      "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800",
    danger:
      "bg-rose-600 text-white hover:bg-rose-700",
  };

  return (
    <button
      {...props}
      disabled={
        disabled || loading
      }
      className={cn(
        "inline-flex h-9 items-center justify-center gap-2 rounded-lg px-3 text-xs font-semibold shadow-sm transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 disabled:pointer-events-none disabled:opacity-50",
        variants[variant],
        className,
      )}
    >
      {loading && (
        <LoaderCircle className="size-4 animate-spin" />
      )}
      {children}
    </button>
  );
}

export function BrandInput({
  className,
  ...props
}: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      {...props}
      className={cn(
        "h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/10 dark:border-slate-700 dark:bg-slate-950/50 dark:text-slate-100 dark:hover:border-slate-600 dark:hover:border-slate-600",
        className,
      )}
    />
  );
}

export function BrandSelect({
  className,
  children,
  ...props
}: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      {...props}
      className={cn(
        "h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-800 outline-none transition hover:border-slate-300 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/10 dark:border-slate-700 dark:bg-slate-950/50 dark:text-slate-100 dark:hover:border-slate-600 dark:hover:border-slate-600",
        className,
      )}
    >
      {children}
    </select>
  );
}

export function BrandTextarea({
  className,
  ...props
}: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      {...props}
      className={cn(
        "min-h-28 w-full resize-y rounded-lg border border-slate-200 bg-white p-3 text-xs text-slate-800 outline-none transition hover:border-slate-300 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/10 dark:border-slate-700 dark:bg-slate-950/50 dark:text-slate-100 dark:hover:border-slate-600 dark:hover:border-slate-600",
        className,
      )}
    />
  );
}

export function BrandField({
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
        {required && (
          <span className="ml-0.5 text-rose-500">
            *
          </span>
        )}
      </span>

      {children}

      {error ? (
        <span className="mt-1 block text-[10px] text-rose-500">
          {error}
        </span>
      ) : hint ? (
        <span className="mt-1 block text-[10px] text-slate-400">
          {hint}
        </span>
      ) : null}
    </label>
  );
}

export function BrandStatusBadge({
  active,
}: {
  active: boolean;
}) {
  return (
    <span
      className={
        active
          ? "inline-flex items-center rounded-md bg-emerald-50 px-2 py-1 text-[10px] font-semibold text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-400"
          : "inline-flex items-center rounded-md bg-rose-50 px-2 py-1 text-[10px] font-semibold text-rose-600 dark:bg-rose-500/10 dark:text-rose-400"
      }
    >
      {active
        ? "Active"
        : "Inactive"}
    </span>
  );
}

export function BrandLogo({
  name,
  url,
  size = "md",
}: {
  name: string;
  url?: string | null;
  size?: "sm" | "md" | "lg";
}) {
  const sizes = {
    sm: "size-9 rounded-lg text-[10px]",
    md: "size-11 rounded-xl text-xs",
    lg: "size-24 rounded-3xl text-xl",
  };

  if (url) {
    return (
      <div
        className={cn(
          "shrink-0 overflow-hidden border border-slate-200 bg-white dark:border-slate-700",
          sizes[size],
        )}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={url}
          alt={`${name} logo`}
          className="h-full w-full object-contain p-1"
        />
      </div>
    );
  }

  return (
    <div
      className={cn(
        "grid shrink-0 place-items-center bg-gradient-to-br from-indigo-600 to-violet-600 font-bold text-white",
        sizes[size],
      )}
    >
      {name
        .trim()
        .slice(0, 2)
        .toUpperCase()}
    </div>
  );
}

export function InlineMessage({
  tone,
  title,
  description,
  onClose,
}: {
  tone:
    | "success"
    | "error"
    | "warning"
    | "info";
  title: string;
  description?: string;
  onClose?: () => void;
}) {
  const styles = {
    success:
      "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300",
    error:
      "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300",
    warning:
      "border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300",
    info:
      "border-sky-200 bg-sky-50 text-sky-700 dark:border-sky-500/30 dark:bg-sky-500/10 dark:text-sky-300",
  };

  const Icon =
    tone === "success"
      ? CheckCircle2
      : tone === "error"
        ? CircleAlert
        : Info;

  return (
    <div
      className={cn(
        "flex items-start gap-3 rounded-xl border px-4 py-3 shadow-sm",
        styles[tone],
      )}
    >
      <Icon className="mt-0.5 size-4 shrink-0" />

      <div className="min-w-0 flex-1">
        <p className="text-xs font-semibold">
          {title}
        </p>

        {description && (
          <p className="mt-0.5 text-[10px] opacity-80">
            {description}
          </p>
        )}
      </div>

      {onClose && (
        <button
          type="button"
          onClick={onClose}
          className="grid size-6 place-items-center rounded-md hover:bg-black/5 dark:hover:bg-white/5"
          aria-label="Close message"
        >
          <X className="size-3.5" />
        </button>
      )}
    </div>
  );
}
