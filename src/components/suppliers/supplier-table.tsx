"use client";

import {
  Eye,
  MoreVertical,
  Pencil,
  Trash2,
} from "lucide-react";
import Link from "next/link";
import {
  useRouter,
} from "next/navigation";
import {
  useState,
  useTransition,
} from "react";
import type {
  SupplierSummary,
} from "@/types/supplier-purchase";
import {
  deleteSupplierAction,
} from "@/services/supplier-purchases/mutations";
import { money } from "@/lib/money";
import {
  ActiveBadge,
  ConfirmDialog,
  EmptyState,
  ModuleToast,
  useModuleToast,
} from "@/components/supplier-purchases/module-ui";

export function SupplierTable({
  suppliers,
}: {
  suppliers: SupplierSummary[];
}) {
  const router = useRouter();

  const [menuId, setMenuId] =
    useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] =
    useState<SupplierSummary | null>(
      null,
    );

  const [pending, startTransition] =
    useTransition();

  const notification =
    useModuleToast();

  if (!suppliers.length) {
    return (
      <EmptyState
        title="No suppliers found"
        description="Add your first supplier to start tracking purchases and payables."
        action={
          <Link
            href="/suppliers/add"
            className="inline-flex h-9 items-center rounded-md bg-indigo-600 px-4 text-xs font-medium text-white"
          >
            Add Supplier
          </Link>
        }
      />
    );
  }

  function removeSupplier() {
    if (!deleteTarget) {
      return;
    }

    startTransition(async () => {
      const result =
        await deleteSupplierAction(
          deleteTarget.id,
        );

      if (result.ok) {
        notification.success(
          result.message,
        );
        router.refresh();
      } else {
        notification.error(
          result.message,
        );
      }

      setDeleteTarget(null);
      setMenuId(null);
    });
  }

  return (
    <>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[920px]">
          <thead>
            <tr className="border-b border-slate-200 dark:border-slate-800">
              {[
                "Supplier",
                "Contact",
                "GST/Tax ID",
                "Total Purchases",
                "Paid",
                "Outstanding",
                "Status",
                "Actions",
              ].map((heading) => (
                <th
                  key={heading}
                  className="px-4 py-3 text-left text-[10px] font-semibold text-slate-500"
                >
                  {heading}
                </th>
              ))}
            </tr>
          </thead>

          <tbody>
            {suppliers.map(
              (supplier) => (
                <tr
                  key={supplier.id}
                  className="border-b border-slate-100 text-[11px] last:border-none hover:bg-slate-50/60 dark:border-slate-800 dark:hover:bg-slate-800/30"
                >
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2.5">
                      <div className="grid size-8 shrink-0 place-items-center rounded-full border border-indigo-200 bg-indigo-50 text-[10px] font-bold text-indigo-600 dark:border-indigo-500/20 dark:bg-indigo-500/10">
                        {supplier.name
                          .split(" ")
                          .slice(0, 2)
                          .map(
                            (part) =>
                              part[0],
                          )
                          .join("")
                          .toUpperCase()}
                      </div>

                      <div>
                        <Link
                          href={`/suppliers/${supplier.id}`}
                          className="font-medium text-slate-800 hover:text-indigo-600 dark:text-slate-100"
                        >
                          {supplier.name}
                        </Link>

                        {supplier.address && (
                          <p className="mt-0.5 max-w-[210px] truncate text-[9px] text-slate-400">
                            {
                              supplier.address
                            }
                          </p>
                        )}
                      </div>
                    </div>
                  </td>

                  <td className="px-4 py-3">
                    <p className="text-slate-700 dark:text-slate-200">
                      {supplier.contact_person ||
                        "—"}
                    </p>
                    <p className="mt-0.5 text-[9px] text-slate-400">
                      {supplier.mobile ||
                        supplier.email ||
                        "—"}
                    </p>
                  </td>

                  <td className="px-4 py-3 text-slate-500">
                    {supplier.gst_number ||
                      supplier.tax_number ||
                      "—"}
                  </td>

                  <td className="px-4 py-3">
                    {money(
                      supplier.total_purchases,
                    )}
                  </td>

                  <td className="px-4 py-3">
                    {money(
                      supplier.total_paid,
                    )}
                  </td>

                  <td className="px-4 py-3 font-medium">
                    {money(
                      supplier.outstanding,
                    )}
                  </td>

                  <td className="px-4 py-3">
                    <ActiveBadge
                      active={
                        supplier.is_active
                      }
                    />
                  </td>

                  <td className="relative px-4 py-3">
                    <button
                      type="button"
                      onClick={() =>
                        setMenuId(
                          menuId ===
                            supplier.id
                            ? null
                            : supplier.id,
                        )
                      }
                      className="grid size-8 place-items-center rounded-md border border-slate-200 hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
                    >
                      <MoreVertical className="size-3.5" />
                    </button>

                    {menuId ===
                      supplier.id && (
                      <div className="absolute right-12 top-8 z-30 w-40 rounded-lg border border-slate-200 bg-white p-1 shadow-xl dark:border-slate-700 dark:bg-slate-900">
                        <Link
                          href={`/suppliers/${supplier.id}`}
                          className="flex items-center gap-2 rounded px-3 py-2 text-xs hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          <Eye className="size-3.5" />
                          View
                        </Link>

                        <Link
                          href={`/suppliers/${supplier.id}/edit`}
                          className="flex items-center gap-2 rounded px-3 py-2 text-xs hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          <Pencil className="size-3.5" />
                          Edit
                        </Link>

                        <button
                          type="button"
                          onClick={() =>
                            setDeleteTarget(
                              supplier,
                            )
                          }
                          className="flex w-full items-center gap-2 rounded px-3 py-2 text-left text-xs text-red-600 hover:bg-red-50 dark:hover:bg-red-500/10"
                        >
                          <Trash2 className="size-3.5" />
                          Delete / Archive
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              ),
            )}
          </tbody>
        </table>
      </div>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Supplier?"
        description={
          deleteTarget
            ? `Are you sure you want to delete "${deleteTarget.name}"? If purchase history exists, Billnivo will archive the supplier instead of deleting historical data.`
            : ""
        }
        confirmText="Delete"
        loading={pending}
        onCancel={() =>
          setDeleteTarget(null)
        }
        onConfirm={removeSupplier}
      />

      {notification.toast && (
        <ModuleToast
          {...notification.toast}
          onClose={
            notification.clear
          }
        />
      )}
    </>
  );
}
