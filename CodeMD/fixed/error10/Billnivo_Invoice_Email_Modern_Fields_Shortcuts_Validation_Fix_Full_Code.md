# Billnivo — Invoice Email + Modern Fields + Keyboard Shortcuts + Validation Audit Fix

## SOURCE REVIEW

This patch was prepared from the latest uploaded `src(1).zip`.

### Root cause of `Unable to prepare invoice email`

The current `prepareInvoiceEmailAction()` directly inserts a row into `invoice_deliveries`. The existing `invoice_deliveries` RLS policy is still role-based, while the rest of Billnivo has moved to `shop_user_permissions`. That mismatch can reject the insert and the server action returns the generic response:

```text
{"ok":false,"message":"Unable to prepare invoice email."}
```

The fix moves the email-share delivery insert behind a secure PostgreSQL RPC. The RPC validates:

- authenticated user
- active `shop_users` membership
- current shop ownership of the invoice
- `invoices.enabled`
- `invoices.can_update` for non Owner/Admin users
- customer email / recipient

The app still opens the user's configured email application using `mailto:` because no transactional email provider exists in the uploaded project. It does **not** falsely claim that an email was delivered by a server provider.

### Form control audit

The uploaded source contains 22 native `<select>` usages and 23 date/datetime fields. Instead of adding a new UI library, this patch upgrades the existing Billnivo primitives and adds project-wide native-control hardening so old and new modules share the same:

- light theme
- dark theme
- hover state
- focus state
- disabled state
- select option colors
- browser autofill colors
- date/calendar picker theme
- mobile sizing

### Validation audit

The source contains reusable validators for all major business modules. The audit found that the current create/update mutation services already validate server-side and the primary create/update forms already render returned field errors. The included audit script prevents future create/update mutation files from being added without reusable validation.

Run after applying this patch:

```powershell
node scripts/audit-form-validation.mjs
```

Expected:

```text
Billnivo create/update validation audit passed.
```

### Keyboard shortcuts

Shortcuts never bypass permissions. Module navigation is filtered through the same permission-aware navigation used by Billnivo. Action shortcuts only click visible/enabled controls on the current page.

| Shortcut | Action |
|---|---|
| Ctrl/Cmd + K | Global search |
| Ctrl/Cmd + Shift + A | Create / Add |
| Ctrl/Cmd + Shift + E | Edit / Update |
| Ctrl/Cmd + Shift + Delete | Delete / Archive |
| Ctrl/Cmd + Enter | Submit / Save form |
| Ctrl/Cmd + Shift + / | Open shortcut help |
| Alt + 1..9 | Dashboard through Payments |
| Alt + Shift + 1..9 | Expenses through Brands |

The Profile dropdown gets a new **Keyboard Shortcuts** item. The popup contains every shortcut and a **Download PDF** button backed by `/shortcuts/pdf`.

## FILES TO CREATE / UPDATE

- NEW FILE: `src/lib/shortcuts.ts`
- NEW FILE: `src/components/shortcuts/shortcut-help-dialog.tsx`
- NEW FILE: `src/components/shortcuts/shortcut-provider.tsx`
- NEW FILE: `src/app/shortcuts/pdf/route.ts`
- UPDATE FILE: `src/components/layout/app-shell.tsx`
- UPDATE FILE: `src/components/layout/header.tsx`
- UPDATE FILE: `src/components/profile/header-profile-menu.tsx`
- UPDATE FILE: `src/lib/app-navigation.ts`
- UPDATE FILE: `src/components/ui/primitives.tsx`
- UPDATE FILE: `src/components/supplier-purchases/module-ui.tsx`
- UPDATE FILE: `src/app/globals.css`
- UPDATE FILE: `src/services/invoices/auth.ts`
- UPDATE FILE: `src/services/invoices/mutations.ts`
- NEW FILE: `supabase/migrations/20260817_invoice_email_permission_fix.sql`
- NEW FILE: `scripts/audit-form-validation.mjs`

## APPLY ORDER

1. Apply the SQL migration first:

```text
supabase/migrations/20260817_invoice_email_permission_fix.sql
```

2. Apply every code file below.

3. Run:

```powershell
node scripts/audit-form-validation.mjs
npm run build
npm run dev
```

4. Test Invoice -> three dot -> Email invoice.

5. Open Profile -> Keyboard Shortcuts -> Download PDF.


==================================================
NEW FILE: src/lib/shortcuts.ts
==================================================

File: src/lib/shortcuts.ts

```ts
export interface BillnivoShortcut {
  id: string;
  label: string;
  keys: string[];
  href?: string;
  action?: "search" | "create" | "edit" | "delete" | "submit" | "help";
}

export const BILLNIVO_SHORTCUTS: BillnivoShortcut[] = [
  { id: "search", label: "Global search", keys: ["Ctrl", "K"], action: "search" },
  { id: "create", label: "Create / Add current module", keys: ["Ctrl", "Shift", "A"], action: "create" },
  { id: "edit", label: "Edit / Update current record", keys: ["Ctrl", "Shift", "E"], action: "edit" },
  { id: "delete", label: "Delete current/selected record", keys: ["Ctrl", "Shift", "Delete"], action: "delete" },
  { id: "submit", label: "Submit / Save current form", keys: ["Ctrl", "Enter"], action: "submit" },
  { id: "help", label: "Open keyboard shortcuts", keys: ["Ctrl", "Shift", "/"], action: "help" },

  { id: "dashboard", label: "Dashboard", keys: ["Alt", "1"], href: "/dashboard" },
  { id: "pos", label: "Sales / POS", keys: ["Alt", "2"], href: "/sales/pos" },
  { id: "products", label: "Products", keys: ["Alt", "3"], href: "/products" },
  { id: "purchases", label: "Purchases", keys: ["Alt", "4"], href: "/purchases" },
  { id: "inventory", label: "Inventory", keys: ["Alt", "5"], href: "/inventory" },
  { id: "customers", label: "Customers", keys: ["Alt", "6"], href: "/customers" },
  { id: "suppliers", label: "Suppliers", keys: ["Alt", "7"], href: "/suppliers" },
  { id: "invoices", label: "Invoices", keys: ["Alt", "8"], href: "/invoices" },
  { id: "payments", label: "Payments", keys: ["Alt", "9"], href: "/payments" },

  { id: "expenses", label: "Expenses", keys: ["Alt", "Shift", "1"], href: "/expenses" },
  { id: "profit", label: "Profit & Loss", keys: ["Alt", "Shift", "2"], href: "/profit-loss" },
  { id: "reports", label: "Reports", keys: ["Alt", "Shift", "3"], href: "/reports" },
  { id: "notifications", label: "Notifications", keys: ["Alt", "Shift", "4"], href: "/notifications" },
  { id: "shops", label: "Shops", keys: ["Alt", "Shift", "5"], href: "/shops" },
  { id: "users", label: "Users", keys: ["Alt", "Shift", "6"], href: "/users" },
  { id: "branches", label: "Branches", keys: ["Alt", "Shift", "7"], href: "/branches" },
  { id: "units", label: "Units", keys: ["Alt", "Shift", "8"], href: "/units" },
  { id: "brands", label: "Brands", keys: ["Alt", "Shift", "9"], href: "/brands" },
];

export function shortcutText(keys: string[]) {
  return keys.join(" + ");
}
```

==================================================
NEW FILE: src/components/shortcuts/shortcut-help-dialog.tsx
==================================================

File: src/components/shortcuts/shortcut-help-dialog.tsx

```tsx
"use client";

import { Download, Keyboard, X } from "lucide-react";
import { BILLNIVO_SHORTCUTS, shortcutText } from "@/lib/shortcuts";

export function ShortcutHelpDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  if (!open) return null;

  const actions = BILLNIVO_SHORTCUTS.filter((item) => item.action);
  const modules = BILLNIVO_SHORTCUTS.filter((item) => item.href);

  return (
    <>
      <button type="button" aria-label="Close keyboard shortcuts" onClick={onClose} className="fixed inset-0 z-[90] bg-slate-950/60 backdrop-blur-[2px]" />
      <section className="fixed inset-x-2 bottom-2 top-16 z-[95] flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white text-slate-900 shadow-2xl sm:left-1/2 sm:right-auto sm:top-1/2 sm:bottom-auto sm:max-h-[min(760px,calc(100vh-2rem))] sm:w-[min(720px,calc(100vw-2rem))] sm:-translate-x-1/2 sm:-translate-y-1/2 dark:border-slate-700 dark:bg-[#071925] dark:text-slate-100">
        <header className="flex shrink-0 items-start gap-3 border-b border-slate-200 p-4 sm:p-5 dark:border-slate-800">
          <div className="grid size-10 shrink-0 place-items-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-500/10 dark:text-violet-300"><Keyboard className="size-5" /></div>
          <div className="min-w-0 flex-1">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">Keyboard Shortcuts</h2>
            <p className="mt-1 text-[10px] leading-4 text-slate-500 dark:text-slate-400">Navigate Billnivo and trigger common actions without leaving the keyboard.</p>
          </div>
          <button type="button" onClick={onClose} className="grid size-8 place-items-center rounded-lg text-slate-500 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"><X className="size-4" /></button>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-5">
          <ShortcutSection title="Actions" items={actions} />
          <div className="mt-5"><ShortcutSection title="Modules" items={modules} /></div>
          <p className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-[9px] leading-5 text-amber-700 dark:border-amber-500/20 dark:bg-amber-500/10 dark:text-amber-300">Shortcuts never bypass permissions. If a module/action is not available to the signed-in user, Billnivo will not navigate or click it.</p>
        </div>

        <footer className="flex shrink-0 flex-col-reverse gap-2 border-t border-slate-200 p-3 min-[430px]:flex-row min-[430px]:justify-end dark:border-slate-800 sm:p-4">
          <button type="button" onClick={onClose} className="h-10 rounded-lg border border-slate-200 bg-white px-4 text-[10px] font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-900 min-[430px]:h-9">Close</button>
          <a href="/shortcuts/pdf" target="_blank" rel="noreferrer" className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-indigo-600 to-violet-600 px-4 text-[10px] font-semibold text-white min-[430px]:h-9"><Download className="size-3.5" />Download PDF</a>
        </footer>
      </section>
    </>
  );
}

function ShortcutSection({ title, items }: { title: string; items: typeof BILLNIVO_SHORTCUTS }) {
  return (
    <section>
      <h3 className="mb-2 text-[10px] font-bold uppercase tracking-wide text-slate-400">{title}</h3>
      <div className="grid gap-2 sm:grid-cols-2">
        {items.map((item) => (
          <div key={item.id} className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-950/60">
            <span className="min-w-0 text-[10px] font-medium text-slate-700 dark:text-slate-200">{item.label}</span>
            <kbd className="shrink-0 rounded-md border border-slate-300 bg-white px-2 py-1 text-[8px] font-semibold text-slate-600 shadow-sm dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200">{shortcutText(item.keys)}</kbd>
          </div>
        ))}
      </div>
    </section>
  );
}
```

==================================================
NEW FILE: src/components/shortcuts/shortcut-provider.tsx
==================================================

File: src/components/shortcuts/shortcut-provider.tsx

```tsx
"use client";

import { ReactNode, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuthIdentity } from "@/components/auth/auth-provider";
import { ShortcutHelpDialog } from "@/components/shortcuts/shortcut-help-dialog";
import { BILLNIVO_SHORTCUTS } from "@/lib/shortcuts";
import { visibleNavigation } from "@/lib/app-navigation";

function editableTarget(target: EventTarget | null) {
  const node = target as HTMLElement | null;
  if (!node) return false;
  return node.tagName === "INPUT" || node.tagName === "TEXTAREA" || node.tagName === "SELECT" || node.isContentEditable;
}

function visible(element: HTMLElement) {
  const rect = element.getBoundingClientRect();
  const style = window.getComputedStyle(element);
  return rect.width > 0 && rect.height > 0 && style.visibility !== "hidden" && style.display !== "none";
}

function clickByLabels(labels: RegExp[]) {
  const explicit = document.querySelector<HTMLElement>("[data-shortcut-action]:not([disabled])");
  if (explicit && visible(explicit)) {
    const action = explicit.dataset.shortcutAction;
    if (labels.some((regex) => regex.test(action ?? ""))) {
      explicit.click();
      return true;
    }
  }

  const candidates = Array.from(document.querySelectorAll<HTMLElement>("button:not([disabled]),a[href]"));
  const match = candidates.find((element) => visible(element) && labels.some((regex) => regex.test((element.textContent ?? "").trim())));
  if (!match) return false;
  match.click();
  return true;
}

function moduleShortcut(event: KeyboardEvent) {
  if (!event.altKey) return null;
  const match = event.code.match(/^Digit([1-9])$/);
  const digit = match?.[1];
  if (!digit) return null;
  const keys = event.shiftKey ? ["Alt", "Shift", digit] : ["Alt", digit];
  return BILLNIVO_SHORTCUTS.find((item) => item.href && item.keys.join("+") === keys.join("+")) ?? null;
}

export function ShortcutProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const identity = useAuthIdentity();
  const [helpOpen, setHelpOpen] = useState(false);

  useEffect(() => {
    const openHelp = () => setHelpOpen(true);
    window.addEventListener("billnivo:open-shortcuts", openHelp);
    return () => window.removeEventListener("billnivo:open-shortcuts", openHelp);
  }, []);

  useEffect(() => {
    const navigation = visibleNavigation(identity);

    const handler = (event: KeyboardEvent) => {
      const primaryModifier = event.ctrlKey || event.metaKey;

      if (primaryModifier && !event.shiftKey && event.key.toLowerCase() === "k") {
        event.preventDefault();
        document.querySelector<HTMLInputElement>("[data-global-search]")?.focus();
        return;
      }

      if (primaryModifier && event.shiftKey && event.code === "Slash") {
        event.preventDefault();
        setHelpOpen(true);
        return;
      }

      if (primaryModifier && event.key === "Enter") {
        event.preventDefault();
        const submit = Array.from(document.querySelectorAll<HTMLButtonElement>('button[type="submit"]:not([disabled])')).find(visible);
        if (submit) submit.click();
        else document.querySelector<HTMLFormElement>("form")?.requestSubmit();
        return;
      }

      if (!editableTarget(event.target) && primaryModifier && event.shiftKey && event.key.toLowerCase() === "a") {
        event.preventDefault();
        clickByLabels([/^create\b/i, /^add\b/i, /^new\b/i, /^\+\s*(create|add|new)\b/i]);
        return;
      }

      if (!editableTarget(event.target) && primaryModifier && event.shiftKey && event.key.toLowerCase() === "e") {
        event.preventDefault();
        clickByLabels([/^edit\b/i, /^update\b/i]);
        return;
      }

      if (!editableTarget(event.target) && primaryModifier && event.shiftKey && event.key === "Delete") {
        event.preventDefault();
        clickByLabels([/^delete\b/i, /^archive\b/i]);
        return;
      }

      if (!editableTarget(event.target)) {
        const shortcut = moduleShortcut(event);
        if (shortcut?.href && navigation.some((item) => item.href === shortcut.href)) {
          event.preventDefault();
          router.push(shortcut.href);
        }
      }
    };

    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [identity, router]);

  return <>{children}<ShortcutHelpDialog open={helpOpen} onClose={() => setHelpOpen(false)} /></>;
}
```

==================================================
NEW FILE: src/app/shortcuts/pdf/route.ts
==================================================

File: src/app/shortcuts/pdf/route.ts

```ts
import { NextResponse } from "next/server";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { BILLNIVO_SHORTCUTS, shortcutText } from "@/lib/shortcuts";

export const dynamic = "force-dynamic";

export async function GET() {
  const pdf = await PDFDocument.create();
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  let page = pdf.addPage([595.28, 841.89]);
  const { height } = page.getSize();

  page.drawText("Billnivo Keyboard Shortcuts", { x: 46, y: height - 62, size: 20, font: bold, color: rgb(0.20, 0.12, 0.85) });
  page.drawText("Fast navigation and common actions", { x: 46, y: height - 82, size: 9, font: regular, color: rgb(0.35, 0.40, 0.50) });

  let y = height - 118;
  for (const item of BILLNIVO_SHORTCUTS) {
    if (y < 58) {
      page = pdf.addPage([595.28, 841.89]);
      y = page.getHeight() - 55;
    }
    drawRow(page, item.label, shortcutText(item.keys), y, regular, bold);
    y -= 30;
  }

  const bytes = await pdf.save();
  return new NextResponse(Buffer.from(bytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": 'attachment; filename="Billnivo-Keyboard-Shortcuts.pdf"',
      "Cache-Control": "no-store",
    },
  });
}

function drawRow(page: import("pdf-lib").PDFPage, label: string, keys: string, y: number, regular: import("pdf-lib").PDFFont, bold: import("pdf-lib").PDFFont) {
  page.drawRectangle({ x: 46, y: y - 8, width: 503, height: 25, color: rgb(0.965, 0.97, 0.985), borderColor: rgb(0.86, 0.88, 0.93), borderWidth: 0.6 });
  page.drawText(label, { x: 58, y, size: 9, font: regular, color: rgb(0.12, 0.16, 0.23) });
  const width = bold.widthOfTextAtSize(keys, 8);
  page.drawText(keys, { x: 535 - width, y, size: 8, font: bold, color: rgb(0.26, 0.18, 0.88) });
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
import { ShortcutProvider } from "@/components/shortcuts/shortcut-provider";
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
    <ShortcutProvider>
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
    </ShortcutProvider>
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
```

==================================================
UPDATE FILE: src/lib/app-navigation.ts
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

export function hasViewPermission(
  identity: {
    role?: string | null;
    permissions?: Array<{
      permissionKey: string;
      enabled: boolean;
      canView: boolean;
      canCreate?: boolean;
      canUpdate?: boolean;
      canDelete?: boolean;
    }> | null;
  } | null | undefined,
  key: string,
): boolean {
  if (!identity) {
    return false;
  }

  // Owner/Admin have full module visibility.
  if (
    identity.role === "owner" ||
    identity.role === "admin"
  ) {
    return true;
  }

  // Important:
  // Existing/older sessions may not yet contain `permissions`.
  const permissions = Array.isArray(identity.permissions)
    ? identity.permissions
    : [];

  const permission = permissions.find(
    (item) => item.permissionKey === key,
  );

  if (!permission) {
    return false;
  }

  return Boolean(
    permission.enabled &&
    permission.canView,
  );
}

export function visibleNavigation(
  identity: Parameters<typeof hasViewPermission>[0],
) {
  if (!identity) {
    return [];
  }

  return APP_NAVIGATION.filter((item) =>
    hasViewPermission(identity, item.permissionKey) ||
    Boolean(item.fallbackPermissionKey && hasViewPermission(identity, item.fallbackPermissionKey)),
  );
}
```

==================================================
UPDATE FILE: src/components/ui/primitives.tsx
==================================================

File: src/components/ui/primitives.tsx

```tsx
"use client";

import {
  ButtonHTMLAttributes,
  InputHTMLAttributes,
  ReactNode,
  SelectHTMLAttributes,
  TextareaHTMLAttributes,
} from "react";
import { ChevronDown, LoaderCircle } from "lucide-react";
import { cn } from "@/lib/utils";

export function Button({ className, variant = "primary", size = "md", loading, children, disabled, ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "secondary" | "ghost" | "danger"; size?: "sm" | "md"; loading?: boolean; }) {
  const variants = {
    primary: "bg-gradient-to-r from-indigo-600 to-violet-600 text-white shadow-sm hover:from-indigo-700 hover:to-violet-700 dark:hover:from-indigo-500 dark:hover:to-violet-500",
    secondary: "border border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-slate-600 dark:hover:bg-slate-800",
    ghost: "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800",
    danger: "bg-rose-600 text-white hover:bg-rose-700 dark:bg-rose-600 dark:hover:bg-rose-500",
  };
  return <button disabled={disabled || loading} className={cn("inline-flex items-center justify-center gap-2 rounded-lg font-medium transition focus:outline-none focus:ring-2 focus:ring-indigo-500/30 disabled:pointer-events-none disabled:opacity-50", size === "sm" ? "h-8 px-3 text-xs" : "h-10 px-4 text-sm", variants[variant], className)} {...props}>{loading && <LoaderCircle className="size-4 animate-spin" />}{children}</button>;
}

export function Input({ className, type, ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return <input type={type} data-billnivo-field data-field-kind={type === "date" || type === "datetime-local" ? "date" : "input"} className={cn("h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 hover:border-slate-300 hover:bg-slate-50/40 focus:border-indigo-500 focus:bg-white focus:ring-2 focus:ring-indigo-500/10 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400 dark:border-slate-700 dark:bg-slate-950/70 dark:text-slate-100 dark:placeholder:text-slate-500 dark:hover:border-slate-600 dark:hover:bg-slate-900 dark:focus:border-violet-500 dark:focus:bg-slate-950 dark:focus:ring-violet-500/10 dark:disabled:bg-slate-900 dark:disabled:text-slate-500", className)} {...props} />;
}

export function Select({ className, children, ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  return <span className="relative inline-flex w-full min-w-0"><select data-billnivo-field data-field-kind="select" className={cn("h-10 w-full appearance-none rounded-lg border border-slate-200 bg-white px-3 pr-9 text-sm text-slate-800 outline-none transition hover:border-slate-300 hover:bg-slate-50/40 focus:border-indigo-500 focus:bg-white focus:ring-2 focus:ring-indigo-500/10 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400 dark:border-slate-700 dark:bg-slate-950/70 dark:text-slate-100 dark:hover:border-slate-600 dark:hover:bg-slate-900 dark:focus:border-violet-500 dark:focus:bg-slate-950 dark:focus:ring-violet-500/10 dark:disabled:bg-slate-900 dark:disabled:text-slate-500", className)} {...props}>{children}</select><ChevronDown aria-hidden="true" className="pointer-events-none absolute right-3 top-1/2 size-3.5 -translate-y-1/2 text-slate-400 dark:text-slate-500" /></span>;
}

export function Textarea({ className, ...props }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea data-billnivo-field data-field-kind="textarea" className={cn("min-h-24 w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 hover:border-slate-300 hover:bg-slate-50/40 focus:border-indigo-500 focus:bg-white focus:ring-2 focus:ring-indigo-500/10 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400 dark:border-slate-700 dark:bg-slate-950/70 dark:text-slate-100 dark:placeholder:text-slate-500 dark:hover:border-slate-600 dark:hover:bg-slate-900 dark:focus:border-violet-500 dark:focus:bg-slate-950 dark:focus:ring-violet-500/10", className)} {...props} />;
}

export function Switch({ checked, onCheckedChange, disabled = false, name, label, size = "md", className }: { checked: boolean; onCheckedChange: (checked: boolean) => void; disabled?: boolean; name?: string; label: string; size?: "sm" | "md"; className?: string; }) {
  const track = size === "sm" ? "h-5 w-9" : "h-6 w-11";
  const knob = "size-4";
  const onLeft = size === "sm" ? "left-[18px]" : "left-6";
  return <span className={cn("inline-flex items-center", className)}>{name ? <input type="hidden" name={name} value={checked ? "on" : ""} /> : null}<button type="button" role="switch" aria-checked={checked} aria-label={label} disabled={disabled} onClick={() => onCheckedChange(!checked)} className={cn("relative shrink-0 rounded-full border transition duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 dark:focus-visible:ring-offset-slate-950", track, checked ? "border-indigo-600 bg-indigo-600 hover:bg-indigo-700 dark:border-violet-500 dark:bg-violet-600 dark:hover:bg-violet-500" : "border-slate-300 bg-slate-200 hover:bg-slate-300 dark:border-slate-600 dark:bg-slate-700 dark:hover:bg-slate-600")}><span className={cn("absolute top-1/2 -translate-y-1/2 rounded-full bg-white shadow-sm ring-1 ring-black/5 transition-all duration-200", knob, checked ? onLeft : "left-1")} /></button></span>;
}

export function Field({ label, required, error, hint, children, className }: { label: string; required?: boolean; error?: string; hint?: string; children: ReactNode; className?: string; }) {
  return <label className={cn("block", className)}><span className="mb-1.5 block text-[11px] font-medium text-slate-600 dark:text-slate-300">{label}{required && <span className="ml-0.5 text-rose-500">*</span>}</span>{children}{error ? <span role="alert" className="mt-1 block text-[11px] text-rose-500">{error}</span> : hint ? <span className="mt-1 block text-[10px] text-slate-400 dark:text-slate-500">{hint}</span> : null}</label>;
}

export function Card({ children, className }: { children: ReactNode; className?: string }) { return <div className={cn("rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900/70", className)}>{children}</div>; }
export function StatusBadge({ status }: { status: "Active" | "Inactive" }) { return <span className={cn("inline-flex rounded px-2 py-1 text-[10px] font-medium", status === "Active" ? "bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-400" : "bg-rose-50 text-rose-600 dark:bg-rose-500/10 dark:text-rose-400")}>{status}</span>; }
export function Skeleton({ className }: { className?: string }) { return <div className={cn("animate-pulse rounded bg-slate-200 dark:bg-slate-800", className)} />; }
```

==================================================
UPDATE FILE: src/components/supplier-purchases/module-ui.tsx
==================================================

File: src/components/supplier-purchases/module-ui.tsx

```tsx
"use client";

import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  LoaderCircle,
  PackageOpen,
  X,
} from "lucide-react";
import type {
  ButtonHTMLAttributes,
  InputHTMLAttributes,
  ReactNode,
  SelectHTMLAttributes,
  TextareaHTMLAttributes,
} from "react";
import {
  useEffect,
  useState,
} from "react";

export function cn(
  ...values: Array<
    string | false | null | undefined
  >
) {
  return values.filter(Boolean).join(" ");
}

export function ModuleButton({
  variant = "primary",
  loading,
  className,
  disabled,
  children,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?:
    | "primary"
    | "secondary"
    | "ghost"
    | "danger";
  loading?: boolean;
}) {
  const styles = {
    primary:
      "bg-gradient-to-r from-indigo-600 to-violet-600 text-white hover:from-indigo-700 hover:to-violet-700",
    secondary:
      "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800",
    ghost:
      "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800",
    danger:
      "bg-red-600 text-white hover:bg-red-700",
  };

  return (
    <button
      {...props}
      disabled={disabled || loading}
      className={cn(
        "inline-flex h-9 items-center justify-center gap-2 rounded-md px-3 text-xs font-medium shadow-sm transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 disabled:pointer-events-none disabled:opacity-50",
        styles[variant],
        className,
      )}
    >
      {loading && (
        <LoaderCircle className="size-4 animate-spin" />
      )}
      {children}
    </button>
  );
}

export function ModuleInput({
  className,
  ...props
}: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      {...props}
      className={cn(
        "h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-800 outline-none transition placeholder:text-slate-400 hover:border-slate-300 hover:bg-slate-50/40 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/10 dark:border-slate-700 dark:bg-slate-950/70 dark:text-slate-100 dark:hover:border-slate-600 dark:hover:bg-slate-900 dark:focus:border-violet-500",
        className,
      )}
    />
  );
}

export function ModuleSelect({ className, children, ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <span className="relative inline-flex w-full min-w-0">
      <select
        {...props}
        data-billnivo-field
        data-field-kind="select"
        className={cn(
          "h-10 w-full appearance-none rounded-lg border border-slate-200 bg-white px-3 pr-9 text-xs text-slate-800 outline-none transition hover:border-slate-300 hover:bg-slate-50/40 focus:border-indigo-500 focus:bg-white focus:ring-2 focus:ring-indigo-500/10 dark:border-slate-700 dark:bg-slate-950/70 dark:text-slate-100 dark:hover:border-slate-600 dark:hover:bg-slate-900 dark:focus:border-violet-500 dark:focus:bg-slate-950 dark:focus:ring-violet-500/10",
          className,
        )}
      >
        {children}
      </select>
      <ChevronDown className="pointer-events-none absolute right-3 top-1/2 size-3.5 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
    </span>
  );
}

export function ModuleTextarea({
  className,
  ...props
}: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      {...props}
      className={cn(
        "min-h-24 w-full resize-y rounded-lg border border-slate-200 bg-white p-3 text-xs text-slate-800 outline-none transition placeholder:text-slate-400 hover:border-slate-300 hover:bg-slate-50/40 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/10 dark:border-slate-700 dark:bg-slate-950/70 dark:text-slate-100 dark:hover:border-slate-600 dark:hover:bg-slate-900 dark:focus:border-violet-500",
        className,
      )}
    />
  );
}

export function ModuleField({
  label,
  required,
  error,
  children,
}: {
  label: string;
  required?: boolean;
  error?: string;
  children: ReactNode;
}) {
  return (
    <label className="block min-w-0">
      <span className="mb-1.5 block text-[10px] font-medium text-slate-600 dark:text-slate-300">
        {label}
        {required && (
          <span className="ml-0.5 text-red-500">
            *
          </span>
        )}
      </span>

      {children}

      {error && (
        <span className="mt-1 block text-[10px] text-red-500">
          {error}
        </span>
      )}
    </label>
  );
}

export function ModuleCard({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  return (
    <div
      className={cn(
        "rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#0b1d2b]",
        className,
      )}
    >
      {children}
    </div>
  );
}

export function PaymentStatusBadge({
  status,
}: {
  status: string;
}) {
  const styles =
    status === "paid"
      ? "bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-400"
      : status === "partial"
        ? "bg-orange-50 text-orange-600 dark:bg-orange-500/10 dark:text-orange-400"
        : "bg-red-50 text-red-600 dark:bg-red-500/10 dark:text-red-400";

  return (
    <span
      className={cn(
        "inline-flex rounded px-2 py-1 text-[9px] font-medium capitalize",
        styles,
      )}
    >
      {status}
    </span>
  );
}

export function ActiveBadge({
  active,
}: {
  active: boolean;
}) {
  return (
    <span
      className={cn(
        "inline-flex rounded px-2 py-1 text-[9px] font-medium",
        active
          ? "bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-400"
          : "bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400",
      )}
    >
      {active ? "Active" : "Inactive"}
    </span>
  );
}

export function ModuleToast({
  message,
  type,
  onClose,
}: {
  message: string;
  type: "success" | "error";
  onClose: () => void;
}) {
  useEffect(() => {
    const timer =
      window.setTimeout(onClose, 4000);

    return () =>
      window.clearTimeout(timer);
  }, [onClose]);

  return (
    <div className="fixed bottom-5 left-1/2 z-[120] flex w-[min(360px,calc(100vw-2rem))] -translate-x-1/2 items-center gap-3 rounded-xl border border-slate-200 bg-white p-3 text-xs shadow-2xl dark:border-slate-700 dark:bg-slate-900">
      <div
        className={cn(
          "grid size-7 shrink-0 place-items-center rounded-full text-white",
          type === "success"
            ? "bg-emerald-500"
            : "bg-red-500",
        )}
      >
        {type === "success" ? (
          <CheckCircle2 className="size-4" />
        ) : (
          <AlertTriangle className="size-4" />
        )}
      </div>

      <span className="flex-1">
        {message}
      </span>

      <button
        type="button"
        onClick={onClose}
      >
        <X className="size-4 text-slate-400" />
      </button>
    </div>
  );
}

export function useModuleToast() {
  const [toast, setToast] =
    useState<{
      message: string;
      type: "success" | "error";
    } | null>(null);

  return {
    toast,
    success(message: string) {
      setToast({
        message,
        type: "success",
      });
    },
    error(message: string) {
      setToast({
        message,
        type: "error",
      });
    },
    clear() {
      setToast(null);
    },
  };
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="grid min-h-64 place-items-center p-8 text-center">
      <div>
        <div className="mx-auto grid size-14 place-items-center rounded-full bg-indigo-50 text-indigo-600 dark:bg-indigo-500/10 dark:text-indigo-400">
          <PackageOpen className="size-6" />
        </div>

        <h3 className="mt-4 text-sm font-semibold">
          {title}
        </h3>

        <p className="mt-1 max-w-sm text-xs leading-5 text-slate-500">
          {description}
        </p>

        {action && (
          <div className="mt-4">
            {action}
          </div>
        )}
      </div>
    </div>
  );
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmText,
  loading,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  description: string;
  confirmText: string;
  loading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  if (!open) {
    return null;
  }

  return (
    <div className="fixed inset-0 z-[110] grid place-items-center bg-slate-950/55 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-700 dark:bg-[#102331]">
        <div className="mx-auto grid size-12 place-items-center rounded-full bg-orange-100 text-orange-600 dark:bg-orange-500/10">
          <AlertTriangle className="size-6" />
        </div>

        <h2 className="mt-4 text-center text-base font-semibold">
          {title}
        </h2>

        <p className="mt-2 text-center text-xs leading-5 text-slate-500 dark:text-slate-400">
          {description}
        </p>

        <div className="mt-5 grid grid-cols-2 gap-2">
          <ModuleButton
            variant="secondary"
            onClick={onCancel}
            disabled={loading}
          >
            Cancel
          </ModuleButton>

          <ModuleButton
            variant="danger"
            loading={loading}
            onClick={onConfirm}
          >
            {confirmText}
          </ModuleButton>
        </div>
      </div>
    </div>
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

/* Billnivo form-control consistency ------------------------------------------------ */
:root { color-scheme: light; }
.dark { color-scheme: dark; }

/* Apply the same field behavior to older/raw controls that do not yet use primitives. */
input:not([type="checkbox"]):not([type="radio"]):not([type="range"]):not([type="file"]),
select,
textarea {
  transition: border-color 160ms ease, background-color 160ms ease, box-shadow 160ms ease, color 160ms ease;
}

select {
  color-scheme: light;
}
.dark select {
  color-scheme: dark;
}
select option,
select optgroup {
  background: #ffffff;
  color: #0f172a;
}
.dark select option,
.dark select optgroup {
  background: #071925;
  color: #e2e8f0;
}

input[type="date"],
input[type="datetime-local"],
input[type="time"] {
  color-scheme: light;
  min-width: 0;
}
.dark input[type="date"],
.dark input[type="datetime-local"],
.dark input[type="time"] {
  color-scheme: dark;
}

input[type="date"]::-webkit-calendar-picker-indicator,
input[type="datetime-local"]::-webkit-calendar-picker-indicator,
input[type="time"]::-webkit-calendar-picker-indicator {
  cursor: pointer;
  opacity: 0.72;
}
.dark input[type="date"]::-webkit-calendar-picker-indicator,
.dark input[type="datetime-local"]::-webkit-calendar-picker-indicator,
.dark input[type="time"]::-webkit-calendar-picker-indicator {
  filter: invert(1) brightness(1.15);
  opacity: 0.82;
}

/* Chromium autofill must not create a bright field inside dark theme. */
.dark input:-webkit-autofill,
.dark input:-webkit-autofill:hover,
.dark input:-webkit-autofill:focus,
.dark textarea:-webkit-autofill,
.dark select:-webkit-autofill {
  -webkit-text-fill-color: #f1f5f9;
  -webkit-box-shadow: 0 0 0 1000px #020617 inset;
  caret-color: #f1f5f9;
}

@media (max-width: 640px) {
  input,
  select,
  textarea,
  button {
    max-width: 100%;
  }
  select,
  input[type="date"],
  input[type="datetime-local"] {
    min-height: 2.5rem;
  }
}
```

==================================================
UPDATE FILE: src/services/invoices/auth.ts
==================================================

File: src/services/invoices/auth.ts

```ts
import "server-only";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { InvoiceShopContext, ShopRole } from "@/types/invoice-delivery";

export type InvoicePermission = "read" | "deliver";

interface InvoicePermissionRow {
  permission_key: string;
  enabled: boolean | null;
  can_view: boolean | null;
  can_update: boolean | null;
}

function allowed(role: ShopRole, rows: InvoicePermissionRow[], action: InvoicePermission) {
  if (role === "owner" || role === "admin") return true;
  const permission = rows.find((row) => row.permission_key === "invoices");
  if (!permission?.enabled) return false;
  return action === "read" ? Boolean(permission.can_view) : Boolean(permission.can_update);
}

export async function requireInvoiceContext(permission: InvoicePermission = "read"): Promise<InvoiceShopContext> {
  const supabase = await createClient();
  const { data: { user }, error: userError } = await supabase.auth.getUser();
  if (userError || !user) redirect("/login");

  const { data: membership, error } = await supabase
    .from("shop_users")
    .select("shop_id,branch_id,role,is_active,deleted_at,shop_user_permissions(permission_key,enabled,can_view,can_update)")
    .eq("user_id", user.id)
    .eq("is_active", true)
    .is("deleted_at", null)
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();

  if (error) {
    console.error("Invoice membership lookup failed", { code: error.code ?? null, message: error.message ?? null, details: error.details ?? null });
    throw new Error("Unable to verify your Billnivo account.");
  }

  if (!membership?.shop_id) throw new Error("No active shop is assigned to this account.");

  const role = membership.role as ShopRole;
  const rows = (membership.shop_user_permissions ?? []) as InvoicePermissionRow[];

  if (!allowed(role, rows, permission)) {
    throw new Error(permission === "read" ? "You do not have access to Invoices." : "You do not have permission to deliver invoices.");
  }

  return { userId: user.id, shopId: membership.shop_id, branchId: membership.branch_id, role };
}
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
    const { supabase, invoice } = await ensureInvoiceOwned(invoiceId);
    const customer = Array.isArray(invoice.customers) ? invoice.customers[0] : invoice.customers;
    const recipient = (customer as { email?: string | null; name?: string | null } | null)?.email?.trim();

    if (!recipient) {
      return { ok: false, message: "This customer does not have an email address. Add an email to the customer profile and try again." };
    }

    const token = createShareToken();
    const tokenHash = hashShareToken(token);
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
    const shareUrl = buildAbsoluteUrl(`/invoice-share/${invoice.id}?token=${encodeURIComponent(token)}`);
    const customerName = (customer as { name?: string | null } | null)?.name?.trim() || "Customer";
    const subject = `Invoice ${invoice.invoice_number}`;
    const body = `Hello ${customerName},\n\nYour Billnivo invoice ${invoice.invoice_number} is available here:\n${shareUrl}\n\nThis secure link expires in 7 days.`;

    // The SECURITY DEFINER RPC validates auth.uid(), shop ownership and invoices.can_update.
    // This avoids direct invoice_deliveries RLS failures that previously returned
    // the generic "Unable to prepare invoice email" message.
    const { data: deliveryId, error } = await supabase.rpc("billnivo_prepare_invoice_email", {
      p_invoice_id: invoice.id,
      p_token_hash: tokenHash,
      p_expires_at: expiresAt,
      p_recipient: recipient,
      p_message: body,
    });

    if (error) {
      console.error("billnivo_prepare_invoice_email failed", {
        code: error.code ?? null,
        message: error.message ?? null,
        details: error.details ?? null,
        hint: error.hint ?? null,
      });

      if (error.code === "PGRST202" || error.message?.toLowerCase().includes("billnivo_prepare_invoice_email")) {
        return { ok: false, message: "Invoice email needs a database update. Apply the included invoice email migration and try again." };
      }

      if (error.message?.toLowerCase().includes("permission")) {
        return { ok: false, message: "You do not have permission to email invoices." };
      }

      return { ok: false, message: "Unable to prepare invoice email. Please try again." };
    }

    const mailto = `mailto:${encodeURIComponent(recipient)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    revalidatePath(`/invoices/${invoice.id}`);
    revalidatePath("/invoices");

    return {
      ok: true,
      message: "Email draft prepared.",
      url: mailto,
      deliveryId: typeof deliveryId === "string" ? deliveryId : undefined,
      recipient,
    };
  } catch (error) {
    console.error("Prepare invoice email failed", error);
    return { ok: false, message: friendly(error, "Unable to prepare invoice email. Please try again.") };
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
NEW FILE: supabase/migrations/20260817_invoice_email_permission_fix.sql
==================================================

File: supabase/migrations/20260817_invoice_email_permission_fix.sql

```sql
-- Billnivo invoice email preparation repair.
-- Fixes direct invoice_deliveries RLS failures while preserving authenticated
-- shop isolation and the invoices module update permission.

create or replace function public.billnivo_prepare_invoice_email(
  p_invoice_id uuid,
  p_token_hash text,
  p_expires_at timestamptz,
  p_recipient text,
  p_message text
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_shop_user public.shop_users%rowtype;
  v_invoice public.invoices%rowtype;
  v_customer_email text;
  v_allowed boolean := false;
  v_delivery_id uuid;
begin
  select *
  into v_shop_user
  from public.shop_users su
  where su.user_id = auth.uid()
    and su.is_active = true
    and su.deleted_at is null
  order by su.created_at
  limit 1;

  if v_shop_user.id is null then
    raise exception 'Authentication required';
  end if;

  if v_shop_user.role in ('owner','admin') then
    v_allowed := true;
  else
    select coalesce(p.enabled,false) and coalesce(p.can_update,false)
    into v_allowed
    from public.shop_user_permissions p
    where p.shop_user_id = v_shop_user.id
      and p.permission_key = 'invoices'
    limit 1;
  end if;

  if not coalesce(v_allowed,false) then
    raise exception 'Permission denied';
  end if;

  select *
  into v_invoice
  from public.invoices i
  where i.id = p_invoice_id
    and i.shop_id = v_shop_user.shop_id;

  if v_invoice.id is null then
    raise exception 'Invoice not found';
  end if;

  if v_invoice.customer_id is not null then
    select lower(trim(c.email))
    into v_customer_email
    from public.customers c
    where c.id = v_invoice.customer_id
      and c.shop_id = v_shop_user.shop_id;
  end if;

  if nullif(trim(coalesce(p_recipient,'')),'') is null then
    raise exception 'Customer email is required';
  end if;

  if v_customer_email is not null
     and lower(trim(p_recipient)) <> v_customer_email then
    raise exception 'Recipient does not match the invoice customer';
  end if;

  insert into public.invoice_deliveries (
    shop_id,
    invoice_id,
    delivery_type,
    recipient,
    message,
    status,
    share_token_hash,
    share_expires_at,
    document_included,
    link_included,
    created_at
  )
  values (
    v_shop_user.shop_id,
    p_invoice_id,
    'email',
    trim(p_recipient),
    p_message,
    'pending',
    p_token_hash,
    p_expires_at,
    false,
    true,
    now()
  )
  returning id into v_delivery_id;

  return v_delivery_id;
end;
$$;

revoke all on function public.billnivo_prepare_invoice_email(uuid,text,timestamptz,text,text) from public;
grant execute on function public.billnivo_prepare_invoice_email(uuid,text,timestamptz,text,text) to authenticated;

notify pgrst, 'reload schema';
```

==================================================
NEW FILE: scripts/audit-form-validation.mjs
==================================================

File: scripts/audit-form-validation.mjs

```js
import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const mutationDir = path.join(root, "src", "services");
const componentDir = path.join(root, "src", "components");
const failures = [];
const notes = [];

function walk(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    return entry.isDirectory() ? walk(full) : [full];
  });
}

for (const file of walk(mutationDir).filter((f) => /mutations\.ts$/.test(f))) {
  const source = fs.readFileSync(file, "utf8");
  const hasCreateOrUpdate = /export\s+async\s+function\s+(create|update|save)|export\s+const\s+(create|update|save)/i.test(source);
  if (!hasCreateOrUpdate) continue;
  const validates = /@\/validations\//.test(source) || /validate[A-Z]\w*\s*\(/.test(source);
  if (!validates) failures.push(`${path.relative(root, file)}: create/update mutation has no reusable validator`);
}

for (const file of walk(componentDir).filter((f) => /\.(tsx|ts)$/.test(f))) {
  const source = fs.readFileSync(file, "utf8");
  if (!/<form|onSubmit=/.test(source)) continue;
  const businessForm = /(form|drawer|dialog|panel)/i.test(path.basename(file));
  if (!businessForm) continue;
  const handlesErrors = /fieldErrors|setErrors|errors\.|role="alert"/.test(source);
  if (!handlesErrors) notes.push(`${path.relative(root, file)}: form has no explicit field-error rendering; verify this is a navigation/filter/auth form rather than a create/update form`);
}

console.log(`Validated mutation services: ${walk(mutationDir).filter((f) => /mutations\.ts$/.test(f)).length}`);
if (notes.length) {
  console.log("\nReview notes:");
  notes.forEach((note) => console.log(`- ${note}`));
}
if (failures.length) {
  console.error("\nValidation audit FAILED:");
  failures.forEach((failure) => console.error(`- ${failure}`));
  process.exit(1);
}
console.log("\nBillnivo create/update validation audit passed.");
```

# FINAL VERIFICATION

## Invoice email

A customer with an email address should receive:

```text
Email draft ready
```

and the local mail application opens with the invoice share link.

If the migration was not applied, the user sees a controlled database-update message instead of a generic failure.

## Select / Date / Other fields

Test these modules in both Light and Dark:

- Products
- Purchases
- Expenses
- Reports
- Profit & Loss
- Notifications
- Branches
- Brands
- Units
- Inventory
- Suppliers

Check select dropdown text/options, date calendar icon, hover, focus, disabled and autofill states.

## Shortcuts

Open Profile -> Keyboard Shortcuts.

Verify:

- popup fits 320px / 375px / desktop
- light/dark theme
- module shortcuts respect permissions
- Ctrl/Cmd + Enter submits active form
- Create/Edit/Delete only trigger visible enabled actions
- PDF download opens `/shortcuts/pdf`

## Validation

Run:

```powershell
node scripts/audit-form-validation.mjs
```

This checks mutation services with create/update/save exports and flags missing reusable validation.
