import type { ReactNode } from "react";
import { CheckCircle2, Clock3, RotateCcw, XCircle } from "lucide-react";
import { cn } from "@/lib/utils";
import type { InvoicePaymentStatus, InvoiceStatus } from "@/types/invoice-delivery";

export function InvoicePaymentBadge({ status }: { status: InvoicePaymentStatus }) {
  const map = {
    paid: { label: "Paid", cls: "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-400", icon: CheckCircle2 },
    partial: { label: "Partial", cls: "bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-400", icon: Clock3 },
    unpaid: { label: "Unpaid", cls: "bg-rose-50 text-rose-700 dark:bg-rose-500/10 dark:text-rose-400", icon: XCircle },
    refunded: { label: "Refunded", cls: "bg-violet-50 text-violet-700 dark:bg-violet-500/10 dark:text-violet-400", icon: RotateCcw },
  } as const;
  const item = map[status];
  const Icon = item.icon;
  return <span className={cn("inline-flex items-center gap-1 rounded-md px-2 py-1 text-[10px] font-semibold", item.cls)}><Icon className="size-3" />{item.label}</span>;
}

export function InvoiceStatusBadge({ status }: { status: InvoiceStatus }) {
  return <span className={cn("rounded-md px-2 py-1 text-[10px] font-medium capitalize",
    status === "completed" && "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300",
    status === "held" && "bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-400",
    status === "draft" && "bg-blue-50 text-blue-700 dark:bg-blue-500/10 dark:text-blue-400",
    status === "cancelled" && "bg-rose-50 text-rose-700 dark:bg-rose-500/10 dark:text-rose-400",
  )}>{status}</span>;
}

export function SectionTitle({ children, right }: { children: ReactNode; right?: ReactNode }) {
  return <div className="mb-3 flex items-center justify-between"><h2 className="text-sm font-semibold text-slate-800 dark:text-slate-100">{children}</h2>{right}</div>;
}

export function EmptyInvoices() {
  return <div className="flex min-h-72 flex-col items-center justify-center px-6 text-center"><div className="mb-3 rounded-full bg-indigo-50 p-4 text-indigo-600 dark:bg-indigo-500/10 dark:text-indigo-400"><Clock3 className="size-7" /></div><h3 className="text-sm font-semibold">No invoices found</h3><p className="mt-1 max-w-sm text-xs text-slate-400">Create a sale in Billnivo POS or change your invoice filters.</p></div>;
}
