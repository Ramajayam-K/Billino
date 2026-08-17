import { Eye, MoreVertical } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { InventoryEmptyState, StockStatusBadge } from "@/components/inventory/inventory-ui";
import { formatMoney, formatNumber } from "@/lib/format";
import type { InventoryListItem } from "@/types/inventory";

export function InventoryTable({
  products,
  filtered,
}: {
  products: InventoryListItem[];
  filtered: boolean;
}) {
  if (!products.length) return <InventoryEmptyState filtered={filtered} />;

  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[1080px] border-collapse text-left">
        <thead>
          <tr className="border-b border-slate-200 bg-slate-50/70 text-[9px] uppercase tracking-wide text-slate-400 dark:border-slate-800 dark:bg-slate-950/30">
            {["Product", "SKU", "Category", "Available Stock", "Purchase Cost", "Selling Price", "Stock Investment", "Reorder Level", "Status", "Actions"].map((heading) => (
              <th key={heading} className="whitespace-nowrap px-3 py-3 font-medium">{heading}</th>
            ))}
          </tr>
        </thead>

        <tbody>
          {products.map((product) => (
            <tr key={product.id} className="border-b border-slate-100 text-[11px] last:border-0 hover:bg-slate-50/70 dark:border-slate-800/70 dark:hover:bg-slate-800/30">
              <td className="px-3 py-2.5">
                <Link href={`/inventory/${product.id}`} className="flex items-center gap-2.5">
                  <div className="relative grid size-8 shrink-0 place-items-center overflow-hidden rounded-md bg-slate-100 text-[9px] font-semibold text-slate-400 dark:bg-slate-800">
                    {product.image_url ? (
                      <Image src={product.image_url} alt="" fill sizes="32px" className="object-cover" />
                    ) : (
                      product.name.slice(0, 2).toUpperCase()
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="max-w-[190px] truncate font-medium text-slate-800 dark:text-slate-100">{product.name}</p>
                    {product.barcode && <p className="mt-0.5 max-w-[190px] truncate text-[9px] text-slate-400">{product.barcode}</p>}
                  </div>
                </Link>
              </td>
              <td className="px-3 py-2.5 text-slate-500 dark:text-slate-400">{product.sku || "—"}</td>
              <td className="px-3 py-2.5 text-slate-500 dark:text-slate-400">{product.category_name || "—"}</td>
              <td className="px-3 py-2.5 font-medium">{formatNumber(product.current_stock)} {product.unit_name ?? ""}</td>
              <td className="px-3 py-2.5">{formatMoney(product.purchase_price)}</td>
              <td className="px-3 py-2.5">{formatMoney(product.selling_price)}</td>
              <td className="px-3 py-2.5 font-medium">{formatMoney(product.stock_investment)}</td>
              <td className="px-3 py-2.5">{formatNumber(product.minimum_stock)} {product.unit_name ?? ""}</td>
              <td className="px-3 py-2.5"><StockStatusBadge current={product.current_stock} minimum={product.minimum_stock} /></td>
              <td className="px-3 py-2.5">
                <Link href={`/inventory/${product.id}`} className="inline-flex size-8 items-center justify-center rounded-md border border-slate-200 text-slate-500 hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800" title="View stock detail">
                  <Eye className="size-3.5" />
                  <span className="sr-only">View {product.name}</span>
                </Link>
                <span className="ml-1 inline-flex size-8 items-center justify-center text-slate-300"><MoreVertical className="size-3.5" /></span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
