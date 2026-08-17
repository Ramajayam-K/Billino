"use client";

import type {
  ButtonHTMLAttributes,
  InputHTMLAttributes,
  ReactNode,
  SelectHTMLAttributes,
  TextareaHTMLAttributes,
} from "react";
import {
  AlertTriangle,
  Check,
  LoaderCircle,
  PackageOpen,
  X,
} from "lucide-react";
import { useEffect, useState } from "react";

function classes(...items: Array<string | false | null | undefined>) {
  return items.filter(Boolean).join(" ");
}

export function ProductButton({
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
      "bg-gradient-to-r from-indigo-600 to-violet-600 text-white hover:from-indigo-700 hover:to-violet-700",
    secondary:
      "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800",
    ghost:
      "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800",
    danger: "bg-red-600 text-white hover:bg-red-700",
  };

  return (
    <button
      {...props}
      disabled={disabled || loading}
      className={classes(
        "inline-flex h-9 items-center justify-center gap-2 rounded-md px-3 text-xs font-medium shadow-sm transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 disabled:pointer-events-none disabled:opacity-50",
        variants[variant],
        className,
      )}
    >
      {loading && <LoaderCircle className="size-4 animate-spin" />}
      {children}
    </button>
  );
}

export function ProductInput({
  className,
  ...props
}: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      {...props}
      className={classes(
        "h-9 w-full rounded-md border border-slate-200 bg-white px-3 text-xs text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/10 dark:border-slate-700 dark:bg-slate-950/50 dark:text-slate-100 dark:hover:border-slate-600 dark:hover:border-slate-600",
        className,
      )}
    />
  );
}

export function ProductSelect({
  className,
  children,
  ...props
}: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      {...props}
      className={classes(
        "h-9 w-full rounded-md border border-slate-200 bg-white px-3 text-xs text-slate-800 outline-none transition hover:border-slate-300 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/10 dark:border-slate-700 dark:bg-slate-950/50 dark:text-slate-100 dark:hover:border-slate-600 dark:hover:border-slate-600",
        className,
      )}
    >
      {children}
    </select>
  );
}

export function ProductTextarea({
  className,
  ...props
}: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      {...props}
      className={classes(
        "min-h-20 w-full resize-y rounded-md border border-slate-200 bg-white p-3 text-xs text-slate-800 outline-none transition hover:border-slate-300 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/10 dark:border-slate-700 dark:bg-slate-950/50 dark:text-slate-100 dark:hover:border-slate-600 dark:hover:border-slate-600",
        className,
      )}
    />
  );
}

export function ProductField({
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
    <label className="block">
      <span className="mb-1.5 block text-[11px] font-medium text-slate-600 dark:text-slate-300">
        {label}
        {required && <span className="ml-0.5 text-red-500">*</span>}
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

export function ProductCard({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={classes(
        "rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#0b1d2b]",
        className,
      )}
    >
      {children}
    </div>
  );
}

export function StockBadge({
  stock,
  minimum,
  trackStock,
}: {
  stock: number;
  minimum: number;
  trackStock: boolean;
}) {
  if (!trackStock) {
    return (
      <span className="rounded-full bg-slate-100 px-2 py-1 text-[10px] font-medium text-slate-500 dark:bg-slate-800">
        Not tracked
      </span>
    );
  }

  if (stock <= 0) {
    return (
      <span className="rounded-full bg-red-50 px-2 py-1 text-[10px] font-medium text-red-600 dark:bg-red-500/10 dark:text-red-400">
        Out of Stock
      </span>
    );
  }

  if (stock <= minimum) {
    return (
      <span className="rounded-full bg-orange-50 px-2 py-1 text-[10px] font-medium text-orange-600 dark:bg-orange-500/10 dark:text-orange-400">
        Low Stock
      </span>
    );
  }

  return (
    <span className="rounded-full bg-emerald-50 px-2 py-1 text-[10px] font-medium text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-400">
      In Stock
    </span>
  );
}

export function ProductToast({
  message,
  type = "success",
  onClose,
}: {
  message: string;
  type?: "success" | "error";
  onClose?: () => void;
}) {
  useEffect(() => {
    if (!onClose) return;

    const timeout = window.setTimeout(onClose, 3500);
    return () => window.clearTimeout(timeout);
  }, [onClose]);

  return (
    <div className="fixed bottom-5 left-1/2 z-[100] flex min-w-[280px] -translate-x-1/2 items-center gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs shadow-2xl dark:border-slate-700 dark:bg-slate-900">
      <div
        className={classes(
          "grid size-6 place-items-center rounded-full",
          type === "success"
            ? "bg-emerald-500 text-white"
            : "bg-red-500 text-white",
        )}
      >
        {type === "success" ? (
          <Check className="size-3.5" />
        ) : (
          <AlertTriangle className="size-3.5" />
        )}
      </div>

      <span className="flex-1">{message}</span>

      {onClose && (
        <button onClick={onClose}>
          <X className="size-4 text-slate-400" />
        </button>
      )}
    </div>
  );
}

export function ConfirmProductDialog({
  open,
  productName,
  loading,
  onCancel,
  onConfirm,
}: {
  open: boolean;
  productName: string;
  loading: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[90] grid place-items-center bg-slate-950/55 p-4 backdrop-blur-sm">
      <div className="w-full max-w-sm rounded-xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-700 dark:bg-[#101e2a]">
        <div className="mx-auto grid size-11 place-items-center rounded-full bg-orange-100 text-orange-600 dark:bg-orange-500/10">
          <AlertTriangle className="size-5" />
        </div>

        <h2 className="mt-4 text-center text-base font-semibold">
          Delete Product?
        </h2>

        <p className="mt-2 text-center text-xs leading-5 text-slate-500 dark:text-slate-400">
          Are you sure you want to delete &quot;{productName}&quot;?
          Products used by transactions are archived instead so historical
          records remain intact.
        </p>

        <div className="mt-5 grid grid-cols-2 gap-2">
          <ProductButton
            variant="secondary"
            onClick={onCancel}
            disabled={loading}
          >
            Cancel
          </ProductButton>

          <ProductButton
            variant="danger"
            onClick={onConfirm}
            loading={loading}
          >
            Delete
          </ProductButton>
        </div>
      </div>
    </div>
  );
}

export function ProductEmptyState() {
  return (
    <div className="grid min-h-72 place-items-center p-8 text-center">
      <div>
        <div className="mx-auto grid size-14 place-items-center rounded-full bg-indigo-50 text-indigo-600 dark:bg-indigo-500/10">
          <PackageOpen className="size-6" />
        </div>

        <h3 className="mt-4 text-sm font-semibold">No products found</h3>

        <p className="mt-1 text-xs text-slate-500">
          Add your first product to start managing inventory.
        </p>

        <a
          href="/products/add"
          className="mt-4 inline-flex h-9 items-center rounded-md bg-indigo-600 px-4 text-xs font-medium text-white"
        >
          Add Product
        </a>
      </div>
    </div>
  );
}

export function ProductSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <div className="space-y-3 p-4">
      {Array.from({ length: rows }).map((_, index) => (
        <div
          key={index}
          className="h-11 animate-pulse rounded-lg bg-slate-100 dark:bg-slate-800"
        />
      ))}
    </div>
  );
}

export function useProductToast() {
  const [toast, setToast] = useState<{
    message: string;
    type: "success" | "error";
  } | null>(null);

  return {
    toast,
    success(message: string) {
      setToast({ message, type: "success" });
    },
    error(message: string) {
      setToast({ message, type: "error" });
    },
    clear() {
      setToast(null);
    },
  };
}
