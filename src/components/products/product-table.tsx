"use client";

import {
  Archive,
  Barcode,
  Eye,
  MoreVertical,
  Pencil,
  Trash2,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import {
  deleteProductAction,
  setProductActiveAction,
} from "@/services/products/mutations";
import type { ProductListItem } from "@/types/product";
import {
  ConfirmProductDialog,
  ProductEmptyState,
  ProductToast,
  StockBadge,
  useProductToast,
} from "@/components/products/product-ui";

function money(value: number) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(value);
}

export function ProductTable({
  products,
}: {
  products: ProductListItem[];
}) {
  const router = useRouter();
  const [selected, setSelected] = useState<string[]>([]);
  const [menuId, setMenuId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] =
    useState<ProductListItem | null>(null);
  const [pending, startTransition] = useTransition();
  const notification = useProductToast();

  const allSelected = useMemo(
    () => products.length > 0 && selected.length === products.length,
    [products, selected],
  );

  function toggleAll() {
    setSelected(allSelected ? [] : products.map((product) => product.id));
  }

  function toggleOne(id: string) {
    setSelected((current) =>
      current.includes(id)
        ? current.filter((value) => value !== id)
        : [...current, id],
    );
  }

  function archive(product: ProductListItem) {
    startTransition(async () => {
      const result = await setProductActiveAction(
        product.id,
        !product.is_active,
      );

      if (result.ok) {
        notification.success(result.message);
        router.refresh();
      } else {
        notification.error(result.message);
      }

      setMenuId(null);
    });
  }

  function remove() {
    if (!deleteTarget) return;

    startTransition(async () => {
      const result = await deleteProductAction(deleteTarget.id);

      if (result.ok) {
        notification.success(result.message);
        router.refresh();
      } else {
        notification.error(result.message);
      }

      setDeleteTarget(null);
      setMenuId(null);
    });
  }

  if (!products.length) {
    return <ProductEmptyState />;
  }

  return (
    <>
      {selected.length > 0 && (
        <div className="flex flex-wrap items-center gap-3 border-b border-indigo-100 bg-indigo-50 px-4 py-2 text-xs dark:border-indigo-500/20 dark:bg-indigo-500/10">
          <strong>{selected.length} selected</strong>

          <Link
            href={`/products/barcodes?ids=${encodeURIComponent(
              selected.join(","),
            )}`}
            className="ml-auto inline-flex items-center gap-1.5 font-medium text-indigo-600 dark:text-indigo-300"
          >
            <Barcode className="size-3.5" />
            Print selected barcodes
          </Link>
        </div>
      )}

      <div className="overflow-x-auto">
        <table className="w-full min-w-[1060px] border-collapse text-left">
          <thead>
            <tr className="border-b border-slate-200 dark:border-slate-800">
              <th className="w-10 px-3 py-3">
                <input
                  type="checkbox"
                  checked={allSelected}
                  onChange={toggleAll}
                  className="accent-indigo-600"
                  aria-label="Select all products"
                />
              </th>
              {[
                "Product",
                "SKU",
                "Barcode",
                "Category",
                "Brand",
                "Purchase Price",
                "Selling Price",
                "Current Stock",
                "Stock Value",
                "Status",
                "Actions",
              ].map((heading) => (
                <th
                  key={heading}
                  className="whitespace-nowrap px-3 py-3 text-[10px] font-semibold text-slate-500"
                >
                  {heading}
                </th>
              ))}
            </tr>
          </thead>

          <tbody>
            {products.map((product) => {
              const stockValue =
                Number(product.current_stock) *
                Number(product.purchase_price);

              return (
                <tr
                  key={product.id}
                  className="border-b border-slate-100 text-[11px] last:border-none hover:bg-slate-50/70 dark:border-slate-800 dark:hover:bg-slate-800/30"
                >
                  <td className="px-3 py-2.5">
                    <input
                      type="checkbox"
                      checked={selected.includes(product.id)}
                      onChange={() => toggleOne(product.id)}
                      className="accent-indigo-600"
                      aria-label={`Select ${product.name}`}
                    />
                  </td>

                  <td className="px-3 py-2.5">
                    <div className="flex min-w-[190px] items-center gap-2.5">
                      <div className="relative grid size-9 shrink-0 place-items-center overflow-hidden rounded-lg bg-slate-100 dark:bg-slate-800">
                        {product.image_url ? (
                          <Image
                            src={product.image_url}
                            alt={product.name}
                            fill
                            sizes="36px"
                            className="object-cover"
                            unoptimized
                          />
                        ) : (
                          <span className="text-xs font-bold text-indigo-500">
                            {product.name.charAt(0).toUpperCase()}
                          </span>
                        )}
                      </div>

                      <div className="min-w-0">
                        <Link
                          href={`/products/${product.id}`}
                          className="block max-w-[180px] truncate font-medium text-slate-800 hover:text-indigo-600 dark:text-slate-100"
                        >
                          {product.name}
                        </Link>

                        {!product.is_active && (
                          <span className="text-[9px] text-slate-400">
                            Inactive
                          </span>
                        )}
                      </div>
                    </div>
                  </td>

                  <td className="whitespace-nowrap px-3 py-2.5 text-slate-500">
                    {product.sku || "—"}
                  </td>

                  <td className="whitespace-nowrap px-3 py-2.5 text-slate-500">
                    {product.barcode || "—"}
                  </td>

                  <td className="whitespace-nowrap px-3 py-2.5 text-slate-500">
                    {product.category?.name || "—"}
                  </td>

                  <td className="whitespace-nowrap px-3 py-2.5 text-slate-500">
                    {product.brand?.name || "—"}
                  </td>

                  <td className="whitespace-nowrap px-3 py-2.5">
                    {money(Number(product.purchase_price))}
                  </td>

                  <td className="whitespace-nowrap px-3 py-2.5">
                    {money(Number(product.selling_price))}
                  </td>

                  <td className="whitespace-nowrap px-3 py-2.5">
                    {product.current_stock} {product.unit?.name ?? ""}
                  </td>

                  <td className="whitespace-nowrap px-3 py-2.5">
                    {money(stockValue)}
                  </td>

                  <td className="px-3 py-2.5">
                    <StockBadge
                      stock={Number(product.current_stock)}
                      minimum={Number(product.minimum_stock)}
                      trackStock={product.track_stock}
                    />
                  </td>

                  <td className="relative px-3 py-2.5">
                    <button
                      type="button"
                      onClick={() =>
                        setMenuId(menuId === product.id ? null : product.id)
                      }
                      className="grid size-8 place-items-center rounded-md border border-slate-200 text-slate-500 hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
                    >
                      <MoreVertical className="size-3.5" />
                    </button>

                    {menuId === product.id && (
                      <div className="absolute right-10 top-8 z-30 w-44 rounded-lg border border-slate-200 bg-white p-1 shadow-xl dark:border-slate-700 dark:bg-slate-900">
                        <Link
                          href={`/products/${product.id}`}
                          className="flex items-center gap-2 rounded-md px-3 py-2 text-xs hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          <Eye className="size-3.5" />
                          View
                        </Link>

                        <Link
                          href={`/products/${product.id}/edit`}
                          className="flex items-center gap-2 rounded-md px-3 py-2 text-xs hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          <Pencil className="size-3.5" />
                          Edit
                        </Link>

                        <button
                          type="button"
                          disabled={pending}
                          onClick={() => archive(product)}
                          className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-xs hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          <Archive className="size-3.5" />
                          {product.is_active ? "Archive" : "Activate"}
                        </button>

                        <button
                          type="button"
                          disabled={pending}
                          onClick={() => setDeleteTarget(product)}
                          className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-xs text-red-600 hover:bg-red-50 dark:hover:bg-red-500/10"
                        >
                          <Trash2 className="size-3.5" />
                          Delete
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <ConfirmProductDialog
        open={Boolean(deleteTarget)}
        productName={deleteTarget?.name ?? ""}
        loading={pending}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={remove}
      />

      {notification.toast && (
        <ProductToast
          {...notification.toast}
          onClose={notification.clear}
        />
      )}
    </>
  );
}
