"use client";

import { ArrowRight, LockKeyhole } from "lucide-react";
import { calculateCart, formatMoney, minorToMoney } from "@/components/pos/pos-utils";
import type { PosCartItem } from "@/types/pos";

export function BillSummary({ items, invoiceDiscount, onPay, disabled }: { items: PosCartItem[]; invoiceDiscount: string; onPay: () => void; disabled?: boolean }) {
  const totals = calculateCart(items, invoiceDiscount);
  return (
    <aside className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70">
      <h2 className="text-xs font-semibold">Bill Summary</h2>
      <div className="mt-4 space-y-3 text-[10px]">
        <div className="flex justify-between gap-3"><span className="text-slate-400">Subtotal ({items.length} items)</span><span className="font-medium">{formatMoney(minorToMoney(totals.subtotal))}</span></div>
        <div className="flex justify-between gap-3"><span className="text-slate-400">Item Discount</span><span className="font-medium text-emerald-600">- {formatMoney(minorToMoney(totals.itemDiscount))}</span></div>
        <div className="flex justify-between gap-3"><span className="text-slate-400">Invoice Discount</span><span className="font-medium text-emerald-600">- {formatMoney(minorToMoney(totals.invoiceDiscount))}</span></div>
        <div className="flex justify-between gap-3"><span className="text-slate-400">Tax / GST</span><span className="font-medium">{formatMoney(minorToMoney(totals.tax))}</span></div>
        <div className="flex justify-between gap-3"><span className="text-slate-400">Round Off</span><span className="font-medium">{totals.roundOff >= 0 ? "+ " : "- "}{formatMoney(minorToMoney(Math.abs(totals.roundOff)))}</span></div>
      </div>
      <div className="mt-4 border-t border-dashed border-slate-300 pt-4 text-right dark:border-slate-700"><p className="text-[9px] text-slate-400">Grand Total</p><p className="mt-1 text-2xl font-bold tracking-tight text-indigo-600 dark:text-indigo-400">{formatMoney(minorToMoney(totals.grandTotal))}</p></div>
      <button type="button" onClick={onPay} disabled={disabled || items.length === 0} className="mt-4 flex h-12 w-full items-center justify-center gap-3 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 text-sm font-semibold text-white shadow-lg shadow-indigo-500/15 transition hover:from-indigo-700 hover:to-violet-700 disabled:pointer-events-none disabled:opacity-50">Pay {formatMoney(minorToMoney(totals.grandTotal))}<ArrowRight className="size-4" /></button>
      <p className="mt-3 flex items-center justify-center gap-1.5 text-[9px] text-slate-400"><LockKeyhole className="size-3" /> Secure billing. Stock updates are transactional.</p>
    </aside>
  );
}
