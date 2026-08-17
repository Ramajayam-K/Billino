"use client";

import { SlidersHorizontal, X } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/primitives";
import { StockAdjustmentForm } from "@/components/inventory/stock-adjustment-form";
import type { InventoryProductDetail } from "@/types/inventory";

export function StockAdjustmentDrawer({ product }: { product: InventoryProductDetail }) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <Button type="button" size="sm" onClick={() => setOpen(true)}>
        <SlidersHorizontal className="size-3.5" /> Adjust Stock
      </Button>
      {open && (
        <div className="fixed inset-0 z-[70]">
          <button type="button" className="absolute inset-0 bg-slate-950/45" onClick={() => setOpen(false)} aria-label="Close stock adjustment" />
          <aside className="absolute inset-y-0 right-0 w-full max-w-md overflow-y-auto border-l border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-[#0b1a26]">
            <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-200 bg-white px-5 py-4 dark:border-slate-800 dark:bg-[#0b1a26]">
              <div>
                <h2 className="text-sm font-semibold">Adjust Stock</h2>
                <p className="mt-0.5 text-[10px] text-slate-400">Create an audited inventory movement.</p>
              </div>
              <button type="button" onClick={() => setOpen(false)} className="grid size-8 place-items-center rounded-md hover:bg-slate-100 dark:hover:bg-slate-800"><X className="size-4" /></button>
            </div>
            <div className="p-5">
              <StockAdjustmentForm product={product} onCancel={() => setOpen(false)} onSuccess={() => setOpen(false)} />
            </div>
          </aside>
        </div>
      )}
    </>
  );
}
