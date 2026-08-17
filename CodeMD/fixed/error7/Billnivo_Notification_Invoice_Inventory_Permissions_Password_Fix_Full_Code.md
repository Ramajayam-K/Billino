# Billnivo — Permission Navigation, Notification Row, Invoice Actions, Password Reauthentication & Inventory Runtime Fix

## FILES TO CREATE / UPDATE

- UPDATE FILE: `src/types/auth.ts`
- UPDATE FILE: `src/services/auth/user-context.ts`
- NEW FILE: `src/lib/app-navigation.ts`
- UPDATE FILE: `src/components/layout/sidebar.tsx`
- NEW FILE: `src/components/layout/mobile-bottom-nav.tsx`
- NEW FILE: `src/components/layout/access-notice.tsx`
- UPDATE FILE: `src/components/layout/app-shell.tsx`
- UPDATE FILE: `src/services/dashboard-reports/auth.ts`
- UPDATE FILE: `src/components/inventory/inventory-table.tsx`
- UPDATE FILE: `src/components/profile/change-password-dialog.tsx`
- UPDATE FILE: `src/components/notifications/notification-item.tsx`
- UPDATE FILE: `src/components/notifications/notification-manager.tsx`
- NEW FILE: `src/components/invoices/invoice-row-actions.tsx`
- UPDATE FILE: `src/components/invoices/invoice-table.tsx`
- UPDATE FILE: `src/services/invoices/mutations.ts`
- UPDATE FILE: `src/types/invoice-delivery.ts`
- UPDATE FILE: `src/components/invoices/invoice-actions.tsx`

## What was found in `public(1).zip`

1. `inventory-table.tsx` imports `formatNumber()` and `formatMoney()` from `inventory-ui.tsx`, which is a `"use client"` file. The table is a Server Component, so invoking those client exports causes the reported runtime error.
2. The Notification manager places Edit/Delete buttons using an absolute overlay at the top-right of each notification while `NotificationItem` also renders its time and three-dot menu in the same area. This is why the date/time is covered by icons.
3. The Invoice list renders a visual three-dot `<button>` with no click handler or menu state, so it cannot work.
4. The current Sidebar is static and does not inspect `shop_user_permissions`, so users see modules that they cannot view.
5. There is no mobile bottom navigation. This patch generates it from the exact same permission-filtered navigation model as the Sidebar and makes it horizontally scrollable on mobile.
6. `dashboard-reports/auth.ts` is role-only. It throws an Error for unauthorized roles, producing the development Server Runtime Error overlay. This patch switches Dashboard/Reports to module permissions and redirects denied direct navigation with a friendly toast instead of throwing a permission error.
7. Supabase is returning `reauthentication_needed` during secure password change. The supported recovery is `supabase.auth.reauthenticate()` followed by `updateUser({ password, nonce })`. The new dialog automatically enters an OTP verification step when this is required.
8. Invoice delivery already supports `delivery_type = email` in the existing TypeScript type/database model, but there is no Email UI/action/provider. This patch adds an Email action that safely creates a secure invoice link and opens the user's email application as a pre-filled draft. It does not falsely claim that an email provider delivered the message.

## Important permission behavior

- Owner/Admin see all modules.
- Other users see a module in Sidebar/Mobile Bottom Navigation only when `enabled = true` and `can_view = true`.
- Brand/Unit use their dedicated permission first and fall back to `products` for compatibility with older permission rows.
- Direct access to Dashboard/Reports without permission redirects to Sales/POS with a modern error toast instead of a Server 500-style runtime error.
- Create/Update/Delete actions must still be checked on the server. Existing mutation modules already return friendly action results in many places; do not replace those checks with UI-only hiding.

==================================================
UPDATE FILE: src/types/auth.ts
==================================================

File: src/types/auth.ts

```ts
export type AuthRole =
  | "owner"
  | "admin"
  | "manager"
  | "cashier"
  | "inventory"
  | "accountant";

export interface AuthPermission {
  permissionKey: string;
  enabled: boolean;
  canView: boolean;
  canCreate: boolean;
  canUpdate: boolean;
  canDelete: boolean;
}

export interface AuthIdentity {
  userId: string;
  shopUserId: string;
  email: string | null;
  fullName: string;
  role: AuthRole;
  shopId: string;
  shopName: string;
  branchId: string | null;
  branchName: string;
  permissions: AuthPermission[];
}
```

==================================================
UPDATE FILE: src/services/auth/user-context.ts
==================================================

File: src/services/auth/user-context.ts

```ts
import "server-only";

import { createClient } from "@/lib/supabase/server";
import type { AuthIdentity, AuthPermission, AuthRole } from "@/types/auth";

interface RelationName {
  name: string;
}

interface PermissionRow {
  permission_key: string;
  enabled: boolean | null;
  can_view: boolean | null;
  can_create: boolean | null;
  can_update: boolean | null;
  can_delete: boolean | null;
}

function relationName(value: RelationName | RelationName[] | null | undefined) {
  if (Array.isArray(value)) return value[0]?.name ?? null;
  return value?.name ?? null;
}

function mapPermissions(rows: PermissionRow[] | null | undefined): AuthPermission[] {
  return (rows ?? []).map((row) => ({
    permissionKey: row.permission_key,
    enabled: Boolean(row.enabled),
    canView: Boolean(row.can_view),
    canCreate: Boolean(row.can_create),
    canUpdate: Boolean(row.can_update),
    canDelete: Boolean(row.can_delete),
  }));
}

export async function getOptionalAuthIdentity(): Promise<AuthIdentity | null> {
  const supabase = await createClient();
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) return null;

  const { data, error } = await supabase
    .from("shop_users")
    .select(
      "id,shop_id,branch_id,full_name,email,role,is_active,deleted_at,shops!shop_users_shop_id_fkey(name),branches!shop_users_branch_id_fkey(name),shop_user_permissions(permission_key,enabled,can_view,can_create,can_update,can_delete)",
    )
    .eq("user_id", user.id)
    .eq("is_active", true)
    .is("deleted_at", null)
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();

  if (error || !data) return null;

  const shop = data.shops as unknown as RelationName | RelationName[] | null;
  const branch = data.branches as unknown as RelationName | RelationName[] | null;

  return {
    userId: user.id,
    shopUserId: data.id,
    email: data.email ?? user.email ?? null,
    fullName: data.full_name || user.email || "Billnivo User",
    role: data.role as AuthRole,
    shopId: data.shop_id,
    shopName: relationName(shop) ?? "Billnivo Shop",
    branchId: data.branch_id,
    branchName: relationName(branch) ?? "All Branches",
    permissions: mapPermissions(data.shop_user_permissions as PermissionRow[] | null),
  };
}
```

==================================================
NEW FILE: src/lib/app-navigation.ts
==================================================

File: src/lib/app-navigation.ts

```ts
import {
  BarChart3,
  Bell,
  Boxes,
  Building2,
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
  type LucideIcon,
} from "lucide-react";
import type { AuthIdentity } from "@/types/auth";

export interface AppNavigationItem {
  label: string;
  shortLabel: string;
  icon: LucideIcon;
  href: string;
  permissionKey: string;
  fallbackPermissionKey?: string;
}

export const APP_NAVIGATION: AppNavigationItem[] = [
  { label: "Dashboard", shortLabel: "Dashboard", icon: Gauge, href: "/dashboard", permissionKey: "dashboard" },
  { label: "Sales / POS", shortLabel: "POS", icon: ShoppingCart, href: "/sales/pos", permissionKey: "pos" },
  { label: "Products", shortLabel: "Products", icon: Package, href: "/products", permissionKey: "products" },
  { label: "Purchases", shortLabel: "Purchases", icon: Receipt, href: "/purchases", permissionKey: "purchases" },
  { label: "Inventory", shortLabel: "Inventory", icon: Boxes, href: "/inventory", permissionKey: "stock" },
  { label: "Units", shortLabel: "Units", icon: Ruler, href: "/units", permissionKey: "units", fallbackPermissionKey: "products" },
  { label: "Brands", shortLabel: "Brands", icon: Tags, href: "/brands", permissionKey: "brands", fallbackPermissionKey: "products" },
  { label: "Customers", shortLabel: "Customers", icon: Contact, href: "/customers", permissionKey: "customers" },
  { label: "Suppliers", shortLabel: "Suppliers", icon: Truck, href: "/suppliers", permissionKey: "suppliers" },
  { label: "Invoices", shortLabel: "Invoices", icon: FileText, href: "/invoices", permissionKey: "invoices" },
  { label: "Payments", shortLabel: "Payments", icon: CreditCard, href: "/payments", permissionKey: "payments" },
  { label: "Expenses", shortLabel: "Expenses", icon: HandCoins, href: "/expenses", permissionKey: "expenses" },
  { label: "Profit & Loss", shortLabel: "P&L", icon: BarChart3, href: "/profit-loss", permissionKey: "profit" },
  { label: "Reports", shortLabel: "Reports", icon: FileBarChart, href: "/reports", permissionKey: "reports" },
  { label: "Notifications", shortLabel: "Alerts", icon: Bell, href: "/notifications", permissionKey: "notifications" },
  { label: "Shops", shortLabel: "Shops", icon: Building2, href: "/shops", permissionKey: "shops" },
  { label: "Users", shortLabel: "Users", icon: Users, href: "/users", permissionKey: "users" },
  { label: "Branches", shortLabel: "Branches", icon: GitBranch, href: "/branches", permissionKey: "branches" },
];

export function hasViewPermission(identity: AuthIdentity | null, key: string, fallbackKey?: string) {
  if (!identity) return false;
  if (identity.role === "owner" || identity.role === "admin") return true;

  const find = (permissionKey: string) =>
    identity.permissions.find((permission) => permission.permissionKey === permissionKey);

  const primary = find(key);
  if (primary) return primary.enabled && primary.canView;

  if (fallbackKey) {
    const fallback = find(fallbackKey);
    return Boolean(fallback?.enabled && fallback.canView);
  }

  return false;
}

export function visibleNavigation(identity: AuthIdentity | null) {
  return APP_NAVIGATION.filter((item) =>
    hasViewPermission(identity, item.permissionKey, item.fallbackPermissionKey),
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
import { CircleDollarSign, X } from "lucide-react";
import { BillnivoLogo } from "@/components/ui/billnivo-logo";
import { useAuthIdentity } from "@/components/auth/auth-provider";
import { visibleNavigation } from "@/lib/app-navigation";
import { cn } from "@/lib/utils";

export function Sidebar({
  mobileOpen,
  onClose,
}: {
  mobileOpen: boolean;
  onClose: () => void;
}) {
  const pathname = usePathname();
  const identity = useAuthIdentity();
  const navigation = visibleNavigation(identity);

  return (
    <>
      {mobileOpen && (
        <button
          className="fixed inset-0 z-40 bg-slate-950/50 backdrop-blur-[1px] lg:hidden"
          onClick={onClose}
          aria-label="Close navigation"
        />
      )}

      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-50 flex w-[190px] flex-col border-r border-slate-200 bg-white transition-transform duration-200 dark:border-slate-800 dark:bg-[#071521] lg:w-[142px] lg:translate-x-0",
          mobileOpen ? "translate-x-0" : "-translate-x-full",
        )}
      >
        <div className="flex h-14 items-center justify-between px-5">
          <Link href="/" onClick={onClose}>
            <BillnivoLogo />
          </Link>

          <button
            type="button"
            className="grid size-8 place-items-center rounded-md text-slate-500 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800 lg:hidden"
            onClick={onClose}
            aria-label="Close sidebar"
          >
            <X className="size-4" />
          </button>
        </div>

        <nav className="flex-1 space-y-0.5 overflow-y-auto overscroll-contain px-2 py-3">
          {navigation.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href || pathname.startsWith(`${item.href}/`);

            return (
              <Link
                href={item.href}
                key={item.href}
                onClick={onClose}
                className={cn(
                  "flex h-8 items-center gap-2.5 rounded-md px-3 text-[11px] font-medium transition-colors",
                  active
                    ? "bg-gradient-to-r from-indigo-600 to-violet-600 text-white shadow-sm"
                    : "text-slate-500 hover:bg-slate-100 hover:text-slate-950 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white",
                )}
              >
                <Icon className="size-3.5 shrink-0" />
                <span className="truncate">{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="m-3 rounded-xl border border-slate-200 p-3 dark:border-slate-800">
          <div className="flex gap-2">
            <CircleDollarSign className="size-4 text-indigo-500" />
            <div>
              <p className="text-[10px] font-semibold">Need Help?</p>
              <p className="text-[9px] text-slate-400">We&apos;re here for you</p>
            </div>
          </div>
        </div>
      </aside>
    </>
  );
}
```

==================================================
NEW FILE: src/components/layout/mobile-bottom-nav.tsx
==================================================

File: src/components/layout/mobile-bottom-nav.tsx

```tsx
"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuthIdentity } from "@/components/auth/auth-provider";
import { visibleNavigation } from "@/lib/app-navigation";
import { cn } from "@/lib/utils";

export function MobileBottomNav() {
  const pathname = usePathname();
  const identity = useAuthIdentity();
  const items = visibleNavigation(identity);

  if (!identity || !items.length) return null;

  return (
    <nav
      aria-label="Mobile module navigation"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 pb-[max(env(safe-area-inset-bottom),4px)] shadow-[0_-8px_30px_rgba(15,23,42,0.08)] backdrop-blur lg:hidden dark:border-slate-800 dark:bg-[#071521]/95"
    >
      <div className="flex h-14 items-stretch gap-1 overflow-x-auto overscroll-x-contain px-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {items.map((item) => {
          const Icon = item.icon;
          const active = pathname === item.href || pathname.startsWith(`${item.href}/`);

          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "flex min-w-[68px] shrink-0 flex-col items-center justify-center gap-1 rounded-lg px-2 text-[9px] font-medium transition-colors",
                active
                  ? "bg-indigo-50 text-indigo-600 dark:bg-indigo-500/10 dark:text-violet-300"
                  : "text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800",
              )}
            >
              <Icon className="size-4" />
              <span className="max-w-[64px] truncate">{item.shortLabel}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
```

==================================================
NEW FILE: src/components/layout/access-notice.tsx
==================================================

File: src/components/layout/access-notice.tsx

```tsx
"use client";

import { useEffect } from "react";
import { useBillnivo } from "@/providers/billnivo-provider";

export function AccessNotice() {
  const { addToast } = useBillnivo();

  useEffect(() => {
    const url = new URL(window.location.href);
    const denied = url.searchParams.get("accessDenied");
    if (!denied) return;

    addToast(
      "Access not available",
      "error",
      `You do not have permission to view ${denied}. Ask your shop Owner or Admin if you need access.`,
    );

    url.searchParams.delete("accessDenied");
    window.history.replaceState({}, "", `${url.pathname}${url.search}${url.hash}`);
  }, [addToast]);

  return null;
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
import { MobileBottomNav } from "@/components/layout/mobile-bottom-nav";
import { AccessNotice } from "@/components/layout/access-notice";
import { ToastViewport } from "@/components/ui/toast";

function usesInternalShell(pathname: string) {
  return !(
    pathname === "/login" ||
    pathname === "/reset-password" ||
    pathname.startsWith("/auth/") ||
    pathname.startsWith("/invoice-share/")
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [sidebarOpen, setSidebarOpen] = useState(false);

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
      <Sidebar mobileOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />
      <Header onOpenSidebar={() => setSidebarOpen(true)} />

      <main className="min-h-screen min-w-0 overflow-x-clip pb-[calc(3.75rem+env(safe-area-inset-bottom))] pt-14 lg:pb-0 lg:pl-[142px]">
        {children}
      </main>

      <MobileBottomNav />
      <AccessNotice />
      <ToastViewport />
    </div>
  );
}
```

==================================================
UPDATE FILE: src/services/dashboard-reports/auth.ts
==================================================

File: src/services/dashboard-reports/auth.ts

```ts
import "server-only";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { DashboardReportContext, ShopRole } from "@/types/dashboard-reports";

type DashboardPermissionKey = "dashboard" | "reports";

async function resolveContext(permissionKey: DashboardPermissionKey): Promise<DashboardReportContext> {
  const supabase = await createClient();
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) redirect("/login");

  const { data: membership, error } = await supabase
    .from("shop_users")
    .select(
      "id,shop_id,branch_id,role,is_active,full_name,shop_user_permissions(permission_key,enabled,can_view)",
    )
    .eq("user_id", user.id)
    .eq("is_active", true)
    .is("deleted_at", null)
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();

  if (error) {
    console.error("dashboard/report membership lookup failed", error);
    throw new Error("Unable to verify your Billnivo account.");
  }

  if (!membership) {
    throw new Error("No active shop is assigned to this account.");
  }

  const role = membership.role as ShopRole;

  if (role !== "owner" && role !== "admin") {
    const rows = (membership.shop_user_permissions ?? []) as Array<{
      permission_key: string;
      enabled: boolean | null;
      can_view: boolean | null;
    }>;

    const permission = rows.find((row) => row.permission_key === permissionKey);
    const canView = Boolean(permission?.enabled && permission?.can_view);

    if (!canView) {
      const label = permissionKey === "reports" ? "Reports" : "Dashboard";
      redirect(`/sales/pos?accessDenied=${encodeURIComponent(label)}`);
    }
  }

  return {
    userId: user.id,
    shopId: membership.shop_id,
    branchId: membership.branch_id,
    role,
    fullName: membership.full_name,
  };
}

export function requireDashboardContext() {
  return resolveContext("dashboard");
}

export function requireReportsContext() {
  return resolveContext("reports");
}
```

==================================================
UPDATE FILE: src/components/inventory/inventory-table.tsx
==================================================

File: src/components/inventory/inventory-table.tsx

```tsx
import { Eye, MoreVertical } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { InventoryEmptyState, StockStatusBadge } from "@/components/inventory/inventory-ui";
import { formatMoney, formatNumber } from "@/lib/format";
import type { InventoryListItem } from "@/types/inventory";

export function InventoryTable({
  products,
  filtered,
}: {
  products: InventoryListItem[];
  filtered: boolean;
}) {
  if (!products.length) return <InventoryEmptyState filtered={filtered} />;

  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[1080px] border-collapse text-left">
        <thead>
          <tr className="border-b border-slate-200 bg-slate-50/70 text-[9px] uppercase tracking-wide text-slate-400 dark:border-slate-800 dark:bg-slate-950/30">
            {["Product", "SKU", "Category", "Available Stock", "Purchase Cost", "Selling Price", "Stock Investment", "Reorder Level", "Status", "Actions"].map((heading) => (
              <th key={heading} className="whitespace-nowrap px-3 py-3 font-medium">{heading}</th>
            ))}
          </tr>
        </thead>

        <tbody>
          {products.map((product) => (
            <tr key={product.id} className="border-b border-slate-100 text-[11px] last:border-0 hover:bg-slate-50/70 dark:border-slate-800/70 dark:hover:bg-slate-800/30">
              <td className="px-3 py-2.5">
                <Link href={`/inventory/${product.id}`} className="flex items-center gap-2.5">
                  <div className="relative grid size-8 shrink-0 place-items-center overflow-hidden rounded-md bg-slate-100 text-[9px] font-semibold text-slate-400 dark:bg-slate-800">
                    {product.image_url ? (
                      <Image src={product.image_url} alt="" fill sizes="32px" className="object-cover" />
                    ) : (
                      product.name.slice(0, 2).toUpperCase()
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="max-w-[190px] truncate font-medium text-slate-800 dark:text-slate-100">{product.name}</p>
                    {product.barcode && <p className="mt-0.5 max-w-[190px] truncate text-[9px] text-slate-400">{product.barcode}</p>}
                  </div>
                </Link>
              </td>
              <td className="px-3 py-2.5 text-slate-500 dark:text-slate-400">{product.sku || "—"}</td>
              <td className="px-3 py-2.5 text-slate-500 dark:text-slate-400">{product.category_name || "—"}</td>
              <td className="px-3 py-2.5 font-medium">{formatNumber(product.current_stock)} {product.unit_name ?? ""}</td>
              <td className="px-3 py-2.5">{formatMoney(product.purchase_price)}</td>
              <td className="px-3 py-2.5">{formatMoney(product.selling_price)}</td>
              <td className="px-3 py-2.5 font-medium">{formatMoney(product.stock_investment)}</td>
              <td className="px-3 py-2.5">{formatNumber(product.minimum_stock)} {product.unit_name ?? ""}</td>
              <td className="px-3 py-2.5"><StockStatusBadge current={product.current_stock} minimum={product.minimum_stock} /></td>
              <td className="px-3 py-2.5">
                <Link href={`/inventory/${product.id}`} className="inline-flex size-8 items-center justify-center rounded-md border border-slate-200 text-slate-500 hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800" title="View stock detail">
                  <Eye className="size-3.5" />
                  <span className="sr-only">View {product.name}</span>
                </Link>
                <span className="ml-1 inline-flex size-8 items-center justify-center text-slate-300"><MoreVertical className="size-3.5" /></span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
```

==================================================
UPDATE FILE: src/components/profile/change-password-dialog.tsx
==================================================

File: src/components/profile/change-password-dialog.tsx

```tsx
"use client";

import { Check, Eye, EyeOff, KeyRound, LoaderCircle, MailCheck, X } from "lucide-react";
import { FormEvent, useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { useBillnivo } from "@/providers/billnivo-provider";
import { validateNewPassword } from "@/validations/profile";

export function ChangePasswordDialog({ email }: { email: string }) {
  const { addToast } = useBillnivo();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [show, setShow] = useState<Record<string, boolean>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [nextPassword, setNextPassword] = useState("");
  const [pendingPassword, setPendingPassword] = useState("");
  const [nonce, setNonce] = useState("");
  const [step, setStep] = useState<"password" | "reauth">("password");

  useEffect(() => {
    if (!open) return;
    const old = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = old; };
  }, [open]);

  function resetAndClose() {
    if (busy) return;
    setOpen(false);
    setStep("password");
    setErrors({});
    setShow({});
    setNextPassword("");
    setPendingPassword("");
    setNonce("");
  }

  async function requestReauthentication(password: string) {
    const supabase = createClient();
    const { error } = await supabase.auth.reauthenticate();

    if (error) {
      addToast("Unable to verify your account", "error", "We could not send the reauthentication code. Please try again.");
      return false;
    }

    setPendingPassword(password);
    setNonce("");
    setStep("reauth");
    addToast("Verification code sent", "info", `Enter the code sent to ${email}.`);
    return true;
  }

  async function submitPassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;

    const form = new FormData(event.currentTarget);
    const currentPassword = String(form.get("current_password") ?? "");
    const password = String(form.get("new_password") ?? "");
    const confirm = String(form.get("confirm_password") ?? "");
    const validation = validateNewPassword(currentPassword, password, confirm);

    if (Object.keys(validation).length) {
      setErrors(validation);
      return;
    }

    setBusy(true);
    setErrors({});

    try {
      const supabase = createClient();
      const { error } = await supabase.auth.updateUser({
        password,
        current_password: currentPassword,
      });

      if (!error) {
        addToast("Password updated successfully.", "success");
        resetAndClose();
        return;
      }

      const code = String((error as { code?: string }).code ?? "").toLowerCase();
      const message = error.message.toLowerCase();

      if (code === "reauthentication_needed" || message.includes("reauthentication")) {
        await requestReauthentication(password);
        return;
      }

      if (code === "current_password_required" || message.includes("current password required")) {
        setErrors({ currentPassword: "Current password is required." });
        return;
      }

      if (code === "invalid_credentials" || message.includes("incorrect") || message.includes("invalid password")) {
        setErrors({ currentPassword: "Current password is incorrect." });
        return;
      }

      addToast(
        message.includes("session") ? "Your session has expired. Please sign in again." : "Unable to update password. Please try again.",
        "error",
      );
    } finally {
      setBusy(false);
    }
  }

  async function submitNonce(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;

    const code = nonce.replace(/\s/g, "");
    if (!/^\d{6}$/.test(code)) {
      setErrors({ nonce: "Enter the 6-digit verification code." });
      return;
    }

    setBusy(true);
    setErrors({});

    try {
      const supabase = createClient();
      const { error } = await supabase.auth.updateUser({
        password: pendingPassword,
        nonce: code,
      });

      if (error) {
        const errorCode = String((error as { code?: string }).code ?? "").toLowerCase();
        if (errorCode === "reauthentication_not_valid" || error.message.toLowerCase().includes("nonce")) {
          setErrors({ nonce: "The verification code is invalid or expired. Request a new code and try again." });
          return;
        }

        addToast("Unable to update password. Please try again.", "error");
        return;
      }

      addToast("Password updated successfully.", "success");
      resetAndClose();
    } finally {
      setBusy(false);
    }
  }

  const requirements = [
    ["At least 8 characters", nextPassword.length >= 8],
    ["One uppercase letter", /[A-Z]/.test(nextPassword)],
    ["One lowercase letter", /[a-z]/.test(nextPassword)],
    ["One number", /\d/.test(nextPassword)],
  ] as const;

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="h-9 w-full rounded-lg border border-indigo-200 bg-white px-3 text-[10px] font-semibold text-indigo-600 hover:bg-indigo-50 dark:border-indigo-500/30 dark:bg-slate-950 dark:text-violet-300 dark:hover:bg-indigo-500/10">
        Change Password
      </button>

      {open && (
        <>
          <button type="button" onClick={resetAndClose} className="fixed inset-0 z-[70] bg-slate-950/60 backdrop-blur-[2px]" aria-label="Close password dialog" />

          <div className="fixed inset-x-2 bottom-[calc(4.25rem+env(safe-area-inset-bottom))] top-16 z-[75] flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white text-slate-900 shadow-2xl sm:left-1/2 sm:right-auto sm:top-1/2 sm:bottom-auto sm:max-h-[calc(100vh-2rem)] sm:w-[min(760px,calc(100vw-2rem))] sm:-translate-x-1/2 sm:-translate-y-1/2 dark:border-slate-700 dark:bg-[#081925] dark:text-slate-100">
            <header className="flex shrink-0 items-start gap-3 border-b border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#081925]">
              <div className="grid size-9 shrink-0 place-items-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-500/10 dark:text-violet-300">
                {step === "password" ? <KeyRound className="size-4" /> : <MailCheck className="size-4" />}
              </div>
              <div className="min-w-0 flex-1">
                <h2 className="text-base font-bold">{step === "password" ? "Change Password" : "Verify Your Identity"}</h2>
                <p className="mt-1 text-[10px] leading-4 text-slate-500 dark:text-slate-400">
                  {step === "password" ? "Enter your current password and choose a new password." : `Supabase requires recent reauthentication. Enter the 6-digit code sent to ${email}.`}
                </p>
              </div>
              <button type="button" disabled={busy} onClick={resetAndClose} className="grid size-8 place-items-center rounded-lg text-slate-500 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"><X className="size-4" /></button>
            </header>

            {step === "password" ? (
              <form onSubmit={submitPassword} className="flex min-h-0 flex-1 flex-col">
                <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-5">
                  <div className="grid gap-5 md:grid-cols-[minmax(0,1fr)_250px]">
                    <div className="space-y-4">
                      <PasswordField label="Current Password" name="current_password" visible={Boolean(show.current)} toggle={() => setShow((value) => ({ ...value, current: !value.current }))} error={errors.currentPassword} />
                      <PasswordField label="New Password" name="new_password" visible={Boolean(show.new)} toggle={() => setShow((value) => ({ ...value, new: !value.new }))} error={errors.newPassword} change={setNextPassword} />
                      <PasswordField label="Confirm New Password" name="confirm_password" visible={Boolean(show.confirm)} toggle={() => setShow((value) => ({ ...value, confirm: !value.confirm }))} error={errors.confirmPassword} />
                    </div>

                    <aside className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-950/70">
                      <p className="text-[10px] font-semibold">Password must contain:</p>
                      <div className="mt-3 space-y-3">
                        {requirements.map(([label, passed]) => (
                          <p key={label} className={`flex items-center gap-2 text-[9px] ${passed ? "text-emerald-600 dark:text-emerald-300" : "text-slate-500 dark:text-slate-400"}`}>
                            <Check className="size-3.5" />{label}
                          </p>
                        ))}
                      </div>
                    </aside>
                  </div>
                </div>

                <DialogFooter busy={busy} onCancel={resetAndClose} label="Update Password" />
              </form>
            ) : (
              <form onSubmit={submitNonce} className="flex min-h-0 flex-1 flex-col">
                <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-6">
                  <label className="mx-auto block max-w-sm">
                    <span className="mb-2 block text-[10px] font-semibold">Verification Code <span className="text-rose-500">*</span></span>
                    <input
                      value={nonce}
                      onChange={(event) => setNonce(event.target.value.replace(/\D/g, "").slice(0, 6))}
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      placeholder="000000"
                      className="h-12 w-full rounded-xl border border-slate-200 bg-white px-4 text-center text-lg font-semibold tracking-[0.35em] outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/10 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                    />
                    {errors.nonce && <span className="mt-1 block text-[9px] text-rose-500">{errors.nonce}</span>}
                  </label>

                  <button type="button" disabled={busy} onClick={() => void requestReauthentication(pendingPassword)} className="mx-auto mt-4 block text-[10px] font-semibold text-indigo-600 hover:underline dark:text-violet-300">
                    Send a new code
                  </button>
                </div>

                <DialogFooter busy={busy} onCancel={resetAndClose} label="Verify & Update Password" />
              </form>
            )}
          </div>
        </>
      )}
    </>
  );
}

function DialogFooter({ busy, onCancel, label }: { busy: boolean; onCancel: () => void; label: string }) {
  return (
    <footer className="flex shrink-0 flex-col-reverse gap-2 border-t border-slate-200 bg-white p-3 min-[430px]:flex-row min-[430px]:justify-end dark:border-slate-800 dark:bg-[#081925]">
      <button type="button" disabled={busy} onClick={onCancel} className="h-10 rounded-lg border border-slate-200 bg-white px-4 text-[10px] font-semibold dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200">Cancel</button>
      <button type="submit" disabled={busy} className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-indigo-600 to-violet-600 px-4 text-[10px] font-semibold text-white disabled:opacity-60 min-[430px]:min-w-44">
        {busy && <LoaderCircle className="size-3.5 animate-spin" />}{busy ? "Please wait..." : label}
      </button>
    </footer>
  );
}

function PasswordField({ label, name, visible, toggle, error, change }: { label: string; name: string; visible: boolean; toggle: () => void; error?: string; change?: (value: string) => void }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-[10px] font-semibold">{label} <span className="text-rose-500">*</span></span>
      <div className="relative">
        <input
          name={name}
          type={visible ? "text" : "password"}
          autoComplete={name === "current_password" ? "current-password" : "new-password"}
          onChange={(event) => change?.(event.target.value)}
          className={`h-11 w-full rounded-lg border bg-white px-3 pr-10 text-xs outline-none focus:ring-2 dark:bg-slate-950 dark:text-white ${error ? "border-rose-500 focus:ring-rose-500/10" : "border-slate-200 focus:border-indigo-500 focus:ring-indigo-500/10 dark:border-slate-700"}`}
        />
        <button type="button" onClick={toggle} className="absolute right-2 top-1/2 grid size-7 -translate-y-1/2 place-items-center rounded-md text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800">
          {visible ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />}
        </button>
      </div>
      {error && <span className="mt-1 block text-[9px] text-rose-500">{error}</span>}
    </label>
  );
}
```

==================================================
UPDATE FILE: src/components/notifications/notification-item.tsx
==================================================

File: src/components/notifications/notification-item.tsx

```tsx
"use client";

import { Check, ExternalLink, MoreVertical, Pencil, Trash2, Undo2 } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useBillnivo } from "@/providers/billnivo-provider";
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
  const menuRef = useRef<HTMLDivElement>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const href = notificationRelatedHref(notification);

  useEffect(() => {
    const close = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) setMenuOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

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
    if (!window.confirm("Delete this notification?")) return;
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
        <div className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
          <div className="min-w-0">
            <h3 className="truncate text-[11px] font-semibold text-slate-900 dark:text-slate-100">{notification.title}</h3>
            <p className="mt-1 line-clamp-2 text-[10px] leading-4 text-slate-500 dark:text-slate-400">{notification.message}</p>
          </div>

          <div className="flex shrink-0 items-center gap-1">
            <span className="whitespace-nowrap text-[9px] text-slate-400">{relativeTime(notification.created_at)}</span>

            {!compact && (
              <div ref={menuRef} className="relative">
                <button type="button" disabled={busy} onClick={() => setMenuOpen((value) => !value)} className="grid size-8 place-items-center rounded-lg text-slate-400 hover:bg-slate-100 disabled:opacity-50 dark:hover:bg-slate-800" aria-label="Notification actions">
                  <MoreVertical className="size-4" />
                </button>

                {menuOpen && (
                  <div className="absolute right-0 top-8 z-30 w-44 overflow-hidden rounded-xl border border-slate-200 bg-white p-1.5 text-slate-800 shadow-xl dark:border-slate-700 dark:bg-[#0d2030] dark:text-slate-100">
                    {canUpdate && (
                      <button type="button" onClick={() => { setMenuOpen(false); void setRead(!notification.is_read); }} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-[10px] hover:bg-slate-50 dark:hover:bg-slate-800">
                        {notification.is_read ? <Undo2 className="size-3.5" /> : <Check className="size-3.5" />}
                        {notification.is_read ? "Mark as unread" : "Mark as read"}
                      </button>
                    )}

                    {canUpdate && onEdit && (
                      <button type="button" onClick={() => { setMenuOpen(false); onEdit(); }} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-[10px] hover:bg-slate-50 dark:hover:bg-slate-800">
                        <Pencil className="size-3.5" />Edit notification
                      </button>
                    )}

                    {canDelete && (
                      <button type="button" onClick={() => { setMenuOpen(false); void dismiss(); }} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-[10px] text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-500/10">
                        <Trash2 className="size-3.5" />Delete
                      </button>
                    )}
                  </div>
                )}
              </div>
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
```

==================================================
UPDATE FILE: src/components/notifications/notification-manager.tsx
==================================================

File: src/components/notifications/notification-manager.tsx

```tsx
"use client";

import { CheckCheck, LoaderCircle, Plus, Trash2, Undo2, X } from "lucide-react";
import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { useBillnivo } from "@/providers/billnivo-provider";
import { NotificationItem } from "@/components/notifications/notification-item";
import { NotificationEmpty } from "@/components/notifications/notification-ui";
import {
  bulkDeleteNotificationsAction,
  bulkSetNotificationReadAction,
  createNotificationAction,
  deleteAllNotificationsAction,
  updateNotificationAction,
} from "@/services/notifications/mutations";
import type { NotificationBranchOption, NotificationRecord } from "@/types/notification";
import type { NotificationModulePermission } from "@/services/notifications/auth";

export function NotificationManager({ notifications, branches, permission, unreadOnly }: { notifications: NotificationRecord[]; branches: NotificationBranchOption[]; permission: NotificationModulePermission; unreadOnly: boolean }) {
  const router = useRouter();
  const { addToast } = useBillnivo();
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [editing, setEditing] = useState<NotificationRecord | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const allSelected = notifications.length > 0 && notifications.every((item) => selected.has(item.id));
  const toggleAll = () => setSelected(allSelected ? new Set() : new Set(notifications.map((item) => item.id)));
  const toggle = (id: string, checked: boolean) => setSelected((current) => { const next = new Set(current); checked ? next.add(id) : next.delete(id); return next; });

  async function run(action: () => Promise<{ ok: boolean; message: string }>) {
    if (busy) return;
    setBusy(true);
    try {
      const response = await action();
      addToast(response.message, response.ok ? "success" : "error");
      if (response.ok) { setSelected(new Set()); router.refresh(); }
    } finally { setBusy(false); }
  }

  return (
    <>
      <div className="flex flex-col gap-2 border-b border-slate-200 bg-slate-50/60 p-3 md:flex-row md:items-center md:justify-between dark:border-slate-800 dark:bg-slate-900/20">
        <div className="flex flex-wrap items-center gap-2">
          {notifications.length > 0 && (
            <label className="inline-flex h-9 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-[10px] font-semibold dark:border-slate-700 dark:bg-slate-950">
              <input type="checkbox" checked={allSelected} onChange={toggleAll} className="size-4 accent-indigo-600" />Select page
            </label>
          )}
          {selected.size > 0 && <span className="rounded-lg bg-indigo-50 px-3 py-2 text-[10px] font-semibold text-indigo-600 dark:bg-indigo-500/10 dark:text-violet-300">{selected.size} selected</span>}
        </div>

        <div className="flex flex-wrap gap-2">
          {permission.canUpdate && selected.size > 0 && (
            <>
              <button disabled={busy} onClick={() => void run(() => bulkSetNotificationReadAction([...selected], true))} className="inline-flex h-9 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-[10px] font-semibold hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:hover:bg-slate-800"><CheckCheck className="size-3.5" />Read</button>
              <button disabled={busy} onClick={() => void run(() => bulkSetNotificationReadAction([...selected], false))} className="inline-flex h-9 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-[10px] font-semibold hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:hover:bg-slate-800"><Undo2 className="size-3.5" />Unread</button>
            </>
          )}
          {permission.canDelete && selected.size > 0 && <button disabled={busy} onClick={() => window.confirm("Delete selected notifications?") && void run(() => bulkDeleteNotificationsAction([...selected]))} className="inline-flex h-9 items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 text-[10px] font-semibold text-rose-600 dark:border-rose-500/20 dark:bg-rose-500/10 dark:text-rose-300"><Trash2 className="size-3.5" />Delete selected</button>}
          {permission.canDelete && notifications.length > 0 && <button disabled={busy} onClick={() => window.confirm("Delete all notifications?") && void run(deleteAllNotificationsAction)} className="inline-flex h-9 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-[10px] font-semibold text-rose-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-rose-300 dark:hover:bg-slate-800"><Trash2 className="size-3.5" />Delete all</button>}
          {permission.canCreate && <button onClick={() => setCreateOpen(true)} className="inline-flex h-9 items-center gap-2 rounded-lg bg-gradient-to-r from-indigo-600 to-violet-600 px-3 text-[10px] font-semibold text-white"><Plus className="size-3.5" />Create Notification</button>}
        </div>
      </div>

      {notifications.length ? notifications.map((notification) => (
        <div key={notification.id} className="grid grid-cols-[36px_minmax(0,1fr)] border-b border-slate-100 last:border-0 dark:border-slate-800">
          <label className="flex items-start justify-center pt-5">
            <input type="checkbox" checked={selected.has(notification.id)} onChange={(event) => toggle(notification.id, event.target.checked)} className="size-4 accent-indigo-600" aria-label={`Select ${notification.title}`} />
          </label>
          <NotificationItem
            notification={notification}
            canUpdate={permission.canUpdate}
            canDelete={permission.canDelete}
            onEdit={permission.canUpdate ? () => setEditing(notification) : undefined}
            onDelete={permission.canDelete ? () => { if (window.confirm("Delete this notification?")) void run(() => bulkDeleteNotificationsAction([notification.id])); } : undefined}
          />
        </div>
      )) : <NotificationEmpty unreadOnly={unreadOnly} />}

      <NotificationForm open={createOpen} onClose={() => setCreateOpen(false)} branches={branches} />
      <NotificationForm open={Boolean(editing)} onClose={() => setEditing(null)} branches={branches} notification={editing} />
    </>
  );
}

function NotificationForm({ open, onClose, branches, notification }: { open: boolean; onClose: () => void; branches: NotificationBranchOption[]; notification?: NotificationRecord | null }) {
  const router = useRouter();
  const { addToast } = useBillnivo();
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  if (!open) return null;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true); setErrors({});
    try {
      const response = notification
        ? await updateNotificationAction(notification.id, new FormData(event.currentTarget))
        : await createNotificationAction(new FormData(event.currentTarget));
      if (!response.ok) { setErrors(response.fieldErrors ?? {}); addToast(response.message, "error"); return; }
      addToast(response.message, "success"); onClose(); router.refresh();
    } finally { setBusy(false); }
  }

  const input = "h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100";

  return (
    <>
      <button type="button" onClick={() => !busy && onClose()} className="fixed inset-0 z-[80] bg-slate-950/60 backdrop-blur-[2px]" />
      <div className="fixed inset-x-2 bottom-[calc(4.25rem+env(safe-area-inset-bottom))] top-16 z-[85] flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white text-slate-900 shadow-2xl sm:left-1/2 sm:right-auto sm:top-1/2 sm:bottom-auto sm:max-h-[calc(100vh-2rem)] sm:w-[min(620px,calc(100vw-2rem))] sm:-translate-x-1/2 sm:-translate-y-1/2 dark:border-slate-700 dark:bg-[#081925] dark:text-slate-100">
        <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
          <header className="flex shrink-0 items-center border-b border-slate-200 p-4 dark:border-slate-800">
            <div className="flex-1"><h2 className="text-base font-bold">{notification ? "Edit Notification" : "Create Notification"}</h2><p className="mt-1 text-[10px] text-slate-400">Manual in-app notification for your account.</p></div>
            <button type="button" onClick={onClose} className="grid size-8 place-items-center rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"><X className="size-4" /></button>
          </header>
          <div className="min-h-0 flex-1 overflow-y-auto p-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Title" error={errors.title} wide><input name="title" defaultValue={notification?.title ?? ""} className={input} /></Field>
              <Field label="Category"><select name="category" defaultValue={notification?.category ?? "system"} className={input}>{["inventory","sales","purchases","payments","expenses","users","branches","system"].map((value) => <option key={value} value={value}>{value}</option>)}</select></Field>
              <Field label="Priority"><select name="priority" defaultValue={notification?.priority ?? "normal"} className={input}>{["low","normal","high","critical"].map((value) => <option key={value} value={value}>{value}</option>)}</select></Field>
              <Field label="Branch" wide><select name="branch_id" defaultValue={notification?.branch_id ?? ""} className={input}><option value="">All / none</option>{branches.map((branch) => <option key={branch.id} value={branch.id}>{branch.name}</option>)}</select></Field>
              <Field label="Message" error={errors.message} wide><textarea name="message" defaultValue={notification?.message ?? ""} rows={6} className="w-full rounded-lg border border-slate-200 bg-white p-3 text-xs text-slate-900 outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100" /></Field>
            </div>
          </div>
          <footer className="flex shrink-0 flex-col-reverse gap-2 border-t border-slate-200 p-3 min-[430px]:flex-row min-[430px]:justify-end dark:border-slate-800">
            <button type="button" onClick={onClose} className="h-10 rounded-lg border border-slate-200 bg-white px-4 text-[10px] font-semibold dark:border-slate-700 dark:bg-slate-950">Cancel</button>
            <button type="submit" disabled={busy} className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-indigo-600 to-violet-600 px-4 text-[10px] font-semibold text-white disabled:opacity-60">{busy && <LoaderCircle className="size-3.5 animate-spin" />}{busy ? "Saving..." : notification ? "Update Notification" : "Create Notification"}</button>
          </footer>
        </form>
      </div>
    </>
  );
}

function Field({ label, error, wide, children }: { label: string; error?: string; wide?: boolean; children: React.ReactNode }) {
  return <label className={wide ? "sm:col-span-2" : ""}><span className="mb-1.5 block text-[10px] font-semibold">{label}</span>{children}{error && <span className="mt-1 block text-[9px] text-rose-500">{error}</span>}</label>;
}
```

==================================================
UPDATE FILE: src/types/invoice-delivery.ts
==================================================

File: src/types/invoice-delivery.ts

```ts
export type InvoicePaymentStatus = "paid" | "partial" | "unpaid" | "refunded";
export type InvoiceStatus = "draft" | "held" | "completed" | "cancelled";
export type InvoiceDeliveryStatus = "pending" | "processing" | "sent" | "delivered" | "failed";
export type InvoiceDeliveryType = "whatsapp" | "sms" | "email" | "print" | "pdf";
export type PrintFormat = "a4" | "a5" | "80mm" | "58mm";

export type ShopRole = "owner" | "admin" | "manager" | "cashier" | "inventory" | "accountant";

export interface InvoiceShopContext {
  userId: string;
  shopId: string;
  branchId: string | null;
  role: ShopRole;
}

export interface InvoiceListFilters {
  query?: string;
  paymentStatus?: InvoicePaymentStatus | "all";
  status?: InvoiceStatus | "all";
  dateFrom?: string;
  dateTo?: string;
  page?: number;
  pageSize?: number;
}

export interface InvoiceListItem {
  id: string;
  invoice_number: string;
  invoice_date: string;
  customer_id: string | null;
  customer_name: string | null;
  customer_mobile: string | null;
  total_amount: string;
  paid_amount: string;
  due_amount: string;
  payment_status: InvoicePaymentStatus;
  status: InvoiceStatus;
  item_count: number;
  delivery_count: number;
  last_delivery_status: InvoiceDeliveryStatus | null;
  total_count: number;
}

export interface InvoiceListResult {
  invoices: InvoiceListItem[];
  count: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface InvoiceItemDetail { id: string; product_id: string | null; product_name: string; sku: string | null; quantity: string; cost_price: string; selling_price: string; discount_amount: string; tax_rate: string; tax_amount: string; line_total: string; }
export interface InvoicePaymentDetail { id: string; payment_number: string | null; payment_method: "cash" | "upi" | "card" | "bank" | "credit" | "wallet"; amount: string; reference_number: string | null; status: "pending" | "completed" | "failed" | "refunded"; payment_date: string; }
export interface InvoiceDeliveryDetail { id: string; delivery_type: InvoiceDeliveryType; recipient: string | null; message: string | null; status: InvoiceDeliveryStatus; provider_message_id: string | null; error_message: string | null; sent_at: string | null; created_at: string; document_included?: boolean; link_included?: boolean; }

export interface InvoiceDetail {
  id: string; shop_id: string; branch_id: string | null; customer_id: string | null; invoice_number: string; invoice_date: string; subtotal: string; item_discount: string; invoice_discount: string; tax_amount: string; round_off: string; total_amount: string; paid_amount: string; due_amount: string; payment_status: InvoicePaymentStatus; status: InvoiceStatus; notes: string | null; created_by: string | null; created_at: string; updated_at: string;
  shop: { name: string; owner_name: string | null; mobile: string | null; email: string | null; gst_number: string | null; tax_number: string | null; address: string | null; city: string | null; state: string | null; country: string | null; postal_code: string | null; currency: string | null; logo_url: string | null; };
  branch: { name: string; code: string | null; mobile: string | null; email: string | null; address: string | null; city: string | null; state: string | null; postal_code: string | null; } | null;
  customer: { name: string; mobile: string | null; email: string | null; gst_number: string | null; tax_number: string | null; address: string | null; } | null;
  cashier: { full_name: string } | null;
  items: InvoiceItemDetail[];
  payments: InvoicePaymentDetail[];
  deliveries: InvoiceDeliveryDetail[];
}

export interface SharedInvoicePayload { invoice: InvoiceDetail; expiresAt: string; }
export interface WhatsAppInvoiceInput { invoiceId: string; mobile: string; message: string; sendLink: boolean; attachPdf: boolean; }

export type InvoiceActionResult =
  | { ok: true; message: string; url?: string; deliveryId?: string; recipient?: string }
  | { ok: false; message: string; fieldErrors?: Record<string, string> };
```

==================================================
UPDATE FILE: src/services/invoices/mutations.ts
==================================================

File: src/services/invoices/mutations.ts

```ts
"use server";

import crypto from "node:crypto";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { buildAbsoluteUrl, createShareToken, hashShareToken } from "@/lib/invoices/share-token";
import { requireInvoiceContext } from "@/services/invoices/auth";
import { validateWhatsAppInvoice } from "@/validations/invoice-delivery";
import type { InvoiceActionResult, WhatsAppInvoiceInput } from "@/types/invoice-delivery";

function friendly(error: unknown, fallback: string) {
  const message = error instanceof Error ? error.message : String(error ?? "");
  const lower = message.toLowerCase();
  if (lower.includes("permission") || lower.includes("row-level security")) return "You do not have permission to perform this action.";
  if (lower.includes("invoice not found")) return "Invoice could not be found.";
  if (lower.includes("mobile")) return "Enter a valid WhatsApp mobile number.";
  return fallback;
}

async function ensureInvoiceOwned(invoiceId: string) {
  const context = await requireInvoiceContext("deliver");
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("invoices")
    .select("id,invoice_number,customer_id,customers(email,name)")
    .eq("shop_id", context.shopId)
    .eq("id", invoiceId)
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new Error("Invoice not found.");
  return { context, supabase, invoice: data };
}

export async function createInvoiceShareAction(invoiceId: string): Promise<InvoiceActionResult> {
  try {
    const { context, supabase } = await ensureInvoiceOwned(invoiceId);
    const token = createShareToken();
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
    const { data, error } = await supabase.from("invoice_deliveries").insert({
      shop_id: context.shopId,
      invoice_id: invoiceId,
      delivery_type: "pdf",
      recipient: null,
      message: "Secure invoice share link generated",
      status: "sent",
      provider_message_id: `share_${crypto.randomUUID()}`,
      sent_at: new Date().toISOString(),
      share_token_hash: hashShareToken(token),
      share_expires_at: expiresAt,
      document_included: false,
      link_included: true,
    }).select("id").single();
    if (error) throw error;
    revalidatePath(`/invoices/${invoiceId}`);
    return { ok: true, message: "Secure invoice link created.", url: buildAbsoluteUrl(`/invoice-share/${invoiceId}?token=${encodeURIComponent(token)}`), deliveryId: data.id };
  } catch (error) {
    console.error("Create invoice share failed", error);
    return { ok: false, message: friendly(error, "Unable to create invoice link.") };
  }
}

export async function prepareInvoiceEmailAction(invoiceId: string): Promise<InvoiceActionResult> {
  try {
    const { context, supabase, invoice } = await ensureInvoiceOwned(invoiceId);
    const customer = Array.isArray(invoice.customers) ? invoice.customers[0] : invoice.customers;
    const email = (customer as { email?: string | null; name?: string | null } | null)?.email?.trim();

    if (!email) return { ok: false, message: "This customer does not have an email address." };

    const token = createShareToken();
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
    const shareUrl = buildAbsoluteUrl(`/invoice-share/${invoice.id}?token=${encodeURIComponent(token)}`);
    const subject = `Invoice ${invoice.invoice_number}`;
    const body = `Hello ${(customer as { name?: string | null } | null)?.name ?? "Customer"},\n\nYour Billnivo invoice ${invoice.invoice_number} is available here:\n${shareUrl}\n\nThis secure link expires in 7 days.`;

    const { data: delivery, error } = await supabase.from("invoice_deliveries").insert({
      shop_id: context.shopId,
      invoice_id: invoice.id,
      delivery_type: "email",
      recipient: email,
      message: body,
      status: "pending",
      share_token_hash: hashShareToken(token),
      share_expires_at: expiresAt,
      document_included: false,
      link_included: true,
    }).select("id").single();

    if (error) throw error;

    const mailto = `mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    revalidatePath(`/invoices/${invoice.id}`);
    revalidatePath("/invoices");

    return { ok: true, message: "Email draft prepared.", url: mailto, deliveryId: delivery.id, recipient: email };
  } catch (error) {
    console.error("Prepare invoice email failed", error);
    return { ok: false, message: friendly(error, "Unable to prepare invoice email.") };
  }
}

export async function recordInvoiceDeliveryAction(invoiceId: string, type: "print" | "pdf"): Promise<InvoiceActionResult> {
  try {
    const { context, supabase } = await ensureInvoiceOwned(invoiceId);
    const { error } = await supabase.from("invoice_deliveries").insert({ shop_id: context.shopId, invoice_id: invoiceId, delivery_type: type, recipient: null, message: type === "print" ? "Print dialog opened" : "Invoice PDF generated", status: "sent", sent_at: new Date().toISOString(), document_included: type === "pdf", link_included: false });
    if (error) throw error;
    revalidatePath(`/invoices/${invoiceId}`);
    return { ok: true, message: type === "print" ? "Print dialog opened." : "PDF generated successfully." };
  } catch (error) {
    return { ok: false, message: friendly(error, "Unable to record invoice action.") };
  }
}

async function graphSend(to: string, payload: Record<string, unknown>) {
  const accessToken = process.env.WHATSAPP_ACCESS_TOKEN;
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID;
  const version = process.env.WHATSAPP_GRAPH_API_VERSION;
  if (!accessToken || !phoneNumberId || !version) throw new Error("WhatsApp Business API is not configured on the server.");
  const response = await fetch(`https://graph.facebook.com/${version}/${phoneNumberId}/messages`, { method: "POST", headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" }, body: JSON.stringify({ messaging_product: "whatsapp", recipient_type: "individual", to: to.replace(/^\+/, ""), ...payload }), cache: "no-store" });
  const result = (await response.json()) as { messages?: Array<{ id?: string }>; error?: { message?: string } };
  if (!response.ok) throw new Error(result.error?.message || "WhatsApp provider rejected the request.");
  return result.messages?.[0]?.id ?? null;
}

export async function sendInvoiceWhatsAppAction(input: WhatsAppInvoiceInput): Promise<InvoiceActionResult> {
  let deliveryId: string | null = null;
  try {
    const parsed = validateWhatsAppInvoice(input);
    if (!parsed.data) return { ok: false, message: "Please correct the highlighted fields.", fieldErrors: parsed.errors };
    const { context, supabase, invoice } = await ensureInvoiceOwned(parsed.data.invoiceId);
    const token = createShareToken(); const tokenHash = hashShareToken(token); const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
    const shareUrl = buildAbsoluteUrl(`/invoice-share/${invoice.id}?token=${encodeURIComponent(token)}`);
    const pdfUrl = buildAbsoluteUrl(`/invoice-share/${invoice.id}/pdf?token=${encodeURIComponent(token)}&format=a4`);
    const { data: delivery, error: insertError } = await supabase.from("invoice_deliveries").insert({ shop_id: context.shopId, invoice_id: invoice.id, delivery_type: "whatsapp", recipient: parsed.data.mobile, message: parsed.data.message, status: "processing", share_token_hash: tokenHash, share_expires_at: expiresAt, document_included: parsed.data.attachPdf, link_included: parsed.data.sendLink }).select("id").single();
    if (insertError) throw insertError; deliveryId = delivery.id;
    const body = parsed.data.sendLink ? `${parsed.data.message}\n\nInvoice: ${shareUrl}` : parsed.data.message;
    const providerMessageId = parsed.data.attachPdf ? await graphSend(parsed.data.mobile, { type: "document", document: { link: pdfUrl, filename: `${invoice.invoice_number}.pdf`, caption: body.slice(0, 1024) } }) : await graphSend(parsed.data.mobile, { type: "text", text: { preview_url: true, body } });
    const { error: updateError } = await supabase.from("invoice_deliveries").update({ status: "sent", provider_message_id: providerMessageId, sent_at: new Date().toISOString(), error_message: null }).eq("shop_id", context.shopId).eq("id", delivery.id);
    if (updateError) throw updateError;
    revalidatePath(`/invoices/${invoice.id}`); revalidatePath("/invoices");
    return { ok: true, message: "Invoice sent successfully via WhatsApp.", url: shareUrl, deliveryId: delivery.id };
  } catch (error) {
    console.error("WhatsApp invoice send failed", error);
    if (deliveryId) {
      try {
        const { context } = await requireInvoiceContext("deliver"); const supabase = await createClient();
        await supabase.from("invoice_deliveries").update({ status: "failed", error_message: error instanceof Error ? error.message.slice(0, 500) : "Unknown provider error" }).eq("shop_id", context.shopId).eq("id", deliveryId);
      } catch (secondary) { console.error("Unable to mark WhatsApp delivery failed", secondary); }
    }
    return { ok: false, message: friendly(error, "Unable to send invoice via WhatsApp. Please try again.") };
  }
}
```

==================================================
NEW FILE: src/components/invoices/invoice-row-actions.tsx
==================================================

File: src/components/invoices/invoice-row-actions.tsx

```tsx
"use client";

import { Copy, Download, Eye, Mail, MoreHorizontal, Printer } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useBillnivo } from "@/providers/billnivo-provider";
import { createInvoiceShareAction, prepareInvoiceEmailAction, recordInvoiceDeliveryAction } from "@/services/invoices/mutations";

export function InvoiceRowActions({ invoiceId }: { invoiceId: string }) {
  const { addToast } = useBillnivo();
  const ref = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    const close = (event: MouseEvent) => {
      if (ref.current && !ref.current.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  async function download() {
    setBusy("pdf");
    try {
      const result = await recordInvoiceDeliveryAction(invoiceId, "pdf");
      if (!result.ok) { addToast(result.message, "error"); return; }
      window.location.href = `/invoices/${invoiceId}/pdf?format=a4`;
    } finally { setBusy(null); setOpen(false); }
  }

  async function copyLink() {
    setBusy("link");
    try {
      const result = await createInvoiceShareAction(invoiceId);
      if (!result.ok || !result.url) { addToast(result.message, "error"); return; }
      await navigator.clipboard.writeText(result.url);
      addToast("Invoice link copied", "success", "A secure 7-day invoice link was copied.");
    } finally { setBusy(null); setOpen(false); }
  }

  async function email() {
    setBusy("email");
    try {
      const result = await prepareInvoiceEmailAction(invoiceId);
      if (!result.ok || !result.url) { addToast(result.message, "error"); return; }
      addToast("Email draft ready", "success", `Opening your email application for ${result.recipient ?? "the customer"}.`);
      window.location.href = result.url;
    } finally { setBusy(null); setOpen(false); }
  }

  return (
    <div ref={ref} className="relative flex justify-end gap-1">
      <Link href={`/invoices/${invoiceId}`} title="View invoice" className="inline-flex size-8 items-center justify-center rounded-md border border-slate-200 text-slate-500 hover:bg-slate-50 hover:text-indigo-600 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-violet-300">
        <Eye className="size-3.5" />
      </Link>

      <button type="button" onClick={() => setOpen((value) => !value)} className="inline-flex size-8 items-center justify-center rounded-md border border-slate-200 text-slate-500 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800" aria-label="Invoice actions" aria-expanded={open}>
        <MoreHorizontal className="size-3.5" />
      </button>

      {open && (
        <div className="absolute right-0 top-9 z-40 w-48 overflow-hidden rounded-xl border border-slate-200 bg-white p-1.5 text-left shadow-xl dark:border-slate-700 dark:bg-[#0d2030]">
          <Link href={`/invoices/${invoiceId}`} onClick={() => setOpen(false)} className="flex items-center gap-2 rounded-lg px-3 py-2 text-[10px] hover:bg-slate-50 dark:hover:bg-slate-800"><Eye className="size-3.5" />View invoice</Link>
          <Link href={`/invoices/${invoiceId}/print`} target="_blank" onClick={() => setOpen(false)} className="flex items-center gap-2 rounded-lg px-3 py-2 text-[10px] hover:bg-slate-50 dark:hover:bg-slate-800"><Printer className="size-3.5" />Print</Link>
          <button disabled={Boolean(busy)} onClick={() => void download()} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-[10px] hover:bg-slate-50 disabled:opacity-50 dark:hover:bg-slate-800"><Download className="size-3.5" />Download PDF</button>
          <button disabled={Boolean(busy)} onClick={() => void email()} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-[10px] hover:bg-slate-50 disabled:opacity-50 dark:hover:bg-slate-800"><Mail className="size-3.5" />Email invoice</button>
          <button disabled={Boolean(busy)} onClick={() => void copyLink()} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-[10px] hover:bg-slate-50 disabled:opacity-50 dark:hover:bg-slate-800"><Copy className="size-3.5" />Copy secure link</button>
        </div>
      )}
    </div>
  );
}
```

==================================================
UPDATE FILE: src/components/invoices/invoice-table.tsx
==================================================

File: src/components/invoices/invoice-table.tsx

```tsx
import Link from "next/link";
import { MessageCircle } from "lucide-react";
import { money } from "@/lib/money";
import type { InvoiceListItem } from "@/types/invoice-delivery";
import { EmptyInvoices, InvoicePaymentBadge, InvoiceStatusBadge } from "@/components/invoices/invoice-ui";
import { InvoiceRowActions } from "@/components/invoices/invoice-row-actions";

export function InvoiceTable({ invoices }: { invoices: InvoiceListItem[] }) {
  if (!invoices.length) return <EmptyInvoices />;

  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[1120px] text-left">
        <thead className="border-y border-slate-200 bg-slate-50/80 text-[10px] uppercase tracking-wide text-slate-400 dark:border-slate-800 dark:bg-slate-950/40">
          <tr>
            {[
              "Invoice", "Date", "Customer", "Total", "Paid", "Due", "Payment", "Status", "Delivery", "Actions",
            ].map((heading, index) => (
              <th key={heading} className={`px-4 py-3 font-semibold ${index >= 3 && index <= 5 ? "text-right" : ""} ${heading === "Actions" ? "text-right" : ""}`}>{heading}</th>
            ))}
          </tr>
        </thead>

        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
          {invoices.map((invoice) => (
            <tr key={invoice.id} className="text-xs transition-colors hover:bg-slate-50/70 dark:hover:bg-slate-800/35">
              <td className="px-4 py-3">
                <Link href={`/invoices/${invoice.id}`} className="font-semibold text-slate-800 hover:text-indigo-600 dark:text-slate-100 dark:hover:text-violet-300">{invoice.invoice_number}</Link>
                <div className="mt-0.5 text-[10px] text-slate-400">{invoice.item_count} item{invoice.item_count === 1 ? "" : "s"}</div>
              </td>
              <td className="whitespace-nowrap px-4 py-3 text-slate-500 dark:text-slate-300">{new Date(invoice.invoice_date).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}</td>
              <td className="px-4 py-3"><div className="font-medium">{invoice.customer_name ?? "Walk-in Customer"}</div><div className="text-[10px] text-slate-400">{invoice.customer_mobile ?? "No mobile"}</div></td>
              <td className="px-4 py-3 text-right font-semibold">{money(invoice.total_amount)}</td>
              <td className="px-4 py-3 text-right font-medium text-emerald-600 dark:text-emerald-400">{money(invoice.paid_amount)}</td>
              <td className="px-4 py-3 text-right font-medium text-rose-500">{money(invoice.due_amount)}</td>
              <td className="px-4 py-3"><InvoicePaymentBadge status={invoice.payment_status} /></td>
              <td className="px-4 py-3"><InvoiceStatusBadge status={invoice.status} /></td>
              <td className="px-4 py-3"><div className="flex items-center gap-1 text-[10px] text-slate-400"><MessageCircle className="size-3" />{invoice.delivery_count}{invoice.last_delivery_status ? ` · ${invoice.last_delivery_status}` : ""}</div></td>
              <td className="px-4 py-3"><InvoiceRowActions invoiceId={invoice.id} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
```

==================================================
UPDATE FILE: src/components/invoices/invoice-actions.tsx
==================================================

File: src/components/invoices/invoice-actions.tsx

```tsx
"use client";

import { useState } from "react";
import { Copy, Download, Mail, MessageCircle, Printer, Share2 } from "lucide-react";
import { Button } from "@/components/ui/primitives";
import { PrintDialog } from "@/components/invoices/print-dialog";
import { WhatsAppDialog } from "@/components/invoices/whatsapp-dialog";
import { createInvoiceShareAction, prepareInvoiceEmailAction, recordInvoiceDeliveryAction } from "@/services/invoices/mutations";
import type { InvoiceDetail } from "@/types/invoice-delivery";
import { useBillnivo } from "@/providers/billnivo-provider";

export function InvoiceActions({ invoice }: { invoice: InvoiceDetail }) {
  const [printOpen, setPrintOpen] = useState(false);
  const [whatsAppOpen, setWhatsAppOpen] = useState(false);
  const [busy, setBusy] = useState<"pdf" | "link" | "email" | null>(null);
  const { addToast } = useBillnivo();

  async function downloadPdf() {
    setBusy("pdf");
    try {
      const result = await recordInvoiceDeliveryAction(invoice.id, "pdf");
      if (!result.ok) { addToast(result.message, "error"); return; }
      window.location.href = `/invoices/${invoice.id}/pdf?format=a4`;
      addToast("PDF ready", "success", "Your invoice PDF download has started.");
    } finally { setBusy(null); }
  }

  async function copyLink() {
    setBusy("link");
    try {
      const result = await createInvoiceShareAction(invoice.id);
      if (!result.ok || !result.url) { addToast(result.message, "error"); return; }
      await navigator.clipboard.writeText(result.url);
      addToast("Invoice link copied", "success", "A secure 7-day invoice link was copied to your clipboard.");
    } finally { setBusy(null); }
  }

  async function emailInvoice() {
    setBusy("email");
    try {
      const result = await prepareInvoiceEmailAction(invoice.id);
      if (!result.ok || !result.url) { addToast(result.message, "error"); return; }
      addToast("Email draft ready", "success", `Opening your email app for ${result.recipient ?? "the customer"}.`);
      window.location.href = result.url;
    } finally { setBusy(null); }
  }

  return (
    <>
      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" size="sm" onClick={() => setPrintOpen(true)}><Printer className="size-3.5" />Print</Button>
        <Button variant="secondary" size="sm" loading={busy === "pdf"} onClick={downloadPdf}><Download className="size-3.5" />Download PDF</Button>
        <Button variant="secondary" size="sm" onClick={() => setWhatsAppOpen(true)} className="text-emerald-600 dark:text-emerald-400"><MessageCircle className="size-3.5" />WhatsApp</Button>
        <Button variant="secondary" size="sm" loading={busy === "email"} onClick={emailInvoice} className="text-sky-600 dark:text-sky-400"><Mail className="size-3.5" />Email</Button>
        <Button variant="secondary" size="sm" loading={busy === "link"} onClick={copyLink}><Copy className="size-3.5" />Copy Link</Button>
        <Button variant="ghost" size="sm" onClick={() => navigator.share?.({ title: `Invoice ${invoice.invoice_number}`, text: `Invoice ${invoice.invoice_number}` }).catch(() => undefined)}><Share2 className="size-3.5" /><span className="hidden sm:inline">Share</span></Button>
      </div>

      <PrintDialog invoiceId={invoice.id} open={printOpen} onClose={() => setPrintOpen(false)} />
      <WhatsAppDialog invoice={invoice} open={whatsAppOpen} onClose={() => setWhatsAppOpen(false)} />
    </>
  );
}
```

# Verification checklist

## 1. Inventory runtime error

Open `/inventory`. The page must no longer throw:

```text
Attempted to call formatNumber() from the server but formatNumber is on the client
```

Formatting now comes from the server-safe `src/lib/format.ts`.

## 2. Password secure reauthentication

The first password update tries `current_password`. If Supabase returns `reauthentication_needed`, the UI calls `supabase.auth.reauthenticate()`, sends a verification code, and switches to a 6-digit OTP step. After the code is entered, it calls `updateUser({ password, nonce })`. This matches Supabase Secure Password Change behavior.

## 3. Notification row

The time must remain visible and must not overlap Edit/Delete/three-dot actions. All row actions are now in one menu instead of a second absolute icon layer.

## 4. Invoice list

The list uses the uploaded visual direction: clean dark/light table, separate View button, functional three-dot action menu. Verify:

- View invoice
- Print
- Download PDF
- Email invoice
- Copy secure link

The Email option opens the user's configured email application with a secure 7-day invoice URL. Because the uploaded project contains no configured transactional email provider, the code intentionally says `Email draft prepared` rather than pretending an email was delivered.

## 5. Sidebar + mobile bottom navigation

Sign in as a restricted role. A module where `enabled=false` or `can_view=false` must not appear in either:

- Desktop Sidebar
- Mobile Bottom Navigation

The mobile navigation is horizontally scrollable, so every module the user can access is reachable without a separate hardcoded list.

## 6. Dashboard / Reports permission

A user without `reports.can_view` who manually enters `/reports` is redirected to `/sales/pos` and sees a friendly access toast instead of the Next.js Server Runtime Error page.

## Build

```powershell
npm run build
```

Then restart:

```powershell
npm run dev
```

## Supabase password note

For projects with Secure Password Change enabled, `reauthentication_needed` is expected when the current session is not recent enough. The reauthentication OTP flow in this patch is required in that state.
