"use client";

import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  LoaderCircle,
  PackageOpen,
  X,
} from "lucide-react";
import type {
  ButtonHTMLAttributes,
  InputHTMLAttributes,
  ReactNode,
  SelectHTMLAttributes,
  TextareaHTMLAttributes,
} from "react";
import {
  useEffect,
  useState,
} from "react";

export function cn(
  ...values: Array<
    string | false | null | undefined
  >
) {
  return values.filter(Boolean).join(" ");
}

export function ModuleButton({
  variant = "primary",
  loading,
  className,
  disabled,
  children,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?:
    | "primary"
    | "secondary"
    | "ghost"
    | "danger";
  loading?: boolean;
}) {
  const styles = {
    primary:
      "bg-gradient-to-r from-indigo-600 to-violet-600 text-white hover:from-indigo-700 hover:to-violet-700",
    secondary:
      "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800",
    ghost:
      "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800",
    danger:
      "bg-red-600 text-white hover:bg-red-700",
  };

  return (
    <button
      {...props}
      disabled={disabled || loading}
      className={cn(
        "inline-flex h-9 items-center justify-center gap-2 rounded-md px-3 text-xs font-medium shadow-sm transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 disabled:pointer-events-none disabled:opacity-50",
        styles[variant],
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

export function ModuleInput({
  className,
  ...props
}: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      {...props}
      className={cn(
        "h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-800 outline-none transition placeholder:text-slate-400 hover:border-slate-300 hover:bg-slate-50/40 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/10 dark:border-slate-700 dark:bg-slate-950/70 dark:text-slate-100 dark:hover:border-slate-600 dark:hover:bg-slate-900 dark:focus:border-violet-500",
        className,
      )}
    />
  );
}

export function ModuleSelect({ className, children, ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <span className="relative inline-flex w-full min-w-0">
      <select
        {...props}
        data-billnivo-field
        data-field-kind="select"
        className={cn(
          "h-10 w-full appearance-none rounded-lg border border-slate-200 bg-white px-3 pr-9 text-xs text-slate-800 outline-none transition hover:border-slate-300 hover:bg-slate-50/40 focus:border-indigo-500 focus:bg-white focus:ring-2 focus:ring-indigo-500/10 dark:border-slate-700 dark:bg-slate-950/70 dark:text-slate-100 dark:hover:border-slate-600 dark:hover:bg-slate-900 dark:focus:border-violet-500 dark:focus:bg-slate-950 dark:focus:ring-violet-500/10",
          className,
        )}
      >
        {children}
      </select>
      <ChevronDown className="pointer-events-none absolute right-3 top-1/2 size-3.5 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
    </span>
  );
}

export function ModuleTextarea({
  className,
  ...props
}: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      {...props}
      className={cn(
        "min-h-24 w-full resize-y rounded-lg border border-slate-200 bg-white p-3 text-xs text-slate-800 outline-none transition placeholder:text-slate-400 hover:border-slate-300 hover:bg-slate-50/40 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/10 dark:border-slate-700 dark:bg-slate-950/70 dark:text-slate-100 dark:hover:border-slate-600 dark:hover:bg-slate-900 dark:focus:border-violet-500",
        className,
      )}
    />
  );
}

export function ModuleField({
  label,
  required,
  error,
  children,
}: {
  label: string;
  required?: boolean;
  error?: string;
  children: ReactNode;
}) {
  return (
    <label className="block min-w-0">
      <span className="mb-1.5 block text-[10px] font-medium text-slate-600 dark:text-slate-300">
        {label}
        {required && (
          <span className="ml-0.5 text-red-500">
            *
          </span>
        )}
      </span>

      {children}

      {error && (
        <span className="mt-1 block text-[10px] text-red-500">
          {error}
        </span>
      )}
    </label>
  );
}

export function ModuleCard({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  return (
    <div
      className={cn(
        "rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#0b1d2b]",
        className,
      )}
    >
      {children}
    </div>
  );
}

export function PaymentStatusBadge({
  status,
}: {
  status: string;
}) {
  const styles =
    status === "paid"
      ? "bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-400"
      : status === "partial"
        ? "bg-orange-50 text-orange-600 dark:bg-orange-500/10 dark:text-orange-400"
        : "bg-red-50 text-red-600 dark:bg-red-500/10 dark:text-red-400";

  return (
    <span
      className={cn(
        "inline-flex rounded px-2 py-1 text-[9px] font-medium capitalize",
        styles,
      )}
    >
      {status}
    </span>
  );
}

export function ActiveBadge({
  active,
}: {
  active: boolean;
}) {
  return (
    <span
      className={cn(
        "inline-flex rounded px-2 py-1 text-[9px] font-medium",
        active
          ? "bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-400"
          : "bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400",
      )}
    >
      {active ? "Active" : "Inactive"}
    </span>
  );
}

export function ModuleToast({
  message,
  type,
  onClose,
}: {
  message: string;
  type: "success" | "error";
  onClose: () => void;
}) {
  useEffect(() => {
    const timer =
      window.setTimeout(onClose, 4000);

    return () =>
      window.clearTimeout(timer);
  }, [onClose]);

  return (
    <div className="fixed bottom-5 left-1/2 z-[120] flex w-[min(360px,calc(100vw-2rem))] -translate-x-1/2 items-center gap-3 rounded-xl border border-slate-200 bg-white p-3 text-xs shadow-2xl dark:border-slate-700 dark:bg-slate-900">
      <div
        className={cn(
          "grid size-7 shrink-0 place-items-center rounded-full text-white",
          type === "success"
            ? "bg-emerald-500"
            : "bg-red-500",
        )}
      >
        {type === "success" ? (
          <CheckCircle2 className="size-4" />
        ) : (
          <AlertTriangle className="size-4" />
        )}
      </div>

      <span className="flex-1">
        {message}
      </span>

      <button
        type="button"
        onClick={onClose}
      >
        <X className="size-4 text-slate-400" />
      </button>
    </div>
  );
}

export function useModuleToast() {
  const [toast, setToast] =
    useState<{
      message: string;
      type: "success" | "error";
    } | null>(null);

  return {
    toast,
    success(message: string) {
      setToast({
        message,
        type: "success",
      });
    },
    error(message: string) {
      setToast({
        message,
        type: "error",
      });
    },
    clear() {
      setToast(null);
    },
  };
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="grid min-h-64 place-items-center p-8 text-center">
      <div>
        <div className="mx-auto grid size-14 place-items-center rounded-full bg-indigo-50 text-indigo-600 dark:bg-indigo-500/10 dark:text-indigo-400">
          <PackageOpen className="size-6" />
        </div>

        <h3 className="mt-4 text-sm font-semibold">
          {title}
        </h3>

        <p className="mt-1 max-w-sm text-xs leading-5 text-slate-500">
          {description}
        </p>

        {action && (
          <div className="mt-4">
            {action}
          </div>
        )}
      </div>
    </div>
  );
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmText,
  loading,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  description: string;
  confirmText: string;
  loading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  if (!open) {
    return null;
  }

  return (
    <div className="fixed inset-0 z-[110] grid place-items-center bg-slate-950/55 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-700 dark:bg-[#102331]">
        <div className="mx-auto grid size-12 place-items-center rounded-full bg-orange-100 text-orange-600 dark:bg-orange-500/10">
          <AlertTriangle className="size-6" />
        </div>

        <h2 className="mt-4 text-center text-base font-semibold">
          {title}
        </h2>

        <p className="mt-2 text-center text-xs leading-5 text-slate-500 dark:text-slate-400">
          {description}
        </p>

        <div className="mt-5 grid grid-cols-2 gap-2">
          <ModuleButton
            variant="secondary"
            onClick={onCancel}
            disabled={loading}
          >
            Cancel
          </ModuleButton>

          <ModuleButton
            variant="danger"
            loading={loading}
            onClick={onConfirm}
          >
            {confirmText}
          </ModuleButton>
        </div>
      </div>
    </div>
  );
}
