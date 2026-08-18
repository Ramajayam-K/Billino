"use client";

import {
  Check,
  Trash2,
  Undo2,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useBillnivo } from "@/providers/billnivo-provider";
import { useConfirm } from "@/components/ui/confirm-provider";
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

  const confirm = useConfirm();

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
    const accepted = await confirm({
      title: "Delete Notification?",
      description: "Are you sure you want to delete this notification? This action cannot be undone.",
      confirmLabel: "Delete",
      tone: "danger",
    });

    if (!accepted) return;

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
