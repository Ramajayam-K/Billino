"use client";

import { LoaderCircle, Save, X } from "lucide-react";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Switch } from "@/components/ui/primitives";
import { useBillnivo } from "@/providers/billnivo-provider";
import { saveNotificationPreferencesAction } from "@/services/notifications/mutations";
import type { NotificationCategory, NotificationPreference } from "@/types/notification";

const labels: Record<NotificationCategory, string> = {
  inventory: "Inventory Alerts", sales: "Sales Alerts", purchases: "Purchase Alerts", payments: "Payment Alerts",
  expenses: "Expense Alerts", users: "User & Account Alerts", branches: "Branch Alerts", system: "System Alerts",
};


export function NotificationPreferences({ initial }: { initial: NotificationPreference[] }) {
  const router = useRouter();
  const { addToast } = useBillnivo();
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [values, setValues] = useState<Record<NotificationCategory, boolean>>(
    Object.fromEntries(initial.map((item) => [item.category, item.in_app_enabled])) as Record<NotificationCategory, boolean>,
  );

  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = previous; };
  }, [open]);

  async function save() {
    setSaving(true);
    try {
      const payload = (Object.entries(values) as Array<[NotificationCategory, boolean]>).map(([category, in_app_enabled]) => ({ category, in_app_enabled }));
      const response = await saveNotificationPreferencesAction(payload);
      addToast(response.message, response.ok ? "success" : "error");
      if (response.ok) { setOpen(false); router.refresh(); }
    } finally { setSaving(false); }
  }

  return <>
    <button type="button" onClick={() => setOpen(true)} className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-[10px] font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-800">Notification Settings</button>
    {open && <>
      <button type="button" onClick={() => !saving && setOpen(false)} className="fixed inset-0 z-[70] bg-slate-950/60 backdrop-blur-[2px]" aria-label="Close notification settings" />
      <aside className="fixed inset-x-2 bottom-2 top-16 z-[75] flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white text-slate-900 shadow-2xl sm:inset-y-0 sm:left-auto sm:right-0 sm:top-0 sm:w-[min(520px,100vw)] sm:rounded-none sm:rounded-l-2xl dark:border-slate-700 dark:bg-[#081925] dark:text-slate-100">
        <header className="flex shrink-0 items-start border-b border-slate-200 p-4 dark:border-slate-800"><div className="min-w-0 flex-1"><h2 className="text-sm font-bold text-slate-900 dark:text-white">Notification Preferences</h2><p className="mt-1 text-[10px] text-slate-500 dark:text-slate-400">Choose which notifications appear inside Billnivo.</p></div><button type="button" onClick={() => setOpen(false)} className="grid size-8 place-items-center rounded-lg text-slate-500 transition hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"><X className="size-4" /></button></header>
        <div className="min-h-0 flex-1 overflow-y-auto p-3 sm:p-5">
          <div className="space-y-2.5">{(Object.keys(labels) as NotificationCategory[]).map((category) => <div key={category} className="rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-700 dark:bg-[#0d2030]">
            <div className="flex items-center justify-between gap-3"><div><p className="text-[11px] font-semibold text-slate-800 dark:text-slate-100">{labels[category]}</p><p className="mt-0.5 text-[9px] text-slate-400">In-App notification</p></div><Switch checked={values[category] ?? true} onCheckedChange={(checked) => setValues((current) => ({ ...current, [category]: checked }))} label={`${labels[category]} in-app notifications`} /></div>
            <div className="mt-3 grid grid-cols-3 gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">{["Email", "SMS", "WhatsApp"].map((channel) => <div key={channel} className="flex items-center justify-between rounded-lg bg-slate-50 px-2 py-2 dark:bg-slate-900/60"><span className="text-[8px] text-slate-400">{channel}</span><span className="rounded-md bg-slate-200 px-1.5 py-1 text-[8px] font-bold text-slate-500 dark:bg-slate-800 dark:text-slate-300">NC</span></div>)}</div>
          </div>)}</div>
          <p className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-[9px] leading-5 text-amber-700 dark:border-amber-500/20 dark:bg-amber-500/10 dark:text-amber-300">Email, SMS and WhatsApp are not configured in this project.</p>
        </div>
        <footer className="flex shrink-0 flex-col-reverse gap-2 border-t border-slate-200 p-3 sm:flex-row sm:justify-end dark:border-slate-800"><button type="button" disabled={saving} onClick={() => setOpen(false)} className="h-10 rounded-lg border border-slate-200 bg-white px-4 text-[10px] font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-800">Cancel</button><button type="button" disabled={saving} onClick={() => void save()} className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-indigo-600 to-violet-600 px-4 text-[10px] font-semibold text-white disabled:opacity-60">{saving ? <LoaderCircle className="size-3.5 animate-spin" /> : <Save className="size-3.5" />}{saving ? "Saving..." : "Save Preferences"}</button></footer>
      </aside>
    </>}
  </>;
}
