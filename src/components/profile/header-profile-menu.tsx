"use client";

import {
  Bell,
  ChevronDown,
  Keyboard,
  LogOut,
  UserRound,
} from "lucide-react";
import Link from "next/link";
import {
  useEffect,
  useRef,
  useState,
} from "react";
import { useAuthIdentity } from "@/components/auth/auth-provider";
import { initials } from "@/lib/utils";
import { logoutAction } from "@/services/auth/actions";

function roleLabel(role?: string | null) {
  if (!role) return "";
  if (role === "inventory") return "Inventory Staff";
  return role.charAt(0).toUpperCase() + role.slice(1);
}

export function HeaderProfileMenu() {
  const identity = useAuthIdentity();
  const ref = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);

  const name = identity?.fullName ?? "Account";
  const role = roleLabel(identity?.role);
  const email = identity?.email ?? "";

  useEffect(() => {
    const close = (event: MouseEvent) => {
      if (
        ref.current &&
        !ref.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    };

    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };

    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", escape);

    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", escape);
    };
  }, []);

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        className="flex min-w-0 items-center gap-2 rounded-lg px-1.5 py-1 text-slate-800 hover:bg-slate-100 dark:text-slate-100 dark:hover:bg-slate-800"
        aria-expanded={open}
        aria-label="User profile menu"
      >
        <div className="grid size-8 shrink-0 place-items-center rounded-full bg-slate-200 text-[10px] font-bold text-slate-700 dark:bg-slate-700 dark:text-white">
          {initials(name)}
        </div>

        <div className="hidden min-w-0 text-left sm:block">
          <p className="max-w-28 truncate text-[10px] font-semibold text-slate-800 dark:text-slate-100">
            {name}
          </p>
          <p className="text-[9px] text-slate-500 dark:text-slate-400">
            {role}
          </p>
        </div>

        <ChevronDown
          className={`hidden size-3 shrink-0 text-slate-500 transition sm:block dark:text-slate-400 ${
            open ? "rotate-180" : ""
          }`}
        />
      </button>

      {open && (
        <>
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="fixed inset-0 z-40 bg-slate-950/10 backdrop-blur-[1px] sm:bg-transparent sm:backdrop-blur-none dark:bg-black/20"
            aria-label="Close profile menu"
          />

          <div className="fixed left-3 right-3 top-[4.1rem] z-50 overflow-hidden rounded-2xl border border-slate-200 bg-white text-slate-900 shadow-2xl sm:absolute sm:left-auto sm:right-0 sm:top-[calc(100%+8px)] sm:w-72 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100">
            <div className="flex items-center gap-3 border-b border-slate-100 bg-white p-4 dark:border-slate-800 dark:bg-slate-950">
              <div className="grid size-11 shrink-0 place-items-center rounded-full bg-gradient-to-br from-indigo-600 to-violet-600 text-xs font-bold text-white">
                {initials(name)}
              </div>

              <div className="min-w-0">
                <p className="truncate text-xs font-semibold text-slate-900 dark:text-white">
                  {name}
                </p>

                <p className="mt-0.5 text-[9px] font-medium text-indigo-600 dark:text-violet-300">
                  {role}
                </p>

                <p className="mt-1 truncate text-[9px] text-slate-500 dark:text-slate-400">
                  {email}
                </p>
              </div>
            </div>

            <div className="bg-white p-2 dark:bg-slate-950">
              <Link
                href="/profile"
                onClick={() => setOpen(false)}
                className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-[10px] font-medium text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-900"
              >
                <UserRound className="size-4 text-slate-400" />
                My Profile
              </Link>

              <Link
                href="/notifications"
                onClick={() => setOpen(false)}
                className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-[10px] font-medium text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-900"
              >
                <Bell className="size-4 text-slate-400" />
                Notification Settings
              </Link>

              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  window.dispatchEvent(new Event("billnivo:open-shortcuts"));
                }}
                className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-[10px] font-medium text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-900"
              >
                <Keyboard className="size-4 text-slate-400" />
                <span className="flex-1">Keyboard Shortcuts</span>
                <kbd className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[8px] text-slate-400 dark:border-slate-700 dark:bg-slate-900">Ctrl + Shift + /</kbd>
              </button>
            </div>

            <div className="border-t border-slate-100 bg-white p-2 dark:border-slate-800 dark:bg-slate-950">
              <form action={logoutAction}>
                <button
                  type="submit"
                  className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-[10px] font-medium text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-500/10"
                >
                  <LogOut className="size-4" />
                  Sign Out
                </button>
              </form>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
