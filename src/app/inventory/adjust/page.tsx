import { ArrowLeft, SlidersHorizontal } from "lucide-react";
import Link from "next/link";
import { StockAdjustmentForm } from "@/components/inventory/stock-adjustment-form";
import { Card } from "@/components/ui/primitives";
import { requireInventoryContext } from "@/services/inventory/auth";

export default async function AdjustInventoryPage() {
  await requireInventoryContext("adjust");

  return (
    <div className="min-h-[calc(100vh-3.5rem)] bg-slate-50 p-3 dark:bg-[#071521] sm:p-4 md:p-5">
      <div className="mx-auto max-w-2xl">
        <div className="mb-4 flex items-end justify-between gap-3">
          <div><div className="mb-2 flex items-center gap-2 text-[10px] text-slate-400"><span>Inventory</span><span>›</span><span>Adjust Stock</span></div><h1 className="flex items-center gap-2 text-xl font-semibold"><SlidersHorizontal className="size-5 text-indigo-500" /> Adjust Stock</h1><p className="mt-1 text-[11px] text-slate-400">Increase or decrease inventory with a permanent audit trail.</p></div>
          <Link href="/inventory" className="inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 text-xs dark:border-slate-700 dark:bg-slate-900"><ArrowLeft className="size-3.5" /> Inventory</Link>
        </div>
        <Card className="p-4 shadow-sm sm:p-5"><StockAdjustmentForm allowProductSearch /></Card>
      </div>
    </div>
  );
}
