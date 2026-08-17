# FILES TO CREATE / UPDATE

- NEW FILE: `src/types/notification.ts`
- NEW FILE: `src/services/notifications/auth.ts`
- NEW FILE: `src/services/notifications/queries.ts`
- NEW FILE: `src/services/notifications/mutations.ts`
- NEW FILE: `src/lib/notifications/related-route.ts`
- NEW FILE: `src/components/notifications/notification-ui.tsx`
- NEW FILE: `src/components/notifications/notification-bell.tsx`
- NEW FILE: `src/components/notifications/notification-item.tsx`
- NEW FILE: `src/components/notifications/notification-filters.tsx`
- NEW FILE: `src/components/notifications/notification-pagination.tsx`
- NEW FILE: `src/components/notifications/notification-preferences.tsx`
- NEW FILE: `src/app/notifications/page.tsx`
- NEW FILE: `src/app/notifications/loading.tsx`
- NEW FILE: `src/app/notifications/error.tsx`
- UPDATE FILE: `src/components/layout/header.tsx`
- UPDATE FILE: `src/components/layout/sidebar.tsx`
- NEW FILE: `supabase/migrations/20260814_notification_center.sql`

# Billnivo — Notification Center — Full Next.js + Supabase Implementation

## Existing project inspection

The inspected project does **not** currently contain suitable persistent notification tables such as `notifications`, `user_notifications`, or `notification_preferences`. Existing occurrences of the word "notification" are UI toast helpers, not a persisted Notification Center.

The current project already contains:

- the actual Header at `src/components/layout/header.tsx`,
- the actual Sidebar at `src/components/layout/sidebar.tsx`,
- Supabase browser/server clients under `src/lib/supabase/`,
- authenticated `shop_users` membership,
- the Billnivo toast viewport/provider,
- light/dark theme,
- App Router pages,
- existing routes for Products, Purchases, Payments, Invoices, Suppliers, Customers, Expenses, Users and Branches.

The current project does not contain an existing Supabase Realtime subscription. This implementation adds **one isolated Realtime subscription inside the notification bell only**, filtered to the current `shop_user_id`, and cleans it up when the component unmounts.

## DATABASE CHANGES REQUIRED

Because no suitable Notification Center persistence exists, the migration creates:

- `public.notifications`
- `public.notification_preferences`

It also creates:

- tenant/user-scoped RLS,
- indexes for unread/search/filter/pagination,
- deduplication support through `dedupe_key`,
- database RPCs for list/statistics/read-state/preferences,
- a secure helper RPC for server/database producers to upsert a notification,
- Supabase Realtime publication for `public.notifications`.

### Important delivery-channel rule

This implementation provides **working In-App notifications only**.

Email, SMS and WhatsApp are shown in Notification Preferences as **Not Configured** because the inspected project contains no delivery worker/provider integration for those channels. The UI does not pretend those services are working.

### Low-stock duplication rule

This module does not create low-stock records merely because a React page is opened.

`notifications.dedupe_key` plus `billnivo_upsert_notification(...)` supports safe server/database-side producers. A producer can reuse a stable key such as:

`low-stock:<product-id>:<branch-id>`

and repeated calls update the existing active alert instead of inserting unlimited duplicates.

No additional npm library is required.

==================================================
NEW FILE: src/types/notification.ts
==================================================

File: src/types/notification.ts

```ts
export type NotificationCategory =
  | "inventory"
  | "sales"
  | "purchases"
  | "payments"
  | "expenses"
  | "users"
  | "branches"
  | "system";

export type NotificationPriority =
  | "low"
  | "normal"
  | "high"
  | "critical";

export type NotificationStatusFilter =
  | "all"
  | "unread"
  | "read";

export type NotificationDateFilter =
  | "all"
  | "today"
  | "7days"
  | "30days";

export interface NotificationRecord {
  id: string;
  shop_id: string;
  shop_user_id: string;
  branch_id: string | null;
  branch_name: string | null;
  category: NotificationCategory;
  notification_type: string;
  priority: NotificationPriority;
  title: string;
  message: string;
  related_module: string | null;
  related_record_id: string | null;
  metadata: Record<string, unknown>;
  is_read: boolean;
  read_at: string | null;
  dismissed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface NotificationStats {
  all: number;
  unread: number;
  important: number;
  today: number;
}

export interface NotificationFilters {
  query?: string;
  category?: NotificationCategory | "all";
  priority?: NotificationPriority | "all";
  status?: NotificationStatusFilter;
  date?: NotificationDateFilter;
  branchId?: string | null;
  page?: number;
  pageSize?: number;
}

export interface NotificationListResult {
  notifications: NotificationRecord[];
  count: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface NotificationBranchOption {
  id: string;
  name: string;
}

export interface NotificationPreference {
  category: NotificationCategory;
  in_app_enabled: boolean;
}

export interface NotificationActionResult {
  ok: boolean;
  message: string;
}

export interface NotificationBootstrap {
  shopUserId: string;
  shopId: string;
}
```

==================================================
NEW FILE: src/services/notifications/auth.ts
==================================================

File: src/services/notifications/auth.ts

```ts
import "server-only";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { NotificationBootstrap } from "@/types/notification";

export async function requireNotificationMembership(): Promise<NotificationBootstrap> {
  const supabase = await createClient();

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) redirect("/login");

  const { data, error } = await supabase
    .from("shop_users")
    .select("id,shop_id")
    .eq("user_id", user.id)
    .eq("is_active", true)
    .is("deleted_at", null)
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();

  if (error) {
    throw new Error("Unable to verify notification access.");
  }

  if (!data?.id || !data.shop_id) {
    throw new Error("No active shop is assigned to this account.");
  }

  return {
    shopUserId: data.id,
    shopId: data.shop_id,
  };
}
```

==================================================
NEW FILE: src/lib/notifications/related-route.ts
==================================================

File: src/lib/notifications/related-route.ts

```ts
import type { NotificationRecord } from "@/types/notification";

export function notificationRelatedHref(
  notification: Pick<
    NotificationRecord,
    "related_module" | "related_record_id"
  >,
): string | null {
  const id = notification.related_record_id;
  const module = notification.related_module?.toLowerCase();

  if (!id || !module) return null;

  switch (module) {
    case "product":
    case "products":
      return `/products/${encodeURIComponent(id)}`;

    case "purchase":
    case "purchases":
      return `/purchases/${encodeURIComponent(id)}`;

    case "invoice":
    case "invoices":
      return `/invoices/${encodeURIComponent(id)}`;

    case "supplier":
    case "suppliers":
      return `/suppliers/${encodeURIComponent(id)}`;

    case "customer":
    case "customers":
      return `/customers/${encodeURIComponent(id)}`;

    case "expense":
    case "expenses":
      return `/expenses/${encodeURIComponent(id)}`;

    case "branch":
    case "branches":
      return `/branches/${encodeURIComponent(id)}`;

    case "user":
    case "users":
      return `/users/${encodeURIComponent(id)}`;

    case "payment":
    case "payments":
      return `/payments/receipt/${encodeURIComponent(id)}`;

    default:
      return null;
  }
}

export function notificationActionLabel(
  notification: Pick<NotificationRecord, "related_module">,
) {
  const module = notification.related_module?.toLowerCase();

  switch (module) {
    case "product":
    case "products":
      return "View Product";
    case "purchase":
    case "purchases":
      return "View Purchase";
    case "invoice":
    case "invoices":
      return "View Invoice";
    case "supplier":
    case "suppliers":
      return "View Supplier";
    case "customer":
    case "customers":
      return "View Customer";
    case "expense":
    case "expenses":
      return "View Expense";
    case "branch":
    case "branches":
      return "View Branch";
    case "user":
    case "users":
      return "View User";
    case "payment":
    case "payments":
      return "View Payment";
    default:
      return "View Details";
  }
}
```

==================================================
NEW FILE: src/services/notifications/queries.ts
==================================================

File: src/services/notifications/queries.ts

```ts
import "server-only";

import { createClient } from "@/lib/supabase/server";
import { requireNotificationMembership } from "@/services/notifications/auth";
import type {
  NotificationBranchOption,
  NotificationFilters,
  NotificationListResult,
  NotificationPreference,
  NotificationRecord,
  NotificationStats,
} from "@/types/notification";

function clean(value?: string) {
  const text = value?.trim() ?? "";
  return text || null;
}

export async function getNotificationList(
  filters: NotificationFilters,
): Promise<NotificationListResult> {
  await requireNotificationMembership();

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

  if (error) {
    throw new Error("Unable to load notifications. Please try again.");
  }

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
  await requireNotificationMembership();
  const supabase = await createClient();

  const { data, error } = await supabase.rpc("billnivo_notification_stats");

  if (error) {
    throw new Error("Unable to load notification statistics.");
  }

  const payload = (data ?? {}) as {
    all_notifications?: number;
    unread?: number;
    important?: number;
    today?: number;
  };

  return {
    all: Number(payload.all_notifications ?? 0),
    unread: Number(payload.unread ?? 0),
    important: Number(payload.important ?? 0),
    today: Number(payload.today ?? 0),
  };
}

export async function getNotificationBranches(): Promise<NotificationBranchOption[]> {
  const { shopId } = await requireNotificationMembership();
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("branches")
    .select("id,name")
    .eq("shop_id", shopId)
    .eq("is_active", true)
    .order("is_main", { ascending: false })
    .order("name");

  if (error) return [];

  return (data ?? []).map((row) => ({
    id: row.id,
    name: row.name,
  }));
}

export async function getNotificationPreferences(): Promise<NotificationPreference[]> {
  await requireNotificationMembership();
  const supabase = await createClient();

  const { data, error } = await supabase.rpc("billnivo_notification_preferences");

  if (error) {
    throw new Error("Unable to load notification preferences.");
  }

  return (Array.isArray(data) ? data : []) as NotificationPreference[];
}
```

==================================================
NEW FILE: src/services/notifications/mutations.ts
==================================================

File: src/services/notifications/mutations.ts

```ts
"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireNotificationMembership } from "@/services/notifications/auth";
import type {
  NotificationActionResult,
  NotificationCategory,
} from "@/types/notification";

function result(ok: boolean, message: string): NotificationActionResult {
  return { ok, message };
}

export async function setNotificationReadAction(
  id: string,
  isRead: boolean,
): Promise<NotificationActionResult> {
  try {
    const { shopUserId } = await requireNotificationMembership();
    const supabase = await createClient();

    const { data, error } = await supabase
      .from("notifications")
      .update({
        is_read: isRead,
        read_at: isRead ? new Date().toISOString() : null,
        updated_at: new Date().toISOString(),
      })
      .eq("id", id)
      .eq("shop_user_id", shopUserId)
      .is("dismissed_at", null)
      .select("id")
      .maybeSingle();

    if (error || !data) {
      return result(false, "Unable to update notification. Please try again.");
    }

    revalidatePath("/notifications");

    return result(
      true,
      isRead ? "Notification marked as read" : "Notification marked as unread",
    );
  } catch {
    return result(false, "Unable to update notification. Please try again.");
  }
}

export async function markAllNotificationsReadAction(): Promise<NotificationActionResult> {
  try {
    const { shopUserId } = await requireNotificationMembership();
    const supabase = await createClient();

    const { error } = await supabase
      .from("notifications")
      .update({
        is_read: true,
        read_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq("shop_user_id", shopUserId)
      .eq("is_read", false)
      .is("dismissed_at", null);

    if (error) {
      return result(false, "Unable to mark notifications as read.");
    }

    revalidatePath("/notifications");
    return result(true, "All notifications marked as read");
  } catch {
    return result(false, "Unable to mark notifications as read.");
  }
}

export async function dismissNotificationAction(
  id: string,
): Promise<NotificationActionResult> {
  try {
    const { shopUserId } = await requireNotificationMembership();
    const supabase = await createClient();

    const { data, error } = await supabase
      .from("notifications")
      .update({
        dismissed_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq("id", id)
      .eq("shop_user_id", shopUserId)
      .select("id")
      .maybeSingle();

    if (error || !data) {
      return result(false, "Unable to dismiss notification. Please try again.");
    }

    revalidatePath("/notifications");
    return result(true, "Notification dismissed");
  } catch {
    return result(false, "Unable to dismiss notification. Please try again.");
  }
}

export async function saveNotificationPreferencesAction(
  values: Array<{
    category: NotificationCategory;
    in_app_enabled: boolean;
  }>,
): Promise<NotificationActionResult> {
  try {
    await requireNotificationMembership();
    const supabase = await createClient();

    const allowed: NotificationCategory[] = [
      "inventory",
      "sales",
      "purchases",
      "payments",
      "expenses",
      "users",
      "branches",
      "system",
    ];

    const clean = values.filter((value) => allowed.includes(value.category));

    const { error } = await supabase.rpc("billnivo_save_notification_preferences", {
      p_preferences: clean,
    });

    if (error) {
      return result(false, "Unable to save notification preferences.");
    }

    revalidatePath("/notifications");
    return result(true, "Notification preferences updated successfully");
  } catch {
    return result(false, "Unable to save notification preferences.");
  }
}
```

==================================================
NEW FILE: src/components/notifications/notification-ui.tsx
==================================================

File: src/components/notifications/notification-ui.tsx

```tsx
"use client";

import {
  Bell,
  CircleAlert,
  CircleDollarSign,
  FileText,
  Package,
  Receipt,
  ShieldAlert,
  ShoppingCart,
  Store,
  Users,
} from "lucide-react";
import type {
  NotificationCategory,
  NotificationPriority,
} from "@/types/notification";

export function relativeTime(value: string) {
  const date = new Date(value);
  const seconds = Math.max(1, Math.floor((Date.now() - date.getTime()) / 1000));

  if (seconds < 60) return "Just now";
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes} min${minutes === 1 ? "" : "s"} ago`;

  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} hour${hours === 1 ? "" : "s"} ago`;

  const days = Math.floor(hours / 24);
  if (days < 7) return `${days} day${days === 1 ? "" : "s"} ago`;

  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(date);
}

export function NotificationCategoryIcon({
  category,
}: {
  category: NotificationCategory;
}) {
  const configs = {
    inventory: {
      icon: Package,
      className:
        "bg-rose-50 text-rose-500 dark:bg-rose-500/10 dark:text-rose-300",
    },
    sales: {
      icon: FileText,
      className:
        "bg-indigo-50 text-indigo-500 dark:bg-indigo-500/10 dark:text-violet-300",
    },
    purchases: {
      icon: ShoppingCart,
      className:
        "bg-orange-50 text-orange-500 dark:bg-orange-500/10 dark:text-orange-300",
    },
    payments: {
      icon: CircleDollarSign,
      className:
        "bg-emerald-50 text-emerald-500 dark:bg-emerald-500/10 dark:text-emerald-300",
    },
    expenses: {
      icon: Receipt,
      className:
        "bg-amber-50 text-amber-500 dark:bg-amber-500/10 dark:text-amber-300",
    },
    users: {
      icon: Users,
      className:
        "bg-sky-50 text-sky-500 dark:bg-sky-500/10 dark:text-sky-300",
    },
    branches: {
      icon: Store,
      className:
        "bg-violet-50 text-violet-500 dark:bg-violet-500/10 dark:text-violet-300",
    },
    system: {
      icon: ShieldAlert,
      className:
        "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300",
    },
  } as const;

  const config = configs[category] ?? {
    icon: Bell,
    className: "bg-slate-100 text-slate-500 dark:bg-slate-800",
  };

  const Icon = config.icon;

  return (
    <span
      className={`grid size-10 shrink-0 place-items-center rounded-xl ${config.className}`}
    >
      <Icon className="size-4" />
    </span>
  );
}

export function PriorityBadge({
  priority,
}: {
  priority: NotificationPriority;
}) {
  const styles = {
    low: "border-slate-200 bg-slate-50 text-slate-500 dark:border-slate-700 dark:bg-slate-800",
    normal:
      "border-sky-200 bg-sky-50 text-sky-600 dark:border-sky-500/20 dark:bg-sky-500/10 dark:text-sky-300",
    high: "border-amber-200 bg-amber-50 text-amber-600 dark:border-amber-500/20 dark:bg-amber-500/10 dark:text-amber-300",
    critical:
      "border-rose-200 bg-rose-50 text-rose-600 dark:border-rose-500/20 dark:bg-rose-500/10 dark:text-rose-300",
  };

  return (
    <span
      className={`inline-flex items-center rounded-md border px-2 py-1 text-[9px] font-semibold capitalize ${styles[priority]}`}
    >
      {priority}
    </span>
  );
}

export function CategoryBadge({
  category,
}: {
  category: NotificationCategory;
}) {
  return (
    <span className="inline-flex rounded-md bg-indigo-50 px-2 py-1 text-[9px] font-semibold capitalize text-indigo-600 dark:bg-indigo-500/10 dark:text-violet-300">
      {category}
    </span>
  );
}

export function NotificationEmpty({
  unreadOnly = false,
}: {
  unreadOnly?: boolean;
}) {
  return (
    <div className="grid min-h-80 place-items-center px-5 py-10 text-center">
      <div>
        <div className="mx-auto grid size-20 place-items-center rounded-full bg-indigo-50 text-indigo-600 dark:bg-indigo-500/10 dark:text-violet-300">
          <Bell className="size-9" />
        </div>

        <h3 className="mt-5 text-base font-bold">
          {unreadOnly ? "No unread notifications" : "You're all caught up!"}
        </h3>

        <p className="mx-auto mt-2 max-w-sm text-xs leading-6 text-slate-500 dark:text-slate-400">
          {unreadOnly
            ? "You've read all your notifications."
            : "There are no notifications matching your current filters."}
        </p>
      </div>
    </div>
  );
}
```

==================================================
NEW FILE: src/components/notifications/notification-item.tsx
==================================================

File: src/components/notifications/notification-item.tsx

```tsx
"use client";

import {
  Check,
  ExternalLink,
  MoreVertical,
  Trash2,
  Undo2,
} from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useBillnivo } from "@/providers/billnivo-provider";
import {
  CategoryBadge,
  NotificationCategoryIcon,
  PriorityBadge,
  relativeTime,
} from "@/components/notifications/notification-ui";
import {
  dismissNotificationAction,
  setNotificationReadAction,
} from "@/services/notifications/mutations";
import {
  notificationActionLabel,
  notificationRelatedHref,
} from "@/lib/notifications/related-route";
import type { NotificationRecord } from "@/types/notification";

export function NotificationItem({
  notification,
  compact = false,
}: {
  notification: NotificationRecord;
  compact?: boolean;
}) {
  const router = useRouter();
  const { addToast } = useBillnivo();
  const [menuOpen, setMenuOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const href = notificationRelatedHref(notification);

  async function setRead(isRead: boolean) {
    setBusy(true);
    const result = await setNotificationReadAction(notification.id, isRead);
    setBusy(false);

    addToast(
      result.message,
      result.ok ? "success" : "error",
    );

    if (result.ok) router.refresh();
  }

  async function dismiss() {
    setBusy(true);
    const result = await dismissNotificationAction(notification.id);
    setBusy(false);

    addToast(result.message, result.ok ? "success" : "error");
    if (result.ok) router.refresh();
  }

  async function openRelated() {
    if (!notification.is_read) await setRead(true);
  }

  return (
    <article
      className={`relative flex gap-3 border-b border-slate-100 px-3 py-3 last:border-0 sm:px-4 dark:border-slate-800 ${
        notification.is_read
          ? "bg-white dark:bg-[#0b1d2b]"
          : "bg-indigo-50/40 dark:bg-indigo-500/[0.045]"
      }`}
    >
      {!notification.is_read && (
        <span className="absolute left-1 top-1/2 size-1.5 -translate-y-1/2 rounded-full bg-indigo-500" />
      )}

      <NotificationCategoryIcon category={notification.category} />

      <div className="min-w-0 flex-1">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <h3 className="truncate text-[11px] font-semibold text-slate-900 dark:text-slate-100">
              {notification.title}
            </h3>

            <p className="mt-1 line-clamp-2 text-[10px] leading-4 text-slate-500 dark:text-slate-400">
              {notification.message}
            </p>
          </div>

          <span className="shrink-0 text-[9px] text-slate-400">
            {relativeTime(notification.created_at)}
          </span>
        </div>

        {!compact && notification.branch_name && (
          <p className="mt-1 text-[9px] text-slate-400">
            Branch: {notification.branch_name}
          </p>
        )}

        <div className="mt-2 flex flex-wrap items-center gap-2">
          <CategoryBadge category={notification.category} />
          <PriorityBadge priority={notification.priority} />

          {href && (
            <Link
              href={href}
              onClick={() => void openRelated()}
              className="ml-auto inline-flex h-7 items-center gap-1.5 rounded-md border border-indigo-200 px-2.5 text-[9px] font-semibold text-indigo-600 hover:bg-indigo-50 dark:border-indigo-500/30 dark:text-violet-300 dark:hover:bg-indigo-500/10"
            >
              {notificationActionLabel(notification)}
              <ExternalLink className="size-3" />
            </Link>
          )}
        </div>
      </div>

      {!compact && (
        <div className="relative shrink-0">
          <button
            type="button"
            disabled={busy}
            onClick={() => setMenuOpen((value) => !value)}
            className="grid size-8 place-items-center rounded-lg text-slate-400 hover:bg-slate-100 disabled:opacity-50 dark:hover:bg-slate-800"
            aria-label="Notification actions"
          >
            <MoreVertical className="size-4" />
          </button>

          {menuOpen && (
            <div className="absolute right-0 top-8 z-30 w-40 overflow-hidden rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl dark:border-slate-700 dark:bg-[#0d2030]">
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  void setRead(!notification.is_read);
                }}
                className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-[10px] hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                {notification.is_read ? (
                  <Undo2 className="size-3.5" />
                ) : (
                  <Check className="size-3.5" />
                )}
                {notification.is_read ? "Mark as unread" : "Mark as read"}
              </button>

              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  void dismiss();
                }}
                className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-[10px] text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-500/10"
              >
                <Trash2 className="size-3.5" />
                Dismiss
              </button>
            </div>
          )}
        </div>
      )}
    </article>
  );
}
```

==================================================
NEW FILE: src/components/notifications/notification-bell.tsx
==================================================

File: src/components/notifications/notification-bell.tsx

```tsx
"use client";

import { Bell, CheckCheck, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { useBillnivo } from "@/providers/billnivo-provider";
import { NotificationItem } from "@/components/notifications/notification-item";
import { markAllNotificationsReadAction } from "@/services/notifications/mutations";
import type { NotificationRecord } from "@/types/notification";

export function NotificationBell() {
  const router = useRouter();
  const { addToast } = useBillnivo();
  const ref = useRef<HTMLDivElement>(null);

  const [open, setOpen] = useState(false);
  const [shopUserId, setShopUserId] = useState<string | null>(null);
  const [items, setItems] = useState<NotificationRecord[]>([]);
  const [unread, setUnread] = useState(0);
  const [loading, setLoading] = useState(true);

  async function refresh() {
    const supabase = createClient();

    const { data: auth } = await supabase.auth.getUser();
    if (!auth.user) {
      setLoading(false);
      return;
    }

    const { data: membership } = await supabase
      .from("shop_users")
      .select("id")
      .eq("user_id", auth.user.id)
      .eq("is_active", true)
      .is("deleted_at", null)
      .order("created_at", { ascending: true })
      .limit(1)
      .maybeSingle();

    if (!membership?.id) {
      setLoading(false);
      return;
    }

    setShopUserId(membership.id);

    const [recent, count] = await Promise.all([
      supabase
        .from("notifications")
        .select(
          "id,shop_id,shop_user_id,branch_id,category,notification_type,priority,title,message,related_module,related_record_id,metadata,is_read,read_at,dismissed_at,created_at,updated_at,branches(name)",
        )
        .eq("shop_user_id", membership.id)
        .is("dismissed_at", null)
        .order("created_at", { ascending: false })
        .limit(6),
      supabase
        .from("notifications")
        .select("id", { count: "exact", head: true })
        .eq("shop_user_id", membership.id)
        .eq("is_read", false)
        .is("dismissed_at", null),
    ]);

    setItems(
      (recent.data ?? []).map((row) => {
        const branch = Array.isArray(row.branches)
          ? row.branches[0]
          : row.branches;

        return {
          ...row,
          branch_name:
            (branch as { name?: string } | null)?.name ?? null,
          branches: undefined,
        } as unknown as NotificationRecord;
      }),
    );

    setUnread(count.count ?? 0);
    setLoading(false);
  }

  useEffect(() => {
    void refresh();
  }, []);

  useEffect(() => {
    const close = (event: MouseEvent) => {
      if (ref.current && !ref.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };

    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  useEffect(() => {
    if (!shopUserId) return;

    const supabase = createClient();

    const channel = supabase
      .channel(`billnivo-notifications-${shopUserId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "notifications",
          filter: `shop_user_id=eq.${shopUserId}`,
        },
        () => {
          void refresh();
        },
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [shopUserId]);

  async function markAllRead() {
    const result = await markAllNotificationsReadAction();
    addToast(result.message, result.ok ? "success" : "error");

    if (result.ok) {
      await refresh();
      router.refresh();
    }
  }

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        className="relative grid size-8 place-items-center rounded-md text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
        aria-label="Notifications"
        aria-expanded={open}
      >
        <Bell className="size-4" />

        {unread > 0 && (
          <span className="absolute -right-1 -top-1 grid min-w-4 place-items-center rounded-full bg-rose-500 px-1 text-[8px] font-bold leading-4 text-white ring-2 ring-white dark:ring-[#071521]">
            {unread > 99 ? "99+" : unread}
          </span>
        )}
      </button>

      {open && (
        <>
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="fixed inset-0 z-40 bg-slate-950/10 backdrop-blur-[1px] sm:hidden dark:bg-black/20"
            aria-label="Close notifications"
          />

          <section className="fixed left-3 right-3 top-[4.1rem] z-50 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl sm:absolute sm:left-auto sm:right-0 sm:top-[calc(100%+8px)] sm:w-[390px] dark:border-slate-700 dark:bg-[#0d2030]">
            <header className="flex items-center gap-3 border-b border-slate-100 px-4 py-3 dark:border-slate-800">
              <div className="min-w-0 flex-1">
                <h2 className="text-xs font-semibold">Notifications</h2>
                <p className="mt-0.5 text-[9px] text-rose-500">
                  {unread} unread
                </p>
              </div>

              {unread > 0 && (
                <button
                  type="button"
                  onClick={() => void markAllRead()}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2 text-[9px] font-semibold text-indigo-600 hover:bg-indigo-50 dark:text-violet-300 dark:hover:bg-indigo-500/10"
                >
                  <CheckCheck className="size-3.5" />
                  Mark all as read
                </button>
              )}

              <button
                type="button"
                onClick={() => setOpen(false)}
                className="grid size-8 place-items-center rounded-lg text-slate-400 hover:bg-slate-100 sm:hidden dark:hover:bg-slate-800"
              >
                <X className="size-4" />
              </button>
            </header>

            <div className="max-h-[min(62vh,430px)] overflow-y-auto">
              {loading ? (
                <div className="space-y-2 p-3">
                  {Array.from({ length: 4 }).map((_, index) => (
                    <div
                      key={index}
                      className="h-16 animate-pulse rounded-xl bg-slate-100 dark:bg-slate-800"
                    />
                  ))}
                </div>
              ) : items.length ? (
                items.map((item) => (
                  <NotificationItem key={item.id} notification={item} compact />
                ))
              ) : (
                <div className="px-5 py-10 text-center">
                  <Bell className="mx-auto size-7 text-slate-300" />
                  <p className="mt-3 text-xs font-semibold">You're all caught up!</p>
                  <p className="mt-1 text-[10px] text-slate-400">
                    There are no notifications right now.
                  </p>
                </div>
              )}
            </div>

            <footer className="border-t border-slate-100 p-2 dark:border-slate-800">
              <Link
                href="/notifications"
                onClick={() => setOpen(false)}
                className="flex h-9 items-center justify-center rounded-lg text-[10px] font-semibold text-indigo-600 hover:bg-indigo-50 dark:text-violet-300 dark:hover:bg-indigo-500/10"
              >
                View All Notifications →
              </Link>
            </footer>
          </section>
        </>
      )}
    </div>
  );
}
```

==================================================
NEW FILE: src/components/notifications/notification-filters.tsx
==================================================

File: src/components/notifications/notification-filters.tsx

```tsx
"use client";

import { Filter, RotateCcw, Search } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import type { NotificationBranchOption } from "@/types/notification";

export function NotificationFilters({
  branches,
}: {
  branches: NotificationBranchOption[];
}) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [query, setQuery] = useState(params.get("query") ?? "");
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const next = new URLSearchParams(params.toString());

      if (query.trim()) next.set("query", query.trim());
      else next.delete("query");

      next.delete("page");
      router.replace(`${pathname}?${next.toString()}`);
    }, 350);

    return () => window.clearTimeout(timer);
  }, [query, pathname, router, params]);

  function change(key: string, value: string) {
    const next = new URLSearchParams(params.toString());

    if (!value || value === "all") next.delete(key);
    else next.set(key, value);

    next.delete("page");
    router.replace(`${pathname}?${next.toString()}`);
  }

  function reset() {
    setQuery("");
    setMobileOpen(false);

    const category = params.get("category");
    router.replace(category ? `${pathname}?category=${category}` : pathname);
  }

  const selectClass =
    "h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-[10px] outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950/40";

  return (
    <>
      <div className="flex gap-2">
        <div className="relative min-w-0 flex-1">
          <Search className="absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-slate-400" />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search notifications..."
            className="h-9 w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 text-[10px] outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950/40"
          />
        </div>

        <button
          type="button"
          onClick={() => setMobileOpen((value) => !value)}
          className="inline-flex size-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 md:hidden dark:border-slate-700"
        >
          <Filter className="size-4" />
        </button>
      </div>

      <div className={`${mobileOpen ? "grid" : "hidden"} gap-2 md:grid md:grid-cols-5`}>
        <select
          className={selectClass}
          value={params.get("priority") ?? "all"}
          onChange={(event) => change("priority", event.target.value)}
        >
          <option value="all">All Priorities</option>
          <option value="low">Low</option>
          <option value="normal">Normal</option>
          <option value="high">High</option>
          <option value="critical">Critical</option>
        </select>

        <select
          className={selectClass}
          value={params.get("status") ?? "all"}
          onChange={(event) => change("status", event.target.value)}
        >
          <option value="all">All Status</option>
          <option value="unread">Unread</option>
          <option value="read">Read</option>
        </select>

        <select
          className={selectClass}
          value={params.get("date") ?? "all"}
          onChange={(event) => change("date", event.target.value)}
        >
          <option value="all">All Dates</option>
          <option value="today">Today</option>
          <option value="7days">Last 7 Days</option>
          <option value="30days">Last 30 Days</option>
        </select>

        <select
          className={selectClass}
          value={params.get("branch") ?? "all"}
          onChange={(event) => change("branch", event.target.value)}
        >
          <option value="all">All Branches</option>
          {branches.map((branch) => (
            <option key={branch.id} value={branch.id}>
              {branch.name}
            </option>
          ))}
        </select>

        <button
          type="button"
          onClick={reset}
          className="inline-flex h-9 items-center justify-center gap-2 rounded-lg border border-slate-200 px-3 text-[10px] font-semibold dark:border-slate-700"
        >
          <RotateCcw className="size-3.5" />
          Clear Filters
        </button>
      </div>
    </>
  );
}
```

==================================================
NEW FILE: src/components/notifications/notification-pagination.tsx
==================================================

File: src/components/notifications/notification-pagination.tsx

```tsx
import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";

function href(
  params: Record<string, string | undefined>,
  page: number,
) {
  const next = new URLSearchParams();

  Object.entries(params).forEach(([key, value]) => {
    if (value && key !== "page") next.set(key, value);
  });

  next.set("page", String(page));
  return `?${next.toString()}`;
}

export function NotificationPagination({
  page,
  pageSize,
  total,
  totalPages,
  searchParams,
}: {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
  searchParams: Record<string, string | undefined>;
}) {
  const start = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const end = Math.min(total, page * pageSize);

  return (
    <div className="flex flex-col gap-3 border-t border-slate-200 px-4 py-3 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800">
      <p className="text-[9px] text-slate-400">
        Showing {start} to {end} of {total} notifications
      </p>

      <div className="flex items-center gap-1">
        <Link
          href={page <= 1 ? "#" : href(searchParams, page - 1)}
          aria-disabled={page <= 1}
          className="grid size-8 place-items-center rounded-lg border border-slate-200 aria-disabled:pointer-events-none aria-disabled:opacity-40 dark:border-slate-700"
        >
          <ChevronLeft className="size-3.5" />
        </Link>

        <span className="grid size-8 place-items-center rounded-lg bg-gradient-to-r from-indigo-600 to-violet-600 text-[10px] font-semibold text-white">
          {page}
        </span>

        <Link
          href={page >= totalPages ? "#" : href(searchParams, page + 1)}
          aria-disabled={page >= totalPages}
          className="grid size-8 place-items-center rounded-lg border border-slate-200 aria-disabled:pointer-events-none aria-disabled:opacity-40 dark:border-slate-700"
        >
          <ChevronRight className="size-3.5" />
        </Link>
      </div>
    </div>
  );
}
```

==================================================
NEW FILE: src/components/notifications/notification-preferences.tsx
==================================================

File: src/components/notifications/notification-preferences.tsx

```tsx
"use client";

import { Save, X } from "lucide-react";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useBillnivo } from "@/providers/billnivo-provider";
import { saveNotificationPreferencesAction } from "@/services/notifications/mutations";
import type {
  NotificationCategory,
  NotificationPreference,
} from "@/types/notification";

const labels: Record<NotificationCategory, string> = {
  inventory: "Inventory Alerts",
  sales: "Sales Alerts",
  purchases: "Purchase Alerts",
  payments: "Payment Alerts",
  expenses: "Expense Alerts",
  users: "User & Account Alerts",
  branches: "Branch Alerts",
  system: "System Alerts",
};

export function NotificationPreferences({
  initial,
}: {
  initial: NotificationPreference[];
}) {
  const router = useRouter();
  const { addToast } = useBillnivo();
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const [values, setValues] = useState<Record<NotificationCategory, boolean>>(
    Object.fromEntries(
      initial.map((item) => [item.category, item.in_app_enabled]),
    ) as Record<NotificationCategory, boolean>,
  );

  async function save() {
    setSaving(true);

    const payload = (Object.entries(values) as Array<
      [NotificationCategory, boolean]
    >).map(([category, in_app_enabled]) => ({
      category,
      in_app_enabled,
    }));

    const result = await saveNotificationPreferencesAction(payload);

    setSaving(false);
    addToast(result.message, result.ok ? "success" : "error");

    if (result.ok) {
      setOpen(false);
      router.refresh();
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex h-9 items-center justify-center rounded-lg border border-slate-200 px-3 text-[10px] font-semibold hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
      >
        Notification Settings
      </button>

      {open && (
        <>
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="fixed inset-0 z-[70] bg-slate-950/30 backdrop-blur-[1px]"
          />

          <aside className="fixed inset-y-0 right-0 z-[75] w-full max-w-md overflow-y-auto border-l border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-[#0d2030]">
            <header className="sticky top-0 flex items-start gap-3 border-b border-slate-200 bg-white/95 px-5 py-4 backdrop-blur dark:border-slate-800 dark:bg-[#0d2030]/95">
              <div className="min-w-0 flex-1">
                <h2 className="text-sm font-bold">Notification Preferences</h2>
                <p className="mt-1 text-[10px] text-slate-400">
                  Choose which notifications appear inside Billnivo.
                </p>
              </div>

              <button
                type="button"
                onClick={() => setOpen(false)}
                className="grid size-8 place-items-center rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="size-4" />
              </button>
            </header>

            <div className="p-5">
              <div className="mb-3 grid grid-cols-[1fr_58px_70px_58px_76px] gap-2 px-3 text-center text-[8px] uppercase tracking-wide text-slate-400">
                <span className="text-left">Category</span>
                <span>In-App</span>
                <span>Email</span>
                <span>SMS</span>
                <span>WhatsApp</span>
              </div>

              <div className="space-y-2">
                {(Object.keys(labels) as NotificationCategory[]).map((category) => (
                  <div
                    key={category}
                    className="grid grid-cols-[1fr_58px_70px_58px_76px] items-center gap-2 rounded-xl border border-slate-200 p-3 dark:border-slate-700"
                  >
                    <span className="text-[10px] font-semibold">
                      {labels[category]}
                    </span>

                    <label className="relative mx-auto inline-flex">
                      <input
                        type="checkbox"
                        checked={values[category] ?? true}
                        onChange={(event) =>
                          setValues((current) => ({
                            ...current,
                            [category]: event.target.checked,
                          }))
                        }
                        className="peer sr-only"
                      />
                      <span className="h-5 w-9 rounded-full bg-slate-200 peer-checked:bg-indigo-600 dark:bg-slate-700" />
                      <span className="absolute left-1 top-1 size-3 rounded-full bg-white shadow transition peer-checked:translate-x-4" />
                    </label>

                    {["Email", "SMS", "WhatsApp"].map((channel) => (
                      <span
                        key={channel}
                        title={`${channel} delivery is not configured in this project`}
                        className="mx-auto rounded-md bg-slate-100 px-1.5 py-1 text-[8px] font-semibold text-slate-400 dark:bg-slate-800"
                      >
                        NC
                      </span>
                    ))}
                  </div>
                ))}
              </div>

              <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-[10px] leading-5 text-amber-700 dark:border-amber-500/20 dark:bg-amber-500/10 dark:text-amber-300">
                Email, SMS and WhatsApp are marked Not Configured because no delivery provider/worker exists in the inspected Billnivo project.
              </div>
            </div>

            <footer className="sticky bottom-0 flex justify-end gap-2 border-t border-slate-200 bg-white/95 p-4 backdrop-blur dark:border-slate-800 dark:bg-[#0d2030]/95">
              <button
                type="button"
                disabled={saving}
                onClick={() => setOpen(false)}
                className="h-9 rounded-lg border border-slate-200 px-4 text-[10px] font-semibold dark:border-slate-700"
              >
                Cancel
              </button>

              <button
                type="button"
                disabled={saving}
                onClick={() => void save()}
                className="inline-flex h-9 min-w-36 items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-indigo-600 to-violet-600 px-4 text-[10px] font-semibold text-white disabled:opacity-50"
              >
                <Save className="size-3.5" />
                {saving ? "Saving..." : "Save Preferences"}
              </button>
            </footer>
          </aside>
        </>
      )}
    </>
  );
}
```

==================================================
NEW FILE: src/app/notifications/page.tsx
==================================================

File: src/app/notifications/page.tsx

```tsx
import {
  Bell,
  CalendarDays,
  CheckCheck,
  CircleAlert,
  Clock3,
} from "lucide-react";
import Link from "next/link";
import { NotificationFilters } from "@/components/notifications/notification-filters";
import { NotificationItem } from "@/components/notifications/notification-item";
import { NotificationPagination } from "@/components/notifications/notification-pagination";
import { NotificationPreferences } from "@/components/notifications/notification-preferences";
import { NotificationEmpty } from "@/components/notifications/notification-ui";
import {
  getNotificationBranches,
  getNotificationList,
  getNotificationPreferences,
  getNotificationStats,
} from "@/services/notifications/queries";
import {
  NotificationCategory,
  NotificationDateFilter,
  NotificationPriority,
  NotificationStatusFilter,
} from "@/types/notification";

const categories: Array<{
  label: string;
  value: NotificationCategory | "all";
}> = [
  { label: "All", value: "all" },
  { label: "Unread", value: "all" },
  { label: "Inventory", value: "inventory" },
  { label: "Sales", value: "sales" },
  { label: "Payments", value: "payments" },
  { label: "System", value: "system" },
];

export default async function NotificationsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const params = await searchParams;

  const category = (
    [
      "inventory",
      "sales",
      "purchases",
      "payments",
      "expenses",
      "users",
      "branches",
      "system",
    ].includes(params.category ?? "")
      ? params.category
      : "all"
  ) as NotificationCategory | "all";

  const priority = (
    ["low", "normal", "high", "critical"].includes(params.priority ?? "")
      ? params.priority
      : "all"
  ) as NotificationPriority | "all";

  const status = (
    ["unread", "read"].includes(params.status ?? "")
      ? params.status
      : "all"
  ) as NotificationStatusFilter;

  const date = (
    ["today", "7days", "30days"].includes(params.date ?? "")
      ? params.date
      : "all"
  ) as NotificationDateFilter;

  const page = Math.max(1, Number(params.page ?? 1) || 1);
  const pageSize = [10, 20, 50].includes(Number(params.pageSize))
    ? Number(params.pageSize)
    : 10;

  const [result, stats, branches, preferences] = await Promise.all([
    getNotificationList({
      query: params.query,
      category,
      priority,
      status,
      date,
      branchId: params.branch || null,
      page,
      pageSize,
    }),
    getNotificationStats(),
    getNotificationBranches(),
    getNotificationPreferences(),
  ]);

  return (
    <div className="min-w-0 p-4 sm:p-5">
      <div className="mx-auto max-w-[1440px] space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <p className="text-[9px] text-slate-400">Home › Notifications</p>
            <h1 className="mt-1 text-lg font-bold sm:text-xl">Notifications</h1>
            <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
              Stay updated with important business activities and alerts.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <form action="/notifications" method="get">
              <input type="hidden" name="status" value="unread" />
              <button
                type="submit"
                className="inline-flex h-9 items-center gap-2 rounded-lg border border-indigo-200 px-3 text-[10px] font-semibold text-indigo-600 dark:border-indigo-500/30 dark:text-violet-300"
              >
                <CheckCheck className="size-3.5" />
                Show Unread
              </button>
            </form>

            <NotificationPreferences initial={preferences} />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Stat label="All Notifications" value={stats.all} note="Total notifications" icon={Bell} tone="indigo" />
          <Stat label="Unread" value={stats.unread} note="Pending notifications" icon={CircleAlert} tone="rose" />
          <Stat label="Important" value={stats.important} note="High priority alerts" icon={Clock3} tone="amber" />
          <Stat label="Today" value={stats.today} note="Today's notifications" icon={CalendarDays} tone="emerald" />
        </div>

        <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-[#0b1d2b]">
          <div className="overflow-x-auto border-b border-slate-200 px-3 dark:border-slate-800">
            <nav className="flex min-w-max">
              {categories.map((tab, index) => {
                const unreadTab = index === 1;
                const active = unreadTab
                  ? status === "unread"
                  : category === tab.value && status !== "unread";

                const next = new URLSearchParams();
                if (unreadTab) next.set("status", "unread");
                else if (tab.value !== "all") next.set("category", tab.value);

                return (
                  <Link
                    key={`${tab.label}-${index}`}
                    href={`?${next.toString()}`}
                    className={`border-b-2 px-4 py-3 text-[10px] font-semibold ${
                      active
                        ? "border-indigo-600 text-indigo-600 dark:text-violet-300"
                        : "border-transparent text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                    }`}
                  >
                    {tab.label}
                    {unreadTab && stats.unread > 0 && (
                      <span className="ml-1 rounded-full bg-rose-500 px-1.5 py-0.5 text-[8px] text-white">
                        {stats.unread}
                      </span>
                    )}
                  </Link>
                );
              })}
            </nav>
          </div>

          <div className="space-y-2 border-b border-slate-200 p-3 dark:border-slate-800">
            <NotificationFilters branches={branches} />
          </div>

          {result.notifications.length ? (
            result.notifications.map((notification) => (
              <NotificationItem key={notification.id} notification={notification} />
            ))
          ) : (
            <NotificationEmpty unreadOnly={status === "unread"} />
          )}

          <NotificationPagination
            page={result.page}
            pageSize={result.pageSize}
            total={result.count}
            totalPages={result.totalPages}
            searchParams={params}
          />
        </section>
      </div>
    </div>
  );
}

function Stat({
  label,
  value,
  note,
  icon: Icon,
  tone,
}: {
  label: string;
  value: number;
  note: string;
  icon: typeof Bell;
  tone: "indigo" | "rose" | "amber" | "emerald";
}) {
  const styles = {
    indigo:
      "bg-indigo-50 text-indigo-600 dark:bg-indigo-500/10 dark:text-violet-300",
    rose:
      "bg-rose-50 text-rose-600 dark:bg-rose-500/10 dark:text-rose-300",
    amber:
      "bg-amber-50 text-amber-600 dark:bg-amber-500/10 dark:text-amber-300",
    emerald:
      "bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-300",
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm sm:p-4 dark:border-slate-800 dark:bg-[#0b1d2b]">
      <div className="flex items-center gap-3">
        <div className={`grid size-10 shrink-0 place-items-center rounded-xl ${styles[tone]}`}>
          <Icon className="size-4" />
        </div>

        <div className="min-w-0">
          <p className="truncate text-[9px] text-slate-400">{label}</p>
          <p className="text-lg font-bold">{value.toLocaleString("en-IN")}</p>
          <p className="hidden text-[8px] text-slate-400 sm:block">{note}</p>
        </div>
      </div>
    </div>
  );
}
```

==================================================
NEW FILE: src/app/notifications/loading.tsx
==================================================

File: src/app/notifications/loading.tsx

```tsx
export default function NotificationLoading() {
  return (
    <div className="p-4 sm:p-5">
      <div className="mx-auto max-w-[1440px] animate-pulse space-y-4">
        <div>
          <div className="h-6 w-40 rounded bg-slate-200 dark:bg-slate-800" />
          <div className="mt-2 h-3 w-72 max-w-[70vw] rounded bg-slate-100 dark:bg-slate-800/70" />
        </div>

        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, index) => (
            <div
              key={index}
              className="h-24 rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#0b1d2b]"
            />
          ))}
        </div>

        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#0b1d2b]">
          {Array.from({ length: 7 }).map((_, index) => (
            <div
              key={index}
              className="flex h-20 items-center gap-3 border-b border-slate-100 px-4 last:border-0 dark:border-slate-800"
            >
              <div className="size-10 rounded-xl bg-slate-100 dark:bg-slate-800" />
              <div className="flex-1">
                <div className="h-3 w-1/3 rounded bg-slate-100 dark:bg-slate-800" />
                <div className="mt-2 h-2.5 w-2/3 rounded bg-slate-100 dark:bg-slate-800" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
```

==================================================
NEW FILE: src/app/notifications/error.tsx
==================================================

File: src/app/notifications/error.tsx

```tsx
"use client";

import { BellOff, RotateCcw } from "lucide-react";

export default function NotificationError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="grid min-h-[calc(100vh-3.5rem)] place-items-center p-5">
      <section className="relative w-full max-w-lg overflow-hidden rounded-2xl border border-slate-200 bg-white p-7 text-center shadow-xl dark:border-slate-800 dark:bg-[#0d2030]">
        <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-indigo-500 via-violet-500 to-fuchsia-500" />

        <div className="mx-auto grid size-14 place-items-center rounded-2xl bg-rose-50 text-rose-600 dark:bg-rose-500/10 dark:text-rose-300">
          <BellOff className="size-6" />
        </div>

        <h1 className="mt-5 text-lg font-bold">Unable to load notifications</h1>

        <p className="mx-auto mt-2 max-w-md text-xs leading-6 text-slate-500 dark:text-slate-400">
          We could not load your notifications right now. Your account and business data are safe. Please try again.
        </p>

        <button
          type="button"
          onClick={reset}
          className="mt-5 inline-flex h-10 items-center gap-2 rounded-lg bg-gradient-to-r from-indigo-600 to-violet-600 px-4 text-xs font-semibold text-white"
        >
          <RotateCcw className="size-4" />
          Retry
        </button>
      </section>
    </div>
  );
}
```

==================================================
UPDATE FILE: src/components/layout/header.tsx
==================================================

File: src/components/layout/header.tsx

```tsx
"use client";

import {
  ChevronDown,
  Menu,
  Moon,
  Search,
  Store,
  Sun,
} from "lucide-react";
import { useEffect, useState } from "react";
import { NotificationBell } from "@/components/notifications/notification-bell";
import { createClient } from "@/lib/supabase/client";
import { initials } from "@/lib/utils";

interface HeaderIdentity {
  name: string;
  role: string;
  branch: string;
}

export function Header({
  onOpenSidebar,
}: {
  onOpenSidebar: () => void;
}) {
  const [dark, setDark] = useState(false);

  const [identity, setIdentity] = useState<HeaderIdentity>({
    name: "Account",
    role: "",
    branch: "Branch",
  });

  useEffect(() => {
    const saved = localStorage.getItem("billnivo-theme");
    const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
    const enabled = saved === "dark" || (!saved && prefersDark);

    document.documentElement.classList.toggle("dark", enabled);
    setDark(enabled);
  }, []);

  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      const supabase = createClient();
      const { data: auth } = await supabase.auth.getUser();

      if (!auth.user) return;

      const { data } = await supabase
        .from("shop_users")
        .select("full_name,role,branch_id,branches!shop_users_branch_id_fkey(name)")
        .eq("user_id", auth.user.id)
        .eq("is_active", true)
        .is("deleted_at", null)
        .limit(1)
        .maybeSingle();

      if (!data || cancelled) return;

      const branchValue = data.branches as unknown as
        | { name: string }
        | { name: string }[]
        | null;

      const branch = Array.isArray(branchValue)
        ? branchValue[0]?.name
        : branchValue?.name;

      setIdentity({
        name: data.full_name || auth.user.email || "Account",
        role: String(data.role ?? "").replace(/^./, (char) => char.toUpperCase()),
        branch: branch ?? "All Branches",
      });
    };

    void load();

    return () => {
      cancelled = true;
    };
  }, []);

  const toggleTheme = () => {
    const next = !dark;

    setDark(next);
    document.documentElement.classList.toggle("dark", next);
    localStorage.setItem("billnivo-theme", next ? "dark" : "light");
  };

  return (
    <header className="fixed left-0 right-0 top-0 z-30 flex h-14 items-center border-b border-slate-200 bg-white/95 px-2 backdrop-blur sm:px-4 dark:border-slate-800 dark:bg-[#071521]/95 lg:left-[142px]">
      <button
        type="button"
        onClick={onOpenSidebar}
        className="mr-2 grid size-9 shrink-0 place-items-center rounded-md border border-slate-200 lg:hidden dark:border-slate-700"
        aria-label="Open navigation"
      >
        <Menu className="size-4" />
      </button>

      <div className="relative hidden w-[330px] xl:block">
        <Search className="absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-slate-400" />

        <input
          placeholder="Search transactions, products, customers..."
          className="h-8 w-full rounded-md border border-slate-200 bg-slate-50 pl-9 pr-16 text-[11px] outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
        />

        <span className="absolute right-2 top-1/2 -translate-y-1/2 rounded bg-white px-1.5 py-0.5 text-[8px] text-slate-400 shadow-sm dark:bg-slate-800">
          Ctrl + K
        </span>
      </div>

      <div className="ml-auto flex min-w-0 items-center gap-1.5 sm:gap-2">
        <div className="hidden h-8 max-w-48 items-center gap-2 rounded-md border border-slate-200 px-3 text-[10px] text-slate-600 md:flex dark:border-slate-700 dark:text-slate-300">
          <Store className="size-3.5 shrink-0" />
          <span className="truncate">{identity.branch}</span>
          <ChevronDown className="size-3 shrink-0" />
        </div>

        <NotificationBell />

        <button
          type="button"
          onClick={toggleTheme}
          className="grid size-8 shrink-0 place-items-center rounded-md border border-slate-200 dark:border-slate-700"
          aria-label="Toggle theme"
        >
          {dark ? (
            <Sun className="size-4 text-amber-400" />
          ) : (
            <Moon className="size-4 text-slate-600" />
          )}
        </button>

        <div className="flex min-w-0 items-center gap-2 border-l border-slate-200 pl-2 dark:border-slate-800">
          <div className="grid size-8 shrink-0 place-items-center rounded-full bg-slate-200 text-[10px] font-bold text-slate-700 dark:bg-slate-700 dark:text-white">
            {initials(identity.name)}
          </div>

          <div className="hidden min-w-0 sm:block">
            <p className="max-w-28 truncate text-[10px] font-semibold text-slate-800 dark:text-slate-100">
              {identity.name}
            </p>
            <p className="text-[9px] text-slate-400">{identity.role}</p>
          </div>

          <ChevronDown className="hidden size-3 shrink-0 sm:block" />
        </div>
      </div>
    </header>
  );
}
```

==================================================
UPDATE FILE: src/components/layout/sidebar.tsx
==================================================

File: src/components/layout/sidebar.tsx

```tsx
"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BarChart3,
  Bell,
  Boxes,
  Building2,
  CircleDollarSign,
  Contact,
  CreditCard,
  FileBarChart,
  FileText,
  Gauge,
  GitBranch,
  HandCoins,
  Package,
  Receipt,
  ShoppingCart,
  Truck,
  Users,
  X,
} from "lucide-react";
import { BillnivoLogo } from "@/components/ui/billnivo-logo";
import { cn } from "@/lib/utils";

const navigation = [
  { label: "Dashboard", icon: Gauge, href: "/dashboard" },
  { label: "Sales / POS", icon: ShoppingCart, href: "/sales/pos" },
  { label: "Products", icon: Package, href: "/products" },
  { label: "Purchases", icon: Receipt, href: "/purchases" },
  { label: "Inventory", icon: Boxes, href: "/inventory" },
  { label: "Customers", icon: Contact, href: "/customers" },
  { label: "Suppliers", icon: Truck, href: "/suppliers" },
  { label: "Invoices", icon: FileText, href: "/invoices" },
  { label: "Payments", icon: CreditCard, href: "/payments" },
  { label: "Expenses", icon: HandCoins, href: "/expenses" },
  { label: "Profit & Loss", icon: BarChart3, href: "/profit-loss" },
  { label: "Reports", icon: FileBarChart, href: "/reports" },
  { label: "Notifications", icon: Bell, href: "/notifications" },
  { label: "Shops", icon: Building2, href: "/shops" },
  { label: "Users", icon: Users, href: "/users" },
  { label: "Branches", icon: GitBranch, href: "/branches" },
];

export function Sidebar({
  mobileOpen,
  onClose,
}: {
  mobileOpen: boolean;
  onClose: () => void;
}) {
  const pathname = usePathname();

  return (
    <>
      {mobileOpen && (
        <button
          className="fixed inset-0 z-40 bg-slate-950/40 lg:hidden"
          onClick={onClose}
          aria-label="Close navigation"
        />
      )}

      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-50 flex w-[142px] flex-col border-r border-slate-200 bg-white transition-transform dark:border-slate-800 dark:bg-[#071521] lg:translate-x-0",
          mobileOpen ? "translate-x-0" : "-translate-x-full",
        )}
      >
        <div className="flex h-14 items-center justify-between px-5">
          <Link href="/">
            <BillnivoLogo />
          </Link>

          <button
            className="lg:hidden"
            onClick={onClose}
            aria-label="Close sidebar"
          >
            <X className="size-4" />
          </button>
        </div>

        <nav className="flex-1 space-y-0.5 overflow-y-auto px-2 py-3">
          {navigation.map((item) => {
            const Icon = item.icon;
            const active =
              pathname === item.href || pathname.startsWith(`${item.href}/`);

            return (
              <Link
                href={item.href}
                key={item.label}
                onClick={onClose}
                className={cn(
                  "flex h-8 items-center gap-2.5 rounded-md px-3 text-[11px] font-medium transition",
                  active
                    ? "bg-gradient-to-r from-indigo-600 to-violet-600 text-white shadow-sm"
                    : "text-slate-500 hover:bg-slate-100 hover:text-slate-950 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white",
                )}
              >
                <Icon className="size-3.5" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="m-3 rounded-xl border border-slate-200 p-3 dark:border-slate-800">
          <div className="flex gap-2">
            <CircleDollarSign className="size-4 text-indigo-500" />
            <div>
              <p className="text-[10px] font-semibold">Need Help?</p>
              <p className="text-[9px] text-slate-400">We&apos;re here for you</p>
            </div>
          </div>

          <button
            type="button"
            className="mt-3 h-8 w-full rounded-md border border-slate-200 text-[10px] font-medium text-indigo-600 dark:border-slate-700 dark:text-indigo-400"
          >
            Contact Support
          </button>
        </div>
      </aside>
    </>
  );
}
```

==================================================
NEW FILE: supabase/migrations/20260814_notification_center.sql
==================================================

File: supabase/migrations/20260814_notification_center.sql

```sql
-- ============================================================
-- BILLNIVO - NOTIFICATION CENTER
-- Persistent user/shop-scoped in-app notifications.
-- Email/SMS/WhatsApp delivery is intentionally NOT implemented.
-- ============================================================

create extension if not exists pgcrypto;
create extension if not exists pg_trgm;

-- ------------------------------------------------------------
-- Notifications
-- ------------------------------------------------------------
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops(id) on delete cascade,
  shop_user_id uuid not null references public.shop_users(id) on delete cascade,
  branch_id uuid null references public.branches(id) on delete set null,
  category text not null,
  notification_type text not null,
  priority text not null default 'normal',
  title text not null,
  message text not null,
  related_module text null,
  related_record_id uuid null,
  metadata jsonb not null default '{}'::jsonb,
  dedupe_key text null,
  is_read boolean not null default false,
  read_at timestamptz null,
  dismissed_at timestamptz null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint notifications_category_check
    check (
      category in (
        'inventory',
        'sales',
        'purchases',
        'payments',
        'expenses',
        'users',
        'branches',
        'system'
      )
    ),

  constraint notifications_priority_check
    check (
      priority in (
        'low',
        'normal',
        'high',
        'critical'
      )
    )
);

create index if not exists notifications_user_created_idx
  on public.notifications(shop_user_id, created_at desc)
  where dismissed_at is null;

create index if not exists notifications_user_unread_idx
  on public.notifications(shop_user_id, is_read, created_at desc)
  where dismissed_at is null;

create index if not exists notifications_shop_category_idx
  on public.notifications(shop_id, category, created_at desc)
  where dismissed_at is null;

create index if not exists notifications_branch_idx
  on public.notifications(branch_id, created_at desc)
  where dismissed_at is null;

create index if not exists notifications_search_idx
  on public.notifications
  using gin (
    (
      coalesce(title,'') || ' ' || coalesce(message,'')
    ) gin_trgm_ops
  );

create unique index if not exists notifications_dedupe_active_unique
  on public.notifications(shop_user_id, dedupe_key)
  where dedupe_key is not null
    and dismissed_at is null;

-- ------------------------------------------------------------
-- Preferences: working In-App preference only.
-- ------------------------------------------------------------
create table if not exists public.notification_preferences (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops(id) on delete cascade,
  shop_user_id uuid not null references public.shop_users(id) on delete cascade,
  category text not null,
  in_app_enabled boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint notification_preferences_category_check
    check (
      category in (
        'inventory',
        'sales',
        'purchases',
        'payments',
        'expenses',
        'users',
        'branches',
        'system'
      )
    ),

  constraint notification_preferences_user_category_unique
    unique(shop_user_id, category)
);

-- ------------------------------------------------------------
-- Current active membership helper.
-- ------------------------------------------------------------
create or replace function public.billnivo_current_shop_user_id()
returns uuid
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select su.id
  from public.shop_users su
  where su.user_id = auth.uid()
    and su.is_active = true
    and su.deleted_at is null
  order by su.created_at
  limit 1;
$$;

revoke all on function public.billnivo_current_shop_user_id() from public;
grant execute on function public.billnivo_current_shop_user_id() to authenticated;

-- ------------------------------------------------------------
-- RLS
-- ------------------------------------------------------------
alter table public.notifications enable row level security;
alter table public.notification_preferences enable row level security;

drop policy if exists notifications_select_own on public.notifications;
create policy notifications_select_own
on public.notifications
for select
to authenticated
using (
  shop_user_id = public.billnivo_current_shop_user_id()
);

drop policy if exists notifications_update_own on public.notifications;
create policy notifications_update_own
on public.notifications
for update
to authenticated
using (
  shop_user_id = public.billnivo_current_shop_user_id()
)
with check (
  shop_user_id = public.billnivo_current_shop_user_id()
);

-- Client users cannot arbitrarily create notifications.
-- Trusted SECURITY DEFINER producers/RPCs create them.
drop policy if exists notifications_insert_own on public.notifications;
drop policy if exists notifications_delete_own on public.notifications;

drop policy if exists notification_preferences_select_own
on public.notification_preferences;
create policy notification_preferences_select_own
on public.notification_preferences
for select
to authenticated
using (
  shop_user_id = public.billnivo_current_shop_user_id()
);

drop policy if exists notification_preferences_insert_own
on public.notification_preferences;
create policy notification_preferences_insert_own
on public.notification_preferences
for insert
to authenticated
with check (
  shop_user_id = public.billnivo_current_shop_user_id()
);

drop policy if exists notification_preferences_update_own
on public.notification_preferences;
create policy notification_preferences_update_own
on public.notification_preferences
for update
to authenticated
using (
  shop_user_id = public.billnivo_current_shop_user_id()
)
with check (
  shop_user_id = public.billnivo_current_shop_user_id()
);

-- ------------------------------------------------------------
-- Secure notification producer.
--
-- Intended for database/server business-event functions.
-- It validates that the target shop_user belongs to the target shop.
-- Stable dedupe_key prevents repeated low-stock/etc. duplicates.
-- ------------------------------------------------------------
create or replace function public.billnivo_upsert_notification(
  p_shop_id uuid,
  p_shop_user_id uuid,
  p_branch_id uuid,
  p_category text,
  p_notification_type text,
  p_priority text,
  p_title text,
  p_message text,
  p_related_module text default null,
  p_related_record_id uuid default null,
  p_metadata jsonb default '{}'::jsonb,
  p_dedupe_key text default null
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_id uuid;
  v_enabled boolean := true;
begin
  if p_category not in (
    'inventory',
    'sales',
    'purchases',
    'payments',
    'expenses',
    'users',
    'branches',
    'system'
  ) then
    raise exception 'Invalid notification category';
  end if;

  if p_priority not in ('low','normal','high','critical') then
    raise exception 'Invalid notification priority';
  end if;

  if not exists (
    select 1
    from public.shop_users su
    where su.id = p_shop_user_id
      and su.shop_id = p_shop_id
      and su.is_active = true
      and su.deleted_at is null
  ) then
    raise exception 'Invalid notification recipient';
  end if;

  select coalesce(np.in_app_enabled, true)
  into v_enabled
  from public.notification_preferences np
  where np.shop_user_id = p_shop_user_id
    and np.category = p_category;

  if coalesce(v_enabled, true) = false then
    return null;
  end if;

  if p_dedupe_key is not null then
    select n.id
    into v_id
    from public.notifications n
    where n.shop_user_id = p_shop_user_id
      and n.dedupe_key = p_dedupe_key
      and n.dismissed_at is null
    limit 1;

    if v_id is not null then
      update public.notifications
      set
        branch_id = p_branch_id,
        priority = p_priority,
        title = p_title,
        message = p_message,
        related_module = p_related_module,
        related_record_id = p_related_record_id,
        metadata = coalesce(p_metadata,'{}'::jsonb),
        is_read = false,
        read_at = null,
        updated_at = now()
      where id = v_id;

      return v_id;
    end if;
  end if;

  insert into public.notifications (
    shop_id,
    shop_user_id,
    branch_id,
    category,
    notification_type,
    priority,
    title,
    message,
    related_module,
    related_record_id,
    metadata,
    dedupe_key
  )
  values (
    p_shop_id,
    p_shop_user_id,
    p_branch_id,
    p_category,
    p_notification_type,
    p_priority,
    p_title,
    p_message,
    p_related_module,
    p_related_record_id,
    coalesce(p_metadata,'{}'::jsonb),
    p_dedupe_key
  )
  returning id into v_id;

  return v_id;
end;
$$;

-- Do not grant this producer directly to normal authenticated browser users.
revoke all on function public.billnivo_upsert_notification(
  uuid,uuid,uuid,text,text,text,text,text,text,uuid,jsonb,text
) from public, authenticated;

-- ------------------------------------------------------------
-- Notification list:
-- database-side search, filters and pagination.
-- ------------------------------------------------------------
create or replace function public.billnivo_notification_list(
  p_query text default null,
  p_category text default 'all',
  p_priority text default 'all',
  p_status text default 'all',
  p_date text default 'all',
  p_branch_id uuid default null,
  p_page integer default 1,
  p_page_size integer default 10
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_shop_user uuid := public.billnivo_current_shop_user_id();
  v_page integer := greatest(coalesce(p_page,1),1);
  v_page_size integer := least(greatest(coalesce(p_page_size,10),5),100);
  v_count bigint := 0;
  v_rows jsonb := '[]'::jsonb;
begin
  if v_shop_user is null then
    raise exception 'Authentication required';
  end if;

  with filtered as (
    select
      n.*,
      b.name as branch_name
    from public.notifications n
    left join public.branches b on b.id = n.branch_id
    where n.shop_user_id = v_shop_user
      and n.dismissed_at is null
      and (
        p_query is null
        or btrim(p_query) = ''
        or n.title ilike '%' || p_query || '%'
        or n.message ilike '%' || p_query || '%'
        or n.notification_type ilike '%' || p_query || '%'
      )
      and (
        coalesce(p_category,'all') = 'all'
        or n.category = p_category
      )
      and (
        coalesce(p_priority,'all') = 'all'
        or n.priority = p_priority
      )
      and (
        coalesce(p_status,'all') = 'all'
        or (p_status = 'unread' and n.is_read = false)
        or (p_status = 'read' and n.is_read = true)
      )
      and (
        p_branch_id is null
        or n.branch_id = p_branch_id
      )
      and (
        coalesce(p_date,'all') = 'all'
        or (p_date = 'today' and n.created_at >= date_trunc('day', now()))
        or (p_date = '7days' and n.created_at >= now() - interval '7 days')
        or (p_date = '30days' and n.created_at >= now() - interval '30 days')
      )
  ),
  counted as (
    select count(*)::bigint total
    from filtered
  ),
  paged as (
    select *
    from filtered
    order by created_at desc
    limit v_page_size
    offset ((v_page - 1) * v_page_size)
  )
  select
    coalesce((select total from counted),0),
    coalesce(
      (
        select jsonb_agg(
          jsonb_build_object(
            'id', p.id,
            'shop_id', p.shop_id,
            'shop_user_id', p.shop_user_id,
            'branch_id', p.branch_id,
            'branch_name', p.branch_name,
            'category', p.category,
            'notification_type', p.notification_type,
            'priority', p.priority,
            'title', p.title,
            'message', p.message,
            'related_module', p.related_module,
            'related_record_id', p.related_record_id,
            'metadata', p.metadata,
            'is_read', p.is_read,
            'read_at', p.read_at,
            'dismissed_at', p.dismissed_at,
            'created_at', p.created_at,
            'updated_at', p.updated_at
          )
          order by p.created_at desc
        )
        from paged p
      ),
      '[]'::jsonb
    )
  into v_count, v_rows;

  return jsonb_build_object(
    'notifications', v_rows,
    'count', v_count,
    'page', v_page,
    'page_size', v_page_size,
    'total_pages', greatest(ceil(v_count::numeric / v_page_size)::integer,1)
  );
end;
$$;

revoke all on function public.billnivo_notification_list(
  text,text,text,text,text,uuid,integer,integer
) from public;
grant execute on function public.billnivo_notification_list(
  text,text,text,text,text,uuid,integer,integer
) to authenticated;

-- ------------------------------------------------------------
-- Notification statistics.
-- ------------------------------------------------------------
create or replace function public.billnivo_notification_stats()
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_shop_user uuid := public.billnivo_current_shop_user_id();
begin
  if v_shop_user is null then
    raise exception 'Authentication required';
  end if;

  return (
    select jsonb_build_object(
      'all_notifications',
        count(*)::bigint,
      'unread',
        count(*) filter (where is_read = false)::bigint,
      'important',
        count(*) filter (where priority in ('high','critical'))::bigint,
      'today',
        count(*) filter (where created_at >= date_trunc('day', now()))::bigint
    )
    from public.notifications
    where shop_user_id = v_shop_user
      and dismissed_at is null
  );
end;
$$;

revoke all on function public.billnivo_notification_stats() from public;
grant execute on function public.billnivo_notification_stats() to authenticated;

-- ------------------------------------------------------------
-- Preferences: return a complete category matrix even before
-- explicit rows exist.
-- ------------------------------------------------------------
create or replace function public.billnivo_notification_preferences()
returns table (
  category text,
  in_app_enabled boolean
)
language sql
security definer
set search_path = public, pg_temp
as $$
  with categories(category) as (
    values
      ('inventory'),
      ('sales'),
      ('purchases'),
      ('payments'),
      ('expenses'),
      ('users'),
      ('branches'),
      ('system')
  ),
  current_user_row as (
    select
      su.id as shop_user_id
    from public.shop_users su
    where su.id = public.billnivo_current_shop_user_id()
  )
  select
    c.category,
    coalesce(np.in_app_enabled, true)
  from categories c
  cross join current_user_row cu
  left join public.notification_preferences np
    on np.shop_user_id = cu.shop_user_id
   and np.category = c.category
  order by c.category;
$$;

revoke all on function public.billnivo_notification_preferences() from public;
grant execute on function public.billnivo_notification_preferences() to authenticated;

create or replace function public.billnivo_save_notification_preferences(
  p_preferences jsonb
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_shop_user uuid := public.billnivo_current_shop_user_id();
  v_shop uuid;
  v_item jsonb;
  v_category text;
  v_enabled boolean;
begin
  if v_shop_user is null then
    raise exception 'Authentication required';
  end if;

  select su.shop_id
  into v_shop
  from public.shop_users su
  where su.id = v_shop_user;

  for v_item in
    select value
    from jsonb_array_elements(coalesce(p_preferences,'[]'::jsonb))
  loop
    v_category := v_item->>'category';
    v_enabled := coalesce((v_item->>'in_app_enabled')::boolean, true);

    if v_category in (
      'inventory',
      'sales',
      'purchases',
      'payments',
      'expenses',
      'users',
      'branches',
      'system'
    ) then
      insert into public.notification_preferences (
        shop_id,
        shop_user_id,
        category,
        in_app_enabled,
        updated_at
      )
      values (
        v_shop,
        v_shop_user,
        v_category,
        v_enabled,
        now()
      )
      on conflict (shop_user_id, category)
      do update set
        in_app_enabled = excluded.in_app_enabled,
        updated_at = now();
    end if;
  end loop;
end;
$$;

revoke all on function public.billnivo_save_notification_preferences(jsonb) from public;
grant execute on function public.billnivo_save_notification_preferences(jsonb) to authenticated;

-- ------------------------------------------------------------
-- Realtime publication.
-- Add exactly once.
-- ------------------------------------------------------------
do $$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'notifications'
  ) then
    alter publication supabase_realtime
      add table public.notifications;
  end if;
end $$;

-- Refresh PostgREST after creating RPCs.
notify pgrst, 'reload schema';
```

# PRODUCER EXAMPLE — DO NOT RUN AS MOCK DATA

The application code intentionally does not insert fake notifications.

When a real server/database business event occurs, call the secure producer from another trusted SECURITY DEFINER database function or trusted backend process.

Example pattern for a low-stock condition:

```sql
-- Example only. Use actual IDs from the business event.
-- Stable dedupe_key means repeated low-stock checks update the same
-- active notification rather than creating unlimited duplicates.

select public.billnivo_upsert_notification(
  p_shop_id            := '<shop-uuid>',
  p_shop_user_id       := '<recipient-shop-user-uuid>',
  p_branch_id          := '<branch-uuid>',
  p_category           := 'inventory',
  p_notification_type  := 'low_stock',
  p_priority           := 'high',
  p_title              := 'Low Stock Alert',
  p_message            := 'A product has reached its minimum stock level.',
  p_related_module     := 'products',
  p_related_record_id  := '<product-uuid>',
  p_metadata           := jsonb_build_object(
    'current_stock', 5,
    'minimum_stock', 10
  ),
  p_dedupe_key         := 'low-stock:<product-uuid>:<branch-uuid>'
);
```

# Installation / verification

Apply the migration to the **same Supabase project** used by `NEXT_PUBLIC_SUPABASE_URL`.

Then run:

```powershell
npm run build
```

Restart Next.js:

```powershell
npm run dev
```

Verify:

1. Header bell appears in the existing Billnivo Header.
2. Zero unread notifications shows no count badge.
3. New database notification updates the bell through one cleaned-up Realtime subscription.
4. Clicking the bell opens the responsive dropdown.
5. `/notifications` shows database-side search, filters and pagination.
6. Read/unread state persists in PostgreSQL.
7. Mark All as Read is scoped to the authenticated `shop_user_id`.
8. Dismiss is persisted.
9. Related action buttons are produced only for known existing Billnivo route conventions.
10. Notification Preferences persist In-App category settings.
11. Email/SMS/WhatsApp display **NC / Not Configured**.
12. Another shop/user cannot read the current user's notifications because of RLS.
13. No low-stock notification is generated merely by opening a page.
14. Light theme, dark theme, desktop, tablet and mobile layouts remain within the existing Billnivo visual system.
