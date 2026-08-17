# Billnivo — Header Dropdown, Modern 404 & Product Upload Limit Fix

## Project findings

The current Billnivo header was overwritten by different module code at different stages. One version renders branch/user labels but does not expose complete interactive dropdown state, which explains why the highlighted branch/profile controls appear but their menus do not open. This patch restores working branch and profile dropdowns while preserving the existing Billnivo header visual style.

The project also has no application-specific `not-found.tsx`, so unmatched routes fall through to the stock Next.js `404 | This page could not be found` screen. This patch adds a responsive Billnivo 404 page.

The Product form accepts product images up to 2 MB, but Next.js Server Actions default to a 1 MB request body. Therefore a valid image can be rejected before the Product Server Action runs. This patch raises the Server Action body limit to 5 MB so the existing 2 MB product-image rule plus multipart/React encoding overhead fits safely.

## FILES TO CREATE / UPDATE

- UPDATE FILE: `src/components/layout/header.tsx`
- NEW FILE: `src/app/not-found.tsx`
- UPDATE FILE: `next.config.ts`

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
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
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

function asBranch(value: unknown): { id?: string; name?: string } | null {
  if (!value) return null;
  if (Array.isArray(value)) return (value[0] ?? null) as { id?: string; name?: string } | null;
  return value as { id?: string; name?: string };
}

export function Header({ onOpenSidebar }: { onOpenSidebar: () => void }) {
  const identity = useAuthIdentity();
  const router = useRouter();

  const [dark, setDark] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [branchOpen, setBranchOpen] = useState(false);
  const [branches, setBranches] = useState<HeaderBranch[]>([]);
  const [branchLoading, setBranchLoading] = useState(false);
  const [selectedBranchId, setSelectedBranchId] = useState<string | null>(null);

  const profileRef = useRef<HTMLDivElement>(null);
  const branchRef = useRef<HTMLDivElement>(null);

  const name = identity?.fullName ?? "Account";
  const role = roleLabel(identity?.role);

  const selectedBranch = useMemo(
    () => branches.find((branch) => branch.id === selectedBranchId) ?? null,
    [branches, selectedBranchId],
  );

  const branchLabel = selectedBranch?.name ?? identity?.branchName ?? "Main Branch";

  useEffect(() => {
    const saved = localStorage.getItem("billnivo-theme");
    const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
    const enabled = saved === "dark" || (!saved && prefersDark);
    document.documentElement.classList.toggle("dark", enabled);
    setDark(enabled);
  }, []);

  useEffect(() => {
    const close = (event: MouseEvent) => {
      const target = event.target as Node;
      if (profileRef.current && !profileRef.current.contains(target)) setProfileOpen(false);
      if (branchRef.current && !branchRef.current.contains(target)) setBranchOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function loadBranches() {
      setBranchLoading(true);
      try {
        const supabase = createClient();
        const { data: auth } = await supabase.auth.getUser();
        if (!auth.user) return;

        const { data: membership } = await supabase
          .from("shop_users")
          .select("shop_id,branch_id,role,branches!shop_users_branch_id_fkey(id,name)")
          .eq("user_id", auth.user.id)
          .eq("is_active", true)
          .limit(1)
          .maybeSingle();

        if (!membership || cancelled) return;

        const assigned = asBranch(membership.branches);
        const normalizedRole = String(membership.role ?? "").toLowerCase();
        const canChooseAcrossShop = normalizedRole === "owner" || normalizedRole === "admin";

        let available: HeaderBranch[] = [];

        if (canChooseAcrossShop) {
          const { data } = await supabase
            .from("branches")
            .select("id,name,code,is_main")
            .eq("shop_id", membership.shop_id)
            .eq("is_active", true)
            .order("is_main", { ascending: false })
            .order("name", { ascending: true });

          available = (data ?? []).map((branch) => ({
            id: branch.id,
            name: branch.name,
            code: branch.code ?? null,
            isMain: Boolean(branch.is_main),
          }));
        } else if (membership.branch_id && assigned?.id) {
          available = [
            {
              id: assigned.id,
              name: assigned.name ?? identity?.branchName ?? "Assigned Branch",
              code: null,
              isMain: false,
            },
          ];
        }

        if (cancelled) return;
        setBranches(available);

        const saved = localStorage.getItem("billnivo-active-branch");
        const validSaved = saved && available.some((branch) => branch.id === saved) ? saved : null;
        const assignedId = membership.branch_id && available.some((branch) => branch.id === membership.branch_id)
          ? membership.branch_id
          : null;
        const mainId = available.find((branch) => branch.isMain)?.id ?? available[0]?.id ?? null;
        const nextId = validSaved ?? assignedId ?? mainId;

        setSelectedBranchId(nextId);
        if (nextId) {
          localStorage.setItem("billnivo-active-branch", nextId);
          document.cookie = `billnivo-active-branch=${encodeURIComponent(nextId)}; path=/; max-age=2592000; samesite=lax`;
        }
      } finally {
        if (!cancelled) setBranchLoading(false);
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
    document.documentElement.classList.toggle("dark", next);
    localStorage.setItem("billnivo-theme", next ? "dark" : "light");
  }

  function chooseBranch(branch: HeaderBranch) {
    setSelectedBranchId(branch.id);
    localStorage.setItem("billnivo-active-branch", branch.id);
    document.cookie = `billnivo-active-branch=${encodeURIComponent(branch.id)}; path=/; max-age=2592000; samesite=lax`;
    setBranchOpen(false);
    window.dispatchEvent(new CustomEvent("billnivo:branch-change", { detail: { branchId: branch.id } }));
    router.refresh();
  }

  async function logout() {
    setProfileOpen(false);
    await logoutAction();
    router.replace("/login");
    router.refresh();
  }

  return (
    <header className="fixed left-0 right-0 top-0 z-40 flex h-14 items-center border-b border-slate-200 bg-white/95 px-4 backdrop-blur dark:border-slate-800 dark:bg-[#071521]/95 lg:left-[142px]">
      <button
        type="button"
        onClick={onOpenSidebar}
        className="mr-3 grid size-9 place-items-center rounded-lg border border-slate-200 text-slate-600 lg:hidden dark:border-slate-700 dark:text-slate-300"
        aria-label="Open navigation"
      >
        <Menu className="size-4" />
      </button>

      <div className="relative hidden w-[330px] sm:block">
        <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
        <input
          placeholder="Search transactions, products, customers..."
          className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50/60 pl-9 pr-14 text-xs outline-none transition focus:border-indigo-400 focus:bg-white focus:ring-2 focus:ring-indigo-500/10 dark:border-slate-700 dark:bg-slate-900/60 dark:focus:bg-slate-900"
        />
        <kbd className="absolute right-2 top-1/2 -translate-y-1/2 rounded border border-slate-200 bg-white px-1.5 py-0.5 text-[9px] text-slate-400 dark:border-slate-700 dark:bg-slate-900">
          Ctrl + K
        </kbd>
      </div>

      <div className="ml-auto flex items-center gap-2">
        <div ref={branchRef} className="relative">
          <button
            type="button"
            onClick={() => {
              setBranchOpen((open) => !open);
              setProfileOpen(false);
            }}
            className="flex h-9 max-w-[200px] items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-600 transition hover:border-indigo-200 hover:bg-indigo-50/50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-indigo-500/10"
            aria-expanded={branchOpen}
          >
            <Store className="size-4 shrink-0" />
            <span className="truncate">{branchLabel}</span>
            <ChevronDown className={`size-3.5 shrink-0 transition ${branchOpen ? "rotate-180" : ""}`} />
          </button>

          {branchOpen && (
            <div className="absolute right-0 top-[calc(100%+8px)] z-50 w-72 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl shadow-slate-900/10 dark:border-slate-700 dark:bg-[#0d2030]">
              <div className="border-b border-slate-100 px-4 py-3 dark:border-slate-800">
                <p className="text-[11px] font-semibold text-slate-900 dark:text-white">Switch branch</p>
                <p className="mt-0.5 text-[10px] text-slate-400">Choose the branch you want to work with.</p>
              </div>

              <div className="max-h-72 overflow-y-auto p-2">
                {branchLoading && <p className="px-3 py-4 text-center text-[11px] text-slate-400">Loading branches...</p>}

                {!branchLoading && branches.length === 0 && (
                  <p className="px-3 py-4 text-center text-[11px] text-slate-400">No available branches found.</p>
                )}

                {branches.map((branch) => (
                  <button
                    key={branch.id}
                    type="button"
                    onClick={() => chooseBranch(branch)}
                    className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left hover:bg-slate-50 dark:hover:bg-slate-800/80"
                  >
                    <div className="grid size-8 shrink-0 place-items-center rounded-lg bg-indigo-50 text-indigo-600 dark:bg-indigo-500/10 dark:text-violet-300">
                      <GitBranch className="size-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="truncate text-[11px] font-medium">{branch.name}</span>
                        {branch.isMain && <span className="rounded bg-indigo-50 px-1.5 py-0.5 text-[8px] font-semibold text-indigo-600 dark:bg-indigo-500/10 dark:text-violet-300">Main</span>}
                      </div>
                      {branch.code && <p className="mt-0.5 text-[9px] text-slate-400">{branch.code}</p>}
                    </div>
                    {branch.id === selectedBranchId && <Check className="size-4 text-indigo-600" />}
                  </button>
                ))}
              </div>

              <div className="border-t border-slate-100 p-2 dark:border-slate-800">
                <Link href="/branches" onClick={() => setBranchOpen(false)} className="flex items-center gap-2 rounded-lg px-3 py-2 text-[10px] font-medium text-indigo-600 hover:bg-indigo-50 dark:text-violet-300 dark:hover:bg-indigo-500/10">
                  <Settings2 className="size-3.5" />Manage branches
                </Link>
              </div>
            </div>
          )}
        </div>

        <button type="button" className="relative grid size-9 place-items-center rounded-lg text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800" aria-label="Notifications">
          <Bell className="size-4" />
          <span className="absolute right-1.5 top-1.5 size-1.5 rounded-full bg-rose-500" />
        </button>

        <button type="button" onClick={toggleTheme} className="grid size-9 place-items-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800" aria-label="Toggle theme">
          {dark ? <Sun className="size-4 text-amber-400" /> : <Moon className="size-4" />}
        </button>

        <div className="hidden h-7 w-px bg-slate-200 sm:block dark:bg-slate-700" />

        <div ref={profileRef} className="relative">
          <button
            type="button"
            onClick={() => {
              setProfileOpen((open) => !open);
              setBranchOpen(false);
            }}
            className="flex h-10 items-center gap-2 rounded-lg px-1.5 transition hover:bg-slate-50 dark:hover:bg-slate-800"
            aria-expanded={profileOpen}
          >
            <span className="grid size-8 shrink-0 place-items-center rounded-full bg-slate-100 text-[10px] font-bold text-slate-700 dark:bg-slate-800 dark:text-slate-200">
              {initials(name)}
            </span>
            <span className="hidden min-w-0 text-left md:block">
              <span className="block max-w-28 truncate text-[11px] font-semibold">{name}</span>
              <span className="block text-[9px] text-slate-400">{role || "User"}</span>
            </span>
            <ChevronDown className={`hidden size-3.5 text-slate-500 transition sm:block ${profileOpen ? "rotate-180" : ""}`} />
          </button>

          {profileOpen && (
            <div className="absolute right-0 top-[calc(100%+8px)] z-50 w-64 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl shadow-slate-900/10 dark:border-slate-700 dark:bg-[#0d2030]">
              <div className="border-b border-slate-100 px-4 py-3 dark:border-slate-800">
                <div className="flex items-center gap-3">
                  <span className="grid size-10 shrink-0 place-items-center rounded-full bg-gradient-to-br from-indigo-500 to-violet-600 text-xs font-bold text-white">{initials(name)}</span>
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold">{name}</p>
                    <p className="mt-0.5 text-[10px] text-slate-400">{role || "Billnivo User"}</p>
                  </div>
                </div>
              </div>

              <div className="p-2">
                <Link href="/users" onClick={() => setProfileOpen(false)} className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-[11px] text-slate-600 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-800">
                  <UserRound className="size-4" />My profile
                </Link>
                <Link href="/shops" onClick={() => setProfileOpen(false)} className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-[11px] text-slate-600 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-800">
                  <Building2 className="size-4" />Shop management
                </Link>
                <Link href="/branches" onClick={() => setProfileOpen(false)} className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-[11px] text-slate-600 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-800">
                  <GitBranch className="size-4" />Branch management
                </Link>
                <Link href="/users" onClick={() => setProfileOpen(false)} className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-[11px] text-slate-600 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-800">
                  <Users className="size-4" />Users & permissions
                </Link>
              </div>

              <div className="border-t border-slate-100 p-2 dark:border-slate-800">
                <button type="button" onClick={() => void logout()} className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-[11px] font-medium text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-500/10">
                  <LogOut className="size-4" />Sign out
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
```

==================================================
NEW FILE: src/app/not-found.tsx
==================================================

File: src/app/not-found.tsx

```tsx
import {
  ArrowLeft,
  Compass,
  Home,
  SearchX,
} from "lucide-react";
import Link from "next/link";

export default function NotFound() {
  return (
    <div className="relative flex min-h-[calc(100vh-3.5rem)] items-center justify-center overflow-hidden bg-[#f8fafc] px-5 py-12 dark:bg-[#081722]">
      <div className="pointer-events-none absolute left-1/2 top-1/2 size-[520px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-indigo-500/[0.06] blur-3xl dark:bg-indigo-500/[0.08]" />

      <section className="relative w-full max-w-xl overflow-hidden rounded-3xl border border-slate-200 bg-white p-7 text-center shadow-[0_30px_90px_-50px_rgba(15,23,42,.45)] sm:p-10 dark:border-slate-800 dark:bg-[#0d2030]">
        <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-indigo-500 via-violet-500 to-fuchsia-500" />

        <div className="mx-auto grid size-20 place-items-center rounded-3xl border border-indigo-100 bg-indigo-50 text-indigo-600 shadow-sm dark:border-indigo-500/20 dark:bg-indigo-500/10 dark:text-violet-300">
          <SearchX className="size-9" />
        </div>

        <p className="mt-6 text-xs font-bold uppercase tracking-[0.28em] text-indigo-600 dark:text-violet-300">Error 404</p>
        <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl dark:text-white">We couldn&apos;t find that page</h1>
        <p className="mx-auto mt-3 max-w-md text-sm leading-6 text-slate-500 dark:text-slate-400">
          The page may have moved, the link may be outdated, or you may not have access to this location. Your Billnivo data is safe.
        </p>

        <div className="mt-7 flex flex-col justify-center gap-3 sm:flex-row">
          <Link href="/dashboard" className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-5 text-sm font-semibold text-white shadow-lg shadow-indigo-500/20 transition hover:brightness-105">
            <Home className="size-4" />Go to Dashboard
          </Link>
          <Link href="/" className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800">
            <ArrowLeft className="size-4" />Go Home
          </Link>
        </div>

        <div className="mt-8 flex items-center justify-center gap-2 rounded-xl border border-slate-100 bg-slate-50 px-4 py-3 text-[11px] text-slate-500 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-400">
          <Compass className="size-4 text-indigo-500" />Use the sidebar to continue to another Billnivo module.
        </div>
      </section>
    </div>
  );
}
```

==================================================
UPDATE FILE: next.config.ts
==================================================

File: next.config.ts

```ts
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  experimental: {
    serverActions: {
      // Product images are validated by the form at 2 MB.
      // The Server Action request also contains the rest of the FormData and
      // React/HTTP multipart overhead, so keep a safe limit above 2 MB.
      bodySizeLimit: "5mb",
    },
  },
};

export default nextConfig;
```

## Why the Product error happens

The Product form sends the selected image inside `FormData` to a Server Action. Next.js rejects Server Action requests larger than 1 MB before the action runs. Billnivo's Product UI already allows an image up to 2 MB, so the framework limit is lower than the application's own upload limit. The `5mb` setting fixes that mismatch while still keeping a bounded request size.

After changing `next.config.ts`, stop and restart the development server. A normal browser refresh is not enough because Next.js reads `next.config.ts` when the server starts.

## Verification

```powershell
npm run build
```

Then verify:

1. Click the **Main Branch** control: the branch dropdown must appear.
2. Click another available branch: the header selection updates and persists through refresh.
3. Click the **Shop Owner / user profile** control: the profile menu must appear and Sign out must work.
4. Open a nonexistent route such as `/this-route-does-not-exist`: the Billnivo modern 404 state must display.
5. Open `/products/add`, select a valid image below 2 MB, save the product, and confirm there is no `Body exceeded 1 MB limit` / HTTP 413 failure.

# End of patch
