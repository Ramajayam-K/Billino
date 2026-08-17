"use client";

import { AlertCircle, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/primitives";

export function ModuleErrorState({ title = "Unable to load this page", description = "Something went wrong. Please try again.", reset }: { title?: string; description?: string; reset: () => void }) {
  return <div className="grid min-h-[55vh] place-items-center p-6"><div className="w-full max-w-md rounded-xl border border-rose-200 bg-white p-6 text-center shadow-sm dark:border-rose-900/60 dark:bg-[#0b1d2b]"><div className="mx-auto grid size-11 place-items-center rounded-full bg-rose-50 text-rose-500 dark:bg-rose-500/10"><AlertCircle className="size-5"/></div><h2 className="mt-4 text-base font-semibold text-slate-900 dark:text-white">{title}</h2><p className="mt-2 text-xs leading-5 text-slate-500 dark:text-slate-400">{description}</p><Button type="button" className="mt-5" onClick={reset}><RotateCcw className="size-3.5"/>Retry</Button></div></div>;
}
