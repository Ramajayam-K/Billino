import { Building2, CheckCircle2, Crown, MapPin, XCircle } from "lucide-react";
import { cn } from "@/lib/utils";

export function BranchStatusBadge({ active }: { active: boolean }) {
  return <span className={cn("inline-flex items-center rounded-full px-2 py-0.5 text-[9px] font-semibold", active ? "bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-400" : "bg-rose-50 text-rose-600 dark:bg-rose-500/10 dark:text-rose-400")}>{active ? "Active" : "Inactive"}</span>;
}

export function BranchTypeBadge({ main }: { main: boolean }) {
  return main ? <span className="inline-flex items-center gap-1 rounded-full bg-violet-50 px-2 py-0.5 text-[9px] font-semibold text-violet-600 dark:bg-violet-500/10 dark:text-violet-300"><Crown className="size-2.5" />Main Branch</span> : <span className="text-[9px] text-slate-500 dark:text-slate-400">Sales Branch</span>;
}

export function BranchStatCard({ label, value, note, tone = "indigo", icon: Icon = Building2 }: { label: string; value: number; note: string; tone?: "indigo" | "emerald" | "rose" | "violet"; icon?: typeof Building2 }) {
  const toneClass = { indigo: "bg-indigo-50 text-indigo-600 dark:bg-indigo-500/10 dark:text-indigo-300", emerald: "bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-300", rose: "bg-rose-50 text-rose-600 dark:bg-rose-500/10 dark:text-rose-300", violet: "bg-violet-50 text-violet-600 dark:bg-violet-500/10 dark:text-violet-300" }[tone];
  return <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-[#0b1c29]"><div className="flex items-start gap-3"><span className={cn("grid size-9 place-items-center rounded-lg", toneClass)}><Icon className="size-4" /></span><div><p className="text-[10px] text-slate-500 dark:text-slate-400">{label}</p><p className="mt-1 text-xl font-semibold tracking-tight">{String(value).padStart(2, "0")}</p><p className="mt-0.5 text-[9px] text-slate-400">{note}</p></div></div></div>;
}

export function DetailRow({ label, children }: { label: string; children: React.ReactNode }) {
  return <div><p className="text-[9px] text-slate-400">{label}</p><div className="mt-1 text-[11px] font-medium text-slate-700 dark:text-slate-200">{children || "—"}</div></div>;
}

export const BranchIcons = { Building2, CheckCircle2, XCircle, Crown, MapPin };
