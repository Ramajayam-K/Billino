# FILES TO CREATE / UPDATE

- NEW FILE: `src/components/layout/header-branch-selector.tsx`
- NEW FILE: `src/services/auth/branch-actions.ts`
- UPDATE FILE: `src/components/layout/header.tsx`
- UPDATE FILE: `src/components/profile/header-profile-menu.tsx`
- UPDATE FILE: `src/components/layout/sidebar.tsx`
- UPDATE FILE: `src/types/user-management.ts`
- UPDATE FILE: `src/validations/user-management.ts`
- UPDATE FILE: `src/services/brands/auth.ts`
- UPDATE FILE: `src/services/units/auth.ts`
- UPDATE FILE: `src/services/notifications/auth.ts`
- UPDATE FILE: `src/services/notifications/mutations.ts`
- NEW FILE: `supabase/migrations/20260814_header_notifications_module_permissions_fix.sql`

# Billnivo — Header Dark Theme + Notifications + Branch Switch + Brand/Unit/Notification Permissions Fix

## Project findings

I inspected the uploaded `public.zip` before preparing this patch.

The current project already contains the Notification Center files and `/notifications` route, but the active Header is still rendering a **plain static Bell button** instead of the existing `NotificationBell` component. That is why the Notification Center exists in code but the header does not open it.

The current Sidebar also does not include `/notifications`.

The active Header currently displays the current branch as plain text. It does not include the earlier interactive branch dropdown.

The Create User page **already renders the permission matrix during user creation**, and the matrix automatically renders every entry from `USER_PERMISSION_OPTIONS`. Therefore the correct fix is not to rewrite the User form. The missing options are caused by the permission-key model itself.

The current permission keys contain:

- `branches`
- `products`

but do not contain dedicated:

- `brands`
- `units`
- `notifications`

Because **Branch Management is already present**, I interpreted your `bran` request as **Brand Management**. Branch Management remains in the matrix.

The current Brand and Unit modules still reuse `products` permission. This patch upgrades them to dedicated `brands` and `units` permission keys while keeping a safe fallback to `products` for databases that have not yet completed the migration.

Notifications are user-specific. This patch gives the Notification module a dedicated `notifications` permission and uses:

- `can_view` → open Notification Center / read bell
- `can_update` → mark read/unread + change notification preferences
- `can_delete` → dismiss notification
- `can_create` → stored for future trusted notification-producing/admin workflows

Normal browser users still cannot arbitrarily INSERT notification rows. Notification creation remains a trusted/server/database operation.

## Important branch behavior

For **Owner/Admin**, the Header branch selector can switch between:

- All Branches
- any active branch belonging to the current shop

The selected branch is persisted through the existing `shop_users.branch_id`, which is already the branch value consumed by most Billnivo service contexts. This means the selection affects real module scoping after `router.refresh()` rather than only changing the label.

For non-Owner/Admin users, the Header shows their assigned branch as read-only. They cannot use the Header to bypass their branch assignment.

==================================================
NEW FILE: src/services/auth/branch-actions.ts
==================================================

File: src/services/auth/branch-actions.ts

```ts
"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

export interface HeaderBranchActionResult {
  ok: boolean;
  message: string;
}

export async function setHeaderBranchAction(
  branchId: string | null,
): Promise<HeaderBranchActionResult> {
  try {
    const supabase = await createClient();

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return {
        ok: false,
        message: "Your session has expired. Please sign in again.",
      };
    }

    const { data: membership, error: membershipError } = await supabase
      .from("shop_users")
      .select("id,shop_id,role")
      .eq("user_id", user.id)
      .eq("is_active", true)
      .is("deleted_at", null)
      .order("created_at", { ascending: true })
      .limit(1)
      .maybeSingle();

    if (membershipError || !membership) {
      return {
        ok: false,
        message: "Unable to load your branch access.",
      };
    }

    if (membership.role !== "owner" && membership.role !== "admin") {
      return {
        ok: false,
        message: "Your branch assignment is managed by an administrator.",
      };
    }

    if (branchId) {
      const { data: branch, error: branchError } = await supabase
        .from("branches")
        .select("id")
        .eq("id", branchId)
        .eq("shop_id", membership.shop_id)
        .eq("is_active", true)
        .maybeSingle();

      if (branchError || !branch) {
        return {
          ok: false,
          message: "Select a valid active branch.",
        };
      }
    }

    const { error } = await supabase
      .from("shop_users")
      .update({
        branch_id: branchId,
        updated_at: new Date().toISOString(),
      })
      .eq("id", membership.id)
      .eq("user_id", user.id);

    if (error) {
      return {
        ok: false,
        message: "Unable to change branch. Please try again.",
      };
    }

    revalidatePath("/", "layout");

    return {
      ok: true,
      message: branchId
        ? "Working branch changed successfully."
        : "Switched to all branches.",
    };
  } catch {
    return {
      ok: false,
      message: "Unable to change branch. Please try again.",
    };
  }
}
```

==================================================
NEW FILE: src/components/layout/header-branch-selector.tsx
==================================================

File: src/components/layout/header-branch-selector.tsx

```tsx
"use client";

import {
  Check,
  ChevronDown,
  LoaderCircle,
  Store,
} from "lucide-react";
import {
  useEffect,
  useRef,
  useState,
  useTransition,
} from "react";
import { useRouter } from "next/navigation";
import { useAuthIdentity } from "@/components/auth/auth-provider";
import { createClient } from "@/lib/supabase/client";
import { useBillnivo } from "@/providers/billnivo-provider";
import { setHeaderBranchAction } from "@/services/auth/branch-actions";

interface HeaderBranch {
  id: string;
  name: string;
  code: string | null;
  isMain: boolean;
}

export function HeaderBranchSelector() {
  const identity = useAuthIdentity();
  const router = useRouter();
  const { addToast } = useBillnivo();

  const ref = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [branches, setBranches] = useState<HeaderBranch[]>([]);
  const [loading, setLoading] = useState(false);
  const [pending, startTransition] = useTransition();

  const canSwitch =
    identity?.role === "owner" ||
    identity?.role === "admin";

  useEffect(() => {
    if (!canSwitch || !identity?.shopId) return;

    let cancelled = false;

    const load = async () => {
      setLoading(true);

      const supabase = createClient();

      const { data, error } = await supabase
        .from("branches")
        .select("id,name,code,is_main")
        .eq("shop_id", identity.shopId)
        .eq("is_active", true)
        .order("is_main", { ascending: false })
        .order("name");

      if (!cancelled) {
        if (error) {
          setBranches([]);
        } else {
          setBranches(
            (data ?? []).map((branch) => ({
              id: branch.id,
              name: branch.name,
              code: branch.code ?? null,
              isMain: Boolean(branch.is_main),
            })),
          );
        }

        setLoading(false);
      }
    };

    void load();

    return () => {
      cancelled = true;
    };
  }, [canSwitch, identity?.shopId]);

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

  function choose(branchId: string | null) {
    if (pending) return;

    startTransition(async () => {
      const result = await setHeaderBranchAction(branchId);

      addToast(
        result.message,
        result.ok ? "success" : "error",
      );

      if (result.ok) {
        setOpen(false);
        router.refresh();
      }
    });
  }

  const label =
    identity?.branchName ||
    "All Branches";

  if (!canSwitch) {
    return (
      <div className="hidden h-9 max-w-52 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-[10px] text-slate-600 md:flex dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300">
        <Store className="size-3.5 shrink-0" />
        <span className="truncate">{label}</span>
      </div>
    );
  }

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        disabled={pending}
        className="flex h-9 max-w-[190px] items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-[10px] font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-900"
        aria-expanded={open}
        aria-label="Change working branch"
      >
        {pending ? (
          <LoaderCircle className="size-3.5 shrink-0 animate-spin" />
        ) : (
          <Store className="size-3.5 shrink-0" />
        )}

        <span className="truncate">{label}</span>

        <ChevronDown
          className={`size-3 shrink-0 transition ${
            open ? "rotate-180" : ""
          }`}
        />
      </button>

      {open && (
        <>
          <button
            type="button"
            className="fixed inset-0 z-40 bg-transparent md:hidden"
            onClick={() => setOpen(false)}
            aria-label="Close branch selector"
          />

          <div className="fixed left-3 right-3 top-[4.1rem] z-50 overflow-hidden rounded-2xl border border-slate-200 bg-white text-slate-900 shadow-2xl md:absolute md:left-auto md:right-0 md:top-[calc(100%+8px)] md:w-80 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100">
            <div className="border-b border-slate-100 px-4 py-3 dark:border-slate-800">
              <p className="text-xs font-semibold">Change Branch</p>
              <p className="mt-1 text-[9px] text-slate-400">
                Choose the branch you want to work with.
              </p>
            </div>

            <div className="max-h-72 overflow-y-auto p-2">
              <button
                type="button"
                disabled={pending}
                onClick={() => choose(null)}
                className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left hover:bg-slate-50 disabled:opacity-50 dark:hover:bg-slate-900"
              >
                <div className="grid size-9 place-items-center rounded-lg bg-indigo-50 text-indigo-600 dark:bg-indigo-500/10 dark:text-violet-300">
                  <Store className="size-4" />
                </div>

                <div className="min-w-0 flex-1">
                  <p className="text-[10px] font-semibold">
                    All Branches
                  </p>
                  <p className="mt-0.5 text-[9px] text-slate-400">
                    Work across the entire shop
                  </p>
                </div>

                {!identity?.branchId && (
                  <Check className="size-4 text-indigo-600 dark:text-violet-300" />
                )}
              </button>

              {loading ? (
                <div className="grid place-items-center py-8 text-slate-400">
                  <LoaderCircle className="size-5 animate-spin" />
                </div>
              ) : (
                branches.map((branch) => (
                  <button
                    type="button"
                    key={branch.id}
                    disabled={pending}
                    onClick={() => choose(branch.id)}
                    className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left hover:bg-slate-50 disabled:opacity-50 dark:hover:bg-slate-900"
                  >
                    <div className="grid size-9 place-items-center rounded-lg bg-slate-100 text-slate-600 dark:bg-slate-900 dark:text-slate-300">
                      <Store className="size-4" />
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p className="truncate text-[10px] font-semibold">
                          {branch.name}
                        </p>

                        {branch.isMain && (
                          <span className="rounded bg-indigo-50 px-1.5 py-0.5 text-[8px] font-semibold text-indigo-600 dark:bg-indigo-500/10 dark:text-violet-300">
                            Main
                          </span>
                        )}
                      </div>

                      {branch.code && (
                        <p className="mt-0.5 text-[9px] text-slate-400">
                          {branch.code}
                        </p>
                      )}
                    </div>

                    {identity?.branchId === branch.id && (
                      <Check className="size-4 text-indigo-600 dark:text-violet-300" />
                    )}
                  </button>
                ))
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
```

==================================================
UPDATE FILE: src/components/profile/header-profile-menu.tsx
==================================================

File: src/components/profile/header-profile-menu.tsx

```tsx
"use client";

import {
  Bell,
  ChevronDown,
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
```

==================================================
UPDATE FILE: src/components/layout/header.tsx
==================================================

File: src/components/layout/header.tsx

```tsx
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
          placeholder="Search transactions, products, customers..."
          className="h-8 w-full rounded-md border border-slate-200 bg-slate-50 pl-9 pr-16 text-[11px] text-slate-800 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
        />

        <span className="absolute right-2 top-1/2 -translate-y-1/2 rounded bg-white px-1.5 py-0.5 text-[8px] text-slate-400 shadow-sm dark:bg-slate-800">
          Ctrl + K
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
```

==================================================
UPDATE FILE: src/components/layout/sidebar.tsx
==================================================

File: src/components/layout/sidebar.tsx

```tsx
"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BarChart3,
  Bell,
  Boxes,
  Building2,
  CircleDollarSign,
  Contact,
  CreditCard,
  FileBarChart,
  FileText,
  Gauge,
  GitBranch,
  HandCoins,
  Package,
  Receipt,
  Ruler,
  ShoppingCart,
  Tags,
  Truck,
  Users,
  X,
} from "lucide-react";
import { BillnivoLogo } from "@/components/ui/billnivo-logo";
import { cn } from "@/lib/utils";

const navigation = [
  { label: "Dashboard", icon: Gauge, href: "/dashboard" },
  { label: "Sales / POS", icon: ShoppingCart, href: "/sales/pos" },
  { label: "Products", icon: Package, href: "/products" },
  { label: "Purchases", icon: Receipt, href: "/purchases" },
  { label: "Inventory", icon: Boxes, href: "/inventory" },
  { label: "Units", icon: Ruler, href: "/units" },
  { label: "Brands", icon: Tags, href: "/brands" },
  { label: "Customers", icon: Contact, href: "/customers" },
  { label: "Suppliers", icon: Truck, href: "/suppliers" },
  { label: "Invoices", icon: FileText, href: "/invoices" },
  { label: "Payments", icon: CreditCard, href: "/payments" },
  { label: "Expenses", icon: HandCoins, href: "/expenses" },
  { label: "Profit & Loss", icon: BarChart3, href: "/profit-loss" },
  { label: "Reports", icon: FileBarChart, href: "/reports" },
  { label: "Notifications", icon: Bell, href: "/notifications" },
  { label: "Shops", icon: Building2, href: "/shops" },
  { label: "Users", icon: Users, href: "/users" },
  { label: "Branches", icon: GitBranch, href: "/branches" },
];

export function Sidebar({
  mobileOpen,
  onClose,
}: {
  mobileOpen: boolean;
  onClose: () => void;
}) {
  const pathname = usePathname();

  return (
    <>
      {mobileOpen && (
        <button
          className="fixed inset-0 z-40 bg-slate-950/40 lg:hidden"
          onClick={onClose}
          aria-label="Close navigation"
        />
      )}

      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-50 flex w-[142px] flex-col border-r border-slate-200 bg-white transition-transform dark:border-slate-800 dark:bg-[#071521] lg:translate-x-0",
          mobileOpen
            ? "translate-x-0"
            : "-translate-x-full",
        )}
      >
        <div className="flex h-14 items-center justify-between px-5">
          <Link href="/">
            <BillnivoLogo />
          </Link>

          <button
            className="lg:hidden"
            onClick={onClose}
            aria-label="Close sidebar"
          >
            <X className="size-4" />
          </button>
        </div>

        <nav className="flex-1 space-y-0.5 overflow-y-auto px-2 py-3">
          {navigation.map((item) => {
            const Icon = item.icon;

            const active =
              pathname === item.href ||
              pathname.startsWith(
                `${item.href}/`,
              );

            return (
              <Link
                href={item.href}
                key={item.label}
                onClick={onClose}
                className={cn(
                  "flex h-8 items-center gap-2.5 rounded-md px-3 text-[11px] font-medium transition",
                  active
                    ? "bg-gradient-to-r from-indigo-600 to-violet-600 text-white shadow-sm"
                    : "text-slate-500 hover:bg-slate-100 hover:text-slate-950 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white",
                )}
              >
                <Icon className="size-3.5" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="m-3 rounded-xl border border-slate-200 p-3 dark:border-slate-800">
          <div className="flex gap-2">
            <CircleDollarSign className="size-4 text-indigo-500" />

            <div>
              <p className="text-[10px] font-semibold">
                Need Help?
              </p>
              <p className="text-[9px] text-slate-400">
                We&apos;re here for you
              </p>
            </div>
          </div>

          <button
            type="button"
            className="mt-3 h-8 w-full rounded-md border border-slate-200 text-[10px] font-medium text-indigo-600 dark:border-slate-700 dark:text-indigo-400"
          >
            Contact Support
          </button>
        </div>
      </aside>
    </>
  );
}
```

==================================================
UPDATE FILE: src/types/user-management.ts
==================================================

File: src/types/user-management.ts

```ts
export type UserRole =
  | "owner"
  | "admin"
  | "manager"
  | "cashier"
  | "inventory"
  | "accountant";

export type UserStatus =
  | "active"
  | "inactive";

export type UserPermissionAction =
  | "view"
  | "create"
  | "update"
  | "delete";

export type UserPermissionKey =
  | "dashboard"
  | "counters"
  | "purchases"
  | "stock"
  | "pos"
  | "customers"
  | "expenses"
  | "profit"
  | "reports"
  | "shops"
  | "users"
  | "branches"
  | "products"
  | "brands"
  | "units"
  | "suppliers"
  | "invoices"
  | "payments"
  | "notifications";

export interface UserPermissionValue {
  key: UserPermissionKey;
  enabled: boolean;
  canView: boolean;
  canCreate: boolean;
  canUpdate: boolean;
  canDelete: boolean;
}

export interface UserModulePermissions {
  enabled: boolean;
  canView: boolean;
  canCreate: boolean;
  canUpdate: boolean;
  canDelete: boolean;
}

export interface UserMembershipAccess {
  shopUserId: string;
  shopId: string;
  branchId: string | null;
  role: UserRole;
  permissions: UserModulePermissions;
}

export interface UserAccessContext {
  userId: string;
  memberships: UserMembershipAccess[];
}

export interface UserShopOption {
  id: string;
  name: string;
}

export interface UserBranchOption {
  id: string;
  shopId: string;
  name: string;
  code: string | null;
  isMain: boolean;
}

export interface ManagedUser {
  id: string;
  userId: string;
  shopId: string;
  shopName: string;
  branchId: string | null;
  branchName: string;
  fullName: string;
  email: string;
  mobile: string;
  role: UserRole;
  isActive: boolean;
  lastLoginAt: string | null;
  createdAt: string;
  updatedAt: string;
  permissions: UserPermissionValue[];
}

export interface UserStats {
  total: number;
  active: number;
  adminsOwners: number;
  managers: number;
  cashiers: number;
}

export interface UserFilters {
  query?: string;
  shopId?: string;
  branchId?: string;
  role?: UserRole | "all";
  status?: UserStatus | "all";
  page?: number;
  pageSize?: number;
  sort?:
    | "name_asc"
    | "name_desc"
    | "created_desc"
    | "last_login_desc";
}

export interface UserListResult {
  rows: ManagedUser[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface UserFormInput {
  fullName: string;
  email: string;
  mobile: string;
  shopId: string;
  branchId: string | null;
  role: UserRole;
  isActive: boolean;
  initialPassword?: string;
  permissions?: UserPermissionValue[];
}

export interface ActionResult<T = undefined> {
  ok: boolean;
  message: string;
  data?: T;
  fieldErrors?: Record<string, string>;
}
```

==================================================
UPDATE FILE: src/validations/user-management.ts
==================================================

File: src/validations/user-management.ts

```ts
import type {
  UserFormInput,
  UserPermissionKey,
  UserPermissionValue,
  UserRole,
} from "@/types/user-management";

export const USER_ROLES: Array<{
  value: UserRole;
  label: string;
  description: string;
}> = [
  {
    value: "owner",
    label: "Owner",
    description: "Full Access",
  },
  {
    value: "admin",
    label: "Admin",
    description: "Administrative Access",
  },
  {
    value: "manager",
    label: "Manager",
    description: "Operational Management",
  },
  {
    value: "cashier",
    label: "Cashier",
    description: "POS, Invoices, Payments and Customers",
  },
  {
    value: "inventory",
    label: "Inventory Staff",
    description: "Products, Brands, Units, Suppliers, Purchases and Stock",
  },
  {
    value: "accountant",
    label: "Accountant",
    description: "Payments, Expenses, Profit & Loss and Reports",
  },
];

export const USER_PERMISSION_OPTIONS: Array<{
  key: UserPermissionKey;
  label: string;
}> = [
  { key: "dashboard", label: "Dashboard" },
  { key: "counters", label: "Counters" },
  { key: "purchases", label: "Purchases" },
  { key: "stock", label: "Stock / Inventory" },
  { key: "pos", label: "POS" },
  { key: "customers", label: "Customers" },
  { key: "expenses", label: "Expenses" },
  { key: "profit", label: "Profit & Loss" },
  { key: "reports", label: "Reports" },
  { key: "shops", label: "Shop Management" },
  { key: "users", label: "User Management" },
  { key: "branches", label: "Branch Management" },
  { key: "products", label: "Products" },
  { key: "brands", label: "Brand Management" },
  { key: "units", label: "Unit Management" },
  { key: "suppliers", label: "Suppliers" },
  { key: "invoices", label: "Invoices" },
  { key: "payments", label: "Payments" },
  { key: "notifications", label: "Notifications" },
];

const roleDefaults: Record<
  UserRole,
  UserPermissionKey[]
> = {
  owner: USER_PERMISSION_OPTIONS.map(
    (item) => item.key,
  ),

  admin: USER_PERMISSION_OPTIONS.map(
    (item) => item.key,
  ),

  manager: [
    "dashboard",
    "counters",
    "purchases",
    "stock",
    "pos",
    "customers",
    "expenses",
    "reports",
    "products",
    "brands",
    "units",
    "suppliers",
    "invoices",
    "payments",
    "branches",
    "users",
    "notifications",
  ],

  cashier: [
    "dashboard",
    "counters",
    "pos",
    "customers",
    "invoices",
    "payments",
    "notifications",
  ],

  inventory: [
    "dashboard",
    "purchases",
    "stock",
    "products",
    "brands",
    "units",
    "suppliers",
    "notifications",
  ],

  accountant: [
    "dashboard",
    "purchases",
    "expenses",
    "profit",
    "reports",
    "invoices",
    "payments",
    "notifications",
  ],
};

export function permissionsForRole(
  role: UserRole,
): UserPermissionValue[] {
  const allowed =
    new Set(roleDefaults[role]);

  return USER_PERMISSION_OPTIONS.map(
    ({ key }) => {
      const enabled = allowed.has(key);

      if (key === "dashboard") {
        return {
          key,
          enabled,
          canView: enabled,
          canCreate: false,
          canUpdate: false,
          canDelete: false,
        };
      }

      if (key === "notifications") {
        return {
          key,
          enabled,
          canView: enabled,
          // Notification records are generated by trusted
          // business/server/database events, not arbitrary
          // browser inserts.
          canCreate:
            enabled &&
            (role === "owner" ||
              role === "admin"),
          canUpdate: enabled,
          canDelete: enabled,
        };
      }

      return {
        key,
        enabled,
        canView: enabled,
        canCreate: enabled,
        canUpdate: enabled,
        canDelete:
          role === "owner" ||
          role === "admin",
      };
    },
  );
}

export function normalizeUserPermissions(
  values: UserPermissionValue[],
): UserPermissionValue[] {
  const map = new Map(
    values.map((value) => [
      value.key,
      value,
    ]),
  );

  return USER_PERMISSION_OPTIONS.map(
    ({ key }) => {
      const value = map.get(key);
      const enabled = Boolean(
        value?.enabled,
      );

      return {
        key,
        enabled,
        canView:
          enabled &&
          Boolean(value?.canView),
        canCreate:
          enabled &&
          Boolean(value?.canCreate),
        canUpdate:
          enabled &&
          Boolean(value?.canUpdate),
        canDelete:
          enabled &&
          Boolean(value?.canDelete),
      };
    },
  );
}

export function validateUserForm(
  input: UserFormInput,
  creating: boolean,
) {
  const errors: Record<string, string> = {};

  if (!input.fullName.trim()) {
    errors.fullName =
      "Full name is required.";
  }

  if (!input.email.trim()) {
    errors.email =
      "Email is required.";
  } else if (
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(
      input.email.trim(),
    )
  ) {
    errors.email =
      "Enter a valid email address.";
  }

  if (
    input.mobile.trim() &&
    !/^\+?[0-9][0-9\s-]{7,18}$/.test(
      input.mobile.trim(),
    )
  ) {
    errors.mobile =
      "Enter a valid mobile number.";
  }

  if (!input.shopId) {
    errors.shopId =
      "Shop is required.";
  }

  if (
    !USER_ROLES.some(
      (item) =>
        item.value === input.role,
    )
  ) {
    errors.role =
      "Role is required.";
  }

  if (
    creating &&
    input.initialPassword &&
    input.initialPassword.length < 8
  ) {
    errors.initialPassword =
      "Password must contain at least 8 characters.";
  }

  return errors;
}
```

==================================================
UPDATE FILE: src/services/brands/auth.ts
==================================================

File: src/services/brands/auth.ts

```ts
import "server-only";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type {
  BrandAccessContext,
  BrandPermissionAction,
  BrandPermissions,
} from "@/types/brand";

interface PermissionRow {
  permission_key: string;
  enabled: boolean | null;
  can_view: boolean | null;
  can_create: boolean | null;
  can_update: boolean | null;
  can_delete: boolean | null;
}

function effectivePermissions(
  role: string,
  rows: PermissionRow[] | null,
): BrandPermissions {
  if (
    role === "owner" ||
    role === "admin"
  ) {
    return {
      enabled: true,
      canView: true,
      canCreate: true,
      canUpdate: true,
      canDelete: true,
    };
  }

  // Dedicated Brand permission first.
  // Products is retained only as a migration fallback.
  const row =
    rows?.find(
      (item) =>
        item.permission_key === "brands",
    ) ??
    rows?.find(
      (item) =>
        item.permission_key === "products",
    );

  const enabled =
    Boolean(row?.enabled);

  return {
    enabled,
    canView:
      enabled &&
      Boolean(row?.can_view),
    canCreate:
      enabled &&
      Boolean(row?.can_create),
    canUpdate:
      enabled &&
      Boolean(row?.can_update),
    canDelete:
      enabled &&
      Boolean(row?.can_delete),
  };
}

export async function getBrandAccessContext():
  Promise<BrandAccessContext> {
  const supabase =
    await createClient();

  const {
    data: { user },
    error: authError,
  } =
    await supabase.auth.getUser();

  if (authError || !user) {
    redirect("/login");
  }

  const { data, error } =
    await supabase
      .from("shop_users")
      .select(
        "id,shop_id,role,shop_user_permissions(permission_key,enabled,can_view,can_create,can_update,can_delete)",
      )
      .eq("user_id", user.id)
      .eq("is_active", true)
      .is("deleted_at", null)
      .order("created_at", {
        ascending: true,
      })
      .limit(1)
      .maybeSingle();

  if (error) {
    throw new Error(
      "Unable to verify Brand Management access.",
    );
  }

  if (!data?.shop_id) {
    throw new Error(
      "No active shop is assigned to this account.",
    );
  }

  const role =
    String(data.role ?? "");

  const permissions =
    effectivePermissions(
      role,
      (data.shop_user_permissions ??
        []) as PermissionRow[],
    );

  return {
    userId: user.id,
    shopUserId: data.id,
    shopId: data.shop_id,
    role,
    permissions,
  };
}

export async function requireBrandPermission(
  action: BrandPermissionAction,
) {
  const context =
    await getBrandAccessContext();

  const allowed =
    action === "view"
      ? context.permissions.canView
      : action === "create"
        ? context.permissions.canCreate
        : action === "update"
          ? context.permissions.canUpdate
          : context.permissions.canDelete;

  if (!allowed) {
    throw new Error(
      "You do not have permission to perform this action.",
    );
  }

  return context;
}
```

==================================================
UPDATE FILE: src/services/units/auth.ts
==================================================

File: src/services/units/auth.ts

```ts
import "server-only";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type {
  UnitAccessContext,
  UnitPermissionAction,
  UnitPermissions,
} from "@/types/unit";

interface PermissionRow {
  permission_key: string;
  enabled: boolean | null;
  can_view: boolean | null;
  can_create: boolean | null;
  can_update: boolean | null;
  can_delete: boolean | null;
}

function effectivePermissions(
  role: string,
  rows: PermissionRow[] | null,
): UnitPermissions {
  if (
    role === "owner" ||
    role === "admin"
  ) {
    return {
      enabled: true,
      canView: true,
      canCreate: true,
      canUpdate: true,
      canDelete: true,
    };
  }

  // Dedicated Unit permission first.
  // Products remains only as a migration fallback.
  const row =
    rows?.find(
      (item) =>
        item.permission_key === "units",
    ) ??
    rows?.find(
      (item) =>
        item.permission_key === "products",
    );

  const enabled =
    Boolean(row?.enabled);

  return {
    enabled,
    canView:
      enabled &&
      Boolean(row?.can_view),
    canCreate:
      enabled &&
      Boolean(row?.can_create),
    canUpdate:
      enabled &&
      Boolean(row?.can_update),
    canDelete:
      enabled &&
      Boolean(row?.can_delete),
  };
}

export async function getUnitAccessContext():
  Promise<UnitAccessContext> {
  const supabase =
    await createClient();

  const {
    data: { user },
    error: authError,
  } =
    await supabase.auth.getUser();

  if (authError || !user) {
    redirect("/login");
  }

  const { data, error } =
    await supabase
      .from("shop_users")
      .select(
        "id,shop_id,role,shop_user_permissions(permission_key,enabled,can_view,can_create,can_update,can_delete)",
      )
      .eq("user_id", user.id)
      .eq("is_active", true)
      .is("deleted_at", null)
      .order("created_at", {
        ascending: true,
      })
      .limit(1)
      .maybeSingle();

  if (error) {
    throw new Error(
      "Unable to verify Unit Management access.",
    );
  }

  if (!data?.shop_id) {
    throw new Error(
      "No active shop is assigned to this account.",
    );
  }

  const role =
    String(data.role ?? "");

  const permissions =
    effectivePermissions(
      role,
      (data.shop_user_permissions ??
        []) as PermissionRow[],
    );

  return {
    userId: user.id,
    shopUserId: data.id,
    shopId: data.shop_id,
    role,
    permissions,
  };
}

export async function requireUnitPermission(
  action: UnitPermissionAction,
) {
  const context =
    await getUnitAccessContext();

  const allowed =
    action === "view"
      ? context.permissions.canView
      : action === "create"
        ? context.permissions.canCreate
        : action === "update"
          ? context.permissions.canUpdate
          : context.permissions.canDelete;

  if (!allowed) {
    throw new Error(
      "You do not have permission to perform this action.",
    );
  }

  return context;
}
```

==================================================
UPDATE FILE: src/services/notifications/auth.ts
==================================================

File: src/services/notifications/auth.ts

```ts
import "server-only";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type {
  NotificationBootstrap,
} from "@/types/notification";

export type NotificationPermissionAction =
  | "view"
  | "create"
  | "update"
  | "delete";

interface PermissionRow {
  permission_key: string;
  enabled: boolean | null;
  can_view: boolean | null;
  can_create: boolean | null;
  can_update: boolean | null;
  can_delete: boolean | null;
}

function allows(
  action: NotificationPermissionAction,
  role: string,
  permissions: PermissionRow[] | null,
) {
  if (
    role === "owner" ||
    role === "admin"
  ) {
    return true;
  }

  const row =
    permissions?.find(
      (item) =>
        item.permission_key ===
        "notifications",
    );

  if (!row?.enabled) {
    return false;
  }

  if (action === "view") {
    return Boolean(row.can_view);
  }

  if (action === "create") {
    return Boolean(row.can_create);
  }

  if (action === "update") {
    return Boolean(row.can_update);
  }

  return Boolean(row.can_delete);
}

export async function requireNotificationMembership(
  action: NotificationPermissionAction =
    "view",
): Promise<NotificationBootstrap> {
  const supabase =
    await createClient();

  const {
    data: { user },
    error: authError,
  } =
    await supabase.auth.getUser();

  if (authError || !user) {
    redirect("/login");
  }

  const { data, error } =
    await supabase
      .from("shop_users")
      .select(
        "id,shop_id,role,shop_user_permissions(permission_key,enabled,can_view,can_create,can_update,can_delete)",
      )
      .eq("user_id", user.id)
      .eq("is_active", true)
      .is("deleted_at", null)
      .order("created_at", {
        ascending: true,
      })
      .limit(1)
      .maybeSingle();

  if (error) {
    throw new Error(
      "Unable to verify notification access.",
    );
  }

  if (
    !data?.id ||
    !data.shop_id
  ) {
    throw new Error(
      "No active shop is assigned to this account.",
    );
  }

  if (
    !allows(
      action,
      String(data.role ?? ""),
      (data.shop_user_permissions ??
        []) as PermissionRow[],
    )
  ) {
    throw new Error(
      "You do not have permission to perform this notification action.",
    );
  }

  return {
    shopUserId: data.id,
    shopId: data.shop_id,
  };
}
```

==================================================
UPDATE FILE: src/services/notifications/mutations.ts
==================================================

File: src/services/notifications/mutations.ts

```ts
"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireNotificationMembership } from "@/services/notifications/auth";
import type {
  NotificationActionResult,
  NotificationCategory,
} from "@/types/notification";

function result(
  ok: boolean,
  message: string,
): NotificationActionResult {
  return {
    ok,
    message,
  };
}

export async function setNotificationReadAction(
  id: string,
  isRead: boolean,
): Promise<NotificationActionResult> {
  try {
    const { shopUserId } =
      await requireNotificationMembership(
        "update",
      );

    const supabase =
      await createClient();

    const { data, error } =
      await supabase
        .from("notifications")
        .update({
          is_read: isRead,
          read_at: isRead
            ? new Date().toISOString()
            : null,
          updated_at:
            new Date().toISOString(),
        })
        .eq("id", id)
        .eq(
          "shop_user_id",
          shopUserId,
        )
        .is("dismissed_at", null)
        .select("id")
        .maybeSingle();

    if (error || !data) {
      return result(
        false,
        "Unable to update notification. Please try again.",
      );
    }

    revalidatePath("/notifications");

    return result(
      true,
      isRead
        ? "Notification marked as read"
        : "Notification marked as unread",
    );
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "";

    return result(
      false,
      message.includes("permission")
        ? "You do not have permission to update notifications."
        : "Unable to update notification. Please try again.",
    );
  }
}

export async function markAllNotificationsReadAction():
  Promise<NotificationActionResult> {
  try {
    const { shopUserId } =
      await requireNotificationMembership(
        "update",
      );

    const supabase =
      await createClient();

    const { error } =
      await supabase
        .from("notifications")
        .update({
          is_read: true,
          read_at:
            new Date().toISOString(),
          updated_at:
            new Date().toISOString(),
        })
        .eq(
          "shop_user_id",
          shopUserId,
        )
        .eq("is_read", false)
        .is("dismissed_at", null);

    if (error) {
      return result(
        false,
        "Unable to mark notifications as read.",
      );
    }

    revalidatePath("/notifications");

    return result(
      true,
      "All notifications marked as read",
    );
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "";

    return result(
      false,
      message.includes("permission")
        ? "You do not have permission to update notifications."
        : "Unable to mark notifications as read.",
    );
  }
}

export async function dismissNotificationAction(
  id: string,
): Promise<NotificationActionResult> {
  try {
    const { shopUserId } =
      await requireNotificationMembership(
        "delete",
      );

    const supabase =
      await createClient();

    const { data, error } =
      await supabase
        .from("notifications")
        .update({
          dismissed_at:
            new Date().toISOString(),
          updated_at:
            new Date().toISOString(),
        })
        .eq("id", id)
        .eq(
          "shop_user_id",
          shopUserId,
        )
        .select("id")
        .maybeSingle();

    if (error || !data) {
      return result(
        false,
        "Unable to dismiss notification. Please try again.",
      );
    }

    revalidatePath("/notifications");

    return result(
      true,
      "Notification dismissed",
    );
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "";

    return result(
      false,
      message.includes("permission")
        ? "You do not have permission to dismiss notifications."
        : "Unable to dismiss notification. Please try again.",
    );
  }
}

export async function saveNotificationPreferencesAction(
  values: Array<{
    category: NotificationCategory;
    in_app_enabled: boolean;
  }>,
): Promise<NotificationActionResult> {
  try {
    await requireNotificationMembership(
      "update",
    );

    const supabase =
      await createClient();

    const allowed: NotificationCategory[] =
      [
        "inventory",
        "sales",
        "purchases",
        "payments",
        "expenses",
        "users",
        "branches",
        "system",
      ];

    const clean =
      values.filter((value) =>
        allowed.includes(
          value.category,
        ),
      );

    const { error } =
      await supabase.rpc(
        "billnivo_save_notification_preferences",
        {
          p_preferences: clean,
        },
      );

    if (error) {
      return result(
        false,
        "Unable to save notification preferences.",
      );
    }

    revalidatePath("/notifications");

    return result(
      true,
      "Notification preferences updated successfully",
    );
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "";

    return result(
      false,
      message.includes("permission")
        ? "You do not have permission to update notification preferences."
        : "Unable to save notification preferences.",
    );
  }
}
```

==================================================
NEW FILE: supabase/migrations/20260814_header_notifications_module_permissions_fix.sql
==================================================

File: supabase/migrations/20260814_header_notifications_module_permissions_fix.sql

```sql
-- ============================================================
-- BILLNIVO
-- Header branch switch + dedicated Brand / Unit / Notification
-- permissions.
--
-- Run AFTER:
--   20260813_users_permissions_management.sql
--   20260814_brand_management.sql
--   20260814_unit_management.sql
--   20260814_notification_center.sql
-- ============================================================

-- ------------------------------------------------------------
-- 1. Extend permission-key constraint.
-- Branch Management already exists.
-- New dedicated keys:
--   brands
--   units
--   notifications
-- ------------------------------------------------------------

alter table public.shop_user_permissions
  drop constraint if exists
  shop_user_permissions_permission_key_check;

alter table public.shop_user_permissions
  add constraint
  shop_user_permissions_permission_key_check
  check (
    permission_key in (
      'dashboard',
      'counters',
      'purchases',
      'stock',
      'pos',
      'customers',
      'expenses',
      'profit',
      'reports',
      'shops',
      'users',
      'branches',
      'products',
      'brands',
      'units',
      'suppliers',
      'invoices',
      'payments',
      'notifications'
    )
  );

-- ------------------------------------------------------------
-- 2. Backfill missing rows for existing users.
--
-- Brand / Unit inherit Product permission for existing users.
-- Notification defaults to normal personal notification access.
-- Owner/Admin receive full action access.
-- ------------------------------------------------------------

insert into public.shop_user_permissions (
  shop_id,
  shop_user_id,
  permission_key,
  enabled,
  can_view,
  can_create,
  can_update,
  can_delete
)
select
  su.shop_id,
  su.id,
  x.permission_key,

  case
    when su.role in ('owner','admin')
      then true

    when x.permission_key in ('brands','units')
      then coalesce(pp.enabled,false)

    when x.permission_key = 'notifications'
      then true

    else false
  end as enabled,

  case
    when su.role in ('owner','admin')
      then true

    when x.permission_key in ('brands','units')
      then coalesce(pp.can_view,false)

    when x.permission_key = 'notifications'
      then true

    else false
  end as can_view,

  case
    when su.role in ('owner','admin')
      then true

    when x.permission_key in ('brands','units')
      then coalesce(pp.can_create,false)

    when x.permission_key = 'notifications'
      then false

    else false
  end as can_create,

  case
    when su.role in ('owner','admin')
      then true

    when x.permission_key in ('brands','units')
      then coalesce(pp.can_update,false)

    when x.permission_key = 'notifications'
      then true

    else false
  end as can_update,

  case
    when su.role in ('owner','admin')
      then true

    when x.permission_key in ('brands','units')
      then coalesce(pp.can_delete,false)

    when x.permission_key = 'notifications'
      then true

    else false
  end as can_delete

from public.shop_users su

cross join (
  values
    ('brands'),
    ('units'),
    ('notifications')
) as x(permission_key)

left join public.shop_user_permissions pp
  on pp.shop_user_id = su.id
 and pp.permission_key = 'products'

where su.deleted_at is null

on conflict (
  shop_user_id,
  permission_key
)
do nothing;

-- ------------------------------------------------------------
-- 3. Rebuild role-seed function with the new keys.
-- ------------------------------------------------------------

create or replace function public.billnivo_seed_role_permissions(
  p_shop_id uuid,
  p_staff_id uuid,
  p_role text
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_key text;
  v_enabled boolean;
  v_create boolean;
  v_update boolean;
  v_delete boolean;
begin
  delete from public.shop_user_permissions
  where shop_user_id = p_staff_id;

  foreach v_key in array array[
    'dashboard',
    'counters',
    'purchases',
    'stock',
    'pos',
    'customers',
    'expenses',
    'profit',
    'reports',
    'shops',
    'users',
    'branches',
    'products',
    'brands',
    'units',
    'suppliers',
    'invoices',
    'payments',
    'notifications'
  ]
  loop
    v_enabled :=
      case
        when p_role in ('owner','admin')
          then true

        when p_role = 'manager'
          then v_key = any(array[
            'dashboard',
            'counters',
            'purchases',
            'stock',
            'pos',
            'customers',
            'expenses',
            'reports',
            'products',
            'brands',
            'units',
            'suppliers',
            'invoices',
            'payments',
            'branches',
            'users',
            'notifications'
          ])

        when p_role = 'cashier'
          then v_key = any(array[
            'dashboard',
            'counters',
            'pos',
            'customers',
            'invoices',
            'payments',
            'notifications'
          ])

        when p_role = 'inventory'
          then v_key = any(array[
            'dashboard',
            'purchases',
            'stock',
            'products',
            'brands',
            'units',
            'suppliers',
            'notifications'
          ])

        when p_role = 'accountant'
          then v_key = any(array[
            'dashboard',
            'purchases',
            'expenses',
            'profit',
            'reports',
            'invoices',
            'payments',
            'notifications'
          ])

        else false
      end;

    v_create :=
      case
        when not v_enabled
          then false

        when v_key = 'dashboard'
          then false

        when v_key = 'notifications'
          then p_role in ('owner','admin')

        else true
      end;

    v_update :=
      case
        when not v_enabled
          then false
        when v_key = 'dashboard'
          then false
        else true
      end;

    v_delete :=
      case
        when not v_enabled
          then false

        when v_key = 'notifications'
          then true

        when p_role in ('owner','admin')
          and v_key <> 'dashboard'
          then true

        else false
      end;

    insert into public.shop_user_permissions (
      shop_id,
      shop_user_id,
      permission_key,
      enabled,
      can_view,
      can_create,
      can_update,
      can_delete
    )
    values (
      p_shop_id,
      p_staff_id,
      v_key,
      v_enabled,
      v_enabled,
      v_create,
      v_update,
      v_delete
    )
    on conflict (
      shop_user_id,
      permission_key
    )
    do update set
      enabled = excluded.enabled,
      can_view = excluded.can_view,
      can_create = excluded.can_create,
      can_update = excluded.can_update,
      can_delete = excluded.can_delete,
      updated_at = now();
  end loop;
end;
$$;

-- ------------------------------------------------------------
-- 4. Allow new keys through User permission editor RPC.
-- ------------------------------------------------------------

create or replace function public.billnivo_user_permissions_set(
  p_staff_id uuid,
  p_shop_id uuid,
  p_permissions jsonb
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_actor public.shop_users%rowtype;
  v_target public.shop_users%rowtype;
  v_item jsonb;
  v_key text;
begin
  v_actor :=
    public.billnivo_user_actor(
      p_shop_id,
      'update'
    );

  select *
  into v_target
  from public.shop_users
  where id = p_staff_id
    and shop_id = p_shop_id
    and deleted_at is null
  for update;

  perform public.billnivo_assert_user_target(
    v_actor,
    v_target,
    null
  );

  if v_target.user_id = auth.uid() then
    raise exception
      'You cannot change your own User Management permissions from this screen.';
  end if;

  if v_target.role in ('owner','admin') then
    raise exception
      'Owner and Admin permissions are enforced as full access by role.';
  end if;

  for v_item in
    select *
    from jsonb_array_elements(
      coalesce(
        p_permissions,
        '[]'::jsonb
      )
    )
  loop
    v_key :=
      v_item->>'permission_key';

    if v_key not in (
      'dashboard',
      'counters',
      'purchases',
      'stock',
      'pos',
      'customers',
      'expenses',
      'profit',
      'reports',
      'shops',
      'users',
      'branches',
      'products',
      'brands',
      'units',
      'suppliers',
      'invoices',
      'payments',
      'notifications'
    ) then
      raise exception
        'Invalid permission key.';
    end if;

    insert into public.shop_user_permissions (
      shop_id,
      shop_user_id,
      permission_key,
      enabled,
      can_view,
      can_create,
      can_update,
      can_delete
    )
    values (
      p_shop_id,
      p_staff_id,
      v_key,
      coalesce(
        (v_item->>'enabled')::boolean,
        false
      ),
      coalesce(
        (v_item->>'can_view')::boolean,
        false
      ),
      coalesce(
        (v_item->>'can_create')::boolean,
        false
      ),
      coalesce(
        (v_item->>'can_update')::boolean,
        false
      ),
      coalesce(
        (v_item->>'can_delete')::boolean,
        false
      )
    )
    on conflict (
      shop_user_id,
      permission_key
    )
    do update set
      enabled = excluded.enabled,
      can_view = excluded.can_view,
      can_create = excluded.can_create,
      can_update = excluded.can_update,
      can_delete = excluded.can_delete,
      updated_at = now();
  end loop;
end;
$$;

revoke all on function
  public.billnivo_user_permissions_set(
    uuid,
    uuid,
    jsonb
  )
from public;

grant execute on function
  public.billnivo_user_permissions_set(
    uuid,
    uuid,
    jsonb
  )
to authenticated;

-- ------------------------------------------------------------
-- 5. Brand RLS / RPC authorization now uses brands permission.
-- Products remains fallback only if the dedicated row is absent.
-- ------------------------------------------------------------

create or replace function public.billnivo_can_brand_action(
  p_shop_id uuid,
  p_action text
)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.shop_users su

    left join public.shop_user_permissions dedicated
      on dedicated.shop_user_id = su.id
     and dedicated.permission_key = 'brands'

    left join public.shop_user_permissions fallback
      on fallback.shop_user_id = su.id
     and fallback.permission_key = 'products'

    where su.user_id = auth.uid()
      and su.shop_id = p_shop_id
      and su.is_active = true
      and su.deleted_at is null

      and (
        su.role in ('owner','admin')

        or (
          coalesce(
            dedicated.enabled,
            fallback.enabled,
            false
          ) = true

          and case lower(p_action)
            when 'view'
              then coalesce(
                dedicated.can_view,
                fallback.can_view,
                false
              )

            when 'create'
              then coalesce(
                dedicated.can_create,
                fallback.can_create,
                false
              )

            when 'update'
              then coalesce(
                dedicated.can_update,
                fallback.can_update,
                false
              )

            when 'delete'
              then coalesce(
                dedicated.can_delete,
                fallback.can_delete,
                false
              )

            else false
          end
        )
      )
  );
$$;

revoke all on function
  public.billnivo_can_brand_action(
    uuid,
    text
  )
from public;

grant execute on function
  public.billnivo_can_brand_action(
    uuid,
    text
  )
to authenticated;

-- ------------------------------------------------------------
-- 6. Unit RLS / RPC authorization now uses units permission.
-- ------------------------------------------------------------

create or replace function public.billnivo_can_unit_action(
  p_shop_id uuid,
  p_action text
)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.shop_users su

    left join public.shop_user_permissions dedicated
      on dedicated.shop_user_id = su.id
     and dedicated.permission_key = 'units'

    left join public.shop_user_permissions fallback
      on fallback.shop_user_id = su.id
     and fallback.permission_key = 'products'

    where su.user_id = auth.uid()
      and su.shop_id = p_shop_id
      and su.is_active = true
      and su.deleted_at is null

      and (
        su.role in ('owner','admin')

        or (
          coalesce(
            dedicated.enabled,
            fallback.enabled,
            false
          ) = true

          and case lower(p_action)
            when 'view'
              then coalesce(
                dedicated.can_view,
                fallback.can_view,
                false
              )

            when 'create'
              then coalesce(
                dedicated.can_create,
                fallback.can_create,
                false
              )

            when 'update'
              then coalesce(
                dedicated.can_update,
                fallback.can_update,
                false
              )

            when 'delete'
              then coalesce(
                dedicated.can_delete,
                fallback.can_delete,
                false
              )

            else false
          end
        )
      )
  );
$$;

revoke all on function
  public.billnivo_can_unit_action(
    uuid,
    text
  )
from public;

grant execute on function
  public.billnivo_can_unit_action(
    uuid,
    text
  )
to authenticated;

-- ------------------------------------------------------------
-- 7. Notification permission helper.
-- Notifications remain strictly user-specific.
-- ------------------------------------------------------------

create or replace function public.billnivo_can_notification_action(
  p_shop_user_id uuid,
  p_action text
)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.shop_users su

    left join public.shop_user_permissions p
      on p.shop_user_id = su.id
     and p.permission_key = 'notifications'

    where su.id = p_shop_user_id
      and su.user_id = auth.uid()
      and su.is_active = true
      and su.deleted_at is null

      and (
        su.role in ('owner','admin')

        or (
          coalesce(p.enabled,false) = true

          and case lower(p_action)
            when 'view'
              then coalesce(
                p.can_view,
                false
              )

            when 'create'
              then coalesce(
                p.can_create,
                false
              )

            when 'update'
              then coalesce(
                p.can_update,
                false
              )

            when 'delete'
              then coalesce(
                p.can_delete,
                false
              )

            else false
          end
        )
      )
  );
$$;

revoke all on function
  public.billnivo_can_notification_action(
    uuid,
    text
  )
from public;

grant execute on function
  public.billnivo_can_notification_action(
    uuid,
    text
  )
to authenticated;

-- ------------------------------------------------------------
-- 8. Reapply Notification RLS with the dedicated permission.
-- ------------------------------------------------------------

alter table public.notifications
  enable row level security;

drop policy if exists
  notifications_select_own
on public.notifications;

create policy notifications_select_own
on public.notifications
for select
to authenticated
using (
  public.billnivo_can_notification_action(
    shop_user_id,
    'view'
  )
);

drop policy if exists
  notifications_update_own
on public.notifications;

create policy notifications_update_own
on public.notifications
for update
to authenticated
using (
  public.billnivo_can_notification_action(
    shop_user_id,
    'update'
  )
  or
  public.billnivo_can_notification_action(
    shop_user_id,
    'delete'
  )
)
with check (
  public.billnivo_can_notification_action(
    shop_user_id,
    'update'
  )
  or
  public.billnivo_can_notification_action(
    shop_user_id,
    'delete'
  )
);

-- No browser INSERT policy.
-- Notification creation remains a trusted producer operation.

-- ------------------------------------------------------------
-- 9. Branch selector self-update policy.
--
-- Owner/Admin need to be able to update ONLY their own active
-- membership row so the Header can change working branch.
-- This policy does not give them permission to modify another
-- user's membership through RLS.
-- ------------------------------------------------------------

drop policy if exists
  shop_users_owner_admin_self_branch_update
on public.shop_users;

create policy
  shop_users_owner_admin_self_branch_update
on public.shop_users
for update
to authenticated
using (
  user_id = auth.uid()
  and is_active = true
  and deleted_at is null
  and role in ('owner','admin')
)
with check (
  user_id = auth.uid()
  and is_active = true
  and deleted_at is null
  and role in ('owner','admin')
);

notify pgrst, 'reload schema';
```

# Apply order

Run the new SQL migration **after** the existing Brand, Unit, Notification and Users migrations.

Then generate/update the files from this Markdown.

Run:

```powershell
npm run build
```

Then restart:

```powershell
npm run dev
```

# Verification checklist

1. Dark theme:
   - Open the profile dropdown on mobile and desktop.
   - Background must be dark.
   - Text/icons/borders must remain readable.
   - Sign Out keeps the red destructive style.

2. Notifications:
   - Header Bell opens the real Notification dropdown.
   - Unread count appears when unread notifications exist.
   - `/notifications` appears in the Sidebar.
   - Profile dropdown contains Notification Settings.
   - A user without `notifications.can_view` cannot read Notification Center records.

3. Branch selector:
   - Owner/Admin sees an interactive Header branch dropdown.
   - Can choose All Branches.
   - Can choose an active branch belonging to the same shop.
   - Selection persists because it updates the current authenticated `shop_users.branch_id`.
   - App refreshes and existing server contexts receive the new branch.
   - Non-Owner/Admin cannot change their assignment from the Header.

4. Create User permissions:
   - Existing Create User form automatically shows the expanded permission matrix.
   - Branch Management remains available.
   - Brand Management appears.
   - Unit Management appears.
   - Notifications appears.
   - Each shows Access / View / Create / Update / Delete.

5. Brand / Unit:
   - Brand module checks `brands`.
   - Unit module checks `units`.
   - Owner/Admin retain full access.
   - Existing product permission remains only as a temporary migration fallback.

6. Notification actions:
   - View requires `notifications.can_view`.
   - Mark read/unread and preferences require `notifications.can_update`.
   - Dismiss requires `notifications.can_delete`.
   - Direct browser notification INSERT remains blocked even if the matrix contains `can_create`.
