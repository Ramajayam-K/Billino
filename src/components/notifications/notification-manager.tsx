"use client";

import { CheckCheck, LoaderCircle, Plus, Trash2, Undo2, X } from "lucide-react";
import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { useBillnivo } from "@/providers/billnivo-provider";
import { useConfirm } from "@/components/ui/confirm-provider";
import { NotificationItem } from "@/components/notifications/notification-item";
import { NotificationEmpty } from "@/components/notifications/notification-ui";
import {
  bulkDeleteNotificationsAction,
  bulkSetNotificationReadAction,
  createNotificationAction,
  deleteAllNotificationsAction,
  updateNotificationAction,
} from "@/services/notifications/mutations";
import type { NotificationBranchOption, NotificationRecord } from "@/types/notification";
import type { NotificationModulePermission } from "@/services/notifications/auth";

export function NotificationManager({ notifications, branches, permission, unreadOnly }: { notifications: NotificationRecord[]; branches: NotificationBranchOption[]; permission: NotificationModulePermission; unreadOnly: boolean }) {
  const router = useRouter();
  const { addToast } = useBillnivo();
  const confirm = useConfirm();
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [editing, setEditing] = useState<NotificationRecord | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const allSelected = notifications.length > 0 && notifications.every((item) => selected.has(item.id));
  const toggleAll = () => setSelected(allSelected ? new Set() : new Set(notifications.map((item) => item.id)));
  const toggle = (id: string, checked: boolean) => setSelected((current) => { const next = new Set(current); checked ? next.add(id) : next.delete(id); return next; });

  async function run(action: () => Promise<{ ok: boolean; message: string }>) {
    if (busy) return;
    setBusy(true);
    try {
      const response = await action();
      addToast(response.message, response.ok ? "success" : "error");
      if (response.ok) { setSelected(new Set()); router.refresh(); }
    } finally { setBusy(false); }
  }

  return (
    <>
      <div className="flex flex-col gap-2 border-b border-slate-200 bg-slate-50/60 p-3 md:flex-row md:items-center md:justify-between dark:border-slate-800 dark:bg-slate-900/20">
        <div className="flex flex-wrap items-center gap-2">
          {notifications.length > 0 && (
            <label className="inline-flex h-9 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-[10px] font-semibold dark:border-slate-700 dark:bg-slate-950">
              <input type="checkbox" checked={allSelected} onChange={toggleAll} className="size-4 accent-indigo-600" />Select page
            </label>
          )}
          {selected.size > 0 && <span className="rounded-lg bg-indigo-50 px-3 py-2 text-[10px] font-semibold text-indigo-600 dark:bg-indigo-500/10 dark:text-violet-300">{selected.size} selected</span>}
        </div>

        <div className="flex flex-wrap gap-2">
          {permission.canUpdate && selected.size > 0 && (
            <>
              <button disabled={busy} onClick={() => void run(() => bulkSetNotificationReadAction([...selected], true))} className="inline-flex h-9 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-[10px] font-semibold hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:hover:bg-slate-800"><CheckCheck className="size-3.5" />Read</button>
              <button disabled={busy} onClick={() => void run(() => bulkSetNotificationReadAction([...selected], false))} className="inline-flex h-9 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-[10px] font-semibold hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:hover:bg-slate-800"><Undo2 className="size-3.5" />Unread</button>
            </>
          )}
          {permission.canDelete && selected.size > 0 && <button disabled={busy} onClick={async () => { const accepted = await confirm({ title: "Delete Selected Notifications?", description: `Delete ${selected.size} selected notification${selected.size === 1 ? "" : "s"}? This action cannot be undone.`, confirmLabel: "Delete Selected", tone: "danger" }); if (accepted) void run(() => bulkDeleteNotificationsAction([...selected])); }} className="inline-flex h-9 items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 text-[10px] font-semibold text-rose-600 dark:border-rose-500/20 dark:bg-rose-500/10 dark:text-rose-300"><Trash2 className="size-3.5" />Delete selected</button>}
          {permission.canDelete && notifications.length > 0 && <button disabled={busy} onClick={async () => { const accepted = await confirm({ title: "Delete All Notifications?", description: "Delete all notifications for your account? This action cannot be undone.", confirmLabel: "Delete All", tone: "danger" }); if (accepted) void run(deleteAllNotificationsAction); }} className="inline-flex h-9 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-[10px] font-semibold text-rose-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-rose-300 dark:hover:bg-slate-800"><Trash2 className="size-3.5" />Delete all</button>}
          {permission.canCreate && <button onClick={() => setCreateOpen(true)} className="inline-flex h-9 items-center gap-2 rounded-lg bg-gradient-to-r from-indigo-600 to-violet-600 px-3 text-[10px] font-semibold text-white"><Plus className="size-3.5" />Create Notification</button>}
        </div>
      </div>

      {notifications.length ? notifications.map((notification) => (
        <div key={notification.id} className="grid grid-cols-[36px_minmax(0,1fr)] border-b border-slate-100 last:border-0 dark:border-slate-800">
          <label className="flex items-start justify-center pt-5">
            <input type="checkbox" checked={selected.has(notification.id)} onChange={(event) => toggle(notification.id, event.target.checked)} className="size-4 accent-indigo-600" aria-label={`Select ${notification.title}`} />
          </label>
          <NotificationItem
            notification={notification}
            canUpdate={permission.canUpdate}
            canDelete={permission.canDelete}
            onEdit={permission.canUpdate ? () => setEditing(notification) : undefined}
            onDelete={permission.canDelete ? async () => { const accepted = await confirm({ title: "Delete Notification?", description: "Are you sure you want to delete this notification? This action cannot be undone.", confirmLabel: "Delete", tone: "danger" }); if (accepted) void run(() => bulkDeleteNotificationsAction([notification.id])); } : undefined}
          />
        </div>
      )) : <NotificationEmpty unreadOnly={unreadOnly} />}

      <NotificationForm open={createOpen} onClose={() => setCreateOpen(false)} branches={branches} />
      <NotificationForm open={Boolean(editing)} onClose={() => setEditing(null)} branches={branches} notification={editing} />
    </>
  );
}

function NotificationForm({ open, onClose, branches, notification }: { open: boolean; onClose: () => void; branches: NotificationBranchOption[]; notification?: NotificationRecord | null }) {
  const router = useRouter();
  const { addToast } = useBillnivo();
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  if (!open) return null;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true); setErrors({});
    try {
      const response = notification
        ? await updateNotificationAction(notification.id, new FormData(event.currentTarget))
        : await createNotificationAction(new FormData(event.currentTarget));
      if (!response.ok) { setErrors(response.fieldErrors ?? {}); addToast(response.message, "error"); return; }
      addToast(response.message, "success"); onClose(); router.refresh();
    } finally { setBusy(false); }
  }

  const input = "h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100";

  return (
    <>
      <button type="button" onClick={() => !busy && onClose()} className="fixed inset-0 z-[80] bg-slate-950/60 backdrop-blur-[2px]" />
      <div className="fixed inset-x-2 bottom-[calc(4.25rem+env(safe-area-inset-bottom))] top-16 z-[85] flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white text-slate-900 shadow-2xl sm:left-1/2 sm:right-auto sm:top-1/2 sm:bottom-auto sm:max-h-[calc(100vh-2rem)] sm:w-[min(620px,calc(100vw-2rem))] sm:-translate-x-1/2 sm:-translate-y-1/2 dark:border-slate-700 dark:bg-[#081925] dark:text-slate-100">
        <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
          <header className="flex shrink-0 items-center border-b border-slate-200 p-4 dark:border-slate-800">
            <div className="flex-1"><h2 className="text-base font-bold">{notification ? "Edit Notification" : "Create Notification"}</h2><p className="mt-1 text-[10px] text-slate-400">Manual in-app notification for your account.</p></div>
            <button type="button" onClick={onClose} className="grid size-8 place-items-center rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"><X className="size-4" /></button>
          </header>
          <div className="min-h-0 flex-1 overflow-y-auto p-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Title" error={errors.title} wide><input name="title" defaultValue={notification?.title ?? ""} className={input} /></Field>
              <Field label="Category"><select name="category" defaultValue={notification?.category ?? "system"} className={input}>{["inventory","sales","purchases","payments","expenses","users","branches","system"].map((value) => <option key={value} value={value}>{value}</option>)}</select></Field>
              <Field label="Priority"><select name="priority" defaultValue={notification?.priority ?? "normal"} className={input}>{["low","normal","high","critical"].map((value) => <option key={value} value={value}>{value}</option>)}</select></Field>
              <Field label="Branch" wide><select name="branch_id" defaultValue={notification?.branch_id ?? ""} className={input}><option value="">All / none</option>{branches.map((branch) => <option key={branch.id} value={branch.id}>{branch.name}</option>)}</select></Field>
              <Field label="Message" error={errors.message} wide><textarea name="message" defaultValue={notification?.message ?? ""} rows={6} className="w-full rounded-lg border border-slate-200 bg-white p-3 text-xs text-slate-900 outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100" /></Field>
            </div>
          </div>
          <footer className="flex shrink-0 flex-col-reverse gap-2 border-t border-slate-200 p-3 min-[430px]:flex-row min-[430px]:justify-end dark:border-slate-800">
            <button type="button" onClick={onClose} className="h-10 rounded-lg border border-slate-200 bg-white px-4 text-[10px] font-semibold dark:border-slate-700 dark:bg-slate-950">Cancel</button>
            <button type="submit" disabled={busy} className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-indigo-600 to-violet-600 px-4 text-[10px] font-semibold text-white disabled:opacity-60">{busy && <LoaderCircle className="size-3.5 animate-spin" />}{busy ? "Saving..." : notification ? "Update Notification" : "Create Notification"}</button>
          </footer>
        </form>
      </div>
    </>
  );
}

function Field({ label, error, wide, children }: { label: string; error?: string; wide?: boolean; children: React.ReactNode }) {
  return <label className={wide ? "sm:col-span-2" : ""}><span className="mb-1.5 block text-[10px] font-semibold">{label}</span>{children}{error && <span className="mt-1 block text-[9px] text-rose-500">{error}</span>}</label>;
}
