import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export function PLCard({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900/70", className)}>{children}</div>;
}

export function Money({ value, className }: { value: number; className?: string }) {
  return <span className={className}>{new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(value)}</span>;
}

export function HelpDot({ text }: { text: string }) {
  return <span title={text} aria-label={text} className="ml-1 inline-grid size-4 cursor-help place-items-center rounded-full border border-slate-300 text-[9px] text-slate-500 dark:border-slate-700 dark:text-slate-400">?</span>;
}
