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
