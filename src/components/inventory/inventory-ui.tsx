"use client";

import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  Boxes,
  PackageSearch,
} from "lucide-react";
import Link from "next/link";
import { cn } from "@/lib/utils";
import type { Numeric, StockTransactionType } from "@/types/inventory";

export function formatNumber(value: Numeric, maximumFractionDigits = 3) {
  return new Intl.NumberFormat("en-IN", { maximumFractionDigits }).format(
    Number(value ?? 0),
  );
}

export function formatMoney(value: Numeric) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(Number(value ?? 0));
}

export function stockStatus(current: Numeric, minimum: Numeric) {
  const currentValue = Number(current ?? 0);
  const minimumValue = Number(minimum ?? 0);
  if (currentValue <= 0) return "out_of_stock" as const;
  if (currentValue <= minimumValue) return "low_stock" as const;
  return "in_stock" as const;
}

export function StockStatusBadge({
  current,
  minimum,
}: {
  current: Numeric;
  minimum: Numeric;
}) {
  const status = stockStatus(current, minimum);
  const config = {
    in_stock: {
      label: "In Stock",
      className:
        "bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-400",
    },
    low_stock: {
      label: "Low Stock",
      className:
        "bg-amber-50 text-amber-600 dark:bg-amber-500/10 dark:text-amber-400",
    },
    out_of_stock: {
      label: "Out of Stock",
      className:
        "bg-rose-50 text-rose-600 dark:bg-rose-500/10 dark:text-rose-400",
    },
  }[status];

  return (
    <span
      className={cn(
        "inline-flex whitespace-nowrap rounded-full px-2 py-1 text-[10px] font-medium",
        config.className,
      )}
    >
      {config.label}
    </span>
  );
}

export function transactionLabel(type: StockTransactionType) {
  return (
    {
      opening: "Opening Stock",
      purchase: "Purchase",
      sale: "Sale",
      sales_return: "Sales Return",
      purchase_return: "Purchase Return",
      adjustment_in: "Adjustment In",
      adjustment_out: "Adjustment Out",
      damaged: "Damaged",
      lost: "Lost",
      expired: "Expired",
      transfer_in: "Transfer In",
      transfer_out: "Transfer Out",
    } satisfies Record<StockTransactionType, string>
  )[type];
}

export function MovementValue({ incoming, outgoing }: { incoming: Numeric; outgoing: Numeric }) {
  const valueIn = Number(incoming ?? 0);
  const valueOut = Number(outgoing ?? 0);

  if (valueIn > 0) {
    return (
      <span className="inline-flex items-center gap-1 font-medium text-emerald-600 dark:text-emerald-400">
        <ArrowUpRight className="size-3" />+{formatNumber(valueIn)}
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1 font-medium text-rose-600 dark:text-rose-400">
      <ArrowDownRight className="size-3" />-{formatNumber(valueOut)}
    </span>
  );
}

export function InventoryEmptyState({ filtered = false }: { filtered?: boolean }) {
  return (
    <div className="grid min-h-72 place-items-center px-6 py-12 text-center">
      <div>
        <div className="mx-auto grid size-16 place-items-center rounded-2xl bg-slate-100 text-slate-400 dark:bg-slate-800">
          {filtered ? <PackageSearch className="size-8" /> : <Boxes className="size-8" />}
        </div>
        <h3 className="mt-4 text-sm font-semibold text-slate-900 dark:text-white">
          {filtered ? "No matching inventory" : "No inventory found"}
        </h3>
        <p className="mx-auto mt-1 max-w-sm text-xs leading-5 text-slate-500 dark:text-slate-400">
          {filtered
            ? "Try changing your search or filters."
            : "Add products from Product Management to start tracking inventory."}
        </p>
        {!filtered && (
          <Link
            href="/products/add"
            className="mt-4 inline-flex h-9 items-center rounded-md bg-gradient-to-r from-indigo-600 to-violet-600 px-4 text-xs font-medium text-white"
          >
            Add Product
          </Link>
        )}
      </div>
    </div>
  );
}

export function LowStockAlert({ count }: { count: number }) {
  if (count <= 0) return null;
  return (
    <div className="mb-3 flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-700 dark:border-amber-500/20 dark:bg-amber-500/10 dark:text-amber-300">
      <AlertTriangle className="size-4 shrink-0" />
      <span><strong>{count}</strong> low stock item{count === 1 ? "" : "s"} require reordering soon.</span>
    </div>
  );
}
