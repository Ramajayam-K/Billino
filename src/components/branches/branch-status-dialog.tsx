"use client";

import { AlertTriangle, Crown, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { useBillnivo } from "@/providers/billnivo-provider";
import { setBranchActiveAction, setMainBranchAction } from "@/services/branches/mutations";

export function BranchConfirmDialog({ branchId, mode, onClose }: { branchId: string; mode: "deactivate" | "activate" | "main"; onClose: () => void }) {
  const router = useRouter(); const { addToast } = useBillnivo(); const [pending, startTransition] = useTransition(); const [error, setError] = useState("");
  const title = mode === "main" ? "Change Main Branch?" : mode === "deactivate" ? "Deactivate Branch?" : "Activate Branch?";
  const copy = mode === "main" ? "This branch will become the new main branch for its shop." : `Are you sure you want to ${mode} this branch?`;
  const button = mode === "main" ? "Confirm" : mode === "deactivate" ? "Deactivate" : "Activate";
  const run = () => startTransition(async () => {
    setError("");
    const result = mode === "main" ? await setMainBranchAction(branchId) : await setBranchActiveAction(branchId, mode === "activate");
    if (!result.ok) { setError(result.message); addToast(result.message || "Something went wrong. Please try again.", "error"); return; }
    addToast(result.message, "success"); onClose(); router.refresh();
  });
  return <div className="fixed inset-0 z-[80] grid place-items-center bg-slate-950/55 p-4"><div className="w-full max-w-[360px] rounded-xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-700 dark:bg-[#102331]"><div className="flex items-start justify-between"><div className="flex items-center gap-3"><span className="grid size-9 place-items-center rounded-full bg-amber-50 text-amber-500 dark:bg-amber-500/10">{mode === "main" ? <Crown className="size-4" /> : <AlertTriangle className="size-4" />}</span><div><h3 className="text-sm font-semibold">{title}</h3><p className="mt-1 text-[10px] text-slate-500 dark:text-slate-400">{copy}</p></div></div><button onClick={onClose}><X className="size-4" /></button></div>{error && <p className="mt-4 rounded-md bg-rose-50 p-2 text-[10px] text-rose-600 dark:bg-rose-500/10 dark:text-rose-300">{error}</p>}<div className="mt-5 flex justify-end gap-2"><button disabled={pending} onClick={onClose} className="h-9 rounded-md border border-slate-200 px-4 text-[10px] font-medium dark:border-slate-700">Cancel</button><button disabled={pending} onClick={run} className={mode === "deactivate" ? "h-9 rounded-md bg-rose-600 px-4 text-[10px] font-semibold text-white disabled:opacity-60" : "h-9 rounded-md bg-gradient-to-r from-indigo-600 to-violet-600 px-4 text-[10px] font-semibold text-white disabled:opacity-60"}>{pending ? "Saving..." : button}</button></div></div></div>;
}
