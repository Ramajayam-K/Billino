"use client";

import { Minus, Plus, Trash2, UserRound } from "lucide-react";
import { calculateCart, formatMoney, minorToMoney } from "@/components/pos/pos-utils";
import type { PosCartItem, PosCustomer, ShopRole } from "@/types/pos";
import { cn } from "@/lib/utils";

export function CartPanel({
  customer,
  items,
  invoiceDiscount,
  notes,
  role,
  onCustomer,
  onQuickAdd,
  onChangeItem,
  onRemove,
  onDiscount,
  onNotes,
  onClear,
}: {
  customer: PosCustomer | null;
  items: PosCartItem[];
  invoiceDiscount: string;
  notes: string;
  role: ShopRole;
  onCustomer: () => void;
  onQuickAdd: () => void;
  onChangeItem: (index: number, patch: Partial<PosCartItem>) => void;
  onRemove: (index: number) => void;
  onDiscount: (value: string) => void;
  onNotes: (value: string) => void;
  onClear: () => void;
}) {
  const totals = calculateCart(items, invoiceDiscount);
  const canOverridePrice = ["owner", "admin", "manager"].includes(role);

  return (
    <section className="min-w-0 rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900/70">
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 p-3 dark:border-slate-800">
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <span className="grid size-9 shrink-0 place-items-center rounded-full bg-indigo-50 text-indigo-600 dark:bg-indigo-500/10 dark:text-indigo-300"><UserRound className="size-4" /></span>
          <div className="min-w-0"><p className="truncate text-xs font-semibold">{customer?.name ?? "Walk-in Customer"}</p><p className="truncate text-[9px] text-slate-400">{customer ? customer.mobile || customer.email || "Customer selected" : "No customer selected"}</p></div>
        </div>
        <button type="button" onClick={onCustomer} className="h-8 rounded-md border border-slate-200 px-2.5 text-[10px] font-medium text-indigo-600 dark:border-slate-700 dark:text-indigo-300">{customer ? "Change" : "Select Customer"}</button>
        <button type="button" onClick={onQuickAdd} className="h-8 rounded-md border border-slate-200 px-2.5 text-[10px] font-medium dark:border-slate-700">+ Quick Add</button>
      </div>

      {items.length === 0 ? (
        <div className="grid min-h-72 place-items-center p-8 text-center"><div><div className="mx-auto grid size-12 place-items-center rounded-full bg-slate-100 text-slate-400 dark:bg-slate-800"><Plus className="size-5" /></div><p className="mt-3 text-sm font-semibold">Cart is empty</p><p className="mt-1 text-xs text-slate-400">Search or scan a product to start a new sale.</p></div></div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[670px] text-left">
            <thead className="border-b border-slate-200 bg-slate-50/70 text-[9px] uppercase tracking-wide text-slate-400 dark:border-slate-800 dark:bg-slate-950/30"><tr><th className="px-3 py-2.5">Product</th><th className="px-2 py-2.5 text-center">Qty</th><th className="px-2 py-2.5">Rate</th><th className="px-2 py-2.5">Discount %</th><th className="px-2 py-2.5">Tax</th><th className="px-2 py-2.5 text-right">Total</th><th className="px-2 py-2.5"></th></tr></thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {items.map((item, index) => {
                const line = totals.lines[index];
                const stock = Number(item.stock);
                const insufficient = Number(item.quantity) > stock;
                return (
                  <tr key={item.productId} className="text-[10px]">
                    <td className="px-3 py-3"><p className="max-w-40 font-medium text-slate-800 dark:text-slate-100">{item.name}</p><p className="mt-0.5 text-[9px] text-slate-400">{item.sku || item.barcode || "No SKU"}</p>{insufficient && <p className="mt-1 text-[9px] font-medium text-rose-500">Insufficient stock. Only {stock} available.</p>}</td>
                    <td className="px-2 py-3"><div className="mx-auto flex w-fit items-center rounded-md border border-slate-200 dark:border-slate-700"><button type="button" aria-label="Decrease quantity" onClick={() => onChangeItem(index, { quantity: String(Math.max(0.001, Number(item.quantity) - 1)) })} className="grid size-7 place-items-center"><Minus className="size-3" /></button><input aria-label={`Quantity for ${item.name}`} value={item.quantity} onChange={(event) => onChangeItem(index, { quantity: event.target.value.replace(/[^\d.]/g, "") })} className="h-7 w-12 border-x border-slate-200 bg-transparent text-center text-[10px] outline-none dark:border-slate-700" /><button type="button" aria-label="Increase quantity" onClick={() => onChangeItem(index, { quantity: String(Number(item.quantity || 0) + 1) })} className="grid size-7 place-items-center"><Plus className="size-3" /></button></div></td>
                    <td className="px-2 py-3"><div className="relative"><span className="absolute left-2 top-1/2 -translate-y-1/2 text-[9px] text-slate-400">₹</span><input value={item.unitPrice} readOnly={!canOverridePrice} title={canOverridePrice ? "Change selling price" : "Price changes require manager permission"} onChange={(event) => onChangeItem(index, { unitPrice: event.target.value.replace(/[^\d.]/g, "") })} className={cn("h-8 w-20 rounded-md border border-slate-200 bg-transparent pl-5 pr-1 text-[10px] outline-none focus:border-indigo-500 dark:border-slate-700", !canOverridePrice && "cursor-not-allowed opacity-70")} /></div></td>
                    <td className="px-2 py-3"><input value={item.discountPercent} onChange={(event) => onChangeItem(index, { discountPercent: event.target.value.replace(/[^\d.]/g, "") })} className="h-8 w-16 rounded-md border border-slate-200 bg-transparent px-2 text-[10px] outline-none focus:border-indigo-500 dark:border-slate-700" /></td>
                    <td className="px-2 py-3 text-slate-500">{Number(item.taxRate).toFixed(2).replace(/\.?0+$/, "")}%</td>
                    <td className="px-2 py-3 text-right font-semibold">{formatMoney(minorToMoney(line?.totalMinor ?? 0))}</td>
                    <td className="px-2 py-3"><button type="button" onClick={() => onRemove(index)} aria-label={`Remove ${item.name}`} className="grid size-7 place-items-center rounded-md text-slate-400 hover:bg-rose-50 hover:text-rose-500 dark:hover:bg-rose-500/10"><Trash2 className="size-3.5" /></button></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <div className="flex flex-col gap-3 border-t border-slate-200 p-3 dark:border-slate-800 sm:flex-row sm:items-center">
        <input value={notes} onChange={(event) => onNotes(event.target.value)} placeholder="+ Add note" className="h-8 min-w-0 flex-1 rounded-md border border-transparent bg-slate-50 px-3 text-[10px] outline-none focus:border-indigo-400 dark:bg-slate-950/40" />
        <div className="flex items-center gap-2"><span className="text-[10px] text-slate-400">Invoice Discount</span><div className="relative"><span className="absolute left-2 top-1/2 -translate-y-1/2 text-[9px] text-slate-400">₹</span><input value={invoiceDiscount} onChange={(event) => onDiscount(event.target.value.replace(/[^\d.]/g, ""))} className="h-8 w-24 rounded-md border border-slate-200 bg-transparent pl-5 pr-2 text-[10px] outline-none focus:border-indigo-500 dark:border-slate-700" /></div><button type="button" onClick={onClear} disabled={items.length === 0} className="h-8 rounded-md px-2.5 text-[10px] text-slate-500 hover:bg-slate-100 disabled:opacity-50 dark:hover:bg-slate-800">Clear Cart</button></div>
      </div>
    </section>
  );
}
