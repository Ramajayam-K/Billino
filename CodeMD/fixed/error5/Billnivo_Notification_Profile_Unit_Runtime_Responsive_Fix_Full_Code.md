# FILES TO CREATE / UPDATE

- UPDATE FILE: `src/services/notifications/auth.ts`
- UPDATE FILE: `src/services/notifications/queries.ts`
- UPDATE FILE: `src/services/notifications/mutations.ts`
- UPDATE FILE: `src/components/notifications/notification-preferences.tsx`
- NEW FILE: `src/components/notifications/notification-manager.tsx`
- UPDATE FILE: `src/app/notifications/page.tsx`
- UPDATE FILE: `src/components/profile/change-password-dialog.tsx`
- UPDATE FILE: `src/components/profile/edit-profile-dialog.tsx`
- UPDATE FILE: `src/services/units/mutations.ts`
- NEW FILE: `supabase/migrations/20260814_notification_profile_unit_runtime_fix.sql`

# Billnivo — Notification / Profile / Unit Runtime & Responsive Fix

## Root causes found in the uploaded project

- Notification Preferences used a fixed five-column layout on mobile, causing the narrow cards and large unused whitespace in the screenshot.
- Notification Center had read/unread/dismiss only; there was no Create/Edit or multi-select/bulk delete UI.
- The project uses `@supabase/supabase-js ^2.112.2`, but Change Password re-signed in and then called `updateUser({ password })`. With Supabase's current-password protection enabled, the update must include `current_password` in the same request.
- Profile dialogs used desktop-centered layouts that became cramped on iPhone SE.
- Unit status used a direct table update. The patch moves status change into an authenticated RPC so deployed RLS differences do not silently block the toggle.

## Supabase password fix

Use one request:

```ts
await supabase.auth.updateUser({
  password: newPassword,
  current_password: currentPassword,
});
```

Do not call `signInWithPassword()` first.

==================================================
UPDATE FILE: src/services/notifications/auth.ts
==================================================

File: src/services/notifications/auth.ts

```ts
import "server-only";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export type NotificationAction = "view" | "create" | "update" | "delete";

export interface NotificationModulePermission {
  enabled: boolean;
  canView: boolean;
  canCreate: boolean;
  canUpdate: boolean;
  canDelete: boolean;
}

export interface NotificationAccess {
  shopUserId: string;
  shopId: string;
  role: string;
  permission: NotificationModulePermission;
}

export async function getNotificationAccess(): Promise<NotificationAccess> {
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) redirect("/login");

  const { data, error } = await supabase
    .from("shop_users")
    .select("id,shop_id,role,shop_user_permissions(permission_key,enabled,can_view,can_create,can_update,can_delete)")
    .eq("user_id", user.id)
    .eq("is_active", true)
    .is("deleted_at", null)
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();

  if (error || !data?.id || !data.shop_id) {
    throw new Error("Unable to verify notification access.");
  }

  const role = String(data.role ?? "");
  const rows = (data.shop_user_permissions ?? []) as Array<{
    permission_key: string;
    enabled: boolean | null;
    can_view: boolean | null;
    can_create: boolean | null;
    can_update: boolean | null;
    can_delete: boolean | null;
  }>;

  if (role === "owner" || role === "admin") {
    return {
      shopUserId: data.id,
      shopId: data.shop_id,
      role,
      permission: { enabled: true, canView: true, canCreate: true, canUpdate: true, canDelete: true },
    };
  }

  const row = rows.find((item) => item.permission_key === "notifications");
  const enabled = Boolean(row?.enabled);

  return {
    shopUserId: data.id,
    shopId: data.shop_id,
    role,
    permission: {
      enabled,
      canView: enabled && Boolean(row?.can_view),
      canCreate: enabled && Boolean(row?.can_create),
      canUpdate: enabled && Boolean(row?.can_update),
      canDelete: enabled && Boolean(row?.can_delete),
    },
  };
}

export async function requireNotificationAction(action: NotificationAction) {
  const access = await getNotificationAccess();
  const allowed = action === "view"
    ? access.permission.canView
    : action === "create"
      ? access.permission.canCreate
      : action === "update"
        ? access.permission.canUpdate
        : access.permission.canDelete;

  if (!allowed) throw new Error("You do not have permission to perform this notification action.");
  return access;
}
```

==================================================
UPDATE FILE: src/services/notifications/queries.ts
==================================================

File: src/services/notifications/queries.ts

```ts
import "server-only";

import { createClient } from "@/lib/supabase/server";
import { getNotificationAccess, requireNotificationAction } from "@/services/notifications/auth";
import type {
  NotificationBranchOption,
  NotificationFilters,
  NotificationListResult,
  NotificationPreference,
  NotificationRecord,
  NotificationStats,
} from "@/types/notification";

const clean = (value?: string) => value?.trim() || null;

export async function getNotificationList(filters: NotificationFilters): Promise<NotificationListResult> {
  await requireNotificationAction("view");
  const supabase = await createClient();
  const page = Math.max(1, filters.page ?? 1);
  const pageSize = Math.min(100, Math.max(5, filters.pageSize ?? 10));

  const { data, error } = await supabase.rpc("billnivo_notification_list", {
    p_query: clean(filters.query),
    p_category: filters.category ?? "all",
    p_priority: filters.priority ?? "all",
    p_status: filters.status ?? "all",
    p_date: filters.date ?? "all",
    p_branch_id: filters.branchId ?? null,
    p_page: page,
    p_page_size: pageSize,
  });
  if (error) throw new Error("Unable to load notifications. Please try again.");

  const payload = (data ?? {}) as {
    notifications?: NotificationRecord[];
    count?: number;
    page?: number;
    page_size?: number;
    total_pages?: number;
  };

  return {
    notifications: payload.notifications ?? [],
    count: Number(payload.count ?? 0),
    page: Number(payload.page ?? page),
    pageSize: Number(payload.page_size ?? pageSize),
    totalPages: Math.max(1, Number(payload.total_pages ?? 1)),
  };
}

export async function getNotificationStats(): Promise<NotificationStats> {
  await requireNotificationAction("view");
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("billnivo_notification_stats");
  if (error) throw new Error("Unable to load notification statistics.");
  const p = (data ?? {}) as Record<string, unknown>;
  return {
    all: Number(p.all_notifications ?? 0),
    unread: Number(p.unread ?? 0),
    important: Number(p.important ?? 0),
    today: Number(p.today ?? 0),
  };
}

export async function getNotificationBranches(): Promise<NotificationBranchOption[]> {
  const { shopId } = await requireNotificationAction("view");
  const supabase = await createClient();
  const { data } = await supabase.from("branches").select("id,name").eq("shop_id", shopId).eq("is_active", true).order("is_main", { ascending: false }).order("name");
  return (data ?? []).map((row) => ({ id: row.id, name: row.name }));
}

export async function getNotificationPreferences(): Promise<NotificationPreference[]> {
  await requireNotificationAction("view");
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("billnivo_notification_preferences");
  if (error) throw new Error("Unable to load notification preferences.");
  return (Array.isArray(data) ? data : []) as NotificationPreference[];
}

export async function getNotificationPagePermission() {
  return (await getNotificationAccess()).permission;
}
```

==================================================
UPDATE FILE: src/services/notifications/mutations.ts
==================================================

File: src/services/notifications/mutations.ts

```ts
"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireNotificationAction } from "@/services/notifications/auth";
import type { NotificationActionResult, NotificationCategory, NotificationPriority } from "@/types/notification";

const ok = (message: string): NotificationActionResult => ({ ok: true, message });
const fail = (message: string): NotificationActionResult => ({ ok: false, message });
const uuid = (value: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);

function parse(formData: FormData) {
  return {
    title: String(formData.get("title") ?? "").trim(),
    message: String(formData.get("message") ?? "").trim(),
    category: String(formData.get("category") ?? "system") as NotificationCategory,
    priority: String(formData.get("priority") ?? "normal") as NotificationPriority,
    branchId: String(formData.get("branch_id") ?? "").trim() || null,
  };
}

function validate(input: ReturnType<typeof parse>) {
  const fieldErrors: Record<string, string> = {};
  if (!input.title) fieldErrors.title = "Title is required.";
  if (!input.message) fieldErrors.message = "Message is required.";
  if (input.title.length > 140) fieldErrors.title = "Title must be 140 characters or fewer.";
  if (input.message.length > 1000) fieldErrors.message = "Message must be 1000 characters or fewer.";
  return fieldErrors;
}

export async function createNotificationAction(formData: FormData): Promise<NotificationActionResult> {
  const input = parse(formData);
  const fieldErrors = validate(input);
  if (Object.keys(fieldErrors).length) return { ok: false, message: "Please correct the highlighted fields.", fieldErrors };

  try {
    await requireNotificationAction("create");
    const supabase = await createClient();
    const { error } = await supabase.rpc("billnivo_notification_manual_create", {
      p_title: input.title,
      p_message: input.message,
      p_category: input.category,
      p_priority: input.priority,
      p_branch_id: input.branchId,
    });
    if (error) return fail("Unable to create notification. Please try again.");
    revalidatePath("/notifications");
    return ok("Notification created successfully.");
  } catch { return fail("You do not have permission to create notifications."); }
}

export async function updateNotificationAction(id: string, formData: FormData): Promise<NotificationActionResult> {
  const input = parse(formData);
  const fieldErrors = validate(input);
  if (Object.keys(fieldErrors).length) return { ok: false, message: "Please correct the highlighted fields.", fieldErrors };

  try {
    await requireNotificationAction("update");
    const supabase = await createClient();
    const { error } = await supabase.rpc("billnivo_notification_manual_update", {
      p_notification_id: id,
      p_title: input.title,
      p_message: input.message,
      p_category: input.category,
      p_priority: input.priority,
      p_branch_id: input.branchId,
    });
    if (error) return fail("Unable to update notification. Please try again.");
    revalidatePath("/notifications");
    return ok("Notification updated successfully.");
  } catch { return fail("You do not have permission to update notifications."); }
}

export async function bulkSetNotificationReadAction(ids: string[], isRead: boolean): Promise<NotificationActionResult> {
  const clean = [...new Set(ids.filter(uuid))].slice(0, 100);
  if (!clean.length) return fail("Select at least one notification.");
  try {
    await requireNotificationAction("update");
    const supabase = await createClient();
    const { error } = await supabase.rpc("billnivo_notification_bulk_read", { p_notification_ids: clean, p_is_read: isRead });
    if (error) return fail("Unable to update selected notifications.");
    revalidatePath("/notifications");
    return ok(isRead ? "Selected notifications marked as read." : "Selected notifications marked as unread.");
  } catch { return fail("Unable to update selected notifications."); }
}

export async function bulkDeleteNotificationsAction(ids: string[]): Promise<NotificationActionResult> {
  const clean = [...new Set(ids.filter(uuid))].slice(0, 100);
  if (!clean.length) return fail("Select at least one notification.");
  try {
    await requireNotificationAction("delete");
    const supabase = await createClient();
    const { error } = await supabase.rpc("billnivo_notification_bulk_delete", { p_notification_ids: clean });
    if (error) return fail("Unable to delete selected notifications.");
    revalidatePath("/notifications");
    return ok(clean.length === 1 ? "Notification deleted successfully." : `${clean.length} notifications deleted successfully.`);
  } catch { return fail("Unable to delete selected notifications."); }
}

export async function deleteAllNotificationsAction(): Promise<NotificationActionResult> {
  try {
    await requireNotificationAction("delete");
    const supabase = await createClient();
    const { error } = await supabase.rpc("billnivo_notification_delete_all");
    if (error) return fail("Unable to delete notifications.");
    revalidatePath("/notifications");
    return ok("All notifications deleted successfully.");
  } catch { return fail("Unable to delete notifications."); }
}

export async function setNotificationReadAction(id: string, isRead: boolean) {
  return bulkSetNotificationReadAction([id], isRead);
}

export async function dismissNotificationAction(id: string) {
  return bulkDeleteNotificationsAction([id]);
}

export async function markAllNotificationsReadAction(): Promise<NotificationActionResult> {
  try {
    const { shopUserId } = await requireNotificationAction("update");
    const supabase = await createClient();
    const { error } = await supabase.from("notifications").update({ is_read: true, read_at: new Date().toISOString(), updated_at: new Date().toISOString() }).eq("shop_user_id", shopUserId).eq("is_read", false).is("dismissed_at", null);
    if (error) return fail("Unable to mark notifications as read.");
    revalidatePath("/notifications");
    return ok("All notifications marked as read.");
  } catch { return fail("Unable to mark notifications as read."); }
}

export async function saveNotificationPreferencesAction(values: Array<{ category: NotificationCategory; in_app_enabled: boolean }>): Promise<NotificationActionResult> {
  try {
    await requireNotificationAction("update");
    const supabase = await createClient();
    const { error } = await supabase.rpc("billnivo_save_notification_preferences", { p_preferences: values });
    if (error) return fail("Unable to save notification preferences.");
    revalidatePath("/notifications");
    return ok("Notification preferences updated successfully.");
  } catch { return fail("Unable to save notification preferences."); }
}
```

==================================================
UPDATE FILE: src/components/notifications/notification-preferences.tsx
==================================================

File: src/components/notifications/notification-preferences.tsx

```tsx
"use client";

import { LoaderCircle, Save, X } from "lucide-react";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useBillnivo } from "@/providers/billnivo-provider";
import { saveNotificationPreferencesAction } from "@/services/notifications/mutations";
import type { NotificationCategory, NotificationPreference } from "@/types/notification";

const labels: Record<NotificationCategory, string> = {
  inventory: "Inventory Alerts", sales: "Sales Alerts", purchases: "Purchase Alerts", payments: "Payment Alerts",
  expenses: "Expense Alerts", users: "User & Account Alerts", branches: "Branch Alerts", system: "System Alerts",
};

function Toggle({ checked, onChange }: { checked: boolean; onChange: (value: boolean) => void }) {
  return <label className="relative inline-flex cursor-pointer"><input className="peer sr-only" type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} /><span className="h-6 w-11 rounded-full bg-slate-300 peer-checked:bg-indigo-600 dark:bg-slate-700" /><span className="absolute left-1 top-1 size-4 rounded-full bg-white shadow transition peer-checked:translate-x-5" /></label>;
}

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
    <button type="button" onClick={() => setOpen(true)} className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-[10px] font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200">Notification Settings</button>
    {open && <>
      <button type="button" onClick={() => !saving && setOpen(false)} className="fixed inset-0 z-[70] bg-slate-950/60 backdrop-blur-[2px]" aria-label="Close notification settings" />
      <aside className="fixed inset-x-2 bottom-2 top-16 z-[75] flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white text-slate-900 shadow-2xl sm:inset-y-0 sm:left-auto sm:right-0 sm:top-0 sm:w-[min(520px,100vw)] sm:rounded-none sm:rounded-l-2xl dark:border-slate-700 dark:bg-[#081925] dark:text-slate-100">
        <header className="flex shrink-0 items-start border-b border-slate-200 p-4 dark:border-slate-800"><div className="min-w-0 flex-1"><h2 className="text-sm font-bold text-slate-900 dark:text-white">Notification Preferences</h2><p className="mt-1 text-[10px] text-slate-500 dark:text-slate-400">Choose which notifications appear inside Billnivo.</p></div><button type="button" onClick={() => setOpen(false)} className="grid size-8 place-items-center rounded-lg text-slate-500 dark:text-slate-300"><X className="size-4" /></button></header>
        <div className="min-h-0 flex-1 overflow-y-auto p-3 sm:p-5">
          <div className="space-y-2.5">{(Object.keys(labels) as NotificationCategory[]).map((category) => <div key={category} className="rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-700 dark:bg-[#0d2030]">
            <div className="flex items-center justify-between gap-3"><div><p className="text-[11px] font-semibold text-slate-800 dark:text-slate-100">{labels[category]}</p><p className="mt-0.5 text-[9px] text-slate-400">In-App notification</p></div><Toggle checked={values[category] ?? true} onChange={(checked) => setValues((current) => ({ ...current, [category]: checked }))} /></div>
            <div className="mt-3 grid grid-cols-3 gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">{["Email", "SMS", "WhatsApp"].map((channel) => <div key={channel} className="flex items-center justify-between rounded-lg bg-slate-50 px-2 py-2 dark:bg-slate-900/60"><span className="text-[8px] text-slate-400">{channel}</span><span className="rounded-md bg-slate-200 px-1.5 py-1 text-[8px] font-bold text-slate-500 dark:bg-slate-800 dark:text-slate-300">NC</span></div>)}</div>
          </div>)}</div>
          <p className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-[9px] leading-5 text-amber-700 dark:border-amber-500/20 dark:bg-amber-500/10 dark:text-amber-300">Email, SMS and WhatsApp are not configured in this project.</p>
        </div>
        <footer className="flex shrink-0 flex-col-reverse gap-2 border-t border-slate-200 p-3 sm:flex-row sm:justify-end dark:border-slate-800"><button type="button" disabled={saving} onClick={() => setOpen(false)} className="h-10 rounded-lg border border-slate-200 bg-white px-4 text-[10px] font-semibold dark:border-slate-700 dark:bg-slate-950">Cancel</button><button type="button" disabled={saving} onClick={() => void save()} className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-indigo-600 to-violet-600 px-4 text-[10px] font-semibold text-white disabled:opacity-60">{saving ? <LoaderCircle className="size-3.5 animate-spin" /> : <Save className="size-3.5" />}{saving ? "Saving..." : "Save Preferences"}</button></footer>
      </aside>
    </>}
  </>;
}
```

==================================================
NEW FILE: src/components/notifications/notification-manager.tsx
==================================================

File: src/components/notifications/notification-manager.tsx

```tsx
"use client";

import { CheckCheck, LoaderCircle, Pencil, Plus, Trash2, Undo2, X } from "lucide-react";
import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { useBillnivo } from "@/providers/billnivo-provider";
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
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [editing, setEditing] = useState<NotificationRecord | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const allSelected = notifications.length > 0 && notifications.every((item) => selected.has(item.id));
  const toggleAll = () => setSelected(allSelected ? new Set() : new Set(notifications.map((item) => item.id)));
  const toggle = (id: string, checked: boolean) => setSelected((current) => { const next = new Set(current); checked ? next.add(id) : next.delete(id); return next; });

  async function run(action: () => Promise<{ ok: boolean; message: string }>) {
    setBusy(true);
    try { const response = await action(); addToast(response.message, response.ok ? "success" : "error"); if (response.ok) { setSelected(new Set()); router.refresh(); } }
    finally { setBusy(false); }
  }

  return <>
    <div className="flex flex-col gap-2 border-b border-slate-200 bg-slate-50/60 p-3 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800 dark:bg-slate-900/20">
      <div className="flex flex-wrap items-center gap-2">{notifications.length > 0 && <label className="inline-flex h-9 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-[10px] font-semibold dark:border-slate-700 dark:bg-slate-950"><input type="checkbox" checked={allSelected} onChange={toggleAll} className="size-4 accent-indigo-600" />Select page</label>}{selected.size > 0 && <span className="rounded-lg bg-indigo-50 px-3 py-2 text-[10px] font-semibold text-indigo-600 dark:bg-indigo-500/10 dark:text-violet-300">{selected.size} selected</span>}</div>
      <div className="flex flex-wrap gap-2">
        {permission.canUpdate && selected.size > 0 && <><button disabled={busy} onClick={() => void run(() => bulkSetNotificationReadAction([...selected], true))} className="inline-flex h-9 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-[10px] font-semibold dark:border-slate-700 dark:bg-slate-950"><CheckCheck className="size-3.5" />Read</button><button disabled={busy} onClick={() => void run(() => bulkSetNotificationReadAction([...selected], false))} className="inline-flex h-9 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-[10px] font-semibold dark:border-slate-700 dark:bg-slate-950"><Undo2 className="size-3.5" />Unread</button></>}
        {permission.canDelete && selected.size > 0 && <button disabled={busy} onClick={() => window.confirm("Delete selected notifications?") && void run(() => bulkDeleteNotificationsAction([...selected]))} className="inline-flex h-9 items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 text-[10px] font-semibold text-rose-600 dark:border-rose-500/20 dark:bg-rose-500/10 dark:text-rose-300"><Trash2 className="size-3.5" />Delete selected</button>}
        {permission.canDelete && notifications.length > 0 && <button disabled={busy} onClick={() => window.confirm("Delete all notifications?") && void run(deleteAllNotificationsAction)} className="inline-flex h-9 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-[10px] font-semibold text-rose-600 dark:border-slate-700 dark:bg-slate-950 dark:text-rose-300"><Trash2 className="size-3.5" />Delete all</button>}
        {permission.canCreate && <button onClick={() => setCreateOpen(true)} className="inline-flex h-9 items-center gap-2 rounded-lg bg-gradient-to-r from-indigo-600 to-violet-600 px-3 text-[10px] font-semibold text-white"><Plus className="size-3.5" />Create</button>}
      </div>
    </div>

    {notifications.length ? notifications.map((notification) => <div key={notification.id} className="relative pl-9"><input type="checkbox" checked={selected.has(notification.id)} onChange={(e) => toggle(notification.id, e.target.checked)} className="absolute left-3 top-6 z-10 size-4 accent-indigo-600" /><NotificationItem notification={notification} /><div className="absolute right-12 top-3 flex gap-1">{permission.canUpdate && <button onClick={() => setEditing(notification)} className="grid size-7 place-items-center rounded-md text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"><Pencil className="size-3.5" /></button>}{permission.canDelete && <button onClick={() => window.confirm("Delete this notification?") && void run(() => bulkDeleteNotificationsAction([notification.id]))} className="grid size-7 place-items-center rounded-md text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-500/10"><Trash2 className="size-3.5" /></button>}</div></div>) : <NotificationEmpty unreadOnly={unreadOnly} />}

    <NotificationForm open={createOpen} onClose={() => setCreateOpen(false)} branches={branches} />
    <NotificationForm open={Boolean(editing)} onClose={() => setEditing(null)} branches={branches} notification={editing} />
  </>;
}

function NotificationForm({ open, onClose, branches, notification }: { open: boolean; onClose: () => void; branches: NotificationBranchOption[]; notification?: NotificationRecord | null }) {
  const router = useRouter();
  const { addToast } = useBillnivo();
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  if (!open) return null;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setErrors({});
    try {
      const response = notification ? await updateNotificationAction(notification.id, new FormData(event.currentTarget)) : await createNotificationAction(new FormData(event.currentTarget));
      if (!response.ok) { setErrors(response.fieldErrors ?? {}); addToast(response.message, "error"); return; }
      addToast(response.message, "success"); onClose(); router.refresh();
    } finally { setBusy(false); }
  }

  const input = "h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100";
  return <><button type="button" onClick={() => !busy && onClose()} className="fixed inset-0 z-[80] bg-slate-950/60 backdrop-blur-[2px]" /><div className="fixed inset-x-2 bottom-2 top-16 z-[85] flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white text-slate-900 shadow-2xl sm:left-1/2 sm:right-auto sm:top-1/2 sm:bottom-auto sm:max-h-[calc(100vh-2rem)] sm:w-[min(620px,calc(100vw-2rem))] sm:-translate-x-1/2 sm:-translate-y-1/2 dark:border-slate-700 dark:bg-[#081925] dark:text-slate-100"><form onSubmit={submit} className="flex min-h-0 flex-1 flex-col"><header className="flex shrink-0 items-center border-b border-slate-200 p-4 dark:border-slate-800"><div className="flex-1"><h2 className="text-base font-bold">{notification ? "Edit Notification" : "Create Notification"}</h2><p className="mt-1 text-[10px] text-slate-400">Manual in-app notification for your account.</p></div><button type="button" onClick={onClose} className="grid size-8 place-items-center"><X className="size-4" /></button></header><div className="min-h-0 flex-1 overflow-y-auto p-4"><div className="grid gap-4 sm:grid-cols-2"><Field label="Title" error={errors.title} wide><input name="title" defaultValue={notification?.title ?? ""} className={input} /></Field><Field label="Category"><select name="category" defaultValue={notification?.category ?? "system"} className={input}>{["inventory","sales","purchases","payments","expenses","users","branches","system"].map((v) => <option key={v} value={v}>{v}</option>)}</select></Field><Field label="Priority"><select name="priority" defaultValue={notification?.priority ?? "normal"} className={input}>{["low","normal","high","critical"].map((v) => <option key={v} value={v}>{v}</option>)}</select></Field><Field label="Branch" wide><select name="branch_id" defaultValue={notification?.branch_id ?? ""} className={input}><option value="">All / none</option>{branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select></Field><Field label="Message" error={errors.message} wide><textarea name="message" defaultValue={notification?.message ?? ""} rows={6} className="w-full rounded-lg border border-slate-200 bg-white p-3 text-xs text-slate-900 outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100" /></Field></div></div><footer className="flex shrink-0 flex-col-reverse gap-2 border-t border-slate-200 p-3 sm:flex-row sm:justify-end dark:border-slate-800"><button type="button" onClick={onClose} className="h-10 rounded-lg border border-slate-200 bg-white px-4 text-[10px] font-semibold dark:border-slate-700 dark:bg-slate-950">Cancel</button><button type="submit" disabled={busy} className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-indigo-600 to-violet-600 px-4 text-[10px] font-semibold text-white disabled:opacity-60">{busy && <LoaderCircle className="size-3.5 animate-spin" />}{busy ? "Saving..." : notification ? "Update" : "Create"}</button></footer></form></div></>;
}

function Field({ label, error, wide, children }: { label: string; error?: string; wide?: boolean; children: React.ReactNode }) { return <label className={wide ? "sm:col-span-2" : ""}><span className="mb-1.5 block text-[10px] font-semibold text-slate-700 dark:text-slate-200">{label}</span>{children}{error && <span className="mt-1 block text-[9px] text-rose-500">{error}</span>}</label>; }
```

==================================================
UPDATE FILE: src/app/notifications/page.tsx
==================================================

File: src/app/notifications/page.tsx

```tsx
import { Bell, CalendarDays, CheckCheck, CircleAlert, Clock3 } from "lucide-react";
import Link from "next/link";
import { NotificationFilters } from "@/components/notifications/notification-filters";
import { NotificationManager } from "@/components/notifications/notification-manager";
import { NotificationPagination } from "@/components/notifications/notification-pagination";
import { NotificationPreferences } from "@/components/notifications/notification-preferences";
import { getNotificationBranches, getNotificationList, getNotificationPagePermission, getNotificationPreferences, getNotificationStats } from "@/services/notifications/queries";
import type { NotificationCategory, NotificationDateFilter, NotificationPriority, NotificationStatusFilter } from "@/types/notification";

export default async function NotificationsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const p = await searchParams;
  const category = (["inventory","sales","purchases","payments","expenses","users","branches","system"].includes(p.category ?? "") ? p.category : "all") as NotificationCategory | "all";
  const priority = (["low","normal","high","critical"].includes(p.priority ?? "") ? p.priority : "all") as NotificationPriority | "all";
  const status = (["unread","read"].includes(p.status ?? "") ? p.status : "all") as NotificationStatusFilter;
  const date = (["today","7days","30days"].includes(p.date ?? "") ? p.date : "all") as NotificationDateFilter;
  const page = Math.max(1, Number(p.page ?? 1) || 1);
  const pageSize = [10,20,50].includes(Number(p.pageSize)) ? Number(p.pageSize) : 10;

  const [result, stats, branches, preferences, permission] = await Promise.all([
    getNotificationList({ query: p.query, category, priority, status, date, branchId: p.branch || null, page, pageSize }),
    getNotificationStats(), getNotificationBranches(), getNotificationPreferences(), getNotificationPagePermission(),
  ]);

  return <div className="min-w-0 p-3 sm:p-5"><div className="mx-auto max-w-[1440px] space-y-4">
    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between"><div><p className="text-[9px] text-slate-400">Home › Notifications</p><h1 className="mt-1 text-lg font-bold sm:text-xl">Notifications</h1><p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">Stay updated with important business activities and alerts.</p></div><div className="flex flex-wrap gap-2">{permission.canUpdate && <Link href="?status=unread" className="inline-flex h-9 items-center gap-2 rounded-lg border border-indigo-200 bg-white px-3 text-[10px] font-semibold text-indigo-600 dark:border-indigo-500/30 dark:bg-slate-950 dark:text-violet-300"><CheckCheck className="size-3.5" />Show Unread</Link>}{permission.canUpdate && <NotificationPreferences initial={preferences} />}</div></div>
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4"><Stat label="All Notifications" value={stats.all} icon={Bell} tone="indigo" /><Stat label="Unread" value={stats.unread} icon={CircleAlert} tone="rose" /><Stat label="Important" value={stats.important} icon={Clock3} tone="amber" /><Stat label="Today" value={stats.today} icon={CalendarDays} tone="emerald" /></div>
    <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-[#0b1d2b]"><div className="border-b border-slate-200 p-3 dark:border-slate-800"><NotificationFilters branches={branches} /></div><NotificationManager notifications={result.notifications} branches={branches} permission={permission} unreadOnly={status === "unread"} /><NotificationPagination page={result.page} pageSize={result.pageSize} total={result.count} totalPages={result.totalPages} searchParams={p} /></section>
  </div></div>;
}

function Stat({ label, value, icon: Icon, tone }: { label: string; value: number; icon: typeof Bell; tone: "indigo"|"rose"|"amber"|"emerald" }) {
  const styles = { indigo:"bg-indigo-50 text-indigo-600 dark:bg-indigo-500/10 dark:text-violet-300", rose:"bg-rose-50 text-rose-600 dark:bg-rose-500/10 dark:text-rose-300", amber:"bg-amber-50 text-amber-600 dark:bg-amber-500/10 dark:text-amber-300", emerald:"bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-300" };
  return <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm dark:border-slate-800 dark:bg-[#0b1d2b]"><div className="flex items-center gap-3"><div className={`grid size-10 place-items-center rounded-xl ${styles[tone]}`}><Icon className="size-4" /></div><div><p className="text-[9px] text-slate-400">{label}</p><p className="text-lg font-bold text-slate-900 dark:text-white">{value.toLocaleString("en-IN")}</p></div></div></div>;
}
```

==================================================
UPDATE FILE: src/components/profile/change-password-dialog.tsx
==================================================

File: src/components/profile/change-password-dialog.tsx

```tsx
"use client";

import { Check, Eye, EyeOff, LoaderCircle, X } from "lucide-react";
import { FormEvent, useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { useBillnivo } from "@/providers/billnivo-provider";
import { validateNewPassword } from "@/validations/profile";

export function ChangePasswordDialog({ email: _email }: { email: string }) {
  const { addToast } = useBillnivo();
  const [open, setOpen] = useState(false), [busy, setBusy] = useState(false), [show, setShow] = useState<Record<string, boolean>>({}), [errors, setErrors] = useState<Record<string, string>>({}), [nextPassword, setNextPassword] = useState("");
  useEffect(() => { if (!open) return; const old = document.body.style.overflow; document.body.style.overflow = "hidden"; return () => { document.body.style.overflow = old; }; }, [open]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (busy) return;
    const form = new FormData(event.currentTarget);
    const currentPassword = String(form.get("current_password") ?? ""), password = String(form.get("new_password") ?? ""), confirm = String(form.get("confirm_password") ?? "");
    const validation = validateNewPassword(currentPassword, password, confirm);
    if (Object.keys(validation).length) { setErrors(validation); return; }
    setBusy(true); setErrors({});
    try {
      const { error } = await createClient().auth.updateUser({ password, current_password: currentPassword });
      if (error) {
        const code = String((error as { code?: string }).code ?? "");
        const message = error.message.toLowerCase();
        if (code === "current_password_required" || message.includes("current password")) { setErrors({ currentPassword: message.includes("required") ? "Current password is required." : "Current password is incorrect." }); return; }
        addToast(message.includes("session") ? "Your session has expired. Please sign in again." : "Unable to update password. Please try again.", "error"); return;
      }
      addToast("Password updated successfully.", "success"); setOpen(false); setNextPassword(""); setErrors({}); setShow({});
    } finally { setBusy(false); }
  }

  const req = [["At least 8 characters", nextPassword.length >= 8],["One uppercase letter", /[A-Z]/.test(nextPassword)],["One lowercase letter", /[a-z]/.test(nextPassword)],["One number", /\d/.test(nextPassword)]] as const;
  return <><button type="button" onClick={() => setOpen(true)} className="h-9 w-full rounded-lg border border-indigo-200 bg-white px-3 text-[10px] font-semibold text-indigo-600 dark:border-indigo-500/30 dark:bg-slate-950 dark:text-violet-300">Change Password</button>{open && <><button type="button" onClick={() => !busy && setOpen(false)} className="fixed inset-0 z-[70] bg-slate-950/60 backdrop-blur-[2px]" /><div className="fixed inset-x-2 bottom-2 top-16 z-[75] flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white text-slate-900 shadow-2xl sm:left-1/2 sm:right-auto sm:top-1/2 sm:bottom-auto sm:max-h-[calc(100vh-2rem)] sm:w-[min(760px,calc(100vw-2rem))] sm:-translate-x-1/2 sm:-translate-y-1/2 dark:border-slate-700 dark:bg-[#081925] dark:text-slate-100"><form onSubmit={submit} className="flex min-h-0 flex-1 flex-col"><header className="flex shrink-0 items-start border-b border-slate-200 p-4 dark:border-slate-800"><div className="flex-1"><h2 className="text-base font-bold text-slate-900 dark:text-white">Change Password</h2><p className="mt-1 text-[10px] text-slate-500 dark:text-slate-400">Verify your current password before setting a new one.</p></div><button type="button" onClick={() => setOpen(false)} className="grid size-8 place-items-center"><X className="size-4" /></button></header><div className="min-h-0 flex-1 overflow-y-auto p-4"><div className="grid gap-5 md:grid-cols-[minmax(0,1fr)_250px]"><div className="space-y-4"><PasswordField label="Current Password" name="current_password" visible={!!show.current} toggle={() => setShow((s) => ({...s,current:!s.current}))} error={errors.currentPassword} /><PasswordField label="New Password" name="new_password" visible={!!show.new} toggle={() => setShow((s) => ({...s,new:!s.new}))} error={errors.newPassword} change={setNextPassword} /><PasswordField label="Confirm New Password" name="confirm_password" visible={!!show.confirm} toggle={() => setShow((s) => ({...s,confirm:!s.confirm}))} error={errors.confirmPassword} /></div><aside className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-950/70"><p className="text-[10px] font-semibold">Password must contain:</p><div className="mt-3 space-y-3">{req.map(([label, pass]) => <p key={label} className={`flex items-center gap-2 text-[9px] ${pass ? "text-emerald-600 dark:text-emerald-300" : "text-slate-500 dark:text-slate-400"}`}><Check className="size-3.5" />{label}</p>)}</div></aside></div></div><footer className="flex shrink-0 flex-col-reverse gap-2 border-t border-slate-200 p-3 sm:flex-row sm:justify-end dark:border-slate-800"><button type="button" onClick={() => setOpen(false)} className="h-10 rounded-lg border border-slate-200 bg-white px-4 text-[10px] font-semibold dark:border-slate-700 dark:bg-slate-950">Cancel</button><button type="submit" disabled={busy} className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-indigo-600 to-violet-600 px-4 text-[10px] font-semibold text-white disabled:opacity-60">{busy && <LoaderCircle className="size-3.5 animate-spin" />}{busy ? "Updating..." : "Update Password"}</button></footer></form></div></>}</>;
}

function PasswordField({ label, name, visible, toggle, error, change }: { label: string; name: string; visible: boolean; toggle: () => void; error?: string; change?: (value: string) => void }) { return <label className="block"><span className="mb-1.5 block text-[10px] font-semibold text-slate-700 dark:text-slate-200">{label} *</span><div className="relative"><input name={name} type={visible ? "text" : "password"} autoComplete={name === "current_password" ? "current-password" : "new-password"} onChange={(e) => change?.(e.target.value)} className={`h-11 w-full rounded-lg border bg-white px-3 pr-10 text-xs text-slate-900 outline-none dark:bg-slate-950 dark:text-slate-100 ${error ? "border-rose-500" : "border-slate-200 dark:border-slate-700"}`} /><button type="button" onClick={toggle} className="absolute right-2 top-1/2 grid size-7 -translate-y-1/2 place-items-center text-slate-500">{visible ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />}</button></div>{error && <span className="mt-1 block text-[9px] text-rose-500">{error}</span>}</label>; }
```

==================================================
UPDATE FILE: src/components/profile/edit-profile-dialog.tsx
==================================================

File: src/components/profile/edit-profile-dialog.tsx

```tsx
"use client";

import { LoaderCircle, Mail, UserRound, X } from "lucide-react";
import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useBillnivo } from "@/providers/billnivo-provider";
import { updateMyProfileAction } from "@/services/profile/mutations";
import type { MyProfile } from "@/types/profile";

export function EditProfileDialog({ profile, open, onClose }: { profile: MyProfile; open: boolean; onClose: () => void }) {
  const router = useRouter(); const { addToast } = useBillnivo(); const [busy, setBusy] = useState(false), [errors, setErrors] = useState<Record<string,string>>({});
  useEffect(() => { if (!open) return; const old=document.body.style.overflow; document.body.style.overflow="hidden"; return()=>{document.body.style.overflow=old;}; },[open]);
  if (!open) return null;
  async function submit(event: FormEvent<HTMLFormElement>) { event.preventDefault(); setBusy(true); setErrors({}); try { const response=await updateMyProfileAction(new FormData(event.currentTarget)); if(!response.ok){setErrors(response.fieldErrors??{});addToast(response.message,"error");return;} addToast(response.message,"success");onClose();router.refresh(); } finally { setBusy(false); } }
  const initials=profile.fullName.split(/\s+/).filter(Boolean).map((p)=>p[0]).join("").slice(0,2).toUpperCase();
  return <><button type="button" onClick={()=>!busy&&onClose()} className="fixed inset-0 z-[70] bg-slate-950/60 backdrop-blur-[2px]" /><div className="fixed inset-x-2 bottom-2 top-16 z-[75] flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white text-slate-900 shadow-2xl sm:left-1/2 sm:right-auto sm:top-1/2 sm:bottom-auto sm:max-h-[calc(100vh-2rem)] sm:w-[min(620px,calc(100vw-2rem))] sm:-translate-x-1/2 sm:-translate-y-1/2 dark:border-slate-700 dark:bg-[#081925] dark:text-slate-100"><form onSubmit={submit} className="flex min-h-0 flex-1 flex-col"><header className="flex shrink-0 items-start border-b border-slate-200 p-4 dark:border-slate-800"><div className="flex-1"><h2 className="text-base font-bold text-slate-900 dark:text-white">Edit Profile</h2><p className="mt-1 text-[10px] text-slate-500 dark:text-slate-400">Update your personal information. Shop, branch, role and login email are managed separately.</p></div><button type="button" onClick={onClose} className="grid size-8 place-items-center"><X className="size-4" /></button></header><div className="min-h-0 flex-1 overflow-y-auto p-4"><div className="grid gap-5 sm:grid-cols-[140px_minmax(0,1fr)]"><div className="flex flex-col items-center"><div className="grid size-24 place-items-center rounded-full bg-gradient-to-br from-indigo-600 to-violet-600 text-2xl font-bold text-white">{initials}</div><p className="mt-3 text-center text-[9px] leading-5 text-slate-500 dark:text-slate-400">Profile photo storage is not configured.</p></div><div className="min-w-0 space-y-4"><Field label="Full Name" error={errors.full_name}><div className="relative"><UserRound className="absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-slate-400" /><input name="full_name" defaultValue={profile.fullName} className="h-11 w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 text-xs text-slate-900 outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100" /></div></Field><Field label="Email Address"><div className="relative"><Mail className="absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-slate-400" /><input value={profile.email} disabled className="h-11 w-full rounded-lg border border-slate-200 bg-slate-100 pl-9 pr-3 text-xs text-slate-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400" /></div></Field><Field label="Mobile Number" error={errors.mobile}><input name="mobile" defaultValue={profile.mobile??""} className="h-11 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-900 outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100" /></Field></div></div></div><footer className="flex shrink-0 flex-col-reverse gap-2 border-t border-slate-200 p-3 sm:flex-row sm:justify-end dark:border-slate-800"><button type="button" onClick={onClose} className="h-10 rounded-lg border border-slate-200 bg-white px-4 text-[10px] font-semibold dark:border-slate-700 dark:bg-slate-950">Cancel</button><button type="submit" disabled={busy} className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-indigo-600 to-violet-600 px-4 text-[10px] font-semibold text-white disabled:opacity-60">{busy&&<LoaderCircle className="size-3.5 animate-spin" />}{busy?"Saving...":"Save Changes"}</button></footer></form></div></>;
}
function Field({label,error,children}:{label:string;error?:string;children:React.ReactNode}){return <label className="block"><span className="mb-1.5 block text-[10px] font-semibold text-slate-700 dark:text-slate-200">{label}</span>{children}{error&&<span className="mt-1 block text-[9px] text-rose-500">{error}</span>}</label>}
```

==================================================
UPDATE FILE: src/services/units/mutations.ts
==================================================

File: src/services/units/mutations.ts

```ts
"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireUnitPermission } from "@/services/units/auth";
import { unitFormDataToValues, validateUnit } from "@/validations/unit";
import type { UnitActionResult } from "@/types/unit";

function friendly(error: unknown) {
  const value = error as { code?: string; message?: string };
  const message = value?.message?.toLowerCase() ?? "";
  if (value?.code === "23505" || message.includes("duplicate")) return message.includes("short") ? "Unit symbol / short name already exists." : "Unit name already exists.";
  if (value?.code === "42501" || message.includes("permission")) return "You do not have permission to perform this action.";
  return "Unable to save unit. Please try again.";
}

async function saveUnit(id: string | null, formData: FormData): Promise<UnitActionResult> {
  try {
    const context = await requireUnitPermission(id ? "update" : "create");
    const validation = validateUnit(unitFormDataToValues(formData));
    if (!validation.data) return { ok: false, message: "Please correct the highlighted fields.", fieldErrors: validation.errors };
    const supabase = await createClient();
    const payload = { name: validation.data.name, short_name: validation.data.shortName, description: validation.data.description || null, is_active: validation.data.isActive, updated_at: new Date().toISOString() };
    let unitId = id;
    if (id) {
      const { data, error } = await supabase.from("units").update(payload).eq("id", id).eq("shop_id", context.shopId).select("id").maybeSingle();
      if (error) return { ok: false, message: friendly(error) }; if (!data) return { ok: false, message: "Unit could not be found." };
    } else {
      const { data, error } = await supabase.from("units").insert({ shop_id: context.shopId, ...payload }).select("id").single();
      if (error) return { ok: false, message: friendly(error) }; unitId = data.id;
    }
    revalidatePath("/units"); revalidatePath("/products"); revalidatePath("/inventory");
    return { ok: true, id: unitId ?? undefined, message: id ? "Unit updated successfully" : "Unit added successfully" };
  } catch (error) { return { ok: false, message: friendly(error) }; }
}

export const createUnitAction = (formData: FormData) => saveUnit(null, formData);
export const updateUnitAction = (id: string, formData: FormData) => saveUnit(id, formData);

export async function setUnitActiveAction(id: string, active: boolean): Promise<UnitActionResult> {
  try {
    await requireUnitPermission("update");
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("billnivo_unit_set_active", { p_unit_id: id, p_is_active: active });
    if (error) return { ok: false, message: friendly(error) };
    const row = (data ?? {}) as { id?: string };
    if (!row.id) return { ok: false, message: "Unit could not be found." };
    revalidatePath("/units"); revalidatePath(`/units/${id}`); revalidatePath("/products"); revalidatePath("/inventory");
    return { ok: true, message: active ? "Unit activated successfully" : "Unit deactivated successfully" };
  } catch (error) { return { ok: false, message: friendly(error) }; }
}

export async function deleteUnitAction(id: string): Promise<UnitActionResult> {
  try {
    await requireUnitPermission("delete");
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("billnivo_delete_or_archive_unit", { p_unit_id: id });
    if (error) return { ok: false, message: friendly(error) };
    const result = (data ?? {}) as { action?: "deleted" | "archived" };
    revalidatePath("/units"); revalidatePath("/products"); revalidatePath("/inventory");
    return { ok: true, message: result.action === "deleted" ? "Unit deleted successfully" : "Unit is used by products and was archived instead." };
  } catch (error) { return { ok: false, message: friendly(error) }; }
}
```

==================================================
NEW FILE: supabase/migrations/20260814_notification_profile_unit_runtime_fix.sql
==================================================

File: supabase/migrations/20260814_notification_profile_unit_runtime_fix.sql

```sql
-- BILLNIVO: notification CRUD/bulk + unit active status repair

alter table public.shop_user_permissions drop constraint if exists shop_user_permissions_permission_key_check;
alter table public.shop_user_permissions add constraint shop_user_permissions_permission_key_check check (
  permission_key in ('dashboard','counters','purchases','stock','pos','customers','expenses','profit','reports','shops','users','branches','products','brands','units','suppliers','invoices','payments','notifications')
);

insert into public.shop_user_permissions(shop_id,shop_user_id,permission_key,enabled,can_view,can_create,can_update,can_delete)
select su.shop_id,su.id,'notifications',true,true,(su.role in ('owner','admin')),true,true
from public.shop_users su where su.deleted_at is null
on conflict (shop_user_id,permission_key) do nothing;

create or replace function public.billnivo_can_notification_action(p_action text)
returns boolean language sql stable security definer set search_path=public,pg_temp as $$
  select exists(
    select 1 from public.shop_users su
    left join public.shop_user_permissions p on p.shop_user_id=su.id and p.permission_key='notifications'
    where su.user_id=auth.uid() and su.is_active=true and su.deleted_at is null
      and (su.role in ('owner','admin') or (coalesce(p.enabled,false)=true and case lower(p_action)
        when 'view' then coalesce(p.can_view,false)
        when 'create' then coalesce(p.can_create,false)
        when 'update' then coalesce(p.can_update,false)
        when 'delete' then coalesce(p.can_delete,false)
        else false end))
  );
$$;
grant execute on function public.billnivo_can_notification_action(text) to authenticated;

create or replace function public.billnivo_notification_manual_create(p_title text,p_message text,p_category text,p_priority text default 'normal',p_branch_id uuid default null)
returns uuid language plpgsql security definer set search_path=public,pg_temp as $$
declare v public.shop_users%rowtype; v_id uuid;
begin
  if not public.billnivo_can_notification_action('create') then raise exception 'Permission denied'; end if;
  select * into v from public.shop_users where user_id=auth.uid() and is_active=true and deleted_at is null order by created_at limit 1;
  if p_branch_id is not null and not exists(select 1 from public.branches b where b.id=p_branch_id and b.shop_id=v.shop_id) then raise exception 'Invalid branch'; end if;
  insert into public.notifications(shop_id,shop_user_id,branch_id,category,notification_type,priority,title,message,metadata,is_read,created_at,updated_at)
  values(v.shop_id,v.id,p_branch_id,p_category,'manual',p_priority,btrim(p_title),btrim(p_message),jsonb_build_object('source','manual'),false,now(),now()) returning id into v_id;
  return v_id;
end; $$;
grant execute on function public.billnivo_notification_manual_create(text,text,text,text,uuid) to authenticated;

create or replace function public.billnivo_notification_manual_update(p_notification_id uuid,p_title text,p_message text,p_category text,p_priority text default 'normal',p_branch_id uuid default null)
returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare v public.shop_users%rowtype;
begin
  if not public.billnivo_can_notification_action('update') then raise exception 'Permission denied'; end if;
  select * into v from public.shop_users where user_id=auth.uid() and is_active=true and deleted_at is null order by created_at limit 1;
  update public.notifications set title=btrim(p_title),message=btrim(p_message),category=p_category,priority=p_priority,branch_id=p_branch_id,updated_at=now()
  where id=p_notification_id and shop_user_id=v.id and shop_id=v.shop_id and dismissed_at is null;
  if not found then raise exception 'Notification not found'; end if;
end; $$;
grant execute on function public.billnivo_notification_manual_update(uuid,text,text,text,text,uuid) to authenticated;

create or replace function public.billnivo_notification_bulk_read(p_notification_ids uuid[],p_is_read boolean)
returns integer language plpgsql security definer set search_path=public,pg_temp as $$
declare v_id uuid; v_count integer;
begin
  if not public.billnivo_can_notification_action('update') then raise exception 'Permission denied'; end if;
  select id into v_id from public.shop_users where user_id=auth.uid() and is_active=true and deleted_at is null order by created_at limit 1;
  update public.notifications set is_read=p_is_read,read_at=case when p_is_read then now() else null end,updated_at=now()
  where shop_user_id=v_id and id=any(coalesce(p_notification_ids,array[]::uuid[])) and dismissed_at is null;
  get diagnostics v_count=row_count; return v_count;
end; $$;
grant execute on function public.billnivo_notification_bulk_read(uuid[],boolean) to authenticated;

create or replace function public.billnivo_notification_bulk_delete(p_notification_ids uuid[])
returns integer language plpgsql security definer set search_path=public,pg_temp as $$
declare v_id uuid; v_count integer;
begin
  if not public.billnivo_can_notification_action('delete') then raise exception 'Permission denied'; end if;
  select id into v_id from public.shop_users where user_id=auth.uid() and is_active=true and deleted_at is null order by created_at limit 1;
  delete from public.notifications where shop_user_id=v_id and id=any(coalesce(p_notification_ids,array[]::uuid[]));
  get diagnostics v_count=row_count; return v_count;
end; $$;
grant execute on function public.billnivo_notification_bulk_delete(uuid[]) to authenticated;

create or replace function public.billnivo_notification_delete_all()
returns integer language plpgsql security definer set search_path=public,pg_temp as $$
declare v_id uuid; v_count integer;
begin
  if not public.billnivo_can_notification_action('delete') then raise exception 'Permission denied'; end if;
  select id into v_id from public.shop_users where user_id=auth.uid() and is_active=true and deleted_at is null order by created_at limit 1;
  delete from public.notifications where shop_user_id=v_id;
  get diagnostics v_count=row_count; return v_count;
end; $$;
grant execute on function public.billnivo_notification_delete_all() to authenticated;

create or replace function public.billnivo_unit_set_active(p_unit_id uuid,p_is_active boolean)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare v public.shop_users%rowtype; allowed boolean:=false;
begin
  select * into v from public.shop_users where user_id=auth.uid() and is_active=true and deleted_at is null order by created_at limit 1;
  if v.id is null then raise exception 'Authentication required'; end if;
  if v.role in ('owner','admin') then allowed:=true; else
    select coalesce((select p.enabled and p.can_update from public.shop_user_permissions p where p.shop_user_id=v.id and p.permission_key='units' limit 1),(select p.enabled and p.can_update from public.shop_user_permissions p where p.shop_user_id=v.id and p.permission_key='products' limit 1),false) into allowed;
  end if;
  if not allowed then raise exception 'Permission denied'; end if;
  update public.units set is_active=p_is_active,updated_at=now() where id=p_unit_id and shop_id=v.shop_id;
  if not found then raise exception 'Unit not found'; end if;
  return jsonb_build_object('id',p_unit_id,'is_active',p_is_active);
end; $$;
grant execute on function public.billnivo_unit_set_active(uuid,boolean) to authenticated;

notify pgrst,'reload schema';
```

# Apply order

1. Run `supabase/migrations/20260814_notification_profile_unit_runtime_fix.sql` in the same Supabase project.
2. Apply the TypeScript/TSX files.
3. Run `npm run build`.
4. Restart `npm run dev`.

# Verification

- Notification Preferences: test at 375×667 in both Light and Dark. It must fill the available width, use compact stacked cards, and show no large blank column.
- Notifications: Owner/Admin can Create, Edit, Delete single, select rows, Select page, mark selected Read/Unread, Delete selected, and Delete all.
- Change Password: network payload must contain both `password` and `current_password`; the previous `current_password_required` response should no longer occur.
- Edit Profile and Change Password: mobile sheet must stay inside the viewport and dark theme surfaces/inputs/text must remain readable.
- Units: test Inactive → Active and Active → Inactive. The action now calls `billnivo_unit_set_active`.
