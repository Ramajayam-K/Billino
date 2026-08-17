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
