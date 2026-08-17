import { CheckCircle2, Clock3, RotateCcw, XCircle } from "lucide-react";
import { cn } from "@/lib/utils";
import type { PaymentDisplayStatus, PaymentMethod } from "@/types/payment";

export function formatMoney(value: string | number | null | undefined) {
  const n = Number(value ?? 0);
  return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", minimumFractionDigits: 2 }).format(Number.isFinite(n) ? n : 0);
}
export function formatDateTime(value: string) {
  const d = new Date(value); return { date: d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }), time: d.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }) };
}
export function PaymentStatusBadge({ status }: { status: PaymentDisplayStatus }) {
  const map = {
    paid: [CheckCircle2, "Paid", "bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-400"],
    partial: [Clock3, "Partial", "bg-amber-50 text-amber-600 dark:bg-amber-500/10 dark:text-amber-400"],
    pending: [Clock3, "Pending", "bg-orange-50 text-orange-600 dark:bg-orange-500/10 dark:text-orange-400"],
    failed: [XCircle, "Failed", "bg-rose-50 text-rose-600 dark:bg-rose-500/10 dark:text-rose-400"],
    refunded: [RotateCcw, "Refunded", "bg-violet-50 text-violet-600 dark:bg-violet-500/10 dark:text-violet-400"],
  } as const;
  const [Icon, label, cls] = map[status];
  return <span className={cn("inline-flex items-center gap-1 rounded px-2 py-1 text-[10px] font-medium", cls)}><Icon className="size-3" />{label}</span>;
}
export function methodLabel(method: PaymentMethod) { return ({ cash: "Cash", upi: "UPI", card: "Card", bank: "Bank Transfer", credit: "Credit", wallet: "Wallet" })[method]; }
