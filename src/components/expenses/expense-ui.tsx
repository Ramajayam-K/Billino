"use client";

import { ReactNode } from "react";
import { IndianRupee } from "lucide-react";

export function ExpensePageFrame({ children }: { children: ReactNode }) {
  return <div className="min-h-[calc(100vh-3.5rem)] bg-slate-50 p-3 text-slate-900 dark:bg-[#071521] dark:text-slate-100 sm:p-4 md:p-5"><div className="mx-auto max-w-[1500px]">{children}</div></div>;
}

export function Money({ value, className = "" }: { value: string | number; className?: string }) {
  const number = Number(value || 0);
  return <span className={className}><IndianRupee className="mr-0.5 inline size-3" />{number.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>;
}

export function paymentMethodLabel(method: string | null) {
  if (!method) return "—";
  const labels: Record<string, string> = { cash: "Cash", upi: "UPI", card: "Card", bank: "Bank Transfer", wallet: "Wallet", other: "Other" };
  return labels[method] ?? method;
}
