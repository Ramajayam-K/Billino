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
