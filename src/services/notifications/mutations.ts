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
