# FILES TO CREATE / UPDATE

- UPDATE FILE: `src/types/notification.ts`
- UPDATE FILE: `src/services/notifications/auth.ts`
- UPDATE FILE: `src/services/notifications/queries.ts`
- UPDATE FILE: `src/services/notifications/mutations.ts`
- UPDATE FILE: `src/components/notifications/notification-preferences.tsx`
- UPDATE FILE: `src/components/notifications/notification-manager.tsx`
- UPDATE FILE: `src/components/notifications/notification-bell.tsx`
- UPDATE FILE: `src/components/notifications/notification-item.tsx`
- UPDATE FILE: `src/app/notifications/page.tsx`
- NEW FILE: `src/components/notifications/notification-detail-actions.tsx`
- NEW FILE: `src/app/notifications/[id]/page.tsx`
- NEW FILE: `supabase/migrations/20260817_notification_management_runtime_fix.sql`

# Billnivo — Notification Management Runtime / Dark Theme / Settings Fix

## Existing project cross-check

I inspected the latest uploaded `public(1).zip` before generating this patch.

The existing project already contains a real Notification module:

- `src/app/notifications/page.tsx`
- `src/components/notifications/notification-bell.tsx`
- `src/components/notifications/notification-preferences.tsx`
- `src/components/notifications/notification-manager.tsx`
- `src/components/notifications/notification-item.tsx`
- `src/components/notifications/notification-filters.tsx`
- `src/components/notifications/notification-pagination.tsx`
- `src/services/notifications/auth.ts`
- `src/services/notifications/queries.ts`
- `src/services/notifications/mutations.ts`
- `src/types/notification.ts`
- `supabase/migrations/20260814_notification_center.sql`
- `supabase/migrations/20260814_notification_profile_unit_runtime_fix.sql`

The Header already uses the real `NotificationBell`, so this patch does **not** create another Header or another Bell.

## Root causes found

### 1. Notification Settings button behavior

The Notification Settings button is currently rendered only when:

```ts
permission.canUpdate
```

and `saveNotificationPreferencesAction()` also requires:

```ts
requireNotificationAction("update")
```

That couples a **personal preference** to the administrative Update permission.

A user can therefore have permission to read their notifications but still be unable to open/save their own Notification Preferences.

This patch changes preferences to self-service for any authenticated user who can view Notification Management.

Create/Edit/Delete permissions remain separate and protected.

### 2. Dark theme / responsive Preferences panel

The existing Preferences drawer has some `dark:` classes, but several surfaces, footer areas, buttons and mobile layout states inherit light styling. The visual result is inconsistent, especially at iPhone SE width.

This patch:

- explicitly styles every drawer surface for light/dark
- removes unnecessary mobile whitespace
- uses compact responsive cards
- keeps Email/SMS/WhatsApp as `NC`
- uses a mobile-safe fixed drawer
- prevents body scroll while open
- keeps footer actions visible
- supports 320px+ widths

### 3. Existing CRUD

The latest project already contains Create / Edit / Delete / Select Page / bulk Read / bulk Unread / bulk Delete.

This patch keeps that architecture but cleans up:

- permission handling
- dark styling
- mobile layout
- confirmation
- field validation
- loading state
- row actions
- detail navigation

### 4. Notification Details

The existing project has no dedicated notification details route.

This patch adds:

```text
/notifications/[id]
```

The page is user/shop scoped by the existing RLS and authenticated membership.

### 5. Preferences database save

The original `billnivo_save_notification_preferences(jsonb)` RPC exists, but this patch redefines it defensively so it:

- resolves the current authenticated `shop_user`
- validates categories
- upserts by `(shop_user_id, category)`
- does not require admin permission
- can only update the current user's preferences

==================================================
UPDATE FILE: src/types/notification.ts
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
  fieldErrors?: Record<string, string>;
}

export interface NotificationBootstrap {
  shopUserId: string;
  shopId: string;
}
```

==================================================
UPDATE FILE: src/services/notifications/auth.ts
==================================================

File: src/services/notifications/auth.ts

```ts
import "server-only";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export type NotificationAction =
  | "view"
  | "create"
  | "update"
  | "delete";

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

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    redirect("/login");
  }

  const { data, error } = await supabase
    .from("shop_users")
    .select(
      "id,shop_id,role,shop_user_permissions(permission_key,enabled,can_view,can_create,can_update,can_delete)",
    )
    .eq("user_id", user.id)
    .eq("is_active", true)
    .is("deleted_at", null)
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();

  if (error || !data?.id || !data.shop_id) {
    throw new Error(
      "Unable to verify notification access.",
    );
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
      permission: {
        enabled: true,
        canView: true,
        canCreate: true,
        canUpdate: true,
        canDelete: true,
      },
    };
  }

  const row = rows.find(
    (item) =>
      item.permission_key === "notifications",
  );

  const enabled = Boolean(row?.enabled);

  return {
    shopUserId: data.id,
    shopId: data.shop_id,
    role,
    permission: {
      enabled,
      canView:
        enabled &&
        Boolean(row?.can_view),
      canCreate:
        enabled &&
        Boolean(row?.can_create),
      canUpdate:
        enabled &&
        Boolean(row?.can_update),
      canDelete:
        enabled &&
        Boolean(row?.can_delete),
    },
  };
}

export async function requireNotificationAction(
  action: NotificationAction,
) {
  const access =
    await getNotificationAccess();

  const allowed =
    action === "view"
      ? access.permission.canView
      : action === "create"
        ? access.permission.canCreate
        : action === "update"
          ? access.permission.canUpdate
          : access.permission.canDelete;

  if (!allowed) {
    throw new Error(
      "You do not have permission to perform this notification action.",
    );
  }

  return access;
}

/**
 * Notification preferences are personal/self-service.
 *
 * A user who can view their own notifications may update
 * their own In-App notification preferences even if they
 * do not have administrative canUpdate permission.
 */
export async function requireNotificationPreferenceAccess() {
  const access =
    await getNotificationAccess();

  if (
    !access.permission.enabled ||
    !access.permission.canView
  ) {
    throw new Error(
      "You do not have access to notification preferences.",
    );
  }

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
import {
  getNotificationAccess,
  requireNotificationAction,
  requireNotificationPreferenceAccess,
} from "@/services/notifications/auth";
import type {
  NotificationBranchOption,
  NotificationFilters,
  NotificationListResult,
  NotificationPreference,
  NotificationRecord,
  NotificationStats,
} from "@/types/notification";

const clean = (value?: string) =>
  value?.trim() || null;

export async function getNotificationList(
  filters: NotificationFilters,
): Promise<NotificationListResult> {
  await requireNotificationAction("view");

  const supabase =
    await createClient();

  const page = Math.max(
    1,
    filters.page ?? 1,
  );

  const pageSize = Math.min(
    100,
    Math.max(
      5,
      filters.pageSize ?? 10,
    ),
  );

  const { data, error } =
    await supabase.rpc(
      "billnivo_notification_list",
      {
        p_query:
          clean(filters.query),
        p_category:
          filters.category ??
          "all",
        p_priority:
          filters.priority ??
          "all",
        p_status:
          filters.status ??
          "all",
        p_date:
          filters.date ??
          "all",
        p_branch_id:
          filters.branchId ??
          null,
        p_page: page,
        p_page_size:
          pageSize,
      },
    );

  if (error) {
    throw new Error(
      "Unable to load notifications. Please try again.",
    );
  }

  const payload = (data ?? {}) as {
    notifications?: NotificationRecord[];
    count?: number;
    page?: number;
    page_size?: number;
    total_pages?: number;
  };

  return {
    notifications:
      payload.notifications ??
      [],
    count: Number(
      payload.count ?? 0,
    ),
    page: Number(
      payload.page ?? page,
    ),
    pageSize: Number(
      payload.page_size ??
        pageSize,
    ),
    totalPages: Math.max(
      1,
      Number(
        payload.total_pages ??
          1,
      ),
    ),
  };
}

export async function getNotificationById(
  id: string,
): Promise<NotificationRecord | null> {
  const { shopUserId } =
    await requireNotificationAction(
      "view",
    );

  const supabase =
    await createClient();

  const { data, error } =
    await supabase
      .from("notifications")
      .select(
        "id,shop_id,shop_user_id,branch_id,category,notification_type,priority,title,message,related_module,related_record_id,metadata,is_read,read_at,dismissed_at,created_at,updated_at,branches(name)",
      )
      .eq("id", id)
      .eq(
        "shop_user_id",
        shopUserId,
      )
      .is(
        "dismissed_at",
        null,
      )
      .maybeSingle();

  if (error) {
    throw new Error(
      "Unable to load notification details.",
    );
  }

  if (!data) return null;

  const branch =
    Array.isArray(data.branches)
      ? data.branches[0]
      : data.branches;

  return {
    id: data.id,
    shop_id: data.shop_id,
    shop_user_id:
      data.shop_user_id,
    branch_id:
      data.branch_id,
    branch_name:
      (
        branch as
          | { name?: string }
          | null
      )?.name ?? null,
    category:
      data.category as NotificationRecord["category"],
    notification_type:
      data.notification_type,
    priority:
      data.priority as NotificationRecord["priority"],
    title: data.title,
    message: data.message,
    related_module:
      data.related_module,
    related_record_id:
      data.related_record_id,
    metadata:
      (data.metadata ??
        {}) as Record<
        string,
        unknown
      >,
    is_read: data.is_read,
    read_at: data.read_at,
    dismissed_at:
      data.dismissed_at,
    created_at:
      data.created_at,
    updated_at:
      data.updated_at,
  };
}

export async function getNotificationStats():
  Promise<NotificationStats> {
  await requireNotificationAction(
    "view",
  );

  const supabase =
    await createClient();

  const { data, error } =
    await supabase.rpc(
      "billnivo_notification_stats",
    );

  if (error) {
    throw new Error(
      "Unable to load notification statistics.",
    );
  }

  const payload =
    (data ?? {}) as Record<
      string,
      unknown
    >;

  return {
    all: Number(
      payload.all_notifications ??
        0,
    ),
    unread: Number(
      payload.unread ?? 0,
    ),
    important: Number(
      payload.important ?? 0,
    ),
    today: Number(
      payload.today ?? 0,
    ),
  };
}

export async function getNotificationBranches():
  Promise<NotificationBranchOption[]> {
  const { shopId } =
    await requireNotificationAction(
      "view",
    );

  const supabase =
    await createClient();

  const { data, error } =
    await supabase
      .from("branches")
      .select("id,name")
      .eq(
        "shop_id",
        shopId,
      )
      .eq("is_active", true)
      .order("is_main", {
        ascending: false,
      })
      .order("name");

  if (error) return [];

  return (data ?? []).map(
    (row) => ({
      id: row.id,
      name: row.name,
    }),
  );
}

export async function getNotificationPreferences():
  Promise<NotificationPreference[]> {
  await requireNotificationPreferenceAccess();

  const supabase =
    await createClient();

  const { data, error } =
    await supabase.rpc(
      "billnivo_notification_preferences",
    );

  if (error) {
    throw new Error(
      "Unable to load notification preferences.",
    );
  }

  return (
    Array.isArray(data)
      ? data
      : []
  ) as NotificationPreference[];
}

export async function getNotificationPagePermission() {
  return (
    await getNotificationAccess()
  ).permission;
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
import {
  requireNotificationAction,
  requireNotificationPreferenceAccess,
} from "@/services/notifications/auth";
import type {
  NotificationActionResult,
  NotificationCategory,
  NotificationPriority,
} from "@/types/notification";

const ok = (
  message: string,
): NotificationActionResult => ({
  ok: true,
  message,
});

const fail = (
  message: string,
): NotificationActionResult => ({
  ok: false,
  message,
});

const isUuid = (
  value: string,
) =>
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
    value,
  );

const categories: NotificationCategory[] =
  [
    "inventory",
    "sales",
    "purchases",
    "payments",
    "expenses",
    "users",
    "branches",
    "system",
  ];

const priorities: NotificationPriority[] =
  [
    "low",
    "normal",
    "high",
    "critical",
  ];

function parse(
  formData: FormData,
) {
  const branchId =
    String(
      formData.get(
        "branch_id",
      ) ?? "",
    ).trim() || null;

  return {
    title: String(
      formData.get("title") ??
        "",
    ).trim(),
    message: String(
      formData.get(
        "message",
      ) ?? "",
    ).trim(),
    category: String(
      formData.get(
        "category",
      ) ?? "system",
    ) as NotificationCategory,
    priority: String(
      formData.get(
        "priority",
      ) ?? "normal",
    ) as NotificationPriority,
    branchId,
  };
}

function validate(
  input: ReturnType<
    typeof parse
  >,
) {
  const fieldErrors:
    Record<string, string> =
      {};

  if (!input.title) {
    fieldErrors.title =
      "Title is required.";
  } else if (
    input.title.length > 140
  ) {
    fieldErrors.title =
      "Title must be 140 characters or fewer.";
  }

  if (!input.message) {
    fieldErrors.message =
      "Description is required.";
  } else if (
    input.message.length >
    1000
  ) {
    fieldErrors.message =
      "Description must be 1000 characters or fewer.";
  }

  if (
    !categories.includes(
      input.category,
    )
  ) {
    fieldErrors.category =
      "Select a valid notification type.";
  }

  if (
    !priorities.includes(
      input.priority,
    )
  ) {
    fieldErrors.priority =
      "Select a valid priority.";
  }

  if (
    input.branchId &&
    !isUuid(input.branchId)
  ) {
    fieldErrors.branch_id =
      "Select a valid branch.";
  }

  return fieldErrors;
}

export async function createNotificationAction(
  formData: FormData,
): Promise<NotificationActionResult> {
  const input =
    parse(formData);

  const fieldErrors =
    validate(input);

  if (
    Object.keys(
      fieldErrors,
    ).length
  ) {
    return {
      ok: false,
      message:
        "Please correct the highlighted fields.",
      fieldErrors,
    };
  }

  try {
    await requireNotificationAction(
      "create",
    );

    const supabase =
      await createClient();

    const { error } =
      await supabase.rpc(
        "billnivo_notification_manual_create",
        {
          p_title:
            input.title,
          p_message:
            input.message,
          p_category:
            input.category,
          p_priority:
            input.priority,
          p_branch_id:
            input.branchId,
        },
      );

    if (error) {
      return fail(
        "Unable to create notification. Please try again.",
      );
    }

    revalidatePath(
      "/notifications",
    );

    return ok(
      "Notification created successfully.",
    );
  } catch {
    return fail(
      "You do not have permission to create notifications.",
    );
  }
}

export async function updateNotificationAction(
  id: string,
  formData: FormData,
): Promise<NotificationActionResult> {
  if (!isUuid(id)) {
    return fail(
      "Notification could not be found.",
    );
  }

  const input =
    parse(formData);

  const fieldErrors =
    validate(input);

  if (
    Object.keys(
      fieldErrors,
    ).length
  ) {
    return {
      ok: false,
      message:
        "Please correct the highlighted fields.",
      fieldErrors,
    };
  }

  try {
    await requireNotificationAction(
      "update",
    );

    const supabase =
      await createClient();

    const { error } =
      await supabase.rpc(
        "billnivo_notification_manual_update",
        {
          p_notification_id:
            id,
          p_title:
            input.title,
          p_message:
            input.message,
          p_category:
            input.category,
          p_priority:
            input.priority,
          p_branch_id:
            input.branchId,
        },
      );

    if (error) {
      return fail(
        "Unable to update notification. Please try again.",
      );
    }

    revalidatePath(
      "/notifications",
    );
    revalidatePath(
      `/notifications/${id}`,
    );

    return ok(
      "Notification updated successfully.",
    );
  } catch {
    return fail(
      "You do not have permission to update notifications.",
    );
  }
}

export async function bulkSetNotificationReadAction(
  ids: string[],
  isRead: boolean,
): Promise<NotificationActionResult> {
  const clean = [
    ...new Set(
      ids.filter(isUuid),
    ),
  ].slice(0, 100);

  if (!clean.length) {
    return fail(
      "Select at least one notification.",
    );
  }

  try {
    await requireNotificationAction(
      "update",
    );

    const supabase =
      await createClient();

    const { error } =
      await supabase.rpc(
        "billnivo_notification_bulk_read",
        {
          p_notification_ids:
            clean,
          p_is_read: isRead,
        },
      );

    if (error) {
      return fail(
        "Unable to update selected notifications.",
      );
    }

    revalidatePath(
      "/notifications",
    );

    clean.forEach((id) =>
      revalidatePath(
        `/notifications/${id}`,
      ),
    );

    return ok(
      isRead
        ? "Selected notifications marked as read."
        : "Selected notifications marked as unread.",
    );
  } catch {
    return fail(
      "Unable to update selected notifications.",
    );
  }
}

export async function bulkDeleteNotificationsAction(
  ids: string[],
): Promise<NotificationActionResult> {
  const clean = [
    ...new Set(
      ids.filter(isUuid),
    ),
  ].slice(0, 100);

  if (!clean.length) {
    return fail(
      "Select at least one notification.",
    );
  }

  try {
    await requireNotificationAction(
      "delete",
    );

    const supabase =
      await createClient();

    const { error } =
      await supabase.rpc(
        "billnivo_notification_bulk_delete",
        {
          p_notification_ids:
            clean,
        },
      );

    if (error) {
      return fail(
        "Unable to delete selected notifications.",
      );
    }

    revalidatePath(
      "/notifications",
    );

    return ok(
      clean.length === 1
        ? "Notification deleted successfully."
        : `${clean.length} notifications deleted successfully.`,
    );
  } catch {
    return fail(
      "Unable to delete selected notifications.",
    );
  }
}

export async function deleteAllNotificationsAction():
  Promise<NotificationActionResult> {
  try {
    await requireNotificationAction(
      "delete",
    );

    const supabase =
      await createClient();

    const { error } =
      await supabase.rpc(
        "billnivo_notification_delete_all",
      );

    if (error) {
      return fail(
        "Unable to delete notifications.",
      );
    }

    revalidatePath(
      "/notifications",
    );

    return ok(
      "All notifications deleted successfully.",
    );
  } catch {
    return fail(
      "Unable to delete notifications.",
    );
  }
}

export async function setNotificationReadAction(
  id: string,
  isRead: boolean,
): Promise<NotificationActionResult> {
  return bulkSetNotificationReadAction(
    [id],
    isRead,
  );
}

export async function dismissNotificationAction(
  id: string,
): Promise<NotificationActionResult> {
  return bulkDeleteNotificationsAction(
    [id],
  );
}

export async function markAllNotificationsReadAction():
  Promise<NotificationActionResult> {
  try {
    const { shopUserId } =
      await requireNotificationAction(
        "update",
      );

    const supabase =
      await createClient();

    const now =
      new Date().toISOString();

    const { error } =
      await supabase
        .from(
          "notifications",
        )
        .update({
          is_read: true,
          read_at: now,
          updated_at: now,
        })
        .eq(
          "shop_user_id",
          shopUserId,
        )
        .eq("is_read", false)
        .is(
          "dismissed_at",
          null,
        );

    if (error) {
      return fail(
        "Unable to mark notifications as read.",
      );
    }

    revalidatePath(
      "/notifications",
    );

    return ok(
      "All notifications marked as read.",
    );
  } catch {
    return fail(
      "Unable to mark notifications as read.",
    );
  }
}

export async function saveNotificationPreferencesAction(
  values: Array<{
    category: NotificationCategory;
    in_app_enabled: boolean;
  }>,
): Promise<NotificationActionResult> {
  try {
    await requireNotificationPreferenceAccess();

    const allowed =
      new Set(
        categories,
      );

    const clean =
      values
        .filter((item) =>
          allowed.has(
            item.category,
          ),
        )
        .map((item) => ({
          category:
            item.category,
          in_app_enabled:
            Boolean(
              item.in_app_enabled,
            ),
        }));

    const supabase =
      await createClient();

    const { error } =
      await supabase.rpc(
        "billnivo_save_notification_preferences",
        {
          p_preferences:
            clean,
        },
      );

    if (error) {
      return fail(
        "Unable to save notification preferences. Please try again.",
      );
    }

    revalidatePath(
      "/notifications",
    );

    return ok(
      "Notification preferences updated successfully.",
    );
  } catch {
    return fail(
      "Unable to save notification preferences. Please try again.",
    );
  }
}
```

==================================================
UPDATE FILE: src/components/notifications/notification-preferences.tsx
==================================================

File: src/components/notifications/notification-preferences.tsx

```tsx
"use client";

import {
  BellRing,
  Check,
  LoaderCircle,
  Save,
  X,
} from "lucide-react";
import {
  useEffect,
  useMemo,
  useState,
} from "react";
import { useRouter } from "next/navigation";
import { useBillnivo } from "@/providers/billnivo-provider";
import { saveNotificationPreferencesAction } from "@/services/notifications/mutations";
import type {
  NotificationCategory,
  NotificationPreference,
} from "@/types/notification";

const categories: Array<{
  key: NotificationCategory;
  label: string;
  description: string;
}> = [
  {
    key: "inventory",
    label: "Inventory Alerts",
    description:
      "Low stock, out of stock and inventory activity",
  },
  {
    key: "sales",
    label: "Sales Alerts",
    description:
      "Sales and invoice activity",
  },
  {
    key: "purchases",
    label: "Purchase Alerts",
    description:
      "Purchase updates and supplier due alerts",
  },
  {
    key: "payments",
    label: "Payment Alerts",
    description:
      "Payments received, due and failed",
  },
  {
    key: "expenses",
    label: "Expense Alerts",
    description:
      "Expense activity and alerts",
  },
  {
    key: "users",
    label: "User & Account Alerts",
    description:
      "User, account and security activity",
  },
  {
    key: "branches",
    label: "Branch Alerts",
    description:
      "Branch changes and operational updates",
  },
  {
    key: "system",
    label: "System Alerts",
    description:
      "System and security notifications",
  },
];

function Toggle({
  checked,
  disabled,
  onChange,
}: {
  checked: boolean;
  disabled?: boolean;
  onChange: (
    value: boolean,
  ) => void;
}) {
  return (
    <label
      className={`relative inline-flex shrink-0 ${
        disabled
          ? "cursor-not-allowed opacity-50"
          : "cursor-pointer"
      }`}
    >
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(event) =>
          onChange(
            event.target.checked,
          )
        }
        className="peer sr-only"
      />

      <span className="h-6 w-11 rounded-full bg-slate-300 shadow-inner transition peer-checked:bg-indigo-600 dark:bg-slate-700 dark:peer-checked:bg-violet-600" />

      <span className="absolute left-1 top-1 size-4 rounded-full bg-white shadow transition-transform peer-checked:translate-x-5" />
    </label>
  );
}

function NotConfigured({
  label,
}: {
  label: string;
}) {
  return (
    <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 dark:border-slate-700 dark:bg-slate-950/70">
      <span className="text-[9px] font-medium text-slate-500 dark:text-slate-400">
        {label}
      </span>

      <span className="rounded-md border border-slate-200 bg-white px-1.5 py-1 text-[8px] font-bold text-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
        NC
      </span>
    </div>
  );
}

export function NotificationPreferences({
  initial,
}: {
  initial: NotificationPreference[];
}) {
  const router =
    useRouter();

  const { addToast } =
    useBillnivo();

  const [open, setOpen] =
    useState(false);

  const [saving, setSaving] =
    useState(false);

  const initialValues =
    useMemo(() => {
      const output =
        {} as Record<
          NotificationCategory,
          boolean
        >;

      categories.forEach(
        ({ key }) => {
          output[key] =
            initial.find(
              (item) =>
                item.category ===
                key,
            )
              ?.in_app_enabled ??
            true;
        },
      );

      return output;
    }, [initial]);

  const [values, setValues] =
    useState<
      Record<
        NotificationCategory,
        boolean
      >
    >(initialValues);

  useEffect(() => {
    setValues(
      initialValues,
    );
  }, [initialValues]);

  useEffect(() => {
    if (!open) return;

    const previous =
      document.body.style
        .overflow;

    document.body.style.overflow =
      "hidden";

    return () => {
      document.body.style.overflow =
        previous;
    };
  }, [open]);

  function reset() {
    setValues(
      initialValues,
    );
  }

  async function save() {
    if (saving) return;

    setSaving(true);

    try {
      const payload =
        categories.map(
          ({ key }) => ({
            category: key,
            in_app_enabled:
              values[key],
          }),
        );

      const response =
        await saveNotificationPreferencesAction(
          payload,
        );

      addToast(
        response.message,
        response.ok
          ? "success"
          : "error",
      );

      if (response.ok) {
        setOpen(false);
        router.refresh();
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() =>
          setOpen(true)
        }
        className="inline-flex h-9 items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-[10px] font-semibold text-slate-700 shadow-sm hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-600 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:border-indigo-500/50 dark:hover:bg-indigo-500/10 dark:hover:text-violet-300"
      >
        <BellRing className="size-3.5" />
        Notification Settings
      </button>

      {open && (
        <>
          <button
            type="button"
            aria-label="Close notification preferences"
            onClick={() =>
              !saving &&
              setOpen(false)
            }
            className="fixed inset-0 z-[70] bg-slate-950/60 backdrop-blur-[2px]"
          />

          <aside className="fixed inset-x-2 bottom-2 top-16 z-[75] flex min-w-0 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white text-slate-900 shadow-2xl sm:inset-y-0 sm:left-auto sm:right-0 sm:top-0 sm:w-[min(540px,100vw)] sm:rounded-none sm:rounded-l-2xl dark:border-slate-700 dark:bg-[#071925] dark:text-slate-100">
            <header className="flex shrink-0 items-start gap-3 border-b border-slate-200 bg-white px-4 py-4 dark:border-slate-800 dark:bg-[#071925] sm:px-5">
              <div className="grid size-9 shrink-0 place-items-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-500/10 dark:text-violet-300">
                <BellRing className="size-4" />
              </div>

              <div className="min-w-0 flex-1">
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  Notification Preferences
                </h2>

                <p className="mt-1 text-[10px] leading-4 text-slate-500 dark:text-slate-400">
                  Choose which notifications appear inside Billnivo.
                </p>
              </div>

              <button
                type="button"
                disabled={saving}
                onClick={() =>
                  setOpen(false)
                }
                className="grid size-8 shrink-0 place-items-center rounded-lg text-slate-500 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                <X className="size-4" />
              </button>
            </header>

            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-3 sm:px-5 sm:py-4">
              <div className="space-y-2.5">
                {categories.map(
                  ({
                    key,
                    label,
                    description,
                  }) => (
                    <section
                      key={key}
                      className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm dark:border-slate-700 dark:bg-[#0d2030]"
                    >
                      <div className="flex items-center gap-3">
                        <div className="min-w-0 flex-1">
                          <p className="text-[11px] font-semibold text-slate-800 dark:text-slate-100">
                            {label}
                          </p>

                          <p className="mt-0.5 text-[9px] leading-4 text-slate-500 dark:text-slate-400">
                            {description}
                          </p>
                        </div>

                        <div className="flex shrink-0 items-center gap-2">
                          <span
                            className={`hidden text-[9px] font-semibold min-[390px]:inline ${
                              values[key]
                                ? "text-emerald-600 dark:text-emerald-300"
                                : "text-slate-400"
                            }`}
                          >
                            {values[key]
                              ? "Enabled"
                              : "Disabled"}
                          </span>

                          <Toggle
                            checked={
                              values[key]
                            }
                            disabled={
                              saving
                            }
                            onChange={(
                              checked,
                            ) =>
                              setValues(
                                (
                                  current,
                                ) => ({
                                  ...current,
                                  [key]:
                                    checked,
                                }),
                              )
                            }
                          />
                        </div>
                      </div>

                      <div className="mt-3 grid gap-2 border-t border-slate-100 pt-3 min-[430px]:grid-cols-3 dark:border-slate-800">
                        <NotConfigured label="Email" />
                        <NotConfigured label="SMS" />
                        <NotConfigured label="WhatsApp" />
                      </div>
                    </section>
                  ),
                )}
              </div>

              <div className="mt-3 flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 dark:border-emerald-500/20 dark:bg-emerald-500/10">
                <Check className="mt-0.5 size-3.5 shrink-0 text-emerald-600 dark:text-emerald-300" />

                <p className="text-[9px] leading-5 text-emerald-700 dark:text-emerald-300">
                  In-App preferences are stored in Supabase. Email, SMS and WhatsApp remain NC because delivery providers are not configured in the current project.
                </p>
              </div>
            </div>

            <footer className="flex shrink-0 flex-col-reverse gap-2 border-t border-slate-200 bg-white p-3 min-[430px]:flex-row min-[430px]:justify-end dark:border-slate-800 dark:bg-[#071925] sm:p-4">
              <button
                type="button"
                disabled={saving}
                onClick={reset}
                className="h-10 rounded-lg border border-slate-200 bg-white px-4 text-[10px] font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-900 min-[430px]:h-9"
              >
                Reset
              </button>

              <button
                type="button"
                disabled={saving}
                onClick={() =>
                  void save()
                }
                className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-indigo-600 to-violet-600 px-4 text-[10px] font-semibold text-white shadow-sm disabled:opacity-60 min-[430px]:h-9 min-[430px]:min-w-40"
              >
                {saving ? (
                  <LoaderCircle className="size-3.5 animate-spin" />
                ) : (
                  <Save className="size-3.5" />
                )}

                {saving
                  ? "Saving..."
                  : "Save Preferences"}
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
UPDATE FILE: src/components/notifications/notification-manager.tsx
==================================================

File: src/components/notifications/notification-manager.tsx

```tsx
"use client";

import {
  CheckCheck,
  LoaderCircle,
  Pencil,
  Plus,
  Trash2,
  Undo2,
  X,
} from "lucide-react";
import {
  FormEvent,
  useEffect,
  useMemo,
  useState,
} from "react";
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
import type {
  NotificationBranchOption,
  NotificationRecord,
} from "@/types/notification";
import type { NotificationModulePermission } from "@/services/notifications/auth";

export function NotificationManager({
  notifications,
  branches,
  permission,
  unreadOnly,
}: {
  notifications: NotificationRecord[];
  branches: NotificationBranchOption[];
  permission: NotificationModulePermission;
  unreadOnly: boolean;
}) {
  const router =
    useRouter();

  const { addToast } =
    useBillnivo();

  const [selected, setSelected] =
    useState<Set<string>>(
      new Set(),
    );

  const [editing, setEditing] =
    useState<NotificationRecord | null>(
      null,
    );

  const [createOpen, setCreateOpen] =
    useState(false);

  const [busy, setBusy] =
    useState(false);

  const currentIds =
    useMemo(
      () =>
        notifications.map(
          (item) => item.id,
        ),
      [notifications],
    );

  const allSelected =
    currentIds.length > 0 &&
    currentIds.every((id) =>
      selected.has(id),
    );

  useEffect(() => {
    setSelected(
      new Set(),
    );
  }, [currentIds.join("|")]);

  function toggleAll() {
    setSelected((current) => {
      if (allSelected) {
        const next =
          new Set(current);

        currentIds.forEach(
          (id) =>
            next.delete(id),
        );

        return next;
      }

      const next =
        new Set(current);

      currentIds.forEach(
        (id) =>
          next.add(id),
      );

      return next;
    });
  }

  function toggle(
    id: string,
    checked: boolean,
  ) {
    setSelected((current) => {
      const next =
        new Set(current);

      if (checked) {
        next.add(id);
      } else {
        next.delete(id);
      }

      return next;
    });
  }

  async function run(
    action: () => Promise<{
      ok: boolean;
      message: string;
    }>,
  ) {
    if (busy) return;

    setBusy(true);

    try {
      const response =
        await action();

      addToast(
        response.message,
        response.ok
          ? "success"
          : "error",
      );

      if (response.ok) {
        setSelected(
          new Set(),
        );
        router.refresh();
      }
    } finally {
      setBusy(false);
    }
  }

  async function confirmDeleteSelected() {
    const count =
      selected.size;

    if (!count) return;

    if (
      !window.confirm(
        `Delete ${count} selected notification${count === 1 ? "" : "s"}?`,
      )
    ) {
      return;
    }

    await run(() =>
      bulkDeleteNotificationsAction(
        [...selected],
      ),
    );
  }

  async function confirmDeleteAll() {
    if (
      !window.confirm(
        "Delete all your notifications? This action cannot be undone.",
      )
    ) {
      return;
    }

    await run(
      deleteAllNotificationsAction,
    );
  }

  return (
    <>
      <div className="flex flex-col gap-2 border-b border-slate-200 bg-slate-50/70 p-3 lg:flex-row lg:items-center lg:justify-between dark:border-slate-800 dark:bg-slate-900/20">
        <div className="flex flex-wrap items-center gap-2">
          {notifications.length >
            0 && (
            <label className="inline-flex h-9 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-[10px] font-semibold text-slate-700 shadow-sm dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200">
              <input
                type="checkbox"
                checked={
                  allSelected
                }
                onChange={
                  toggleAll
                }
                className="size-4 rounded accent-indigo-600"
              />

              Select page
            </label>
          )}

          {selected.size > 0 && (
            <span className="inline-flex h-9 items-center rounded-lg bg-indigo-50 px-3 text-[10px] font-semibold text-indigo-600 dark:bg-indigo-500/10 dark:text-violet-300">
              {selected.size} selected
            </span>
          )}
        </div>

        <div className="grid grid-cols-2 gap-2 min-[560px]:flex min-[560px]:flex-wrap">
          {permission.canUpdate &&
            selected.size >
              0 && (
              <>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    void run(
                      () =>
                        bulkSetNotificationReadAction(
                          [
                            ...selected,
                          ],
                          true,
                        ),
                    )
                  }
                  className="inline-flex h-9 items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-[10px] font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
                >
                  <CheckCheck className="size-3.5" />
                  Mark Read
                </button>

                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    void run(
                      () =>
                        bulkSetNotificationReadAction(
                          [
                            ...selected,
                          ],
                          false,
                        ),
                    )
                  }
                  className="inline-flex h-9 items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-[10px] font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
                >
                  <Undo2 className="size-3.5" />
                  Mark Unread
                </button>
              </>
            )}

          {permission.canDelete &&
            selected.size >
              0 && (
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  void confirmDeleteSelected()
                }
                className="inline-flex h-9 items-center justify-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 text-[10px] font-semibold text-rose-600 dark:border-rose-500/20 dark:bg-rose-500/10 dark:text-rose-300"
              >
                <Trash2 className="size-3.5" />
                Delete Selected
              </button>
            )}

          {permission.canDelete &&
            notifications.length >
              0 && (
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  void confirmDeleteAll()
                }
                className="inline-flex h-9 items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-[10px] font-semibold text-rose-600 dark:border-slate-700 dark:bg-slate-950 dark:text-rose-300"
              >
                <Trash2 className="size-3.5" />
                Delete All
              </button>
            )}

          {permission.canCreate && (
            <button
              type="button"
              onClick={() =>
                setCreateOpen(
                  true,
                )
              }
              className="col-span-2 inline-flex h-9 items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-indigo-600 to-violet-600 px-3 text-[10px] font-semibold text-white shadow-sm min-[560px]:col-span-1"
            >
              <Plus className="size-3.5" />
              Create Notification
            </button>
          )}
        </div>
      </div>

      {notifications.length ? (
        notifications.map(
          (notification) => (
            <div
              key={
                notification.id
              }
              className="relative border-b border-slate-100 last:border-0 dark:border-slate-800"
            >
              <label className="absolute left-3 top-4 z-10 grid size-7 place-items-center rounded-md bg-white/95 shadow-sm dark:bg-slate-950/95">
                <input
                  type="checkbox"
                  checked={selected.has(
                    notification.id,
                  )}
                  onChange={(
                    event,
                  ) =>
                    toggle(
                      notification.id,
                      event.target
                        .checked,
                    )
                  }
                  className="size-4 accent-indigo-600"
                  aria-label={`Select ${notification.title}`}
                />
              </label>

              <div className="pl-10">
                <NotificationItem
                  notification={
                    notification
                  }
                />
              </div>

              {(permission.canUpdate ||
                permission.canDelete) && (
                <div className="absolute right-12 top-3 flex items-center gap-1">
                  {permission.canUpdate && (
                    <button
                      type="button"
                      onClick={() =>
                        setEditing(
                          notification,
                        )
                      }
                      className="grid size-7 place-items-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-indigo-600 dark:hover:bg-slate-800 dark:hover:text-violet-300"
                      aria-label="Edit notification"
                    >
                      <Pencil className="size-3.5" />
                    </button>
                  )}

                  {permission.canDelete && (
                    <button
                      type="button"
                      onClick={() => {
                        if (
                          window.confirm(
                            "Delete this notification?",
                          )
                        ) {
                          void run(
                            () =>
                              bulkDeleteNotificationsAction(
                                [
                                  notification.id,
                                ],
                              ),
                          );
                        }
                      }}
                      className="grid size-7 place-items-center rounded-md text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-500/10"
                      aria-label="Delete notification"
                    >
                      <Trash2 className="size-3.5" />
                    </button>
                  )}
                </div>
              )}
            </div>
          ),
        )
      ) : (
        <NotificationEmpty
          unreadOnly={
            unreadOnly
          }
        />
      )}

      <NotificationForm
        open={createOpen}
        onClose={() =>
          setCreateOpen(false)
        }
        branches={branches}
      />

      <NotificationForm
        open={Boolean(editing)}
        onClose={() =>
          setEditing(null)
        }
        branches={branches}
        notification={editing}
      />
    </>
  );
}

function NotificationForm({
  open,
  onClose,
  branches,
  notification,
}: {
  open: boolean;
  onClose: () => void;
  branches: NotificationBranchOption[];
  notification?: NotificationRecord | null;
}) {
  const router =
    useRouter();

  const { addToast } =
    useBillnivo();

  const [busy, setBusy] =
    useState(false);

  const [errors, setErrors] =
    useState<Record<string, string>>(
      {},
    );

  useEffect(() => {
    if (!open) return;

    setErrors({});

    const previous =
      document.body.style
        .overflow;

    document.body.style.overflow =
      "hidden";

    return () => {
      document.body.style.overflow =
        previous;
    };
  }, [open]);

  if (!open) return null;

  async function submit(
    event: FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault();

    if (busy) return;

    setBusy(true);
    setErrors({});

    try {
      const response =
        notification
          ? await updateNotificationAction(
              notification.id,
              new FormData(
                event.currentTarget,
              ),
            )
          : await createNotificationAction(
              new FormData(
                event.currentTarget,
              ),
            );

      if (!response.ok) {
        setErrors(
          response.fieldErrors ??
            {},
        );

        addToast(
          response.message,
          "error",
        );

        return;
      }

      addToast(
        response.message,
        "success",
      );

      onClose();
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  const inputClass =
    "h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/10 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100";

  return (
    <>
      <button
        type="button"
        onClick={() =>
          !busy && onClose()
        }
        className="fixed inset-0 z-[80] bg-slate-950/60 backdrop-blur-[2px]"
        aria-label="Close notification form"
      />

      <div className="fixed inset-x-2 bottom-2 top-16 z-[85] flex min-w-0 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white text-slate-900 shadow-2xl sm:left-1/2 sm:right-auto sm:top-1/2 sm:bottom-auto sm:max-h-[calc(100vh-2rem)] sm:w-[min(660px,calc(100vw-2rem))] sm:-translate-x-1/2 sm:-translate-y-1/2 dark:border-slate-700 dark:bg-[#071925] dark:text-slate-100">
        <form
          onSubmit={submit}
          className="flex min-h-0 flex-1 flex-col"
        >
          <header className="flex shrink-0 items-start gap-3 border-b border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#071925]">
            <div className="min-w-0 flex-1">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                {notification
                  ? "Edit Notification"
                  : "Create Notification"}
              </h2>

              <p className="mt-1 text-[10px] leading-4 text-slate-500 dark:text-slate-400">
                {notification
                  ? "Update this in-app notification."
                  : "Create a manual in-app notification for your current Billnivo account."}
              </p>
            </div>

            <button
              type="button"
              disabled={busy}
              onClick={onClose}
              className="grid size-8 shrink-0 place-items-center rounded-lg text-slate-500 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <X className="size-4" />
            </button>
          </header>

          <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field
                label="Title"
                error={
                  errors.title
                }
                wide
              >
                <input
                  name="title"
                  defaultValue={
                    notification?.title ??
                    ""
                  }
                  className={
                    inputClass
                  }
                  placeholder="Enter notification title"
                />
              </Field>

              <Field
                label="Type"
                error={
                  errors.category
                }
              >
                <select
                  name="category"
                  defaultValue={
                    notification?.category ??
                    "system"
                  }
                  className={
                    inputClass
                  }
                >
                  <option value="inventory">
                    Inventory
                  </option>
                  <option value="sales">
                    Sales
                  </option>
                  <option value="payments">
                    Payments
                  </option>
                  <option value="purchases">
                    Purchases
                  </option>
                  <option value="expenses">
                    Expenses
                  </option>
                  <option value="users">
                    Users
                  </option>
                  <option value="branches">
                    Branches
                  </option>
                  <option value="system">
                    System
                  </option>
                </select>
              </Field>

              <Field
                label="Priority"
                error={
                  errors.priority
                }
              >
                <select
                  name="priority"
                  defaultValue={
                    notification?.priority ??
                    "normal"
                  }
                  className={
                    inputClass
                  }
                >
                  <option value="low">
                    Low
                  </option>
                  <option value="normal">
                    Normal
                  </option>
                  <option value="high">
                    High
                  </option>
                  <option value="critical">
                    Critical
                  </option>
                </select>
              </Field>

              <Field
                label="Branch"
                error={
                  errors.branch_id
                }
                wide
              >
                <select
                  name="branch_id"
                  defaultValue={
                    notification?.branch_id ??
                    ""
                  }
                  className={
                    inputClass
                  }
                >
                  <option value="">
                    All / No Branch
                  </option>

                  {branches.map(
                    (branch) => (
                      <option
                        key={
                          branch.id
                        }
                        value={
                          branch.id
                        }
                      >
                        {
                          branch.name
                        }
                      </option>
                    ),
                  )}
                </select>
              </Field>

              <Field
                label="Description"
                error={
                  errors.message
                }
                wide
              >
                <textarea
                  name="message"
                  defaultValue={
                    notification?.message ??
                    ""
                  }
                  rows={6}
                  className="w-full resize-y rounded-lg border border-slate-200 bg-white p-3 text-xs text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/10 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  placeholder="Enter notification description"
                />
              </Field>
            </div>
          </div>

          <footer className="flex shrink-0 flex-col-reverse gap-2 border-t border-slate-200 bg-white p-3 min-[430px]:flex-row min-[430px]:justify-end dark:border-slate-800 dark:bg-[#071925]">
            <button
              type="button"
              disabled={busy}
              onClick={onClose}
              className="h-10 rounded-lg border border-slate-200 bg-white px-4 text-[10px] font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 min-[430px]:h-9"
            >
              Cancel
            </button>

            <button
              type="submit"
              disabled={busy}
              className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-indigo-600 to-violet-600 px-4 text-[10px] font-semibold text-white disabled:opacity-60 min-[430px]:h-9 min-[430px]:min-w-36"
            >
              {busy && (
                <LoaderCircle className="size-3.5 animate-spin" />
              )}

              {busy
                ? "Saving..."
                : notification
                  ? "Update Notification"
                  : "Create Notification"}
            </button>
          </footer>
        </form>
      </div>
    </>
  );
}

function Field({
  label,
  error,
  wide,
  children,
}: {
  label: string;
  error?: string;
  wide?: boolean;
  children: React.ReactNode;
}) {
  return (
    <label
      className={
        wide
          ? "sm:col-span-2"
          : ""
      }
    >
      <span className="mb-1.5 block text-[10px] font-semibold text-slate-700 dark:text-slate-200">
        {label}
        <span className="ml-0.5 text-rose-500">
          *
        </span>
      </span>

      {children}

      {error && (
        <span className="mt-1 block text-[9px] text-rose-500">
          {error}
        </span>
      )}
    </label>
  );
}
```

==================================================
UPDATE FILE: src/components/notifications/notification-bell.tsx
==================================================

File: src/components/notifications/notification-bell.tsx

```tsx
"use client";

import {
  Bell,
  CheckCheck,
  X,
} from "lucide-react";
import Link from "next/link";
import {
  useEffect,
  useRef,
  useState,
} from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { useBillnivo } from "@/providers/billnivo-provider";
import { NotificationItem } from "@/components/notifications/notification-item";
import { markAllNotificationsReadAction } from "@/services/notifications/mutations";
import type { NotificationRecord } from "@/types/notification";

export function NotificationBell() {
  const router =
    useRouter();

  const { addToast } =
    useBillnivo();

  const ref =
    useRef<HTMLDivElement>(
      null,
    );

  const [open, setOpen] =
    useState(false);

  const [
    shopUserId,
    setShopUserId,
  ] = useState<string | null>(
    null,
  );

  const [items, setItems] =
    useState<
      NotificationRecord[]
    >([]);

  const [unread, setUnread] =
    useState(0);

  const [loading, setLoading] =
    useState(true);

  async function refresh() {
    const supabase =
      createClient();

    const {
      data: auth,
    } =
      await supabase.auth.getUser();

    if (!auth.user) {
      setLoading(false);
      return;
    }

    const {
      data: membership,
    } = await supabase
      .from("shop_users")
      .select("id")
      .eq(
        "user_id",
        auth.user.id,
      )
      .eq("is_active", true)
      .is(
        "deleted_at",
        null,
      )
      .order("created_at", {
        ascending: true,
      })
      .limit(1)
      .maybeSingle();

    if (!membership?.id) {
      setLoading(false);
      return;
    }

    setShopUserId(
      membership.id,
    );

    const [recent, count] =
      await Promise.all([
        supabase
          .from(
            "notifications",
          )
          .select(
            "id,shop_id,shop_user_id,branch_id,category,notification_type,priority,title,message,related_module,related_record_id,metadata,is_read,read_at,dismissed_at,created_at,updated_at,branches(name)",
          )
          .eq(
            "shop_user_id",
            membership.id,
          )
          .is(
            "dismissed_at",
            null,
          )
          .order(
            "created_at",
            {
              ascending: false,
            },
          )
          .limit(6),

        supabase
          .from(
            "notifications",
          )
          .select("id", {
            count: "exact",
            head: true,
          })
          .eq(
            "shop_user_id",
            membership.id,
          )
          .eq(
            "is_read",
            false,
          )
          .is(
            "dismissed_at",
            null,
          ),
      ]);

    setItems(
      (recent.data ?? []).map(
        (row) => {
          const branch =
            Array.isArray(
              row.branches,
            )
              ? row.branches[0]
              : row.branches;

          return {
            ...row,
            branch_name:
              (
                branch as
                  | {
                      name?: string;
                    }
                  | null
              )?.name ??
              null,
            branches:
              undefined,
          } as unknown as NotificationRecord;
        },
      ),
    );

    setUnread(
      count.count ?? 0,
    );

    setLoading(false);
  }

  useEffect(() => {
    void refresh();
  }, []);

  useEffect(() => {
    const close = (
      event: MouseEvent,
    ) => {
      if (
        ref.current &&
        !ref.current.contains(
          event.target as Node,
        )
      ) {
        setOpen(false);
      }
    };

    const escape = (
      event: KeyboardEvent,
    ) => {
      if (
        event.key === "Escape"
      ) {
        setOpen(false);
      }
    };

    document.addEventListener(
      "mousedown",
      close,
    );

    document.addEventListener(
      "keydown",
      escape,
    );

    return () => {
      document.removeEventListener(
        "mousedown",
        close,
      );

      document.removeEventListener(
        "keydown",
        escape,
      );
    };
  }, []);

  useEffect(() => {
    if (!shopUserId) return;

    const supabase =
      createClient();

    const channel =
      supabase
        .channel(
          `billnivo-notifications-${shopUserId}`,
        )
        .on(
          "postgres_changes",
          {
            event: "*",
            schema: "public",
            table:
              "notifications",
            filter:
              `shop_user_id=eq.${shopUserId}`,
          },
          () => {
            void refresh();
          },
        )
        .subscribe();

    return () => {
      void supabase.removeChannel(
        channel,
      );
    };
  }, [shopUserId]);

  async function markAllRead() {
    const result =
      await markAllNotificationsReadAction();

    addToast(
      result.message,
      result.ok
        ? "success"
        : "error",
    );

    if (result.ok) {
      await refresh();
      router.refresh();
    }
  }

  return (
    <div
      ref={ref}
      className="relative"
    >
      <button
        type="button"
        onClick={() =>
          setOpen(
            (value) => !value,
          )
        }
        className="relative grid size-8 place-items-center rounded-md text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
        aria-label="Notifications"
        aria-expanded={open}
      >
        <Bell className="size-4" />

        {unread > 0 && (
          <span className="absolute -right-1 -top-1 grid min-w-4 place-items-center rounded-full bg-rose-500 px-1 text-[8px] font-bold leading-4 text-white ring-2 ring-white dark:ring-[#071521]">
            {unread > 99
              ? "99+"
              : unread}
          </span>
        )}
      </button>

      {open && (
        <>
          <button
            type="button"
            onClick={() =>
              setOpen(false)
            }
            className="fixed inset-0 z-40 bg-slate-950/10 backdrop-blur-[1px] sm:bg-transparent sm:backdrop-blur-none dark:bg-black/20"
            aria-label="Close notifications"
          />

          <section className="fixed left-2 right-2 top-[4.05rem] z-50 overflow-hidden rounded-2xl border border-slate-200 bg-white text-slate-900 shadow-2xl sm:absolute sm:left-auto sm:right-0 sm:top-[calc(100%+8px)] sm:w-[390px] dark:border-slate-700 dark:bg-[#071925] dark:text-slate-100">
            <header className="flex items-center gap-3 border-b border-slate-100 bg-white px-4 py-3 dark:border-slate-800 dark:bg-[#071925]">
              <div className="min-w-0 flex-1">
                <h2 className="text-xs font-semibold text-slate-900 dark:text-white">
                  Notifications
                </h2>

                <p className="mt-0.5 text-[9px] font-medium text-rose-500">
                  {unread} unread
                </p>
              </div>

              {unread > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    void markAllRead()
                  }
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2 text-[9px] font-semibold text-indigo-600 hover:bg-indigo-50 dark:text-violet-300 dark:hover:bg-indigo-500/10"
                >
                  <CheckCheck className="size-3.5" />
                  Mark all as read
                </button>
              )}

              <button
                type="button"
                onClick={() =>
                  setOpen(false)
                }
                className="grid size-8 place-items-center rounded-lg text-slate-400 hover:bg-slate-100 sm:hidden dark:hover:bg-slate-800"
              >
                <X className="size-4" />
              </button>
            </header>

            <div className="max-h-[min(62vh,430px)] overflow-y-auto bg-white dark:bg-[#0b1d2b]">
              {loading ? (
                <div className="space-y-2 p-3">
                  {Array.from({
                    length: 4,
                  }).map(
                    (
                      _,
                      index,
                    ) => (
                      <div
                        key={
                          index
                        }
                        className="h-16 animate-pulse rounded-xl bg-slate-100 dark:bg-slate-800"
                      />
                    ),
                  )}
                </div>
              ) : items.length ? (
                items.map(
                  (item) => (
                    <NotificationItem
                      key={
                        item.id
                      }
                      notification={
                        item
                      }
                      compact
                    />
                  ),
                )
              ) : (
                <div className="px-5 py-10 text-center">
                  <div className="mx-auto grid size-12 place-items-center rounded-2xl bg-indigo-50 text-indigo-500 dark:bg-indigo-500/10 dark:text-violet-300">
                    <Bell className="size-6" />
                  </div>

                  <p className="mt-3 text-xs font-semibold text-slate-900 dark:text-white">
                    You&apos;re all caught up!
                  </p>

                  <p className="mt-1 text-[10px] text-slate-500 dark:text-slate-400">
                    There are no notifications right now.
                  </p>
                </div>
              )}
            </div>

            <footer className="border-t border-slate-100 bg-white p-2 dark:border-slate-800 dark:bg-[#071925]">
              <Link
                href="/notifications"
                onClick={() =>
                  setOpen(false)
                }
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
UPDATE FILE: src/components/notifications/notification-item.tsx
==================================================

File: src/components/notifications/notification-item.tsx

```tsx
"use client";

import {
  Check,
  ExternalLink,
  Eye,
  MoreVertical,
  Trash2,
  Undo2,
} from "lucide-react";
import Link from "next/link";
import {
  useEffect,
  useRef,
  useState,
} from "react";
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
  const router =
    useRouter();

  const { addToast } =
    useBillnivo();

  const menuRef =
    useRef<HTMLDivElement>(
      null,
    );

  const [menuOpen, setMenuOpen] =
    useState(false);

  const [busy, setBusy] =
    useState(false);

  const href =
    notificationRelatedHref(
      notification,
    );

  useEffect(() => {
    const close = (
      event: MouseEvent,
    ) => {
      if (
        menuRef.current &&
        !menuRef.current.contains(
          event.target as Node,
        )
      ) {
        setMenuOpen(false);
      }
    };

    document.addEventListener(
      "mousedown",
      close,
    );

    return () =>
      document.removeEventListener(
        "mousedown",
        close,
      );
  }, []);

  async function setRead(
    isRead: boolean,
  ) {
    if (busy) return;

    setBusy(true);

    try {
      const result =
        await setNotificationReadAction(
          notification.id,
          isRead,
        );

      addToast(
        result.message,
        result.ok
          ? "success"
          : "error",
      );

      if (result.ok) {
        router.refresh();
      }
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (
      !window.confirm(
        "Delete this notification?",
      )
    ) {
      return;
    }

    if (busy) return;

    setBusy(true);

    try {
      const result =
        await dismissNotificationAction(
          notification.id,
        );

      addToast(
        result.message,
        result.ok
          ? "success"
          : "error",
      );

      if (result.ok) {
        router.refresh();
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <article
      className={`relative flex gap-3 px-3 py-3 sm:px-4 ${
        notification.is_read
          ? "bg-white dark:bg-[#0b1d2b]"
          : "bg-indigo-50/50 dark:bg-indigo-500/[0.05]"
      }`}
    >
      {!notification.is_read && (
        <span className="absolute left-1 top-1/2 size-1.5 -translate-y-1/2 rounded-full bg-indigo-500" />
      )}

      <NotificationCategoryIcon
        category={
          notification.category
        }
      />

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
            {relativeTime(
              notification.created_at,
            )}
          </span>
        </div>

        {!compact &&
          notification.branch_name && (
            <p className="mt-1 text-[9px] text-slate-400">
              Branch:{" "}
              {
                notification.branch_name
              }
            </p>
          )}

        <div className="mt-2 flex flex-wrap items-center gap-2">
          <CategoryBadge
            category={
              notification.category
            }
          />

          <PriorityBadge
            priority={
              notification.priority
            }
          />

          {!compact && (
            <Link
              href={`/notifications/${notification.id}`}
              className="inline-flex h-7 items-center gap-1.5 rounded-md border border-slate-200 px-2.5 text-[9px] font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <Eye className="size-3" />
              Details
            </Link>
          )}

          {href && (
            <Link
              href={href}
              onClick={() => {
                if (
                  !notification.is_read
                ) {
                  void setRead(
                    true,
                  );
                }
              }}
              className={`${compact ? "ml-auto" : ""} inline-flex h-7 items-center gap-1.5 rounded-md border border-indigo-200 px-2.5 text-[9px] font-semibold text-indigo-600 hover:bg-indigo-50 dark:border-indigo-500/30 dark:text-violet-300 dark:hover:bg-indigo-500/10`}
            >
              {notificationActionLabel(
                notification,
              )}

              <ExternalLink className="size-3" />
            </Link>
          )}
        </div>
      </div>

      {!compact && (
        <div
          ref={menuRef}
          className="relative shrink-0"
        >
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              setMenuOpen(
                (value) => !value,
              )
            }
            className="grid size-8 place-items-center rounded-lg text-slate-400 hover:bg-slate-100 disabled:opacity-50 dark:hover:bg-slate-800"
            aria-label="Notification actions"
          >
            <MoreVertical className="size-4" />
          </button>

          {menuOpen && (
            <div className="absolute right-0 top-8 z-30 w-44 overflow-hidden rounded-xl border border-slate-200 bg-white p-1.5 text-slate-800 shadow-xl dark:border-slate-700 dark:bg-[#071925] dark:text-slate-100">
              <Link
                href={`/notifications/${notification.id}`}
                onClick={() =>
                  setMenuOpen(false)
                }
                className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-[10px] hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <Eye className="size-3.5" />
                View Details
              </Link>

              <button
                type="button"
                onClick={() => {
                  setMenuOpen(
                    false,
                  );

                  void setRead(
                    !notification.is_read,
                  );
                }}
                className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-[10px] hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                {notification.is_read ? (
                  <Undo2 className="size-3.5" />
                ) : (
                  <Check className="size-3.5" />
                )}

                {notification.is_read
                  ? "Mark as unread"
                  : "Mark as read"}
              </button>

              <button
                type="button"
                onClick={() => {
                  setMenuOpen(
                    false,
                  );

                  void remove();
                }}
                className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-[10px] text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-500/10"
              >
                <Trash2 className="size-3.5" />
                Delete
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
UPDATE FILE: src/app/notifications/page.tsx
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
import { NotificationManager } from "@/components/notifications/notification-manager";
import { NotificationPagination } from "@/components/notifications/notification-pagination";
import { NotificationPreferences } from "@/components/notifications/notification-preferences";
import {
  getNotificationBranches,
  getNotificationList,
  getNotificationPagePermission,
  getNotificationPreferences,
  getNotificationStats,
} from "@/services/notifications/queries";
import type {
  NotificationCategory,
  NotificationDateFilter,
  NotificationPriority,
  NotificationStatusFilter,
} from "@/types/notification";

const tabs: Array<{
  label: string;
  category?: NotificationCategory;
  status?: NotificationStatusFilter;
}> = [
  {
    label: "All",
  },
  {
    label: "Unread",
    status: "unread",
  },
  {
    label: "Inventory",
    category: "inventory",
  },
  {
    label: "Sales",
    category: "sales",
  },
  {
    label: "Payments",
    category: "payments",
  },
  {
    label: "Purchases",
    category: "purchases",
  },
  {
    label: "Expenses",
    category: "expenses",
  },
  {
    label: "System",
    category: "system",
  },
];

export default async function NotificationsPage({
  searchParams,
}: {
  searchParams: Promise<
    Record<
      string,
      string | undefined
    >
  >;
}) {
  const params =
    await searchParams;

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
    ].includes(
      params.category ?? "",
    )
      ? params.category
      : "all"
  ) as
    | NotificationCategory
    | "all";

  const priority = (
    [
      "low",
      "normal",
      "high",
      "critical",
    ].includes(
      params.priority ?? "",
    )
      ? params.priority
      : "all"
  ) as
    | NotificationPriority
    | "all";

  const status = (
    [
      "unread",
      "read",
    ].includes(
      params.status ?? "",
    )
      ? params.status
      : "all"
  ) as NotificationStatusFilter;

  const date = (
    [
      "today",
      "7days",
      "30days",
    ].includes(
      params.date ?? "",
    )
      ? params.date
      : "all"
  ) as NotificationDateFilter;

  const page = Math.max(
    1,
    Number(
      params.page ?? 1,
    ) || 1,
  );

  const pageSize = [
    10,
    20,
    50,
  ].includes(
    Number(
      params.pageSize,
    ),
  )
    ? Number(
        params.pageSize,
      )
    : 10;

  const [
    result,
    stats,
    branches,
    preferences,
    permission,
  ] = await Promise.all([
    getNotificationList({
      query: params.query,
      category,
      priority,
      status,
      date,
      branchId:
        params.branch ||
        null,
      page,
      pageSize,
    }),

    getNotificationStats(),

    getNotificationBranches(),

    getNotificationPreferences(),

    getNotificationPagePermission(),
  ]);

  return (
    <div className="min-w-0 p-3 sm:p-5">
      <div className="mx-auto max-w-[1440px] space-y-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <p className="text-[9px] text-slate-400">
              Home › Notifications
            </p>

            <h1 className="mt-1 text-lg font-bold text-slate-900 dark:text-white sm:text-xl">
              Notifications
            </h1>

            <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
              Stay updated with important business activities and alerts.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            {permission.canUpdate && (
              <Link
                href="/notifications?status=unread"
                className="inline-flex h-9 items-center gap-2 rounded-lg border border-indigo-200 bg-white px-3 text-[10px] font-semibold text-indigo-600 shadow-sm hover:bg-indigo-50 dark:border-indigo-500/30 dark:bg-slate-950 dark:text-violet-300 dark:hover:bg-indigo-500/10"
              >
                <CheckCheck className="size-3.5" />
                Show Unread
              </Link>
            )}

            {permission.canView && (
              <NotificationPreferences
                initial={
                  preferences
                }
              />
            )}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Stat
            label="All Notifications"
            value={stats.all}
            icon={Bell}
            tone="indigo"
          />

          <Stat
            label="Unread"
            value={
              stats.unread
            }
            icon={CircleAlert}
            tone="rose"
          />

          <Stat
            label="Important"
            value={
              stats.important
            }
            icon={Clock3}
            tone="amber"
          />

          <Stat
            label="Today"
            value={stats.today}
            icon={CalendarDays}
            tone="emerald"
          />
        </div>

        <section className="overflow-hidden rounded-xl border border-slate-200 bg-white text-slate-900 shadow-sm dark:border-slate-800 dark:bg-[#0b1d2b] dark:text-slate-100">
          <div className="overflow-x-auto border-b border-slate-200 dark:border-slate-800">
            <nav className="flex min-w-max px-2">
              {tabs.map(
                (tab) => {
                  const query =
                    new URLSearchParams();

                  if (
                    tab.category
                  ) {
                    query.set(
                      "category",
                      tab.category,
                    );
                  }

                  if (
                    tab.status &&
                    tab.status !==
                      "all"
                  ) {
                    query.set(
                      "status",
                      tab.status,
                    );
                  }

                  const active =
                    tab.status ===
                    "unread"
                      ? status ===
                        "unread"
                      : tab.category
                        ? category ===
                            tab.category &&
                          status !==
                            "unread"
                        : category ===
                            "all" &&
                          status ===
                            "all";

                  return (
                    <Link
                      key={
                        tab.label
                      }
                      href={
                        query.size
                          ? `/notifications?${query.toString()}`
                          : "/notifications"
                      }
                      className={`border-b-2 px-4 py-3 text-[10px] font-semibold transition ${
                        active
                          ? "border-indigo-600 text-indigo-600 dark:text-violet-300"
                          : "border-transparent text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                      }`}
                    >
                      {tab.label}

                      {tab.status ===
                        "unread" &&
                        stats.unread >
                          0 && (
                          <span className="ml-1.5 rounded-full bg-rose-500 px-1.5 py-0.5 text-[8px] text-white">
                            {
                              stats.unread
                            }
                          </span>
                        )}
                    </Link>
                  );
                },
              )}
            </nav>
          </div>

          <div className="border-b border-slate-200 p-3 dark:border-slate-800">
            <NotificationFilters
              branches={
                branches
              }
            />
          </div>

          <NotificationManager
            notifications={
              result.notifications
            }
            branches={
              branches
            }
            permission={
              permission
            }
            unreadOnly={
              status === "unread"
            }
          />

          <NotificationPagination
            page={
              result.page
            }
            pageSize={
              result.pageSize
            }
            total={
              result.count
            }
            totalPages={
              result.totalPages
            }
            searchParams={
              params
            }
          />
        </section>
      </div>
    </div>
  );
}

function Stat({
  label,
  value,
  icon: Icon,
  tone,
}: {
  label: string;
  value: number;
  icon: typeof Bell;
  tone:
    | "indigo"
    | "rose"
    | "amber"
    | "emerald";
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
    <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm dark:border-slate-800 dark:bg-[#0b1d2b] sm:p-4">
      <div className="flex items-center gap-3">
        <div
          className={`grid size-10 shrink-0 place-items-center rounded-xl ${styles[tone]}`}
        >
          <Icon className="size-4" />
        </div>

        <div className="min-w-0">
          <p className="truncate text-[9px] text-slate-400">
            {label}
          </p>

          <p className="text-lg font-bold text-slate-900 dark:text-white">
            {value.toLocaleString(
              "en-IN",
            )}
          </p>
        </div>
      </div>
    </div>
  );
}
```

==================================================
NEW FILE: src/components/notifications/notification-detail-actions.tsx
==================================================

File: src/components/notifications/notification-detail-actions.tsx

```tsx
"use client";

import {
  Check,
  Trash2,
  Undo2,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useBillnivo } from "@/providers/billnivo-provider";
import {
  dismissNotificationAction,
  setNotificationReadAction,
} from "@/services/notifications/mutations";
import type { NotificationModulePermission } from "@/services/notifications/auth";

export function NotificationDetailActions({
  id,
  isRead,
  permission,
}: {
  id: string;
  isRead: boolean;
  permission: NotificationModulePermission;
}) {
  const router =
    useRouter();

  const { addToast } =
    useBillnivo();

  const [busy, setBusy] =
    useState(false);

  async function toggleRead() {
    if (busy) return;

    setBusy(true);

    try {
      const result =
        await setNotificationReadAction(
          id,
          !isRead,
        );

      addToast(
        result.message,
        result.ok
          ? "success"
          : "error",
      );

      if (result.ok) {
        router.refresh();
      }
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (
      !window.confirm(
        "Delete Notification?\n\nAre you sure you want to delete this notification?\n\nThis action cannot be undone.",
      )
    ) {
      return;
    }

    if (busy) return;

    setBusy(true);

    try {
      const result =
        await dismissNotificationAction(
          id,
        );

      addToast(
        result.message,
        result.ok
          ? "success"
          : "error",
      );

      if (result.ok) {
        router.push(
          "/notifications",
        );
        router.refresh();
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-2 min-[430px]:flex-row">
      {permission.canUpdate && (
        <button
          type="button"
          disabled={busy}
          onClick={() =>
            void toggleRead()
          }
          className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-indigo-600 to-violet-600 px-4 text-[10px] font-semibold text-white disabled:opacity-60"
        >
          {isRead ? (
            <Undo2 className="size-3.5" />
          ) : (
            <Check className="size-3.5" />
          )}

          {isRead
            ? "Mark as Unread"
            : "Mark as Read"}
        </button>
      )}

      {permission.canDelete && (
        <button
          type="button"
          disabled={busy}
          onClick={() =>
            void remove()
          }
          className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-rose-200 bg-white px-4 text-[10px] font-semibold text-rose-600 hover:bg-rose-50 disabled:opacity-60 dark:border-rose-500/30 dark:bg-slate-950 dark:text-rose-300 dark:hover:bg-rose-500/10"
        >
          <Trash2 className="size-3.5" />
          Delete
        </button>
      )}
    </div>
  );
}
```

==================================================
NEW FILE: src/app/notifications/[id]/page.tsx
==================================================

File: src/app/notifications/[id]/page.tsx

```tsx
import {
  ArrowLeft,
  Bell,
  CalendarDays,
  ExternalLink,
  GitBranch,
  Layers3,
} from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { NotificationDetailActions } from "@/components/notifications/notification-detail-actions";
import {
  CategoryBadge,
  PriorityBadge,
} from "@/components/notifications/notification-ui";
import {
  notificationActionLabel,
  notificationRelatedHref,
} from "@/lib/notifications/related-route";
import {
  getNotificationById,
  getNotificationPagePermission,
} from "@/services/notifications/queries";

export default async function NotificationDetailsPage({
  params,
}: {
  params: Promise<{
    id: string;
  }>;
}) {
  const { id } =
    await params;

  const [
    notification,
    permission,
  ] = await Promise.all([
    getNotificationById(id),
    getNotificationPagePermission(),
  ]);

  if (!notification) {
    notFound();
  }

  const relatedHref =
    notificationRelatedHref(
      notification,
    );

  return (
    <div className="min-w-0 p-3 sm:p-5">
      <div className="mx-auto max-w-3xl space-y-4">
        <Link
          href="/notifications"
          className="inline-flex h-9 items-center gap-2 rounded-lg text-[10px] font-semibold text-slate-500 hover:text-indigo-600 dark:text-slate-400 dark:hover:text-violet-300"
        >
          <ArrowLeft className="size-3.5" />
          Back to Notifications
        </Link>

        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-[#0b1d2b]">
          <div className="border-b border-slate-200 p-4 sm:p-5 dark:border-slate-800">
            <div className="flex flex-wrap items-center gap-2">
              <PriorityBadge
                priority={
                  notification.priority
                }
              />

              <CategoryBadge
                category={
                  notification.category
                }
              />

              <span
                className={`rounded-md px-2 py-1 text-[9px] font-semibold ${
                  notification.is_read
                    ? "bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-300"
                    : "bg-indigo-50 text-indigo-600 dark:bg-indigo-500/10 dark:text-violet-300"
                }`}
              >
                {notification.is_read
                  ? "Read"
                  : "Unread"}
              </span>
            </div>

            <h1 className="mt-4 text-xl font-bold text-slate-900 dark:text-white sm:text-2xl">
              {notification.title}
            </h1>

            <p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-slate-600 dark:text-slate-300">
              {notification.message}
            </p>
          </div>

          <div className="grid gap-3 p-4 sm:grid-cols-2 sm:p-5">
            <Detail
              icon={Layers3}
              label="Type"
              value={
                notification.category
              }
            />

            <Detail
              icon={GitBranch}
              label="Branch"
              value={
                notification.branch_name ??
                "All Branches"
              }
            />

            <Detail
              icon={Bell}
              label="Related Module"
              value={
                notification.related_module ??
                "Not linked"
              }
            />

            <Detail
              icon={CalendarDays}
              label="Created"
              value={new Intl.DateTimeFormat(
                "en-IN",
                {
                  dateStyle:
                    "medium",
                  timeStyle:
                    "short",
                },
              ).format(
                new Date(
                  notification.created_at,
                ),
              )}
            />

            {notification.related_record_id && (
              <Detail
                icon={Bell}
                label="Related Record ID"
                value={
                  notification.related_record_id
                }
              />
            )}

            {notification.read_at && (
              <Detail
                icon={CalendarDays}
                label="Read At"
                value={new Intl.DateTimeFormat(
                  "en-IN",
                  {
                    dateStyle:
                      "medium",
                    timeStyle:
                      "short",
                  },
                ).format(
                  new Date(
                    notification.read_at,
                  ),
                )}
              />
            )}
          </div>

          <div className="flex flex-col gap-3 border-t border-slate-200 p-4 min-[560px]:flex-row min-[560px]:items-center min-[560px]:justify-between dark:border-slate-800 sm:p-5">
            <NotificationDetailActions
              id={
                notification.id
              }
              isRead={
                notification.is_read
              }
              permission={
                permission
              }
            />

            {relatedHref && (
              <Link
                href={
                  relatedHref
                }
                className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-indigo-200 px-4 text-[10px] font-semibold text-indigo-600 hover:bg-indigo-50 dark:border-indigo-500/30 dark:text-violet-300 dark:hover:bg-indigo-500/10"
              >
                {notificationActionLabel(
                  notification,
                )}

                <ExternalLink className="size-3.5" />
              </Link>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}

function Detail({
  icon: Icon,
  label,
  value,
}: {
  icon: typeof Bell;
  label: string;
  value: string;
}) {
  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-950/50">
      <p className="flex items-center gap-2 text-[9px] font-medium uppercase tracking-wide text-slate-400">
        <Icon className="size-3.5" />
        {label}
      </p>

      <p className="mt-2 break-words text-[11px] font-semibold capitalize text-slate-800 dark:text-slate-100">
        {value}
      </p>
    </div>
  );
}
```

==================================================
NEW FILE: supabase/migrations/20260817_notification_management_runtime_fix.sql
==================================================

File: supabase/migrations/20260817_notification_management_runtime_fix.sql

```sql
-- ============================================================
-- BILLNIVO
-- Notification Management runtime repair
--
-- Purpose:
-- 1. Make personal notification preferences self-service.
-- 2. Keep notification CRUD permissions separate.
-- 3. Repair/recreate manual CRUD + bulk RPCs idempotently.
-- 4. Keep all operations scoped to auth.uid() / current shop_user.
--
-- Run AFTER:
--   20260814_notification_center.sql
--   20260814_notification_profile_unit_runtime_fix.sql
-- ============================================================

create extension if not exists pgcrypto;

-- ------------------------------------------------------------
-- Helper: current active shop user.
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

revoke all on function
  public.billnivo_current_shop_user_id()
from public;

grant execute on function
  public.billnivo_current_shop_user_id()
to authenticated;

-- ------------------------------------------------------------
-- Preferences:
-- return all categories even when no row was saved yet.
-- ------------------------------------------------------------

create or replace function public.billnivo_notification_preferences()
returns table (
  category text,
  in_app_enabled boolean
)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  with current_user_row as (
    select
      public.billnivo_current_shop_user_id()
        as shop_user_id
  ),
  categories(category) as (
    values
      ('inventory'::text),
      ('sales'::text),
      ('purchases'::text),
      ('payments'::text),
      ('expenses'::text),
      ('users'::text),
      ('branches'::text),
      ('system'::text)
  )
  select
    c.category,
    coalesce(
      np.in_app_enabled,
      true
    ) as in_app_enabled
  from categories c
  cross join current_user_row u
  left join public.notification_preferences np
    on np.shop_user_id = u.shop_user_id
   and np.category = c.category
  where u.shop_user_id is not null
  order by
    case c.category
      when 'inventory' then 1
      when 'sales' then 2
      when 'purchases' then 3
      when 'payments' then 4
      when 'expenses' then 5
      when 'users' then 6
      when 'branches' then 7
      when 'system' then 8
      else 99
    end;
$$;

revoke all on function
  public.billnivo_notification_preferences()
from public;

grant execute on function
  public.billnivo_notification_preferences()
to authenticated;

-- ------------------------------------------------------------
-- Preferences save:
-- SELF-SERVICE.
--
-- This RPC intentionally does NOT require notifications.can_update.
-- It can only upsert the CURRENT authenticated user's own rows.
-- ------------------------------------------------------------

create or replace function public.billnivo_save_notification_preferences(
  p_preferences jsonb
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_shop_user uuid :=
    public.billnivo_current_shop_user_id();

  v_shop uuid;
  v_item jsonb;
  v_category text;
  v_enabled boolean;
begin
  if v_shop_user is null then
    raise exception
      'Authentication required';
  end if;

  select su.shop_id
  into v_shop
  from public.shop_users su
  where su.id = v_shop_user
    and su.is_active = true
    and su.deleted_at is null;

  if v_shop is null then
    raise exception
      'Active shop membership not found';
  end if;

  for v_item in
    select value
    from jsonb_array_elements(
      coalesce(
        p_preferences,
        '[]'::jsonb
      )
    )
  loop
    v_category :=
      lower(
        btrim(
          coalesce(
            v_item->>'category',
            ''
          )
        )
      );

    v_enabled :=
      coalesce(
        (
          v_item->>'in_app_enabled'
        )::boolean,
        true
      );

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
      on conflict (
        shop_user_id,
        category
      )
      do update set
        shop_id =
          excluded.shop_id,
        in_app_enabled =
          excluded.in_app_enabled,
        updated_at =
          now();
    end if;
  end loop;
end;
$$;

revoke all on function
  public.billnivo_save_notification_preferences(jsonb)
from public;

grant execute on function
  public.billnivo_save_notification_preferences(jsonb)
to authenticated;

-- ------------------------------------------------------------
-- Notification action permission helper.
-- Owner/Admin = full.
-- Other roles use shop_user_permissions.notifications.
-- ------------------------------------------------------------

create or replace function public.billnivo_can_notification_action(
  p_action text
)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.shop_users su

    left join public.shop_user_permissions p
      on p.shop_user_id = su.id
     and p.permission_key =
       'notifications'

    where su.user_id = auth.uid()
      and su.is_active = true
      and su.deleted_at is null

      and (
        su.role in (
          'owner',
          'admin'
        )

        or (
          coalesce(
            p.enabled,
            false
          ) = true

          and case
            lower(
              coalesce(
                p_action,
                ''
              )
            )

            when 'view'
              then coalesce(
                p.can_view,
                false
              )

            when 'create'
              then coalesce(
                p.can_create,
                false
              )

            when 'update'
              then coalesce(
                p.can_update,
                false
              )

            when 'delete'
              then coalesce(
                p.can_delete,
                false
              )

            else false
          end
        )
      )
  );
$$;

revoke all on function
  public.billnivo_can_notification_action(text)
from public;

grant execute on function
  public.billnivo_can_notification_action(text)
to authenticated;

-- ------------------------------------------------------------
-- Manual Create:
-- current authenticated user only.
--
-- Business-generated notifications should still use trusted
-- business/database producer logic, not this UI RPC.
-- ------------------------------------------------------------

create or replace function public.billnivo_notification_manual_create(
  p_title text,
  p_message text,
  p_category text,
  p_priority text default 'normal',
  p_branch_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_actor public.shop_users%rowtype;
  v_id uuid;
begin
  if not public.billnivo_can_notification_action(
    'create'
  ) then
    raise exception
      'Permission denied';
  end if;

  select *
  into v_actor
  from public.shop_users su
  where su.user_id = auth.uid()
    and su.is_active = true
    and su.deleted_at is null
  order by su.created_at
  limit 1;

  if v_actor.id is null then
    raise exception
      'Active shop membership not found';
  end if;

  if nullif(
    btrim(
      coalesce(
        p_title,
        ''
      )
    ),
    ''
  ) is null then
    raise exception
      'Title is required';
  end if;

  if nullif(
    btrim(
      coalesce(
        p_message,
        ''
      )
    ),
    ''
  ) is null then
    raise exception
      'Description is required';
  end if;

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
    raise exception
      'Invalid notification type';
  end if;

  if p_priority not in (
    'low',
    'normal',
    'high',
    'critical'
  ) then
    raise exception
      'Invalid notification priority';
  end if;

  if p_branch_id is not null
     and not exists (
       select 1
       from public.branches b
       where b.id = p_branch_id
         and b.shop_id =
           v_actor.shop_id
         and b.is_active = true
     ) then
    raise exception
      'Invalid branch';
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
    metadata,
    is_read,
    created_at,
    updated_at
  )
  values (
    v_actor.shop_id,
    v_actor.id,
    p_branch_id,
    p_category,
    'manual',
    p_priority,
    btrim(p_title),
    btrim(p_message),
    jsonb_build_object(
      'source',
      'manual',
      'created_by_shop_user_id',
      v_actor.id
    ),
    false,
    now(),
    now()
  )
  returning id
  into v_id;

  return v_id;
end;
$$;

revoke all on function
  public.billnivo_notification_manual_create(
    text,
    text,
    text,
    text,
    uuid
  )
from public;

grant execute on function
  public.billnivo_notification_manual_create(
    text,
    text,
    text,
    text,
    uuid
  )
to authenticated;

-- ------------------------------------------------------------
-- Manual Update:
-- current authenticated user's notification only.
-- ------------------------------------------------------------

create or replace function public.billnivo_notification_manual_update(
  p_notification_id uuid,
  p_title text,
  p_message text,
  p_category text,
  p_priority text default 'normal',
  p_branch_id uuid default null
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_actor public.shop_users%rowtype;
begin
  if not public.billnivo_can_notification_action(
    'update'
  ) then
    raise exception
      'Permission denied';
  end if;

  select *
  into v_actor
  from public.shop_users su
  where su.user_id = auth.uid()
    and su.is_active = true
    and su.deleted_at is null
  order by su.created_at
  limit 1;

  if p_branch_id is not null
     and not exists (
       select 1
       from public.branches b
       where b.id = p_branch_id
         and b.shop_id =
           v_actor.shop_id
         and b.is_active = true
     ) then
    raise exception
      'Invalid branch';
  end if;

  update public.notifications
  set
    title =
      btrim(p_title),
    message =
      btrim(p_message),
    category =
      p_category,
    priority =
      p_priority,
    branch_id =
      p_branch_id,
    updated_at =
      now()
  where id =
      p_notification_id
    and shop_id =
      v_actor.shop_id
    and shop_user_id =
      v_actor.id
    and dismissed_at is null;

  if not found then
    raise exception
      'Notification not found';
  end if;
end;
$$;

revoke all on function
  public.billnivo_notification_manual_update(
    uuid,
    text,
    text,
    text,
    text,
    uuid
  )
from public;

grant execute on function
  public.billnivo_notification_manual_update(
    uuid,
    text,
    text,
    text,
    text,
    uuid
  )
to authenticated;

-- ------------------------------------------------------------
-- Bulk Read / Unread.
-- ------------------------------------------------------------

create or replace function public.billnivo_notification_bulk_read(
  p_notification_ids uuid[],
  p_is_read boolean
)
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_shop_user uuid :=
    public.billnivo_current_shop_user_id();

  v_count integer;
begin
  if not public.billnivo_can_notification_action(
    'update'
  ) then
    raise exception
      'Permission denied';
  end if;

  if v_shop_user is null then
    raise exception
      'Authentication required';
  end if;

  update public.notifications
  set
    is_read =
      p_is_read,
    read_at =
      case
        when p_is_read
          then now()
        else null
      end,
    updated_at =
      now()
  where shop_user_id =
      v_shop_user
    and id = any(
      coalesce(
        p_notification_ids,
        array[]::uuid[]
      )
    )
    and dismissed_at is null;

  get diagnostics
    v_count =
      row_count;

  return v_count;
end;
$$;

revoke all on function
  public.billnivo_notification_bulk_read(
    uuid[],
    boolean
  )
from public;

grant execute on function
  public.billnivo_notification_bulk_read(
    uuid[],
    boolean
  )
to authenticated;

-- ------------------------------------------------------------
-- Bulk Delete.
-- ------------------------------------------------------------

create or replace function public.billnivo_notification_bulk_delete(
  p_notification_ids uuid[]
)
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_shop_user uuid :=
    public.billnivo_current_shop_user_id();

  v_count integer;
begin
  if not public.billnivo_can_notification_action(
    'delete'
  ) then
    raise exception
      'Permission denied';
  end if;

  if v_shop_user is null then
    raise exception
      'Authentication required';
  end if;

  delete from public.notifications
  where shop_user_id =
      v_shop_user
    and id = any(
      coalesce(
        p_notification_ids,
        array[]::uuid[]
      )
    );

  get diagnostics
    v_count =
      row_count;

  return v_count;
end;
$$;

revoke all on function
  public.billnivo_notification_bulk_delete(
    uuid[]
  )
from public;

grant execute on function
  public.billnivo_notification_bulk_delete(
    uuid[]
  )
to authenticated;

-- ------------------------------------------------------------
-- Delete All.
-- ------------------------------------------------------------

create or replace function public.billnivo_notification_delete_all()
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_shop_user uuid :=
    public.billnivo_current_shop_user_id();

  v_count integer;
begin
  if not public.billnivo_can_notification_action(
    'delete'
  ) then
    raise exception
      'Permission denied';
  end if;

  if v_shop_user is null then
    raise exception
      'Authentication required';
  end if;

  delete from public.notifications
  where shop_user_id =
    v_shop_user;

  get diagnostics
    v_count =
      row_count;

  return v_count;
end;
$$;

revoke all on function
  public.billnivo_notification_delete_all()
from public;

grant execute on function
  public.billnivo_notification_delete_all()
to authenticated;

-- ------------------------------------------------------------
-- RLS:
-- notification row access remains current-user only.
-- Preferences remain current-user only.
-- ------------------------------------------------------------

alter table public.notifications
  enable row level security;

alter table public.notification_preferences
  enable row level security;

drop policy if exists
  notifications_select_own
on public.notifications;

create policy
  notifications_select_own
on public.notifications
for select
to authenticated
using (
  shop_user_id =
    public.billnivo_current_shop_user_id()
);

drop policy if exists
  notifications_update_own
on public.notifications;

create policy
  notifications_update_own
on public.notifications
for update
to authenticated
using (
  shop_user_id =
    public.billnivo_current_shop_user_id()
)
with check (
  shop_user_id =
    public.billnivo_current_shop_user_id()
);

drop policy if exists
  notification_preferences_select_own
on public.notification_preferences;

create policy
  notification_preferences_select_own
on public.notification_preferences
for select
to authenticated
using (
  shop_user_id =
    public.billnivo_current_shop_user_id()
);

drop policy if exists
  notification_preferences_insert_own
on public.notification_preferences;

create policy
  notification_preferences_insert_own
on public.notification_preferences
for insert
to authenticated
with check (
  shop_user_id =
    public.billnivo_current_shop_user_id()
);

drop policy if exists
  notification_preferences_update_own
on public.notification_preferences;

create policy
  notification_preferences_update_own
on public.notification_preferences
for update
to authenticated
using (
  shop_user_id =
    public.billnivo_current_shop_user_id()
)
with check (
  shop_user_id =
    public.billnivo_current_shop_user_id()
);

notify pgrst, 'reload schema';
```

# Apply / verification order

1. Run the new SQL migration:

```text
supabase/migrations/20260817_notification_management_runtime_fix.sql
```

2. Generate/update the files from this Markdown.

3. Run:

```powershell
npm run build
```

4. Restart:

```powershell
npm run dev
```

# What to verify

## Dark theme

Open:

```text
/notifications
```

Switch Billnivo to Dark theme.

Verify:

- summary cards are dark
- list card is dark
- tabs remain readable
- notification row text is readable
- action menu is dark
- Header Notification dropdown is dark
- Notification Preferences drawer is dark
- footer in Preferences remains dark
- all inputs/selects remain readable
- no white/light-only panel is visible

## Notification Settings button

For any user with:

```text
notifications.enabled = true
notifications.can_view = true
```

the Settings button must appear.

The user does **not** need:

```text
notifications.can_update = true
```

just to edit their personal In-App preferences.

Toggle one category OFF, click:

```text
Save Preferences
```

Expected toast:

```text
Notification preferences updated successfully.
```

Refresh the page and reopen Settings.

The OFF value must remain OFF.

## Create / Update / Delete

Create is shown only when:

```text
can_create = true
```

Edit is shown only when:

```text
can_update = true
```

Delete / bulk delete is shown only when:

```text
can_delete = true
```

Server actions and RPCs also enforce the same rules.

## Bulk actions

Select one or multiple rows.

Verify:

- Mark Read
- Mark Unread
- Delete Selected
- Delete All

All should refresh:

- list
- summary totals
- Header unread badge

## Mobile

Test at:

```text
320px
375px
390px
430px
768px
```

Verify:

- no horizontal overflow
- Preferences uses full available mobile width
- no large unused white space
- form footer is visible
- Create/Edit form is scrollable
- actions stack safely on small widths
- Notification detail page is single column
