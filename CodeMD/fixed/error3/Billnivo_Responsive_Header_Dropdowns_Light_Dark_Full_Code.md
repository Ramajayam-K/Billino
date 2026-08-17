# Billnivo — Responsive Header Dropdown UI Fix

## Project findings

The current header dropdown logic works, but the dropdown panels use fixed desktop widths (`w-72`, `w-64`) and `absolute right-0` positioning. On narrow devices such as iPhone SE, the panels become wider than the available header area and overlap/crop the page. The fix below keeps the existing Billnivo visual style while making the header, branch selector, profile menu, light/dark theme, and dropdown positioning responsive across mobile, tablet, laptop, and desktop.

## FILES TO CREATE / UPDATE

- UPDATE FILE: `src/components/layout/header.tsx`
- UPDATE FILE: `src/components/layout/app-shell.tsx`

## Complete code

==================================================
UPDATE FILE: src/components/layout/header.tsx
==================================================

File: src/components/layout/header.tsx

```tsx
"use client";

import {
  Bell,
  Building2,
  Check,
  ChevronDown,
  GitBranch,
  LogOut,
  Menu,
  Moon,
  Search,
  Settings2,
  Store,
  Sun,
  UserRound,
  Users,
  X,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useAuthIdentity } from "@/components/auth/auth-provider";
import { createClient } from "@/lib/supabase/client";
import { initials } from "@/lib/utils";
import { logoutAction } from "@/services/auth/actions";

interface HeaderBranch {
  id: string;
  name: string;
  code: string | null;
  isMain: boolean;
}

function roleLabel(role?: string | null) {
  if (!role) return "";
  if (role === "inventory") return "Inventory Staff";
  return role.charAt(0).toUpperCase() + role.slice(1);
}

function asBranch(
  value: unknown,
): { id?: string; name?: string } | null {
  if (!value) return null;

  if (Array.isArray(value)) {
    return (value[0] ?? null) as {
      id?: string;
      name?: string;
    } | null;
  }

  return value as {
    id?: string;
    name?: string;
  };
}

function HeaderOverlay({
  onClick,
}: {
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-label="Close menu"
      onClick={onClick}
      className="fixed inset-0 z-40 bg-slate-950/10 backdrop-blur-[1px] sm:hidden dark:bg-black/20"
    />
  );
}

export function Header({
  onOpenSidebar,
}: {
  onOpenSidebar: () => void;
}) {
  const identity = useAuthIdentity();
  const router = useRouter();

  const [dark, setDark] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [branchOpen, setBranchOpen] = useState(false);
  const [branches, setBranches] = useState<HeaderBranch[]>([]);
  const [branchLoading, setBranchLoading] = useState(false);
  const [selectedBranchId, setSelectedBranchId] = useState<
    string | null
  >(null);

  const profileRef = useRef<HTMLDivElement>(null);
  const branchRef = useRef<HTMLDivElement>(null);

  const name = identity?.fullName ?? "Account";
  const role = roleLabel(identity?.role);

  const selectedBranch = useMemo(
    () =>
      branches.find(
        (branch) => branch.id === selectedBranchId,
      ) ?? null,
    [branches, selectedBranchId],
  );

  const branchLabel =
    selectedBranch?.name ??
    identity?.branchName ??
    "Main Branch";

  useEffect(() => {
    const saved = localStorage.getItem("billnivo-theme");
    const prefersDark = window.matchMedia(
      "(prefers-color-scheme: dark)",
    ).matches;

    const enabled =
      saved === "dark" || (!saved && prefersDark);

    document.documentElement.classList.toggle(
      "dark",
      enabled,
    );
    setDark(enabled);
  }, []);

  useEffect(() => {
    const close = (event: MouseEvent) => {
      const target = event.target as Node;

      if (
        profileRef.current &&
        !profileRef.current.contains(target)
      ) {
        setProfileOpen(false);
      }

      if (
        branchRef.current &&
        !branchRef.current.contains(target)
      ) {
        setBranchOpen(false);
      }
    };

    document.addEventListener("mousedown", close);

    return () =>
      document.removeEventListener("mousedown", close);
  }, []);

  useEffect(() => {
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setProfileOpen(false);
      setBranchOpen(false);
    };

    document.addEventListener("keydown", closeOnEscape);

    return () =>
      document.removeEventListener(
        "keydown",
        closeOnEscape,
      );
  }, []);

  useEffect(() => {
    const media = window.matchMedia("(min-width: 640px)");

    const closeMobileMenus = () => {
      if (media.matches) {
        setProfileOpen(false);
        setBranchOpen(false);
      }
    };

    media.addEventListener("change", closeMobileMenus);

    return () =>
      media.removeEventListener(
        "change",
        closeMobileMenus,
      );
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function loadBranches() {
      setBranchLoading(true);

      try {
        const supabase = createClient();

        const { data: auth } =
          await supabase.auth.getUser();

        if (!auth.user) return;

        const { data: membership } = await supabase
          .from("shop_users")
          .select(
            "shop_id,branch_id,role,branches!shop_users_branch_id_fkey(id,name)",
          )
          .eq("user_id", auth.user.id)
          .eq("is_active", true)
          .limit(1)
          .maybeSingle();

        if (!membership || cancelled) return;

        const assigned = asBranch(
          membership.branches,
        );

        const normalizedRole = String(
          membership.role ?? "",
        ).toLowerCase();

        const canChooseAcrossShop =
          normalizedRole === "owner" ||
          normalizedRole === "admin";

        let available: HeaderBranch[] = [];

        if (canChooseAcrossShop) {
          const { data } = await supabase
            .from("branches")
            .select("id,name,code,is_main")
            .eq("shop_id", membership.shop_id)
            .eq("is_active", true)
            .order("is_main", {
              ascending: false,
            })
            .order("name", {
              ascending: true,
            });

          available = (data ?? []).map(
            (branch) => ({
              id: branch.id,
              name: branch.name,
              code: branch.code ?? null,
              isMain: Boolean(branch.is_main),
            }),
          );
        } else if (
          membership.branch_id &&
          assigned?.id
        ) {
          available = [
            {
              id: assigned.id,
              name:
                assigned.name ??
                identity?.branchName ??
                "Assigned Branch",
              code: null,
              isMain: false,
            },
          ];
        }

        if (cancelled) return;

        setBranches(available);

        const saved = localStorage.getItem(
          "billnivo-active-branch",
        );

        const validSaved =
          saved &&
          available.some(
            (branch) => branch.id === saved,
          )
            ? saved
            : null;

        const assignedId =
          membership.branch_id &&
          available.some(
            (branch) =>
              branch.id === membership.branch_id,
          )
            ? membership.branch_id
            : null;

        const mainId =
          available.find(
            (branch) => branch.isMain,
          )?.id ??
          available[0]?.id ??
          null;

        const nextId =
          validSaved ?? assignedId ?? mainId;

        setSelectedBranchId(nextId);

        if (nextId) {
          localStorage.setItem(
            "billnivo-active-branch",
            nextId,
          );

          document.cookie =
            `billnivo-active-branch=${encodeURIComponent(nextId)}; ` +
            "path=/; max-age=2592000; samesite=lax";
        }
      } finally {
        if (!cancelled) {
          setBranchLoading(false);
        }
      }
    }

    void loadBranches();

    return () => {
      cancelled = true;
    };
  }, [identity?.branchName]);

  function toggleTheme() {
    const next = !dark;

    setDark(next);

    document.documentElement.classList.toggle(
      "dark",
      next,
    );

    localStorage.setItem(
      "billnivo-theme",
      next ? "dark" : "light",
    );
  }

  function chooseBranch(branch: HeaderBranch) {
    setSelectedBranchId(branch.id);

    localStorage.setItem(
      "billnivo-active-branch",
      branch.id,
    );

    document.cookie =
      `billnivo-active-branch=${encodeURIComponent(branch.id)}; ` +
      "path=/; max-age=2592000; samesite=lax";

    setBranchOpen(false);

    window.dispatchEvent(
      new CustomEvent("billnivo:branch-change", {
        detail: {
          branchId: branch.id,
        },
      }),
    );

    router.refresh();
  }

  async function logout() {
    setProfileOpen(false);

    await logoutAction();

    router.replace("/login");
    router.refresh();
  }

  function closeMenus() {
    setBranchOpen(false);
    setProfileOpen(false);
  }

  return (
    <>
      {(branchOpen || profileOpen) && (
        <HeaderOverlay onClick={closeMenus} />
      )}

      <header
        className="
          fixed inset-x-0 top-0 z-50
          h-14 border-b border-slate-200
          bg-white/95 backdrop-blur-xl
          dark:border-slate-800 dark:bg-[#071521]/95
          lg:left-[142px]
        "
      >
        <div className="flex h-full min-w-0 items-center gap-1.5 px-2 sm:gap-2 sm:px-4">
          <button
            type="button"
            onClick={onOpenSidebar}
            className="
              grid size-9 shrink-0 place-items-center
              rounded-lg border border-slate-200
              bg-white text-slate-600
              transition hover:bg-slate-50
              lg:hidden
              dark:border-slate-700 dark:bg-slate-900
              dark:text-slate-300 dark:hover:bg-slate-800
            "
            aria-label="Open navigation"
          >
            <Menu className="size-4" />
          </button>

          <div className="relative hidden w-[330px] max-w-[36vw] xl:block">
            <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />

            <input
              placeholder="Search transactions, products, customers..."
              className="
                h-9 w-full rounded-lg border
                border-slate-200 bg-slate-50/60
                pl-9 pr-14 text-xs outline-none
                transition
                placeholder:text-slate-400
                focus:border-indigo-400
                focus:bg-white
                focus:ring-2 focus:ring-indigo-500/10
                dark:border-slate-700
                dark:bg-slate-900/60
                dark:text-slate-100
                dark:focus:bg-slate-900
              "
            />

            <kbd className="absolute right-2 top-1/2 -translate-y-1/2 rounded border border-slate-200 bg-white px-1.5 py-0.5 text-[9px] text-slate-400 dark:border-slate-700 dark:bg-slate-900">
              Ctrl + K
            </kbd>
          </div>

          <div className="ml-auto flex min-w-0 items-center gap-1.5 sm:gap-2">
            <div
              ref={branchRef}
              className="relative min-w-0"
            >
              <button
                type="button"
                onClick={() => {
                  setBranchOpen(
                    (open) => !open,
                  );
                  setProfileOpen(false);
                }}
                className="
                  flex h-9 min-w-0 items-center gap-1.5
                  rounded-lg border border-slate-200
                  bg-white px-2 text-[11px] font-medium
                  text-slate-700 transition
                  hover:border-indigo-200
                  hover:bg-indigo-50/50
                  sm:max-w-[210px] sm:gap-2 sm:px-3 sm:text-xs
                  dark:border-slate-700
                  dark:bg-slate-900
                  dark:text-slate-200
                  dark:hover:bg-indigo-500/10
                "
                aria-expanded={branchOpen}
                aria-haspopup="menu"
              >
                <Store className="size-4 shrink-0" />

                <span className="max-w-[96px] truncate sm:max-w-[150px]">
                  {branchLabel}
                </span>

                <ChevronDown
                  className={`size-3.5 shrink-0 transition-transform ${
                    branchOpen
                      ? "rotate-180"
                      : ""
                  }`}
                />
              </button>

              {branchOpen && (
                <div
                  role="menu"
                  className="
                    fixed left-3 right-3 top-[4.1rem] z-50
                    max-h-[calc(100dvh-5rem)]
                    overflow-hidden rounded-2xl
                    border border-slate-200
                    bg-white
                    shadow-[0_24px_70px_-28px_rgba(15,23,42,.35)]
                    sm:absolute sm:left-auto sm:right-0
                    sm:top-[calc(100%+8px)]
                    sm:w-80 sm:max-h-[min(480px,calc(100vh-5rem))]
                    dark:border-slate-700
                    dark:bg-[#0d2030]
                    dark:shadow-black/30
                  "
                >
                  <div className="flex items-start gap-3 border-b border-slate-100 px-4 py-3.5 dark:border-slate-800">
                    <div className="grid size-9 shrink-0 place-items-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-500/10 dark:text-violet-300">
                      <Store className="size-4" />
                    </div>

                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold text-slate-900 dark:text-white">
                        Switch branch
                      </p>

                      <p className="mt-0.5 text-[10px] leading-4 text-slate-500 dark:text-slate-400">
                        Choose the business location you want
                        to work with.
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        setBranchOpen(false)
                      }
                      className="grid size-8 shrink-0 place-items-center rounded-lg text-slate-400 hover:bg-slate-100 sm:hidden dark:hover:bg-slate-800"
                      aria-label="Close branch menu"
                    >
                      <X className="size-4" />
                    </button>
                  </div>

                  <div className="max-h-[calc(100dvh-12rem)] overflow-y-auto p-2 sm:max-h-72">
                    {branchLoading && (
                      <div className="flex items-center justify-center px-3 py-8">
                        <span className="text-[11px] text-slate-400">
                          Loading branches...
                        </span>
                      </div>
                    )}

                    {!branchLoading &&
                      branches.length === 0 && (
                        <div className="rounded-xl border border-dashed border-slate-200 px-4 py-7 text-center dark:border-slate-700">
                          <GitBranch className="mx-auto size-5 text-slate-300 dark:text-slate-600" />

                          <p className="mt-2 text-[11px] font-medium text-slate-600 dark:text-slate-300">
                            No branches available
                          </p>

                          <p className="mt-1 text-[10px] text-slate-400">
                            No active branch is available
                            for this account.
                          </p>
                        </div>
                      )}

                    {branches.map((branch) => {
                      const selected =
                        branch.id ===
                        selectedBranchId;

                      return (
                        <button
                          key={branch.id}
                          type="button"
                          role="menuitem"
                          onClick={() =>
                            chooseBranch(branch)
                          }
                          className={`
                            flex w-full items-center gap-3
                            rounded-xl px-3 py-2.5 text-left
                            transition
                            ${
                              selected
                                ? "bg-indigo-50 text-indigo-700 dark:bg-indigo-500/10 dark:text-violet-200"
                                : "text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800/80"
                            }
                          `}
                        >
                          <div
                            className={`
                              grid size-9 shrink-0 place-items-center
                              rounded-xl
                              ${
                                selected
                                  ? "bg-indigo-100 text-indigo-600 dark:bg-indigo-500/20 dark:text-violet-300"
                                  : "bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400"
                              }
                            `}
                          >
                            <GitBranch className="size-4" />
                          </div>

                          <div className="min-w-0 flex-1">
                            <div className="flex min-w-0 items-center gap-2">
                              <span className="truncate text-[11px] font-semibold">
                                {branch.name}
                              </span>

                              {branch.isMain && (
                                <span className="shrink-0 rounded-md bg-violet-100 px-1.5 py-0.5 text-[8px] font-semibold text-violet-600 dark:bg-violet-500/15 dark:text-violet-300">
                                  Main
                                </span>
                              )}
                            </div>

                            {branch.code && (
                              <p className="mt-0.5 truncate text-[9px] text-slate-400">
                                {branch.code}
                              </p>
                            )}
                          </div>

                          {selected && (
                            <Check className="size-4 shrink-0 text-indigo-600 dark:text-violet-300" />
                          )}
                        </button>
                      );
                    })}
                  </div>

                  <div className="border-t border-slate-100 p-2 dark:border-slate-800">
                    <Link
                      href="/branches"
                      onClick={() =>
                        setBranchOpen(false)
                      }
                      className="
                        flex min-h-10 items-center gap-2
                        rounded-xl px-3 py-2
                        text-[11px] font-semibold
                        text-indigo-600 transition
                        hover:bg-indigo-50
                        dark:text-violet-300
                        dark:hover:bg-indigo-500/10
                      "
                    >
                      <Settings2 className="size-4" />
                      Manage branches
                    </Link>
                  </div>
                </div>
              )}
            </div>

            <button
              type="button"
              className="
                relative hidden size-9 shrink-0
                place-items-center rounded-lg
                text-slate-600 transition
                hover:bg-slate-100
                xs:grid sm:grid
                dark:text-slate-300
                dark:hover:bg-slate-800
              "
              aria-label="Notifications"
            >
              <Bell className="size-4" />

              <span className="absolute right-1.5 top-1.5 size-1.5 rounded-full bg-rose-500" />
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              className="
                grid size-9 shrink-0 place-items-center
                rounded-lg border border-slate-200
                bg-white text-slate-600
                transition hover:bg-slate-50
                dark:border-slate-700
                dark:bg-slate-900
                dark:text-slate-300
                dark:hover:bg-slate-800
              "
              aria-label={
                dark
                  ? "Switch to light theme"
                  : "Switch to dark theme"
              }
            >
              {dark ? (
                <Sun className="size-4 text-amber-400" />
              ) : (
                <Moon className="size-4" />
              )}
            </button>

            <div className="hidden h-7 w-px shrink-0 bg-slate-200 md:block dark:bg-slate-700" />

            <div
              ref={profileRef}
              className="relative shrink-0"
            >
              <button
                type="button"
                onClick={() => {
                  setProfileOpen(
                    (open) => !open,
                  );
                  setBranchOpen(false);
                }}
                className="
                  flex h-10 items-center gap-2
                  rounded-lg p-1 transition
                  hover:bg-slate-50
                  sm:px-1.5
                  dark:hover:bg-slate-800
                "
                aria-expanded={profileOpen}
                aria-haspopup="menu"
              >
                <span className="grid size-8 shrink-0 place-items-center rounded-full bg-slate-100 text-[10px] font-bold text-slate-700 ring-1 ring-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:ring-slate-700">
                  {initials(name)}
                </span>

                <span className="hidden min-w-0 text-left lg:block">
                  <span className="block max-w-28 truncate text-[11px] font-semibold text-slate-800 dark:text-slate-100">
                    {name}
                  </span>

                  <span className="block text-[9px] text-slate-400">
                    {role || "User"}
                  </span>
                </span>

                <ChevronDown
                  className={`hidden size-3.5 shrink-0 text-slate-500 transition-transform lg:block ${
                    profileOpen
                      ? "rotate-180"
                      : ""
                  }`}
                />
              </button>

              {profileOpen && (
                <div
                  role="menu"
                  className="
                    fixed left-3 right-3 top-[4.1rem] z-50
                    max-h-[calc(100dvh-5rem)]
                    overflow-hidden rounded-2xl
                    border border-slate-200 bg-white
                    shadow-[0_24px_70px_-28px_rgba(15,23,42,.35)]
                    sm:absolute sm:left-auto sm:right-0
                    sm:top-[calc(100%+8px)] sm:w-72
                    dark:border-slate-700
                    dark:bg-[#0d2030]
                    dark:shadow-black/30
                  "
                >
                  <div className="flex items-center gap-3 border-b border-slate-100 px-4 py-3.5 dark:border-slate-800">
                    <span className="grid size-11 shrink-0 place-items-center rounded-full bg-gradient-to-br from-indigo-500 to-violet-600 text-xs font-bold text-white shadow-sm">
                      {initials(name)}
                    </span>

                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-semibold text-slate-900 dark:text-white">
                        {name}
                      </p>

                      <p className="mt-0.5 text-[10px] text-slate-400">
                        {role || "Billnivo User"}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        setProfileOpen(false)
                      }
                      className="grid size-8 shrink-0 place-items-center rounded-lg text-slate-400 hover:bg-slate-100 sm:hidden dark:hover:bg-slate-800"
                      aria-label="Close profile menu"
                    >
                      <X className="size-4" />
                    </button>
                  </div>

                  <div className="p-2">
                    <Link
                      href="/users"
                      onClick={() =>
                        setProfileOpen(false)
                      }
                      className="flex min-h-10 items-center gap-3 rounded-xl px-3 py-2.5 text-[11px] font-medium text-slate-600 transition hover:bg-slate-50 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
                    >
                      <UserRound className="size-4 text-slate-400" />
                      My profile
                    </Link>

                    <Link
                      href="/shops"
                      onClick={() =>
                        setProfileOpen(false)
                      }
                      className="flex min-h-10 items-center gap-3 rounded-xl px-3 py-2.5 text-[11px] font-medium text-slate-600 transition hover:bg-slate-50 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
                    >
                      <Building2 className="size-4 text-slate-400" />
                      Shop management
                    </Link>

                    <Link
                      href="/branches"
                      onClick={() =>
                        setProfileOpen(false)
                      }
                      className="flex min-h-10 items-center gap-3 rounded-xl px-3 py-2.5 text-[11px] font-medium text-slate-600 transition hover:bg-slate-50 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
                    >
                      <GitBranch className="size-4 text-slate-400" />
                      Branch management
                    </Link>

                    <Link
                      href="/users"
                      onClick={() =>
                        setProfileOpen(false)
                      }
                      className="flex min-h-10 items-center gap-3 rounded-xl px-3 py-2.5 text-[11px] font-medium text-slate-600 transition hover:bg-slate-50 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
                    >
                      <Users className="size-4 text-slate-400" />
                      Users &amp; permissions
                    </Link>
                  </div>

                  <div className="border-t border-slate-100 p-2 dark:border-slate-800">
                    <button
                      type="button"
                      onClick={() => void logout()}
                      className="
                        flex min-h-10 w-full items-center
                        gap-3 rounded-xl px-3 py-2.5
                        text-left text-[11px] font-semibold
                        text-rose-600 transition
                        hover:bg-rose-50
                        dark:text-rose-400
                        dark:hover:bg-rose-500/10
                      "
                    >
                      <LogOut className="size-4" />
                      Sign out
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </header>
    </>
  );
}
```

==================================================
UPDATE FILE: src/components/layout/app-shell.tsx
==================================================

File: src/components/layout/app-shell.tsx

```tsx
"use client";

import { ReactNode, useState } from "react";
import { usePathname } from "next/navigation";
import { Header } from "@/components/layout/header";
import { Sidebar } from "@/components/layout/sidebar";
import { ToastViewport } from "@/components/ui/toast";

function usesInternalShell(pathname: string) {
  return !(
    pathname === "/login" ||
    pathname === "/reset-password" ||
    pathname.startsWith("/auth/") ||
    pathname.startsWith("/invoice-share/")
  );
}

export function AppShell({
  children,
}: {
  children: ReactNode;
}) {
  const pathname = usePathname();
  const [sidebarOpen, setSidebarOpen] =
    useState(false);

  if (!usesInternalShell(pathname)) {
    return (
      <>
        {children}
        <ToastViewport />
      </>
    );
  }

  return (
    <div className="min-h-screen overflow-x-clip bg-[#f8fafc] text-slate-900 dark:bg-[#081722] dark:text-slate-100">
      <Sidebar
        mobileOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
      />

      <Header
        onOpenSidebar={() =>
          setSidebarOpen(true)
        }
      />

      <main className="min-h-screen min-w-0 overflow-x-clip pt-14 lg:pl-[142px]">
        {children}
      </main>

      <ToastViewport />
    </div>
  );
}
```

## What this fixes

1. Mobile dropdowns no longer use a desktop-only width that overflows the viewport.
2. On phones, Branch and Profile menus become full-width floating panels with `left-3 right-3`.
3. On `sm` and larger screens, the same menus return to compact right-aligned desktop dropdowns.
4. The header keeps all important controls inside the viewport at 320px, 375px, 390px, 430px, tablet, laptop, and desktop widths.
5. Long branch names are truncated instead of pushing theme/profile controls outside the screen.
6. Search is hidden until `xl`, which gives the branch/profile controls enough space on tablets and smaller laptops.
7. Mobile menu panels use a backdrop and dedicated close button.
8. Light and dark theme styling is applied consistently to the header buttons, dropdown surfaces, borders, selected state, and text.
9. Dropdown lists have viewport-aware max heights and internal scrolling.
10. App shell clips accidental horizontal overflow without blocking vertical scrolling.
11. Escape key and outside-click close behavior are preserved.
12. Branch selection and profile/logout behavior remain unchanged.

## Responsive test widths

After applying the patch, verify these browser widths:

```text
320 x 568   - small Android / legacy iPhone
375 x 667   - iPhone SE
390 x 844   - modern iPhone
430 x 932   - large phone
768 x 1024  - tablet portrait
1024 x 768  - tablet landscape
1280 x 800  - laptop
1440 x 900  - desktop
1920 x 1080 - large desktop
```

The dropdown must remain completely inside the viewport at every width.

## Verification

```powershell
npm run build
```

Then restart the development server and test:

```powershell
npm run dev
```

# End of patch
