# Billnivo — Global Popup / Table Menu / Mobile Invoice / Expense Access Fix

## FILES TO CREATE / UPDATE

This patch was prepared after inspecting the latest uploaded `src(1).zip`.

### What is fixed

1. Expense access denial no longer behaves like a server 500 for page-view denial.
   - `expenses.enabled + can_view` is used.
   - Owner/Admin still have full access.
   - denied page views redirect to Dashboard with the existing Billnivo `AccessNotice` toast.

2. Native `window.confirm()` / `window.alert()` usage is removed from the inspected source tree.
   - one shared modern confirmation popup is added.
   - light theme, dark theme, mobile and desktop supported.

3. Invoice three-dot action menu is moved outside the table overflow container by using a React portal.
   - menu stays visible even when table has horizontal scrolling.
   - position automatically flips above/below near viewport edges.

4. Notification action menu uses the same portal pattern.
   - date/time and action controls no longer overlap.
   - delete uses the modern confirmation popup.

5. Invoice mobile view no longer requires horizontal table scrolling.
   - compact mobile rows are shown.
   - tapping a row opens a bottom detail sheet with the remaining data.
   - invoice actions are still available from the bottom sheet.

6. Existing native confirm usage found in:
   - POS clear bill
   - Held Bill cancel
   - Product Category delete
   - Notification bulk/single delete
   has been moved to the shared modern popup.

7. A project audit script is included to detect:
   - any future `window.confirm()` / `window.alert()`
   - table action menus likely to be clipped by `overflow-x-auto`

## Project-wide three-dot audit

The uploaded source currently contains table/action dropdown implementations in these areas:

- Invoices
- Notifications
- Customers
- Products
- Purchases
- Shops
- Suppliers
- Branches
- Units
- Brands
- Users
- Shop Users

The new `FloatingActionMenu` is the shared project standard.

This patch directly converts the active Invoice, Notification and Customer action menus.  
A desktop safety rule is also added to `globals.css` so older absolute-positioned table menus are not clipped while remaining modules are migrated.

For any remaining module action menu, use:

```tsx
<FloatingActionMenu
  open={open}
  onOpenChange={setOpen}
  trigger={<button>...</button>}
>
  ...
</FloatingActionMenu>
```

instead of rendering an `absolute` menu inside an `overflow-x-auto` table.

## Important

No Supabase migration is required for this patch.

After applying all files:

```powershell
npm run build
npm run dev
```

Then run:

```powershell
node scripts/audit-ui-overlays.mjs
```

The audit should report:

```text
Billnivo UI overlay audit passed.
```


==================================================
UPDATE FILE: src/app/layout.tsx
==================================================

File: src/app/layout.tsx

```tsx
import type { Metadata } from "next";
import "./globals.css";
import { AppShell } from "@/components/layout/app-shell";
import { AuthProvider } from "@/components/auth/auth-provider";
import { BillnivoProvider } from "@/providers/billnivo-provider";
import { ConfirmProvider } from "@/components/ui/confirm-provider";
import { getOptionalAuthIdentity } from "@/services/auth/user-context";

export const metadata: Metadata = {
  title: "Billnivo — Billing & Shop Management",
  description: "Billing, POS, inventory and business management with Billnivo.",
};

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const identity = await getOptionalAuthIdentity();

  return (
    <html lang="en" suppressHydrationWarning>
      <body>
        <BillnivoProvider>
          <AuthProvider identity={identity}>
            <ConfirmProvider>
              <AppShell>{children}</AppShell>
            </ConfirmProvider>
          </AuthProvider>
        </BillnivoProvider>
      </body>
    </html>
  );
}
```

==================================================
UPDATE FILE: src/app/globals.css
==================================================

File: src/app/globals.css

```css
@import "tailwindcss";

@custom-variant dark (&:where(.dark, .dark *));

:root {
  color-scheme: light;
  --billnivo-page: #f8fafc;
  --billnivo-surface: #ffffff;
  --billnivo-surface-muted: #f8fafc;
  --billnivo-border: #e2e8f0;
  --billnivo-text: #0f172a;
  --billnivo-text-muted: #64748b;
  --billnivo-hover: #f1f5f9;
}

.dark {
  color-scheme: dark;
  --billnivo-page: #081722;
  --billnivo-surface: #0b1d2b;
  --billnivo-surface-muted: #0f2434;
  --billnivo-border: #334155;
  --billnivo-text: #e2e8f0;
  --billnivo-text-muted: #94a3b8;
  --billnivo-hover: #17293a;
}

* {
  box-sizing: border-box;
}

html {
  min-width: 320px;
  background: var(--billnivo-page);
}

html.dark {
  background: var(--billnivo-page);
}

body {
  margin: 0;
  min-height: 100vh;
  background: var(--billnivo-page);
  color: var(--billnivo-text);
  font-family:
    Inter,
    ui-sans-serif,
    system-ui,
    -apple-system,
    BlinkMacSystemFont,
    "Segoe UI",
    sans-serif;
  text-rendering: optimizeLegibility;
}

button,
input,
select,
textarea {
  font: inherit;
}

button,
[role="button"],
[role="switch"] {
  -webkit-tap-highlight-color: transparent;
}

button {
  cursor: pointer;
}

button:disabled,
input:disabled,
select:disabled,
textarea:disabled {
  cursor: not-allowed;
}

/* Native controls are one of the main sources of light-only UI in dark mode. */
select,
option,
optgroup,
input[type="date"],
input[type="datetime-local"],
input[type="time"] {
  color-scheme: light;
}

.dark select,
.dark option,
.dark optgroup,
.dark input[type="date"],
.dark input[type="datetime-local"],
.dark input[type="time"] {
  color-scheme: dark;
}

.dark select option,
.dark select optgroup {
  background: #0f172a;
  color: #e2e8f0;
}

.dark input[type="date"]::-webkit-calendar-picker-indicator,
.dark input[type="datetime-local"]::-webkit-calendar-picker-indicator,
.dark input[type="time"]::-webkit-calendar-picker-indicator {
  filter: invert(1) opacity(0.72);
}

input[type="checkbox"],
input[type="radio"] {
  accent-color: #4f46e5;
}

/* Keep browser autofill from painting a bright field in dark mode. */
.dark input:-webkit-autofill,
.dark input:-webkit-autofill:hover,
.dark input:-webkit-autofill:focus,
.dark textarea:-webkit-autofill,
.dark select:-webkit-autofill {
  -webkit-text-fill-color: #e2e8f0;
  box-shadow: 0 0 0 1000px #020617 inset;
  caret-color: #e2e8f0;
  transition: background-color 9999s ease-out 0s;
}

::selection {
  background: rgb(99 102 241 / 0.2);
}

::-webkit-scrollbar {
  width: 8px;
  height: 8px;
}

::-webkit-scrollbar-track {
  background: transparent;
}

::-webkit-scrollbar-thumb {
  border-radius: 999px;
  background: rgb(148 163 184 / 0.35);
}

::-webkit-scrollbar-thumb:hover {
  background: rgb(148 163 184 / 0.55);
}

.dark ::-webkit-scrollbar-thumb {
  background: rgb(100 116 139 / 0.45);
}

.dark ::-webkit-scrollbar-thumb:hover {
  background: rgb(148 163 184 / 0.5);
}

@media (max-width: 1279px) {
  body {
    overflow-x: hidden;
  }
}

@media (prefers-reduced-motion: reduce) {
  *,
  *::before,
  *::after {
    scroll-behavior: auto !important;
    transition-duration: 0.01ms !important;
    animation-duration: 0.01ms !important;
    animation-iteration-count: 1 !important;
  }
}

/* Billnivo legacy table action-menu safety.
   New/updated action menus should use FloatingActionMenu (portal).
   This prevents older absolute menus from being clipped on desktop while they are still being migrated. */
@media (min-width: 768px) {
  @supports selector(:has(*)) {
    .overflow-x-auto:has(table .absolute[class*="z-"]) {
      overflow: visible !important;
    }
  }
}
```

==================================================
NEW FILE: src/components/ui/confirm-provider.tsx
==================================================

File: src/components/ui/confirm-provider.tsx

```tsx
"use client";

import {
  createContext,
  ReactNode,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
} from "react";
import { AlertTriangle, Info, ShieldAlert, X } from "lucide-react";
import { Button } from "@/components/ui/primitives";

export type ConfirmTone = "danger" | "warning" | "info";

export interface ConfirmOptions {
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: ConfirmTone;
}

type ConfirmFn = (options: ConfirmOptions) => Promise<boolean>;

const ConfirmContext = createContext<ConfirmFn | null>(null);

export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [options, setOptions] = useState<ConfirmOptions | null>(null);
  const resolver = useRef<((value: boolean) => void) | null>(null);

  const confirm = useCallback<ConfirmFn>((next) => {
    resolver.current?.(false);
    setOptions(next);
    return new Promise<boolean>((resolve) => {
      resolver.current = resolve;
    });
  }, []);

  const close = useCallback((value: boolean) => {
    resolver.current?.(value);
    resolver.current = null;
    setOptions(null);
  }, []);

  const value = useMemo(() => confirm, [confirm]);

  return (
    <ConfirmContext.Provider value={value}>
      {children}
      {options ? <ConfirmOverlay options={options} onClose={close} /> : null}
    </ConfirmContext.Provider>
  );
}

export function useConfirm() {
  const context = useContext(ConfirmContext);
  if (!context) throw new Error("useConfirm must be used inside ConfirmProvider.");
  return context;
}

function ConfirmOverlay({
  options,
  onClose,
}: {
  options: ConfirmOptions;
  onClose: (value: boolean) => void;
}) {
  const tone = options.tone ?? "warning";
  const Icon = tone === "danger" ? ShieldAlert : tone === "info" ? Info : AlertTriangle;
  const iconClass =
    tone === "danger"
      ? "bg-rose-50 text-rose-600 dark:bg-rose-500/10 dark:text-rose-300"
      : tone === "info"
        ? "bg-sky-50 text-sky-600 dark:bg-sky-500/10 dark:text-sky-300"
        : "bg-amber-50 text-amber-600 dark:bg-amber-500/10 dark:text-amber-300";

  return (
    <div className="fixed inset-0 z-[150] grid place-items-end bg-slate-950/55 p-2 backdrop-blur-[2px] sm:place-items-center sm:p-4">
      <section className="w-full rounded-2xl border border-slate-200 bg-white text-slate-900 shadow-2xl sm:max-w-md dark:border-slate-700 dark:bg-[#0d2030] dark:text-slate-100">
        <div className="flex items-start gap-3 p-4 sm:p-5">
          <div className={`grid size-10 shrink-0 place-items-center rounded-full ${iconClass}`}>
            <Icon className="size-5" />
          </div>

          <div className="min-w-0 flex-1">
            <h2 className="text-sm font-semibold text-slate-950 dark:text-white">{options.title}</h2>
            <p className="mt-1 text-[11px] leading-5 text-slate-500 dark:text-slate-400">{options.description}</p>
          </div>

          <button
            type="button"
            onClick={() => onClose(false)}
            className="grid size-8 shrink-0 place-items-center rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
            aria-label="Close confirmation"
          >
            <X className="size-4" />
          </button>
        </div>

        <div className="flex flex-col-reverse gap-2 border-t border-slate-200 p-3 min-[430px]:flex-row min-[430px]:justify-end dark:border-slate-800 sm:p-4">
          <Button type="button" variant="secondary" onClick={() => onClose(false)}>
            {options.cancelLabel ?? "Cancel"}
          </Button>
          <Button type="button" variant={tone === "danger" ? "danger" : "primary"} onClick={() => onClose(true)}>
            {options.confirmLabel ?? "Confirm"}
          </Button>
        </div>
      </section>
    </div>
  );
}
```

==================================================
NEW FILE: src/components/ui/floating-action-menu.tsx
==================================================

File: src/components/ui/floating-action-menu.tsx

```tsx
"use client";

import {
  ReactNode,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { cn } from "@/lib/utils";

interface FloatingActionMenuProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  trigger: ReactNode;
  children: ReactNode;
  width?: number;
  align?: "start" | "end";
  className?: string;
}

export function FloatingActionMenu({
  open,
  onOpenChange,
  trigger,
  children,
  width = 192,
  align = "end",
  className,
}: FloatingActionMenuProps) {
  const anchorRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const [mounted, setMounted] = useState(false);
  const [position, setPosition] = useState({ top: 0, left: 0 });

  useEffect(() => setMounted(true), []);

  useLayoutEffect(() => {
    if (!open) return;

    const update = () => {
      const anchor = anchorRef.current?.getBoundingClientRect();
      if (!anchor) return;

      const menuHeight = menuRef.current?.offsetHeight ?? 220;
      const gap = 6;
      const viewportPadding = 8;
      const shouldOpenAbove =
        anchor.bottom + gap + menuHeight > window.innerHeight - viewportPadding &&
        anchor.top - gap - menuHeight >= viewportPadding;

      const top = shouldOpenAbove
        ? Math.max(viewportPadding, anchor.top - menuHeight - gap)
        : Math.min(window.innerHeight - menuHeight - viewportPadding, anchor.bottom + gap);

      const preferredLeft =
        align === "end" ? anchor.right - width : anchor.left;
      const left = Math.min(
        Math.max(viewportPadding, preferredLeft),
        window.innerWidth - width - viewportPadding,
      );

      setPosition({ top, left });
    };

    update();
    const frame = window.requestAnimationFrame(update);
    window.addEventListener("resize", update);
    window.addEventListener("scroll", update, true);

    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener("resize", update);
      window.removeEventListener("scroll", update, true);
    };
  }, [open, width, align]);

  useEffect(() => {
    if (!open) return;

    const onPointerDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (anchorRef.current?.contains(target) || menuRef.current?.contains(target)) return;
      onOpenChange(false);
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onOpenChange(false);
    };

    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open, onOpenChange]);

  return (
    <>
      <div ref={anchorRef} className="inline-flex">{trigger}</div>

      {mounted && open
        ? createPortal(
            <div
              ref={menuRef}
              role="menu"
              style={{
                position: "fixed",
                top: position.top,
                left: position.left,
                width,
              }}
              className={cn(
                "z-[120] overflow-hidden rounded-xl border border-slate-200 bg-white p-1.5 text-left text-slate-800 shadow-2xl shadow-slate-950/15",
                "dark:border-slate-700 dark:bg-[#0d2030] dark:text-slate-100 dark:shadow-black/40",
                className,
              )}
            >
              {children}
            </div>,
            document.body,
          )
        : null}
    </>
  );
}

export const floatingMenuItemClass =
  "flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-[11px] text-slate-700 transition hover:bg-slate-100 focus-visible:bg-slate-100 focus-visible:outline-none dark:text-slate-200 dark:hover:bg-slate-800 dark:focus-visible:bg-slate-800";

export const floatingMenuDangerClass =
  "flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-[11px] text-rose-600 transition hover:bg-rose-50 focus-visible:bg-rose-50 focus-visible:outline-none dark:text-rose-400 dark:hover:bg-rose-500/10 dark:focus-visible:bg-rose-500/10";
```

==================================================
UPDATE FILE: src/services/expenses/auth.ts
==================================================

File: src/services/expenses/auth.ts

```ts
import "server-only";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { ExpenseShopContext, ExpenseShopRole } from "@/types/expense";

export type ExpensePermission =
  | "read"
  | "write"
  | "delete"
  | "category"
  | "view"
  | "create"
  | "update";

interface ExpensePermissionRow {
  permission_key: string;
  enabled: boolean | null;
  can_view: boolean | null;
  can_create: boolean | null;
  can_update: boolean | null;
  can_delete: boolean | null;
}

function allowed(
  role: ExpenseShopRole,
  rows: ExpensePermissionRow[],
  permission: ExpensePermission,
) {
  if (role === "owner" || role === "admin") return true;

  const row = rows.find((item) => item.permission_key === "expenses");
  if (!row?.enabled) return false;

  if (permission === "read" || permission === "view") return Boolean(row.can_view);
  if (permission === "create") return Boolean(row.can_create);
  if (permission === "update") return Boolean(row.can_update);
  if (permission === "delete") return Boolean(row.can_delete);

  // Legacy callers in the current project still use "write" and "category".
  // Keep them compatible while the UI is migrated to explicit action permissions.
  if (permission === "write") return Boolean(row.can_create || row.can_update);
  if (permission === "category") return Boolean(row.can_create || row.can_update);

  return false;
}

export async function requireExpenseContext(
  permission: ExpensePermission = "read",
): Promise<ExpenseShopContext> {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) redirect("/login");

  const { data: membership, error } = await supabase
    .from("shop_users")
    .select(
      "shop_id,branch_id,role,is_active,deleted_at,shop_user_permissions(permission_key,enabled,can_view,can_create,can_update,can_delete)",
    )
    .eq("user_id", user.id)
    .eq("is_active", true)
    .is("deleted_at", null)
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();

  if (error) {
    console.error("Expense membership lookup failed", {
      code: error.code ?? null,
      message: error.message ?? null,
      details: error.details ?? null,
      hint: error.hint ?? null,
    });
    throw new Error("Unable to verify your Billnivo account.");
  }

  if (!membership?.shop_id) {
    throw new Error("No active shop is assigned to this account.");
  }

  const role = membership.role as ExpenseShopRole;
  const rows = (membership.shop_user_permissions ?? []) as ExpensePermissionRow[];

  if (!allowed(role, rows, permission)) {
    // A denied PAGE VIEW is not an application/server failure.
    // Redirect to a safe page and let AccessNotice show the modern toast.
    if (permission === "read" || permission === "view") {
      redirect("/dashboard?accessDenied=Expense%20Management");
    }

    // Mutation callers already catch this and return ActionResult messages.
    throw new Error("You do not have permission to perform this expense action.");
  }

  return {
    userId: user.id,
    shopId: membership.shop_id,
    branchId: membership.branch_id,
    role,
  };
}
```

==================================================
UPDATE FILE: src/components/invoices/invoice-row-actions.tsx
==================================================

File: src/components/invoices/invoice-row-actions.tsx

```tsx
"use client";

import { Copy, Download, Eye, Mail, MoreHorizontal, Printer } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { useBillnivo } from "@/providers/billnivo-provider";
import {
  FloatingActionMenu,
  floatingMenuItemClass,
} from "@/components/ui/floating-action-menu";
import {
  createInvoiceShareAction,
  prepareInvoiceEmailAction,
  recordInvoiceDeliveryAction,
} from "@/services/invoices/mutations";

export function InvoiceRowActions({ invoiceId }: { invoiceId: string }) {
  const { addToast } = useBillnivo();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);

  async function download() {
    setBusy("pdf");
    try {
      const result = await recordInvoiceDeliveryAction(invoiceId, "pdf");
      if (!result.ok) {
        addToast(result.message, "error");
        return;
      }
      window.location.href = `/invoices/${invoiceId}/pdf?format=a4`;
    } finally {
      setBusy(null);
      setOpen(false);
    }
  }

  async function copyLink() {
    setBusy("link");
    try {
      const result = await createInvoiceShareAction(invoiceId);
      if (!result.ok || !result.url) {
        addToast(result.message, "error");
        return;
      }
      await navigator.clipboard.writeText(result.url);
      addToast("Invoice link copied", "success", "A secure 7-day invoice link was copied.");
    } finally {
      setBusy(null);
      setOpen(false);
    }
  }

  async function email() {
    setBusy("email");
    try {
      const result = await prepareInvoiceEmailAction(invoiceId);
      if (!result.ok || !result.url) {
        addToast(result.message, "error");
        return;
      }
      addToast(
        "Email draft ready",
        "success",
        `Opening your email application for ${result.recipient ?? "the customer"}.`,
      );
      window.location.href = result.url;
    } finally {
      setBusy(null);
      setOpen(false);
    }
  }

  return (
    <div className="flex justify-end gap-1">
      <Link
        href={`/invoices/${invoiceId}`}
        title="View invoice"
        className="inline-flex size-8 items-center justify-center rounded-md border border-slate-200 text-slate-500 hover:bg-slate-50 hover:text-indigo-600 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-violet-300"
      >
        <Eye className="size-3.5" />
      </Link>

      <FloatingActionMenu
        open={open}
        onOpenChange={setOpen}
        width={200}
        trigger={
          <button
            type="button"
            onClick={() => setOpen((value) => !value)}
            className="inline-flex size-8 items-center justify-center rounded-md border border-slate-200 text-slate-500 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            aria-label="Invoice actions"
            aria-expanded={open}
          >
            <MoreHorizontal className="size-3.5" />
          </button>
        }
      >
        <Link href={`/invoices/${invoiceId}`} onClick={() => setOpen(false)} className={floatingMenuItemClass}>
          <Eye className="size-3.5" />View invoice
        </Link>
        <Link href={`/invoices/${invoiceId}/print`} target="_blank" onClick={() => setOpen(false)} className={floatingMenuItemClass}>
          <Printer className="size-3.5" />Print
        </Link>
        <button disabled={Boolean(busy)} onClick={() => void download()} className={floatingMenuItemClass}>
          <Download className="size-3.5" />Download PDF
        </button>
        <button disabled={Boolean(busy)} onClick={() => void email()} className={floatingMenuItemClass}>
          <Mail className="size-3.5" />Email invoice
        </button>
        <button disabled={Boolean(busy)} onClick={() => void copyLink()} className={floatingMenuItemClass}>
          <Copy className="size-3.5" />Copy secure link
        </button>
      </FloatingActionMenu>
    </div>
  );
}
```

==================================================
UPDATE FILE: src/components/invoices/invoice-table.tsx
==================================================

File: src/components/invoices/invoice-table.tsx

```tsx
"use client";

import { MessageCircle, X } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { money } from "@/lib/money";
import type { InvoiceListItem } from "@/types/invoice-delivery";
import {
  EmptyInvoices,
  InvoicePaymentBadge,
  InvoiceStatusBadge,
} from "@/components/invoices/invoice-ui";
import { InvoiceRowActions } from "@/components/invoices/invoice-row-actions";

export function InvoiceTable({ invoices }: { invoices: InvoiceListItem[] }) {
  const [mobileDetail, setMobileDetail] = useState<InvoiceListItem | null>(null);

  if (!invoices.length) return <EmptyInvoices />;

  return (
    <>
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full min-w-[1120px] text-left">
          <thead className="border-y border-slate-200 bg-slate-50/80 text-[10px] uppercase tracking-wide text-slate-400 dark:border-slate-800 dark:bg-slate-950/40">
            <tr>
              {["Invoice", "Date", "Customer", "Total", "Paid", "Due", "Payment", "Status", "Delivery", "Actions"].map((heading, index) => (
                <th key={heading} className={`px-4 py-3 font-semibold ${index >= 3 && index <= 5 ? "text-right" : ""} ${heading === "Actions" ? "text-right" : ""}`}>
                  {heading}
                </th>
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
                <td className="whitespace-nowrap px-4 py-3 text-slate-500 dark:text-slate-300">{formatInvoiceDate(invoice.invoice_date)}</td>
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

      <div className="divide-y divide-slate-200 md:hidden dark:divide-slate-800">
        {invoices.map((invoice) => (
          <button
            key={invoice.id}
            type="button"
            onClick={() => setMobileDetail(invoice)}
            className="block w-full px-3 py-3 text-left transition hover:bg-slate-50 dark:hover:bg-slate-800/40"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="truncate text-[11px] font-semibold text-slate-900 dark:text-white">{invoice.invoice_number}</p>
                <p className="mt-1 truncate text-[10px] text-slate-500 dark:text-slate-400">{invoice.customer_name ?? "Walk-in Customer"}</p>
                <p className="mt-1 text-[9px] text-slate-400">{formatInvoiceDate(invoice.invoice_date)}</p>
              </div>
              <div className="shrink-0 text-right">
                <p className="text-[11px] font-semibold">{money(invoice.total_amount)}</p>
                <div className="mt-1"><InvoicePaymentBadge status={invoice.payment_status} /></div>
              </div>
            </div>
            <div className="mt-2 flex items-center justify-between gap-2">
              <InvoiceStatusBadge status={invoice.status} />
              <span className="text-[9px] font-medium text-indigo-600 dark:text-violet-300">Tap for full details</span>
            </div>
          </button>
        ))}
      </div>

      {mobileDetail ? (
        <div className="fixed inset-0 z-[130] md:hidden">
          <button type="button" className="absolute inset-0 bg-slate-950/55 backdrop-blur-[2px]" onClick={() => setMobileDetail(null)} aria-label="Close invoice details" />
          <section className="absolute inset-x-0 bottom-0 max-h-[82vh] overflow-y-auto rounded-t-2xl border border-slate-200 bg-white p-4 text-slate-900 shadow-2xl dark:border-slate-700 dark:bg-[#0d2030] dark:text-slate-100">
            <div className="mx-auto mb-3 h-1.5 w-12 rounded-full bg-slate-200 dark:bg-slate-700" />
            <div className="flex items-start gap-3">
              <div className="min-w-0 flex-1"><h2 className="truncate text-sm font-bold">{mobileDetail.invoice_number}</h2><p className="mt-1 text-[10px] text-slate-500 dark:text-slate-400">{formatInvoiceDate(mobileDetail.invoice_date)}</p></div>
              <button type="button" onClick={() => setMobileDetail(null)} className="grid size-8 place-items-center rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"><X className="size-4" /></button>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-2 text-[10px]">
              <Detail label="Customer" value={mobileDetail.customer_name ?? "Walk-in Customer"} />
              <Detail label="Mobile" value={mobileDetail.customer_mobile ?? "—"} />
              <Detail label="Total" value={money(mobileDetail.total_amount)} />
              <Detail label="Paid" value={money(mobileDetail.paid_amount)} />
              <Detail label="Due" value={money(mobileDetail.due_amount)} />
              <Detail label="Items" value={String(mobileDetail.item_count)} />
              <Detail label="Payment" value={mobileDetail.payment_status} />
              <Detail label="Status" value={mobileDetail.status} />
              <Detail label="Delivery" value={`${mobileDetail.delivery_count}${mobileDetail.last_delivery_status ? ` · ${mobileDetail.last_delivery_status}` : ""}`} className="col-span-2" />
            </div>

            <div className="mt-4 flex items-center justify-between gap-2 border-t border-slate-200 pt-4 dark:border-slate-800">
              <Link href={`/invoices/${mobileDetail.id}`} className="inline-flex h-10 flex-1 items-center justify-center rounded-lg bg-gradient-to-r from-indigo-600 to-violet-600 px-4 text-[10px] font-semibold text-white">View invoice</Link>
              <InvoiceRowActions invoiceId={mobileDetail.id} />
            </div>
          </section>
        </div>
      ) : null}
    </>
  );
}

function formatInvoiceDate(value: string) {
  return new Date(value).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" });
}

function Detail({ label, value, className = "" }: { label: string; value: string; className?: string }) {
  return (
    <div className={`rounded-lg border border-slate-200 bg-slate-50 p-2.5 dark:border-slate-700 dark:bg-slate-950/50 ${className}`}>
      <p className="text-[8px] uppercase tracking-wide text-slate-400">{label}</p>
      <p className="mt-1 break-words font-semibold capitalize text-slate-800 dark:text-slate-100">{value}</p>
    </div>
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
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useBillnivo } from "@/providers/billnivo-provider";
import { useConfirm } from "@/components/ui/confirm-provider";
import {
  FloatingActionMenu,
  floatingMenuDangerClass,
  floatingMenuItemClass,
} from "@/components/ui/floating-action-menu";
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
  const confirm = useConfirm();
  const [menuOpen, setMenuOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const href = notificationRelatedHref(notification);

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

    const accepted = await confirm({
      title: "Delete Notification?",
      description: "Are you sure you want to delete this notification? This action cannot be undone.",
      confirmLabel: "Delete",
      tone: "danger",
    });

    if (!accepted) return;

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
        <div className="flex min-w-0 flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0 flex-1">
            <h3 className="break-words text-[11px] font-semibold text-slate-900 dark:text-slate-100">{notification.title}</h3>
            <p className="mt-1 line-clamp-2 text-[10px] leading-4 text-slate-500 dark:text-slate-400">{notification.message}</p>
          </div>

          <div className="flex shrink-0 items-center justify-end gap-2 self-end sm:self-start">
            <span className="whitespace-nowrap text-[9px] text-slate-400">{relativeTime(notification.created_at)}</span>

            {!compact && (
              <FloatingActionMenu
                open={menuOpen}
                onOpenChange={setMenuOpen}
                width={184}
                trigger={
                  <button type="button" disabled={busy} onClick={() => setMenuOpen((value) => !value)} className="grid size-8 place-items-center rounded-lg text-slate-400 hover:bg-slate-100 disabled:opacity-50 dark:hover:bg-slate-800" aria-label="Notification actions">
                    <MoreVertical className="size-4" />
                  </button>
                }
              >
                {canUpdate && (
                  <button type="button" onClick={() => { setMenuOpen(false); void setRead(!notification.is_read); }} className={floatingMenuItemClass}>
                    {notification.is_read ? <Undo2 className="size-3.5" /> : <Check className="size-3.5" />}
                    {notification.is_read ? "Mark as unread" : "Mark as read"}
                  </button>
                )}

                {canUpdate && onEdit && (
                  <button type="button" onClick={() => { setMenuOpen(false); onEdit(); }} className={floatingMenuItemClass}>
                    <Pencil className="size-3.5" />Edit notification
                  </button>
                )}

                {canDelete && (
                  <button type="button" onClick={() => { setMenuOpen(false); void dismiss(); }} className={floatingMenuDangerClass}>
                    <Trash2 className="size-3.5" />Delete
                  </button>
                )}
              </FloatingActionMenu>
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
import { useConfirm } from "@/components/ui/confirm-provider";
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
  const confirm = useConfirm();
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
          {permission.canDelete && selected.size > 0 && <button disabled={busy} onClick={async () => { const accepted = await confirm({ title: "Delete Selected Notifications?", description: `Delete ${selected.size} selected notification${selected.size === 1 ? "" : "s"}? This action cannot be undone.`, confirmLabel: "Delete Selected", tone: "danger" }); if (accepted) void run(() => bulkDeleteNotificationsAction([...selected])); }} className="inline-flex h-9 items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 text-[10px] font-semibold text-rose-600 dark:border-rose-500/20 dark:bg-rose-500/10 dark:text-rose-300"><Trash2 className="size-3.5" />Delete selected</button>}
          {permission.canDelete && notifications.length > 0 && <button disabled={busy} onClick={async () => { const accepted = await confirm({ title: "Delete All Notifications?", description: "Delete all notifications for your account? This action cannot be undone.", confirmLabel: "Delete All", tone: "danger" }); if (accepted) void run(deleteAllNotificationsAction); }} className="inline-flex h-9 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-[10px] font-semibold text-rose-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-rose-300 dark:hover:bg-slate-800"><Trash2 className="size-3.5" />Delete all</button>}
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
            onDelete={permission.canDelete ? async () => { const accepted = await confirm({ title: "Delete Notification?", description: "Are you sure you want to delete this notification? This action cannot be undone.", confirmLabel: "Delete", tone: "danger" }); if (accepted) void run(() => bulkDeleteNotificationsAction([notification.id])); } : undefined}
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
UPDATE FILE: src/components/notifications/notification-detail-actions.tsx
==================================================

File: src/components/notifications/notification-detail-actions.tsx

```tsx
"use client";

import {
  Check,
  Trash2,
  Undo2,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useBillnivo } from "@/providers/billnivo-provider";
import { useConfirm } from "@/components/ui/confirm-provider";
import {
  dismissNotificationAction,
  setNotificationReadAction,
} from "@/services/notifications/mutations";
import type { NotificationModulePermission } from "@/services/notifications/auth";

export function NotificationDetailActions({
  id,
  isRead,
  permission,
}: {
  id: string;
  isRead: boolean;
  permission: NotificationModulePermission;
}) {
  const router =
    useRouter();

  const { addToast } =
    useBillnivo();

  const [busy, setBusy] =
    useState(false);

  async function toggleRead() {
    if (busy) return;

    setBusy(true);

    try {
      const result =
        await setNotificationReadAction(
          id,
          !isRead,
        );

      addToast(
        result.message,
        result.ok
          ? "success"
          : "error",
      );

      if (result.ok) {
        router.refresh();
      }
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    const accepted = await confirm({
      title: "Delete Notification?",
      description: "Are you sure you want to delete this notification? This action cannot be undone.",
      confirmLabel: "Delete",
      tone: "danger",
    });

    if (!accepted) return;

    if (busy) return;

    setBusy(true);

    try {
      const result =
        await dismissNotificationAction(
          id,
        );

      addToast(
        result.message,
        result.ok
          ? "success"
          : "error",
      );

      if (result.ok) {
        router.push(
          "/notifications",
        );
        router.refresh();
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-2 min-[430px]:flex-row">
      {permission.canUpdate && (
        <button
          type="button"
          disabled={busy}
          onClick={() =>
            void toggleRead()
          }
          className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-indigo-600 to-violet-600 px-4 text-[10px] font-semibold text-white disabled:opacity-60"
        >
          {isRead ? (
            <Undo2 className="size-3.5" />
          ) : (
            <Check className="size-3.5" />
          )}

          {isRead
            ? "Mark as Unread"
            : "Mark as Read"}
        </button>
      )}

      {permission.canDelete && (
        <button
          type="button"
          disabled={busy}
          onClick={() =>
            void remove()
          }
          className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-rose-200 bg-white px-4 text-[10px] font-semibold text-rose-600 hover:bg-rose-50 disabled:opacity-60 dark:border-rose-500/30 dark:bg-slate-950 dark:text-rose-300 dark:hover:bg-rose-500/10"
        >
          <Trash2 className="size-3.5" />
          Delete
        </button>
      )}
    </div>
  );
}
```

==================================================
UPDATE FILE: src/components/pos/pos-workspace.tsx
==================================================

File: src/components/pos/pos-workspace.tsx

```tsx
"use client";

import { AlertTriangle, Clock3, PauseCircle, ReceiptText, UserRound } from "lucide-react";
import { useEffect, useMemo, useState, useTransition } from "react";
import { BillSummary } from "@/components/pos/bill-summary";
import { CartPanel } from "@/components/pos/cart-panel";
import { CustomerSelectDialog, QuickAddCustomerDialog } from "@/components/pos/customer-dialogs";
import { HeldBillsDialog, RecentBillsDialog } from "@/components/pos/bill-dialogs";
import { PaymentDialog } from "@/components/pos/payment-dialog";
import { ProductBrowser } from "@/components/pos/product-browser";
import { SaleSuccessDialog } from "@/components/pos/sale-success-dialog";
import { formatMoney } from "@/components/pos/pos-utils";
import { holdBillAction } from "@/services/pos/mutations";
import type { CompletedSale, HeldBillDetail, PosCartItem, PosInitialData, PosProduct } from "@/types/pos";
import { useBillnivo } from "@/providers/billnivo-provider";
import { useConfirm } from "@/components/ui/confirm-provider";

export function PosWorkspace({ data }: { data: PosInitialData }) {
  const { addToast } = useBillnivo();
  const confirm = useConfirm();
  const [items, setItems] = useState<PosCartItem[]>([]);
  const [customer, setCustomer] = useState(data.initialCustomer);
  const [invoiceDiscount, setInvoiceDiscount] = useState("0");
  const [notes, setNotes] = useState("");
  const [heldInvoiceId, setHeldInvoiceId] = useState<string | null>(null);
  const [paymentOpen, setPaymentOpen] = useState(false);
  const [selectCustomerOpen, setSelectCustomerOpen] = useState(false);
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [heldOpen, setHeldOpen] = useState(false);
  const [recentOpen, setRecentOpen] = useState(false);
  const [success, setSuccess] = useState<CompletedSale | null>(null);
  const [networkOnline, setNetworkOnline] = useState(true);
  const [isPending, startTransition] = useTransition();

  useEffect(() => {
    const online = () => setNetworkOnline(true);
    const offline = () => setNetworkOnline(false);
    setNetworkOnline(navigator.onLine);
    window.addEventListener("online", online);
    window.addEventListener("offline", offline);
    return () => { window.removeEventListener("online", online); window.removeEventListener("offline", offline); };
  }, []);

  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if (event.key === "F4") { event.preventDefault(); if (items.length) setPaymentOpen(true); }
      if (event.key === "Escape") setPaymentOpen(false);
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [items.length]);

  const addProduct = (product: PosProduct) => {
    const stock = Number(product.current_stock ?? 0);
    if (product.track_stock && stock <= 0) { addToast("Product is out of stock", "error", product.name); return; }
    setItems((current) => {
      const index = current.findIndex((item) => item.productId === product.id);
      if (index >= 0) {
        const existing = current[index];
        const nextQuantity = Number(existing.quantity) + 1;
        if (product.track_stock && nextQuantity > stock) { addToast("Insufficient stock", "error", `Only ${stock} available for ${product.name}.`); return current; }
        return current.map((item, itemIndex) => itemIndex === index ? { ...item, quantity: String(nextQuantity) } : item);
      }
      return [...current, { productId: product.id, name: product.name, sku: product.sku, barcode: product.barcode, imageUrl: product.image_url, unitName: product.unit_name, stock: String(product.current_stock), quantity: "1", unitPrice: String(product.selling_price), defaultPrice: String(product.selling_price), taxRate: String(product.tax_rate), discountPercent: "0" }];
    });
  };

  const changeItem = (index: number, patch: Partial<PosCartItem>) => setItems((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, ...patch } : item));
  const reset = () => { setItems([]); setCustomer(null); setInvoiceDiscount("0"); setNotes(""); setHeldInvoiceId(null); setPaymentOpen(false); setSuccess(null); };

  const hold = () => {
    if (!items.length) return;
    startTransition(async () => {
      const result = await holdBillAction({ customerId: customer?.id ?? null, items: items.map((item) => ({ productId: item.productId, quantity: item.quantity, unitPrice: item.unitPrice, discountPercent: item.discountPercent })), invoiceDiscount, notes, heldInvoiceId });
      if (!result.ok || !result.data) { addToast("Unable to hold bill", "error", result.error); return; }
      addToast("Bill held successfully", "success", result.data.invoiceNumber);
      reset();
    });
  };

  const resume = (bill: HeldBillDetail) => {
    setItems(bill.items);
    setCustomer(bill.customer);
    setInvoiceDiscount(String(bill.invoice.invoice_discount ?? "0"));
    setNotes(bill.invoice.notes ?? "");
    setHeldInvoiceId(bill.invoice.id);
    addToast("Held bill resumed", "info", bill.invoice.invoice_number);
  };

  const insufficient = useMemo(() => items.some((item) => Number(item.quantity) <= 0 || Number(item.quantity) > Number(item.stock)), [items]);

  return (
    <div className="min-h-[calc(100vh-3.5rem)] bg-slate-50 p-3 dark:bg-[#071521] sm:p-4">
      <div className="mx-auto max-w-[1700px]">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div><p className="text-[10px] text-slate-400">Home <span className="px-1">›</span> Sales / POS</p><h1 className="mt-1 text-lg font-semibold">New Sale</h1></div>
          <div className="flex flex-wrap gap-2"><div className="hidden items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-[10px] dark:border-slate-700 dark:bg-slate-900 md:flex"><UserRound className="size-3.5 text-indigo-500" /><span className="text-slate-400">Cashier</span><strong>{data.cashierName}</strong></div><button type="button" onClick={() => setHeldOpen(true)} className="inline-flex h-9 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-[10px] font-medium dark:border-slate-700 dark:bg-slate-900"><PauseCircle className="size-3.5" /> Hold Bills</button><button type="button" onClick={() => setRecentOpen(true)} className="inline-flex h-9 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-[10px] font-medium dark:border-slate-700 dark:bg-slate-900"><ReceiptText className="size-3.5" /> Recent Bills</button></div>
        </div>

        <div className="grid min-w-0 gap-3 xl:grid-cols-[330px_minmax(0,1fr)_260px] 2xl:grid-cols-[380px_minmax(0,1fr)_280px]">
          <ProductBrowser initialProducts={data.products} categories={data.categories} onAdd={addProduct} />
          <CartPanel customer={customer} items={items} invoiceDiscount={invoiceDiscount} notes={notes} role={data.role} onCustomer={() => setSelectCustomerOpen(true)} onQuickAdd={() => setQuickAddOpen(true)} onChangeItem={changeItem} onRemove={(index) => setItems((current) => current.filter((_, itemIndex) => itemIndex !== index))} onDiscount={setInvoiceDiscount} onNotes={setNotes} onClear={() => { if (!items.length) return; void confirm({ title: "Clear Current Bill?", description: "Remove every item from the current bill?", confirmLabel: "Clear Bill", tone: "warning" }).then((accepted) => { if (accepted) { setItems([]); setHeldInvoiceId(null); } }); }} />
          <div className="space-y-3"><BillSummary items={items} invoiceDiscount={invoiceDiscount} onPay={() => setPaymentOpen(true)} disabled={insufficient || !networkOnline} /><button type="button" disabled={!items.length || isPending} onClick={hold} className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900"><Clock3 className="size-4" /> {isPending ? "Holding..." : heldInvoiceId ? "Update Held Bill" : "Hold Bill"}</button>{insufficient && <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-[10px] text-rose-600 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300"><AlertTriangle className="mb-1 size-4" /> Fix invalid or insufficient quantities before payment.</div>}</div>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 text-[9px] text-slate-400 dark:border-slate-800 dark:bg-slate-900/70"><span>Keyboard: F2 product search · Enter scanned barcode · F4 payment</span><span>All amounts in INR (₹)</span></div>
        {!networkOnline && <div className="mt-3 flex items-center justify-between rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-xs text-rose-600 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300"><span>Network disconnected. Completing a sale is unavailable until connectivity returns.</span><button type="button" onClick={() => setNetworkOnline(navigator.onLine)} className="rounded-md border border-current px-3 py-1.5 text-[10px]">Retry</button></div>}
      </div>

      {selectCustomerOpen && <CustomerSelectDialog onClose={() => setSelectCustomerOpen(false)} onSelect={setCustomer} onQuickAdd={() => { setSelectCustomerOpen(false); setQuickAddOpen(true); }} />}
      {quickAddOpen && <QuickAddCustomerDialog onClose={() => setQuickAddOpen(false)} onCreated={(created) => { setCustomer(created); addToast("Customer added successfully"); }} />}
      {heldOpen && <HeldBillsDialog onClose={() => setHeldOpen(false)} onResume={resume} />}
      {recentOpen && <RecentBillsDialog onClose={() => setRecentOpen(false)} />}
      {paymentOpen && <PaymentDialog customer={customer} items={items} invoiceDiscount={invoiceDiscount} notes={notes} heldInvoiceId={heldInvoiceId} onClose={() => setPaymentOpen(false)} onSuccess={(sale) => { setPaymentOpen(false); setSuccess(sale); addToast("Invoice created successfully"); }} />}
      {success && <SaleSuccessDialog sale={success} onNewSale={reset} />}
    </div>
  );
}
```

==================================================
UPDATE FILE: src/components/pos/bill-dialogs.tsx
==================================================

File: src/components/pos/bill-dialogs.tsx

```tsx
"use client";

import { Clock3, Eye, FileText, PauseCircle, Play, ReceiptText, Trash2, X } from "lucide-react";
import { useEffect, useState, useTransition } from "react";
import { cancelHeldBillAction, getHeldBillAction, getHeldBillsAction, getRecentBillsAction } from "@/services/pos/mutations";
import type { HeldBillDetail, HeldBillSummary, RecentBillSummary } from "@/types/pos";
import { formatMoney } from "@/components/pos/pos-utils";
import { useConfirm } from "@/components/ui/confirm-provider";

function Shell({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return <div className="fixed inset-0 z-[85] grid place-items-center bg-slate-950/45 p-4"><div className="w-full max-w-2xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-[#0b1e2b]"><div className="flex h-12 items-center justify-between border-b border-slate-200 px-4 dark:border-slate-800"><h2 className="text-sm font-semibold">{title}</h2><button type="button" onClick={onClose} className="grid size-8 place-items-center rounded-md hover:bg-slate-100 dark:hover:bg-slate-800"><X className="size-4" /></button></div>{children}</div></div>;
}

export function HeldBillsDialog({ onClose, onResume }: { onClose: () => void; onResume: (bill: HeldBillDetail) => void }) {
  const [items, setItems] = useState<HeldBillSummary[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const confirm = useConfirm();

  const load = () => startTransition(async () => {
    const result = await getHeldBillsAction();
    if (!result.ok || !result.data) { setError(result.error ?? "Unable to load held bills."); return; }
    setError(null); setItems(result.data);
  });

  useEffect(() => { load(); }, []);

  const resume = (id: string) => startTransition(async () => {
    const result = await getHeldBillAction(id);
    if (!result.ok || !result.data) { setError(result.error ?? "Unable to resume held bill."); return; }
    onResume(result.data); onClose();
  });

  const cancel = (id: string) => startTransition(async () => {
    const accepted = await confirm({ title: "Cancel Held Bill?", description: "Cancel this held bill? Its stock has not been changed.", confirmLabel: "Cancel Bill", tone: "danger" });
    if (!accepted) return;
    const result = await cancelHeldBillAction(id);
    if (!result.ok) { setError(result.error ?? "Unable to cancel held bill."); return; }
    setItems((current) => current.filter((item) => item.id !== id));
  });

  return <Shell title="Held Bills" onClose={onClose}><div className="max-h-[70vh] overflow-y-auto p-4">{error && <div className="mb-3 rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-600 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">{error}</div>}{isPending && items.length === 0 ? <p className="py-10 text-center text-xs text-slate-400">Loading held bills...</p> : items.length === 0 ? <div className="py-12 text-center"><PauseCircle className="mx-auto size-8 text-slate-300" /><p className="mt-3 text-sm font-semibold">No held bills</p><p className="mt-1 text-xs text-slate-400">Bills you hold will appear here.</p></div> : <div className="space-y-2">{items.map((item) => <div key={item.id} className="flex flex-col gap-3 rounded-xl border border-slate-200 p-3 dark:border-slate-700 sm:flex-row sm:items-center"><div className="min-w-0 flex-1"><p className="text-xs font-semibold">{item.invoice_number}</p><p className="mt-1 text-[10px] text-slate-400">{item.customer_name ?? "Walk-in Customer"} · {item.item_count} items · {new Date(item.invoice_date).toLocaleString("en-IN")}</p></div><p className="text-xs font-bold">{formatMoney(item.total_amount)}</p><div className="flex gap-2"><button type="button" onClick={() => resume(item.id)} className="inline-flex h-8 items-center gap-1 rounded-md bg-indigo-600 px-3 text-[10px] font-semibold text-white"><Play className="size-3" /> Resume</button><button type="button" onClick={() => cancel(item.id)} className="grid size-8 place-items-center rounded-md border border-rose-200 text-rose-500 dark:border-rose-500/30"><Trash2 className="size-3.5" /></button></div></div>)}</div>}</div></Shell>;
}

export function RecentBillsDialog({ onClose }: { onClose: () => void }) {
  const [items, setItems] = useState<RecentBillSummary[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  useEffect(() => { startTransition(async () => { const result = await getRecentBillsAction(); if (!result.ok || !result.data) setError(result.error ?? "Unable to load recent bills."); else setItems(result.data); }); }, []);

  return <Shell title="Recent Bills" onClose={onClose}><div className="max-h-[70vh] overflow-y-auto p-4">{error && <div className="mb-3 rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-600 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">{error}</div>}{isPending ? <p className="py-10 text-center text-xs text-slate-400">Loading recent bills...</p> : items.length === 0 ? <div className="py-12 text-center"><ReceiptText className="mx-auto size-8 text-slate-300" /><p className="mt-3 text-sm font-semibold">No completed bills yet</p></div> : <div className="space-y-2">{items.map((item) => <div key={item.id} className="flex flex-col gap-3 rounded-xl border border-slate-200 p-3 dark:border-slate-700 sm:flex-row sm:items-center"><div className="min-w-0 flex-1"><p className="text-xs font-semibold">{item.invoice_number}</p><p className="mt-1 text-[10px] text-slate-400">{item.customer_name ?? "Walk-in Customer"} · {new Date(item.invoice_date).toLocaleString("en-IN")}</p></div><div className="text-right"><p className="text-xs font-bold">{formatMoney(item.total_amount)}</p><p className="text-[9px] capitalize text-slate-400">{item.payment_status}</p></div><a href={`/sales/pos/invoice/${item.id}/print`} target="_blank" className="inline-flex h-8 items-center justify-center gap-1 rounded-md border border-slate-200 px-3 text-[10px] font-medium dark:border-slate-700"><Eye className="size-3" /> View</a></div>)}</div>}</div></Shell>;
}
```

==================================================
UPDATE FILE: src/components/products/categories-manager.tsx
==================================================

File: src/components/products/categories-manager.tsx

```tsx
"use client";

import {
  Check,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useConfirm } from "@/components/ui/confirm-provider";
import { useMemo, useState, useTransition } from "react";
import type { CategoryRecord } from "@/types/product";
import {
  createCategoryAction,
  deleteCategoryAction,
  updateCategoryAction,
} from "@/services/products/mutations";
import {
  ProductButton,
  ProductInput,
  ProductToast,
  useProductToast,
} from "@/components/products/product-ui";

export function CategoriesManager({
  categories,
}: {
  categories: CategoryRecord[];
}) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<CategoryRecord | null>(null);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [pending, startTransition] = useTransition();
  const notification = useProductToast();
  const confirm = useConfirm();

  const filtered = useMemo(() => {
    const search = query.trim().toLowerCase();

    if (!search) return categories;

    return categories.filter(
      (category) =>
        category.name.toLowerCase().includes(search) ||
        category.description?.toLowerCase().includes(search),
    );
  }, [categories, query]);

  function clearEditor() {
    setAdding(false);
    setEditing(null);
    setName("");
    setDescription("");
  }

  function beginAdd() {
    setEditing(null);
    setAdding(true);
    setName("");
    setDescription("");
  }

  function beginEdit(category: CategoryRecord) {
    setAdding(false);
    setEditing(category);
    setName(category.name);
    setDescription(category.description ?? "");
  }

  function save() {
    startTransition(async () => {
      try {
        const result = editing ? await updateCategoryAction(editing.id, name, description, editing.is_active) : await createCategoryAction(name, description);
        if (result.ok) { notification.success(result.message); clearEditor(); router.refresh(); }
        else notification.error(result.message || "Something went wrong. Please try again.");
      } catch (error) {
        console.error("Category save failed", error);
        notification.error("Something went wrong. Please try again.");
      }
    });
  }

  async function remove(category: CategoryRecord) {
    const accepted = await confirm({
      title: "Delete Category?",
      description: `Delete category "${category.name}"? Categories currently in use will be archived.`,
      confirmLabel: "Delete / Archive",
      tone: "danger",
    });

    if (!accepted) return;

    startTransition(async () => {
      const result = await deleteCategoryAction(category.id);

      if (result.ok) {
        notification.success(result.message);
        router.refresh();
      } else {
        notification.error(result.message);
      }
    });
  }

  return (
    <>
      <div className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#0b1d2b]">
        <div className="flex flex-col gap-3 border-b border-slate-200 p-4 dark:border-slate-800 sm:flex-row sm:items-center">
          <div>
            <h2 className="text-sm font-semibold">Manage Categories</h2>
            <p className="mt-1 text-[10px] text-slate-400">
              Organize products into reusable categories.
            </p>
          </div>

          <ProductButton className="sm:ml-auto" onClick={beginAdd}>
            <Plus className="size-3.5" />
            Add Category
          </ProductButton>
        </div>

        {(adding || editing) && (
          <div className="grid gap-2 border-b border-indigo-100 bg-indigo-50/40 p-4 dark:border-indigo-500/20 dark:bg-indigo-500/5 sm:grid-cols-[1fr_2fr_auto]">
            <ProductInput
              placeholder="Category name"
              value={name}
              onChange={(event) => setName(event.target.value)}
            />

            <ProductInput
              placeholder="Description"
              value={description}
              onChange={(event) => setDescription(event.target.value)}
            />

            <div className="flex gap-2">
              <ProductButton loading={pending} onClick={save}>
                <Check className="size-3.5" />
                Save
              </ProductButton>

              <ProductButton
                variant="secondary"
                onClick={clearEditor}
                disabled={pending}
              >
                <X className="size-3.5" />
              </ProductButton>
            </div>
          </div>
        )}

        <div className="border-b border-slate-200 p-3 dark:border-slate-800">
          <div className="relative max-w-sm">
            <Search className="absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-slate-400" />
            <ProductInput
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search categories..."
              className="pl-9"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[620px]">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800">
                {[
                  "Category Name",
                  "Description",
                  "Product Count",
                  "Status",
                  "Edit",
                  "Delete",
                ].map((item) => (
                  <th
                    key={item}
                    className="px-4 py-3 text-left text-[10px] font-semibold text-slate-500"
                  >
                    {item}
                  </th>
                ))}
              </tr>
            </thead>

            <tbody>
              {filtered.map((category) => (
                <tr
                  key={category.id}
                  className="border-b border-slate-100 text-xs last:border-none dark:border-slate-800"
                >
                  <td className="px-4 py-3 font-medium">
                    {category.name}
                  </td>

                  <td className="px-4 py-3 text-slate-500">
                    {category.description || "—"}
                  </td>

                  <td className="px-4 py-3">
                    {category.product_count ?? 0}
                  </td>

                  <td className="px-4 py-3">
                    <span
                      className={
                        category.is_active
                          ? "rounded bg-emerald-50 px-2 py-1 text-[10px] text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-400"
                          : "rounded bg-slate-100 px-2 py-1 text-[10px] text-slate-500 dark:bg-slate-800"
                      }
                    >
                      {category.is_active ? "Active" : "Inactive"}
                    </span>
                  </td>

                  <td className="px-4 py-3">
                    <button
                      onClick={() => beginEdit(category)}
                      className="text-indigo-500"
                    >
                      <Pencil className="size-4" />
                    </button>
                  </td>

                  <td className="px-4 py-3">
                    <button
                      disabled={pending}
                      onClick={() => remove(category)}
                      className="text-red-500 disabled:opacity-50"
                    >
                      <Trash2 className="size-4" />
                    </button>
                  </td>
                </tr>
              ))}

              {!filtered.length && (
                <tr>
                  <td
                    colSpan={6}
                    className="px-4 py-12 text-center text-xs text-slate-400"
                  >
                    No categories found
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {notification.toast && (
        <ProductToast
          {...notification.toast}
          onClose={notification.clear}
        />
      )}
    </>
  );
}
```

==================================================
UPDATE FILE: src/components/customers/customer-table.tsx
==================================================

File: src/components/customers/customer-table.tsx

```tsx
"use client";

import { MoreVertical, Pencil, UserRoundSearch } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import type { CustomerListItem } from "@/types/customer";
import { CustomerStatusBadge, Money } from "@/components/customers/customer-ui";
import { FloatingActionMenu, floatingMenuItemClass } from "@/components/ui/floating-action-menu";

export function CustomerTable({ customers }: { customers: CustomerListItem[] }) {
  const [open, setOpen] = useState<string | null>(null);

  if (!customers.length) return <div className="p-10 text-center text-xs text-slate-400">No customers found.</div>;

  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[900px] text-left text-[11px]">
        <thead className="bg-slate-50 text-[10px] uppercase tracking-wide text-slate-400 dark:bg-slate-950/40">
          <tr>{["Customer","Mobile","Email","Total Purchases","Receivable","Status","Actions"].map((h)=><th key={h} className="px-3 py-2.5 font-medium">{h}</th>)}</tr>
        </thead>
        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
          {customers.map((customer)=>(
            <tr key={customer.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
              <td className="px-3 py-2.5"><Link href={`/customers/${customer.id}`} className="font-medium hover:text-indigo-600">{customer.name}</Link></td>
              <td className="px-3 py-2.5">{customer.mobile || "—"}</td>
              <td className="px-3 py-2.5">{customer.email || "—"}</td>
              <td className="px-3 py-2.5"><Money value={customer.total_purchases}/></td>
              <td className="px-3 py-2.5"><Money value={customer.receivable}/></td>
              <td className="px-3 py-2.5"><CustomerStatusBadge active={customer.is_active}/></td>
              <td className="px-3 py-2.5 text-right">
                <FloatingActionMenu
                  open={open === customer.id}
                  onOpenChange={(next) => setOpen(next ? customer.id : null)}
                  width={160}
                  trigger={<button type="button" onClick={() => setOpen(open === customer.id ? null : customer.id)} className="grid size-7 place-items-center rounded-md border border-slate-200 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:border-slate-700 dark:hover:bg-slate-800"><MoreVertical className="size-3.5" /></button>}
                >
                  <Link href={`/customers/${customer.id}`} onClick={()=>setOpen(null)} className={floatingMenuItemClass}><UserRoundSearch className="size-3.5" />View profile</Link>
                  <Link href={`/customers?edit=${customer.id}`} onClick={()=>setOpen(null)} className={floatingMenuItemClass}><Pencil className="size-3.5" />Edit customer</Link>
                </FloatingActionMenu>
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
NEW FILE: scripts/audit-ui-overlays.mjs
==================================================

File: scripts/audit-ui-overlays.mjs

```js
import fs from "node:fs";
import path from "node:path";

const root = path.resolve("src");
const issues = [];

function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full);
    else if (/\.(ts|tsx)$/.test(entry.name)) inspect(full);
  }
}

function inspect(file) {
  const text = fs.readFileSync(file, "utf8");
  const relative = path.relative(process.cwd(), file);

  if (/\bwindow\.confirm\s*\(/.test(text) || /\bwindow\.alert\s*\(/.test(text)) {
    issues.push(`${relative}: native alert/confirm found`);
  }

  if (/overflow-x-auto[\s\S]{0,12000}absolute right-[^\"]+top-[^\"]+z-\d+/m.test(text)) {
    issues.push(`${relative}: table dropdown may be clipped; use FloatingActionMenu`);
  }
}

walk(root);

if (issues.length) {
  console.error("\nBillnivo UI overlay audit failed:\n");
  for (const issue of issues) console.error(`- ${issue}`);
  process.exitCode = 1;
} else {
  console.log("Billnivo UI overlay audit passed.");
}
```

# Verification checklist

## Expense permission

For a user who should see Expenses:

```text
permission_key = expenses
enabled        = true
can_view       = true
```

The page should open.

For a user without view access:

```text
enabled = false
```

or:

```text
can_view = false
```

the user should be redirected to Dashboard and receive the existing modern Billnivo access toast instead of a Runtime/500 page.

## Invoice desktop

Click the three-dot button.

Expected:

- menu is not clipped by the table
- no horizontal scroll is required to see the menu
- menu may extend outside the table card
- it automatically stays inside the browser viewport
- light/dark styling is correct

## Invoice mobile

At 320px / 375px / 390px:

- no horizontal invoice table
- compact invoice rows fit the screen
- tap a row
- bottom sheet opens
- Total / Paid / Due / Payment / Status / Delivery are visible
- View invoice and three-dot actions remain available

## Modern confirmations

Confirm that there are no browser-native confirmation dialogs.

Check:

- Notification delete
- Delete selected notifications
- Delete all notifications
- Clear POS bill
- Cancel held bill
- Delete/archive category

All must use the Billnivo popup with:

- dark mode
- light mode
- responsive mobile layout
- overlay
- Cancel
- Confirm/Delete action

## Notification date/action overlap

The relative date must remain readable and must not sit behind Edit/Delete/three-dot controls.

## Audit

Run:

```powershell
node scripts/audit-ui-overlays.mjs
```

If it reports another table dropdown file, convert that action menu to `FloatingActionMenu`.
