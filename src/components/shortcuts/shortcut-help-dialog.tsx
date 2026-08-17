"use client";

import { Download, Keyboard, X } from "lucide-react";
import { BILLNIVO_SHORTCUTS, shortcutText } from "@/lib/shortcuts";

export function ShortcutHelpDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  if (!open) return null;

  const actions = BILLNIVO_SHORTCUTS.filter((item) => item.action);
  const modules = BILLNIVO_SHORTCUTS.filter((item) => item.href);

  return (
    <>
      <button type="button" aria-label="Close keyboard shortcuts" onClick={onClose} className="fixed inset-0 z-[90] bg-slate-950/60 backdrop-blur-[2px]" />
      <section className="fixed inset-x-2 bottom-2 top-16 z-[95] flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white text-slate-900 shadow-2xl sm:left-1/2 sm:right-auto sm:top-1/2 sm:bottom-auto sm:max-h-[min(760px,calc(100vh-2rem))] sm:w-[min(720px,calc(100vw-2rem))] sm:-translate-x-1/2 sm:-translate-y-1/2 dark:border-slate-700 dark:bg-[#071925] dark:text-slate-100">
        <header className="flex shrink-0 items-start gap-3 border-b border-slate-200 p-4 sm:p-5 dark:border-slate-800">
          <div className="grid size-10 shrink-0 place-items-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-500/10 dark:text-violet-300"><Keyboard className="size-5" /></div>
          <div className="min-w-0 flex-1">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">Keyboard Shortcuts</h2>
            <p className="mt-1 text-[10px] leading-4 text-slate-500 dark:text-slate-400">Navigate Billnivo and trigger common actions without leaving the keyboard.</p>
          </div>
          <button type="button" onClick={onClose} className="grid size-8 place-items-center rounded-lg text-slate-500 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"><X className="size-4" /></button>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-5">
          <ShortcutSection title="Actions" items={actions} />
          <div className="mt-5"><ShortcutSection title="Modules" items={modules} /></div>
          <p className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-[9px] leading-5 text-amber-700 dark:border-amber-500/20 dark:bg-amber-500/10 dark:text-amber-300">Shortcuts never bypass permissions. If a module/action is not available to the signed-in user, Billnivo will not navigate or click it.</p>
        </div>

        <footer className="flex shrink-0 flex-col-reverse gap-2 border-t border-slate-200 p-3 min-[430px]:flex-row min-[430px]:justify-end dark:border-slate-800 sm:p-4">
          <button type="button" onClick={onClose} className="h-10 rounded-lg border border-slate-200 bg-white px-4 text-[10px] font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-900 min-[430px]:h-9">Close</button>
          <a href="/shortcuts/pdf" target="_blank" rel="noreferrer" className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-indigo-600 to-violet-600 px-4 text-[10px] font-semibold text-white min-[430px]:h-9"><Download className="size-3.5" />Download PDF</a>
        </footer>
      </section>
    </>
  );
}

function ShortcutSection({ title, items }: { title: string; items: typeof BILLNIVO_SHORTCUTS }) {
  return (
    <section>
      <h3 className="mb-2 text-[10px] font-bold uppercase tracking-wide text-slate-400">{title}</h3>
      <div className="grid gap-2 sm:grid-cols-2">
        {items.map((item) => (
          <div key={item.id} className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-950/60">
            <span className="min-w-0 text-[10px] font-medium text-slate-700 dark:text-slate-200">{item.label}</span>
            <kbd className="shrink-0 rounded-md border border-slate-300 bg-white px-2 py-1 text-[8px] font-semibold text-slate-600 shadow-sm dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200">{shortcutText(item.keys)}</kbd>
          </div>
        ))}
      </div>
    </section>
  );
}
