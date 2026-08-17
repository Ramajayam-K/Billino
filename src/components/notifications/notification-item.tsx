"use client";

import { Check, ExternalLink, MoreVertical, Pencil, Trash2, Undo2 } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useBillnivo } from "@/providers/billnivo-provider";
import { useConfirm } from "@/components/ui/confirm-provider";
import {
  FloatingActionMenu,
  floatingMenuDangerClass,
  floatingMenuItemClass,
} from "@/components/ui/floating-action-menu";
import { CategoryBadge, NotificationCategoryIcon, PriorityBadge, relativeTime } from "@/components/notifications/notification-ui";
import { dismissNotificationAction, setNotificationReadAction } from "@/services/notifications/mutations";
import { notificationActionLabel, notificationRelatedHref } from "@/lib/notifications/related-route";
import type { NotificationRecord } from "@/types/notification";

export function NotificationItem({
  notification,
  compact = false,
  canUpdate = true,
  canDelete = true,
  onEdit,
  onDelete,
}: {
  notification: NotificationRecord;
  compact?: boolean;
  canUpdate?: boolean;
  canDelete?: boolean;
  onEdit?: () => void;
  onDelete?: () => void;
}) {
  const router = useRouter();
  const { addToast } = useBillnivo();
  const confirm = useConfirm();
  const [menuOpen, setMenuOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const href = notificationRelatedHref(notification);

  async function setRead(isRead: boolean) {
    if (busy) return;
    setBusy(true);
    try {
      const result = await setNotificationReadAction(notification.id, isRead);
      addToast(result.message, result.ok ? "success" : "error");
      if (result.ok) router.refresh();
    } finally {
      setBusy(false);
    }
  }

  async function dismiss() {
    if (onDelete) {
      onDelete();
      return;
    }

    const accepted = await confirm({
      title: "Delete Notification?",
      description: "Are you sure you want to delete this notification? This action cannot be undone.",
      confirmLabel: "Delete",
      tone: "danger",
    });

    if (!accepted) return;

    setBusy(true);
    try {
      const result = await dismissNotificationAction(notification.id);
      addToast(result.message, result.ok ? "success" : "error");
      if (result.ok) router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <article className={`relative flex min-w-0 gap-3 border-b border-slate-100 px-3 py-3 last:border-0 sm:px-4 dark:border-slate-800 ${notification.is_read ? "bg-white dark:bg-[#0b1d2b]" : "bg-indigo-50/40 dark:bg-indigo-500/[0.045]"}`}>
      {!notification.is_read && <span className="absolute left-1 top-1/2 size-1.5 -translate-y-1/2 rounded-full bg-indigo-500" />}
      <NotificationCategoryIcon category={notification.category} />

      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0 flex-1">
            <h3 className="break-words text-[11px] font-semibold text-slate-900 dark:text-slate-100">{notification.title}</h3>
            <p className="mt-1 line-clamp-2 text-[10px] leading-4 text-slate-500 dark:text-slate-400">{notification.message}</p>
          </div>

          <div className="flex shrink-0 items-center justify-end gap-2 self-end sm:self-start">
            <span className="whitespace-nowrap text-[9px] text-slate-400">{relativeTime(notification.created_at)}</span>

            {!compact && (
              <FloatingActionMenu
                open={menuOpen}
                onOpenChange={setMenuOpen}
                width={184}
                trigger={
                  <button type="button" disabled={busy} onClick={() => setMenuOpen((value) => !value)} className="grid size-8 place-items-center rounded-lg text-slate-400 hover:bg-slate-100 disabled:opacity-50 dark:hover:bg-slate-800" aria-label="Notification actions">
                    <MoreVertical className="size-4" />
                  </button>
                }
              >
                {canUpdate && (
                  <button type="button" onClick={() => { setMenuOpen(false); void setRead(!notification.is_read); }} className={floatingMenuItemClass}>
                    {notification.is_read ? <Undo2 className="size-3.5" /> : <Check className="size-3.5" />}
                    {notification.is_read ? "Mark as unread" : "Mark as read"}
                  </button>
                )}

                {canUpdate && onEdit && (
                  <button type="button" onClick={() => { setMenuOpen(false); onEdit(); }} className={floatingMenuItemClass}>
                    <Pencil className="size-3.5" />Edit notification
                  </button>
                )}

                {canDelete && (
                  <button type="button" onClick={() => { setMenuOpen(false); void dismiss(); }} className={floatingMenuDangerClass}>
                    <Trash2 className="size-3.5" />Delete
                  </button>
                )}
              </FloatingActionMenu>
            )}
          </div>
        </div>

        {!compact && notification.branch_name && <p className="mt-1 text-[9px] text-slate-400">Branch: {notification.branch_name}</p>}

        <div className="mt-2 flex flex-wrap items-center gap-2">
          <CategoryBadge category={notification.category} />
          <PriorityBadge priority={notification.priority} />
          {href && (
            <Link href={href} onClick={() => { if (!notification.is_read && canUpdate) void setRead(true); }} className="inline-flex h-7 items-center gap-1.5 rounded-md border border-indigo-200 px-2.5 text-[9px] font-semibold text-indigo-600 hover:bg-indigo-50 dark:border-indigo-500/30 dark:text-violet-300 dark:hover:bg-indigo-500/10">
              {notificationActionLabel(notification)}<ExternalLink className="size-3" />
            </Link>
          )}
        </div>
      </div>
    </article>
  );
}
