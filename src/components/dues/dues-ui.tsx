import { AlertTriangle, CheckCircle2, Clock3 } from "lucide-react";
import { cn } from "@/lib/utils";
import type { DueStatus } from "@/types/dues";

export function formatMoney(value: string | number | null | undefined) {
  const n = Number(value ?? 0);
  return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", minimumFractionDigits: 2 }).format(Number.isFinite(n) ? n : 0);
}
export function formatDate(value: string | null | undefined) {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
}
export function DueStatusBadge({ status }: { status: Exclude<DueStatus, "all"> }) {
  const map = {
    overdue: [AlertTriangle, "Overdue", "bg-rose-50 text-rose-600 dark:bg-rose-500/10 dark:text-rose-400"],
    due_soon: [Clock3, "Due Soon", "bg-amber-50 text-amber-600 dark:bg-amber-500/10 dark:text-amber-400"],
    partial: [Clock3, "Partially Paid", "bg-blue-50 text-blue-600 dark:bg-blue-500/10 dark:text-blue-400"],
    due: [Clock3, "Due", "bg-orange-50 text-orange-600 dark:bg-orange-500/10 dark:text-orange-400"],
    paid: [CheckCircle2, "Paid", "bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-400"],
  } as const;
  const [Icon, label, cls] = map[status];
  return <span className={cn("inline-flex items-center gap-1 rounded px-2 py-1 text-[10px] font-medium", cls)}><Icon className="size-3" />{label}</span>;
}
