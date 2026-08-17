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
