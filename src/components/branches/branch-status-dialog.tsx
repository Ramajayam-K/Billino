"use client";

import { AlertTriangle, Crown, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { useBillnivo } from "@/providers/billnivo-provider";
import { setBranchActiveAction, setMainBranchAction } from "@/services/branches/mutations";

export function BranchConfirmDialog({ branchId, mode, onClose }: { branchId: string; mode: "deactivate" | "activate" | "main"; onClose: () => void }) {
  const router = useRouter();
  const { addToast } = useBillnivo();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");
  const title = mode === "main" ? "Change Main Branch?" : mode === "deactivate" ? "Deactivate Branch?" : "Activate Branch?";
  const copy = mode === "main" ? "This branch will become the new main branch for its shop." : `Are you sure you want to ${mode} this branch?`;
  const button = mode === "main" ? "Confirm" : mode === "deactivate" ? "Deactivate" : "Activate";

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !pending) onClose();
    };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [onClose, pending]);

  const run = () => startTransition(async () => {
    setError("");
    const result = mode === "main" ? await setMainBranchAction(branchId) : await setBranchActiveAction(branchId, mode === "activate");
    if (!result.ok) {
      setError(result.message);
      addToast(result.message || "Something went wrong. Please try again.", "error");
      return;
    }
    addToast(result.message, "success");
    onClose();
    router.refresh();
  });

  return (
    <div className="fixed inset-0 z-[130] flex items-end justify-center overflow-y-auto bg-slate-950/60 p-0 backdrop-blur-[2px] sm:items-center sm:p-4" onMouseDown={(event) => { if (event.target === event.currentTarget && !pending) onClose(); }}>
      <div role="dialog" aria-modal="true" aria-labelledby="branch-confirm-title" className="w-full max-w-[420px] max-h-[calc(100dvh-1rem)] overflow-y-auto rounded-t-2xl border border-slate-200 bg-white p-4 shadow-2xl dark:border-slate-700 dark:bg-[#102331] sm:rounded-2xl sm:p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-start gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-full bg-amber-50 text-amber-500 dark:bg-amber-500/10">{mode === "main" ? <Crown className="size-4" /> : <AlertTriangle className="size-4" />}</span>
            <div className="min-w-0">
              <h3 id="branch-confirm-title" className="text-sm font-semibold text-slate-900 dark:text-white">{title}</h3>
              <p className="mt-1 text-[11px] leading-5 text-slate-500 dark:text-slate-400">{copy}</p>
            </div>
          </div>
          <button type="button" aria-label="Close dialog" disabled={pending} onClick={onClose} className="grid size-8 shrink-0 place-items-center rounded-lg text-slate-500 hover:bg-slate-100 disabled:opacity-50 dark:text-slate-300 dark:hover:bg-slate-800"><X className="size-4" /></button>
        </div>

        {error && <p role="alert" className="mt-4 break-words rounded-lg bg-rose-50 p-3 text-[11px] text-rose-600 dark:bg-rose-500/10 dark:text-rose-300">{error}</p>}

        <div className="mt-5 grid grid-cols-2 gap-2 sm:flex sm:justify-end">
          <button type="button" disabled={pending} onClick={onClose} className="h-10 rounded-lg border border-slate-200 px-4 text-[11px] font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800">Cancel</button>
          <button type="button" disabled={pending} onClick={run} className={mode === "deactivate" ? "h-10 rounded-lg bg-rose-600 px-4 text-[11px] font-semibold text-white hover:bg-rose-700 disabled:opacity-60" : "h-10 rounded-lg bg-gradient-to-r from-indigo-600 to-violet-600 px-4 text-[11px] font-semibold text-white hover:from-indigo-700 hover:to-violet-700 disabled:opacity-60"}>{pending ? "Saving..." : button}</button>
        </div>
      </div>
    </div>
  );
}
