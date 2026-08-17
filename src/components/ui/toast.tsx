"use client";

import { AlertCircle, AlertTriangle, CheckCircle2, Info, X } from "lucide-react";
import { useBillnivo } from "@/providers/billnivo-provider";

const toneStyles = {
  success: { icon: CheckCircle2, border: "border-emerald-200 dark:border-emerald-900/70", iconClass: "text-emerald-500" },
  error: { icon: AlertCircle, border: "border-rose-200 dark:border-rose-900/70", iconClass: "text-rose-500" },
  warning: { icon: AlertTriangle, border: "border-amber-200 dark:border-amber-900/70", iconClass: "text-amber-500" },
  info: { icon: Info, border: "border-sky-200 dark:border-sky-900/70", iconClass: "text-sky-500" },
} as const;

export function ToastViewport() {
  const { toasts, removeToast } = useBillnivo();
  return (
    <div className="fixed right-4 top-4 z-[100] flex w-[min(380px,calc(100vw-2rem))] flex-col gap-2" aria-live="polite">
      {toasts.map((toast) => {
        const config = toneStyles[toast.tone];
        const Icon = config.icon;
        return (
          <div key={toast.id} role={toast.tone === "error" ? "alert" : "status"} className={`flex items-start gap-3 rounded-xl border bg-white p-4 shadow-xl dark:bg-[#0b1d2b] ${config.border}`}>
            <Icon className={`mt-0.5 size-5 shrink-0 ${config.iconClass}`} />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-slate-900 dark:text-white">{toast.title}</p>
              {toast.description ? <p className="mt-0.5 text-xs leading-5 text-slate-500 dark:text-slate-400">{toast.description}</p> : null}
            </div>
            <button type="button" onClick={() => removeToast(toast.id)} className="text-slate-400 hover:text-slate-700 dark:hover:text-white" aria-label="Close notification"><X className="size-4" /></button>
          </div>
        );
      })}
    </div>
  );
}
