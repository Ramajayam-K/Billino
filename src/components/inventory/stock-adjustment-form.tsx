"use client";

import { AlertTriangle, Minus, Plus, Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, useTransition } from "react";
import { Button, Field, Input, Textarea } from "@/components/ui/primitives";
import { useBillnivo } from "@/providers/billnivo-provider";
import {
  adjustStockAction,
  searchAdjustmentProductsAction,
} from "@/services/inventory/mutations";
import type {
  AdjustmentDirection,
  AdjustmentReason,
  InventoryProductDetail,
  ProductAdjustmentSearchItem,
} from "@/types/inventory";
import { formatNumber } from "@/components/inventory/inventory-ui";

const decreaseReasons: Array<{ value: AdjustmentReason; label: string }> = [
  { value: "correction", label: "Correction" },
  { value: "damaged", label: "Damaged" },
  { value: "lost", label: "Lost" },
  { value: "expired", label: "Expired" },
  { value: "other", label: "Other" },
];

const increaseReasons: Array<{ value: AdjustmentReason; label: string }> = [
  { value: "correction", label: "Correction" },
  { value: "return", label: "Return / Restock" },
  { value: "other", label: "Other" },
];

export function StockAdjustmentForm({
  product,
  allowProductSearch = false,
  onSuccess,
  onCancel,
}: {
  product?: InventoryProductDetail | ProductAdjustmentSearchItem | null;
  allowProductSearch?: boolean;
  onSuccess?: () => void;
  onCancel?: () => void;
}) {
  const router = useRouter();
  const { addToast } = useBillnivo();
  const [pending, startTransition] = useTransition();
  const [selected, setSelected] = useState<ProductAdjustmentSearchItem | InventoryProductDetail | null>(product ?? null);
  const [direction, setDirection] = useState<AdjustmentDirection>("increase");
  const [quantity, setQuantity] = useState("1");
  const [reason, setReason] = useState<AdjustmentReason>("correction");
  const [notes, setNotes] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [search, setSearch] = useState("");
  const [results, setResults] = useState<ProductAdjustmentSearchItem[]>([]);
  const [searching, setSearching] = useState(false);

  useEffect(() => {
    if (!allowProductSearch || selected) return;
    const timer = window.setTimeout(async () => {
      setSearching(true);
      const result = await searchAdjustmentProductsAction(search);
      setResults(result.products);
      setSearching(false);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [allowProductSearch, search, selected]);

  useEffect(() => {
    setReason("correction");
  }, [direction]);

  const currentStock = Number(selected?.current_stock ?? 0);
  const quantityValue = Number(quantity || 0);
  const newStock = useMemo(
    () => currentStock + (direction === "increase" ? quantityValue : -quantityValue),
    [currentStock, direction, quantityValue],
  );
  const reasons = direction === "increase" ? increaseReasons : decreaseReasons;

  function submit() {
    if (!selected) {
      setErrors({ productId: "Select a product." });
      return;
    }

    startTransition(async () => {
      const result = await adjustStockAction({
        productId: selected.id,
        direction,
        quantity,
        reason,
        notes,
      });

      if (!result.ok) {
        setErrors(result.fieldErrors ?? {});
        addToast("Stock adjustment failed", "error", result.message);
        return;
      }

      setErrors({});
      addToast("Stock adjusted successfully", "success", `New stock: ${formatNumber(result.newStock ?? newStock)}`);
      router.refresh();
      onSuccess?.();
    });
  }

  return (
    <div className="space-y-4">
      {allowProductSearch && !selected ? (
        <div>
          <Field label="Product" required error={errors.productId}>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-slate-400" />
              <Input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search product, SKU or barcode" className="pl-9" />
            </div>
          </Field>
          <div className="mt-2 max-h-64 overflow-y-auto rounded-lg border border-slate-200 dark:border-slate-700">
            {searching ? (
              <p className="p-3 text-xs text-slate-400">Searching products…</p>
            ) : results.length ? (
              results.map((item) => (
                <button key={item.id} type="button" onClick={() => setSelected(item)} className="flex w-full items-center justify-between gap-3 border-b border-slate-100 px-3 py-2.5 text-left last:border-0 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/60">
                  <span>
                    <span className="block text-xs font-medium">{item.name}</span>
                    <span className="mt-0.5 block text-[10px] text-slate-400">{item.sku || item.barcode || "No SKU / barcode"}</span>
                  </span>
                  <span className="text-[10px] text-slate-500">{formatNumber(item.current_stock)} {item.unit_name ?? ""}</span>
                </button>
              ))
            ) : (
              <p className="p-3 text-xs text-slate-400">No matching products.</p>
            )}
          </div>
        </div>
      ) : selected ? (
        <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-950/40">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-semibold">{selected.name}</p>
              <p className="mt-0.5 text-[10px] text-slate-400">SKU: {selected.sku || "—"}</p>
            </div>
            {allowProductSearch && (
              <button type="button" onClick={() => setSelected(null)} className="text-[10px] font-medium text-indigo-600 dark:text-indigo-300">Change</button>
            )}
          </div>
          <div className="mt-3 flex items-center justify-between text-[10px]">
            <span className="text-slate-400">Current Stock</span>
            <strong>{formatNumber(selected.current_stock)} {selected.unit_name ?? ""}</strong>
          </div>
        </div>
      ) : null}

      <div>
        <p className="mb-1.5 text-[11px] font-medium text-slate-600 dark:text-slate-300">Adjustment Type</p>
        <div className="grid grid-cols-2 gap-2">
          <button type="button" onClick={() => setDirection("increase")} className={`flex h-10 items-center justify-center gap-2 rounded-md border text-xs font-medium ${direction === "increase" ? "border-emerald-500 bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300" : "border-slate-200 dark:border-slate-700"}`}>
            <Plus className="size-4" /> Increase
          </button>
          <button type="button" onClick={() => setDirection("decrease")} className={`flex h-10 items-center justify-center gap-2 rounded-md border text-xs font-medium ${direction === "decrease" ? "border-rose-500 bg-rose-50 text-rose-700 dark:bg-rose-500/10 dark:text-rose-300" : "border-slate-200 dark:border-slate-700"}`}>
            <Minus className="size-4" /> Decrease
          </button>
        </div>
        {errors.direction && <p className="mt-1 text-[11px] text-rose-500">{errors.direction}</p>}
      </div>

      <Field label="Quantity" required error={errors.quantity}>
        <Input type="number" min="0.001" step="0.001" value={quantity} onChange={(event) => setQuantity(event.target.value)} />
      </Field>

      <Field label="Reason" required error={errors.reason}>
        <select value={reason} onChange={(event) => setReason(event.target.value as AdjustmentReason)} className="h-9 w-full rounded-md border border-slate-200 bg-white px-3 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950/60">
          {reasons.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
        </select>
      </Field>

      <Field label="Notes" error={errors.notes} hint={`${notes.length}/500`}>
        <Textarea maxLength={500} value={notes} onChange={(event) => setNotes(event.target.value)} placeholder="Add context for this stock movement…" />
      </Field>

      {selected && (
        <div className={`rounded-lg border px-3 py-2.5 text-xs ${newStock < 0 ? "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-500/20 dark:bg-rose-500/10 dark:text-rose-300" : "border-sky-200 bg-sky-50 text-sky-700 dark:border-sky-500/20 dark:bg-sky-500/10 dark:text-sky-300"}`}>
          <div className="flex items-center justify-between gap-3"><span>Current stock</span><strong>{formatNumber(currentStock)}</strong></div>
          <div className="mt-1 flex items-center justify-between gap-3"><span>New stock after adjustment</span><strong>{formatNumber(newStock)}</strong></div>
          {newStock < 0 && <p className="mt-2 flex items-center gap-1.5"><AlertTriangle className="size-3.5" /> Adjustment quantity cannot exceed available stock.</p>}
        </div>
      )}

      <div className="flex justify-end gap-2 border-t border-slate-200 pt-4 dark:border-slate-800">
        {onCancel && <Button type="button" variant="secondary" onClick={onCancel} disabled={pending}>Cancel</Button>}
        <Button type="button" loading={pending} disabled={!selected || newStock < 0} onClick={submit}>Save Adjustment</Button>
      </div>
    </div>
  );
}
