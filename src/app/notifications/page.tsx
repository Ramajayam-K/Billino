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
