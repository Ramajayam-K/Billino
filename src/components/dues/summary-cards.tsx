import { AlertCircle, HandCoins, ReceiptIndianRupee, WalletCards } from "lucide-react";
import { Card } from "@/components/ui/primitives";
import { formatMoney } from "@/components/dues/dues-ui";
import type { DueStats } from "@/types/dues";

export function DueSummaryCards({ stats }: { stats: DueStats }) {
  const cards = [
    { label: "Customer Due", value: stats.customer_due, note: "Total outstanding", icon: HandCoins, tone: "text-emerald-500 bg-emerald-50 dark:bg-emerald-500/10" },
    { label: "Overdue Customer Due", value: stats.overdue_customer_due, note: `Across ${stats.customer_overdue_count} customers`, icon: AlertCircle, tone: "text-rose-500 bg-rose-50 dark:bg-rose-500/10" },
    { label: "Supplier Payable", value: stats.supplier_payable, note: "Total outstanding", icon: WalletCards, tone: "text-blue-500 bg-blue-50 dark:bg-blue-500/10" },
    { label: "Overdue Supplier Payable", value: stats.overdue_supplier_payable, note: `Across ${stats.supplier_overdue_count} suppliers`, icon: ReceiptIndianRupee, tone: "text-orange-500 bg-orange-50 dark:bg-orange-500/10" },
  ];
  return <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{cards.map(({ label, value, note, icon: Icon, tone }) => <Card key={label} className="p-4"><div className="flex items-center gap-3"><div className={`grid size-9 place-items-center rounded-full ${tone}`}><Icon className="size-4" /></div><div><p className="text-[10px] text-slate-400">{label}</p><p className="mt-0.5 text-base font-semibold">{formatMoney(value)}</p><p className="mt-0.5 text-[9px] text-slate-400">{note}</p></div></div></Card>)}</div>;
}
