"use client";

import {
  Menu,
  Moon,
  Search,
  Sun,
} from "lucide-react";
import {
  useEffect,
  useState,
} from "react";
import { HeaderBranchSelector } from "@/components/layout/header-branch-selector";
import { NotificationBell } from "@/components/notifications/notification-bell";
import { HeaderProfileMenu } from "@/components/profile/header-profile-menu";

type ThemePreference =
  | "light"
  | "dark"
  | "system";

function resolvedDark(
  preference: ThemePreference,
) {
  if (preference === "system") {
    return window.matchMedia(
      "(prefers-color-scheme: dark)",
    ).matches;
  }

  return preference === "dark";
}

export function Header({
  onOpenSidebar,
}: {
  onOpenSidebar: () => void;
}) {
  const [dark, setDark] = useState(false);

  useEffect(() => {
    const stored =
      localStorage.getItem("billnivo-theme");

    const preference: ThemePreference =
      stored === "light" ||
      stored === "dark" ||
      stored === "system"
        ? stored
        : "system";

    const sync = () => {
      const enabled =
        resolvedDark(preference);

      document.documentElement.classList.toggle(
        "dark",
        enabled,
      );

      setDark(enabled);
    };

    sync();

    if (preference !== "system") return;

    const media = window.matchMedia(
      "(prefers-color-scheme: dark)",
    );

    media.addEventListener("change", sync);

    return () =>
      media.removeEventListener("change", sync);
  }, []);

  function toggleTheme() {
    const next: ThemePreference =
      dark ? "light" : "dark";

    localStorage.setItem(
      "billnivo-theme",
      next,
    );

    document.documentElement.classList.toggle(
      "dark",
      next === "dark",
    );

    setDark(next === "dark");
  }

  return (
    <header className="fixed left-0 right-0 top-0 z-30 flex h-14 items-center border-b border-slate-200 bg-white/95 px-2 text-slate-900 backdrop-blur sm:px-4 dark:border-slate-800 dark:bg-[#071521]/95 dark:text-slate-100 lg:left-[142px]">
      <button
        type="button"
        onClick={onOpenSidebar}
        className="mr-2 grid size-9 shrink-0 place-items-center rounded-md border border-slate-200 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800 lg:hidden"
        aria-label="Open navigation"
      >
        <Menu className="size-4" />
      </button>

      <div className="relative hidden w-[330px] xl:block">
        <Search className="absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-slate-400" />

        <input
          data-global-search
          placeholder="Search transactions, products, customers..."
          className="h-8 w-full rounded-md border border-slate-200 bg-slate-50 pl-9 pr-16 text-[11px] text-slate-800 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
        />

        <span className="absolute right-2 top-1/2 -translate-y-1/2 rounded bg-white px-1.5 py-0.5 text-[8px] text-slate-400 shadow-sm dark:bg-slate-800">
          Ctrl/Cmd + K
        </span>
      </div>

      <div className="ml-auto flex min-w-0 items-center gap-1.5 sm:gap-2">
        <HeaderBranchSelector />

        <NotificationBell />

        <button
          type="button"
          onClick={toggleTheme}
          className="grid size-8 shrink-0 place-items-center rounded-md border border-slate-200 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
          aria-label="Toggle theme"
        >
          {dark ? (
            <Sun className="size-4 text-amber-400" />
          ) : (
            <Moon className="size-4 text-slate-600" />
          )}
        </button>

        <div className="border-l border-slate-200 pl-1.5 dark:border-slate-800">
          <HeaderProfileMenu />
        </div>
      </div>
    </header>
  );
}
