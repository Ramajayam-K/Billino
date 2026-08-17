import { ArrowLeft, ListChecks } from "lucide-react";
import Link from "next/link";
import { InventoryPagination } from "@/components/inventory/pagination";
import { LedgerFilters } from "@/components/inventory/ledger-filters";
import { StockLedgerTable } from "@/components/inventory/stock-ledger-table";
import { Card } from "@/components/ui/primitives";
import { getStockLedger } from "@/services/inventory/queries";
import type { StockTransactionType } from "@/types/inventory";

export default async function InventoryLedgerPage({ searchParams }: { searchParams: Promise<{ query?: string; type?: string; page?: string }> }) {
  const params = await searchParams;
  const ledger = await getStockLedger({
    query: params.query,
    transactionType: (params.type as StockTransactionType | "all" | undefined) ?? "all",
    page: Number(params.page ?? 1),
    pageSize: 25,
  });

  return (
    <div className="min-h-[calc(100vh-3.5rem)] bg-slate-50 p-3 dark:bg-[#071521] sm:p-4 md:p-5">
      <div className="mx-auto max-w-[1500px]">
        <div className="mb-4 flex items-end justify-between gap-3">
          <div><div className="mb-2 flex items-center gap-2 text-[10px] text-slate-400"><span>Home</span><span>›</span><span>Inventory</span><span>›</span><span>Stock Ledger</span></div><h1 className="flex items-center gap-2 text-xl font-semibold"><ListChecks className="size-5 text-indigo-500" /> Stock Ledger</h1><p className="mt-1 text-[11px] text-slate-400">Complete inventory movement history for your shop.</p></div>
          <Link href="/inventory" className="inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 text-xs dark:border-slate-700 dark:bg-slate-900"><ArrowLeft className="size-3.5" /> Inventory</Link>
        </div>
        <Card className="overflow-hidden shadow-sm">
          <LedgerFilters />
          <StockLedgerTable entries={ledger.entries} showProduct />
          <InventoryPagination pathname="/inventory/ledger" params={{ query: params.query, type: params.type, page: params.page }} page={ledger.page} pageSize={ledger.pageSize} count={ledger.count} totalPages={ledger.totalPages} />
        </Card>
      </div>
    </div>
  );
}
