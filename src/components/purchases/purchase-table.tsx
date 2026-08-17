"use client";

import {
  Eye,
  MoreVertical,
  Pencil,
} from "lucide-react";
import Link from "next/link";
import {
  useState,
} from "react";
import type {
  PurchaseListItem,
} from "@/types/supplier-purchase";
import { money } from "@/lib/money";
import {
  EmptyState,
  PaymentStatusBadge,
} from "@/components/supplier-purchases/module-ui";

export function PurchaseTable({
  purchases,
}: {
  purchases: PurchaseListItem[];
}) {
  const [menuId, setMenuId] =
    useState<string | null>(null);

  if (!purchases.length) {
    return (
      <EmptyState
        title="No purchases found"
        description="Record your first supplier purchase to update stock and payables."
        action={
          <Link
            href="/purchases/add"
            className="inline-flex h-9 items-center rounded-md bg-indigo-600 px-4 text-xs font-medium text-white"
          >
            New Purchase
          </Link>
        }
      />
    );
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[950px]">
        <thead>
          <tr className="border-b border-slate-200 dark:border-slate-800">
            {[
              "Purchase Number",
              "Date",
              "Supplier",
              "Items",
              "Total",
              "Paid",
              "Due",
              "Payment Status",
              "Actions",
            ].map((heading) => (
              <th
                key={heading}
                className="px-3 py-3 text-left text-[10px] font-semibold text-slate-500"
              >
                {heading}
              </th>
            ))}
          </tr>
        </thead>

        <tbody>
          {purchases.map(
            (purchase) => (
              <tr
                key={purchase.id}
                className="border-b border-slate-100 text-[10px] last:border-none hover:bg-slate-50/60 dark:border-slate-800 dark:hover:bg-slate-800/30"
              >
                <td className="px-3 py-3">
                  <Link
                    href={`/purchases/${purchase.id}`}
                    className="font-medium text-indigo-600 dark:text-indigo-400"
                  >
                    {
                      purchase.purchase_number
                    }
                  </Link>

                  {purchase.supplier_invoice_number && (
                    <p className="mt-0.5 text-[8px] text-slate-400">
                      Supplier:{" "}
                      {
                        purchase.supplier_invoice_number
                      }
                    </p>
                  )}
                </td>

                <td className="whitespace-nowrap px-3 py-3 text-slate-500">
                  {new Intl.DateTimeFormat(
                    "en-IN",
                    {
                      dateStyle:
                        "medium",
                    },
                  ).format(
                    new Date(`${purchase.purchase_date}T00:00:00`),
                  )}
                </td>

                <td className="px-3 py-3">
                  {
                    purchase.supplier_name
                  }
                </td>

                <td className="px-3 py-3">
                  {
                    purchase.item_count
                  }
                </td>

                <td className="whitespace-nowrap px-3 py-3 font-medium">
                  {money(
                    purchase.total_amount,
                  )}
                </td>

                <td className="whitespace-nowrap px-3 py-3">
                  {money(
                    purchase.paid_amount,
                  )}
                </td>

                <td className="whitespace-nowrap px-3 py-3">
                  {money(
                    purchase.due_amount,
                  )}
                </td>

                <td className="px-3 py-3">
                  {purchase.status ===
                  "cancelled" ? (
                    <span className="rounded bg-slate-100 px-2 py-1 text-[9px] text-slate-500 dark:bg-slate-800">
                      Cancelled
                    </span>
                  ) : (
                    <PaymentStatusBadge
                      status={
                        purchase.payment_status
                      }
                    />
                  )}
                </td>

                <td className="relative px-3 py-3">
                  <button
                    type="button"
                    onClick={() =>
                      setMenuId(
                        menuId ===
                          purchase.id
                          ? null
                          : purchase.id,
                      )
                    }
                    className="grid size-8 place-items-center rounded-md border border-slate-200 hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
                  >
                    <MoreVertical className="size-3.5" />
                  </button>

                  {menuId ===
                    purchase.id && (
                    <div className="absolute right-10 top-9 z-30 w-36 rounded-lg border border-slate-200 bg-white p-1 shadow-xl dark:border-slate-700 dark:bg-slate-900">
                      <Link
                        href={`/purchases/${purchase.id}`}
                        className="flex items-center gap-2 rounded px-3 py-2 text-xs hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        <Eye className="size-3.5" />
                        View
                      </Link>

                      {purchase.status !==
                        "cancelled" && (
                        <Link
                          href={`/purchases/${purchase.id}/edit`}
                          className="flex items-center gap-2 rounded px-3 py-2 text-xs hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          <Pencil className="size-3.5" />
                          Edit
                        </Link>
                      )}
                    </div>
                  )}
                </td>
              </tr>
            ),
          )}
        </tbody>
      </table>
    </div>
  );
}
