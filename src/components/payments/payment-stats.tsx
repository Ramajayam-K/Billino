import { Banknote, Building2, CreditCard, IndianRupee, Landmark, WalletCards } from "lucide-react";
import { Card } from "@/components/ui/primitives";
import { formatMoney } from "@/components/payments/payment-ui";
import type { PaymentStats } from "@/types/payment";

export function PaymentStatsCards({ stats }: { stats: PaymentStats }) {
  const items = [
    [IndianRupee, "Total Received", stats.total_received, `${stats.payment_count} payments`],
    [Banknote, "Cash", stats.cash_total, "Completed cash"],
    [WalletCards, "UPI", stats.upi_total, "Completed UPI"],
    [CreditCard, "Card", stats.card_total, "Completed card"],
    [Landmark, "Bank", stats.bank_total, "Completed bank"],
    [Building2, "Credit Outstanding", stats.credit_outstanding, "Customer receivables"],
  ] as const;
  return <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">{items.map(([Icon,label,value,hint]) => <Card key={label} className="p-3"><div className="flex items-center gap-2"><span className="grid size-8 place-items-center rounded-full bg-indigo-50 text-indigo-600 dark:bg-indigo-500/10 dark:text-indigo-400"><Icon className="size-4" /></span><div className="min-w-0"><p className="text-[10px] text-slate-400">{label}</p><p className="truncate text-sm font-semibold">{formatMoney(value)}</p><p className="text-[9px] text-slate-400">{hint}</p></div></div></Card>)}</div>;
}
