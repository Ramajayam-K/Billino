import { Inbox } from "lucide-react";
import Link from "next/link";
import { MovementValue, formatNumber, transactionLabel } from "@/components/inventory/inventory-ui";
import type { StockLedgerEntry } from "@/types/inventory";

function dateTime(value: string) {
  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
}

export function StockLedgerTable({ entries, showProduct = false }: { entries: StockLedgerEntry[]; showProduct?: boolean }) {
  if (!entries.length) {
    return (
      <div className="grid min-h-56 place-items-center p-8 text-center">
        <div>
          <Inbox className="mx-auto size-8 text-slate-300" />
          <p className="mt-3 text-sm font-medium">No stock movements found</p>
          <p className="mt-1 text-xs text-slate-400">Stock ledger entries will appear here after inventory changes.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[930px] border-collapse text-left">
        <thead>
          <tr className="border-b border-slate-200 bg-slate-50/70 text-[9px] uppercase tracking-wide text-slate-400 dark:border-slate-800 dark:bg-slate-950/30">
            <th className="px-3 py-3 font-medium">Date</th>
            {showProduct && <th className="px-3 py-3 font-medium">Product</th>}
            <th className="px-3 py-3 font-medium">Transaction Type</th>
            <th className="px-3 py-3 font-medium">Reference</th>
            <th className="px-3 py-3 font-medium">Movement</th>
            <th className="px-3 py-3 font-medium">Balance</th>
            <th className="px-3 py-3 font-medium">User</th>
            <th className="px-3 py-3 font-medium">Notes</th>
          </tr>
        </thead>
        <tbody>
          {entries.map((entry) => (
            <tr key={entry.id} className="border-b border-slate-100 text-[10px] last:border-0 dark:border-slate-800/70">
              <td className="whitespace-nowrap px-3 py-2.5 text-slate-500 dark:text-slate-400">{dateTime(entry.created_at)}</td>
              {showProduct && (
                <td className="px-3 py-2.5">
                  <Link href={`/inventory/${entry.product_id}`} className="font-medium text-slate-800 hover:text-indigo-600 dark:text-slate-100">{entry.product_name}</Link>
                  <p className="mt-0.5 text-[9px] text-slate-400">{entry.sku || "No SKU"}</p>
                </td>
              )}
              <td className="whitespace-nowrap px-3 py-2.5 font-medium">{transactionLabel(entry.transaction_type)}</td>
              <td className="whitespace-nowrap px-3 py-2.5 text-slate-500 dark:text-slate-400">{entry.reference_number || "—"}</td>
              <td className="px-3 py-2.5"><MovementValue incoming={entry.quantity_in} outgoing={entry.quantity_out} /></td>
              <td className="whitespace-nowrap px-3 py-2.5 font-medium">{formatNumber(entry.balance_after)}</td>
              <td className="whitespace-nowrap px-3 py-2.5 text-slate-500 dark:text-slate-400">{entry.created_by_name || "System"}</td>
              <td className="max-w-[240px] truncate px-3 py-2.5 text-slate-500 dark:text-slate-400" title={entry.notes ?? ""}>{entry.notes || "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
