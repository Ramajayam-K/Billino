# Billnivo — Project-Wide Light/Dark Theme + Status Switch Consistency Fix

## SOURCE REVIEWED

I inspected the uploaded `public(1).zip` directly before creating this patch.

Project audit result:

- 426 TypeScript / TSX source files reviewed.
- Native `<select>` usage reviewed across Reports, Branches, Brands, Products, Inventory, Profit & Loss, Units, Notifications, Dashboard and POS.
- Checkbox/switch usage reviewed across Login, Users, Permissions, Brands, Products, Units, Notifications and invoice delivery.
- Existing shared UI primitives and module-specific UI primitives were compared.
- Existing dark theme is class-based: `@custom-variant dark (&:where(.dark, .dark *));`.
- No new UI library is required.

## ROOT CAUSES FOUND

1. **Status controls were inconsistent.** Some forms used a real visual switch, while others used a plain checkbox. That is why the progress/status control looked different or appeared missing in some modules.
2. **Native browser dropdown options were not globally dark-mode hardened.** Several selects had a dark field surface, but the opened option list could still use the browser's light palette.
3. **Some module-specific inputs/selects had dark backgrounds but no dark hover/border state.**
4. **Autofill/date-picker/native controls could repaint a light surface in dark mode.**
5. **Permission toggles, Unit, Brand, Branch, Product, User status and Notification Preferences used different switch implementations.**
6. The remaining light-only surfaces detected by the included audit script are intentional: printable barcode paper, image/logo preview canvases, and white switch knobs.

## FIX STRATEGY

- Add one shared `Switch` primitive and use it for binary status/progress controls.
- Harden native `select/option/optgroup/date` controls globally for dark mode.
- Add consistent dark hover, focus, disabled and autofill behavior.
- Update Product, Brand, Unit, Branch and User status controls to the same switch UI.
- Update the User permission matrix and Notification Preferences to the same switch UI.
- Harden Product/Brand/Unit/Supplier/POS form controls.
- Add a reusable theme consistency audit script for future modules.

## IMPORTANT

Do **not** convert multi-state Shop status (`active / inactive / suspended`) into a binary switch. A switch is appropriate only for boolean states.

No database migration is required for this theme/UI patch.

# FILES TO CREATE / UPDATE

- UPDATE FILE: `src/app/globals.css`
- UPDATE FILE: `src/components/ui/primitives.tsx`
- UPDATE FILE: `src/components/users/permission-matrix.tsx`
- UPDATE FILE: `src/components/users/user-form.tsx`
- UPDATE FILE: `src/components/units/unit-form.tsx`
- UPDATE FILE: `src/components/brands/brand-form.tsx`
- UPDATE FILE: `src/components/branches/branch-form.tsx`
- UPDATE FILE: `src/components/products/product-form.tsx`
- UPDATE FILE: `src/components/notifications/notification-preferences.tsx`
- UPDATE FILE: `src/components/products/product-ui.tsx`
- UPDATE FILE: `src/components/brands/brand-ui.tsx`
- UPDATE FILE: `src/components/units/unit-ui.tsx`
- UPDATE FILE: `src/components/supplier-purchases/module-ui.tsx`
- UPDATE FILE: `src/components/pos/payment-dialog.tsx`
- NEW FILE: `scripts/audit-theme-consistency.mjs`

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
import { LoaderCircle } from "lucide-react";
import { cn } from "@/lib/utils";

export function Button({
  className,
  variant = "primary",
  size = "md",
  loading,
  children,
  disabled,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "ghost" | "danger";
  size?: "sm" | "md";
  loading?: boolean;
}) {
  const variants = {
    primary:
      "bg-gradient-to-r from-indigo-600 to-violet-600 text-white shadow-sm hover:from-indigo-700 hover:to-violet-700 dark:hover:from-indigo-500 dark:hover:to-violet-500",
    secondary:
      "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800",
    ghost:
      "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800",
    danger:
      "bg-rose-600 text-white hover:bg-rose-700 dark:bg-rose-600 dark:hover:bg-rose-500",
  };

  return (
    <button
      disabled={disabled || loading}
      className={cn(
        "inline-flex items-center justify-center gap-2 rounded-md font-medium transition focus:outline-none focus:ring-2 focus:ring-indigo-500/30 disabled:pointer-events-none disabled:opacity-50",
        size === "sm"
          ? "h-8 px-3 text-xs"
          : "h-10 px-4 text-sm",
        variants[variant],
        className,
      )}
      {...props}
    >
      {loading && <LoaderCircle className="size-4 animate-spin" />}
      {children}
    </button>
  );
}

export function Input({
  className,
  ...props
}: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      className={cn(
        "h-9 w-full rounded-md border border-slate-200 bg-white px-3 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 hover:border-slate-300 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/10 disabled:bg-slate-100 disabled:text-slate-400 dark:border-slate-700 dark:bg-slate-950/60 dark:text-slate-100 dark:placeholder:text-slate-500 dark:hover:border-slate-600 dark:disabled:bg-slate-900 dark:disabled:text-slate-500",
        className,
      )}
      {...props}
    />
  );
}

export function Select({
  className,
  children,
  ...props
}: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      className={cn(
        "h-9 w-full rounded-md border border-slate-200 bg-white px-3 text-sm text-slate-800 outline-none transition hover:border-slate-300 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/10 disabled:bg-slate-100 disabled:text-slate-400 dark:border-slate-700 dark:bg-slate-950/60 dark:text-slate-100 dark:hover:border-slate-600 dark:disabled:bg-slate-900 dark:disabled:text-slate-500",
        className,
      )}
      {...props}
    >
      {children}
    </select>
  );
}

export function Textarea({
  className,
  ...props
}: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      className={cn(
        "min-h-20 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 hover:border-slate-300 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/10 disabled:bg-slate-100 disabled:text-slate-400 dark:border-slate-700 dark:bg-slate-950/60 dark:text-slate-100 dark:placeholder:text-slate-500 dark:hover:border-slate-600 dark:disabled:bg-slate-900 dark:disabled:text-slate-500",
        className,
      )}
      {...props}
    />
  );
}

export function Switch({
  checked,
  onCheckedChange,
  disabled = false,
  name,
  label,
  size = "md",
  className,
}: {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  disabled?: boolean;
  name?: string;
  label: string;
  size?: "sm" | "md";
  className?: string;
}) {
  const track = size === "sm" ? "h-5 w-9" : "h-6 w-11";
  const knob = size === "sm" ? "size-4" : "size-4";
  const onLeft = size === "sm" ? "left-[18px]" : "left-6";

  return (
    <span className={cn("inline-flex items-center", className)}>
      {name ? (
        <input
          type="hidden"
          name={name}
          value={checked ? "on" : ""}
        />
      ) : null}

      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        disabled={disabled}
        onClick={() => onCheckedChange(!checked)}
        className={cn(
          "relative shrink-0 rounded-full border transition duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 dark:focus-visible:ring-offset-slate-950",
          track,
          checked
            ? "border-indigo-600 bg-indigo-600 hover:bg-indigo-700 dark:border-violet-500 dark:bg-violet-600 dark:hover:bg-violet-500"
            : "border-slate-300 bg-slate-200 hover:bg-slate-300 dark:border-slate-600 dark:bg-slate-700 dark:hover:bg-slate-600",
        )}
      >
        <span
          className={cn(
            "absolute top-1/2 -translate-y-1/2 rounded-full bg-white shadow-sm ring-1 ring-black/5 transition-all duration-200",
            knob,
            checked ? onLeft : "left-1",
          )}
        />
      </button>
    </span>
  );
}

export function Field({
  label,
  required,
  error,
  hint,
  children,
  className,
}: {
  label: string;
  required?: boolean;
  error?: string;
  hint?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <label className={cn("block", className)}>
      <span className="mb-1.5 block text-[11px] font-medium text-slate-600 dark:text-slate-300">
        {label}
        {required && <span className="ml-0.5 text-rose-500">*</span>}
      </span>

      {children}

      {error ? (
        <span className="mt-1 block text-[11px] text-rose-500">{error}</span>
      ) : hint ? (
        <span className="mt-1 block text-[10px] text-slate-400">{hint}</span>
      ) : null}
    </label>
  );
}

export function Card({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900/70",
        className,
      )}
    >
      {children}
    </div>
  );
}

export function StatusBadge({
  status,
}: {
  status: "Active" | "Inactive";
}) {
  return (
    <span
      className={cn(
        "inline-flex rounded px-2 py-1 text-[10px] font-medium",
        status === "Active"
          ? "bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-400"
          : "bg-rose-50 text-rose-600 dark:bg-rose-500/10 dark:text-rose-400",
      )}
    >
      {status}
    </span>
  );
}

export function Skeleton({
  className,
}: {
  className?: string;
}) {
  return (
    <div
      className={cn(
        "animate-pulse rounded bg-slate-200 dark:bg-slate-800",
        className,
      )}
    />
  );
}
```

==================================================
UPDATE FILE: src/components/users/permission-matrix.tsx
==================================================

File: src/components/users/permission-matrix.tsx

```tsx
"use client";

import { useEffect, useMemo, useState } from "react";
import { RotateCcw } from "lucide-react";
import { Button, Switch } from "@/components/ui/primitives";
import { cn } from "@/lib/utils";
import { USER_PERMISSION_OPTIONS, permissionsForRole } from "@/validations/user-management";
import type { UserPermissionKey, UserPermissionValue, UserRole } from "@/types/user-management";

type Feature = "enabled" | "canView" | "canCreate" | "canUpdate" | "canDelete";

export function PermissionMatrix({
  initial,
  role,
  disabled = false,
  showSave = true,
  onChange,
  onSave,
}: {
  initial: UserPermissionValue[];
  role: UserRole;
  disabled?: boolean;
  showSave?: boolean;
  onChange?: (permissions: UserPermissionValue[]) => void;
  onSave?: (permissions: UserPermissionValue[]) => Promise<void>;
}) {
  const [values, setValues] = useState(initial);
  const [saving, setSaving] = useState(false);
  const map = useMemo(() => new Map(values.map((v) => [v.key, v])), [values]);

  useEffect(() => { onChange?.(values); }, [values, onChange]);

  const setFeature = (key: UserPermissionKey, feature: Feature, checked: boolean) => setValues(USER_PERMISSION_OPTIONS.map((option) => {
    const old = map.get(option.key) ?? { key: option.key, enabled: false, canView: false, canCreate: false, canUpdate: false, canDelete: false };
    if (option.key !== key) return old;
    if (feature === "enabled") return checked ? { ...old, enabled: true, canView: true } : { ...old, enabled: false, canView: false, canCreate: false, canUpdate: false, canDelete: false };
    const next = { ...old, [feature]: checked };
    if (feature !== "canView" && checked) { next.enabled = true; next.canView = true; }
    if (feature === "canView" && !checked) { next.canCreate = false; next.canUpdate = false; next.canDelete = false; }
    next.enabled = next.canView || next.canCreate || next.canUpdate || next.canDelete;
    return next;
  }));

  const selectAll = (checked: boolean) => setValues(USER_PERMISSION_OPTIONS.map(({ key }) => ({ key, enabled: checked, canView: checked, canCreate: checked, canUpdate: checked, canDelete: checked })));
  const resetToRole = () => setValues(permissionsForRole(role));
  const save = async () => {
    if (!onSave) return;
    setSaving(true);
    try { await onSave(values); } finally { setSaving(false); }
  };

  return <div className="space-y-4">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div className="flex flex-wrap gap-2">
        <Button type="button" size="sm" variant="secondary" disabled={disabled} onClick={() => selectAll(true)}>Select All</Button>
        <Button type="button" size="sm" variant="secondary" disabled={disabled} onClick={() => selectAll(false)}>Clear All</Button>
        <Button type="button" size="sm" variant="secondary" disabled={disabled} onClick={resetToRole}><RotateCcw className="size-3.5"/>Reset to Role Default</Button>
      </div>
      <span className="text-[10px] text-slate-400">{USER_PERMISSION_OPTIONS.length} modules</span>
    </div>

    <div className="hidden overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800 md:block">
      <table className="w-full text-left text-[10px]">
        <thead className="bg-slate-50 text-slate-500 dark:bg-slate-900"><tr><th className="px-3 py-2.5">Module</th>{["Access","View","Create","Update","Delete"].map((x) => <th key={x} className="px-3 py-2.5 text-center">{x}</th>)}</tr></thead>
        <tbody>{USER_PERMISSION_OPTIONS.map(({ key, label }) => { const p = map.get(key) ?? { key, enabled: false, canView: false, canCreate: false, canUpdate: false, canDelete: false }; return <tr key={key} className="border-t border-slate-100 dark:border-slate-800"><td className="px-3 py-2.5 font-medium">{label}</td>{(["enabled","canView","canCreate","canUpdate","canDelete"] as Feature[]).map((feature) => <td key={feature} className="px-3 py-2 text-center"><Switch size="sm" checked={Boolean(p[feature])} disabled={disabled || (feature !== "enabled" && !p.enabled)} onCheckedChange={(value) => setFeature(key, feature, value)} label={`${label} ${feature}`} /></td>)}</tr>; })}</tbody>
      </table>
    </div>

    <div className="space-y-3 md:hidden">{USER_PERMISSION_OPTIONS.map(({ key, label }) => { const p = map.get(key) ?? { key, enabled: false, canView: false, canCreate: false, canUpdate: false, canDelete: false }; return <div key={key} className="rounded-xl border border-slate-200 p-4 dark:border-slate-800"><div className="flex items-center justify-between"><h3 className="text-sm font-semibold">{label}</h3><Switch size="sm" checked={p.enabled} disabled={disabled} onCheckedChange={(v) => setFeature(key, "enabled", v)} label={`${label} access`} /></div><div className="mt-3 space-y-2">{(["canView","canCreate","canUpdate","canDelete"] as Feature[]).map((feature) => <div key={feature} className="flex items-center justify-between text-xs text-slate-500"><span>{feature.replace("can", "")}</span><Switch size="sm" checked={Boolean(p[feature])} disabled={disabled || !p.enabled} onCheckedChange={(v) => setFeature(key, feature, v)} label={`${label} ${feature}`} /></div>)}</div></div>; })}</div>

    {showSave && !disabled && onSave ? <div className="flex justify-end"><Button type="button" loading={saving} onClick={save}>{saving ? "Saving permissions..." : "Save Permissions"}</Button></div> : null}
  </div>;
}
```

==================================================
UPDATE FILE: src/components/users/user-form.tsx
==================================================

File: src/components/users/user-form.tsx

```tsx
"use client";

import { useCallback, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button, Field, Input, Select, Switch } from "@/components/ui/primitives";
import { PermissionMatrix } from "@/components/users/permission-matrix";
import { useBillnivo } from "@/providers/billnivo-provider";
import { permissionsForRole, USER_ROLES } from "@/validations/user-management";
import type { ActionResult, ManagedUser, UserBranchOption, UserFormInput, UserPermissionValue, UserRole, UserShopOption } from "@/types/user-management";

export function UserForm({ user, shops, branches, action }: { user?: ManagedUser; shops: UserShopOption[]; branches: UserBranchOption[]; action: (input: UserFormInput) => Promise<ActionResult> }) {
  const router = useRouter();
  const { addToast } = useBillnivo();
  const [pending, startTransition] = useTransition();
  const [shopId, setShopId] = useState(user?.shopId ?? shops[0]?.id ?? "");
  const [role, setRole] = useState<UserRole>(user?.role ?? "cashier");
  const [permissions, setPermissions] = useState<UserPermissionValue[]>(() => user?.permissions ?? permissionsForRole(role));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState("");
  const [isActive, setIsActive] = useState(user?.isActive ?? true);
  const shopBranches = useMemo(() => branches.filter((b) => b.shopId === shopId), [branches, shopId]);
  const handlePermissionsChange = useCallback((next: UserPermissionValue[]) => setPermissions(next), []);

  const handleRoleChange = (next: UserRole) => {
    setRole(next);
    if (!user) setPermissions(permissionsForRole(next));
  };

  return <form action={(formData) => startTransition(async () => {
    setErrors({}); setMessage("");
    const input: UserFormInput = {
      fullName: String(formData.get("fullName") ?? ""), email: String(formData.get("email") ?? ""), mobile: String(formData.get("mobile") ?? ""),
      shopId: String(formData.get("shopId") ?? ""), branchId: String(formData.get("branchId") ?? "") || null,
      role: String(formData.get("role") ?? "cashier") as UserRole, isActive: formData.get("isActive") === "on",
      initialPassword: String(formData.get("initialPassword") ?? "") || undefined,
      permissions: !user ? permissions : undefined,
    };

    try {
      const result = await action(input);
      if (!result.ok) {
        setErrors(result.fieldErrors ?? {});
        setMessage(result.message || "Something went wrong. Please try again.");
        addToast("Unable to save user", "error", result.message);
        return;
      }
      addToast(result.message, "success");
      router.push(result.data && typeof result.data === "object" && "id" in result.data ? `/users/${String(result.data.id)}` : user ? `/users/${user.id}` : "/users");
      router.refresh();
    } catch {
      const fallback = "Something went wrong while saving the user. Please try again.";
      setMessage(fallback);
      addToast("Unable to save user", "error", fallback);
    }
  })} className="flex min-h-0 flex-1 flex-col">
    <div className="flex-1 space-y-5 overflow-y-auto p-5">
      {message && <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs leading-5 text-rose-700 shadow-sm dark:border-rose-900/70 dark:bg-rose-500/10 dark:text-rose-300">{message}</div>}

      <section><h3 className="mb-3 text-xs font-semibold">User Information</h3><div className="grid gap-3 sm:grid-cols-2">
        <Field label="Full Name" required error={errors.fullName}><Input name="fullName" defaultValue={user?.fullName ?? ""} placeholder="Ravi Kumar"/></Field>
        <Field label="Email" required error={errors.email}><Input name="email" type="email" defaultValue={user?.email ?? ""} placeholder="ravi@example.com"/></Field>
        <Field label="Mobile Number" error={errors.mobile}><Input name="mobile" defaultValue={user?.mobile ?? ""} placeholder="+91 98765 43210"/></Field>
        <Field label="Role" required error={errors.role}><Select name="role" value={role} onChange={(e) => handleRoleChange(e.target.value as UserRole)}>{USER_ROLES.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}</Select></Field>
      </div></section>

      <section><h3 className="mb-3 text-xs font-semibold">Shop & Branch Assignment</h3><div className="grid gap-3 sm:grid-cols-2">
        <Field label="Shop" required error={errors.shopId}><Select name="shopId" value={shopId} onChange={(e) => setShopId(e.target.value)}>{shops.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</Select></Field>
        <Field label="Branch" error={errors.branchId}><Select name="branchId" defaultValue={user?.branchId ?? ""}><option value="">All branches / unassigned</option>{shopBranches.map((b) => <option key={b.id} value={b.id}>{b.name}{b.isMain ? " (Main)" : ""}</option>)}</Select></Field>
      </div></section>

      {!user && <section><h3 className="mb-3 text-xs font-semibold">Authentication</h3><Field label="Initial Password" error={errors.initialPassword} hint="Optional. Leave blank to send a Supabase invitation email."><Input name="initialPassword" type="password" autoComplete="new-password" placeholder="Minimum 8 characters"/></Field><p className="mt-2 text-[10px] text-slate-400">User creation runs only on the trusted server. SUPABASE_SERVICE_ROLE_KEY must never use a NEXT_PUBLIC_ prefix.</p></section>}

      {!user && <section className="rounded-2xl border border-slate-200 bg-slate-50/60 p-4 dark:border-slate-800 dark:bg-slate-900/40"><div className="mb-3"><h3 className="text-xs font-semibold">Permissions</h3><p className="mt-1 text-[10px] text-slate-400">Choose module access and View/Create/Update/Delete actions now. You can change them later from Manage Permissions.</p></div><PermissionMatrix key={role} initial={permissions} role={role} showSave={false} onChange={handlePermissionsChange}/></section>}

      <section className="rounded-xl border border-slate-200 bg-white p-4 transition hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900/30 dark:hover:border-slate-700"><div className="flex items-center justify-between gap-3"><span><span className="block text-xs font-medium text-slate-800 dark:text-slate-100">Active Status</span><span className="text-[10px] text-slate-400">Inactive users cannot access Billnivo.</span></span><Switch name="isActive" checked={isActive} onCheckedChange={setIsActive} label="User active status" /></div></section>
    </div>
    <div className="flex justify-end gap-2 border-t border-slate-200 p-4 dark:border-slate-800"><Button type="button" variant="secondary" disabled={pending} onClick={() => router.back()}>Cancel</Button><Button type="submit" loading={pending}>{user ? "Save Changes" : "Create User"}</Button></div>
  </form>;
}
```

==================================================
UPDATE FILE: src/components/units/unit-form.tsx
==================================================

File: src/components/units/unit-form.tsx

```tsx
"use client";

import { Save, X } from "lucide-react";
import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { Switch } from "@/components/ui/primitives";
import {
  InlineMessage,
  UnitButton,
  UnitField,
  UnitInput,
  UnitTextarea,
} from "@/components/units/unit-ui";
import type { UnitActionResult, UnitRecord } from "@/types/unit";

export function UnitForm({
  mode,
  unit,
  action,
}: {
  mode: "add" | "edit";
  unit?: UnitRecord;
  action: (formData: FormData) => Promise<UnitActionResult>;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [isActive, setIsActive] = useState(unit ? unit.is_active : true);
  const [message, setMessage] = useState<{
    tone: "success" | "error";
    title: string;
  } | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;

    setBusy(true);
    setErrors({});
    setMessage(null);

    try {
      const result = await action(new FormData(event.currentTarget));

      if (!result.ok) {
        setErrors(result.fieldErrors ?? {});
        setMessage({
          tone: "error",
          title: result.message || "Unable to save unit. Please try again.",
        });
        return;
      }

      setMessage({ tone: "success", title: result.message });
      router.push(result.id ? `/units/${result.id}` : "/units");
      router.refresh();
    } catch {
      setMessage({
        tone: "error",
        title: "Something went wrong. Please try again.",
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto w-full max-w-5xl p-4 sm:p-5">
      {message && (
        <div className="mb-4">
          <InlineMessage
            tone={message.tone}
            title={message.title}
            onClose={() => setMessage(null)}
          />
        </div>
      )}

      <form
        onSubmit={submit}
        className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-[#0b1d2b]"
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-4 sm:px-5 dark:border-slate-800">
          <div>
            <h1 className="text-base font-semibold">
              {mode === "add" ? "Add Unit" : "Edit Unit"}
            </h1>
            <p className="mt-1 text-[11px] text-slate-400">
              {mode === "add"
                ? "Create a measurement or selling unit for products."
                : "Update unit information and availability."}
            </p>
          </div>

          <button
            type="button"
            onClick={() => router.back()}
            className="grid size-9 place-items-center rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="size-4" />
          </button>
        </div>

        <div className="space-y-5 p-4 sm:p-6">
          <div className="grid gap-4 sm:grid-cols-2">
            <UnitField label="Unit Name" required error={errors.name}>
              <UnitInput
                name="name"
                defaultValue={unit?.name ?? ""}
                placeholder="e.g. Kilogram"
                autoFocus
              />
            </UnitField>

            <UnitField
              label="Unit Symbol / Short Name"
              required
              error={errors.short_name}
              hint="Example: KG, PCS, LTR"
            >
              <UnitInput
                name="short_name"
                defaultValue={unit?.short_name ?? ""}
                placeholder="KG"
              />
            </UnitField>
          </div>

          <UnitField label="Description" error={errors.description}>
            <UnitTextarea
              name="description"
              defaultValue={unit?.description ?? ""}
              maxLength={500}
              placeholder="Describe how this unit is used..."
            />
          </UnitField>

          <div className="flex items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-4 transition hover:border-slate-300 dark:border-slate-700 dark:bg-slate-900/30 dark:hover:border-slate-600">
            <div>
              <p className="text-xs font-semibold text-slate-800 dark:text-slate-100">Active Status</p>
              <p className="mt-1 text-[10px] text-slate-400">
                Unit will be active and visible in Product Management.
              </p>
            </div>

            <Switch
              name="is_active"
              checked={isActive}
              onCheckedChange={setIsActive}
              label="Unit active status"
            />
          </div>
        </div>

        <div className="flex flex-col-reverse gap-2 border-t border-slate-200 p-4 sm:flex-row sm:justify-end dark:border-slate-800">
          <UnitButton
            type="button"
            variant="secondary"
            disabled={busy}
            onClick={() => router.back()}
            className="w-full sm:w-auto"
          >
            Cancel
          </UnitButton>

          <UnitButton
            type="submit"
            loading={busy}
            className="w-full min-w-36 sm:w-auto"
          >
            <Save className="size-3.5" />
            {busy
              ? "Saving..."
              : mode === "add"
                ? "Save Unit"
                : "Save Changes"}
          </UnitButton>
        </div>
      </form>
    </div>
  );
}
```

==================================================
UPDATE FILE: src/components/brands/brand-form.tsx
==================================================

File: src/components/brands/brand-form.tsx

```tsx
"use client";

import {
  ImagePlus,
  Save,
  X,
} from "lucide-react";
import {
  FormEvent,
  useRef,
  useState,
} from "react";
import {
  useRouter,
} from "next/navigation";
import { Switch } from "@/components/ui/primitives";
import {
  BrandButton,
  BrandField,
  BrandInput,
  BrandLogo,
  BrandTextarea,
  InlineMessage,
} from "@/components/brands/brand-ui";
import type {
  BrandActionResult,
  BrandListItem,
} from "@/types/brand";

export function BrandForm({
  mode,
  brand,
  action,
}: {
  mode: "add" | "edit";
  brand?: BrandListItem;
  action: (
    formData: FormData,
  ) => Promise<BrandActionResult>;
}) {
  const router = useRouter();

  const fileRef =
    useRef<HTMLInputElement>(null);

  const [busy, setBusy] =
    useState(false);

  const [errors, setErrors] =
    useState<
      Record<string, string>
    >({});

  const [isActive, setIsActive] =
    useState(brand ? brand.is_active : true);

  const [preview, setPreview] =
    useState(
      brand?.logo_url ?? "",
    );

  const [selectedFile, setSelectedFile] =
    useState<File | null>(null);

  const [message, setMessage] =
    useState<{
      tone:
        | "success"
        | "error";
      title: string;
    } | null>(null);

  function pickLogo(
    file: File | undefined,
  ) {
    if (!file) return;

    if (
      file.size >
      2 * 1024 * 1024
    ) {
      setMessage({
        tone: "error",
        title:
          "Brand logo must be 2 MB or smaller.",
      });

      return;
    }

    const allowed = [
      "image/jpeg",
      "image/png",
      "image/webp",
      "image/svg+xml",
    ];

    if (
      !allowed.includes(
        file.type,
      )
    ) {
      setMessage({
        tone: "error",
        title:
          "Brand logo must be PNG, JPG, WEBP or SVG.",
      });

      return;
    }

    setSelectedFile(file);

    if (
      file.type ===
      "image/svg+xml"
    ) {
      setPreview(
        URL.createObjectURL(
          file,
        ),
      );

      return;
    }

    setPreview(
      URL.createObjectURL(file),
    );
  }

  async function submit(
    event: FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault();

    if (busy) return;

    setBusy(true);
    setErrors({});
    setMessage(null);

    try {
      const formData =
        new FormData(
          event.currentTarget,
        );

      formData.set(
        "_mode",
        mode,
      );

      if (selectedFile) {
        formData.set(
          "logo",
          selectedFile,
        );
      }

      const result =
        await action(formData);

      if (!result.ok) {
        setErrors(
          result.fieldErrors ?? {},
        );

        setMessage({
          tone: "error",
          title:
            result.message ||
            "Unable to save brand. Please try again.",
        });

        return;
      }

      setMessage({
        tone: "success",
        title:
          result.message,
      });

      router.push(
        result.id
          ? `/brands/${result.id}`
          : "/brands",
      );

      router.refresh();
    } catch {
      setMessage({
        tone: "error",
        title:
          "Something went wrong. Please try again.",
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto w-full max-w-5xl p-4 sm:p-5">
      {message && (
        <div className="mb-4">
          <InlineMessage
            tone={message.tone}
            title={message.title}
            onClose={() =>
              setMessage(null)
            }
          />
        </div>
      )}

      <form
        onSubmit={submit}
        className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-[#0b1d2b]"
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-4 sm:px-5 dark:border-slate-800">
          <div>
            <h1 className="text-base font-semibold">
              {mode === "add"
                ? "Add Brand"
                : "Edit Brand"}
            </h1>

            <p className="mt-1 text-[11px] text-slate-400">
              {mode === "add"
                ? "Create a product brand for your current shop."
                : "Update brand information and availability."}
            </p>
          </div>

          <button
            type="button"
            onClick={() =>
              router.back()
            }
            className="grid size-9 place-items-center rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
            aria-label="Close"
          >
            <X className="size-4" />
          </button>
        </div>

        <div className="grid gap-0 lg:grid-cols-[1fr_320px]">
          <div className="space-y-5 p-4 sm:p-5 lg:border-r lg:border-slate-200 dark:lg:border-slate-800">
            <div className="grid gap-4 sm:grid-cols-2">
              <BrandField
                label="Brand Name"
                required
                error={
                  errors.name
                }
              >
                <BrandInput
                  name="name"
                  defaultValue={
                    brand?.name ?? ""
                  }
                  placeholder="e.g. Samsung"
                  autoFocus
                />
              </BrandField>

              <BrandField
                label="Brand Code"
                error={
                  errors.code
                }
                hint="Optional. Example: SAMSUNG"
              >
                <BrandInput
                  name="code"
                  defaultValue={
                    brand?.code ?? ""
                  }
                  placeholder="SAMSUNG"
                />
              </BrandField>
            </div>

            <BrandField
              label="Description"
              error={
                errors.description
              }
            >
              <BrandTextarea
                name="description"
                defaultValue={
                  brand?.description ??
                  ""
                }
                maxLength={500}
                placeholder="Describe this brand..."
              />
            </BrandField>

            <div className="flex items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-4 transition hover:border-slate-300 dark:border-slate-700 dark:bg-slate-900/30 dark:hover:border-slate-600">
              <div>
                <p className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                  Active Status
                </p>

                <p className="mt-1 text-[10px] text-slate-400">
                  Brand will be visible in Product Management.
                </p>
              </div>

              <Switch
                name="is_active"
                checked={isActive}
                onCheckedChange={setIsActive}
                label="Brand active status"
              />
            </div>
          </div>

          <div className="border-t border-slate-200 p-4 sm:p-5 lg:border-t-0 dark:border-slate-800">
            <BrandField
              label="Brand Logo"
              hint="PNG, JPG, WEBP or SVG. Maximum 2 MB."
            >
              <button
                type="button"
                onClick={() =>
                  fileRef.current?.click()
                }
                className="flex min-h-64 w-full flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-5 text-center transition hover:border-indigo-400 hover:bg-indigo-50/30 dark:border-slate-700 dark:bg-slate-950/30 dark:hover:bg-indigo-500/5"
              >
                {preview ? (
                  <>
                    <BrandLogo
                      name={
                        brand?.name ||
                        "Brand"
                      }
                      url={preview}
                      size="lg"
                    />

                    <p className="mt-4 text-xs font-semibold text-indigo-600 dark:text-violet-300">
                      Change Logo
                    </p>
                  </>
                ) : (
                  <>
                    <div className="grid size-14 place-items-center rounded-2xl bg-indigo-50 text-indigo-600 dark:bg-indigo-500/10 dark:text-violet-300">
                      <ImagePlus className="size-6" />
                    </div>

                    <p className="mt-4 text-xs font-semibold">
                      Upload Brand Logo
                    </p>

                    <p className="mt-1 text-[10px] text-slate-400">
                      Click to choose a file
                    </p>
                  </>
                )}
              </button>

              <input
                ref={fileRef}
                type="file"
                name="logo"
                accept="image/png,image/jpeg,image/webp,image/svg+xml"
                className="hidden"
                onChange={(event) =>
                  pickLogo(
                    event.target
                      .files?.[0],
                  )
                }
              />
            </BrandField>
          </div>
        </div>

        <div className="flex flex-col-reverse gap-2 border-t border-slate-200 p-4 sm:flex-row sm:justify-end dark:border-slate-800">
          <BrandButton
            type="button"
            variant="secondary"
            disabled={busy}
            onClick={() =>
              router.back()
            }
            className="w-full sm:w-auto"
          >
            Cancel
          </BrandButton>

          <BrandButton
            type="submit"
            loading={busy}
            className="w-full min-w-36 sm:w-auto"
          >
            <Save className="size-3.5" />
            {busy
              ? mode === "add"
                ? "Saving..."
                : "Updating..."
              : mode === "add"
                ? "Save Brand"
                : "Save Changes"}
          </BrandButton>
        </div>
      </form>
    </div>
  );
}
```

==================================================
UPDATE FILE: src/components/branches/branch-form.tsx
==================================================

File: src/components/branches/branch-form.tsx

```tsx
"use client";

import { ArrowLeft, LoaderCircle } from "lucide-react";
import { useRouter } from "next/navigation";
import { FormEvent, useState, useTransition } from "react";
import { Switch } from "@/components/ui/primitives";
import { useBillnivo } from "@/providers/billnivo-provider";
import {
  createBranchAction,
  updateBranchAction,
} from "@/services/branches/mutations";
import type {
  BranchFormValues,
  BranchRecord,
  BranchShopOption,
} from "@/types/branch";

const empty: BranchFormValues = {
  shopId: "",
  name: "",
  code: "",
  mobile: "",
  email: "",
  address: "",
  city: "",
  state: "",
  postalCode: "",
  isMain: false,
  isActive: true,
};

function Input({
  label,
  name,
  value,
  onChange,
  error,
  required,
  type = "text",
  placeholder,
}: {
  label: string;
  name: keyof BranchFormValues;
  value: string;
  onChange: (name: keyof BranchFormValues, value: string) => void;
  error?: string;
  required?: boolean;
  type?: string;
  placeholder?: string;
}) {
  return (
    <label className="block min-w-0">
      <span className="mb-1.5 block text-[10px] font-semibold text-slate-600 dark:text-slate-300">
        {label}
        {required && <span className="text-rose-500"> *</span>}
      </span>

      <input
        type={type}
        value={value}
        onChange={(event) => onChange(name, event.target.value)}
        placeholder={placeholder}
        className={`h-10 w-full rounded-md border bg-white px-3 text-[10px] text-slate-800 outline-none transition placeholder:text-slate-400 hover:border-slate-300 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/10 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500 dark:hover:border-slate-600 ${
          error
            ? "border-rose-400 dark:border-rose-500"
            : "border-slate-200 dark:border-slate-700"
        }`}
      />

      {error && (
        <span className="mt-1 block text-[9px] text-rose-500">{error}</span>
      )}
    </label>
  );
}

export function BranchForm({
  shops,
  branch,
}: {
  shops: BranchShopOption[];
  branch?: BranchRecord;
}) {
  const router = useRouter();
  const { addToast } = useBillnivo();
  const [pending, startTransition] = useTransition();
  const [errors, setErrors] = useState<Record<string, string>>({});

  const [values, setValues] = useState<BranchFormValues>(
    branch
      ? {
          shopId: branch.shopId,
          name: branch.name,
          code: branch.code,
          mobile: branch.mobile,
          email: branch.email,
          address: branch.address,
          city: branch.city,
          state: branch.state,
          postalCode: branch.postalCode,
          isMain: branch.isMain,
          isActive: branch.isActive,
        }
      : {
          ...empty,
          shopId: shops[0]?.id ?? "",
        },
  );

  const set = (name: keyof BranchFormValues, value: string | boolean) => {
    setValues((current) => ({ ...current, [name]: value }));
  };

  function submit(event: FormEvent) {
    event.preventDefault();

    startTransition(async () => {
      setErrors({});

      const result = branch
        ? await updateBranchAction(branch.id, values)
        : await createBranchAction(values);

      if (!result.ok) {
        setErrors(result.fieldErrors ?? {});
        addToast(
          result.message || "Something went wrong. Please try again.",
          "error",
        );
        return;
      }

      addToast(result.message, "success");

      router.push(
        branch
          ? `/branches/${branch.id}`
          : `/branches/${result.data?.id ?? ""}`,
      );
      router.refresh();
    });
  }

  return (
    <form
      onSubmit={submit}
      className="min-h-[calc(100vh-3.5rem)] bg-slate-50 p-4 dark:bg-[#081722] sm:p-6"
    >
      <div className="mx-auto max-w-5xl overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-[#0b1c29]">
        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-4 dark:border-slate-800 sm:px-5">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => router.back()}
              className="grid size-8 shrink-0 place-items-center rounded-md border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300 dark:hover:bg-slate-800"
              aria-label="Back"
            >
              <ArrowLeft className="size-3.5" />
            </button>

            <div className="min-w-0">
              <h1 className="truncate text-lg font-semibold text-slate-900 dark:text-white">
                {branch ? "Edit Branch" : "Add Branch"}
              </h1>
              <p className="text-[10px] text-slate-400">
                Manage branch information and access settings.
              </p>
            </div>
          </div>
        </div>

        <div className="space-y-5 p-4 sm:p-5">
          <section>
            <h2 className="mb-3 text-[11px] font-semibold text-slate-800 dark:text-slate-100">
              Shop & Branch Information
            </h2>

            <div className="grid gap-4 md:grid-cols-3">
              <label className="min-w-0">
                <span className="mb-1.5 block text-[10px] font-semibold text-slate-600 dark:text-slate-300">
                  Shop <span className="text-rose-500">*</span>
                </span>

                <select
                  value={values.shopId}
                  onChange={(event) => set("shopId", event.target.value)}
                  className={`h-10 w-full rounded-md border bg-white px-3 text-[10px] text-slate-800 outline-none transition hover:border-slate-300 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/10 dark:bg-slate-950 dark:text-slate-100 dark:hover:border-slate-600 ${
                    errors.shopId
                      ? "border-rose-400 dark:border-rose-500"
                      : "border-slate-200 dark:border-slate-700"
                  }`}
                >
                  {shops.map((shop) => (
                    <option key={shop.id} value={shop.id}>
                      {shop.name}
                    </option>
                  ))}
                </select>

                {errors.shopId && (
                  <span className="mt-1 block text-[9px] text-rose-500">
                    {errors.shopId}
                  </span>
                )}
              </label>

              <Input
                label="Branch Name"
                name="name"
                value={values.name}
                onChange={set}
                error={errors.name}
                required
                placeholder="Chennai Main Branch"
              />

              <Input
                label="Branch Code"
                name="code"
                value={values.code}
                onChange={set}
                error={errors.code}
                placeholder="CHN-01"
              />
            </div>
          </section>

          <section className="border-t border-slate-200 pt-5 dark:border-slate-800">
            <h2 className="mb-3 text-[11px] font-semibold text-slate-800 dark:text-slate-100">
              Contact Information
            </h2>

            <div className="grid gap-4 md:grid-cols-2">
              <Input
                label="Mobile Number"
                name="mobile"
                value={values.mobile}
                onChange={set}
                error={errors.mobile}
                placeholder="+91 98765 41230"
              />

              <Input
                label="Email"
                name="email"
                value={values.email}
                onChange={set}
                error={errors.email}
                type="email"
                placeholder="chennai@example.com"
              />
            </div>
          </section>

          <section className="border-t border-slate-200 pt-5 dark:border-slate-800">
            <h2 className="mb-3 text-[11px] font-semibold text-slate-800 dark:text-slate-100">
              Address
            </h2>

            <div className="grid gap-4 md:grid-cols-3">
              <div className="md:col-span-3">
                <Input
                  label="Address"
                  name="address"
                  value={values.address}
                  onChange={set}
                  error={errors.address}
                  placeholder="123, Velachery Main Road"
                />
              </div>

              <Input
                label="City"
                name="city"
                value={values.city}
                onChange={set}
                error={errors.city}
                placeholder="Chennai"
              />

              <Input
                label="State"
                name="state"
                value={values.state}
                onChange={set}
                error={errors.state}
                placeholder="Tamil Nadu"
              />

              <Input
                label="Postal Code"
                name="postalCode"
                value={values.postalCode}
                onChange={set}
                error={errors.postalCode}
                placeholder="600042"
              />
            </div>
          </section>

          <section className="border-t border-slate-200 pt-5 dark:border-slate-800">
            <h2 className="mb-3 text-[11px] font-semibold text-slate-800 dark:text-slate-100">
              Branch Settings
            </h2>

            <div className="grid gap-3 md:grid-cols-2">
              <div className="flex items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-4 transition hover:border-slate-300 dark:border-slate-700 dark:bg-slate-900/30 dark:hover:border-slate-600">
                <div>
                  <p className="text-[10px] font-semibold text-slate-800 dark:text-slate-100">
                    Set as Main Branch
                  </p>
                  <p className="mt-0.5 text-[9px] leading-4 text-slate-400">
                    {branch?.isMain
                      ? "This is already the main branch. Set another branch as main to change it."
                      : "This branch will be set as the main branch."}
                  </p>
                </div>

                <Switch
                  size="sm"
                  checked={values.isMain}
                  disabled={Boolean(branch?.isMain)}
                  onCheckedChange={(checked) => set("isMain", checked)}
                  label="Set as main branch"
                />
              </div>

              <div className="flex items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-4 transition hover:border-slate-300 dark:border-slate-700 dark:bg-slate-900/30 dark:hover:border-slate-600">
                <div>
                  <p className="text-[10px] font-semibold text-slate-800 dark:text-slate-100">
                    Active Status
                  </p>
                  <p className="mt-0.5 text-[9px] leading-4 text-slate-400">
                    Branch will be active and visible in the system.
                  </p>
                </div>

                <Switch
                  size="sm"
                  checked={values.isActive}
                  onCheckedChange={(checked) => set("isActive", checked)}
                  label="Branch active status"
                />
              </div>
            </div>
          </section>
        </div>

        <div className="flex flex-col-reverse gap-2 border-t border-slate-200 px-4 py-4 dark:border-slate-800 sm:flex-row sm:justify-end sm:px-5">
          <button
            type="button"
            onClick={() => router.back()}
            className="h-10 rounded-md border border-slate-200 bg-white px-5 text-[10px] font-medium text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-800 sm:h-9"
          >
            Cancel
          </button>

          <button
            disabled={pending}
            className="inline-flex h-10 items-center justify-center gap-2 rounded-md bg-gradient-to-r from-indigo-600 to-violet-600 px-5 text-[10px] font-semibold text-white transition hover:from-indigo-700 hover:to-violet-700 disabled:opacity-60 dark:hover:from-indigo-500 dark:hover:to-violet-500 sm:h-9"
          >
            {pending && <LoaderCircle className="size-3 animate-spin" />}
            {pending ? "Saving..." : branch ? "Update Branch" : "Add Branch"}
          </button>
        </div>
      </div>
    </form>
  );
}
```

==================================================
UPDATE FILE: src/components/products/product-form.tsx
==================================================

File: src/components/products/product-form.tsx

```tsx
"use client";

import {
  BadgeIndianRupee,
  Boxes,
  ImagePlus,
  Package,
  Save,
  X,
} from "lucide-react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import {
  ChangeEvent,
  FormEvent,
  useMemo,
  useRef,
  useState,
} from "react";
import { Switch } from "@/components/ui/primitives";
import type {
  ActionResult,
  ProductDetail,
  ProductFormOptions,
  ProductFormValues,
} from "@/types/product";
import {
  ProductButton,
  ProductField,
  ProductInput,
  ProductSelect,
  ProductTextarea,
  ProductToast,
  useProductToast,
} from "@/components/products/product-ui";

interface ProductFormProps {
  mode: "add" | "edit";
  options: ProductFormOptions;
  product?: ProductDetail;
  action: (formData: FormData) => Promise<ActionResult>;
}

function initialValues(product?: ProductDetail): ProductFormValues {
  return {
    name: product?.name ?? "",
    sku: product?.sku ?? "",
    barcode: product?.barcode ?? "",
    category_id: product?.category_id ?? "",
    brand_id: product?.brand_id ?? "",
    unit_id: product?.unit_id ?? "",
    supplier_id: product?.supplier?.id ?? "",
    description: product?.description ?? "",
    purchase_price: String(product?.purchase_price ?? "0"),
    selling_price: String(product?.selling_price ?? "0"),
    mrp: product?.mrp === null || product?.mrp === undefined
      ? ""
      : String(product.mrp),
    tax_rate: String(product?.tax_rate ?? "0"),
    opening_stock: String(product?.opening_stock ?? "0"),
    minimum_stock: String(product?.minimum_stock ?? "0"),
    track_stock: product?.track_stock ?? true,
    is_active: product?.is_active ?? true,
    batch_number: product?.batch_number ?? "",
    expiry_date: product?.expiry_date ?? "",
    serial_tracking: product?.serial_tracking ?? false,
  };
}

export function ProductForm({
  mode,
  options,
  product,
  action,
}: ProductFormProps) {
  const router = useRouter();
  const [values, setValues] = useState(() => initialValues(product));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [image, setImage] = useState<File | null>(null);
  const [preview, setPreview] = useState(product?.image_url ?? "");
  const imageRef = useRef<HTMLInputElement>(null);
  const notification = useProductToast();

  const purchasePrice = Number(values.purchase_price || 0);
  const sellingPrice = Number(values.selling_price || 0);
  const openingStock = Number(values.opening_stock || 0);

  const profit = sellingPrice - purchasePrice;
  const margin =
    sellingPrice > 0 ? (profit / sellingPrice) * 100 : 0;

  const stockInvestment = purchasePrice * openingStock;

  const currency = useMemo(
    () =>
      new Intl.NumberFormat("en-IN", {
        style: "currency",
        currency: "INR",
        maximumFractionDigits: 2,
      }),
    [],
  );

  function setField<K extends keyof ProductFormValues>(
    key: K,
    value: ProductFormValues[K],
  ) {
    setValues((current) => ({
      ...current,
      [key]: value,
    }));

    setErrors((current) => ({
      ...current,
      [key]: "",
    }));
  }

  function pickImage(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];

    if (!file) return;

    if (file.size > 2 * 1024 * 1024) {
      notification.error("Product image must be 2 MB or smaller");
      return;
    }

    setImage(file);

    const url = URL.createObjectURL(file);
    setPreview(url);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (submitting) return;

    const formData = new FormData();

    Object.entries(values).forEach(([key, value]) => {
      if (typeof value === "boolean") {
        if (value) {
          formData.set(key, "on");
        } else if (key === "is_active") {
          formData.set(key, "false");
        }
      } else {
        formData.set(key, value);
      }
    });

    if (image) {
      formData.set("image", image);
    }

    setSubmitting(true);
    setErrors({});

    try {
      const result = await action(formData);
      if (!result.ok) {
        setErrors(result.fieldErrors ?? {});
        notification.error(result.message || "Something went wrong. Please try again.");
        return;
      }
      notification.success(result.message);
      router.push("/products");
      router.refresh();
    } catch (error) {
      console.error("Product submit failed", error);
      notification.error("Something went wrong. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <>
      <form
        onSubmit={submit}
        className="mx-auto flex w-full max-w-6xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-[#0b1d2b]"
      >
        <div className="flex items-start justify-between border-b border-slate-200 px-4 py-3 dark:border-slate-800">
          <div>
            <h1 className="text-sm font-semibold">
              {mode === "add" ? "Add Product" : "Edit Product"}
            </h1>

            {mode === "edit" && (
              <p className="mt-0.5 text-[10px] text-slate-400">
                Update product, pricing and inventory details.
              </p>
            )}
          </div>

          <button
            type="button"
            onClick={() => router.back()}
            className="grid size-7 place-items-center rounded-md hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="size-4" />
          </button>
        </div>

        <div className="grid lg:grid-cols-2">
          <div className="border-b border-slate-200 p-4 dark:border-slate-800 lg:border-b-0 lg:border-r">
            <SectionTitle number="1" title="Basic Information" />

            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <ProductField
                  label="Product Name"
                  required
                  error={errors.name}
                >
                  <ProductInput
                    value={values.name}
                    onChange={(event) =>
                      setField("name", event.target.value)
                    }
                    placeholder="Enter product name"
                  />
                </ProductField>
              </div>

              <ProductField label="SKU" error={errors.sku}>
                <ProductInput
                  value={values.sku}
                  onChange={(event) =>
                    setField("sku", event.target.value)
                  }
                  placeholder="Enter SKU"
                />
              </ProductField>

              <ProductField label="Barcode" error={errors.barcode}>
                <ProductInput
                  value={values.barcode}
                  onChange={(event) =>
                    setField("barcode", event.target.value)
                  }
                  placeholder="Scan or enter barcode"
                />
              </ProductField>

              <ProductField label="Category">
                <ProductSelect
                  value={values.category_id}
                  onChange={(event) =>
                    setField("category_id", event.target.value)
                  }
                >
                  <option value="">Select category</option>
                  {options.categories.map((category) => (
                    <option key={category.id} value={category.id}>
                      {category.name}
                    </option>
                  ))}
                </ProductSelect>
              </ProductField>

              <ProductField label="Brand">
                <ProductSelect
                  value={values.brand_id}
                  onChange={(event) =>
                    setField("brand_id", event.target.value)
                  }
                >
                  <option value="">Select brand</option>
                  {options.brands.map((brand) => (
                    <option key={brand.id} value={brand.id}>
                      {brand.name}
                    </option>
                  ))}
                </ProductSelect>
              </ProductField>

              <ProductField label="Unit">
                <ProductSelect
                  value={values.unit_id}
                  onChange={(event) =>
                    setField("unit_id", event.target.value)
                  }
                >
                  <option value="">Select unit</option>
                  {options.units.map((unit) => (
                    <option key={unit.id} value={unit.id}>
                      {unit.name}
                    </option>
                  ))}
                </ProductSelect>
              </ProductField>

              <div />

              <div className="sm:col-span-2">
                <ProductField label="Product Image">
                  <button
                    type="button"
                    onClick={() => imageRef.current?.click()}
                    className="flex min-h-28 w-full items-center justify-center rounded-lg border border-dashed border-slate-300 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-950/30"
                  >
                    {preview ? (
                      <div className="flex items-center gap-4">
                        <div className="relative size-20 overflow-hidden rounded-lg bg-white">
                          <Image
                            src={preview}
                            alt="Product preview"
                            fill
                            sizes="80px"
                            className="object-cover"
                            unoptimized
                          />
                        </div>

                        <div className="text-left">
                          <p className="text-xs font-medium">
                            Change image
                          </p>
                          <p className="mt-1 text-[10px] text-slate-400">
                            PNG, JPG up to 2MB
                          </p>
                        </div>
                      </div>
                    ) : (
                      <div className="text-center">
                        <ImagePlus className="mx-auto size-6 text-indigo-500" />
                        <p className="mt-2 text-xs font-medium">
                          Click to upload
                        </p>
                        <p className="mt-1 text-[10px] text-slate-400">
                          PNG, JPG up to 2MB
                        </p>
                      </div>
                    )}
                  </button>

                  <input
                    ref={imageRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={pickImage}
                    className="hidden"
                  />
                </ProductField>
              </div>

              <div className="sm:col-span-2">
                <ProductField label="Description">
                  <ProductTextarea
                    value={values.description}
                    onChange={(event) =>
                      setField("description", event.target.value)
                    }
                    placeholder="Enter product description..."
                  />
                </ProductField>
              </div>
            </div>
          </div>

          <div className="p-4">
            <SectionTitle number="2" title="Pricing" />

            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <ProductField
                label="Purchase Price"
                required
                error={errors.purchase_price}
              >
                <ProductInput
                  type="number"
                  min="0"
                  step="0.01"
                  value={values.purchase_price}
                  onChange={(event) =>
                    setField("purchase_price", event.target.value)
                  }
                />
              </ProductField>

              <ProductField
                label="Selling Price"
                required
                error={errors.selling_price}
              >
                <ProductInput
                  type="number"
                  min="0"
                  step="0.01"
                  value={values.selling_price}
                  onChange={(event) =>
                    setField("selling_price", event.target.value)
                  }
                />
              </ProductField>

              <ProductField label="MRP" error={errors.mrp}>
                <ProductInput
                  type="number"
                  min="0"
                  step="0.01"
                  value={values.mrp}
                  onChange={(event) =>
                    setField("mrp", event.target.value)
                  }
                />
              </ProductField>

              <ProductField label="Tax / GST" error={errors.tax_rate}>
                <ProductInput
                  type="number"
                  min="0"
                  max="100"
                  step="0.01"
                  value={values.tax_rate}
                  onChange={(event) =>
                    setField("tax_rate", event.target.value)
                  }
                />
              </ProductField>
            </div>

            <div className="mt-4 grid grid-cols-2 rounded-lg border border-slate-200 p-3 dark:border-slate-700">
              <div>
                <p className="text-[10px] text-slate-400">Profit per unit</p>
                <p
                  className={`mt-1 text-lg font-semibold ${
                    profit >= 0 ? "text-emerald-500" : "text-red-500"
                  }`}
                >
                  {currency.format(profit)}
                </p>
              </div>

              <div>
                <p className="text-[10px] text-slate-400">Margin</p>
                <p
                  className={`mt-1 text-lg font-semibold ${
                    margin >= 0 ? "text-emerald-500" : "text-red-500"
                  }`}
                >
                  {margin.toFixed(2)}%
                </p>
              </div>
            </div>

            <div className="my-5 border-t border-slate-200 dark:border-slate-800" />

            <SectionTitle number="3" title="Inventory" />

            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <ProductField
                label="Opening Stock"
                required
                error={errors.opening_stock}
              >
                <ProductInput
                  type="number"
                  min="0"
                  step="0.001"
                  value={values.opening_stock}
                  disabled={mode === "edit"}
                  onChange={(event) =>
                    setField("opening_stock", event.target.value)
                  }
                />
              </ProductField>

              <ProductField
                label="Minimum Stock / Reorder Level"
                error={errors.minimum_stock}
              >
                <ProductInput
                  type="number"
                  min="0"
                  step="0.001"
                  value={values.minimum_stock}
                  onChange={(event) =>
                    setField("minimum_stock", event.target.value)
                  }
                />
              </ProductField>
            </div>

            <div className="mt-3 flex items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white p-3 transition hover:border-slate-300 dark:border-slate-700 dark:bg-slate-900/30 dark:hover:border-slate-600">
              <div>
                <p className="text-xs font-medium text-slate-800 dark:text-slate-100">Track inventory</p>
                <p className="mt-0.5 text-[10px] text-slate-400">Keep stock quantity and low-stock status updated.</p>
              </div>
              <Switch checked={values.track_stock} onCheckedChange={(checked) => setField("track_stock", checked)} label="Track product inventory" />
            </div>

            <div className="mt-4 rounded-lg border border-slate-200 p-3 dark:border-slate-700">
              <p className="text-[10px] text-slate-400">
                Stock Investment
              </p>

              <p className="mt-1 text-base font-semibold text-emerald-500">
                {currency.format(stockInvestment)}
              </p>

              <p className="mt-1 text-[9px] text-slate-400">
                Purchase Price × Opening Stock
              </p>
            </div>
          </div>
        </div>

        <div className="border-t border-slate-200 p-4 dark:border-slate-800">
          <SectionTitle number="4" title="Optional Details" />

          <div className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-4">
            <ProductField label="Supplier">
              <ProductSelect
                value={values.supplier_id}
                onChange={(event) => setField("supplier_id", event.target.value)}
              >
                <option value="">Select supplier</option>
                {options.suppliers.map((supplier) => (
                  <option key={supplier.id} value={supplier.id}>
                    {supplier.name}
                  </option>
                ))}
              </ProductSelect>
            </ProductField>

            <ProductField label="Batch" error={errors.batch_number}>
              <ProductInput
                value={values.batch_number}
                onChange={(event) => setField("batch_number", event.target.value)}
                placeholder="Enter batch no."
              />
            </ProductField>

            <ProductField label="Expiry Date" error={errors.expiry_date}>
              <ProductInput
                type="date"
                value={values.expiry_date}
                onChange={(event) => setField("expiry_date", event.target.value)}
              />
            </ProductField>

            <div className="flex flex-col justify-end gap-2 pb-2">
              <div className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-3 py-2.5 dark:border-slate-700 dark:bg-slate-900/30">
                <span className="text-xs text-slate-700 dark:text-slate-200">Serial tracking</span>
                <Switch size="sm" checked={values.serial_tracking} onCheckedChange={(checked) => setField("serial_tracking", checked)} label="Product serial tracking" />
              </div>
              <div className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-3 py-2.5 dark:border-slate-700 dark:bg-slate-900/30">
                <span className="text-xs text-slate-700 dark:text-slate-200">Product is active</span>
                <Switch size="sm" checked={values.is_active} onCheckedChange={(checked) => setField("is_active", checked)} label="Product active status" />
              </div>
            </div>
          </div>
        </div>

        <div className="flex flex-col-reverse gap-2 border-t border-slate-200 p-4 dark:border-slate-800 sm:flex-row sm:justify-end">
          <ProductButton
            type="button"
            variant="secondary"
            onClick={() => router.back()}
            disabled={submitting}
          >
            Cancel
          </ProductButton>

          <ProductButton type="submit" loading={submitting}>
            <Save className="size-3.5" />
            {mode === "add" ? "Save Product" : "Save Changes"}
          </ProductButton>
        </div>
      </form>

      {notification.toast && (
        <ProductToast
          {...notification.toast}
          onClose={notification.clear}
        />
      )}
    </>
  );
}

function SectionTitle({
  number,
  title,
}: {
  number: string;
  title: string;
}) {
  return (
    <div className="flex items-center gap-2">
      <span className="grid size-5 place-items-center rounded bg-indigo-600 text-[10px] font-bold text-white">
        {number}
      </span>

      <h2 className="text-xs font-semibold">{title}</h2>
    </div>
  );
}
```

==================================================
UPDATE FILE: src/components/notifications/notification-preferences.tsx
==================================================

File: src/components/notifications/notification-preferences.tsx

```tsx
"use client";

import { LoaderCircle, Save, X } from "lucide-react";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Switch } from "@/components/ui/primitives";
import { useBillnivo } from "@/providers/billnivo-provider";
import { saveNotificationPreferencesAction } from "@/services/notifications/mutations";
import type { NotificationCategory, NotificationPreference } from "@/types/notification";

const labels: Record<NotificationCategory, string> = {
  inventory: "Inventory Alerts", sales: "Sales Alerts", purchases: "Purchase Alerts", payments: "Payment Alerts",
  expenses: "Expense Alerts", users: "User & Account Alerts", branches: "Branch Alerts", system: "System Alerts",
};


export function NotificationPreferences({ initial }: { initial: NotificationPreference[] }) {
  const router = useRouter();
  const { addToast } = useBillnivo();
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [values, setValues] = useState<Record<NotificationCategory, boolean>>(
    Object.fromEntries(initial.map((item) => [item.category, item.in_app_enabled])) as Record<NotificationCategory, boolean>,
  );

  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = previous; };
  }, [open]);

  async function save() {
    setSaving(true);
    try {
      const payload = (Object.entries(values) as Array<[NotificationCategory, boolean]>).map(([category, in_app_enabled]) => ({ category, in_app_enabled }));
      const response = await saveNotificationPreferencesAction(payload);
      addToast(response.message, response.ok ? "success" : "error");
      if (response.ok) { setOpen(false); router.refresh(); }
    } finally { setSaving(false); }
  }

  return <>
    <button type="button" onClick={() => setOpen(true)} className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-[10px] font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-800">Notification Settings</button>
    {open && <>
      <button type="button" onClick={() => !saving && setOpen(false)} className="fixed inset-0 z-[70] bg-slate-950/60 backdrop-blur-[2px]" aria-label="Close notification settings" />
      <aside className="fixed inset-x-2 bottom-2 top-16 z-[75] flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white text-slate-900 shadow-2xl sm:inset-y-0 sm:left-auto sm:right-0 sm:top-0 sm:w-[min(520px,100vw)] sm:rounded-none sm:rounded-l-2xl dark:border-slate-700 dark:bg-[#081925] dark:text-slate-100">
        <header className="flex shrink-0 items-start border-b border-slate-200 p-4 dark:border-slate-800"><div className="min-w-0 flex-1"><h2 className="text-sm font-bold text-slate-900 dark:text-white">Notification Preferences</h2><p className="mt-1 text-[10px] text-slate-500 dark:text-slate-400">Choose which notifications appear inside Billnivo.</p></div><button type="button" onClick={() => setOpen(false)} className="grid size-8 place-items-center rounded-lg text-slate-500 transition hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"><X className="size-4" /></button></header>
        <div className="min-h-0 flex-1 overflow-y-auto p-3 sm:p-5">
          <div className="space-y-2.5">{(Object.keys(labels) as NotificationCategory[]).map((category) => <div key={category} className="rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-700 dark:bg-[#0d2030]">
            <div className="flex items-center justify-between gap-3"><div><p className="text-[11px] font-semibold text-slate-800 dark:text-slate-100">{labels[category]}</p><p className="mt-0.5 text-[9px] text-slate-400">In-App notification</p></div><Switch checked={values[category] ?? true} onCheckedChange={(checked) => setValues((current) => ({ ...current, [category]: checked }))} label={`${labels[category]} in-app notifications`} /></div>
            <div className="mt-3 grid grid-cols-3 gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">{["Email", "SMS", "WhatsApp"].map((channel) => <div key={channel} className="flex items-center justify-between rounded-lg bg-slate-50 px-2 py-2 dark:bg-slate-900/60"><span className="text-[8px] text-slate-400">{channel}</span><span className="rounded-md bg-slate-200 px-1.5 py-1 text-[8px] font-bold text-slate-500 dark:bg-slate-800 dark:text-slate-300">NC</span></div>)}</div>
          </div>)}</div>
          <p className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-[9px] leading-5 text-amber-700 dark:border-amber-500/20 dark:bg-amber-500/10 dark:text-amber-300">Email, SMS and WhatsApp are not configured in this project.</p>
        </div>
        <footer className="flex shrink-0 flex-col-reverse gap-2 border-t border-slate-200 p-3 sm:flex-row sm:justify-end dark:border-slate-800"><button type="button" disabled={saving} onClick={() => setOpen(false)} className="h-10 rounded-lg border border-slate-200 bg-white px-4 text-[10px] font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-800">Cancel</button><button type="button" disabled={saving} onClick={() => void save()} className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-indigo-600 to-violet-600 px-4 text-[10px] font-semibold text-white disabled:opacity-60">{saving ? <LoaderCircle className="size-3.5 animate-spin" /> : <Save className="size-3.5" />}{saving ? "Saving..." : "Save Preferences"}</button></footer>
      </aside>
    </>}
  </>;
}
```

==================================================
UPDATE FILE: src/components/products/product-ui.tsx
==================================================

File: src/components/products/product-ui.tsx

```tsx
"use client";

import type {
  ButtonHTMLAttributes,
  InputHTMLAttributes,
  ReactNode,
  SelectHTMLAttributes,
  TextareaHTMLAttributes,
} from "react";
import {
  AlertTriangle,
  Check,
  LoaderCircle,
  PackageOpen,
  X,
} from "lucide-react";
import { useEffect, useState } from "react";

function classes(...items: Array<string | false | null | undefined>) {
  return items.filter(Boolean).join(" ");
}

export function ProductButton({
  variant = "primary",
  loading,
  className,
  children,
  disabled,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "ghost" | "danger";
  loading?: boolean;
}) {
  const variants = {
    primary:
      "bg-gradient-to-r from-indigo-600 to-violet-600 text-white hover:from-indigo-700 hover:to-violet-700",
    secondary:
      "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800",
    ghost:
      "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800",
    danger: "bg-red-600 text-white hover:bg-red-700",
  };

  return (
    <button
      {...props}
      disabled={disabled || loading}
      className={classes(
        "inline-flex h-9 items-center justify-center gap-2 rounded-md px-3 text-xs font-medium shadow-sm transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 disabled:pointer-events-none disabled:opacity-50",
        variants[variant],
        className,
      )}
    >
      {loading && <LoaderCircle className="size-4 animate-spin" />}
      {children}
    </button>
  );
}

export function ProductInput({
  className,
  ...props
}: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      {...props}
      className={classes(
        "h-9 w-full rounded-md border border-slate-200 bg-white px-3 text-xs text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/10 dark:border-slate-700 dark:bg-slate-950/50 dark:text-slate-100 dark:hover:border-slate-600 dark:hover:border-slate-600",
        className,
      )}
    />
  );
}

export function ProductSelect({
  className,
  children,
  ...props
}: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      {...props}
      className={classes(
        "h-9 w-full rounded-md border border-slate-200 bg-white px-3 text-xs text-slate-800 outline-none transition hover:border-slate-300 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/10 dark:border-slate-700 dark:bg-slate-950/50 dark:text-slate-100 dark:hover:border-slate-600 dark:hover:border-slate-600",
        className,
      )}
    >
      {children}
    </select>
  );
}

export function ProductTextarea({
  className,
  ...props
}: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      {...props}
      className={classes(
        "min-h-20 w-full resize-y rounded-md border border-slate-200 bg-white p-3 text-xs text-slate-800 outline-none transition hover:border-slate-300 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/10 dark:border-slate-700 dark:bg-slate-950/50 dark:text-slate-100 dark:hover:border-slate-600 dark:hover:border-slate-600",
        className,
      )}
    />
  );
}

export function ProductField({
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
    <label className="block">
      <span className="mb-1.5 block text-[11px] font-medium text-slate-600 dark:text-slate-300">
        {label}
        {required && <span className="ml-0.5 text-red-500">*</span>}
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

export function ProductCard({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={classes(
        "rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#0b1d2b]",
        className,
      )}
    >
      {children}
    </div>
  );
}

export function StockBadge({
  stock,
  minimum,
  trackStock,
}: {
  stock: number;
  minimum: number;
  trackStock: boolean;
}) {
  if (!trackStock) {
    return (
      <span className="rounded-full bg-slate-100 px-2 py-1 text-[10px] font-medium text-slate-500 dark:bg-slate-800">
        Not tracked
      </span>
    );
  }

  if (stock <= 0) {
    return (
      <span className="rounded-full bg-red-50 px-2 py-1 text-[10px] font-medium text-red-600 dark:bg-red-500/10 dark:text-red-400">
        Out of Stock
      </span>
    );
  }

  if (stock <= minimum) {
    return (
      <span className="rounded-full bg-orange-50 px-2 py-1 text-[10px] font-medium text-orange-600 dark:bg-orange-500/10 dark:text-orange-400">
        Low Stock
      </span>
    );
  }

  return (
    <span className="rounded-full bg-emerald-50 px-2 py-1 text-[10px] font-medium text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-400">
      In Stock
    </span>
  );
}

export function ProductToast({
  message,
  type = "success",
  onClose,
}: {
  message: string;
  type?: "success" | "error";
  onClose?: () => void;
}) {
  useEffect(() => {
    if (!onClose) return;

    const timeout = window.setTimeout(onClose, 3500);
    return () => window.clearTimeout(timeout);
  }, [onClose]);

  return (
    <div className="fixed bottom-5 left-1/2 z-[100] flex min-w-[280px] -translate-x-1/2 items-center gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs shadow-2xl dark:border-slate-700 dark:bg-slate-900">
      <div
        className={classes(
          "grid size-6 place-items-center rounded-full",
          type === "success"
            ? "bg-emerald-500 text-white"
            : "bg-red-500 text-white",
        )}
      >
        {type === "success" ? (
          <Check className="size-3.5" />
        ) : (
          <AlertTriangle className="size-3.5" />
        )}
      </div>

      <span className="flex-1">{message}</span>

      {onClose && (
        <button onClick={onClose}>
          <X className="size-4 text-slate-400" />
        </button>
      )}
    </div>
  );
}

export function ConfirmProductDialog({
  open,
  productName,
  loading,
  onCancel,
  onConfirm,
}: {
  open: boolean;
  productName: string;
  loading: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[90] grid place-items-center bg-slate-950/55 p-4 backdrop-blur-sm">
      <div className="w-full max-w-sm rounded-xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-700 dark:bg-[#101e2a]">
        <div className="mx-auto grid size-11 place-items-center rounded-full bg-orange-100 text-orange-600 dark:bg-orange-500/10">
          <AlertTriangle className="size-5" />
        </div>

        <h2 className="mt-4 text-center text-base font-semibold">
          Delete Product?
        </h2>

        <p className="mt-2 text-center text-xs leading-5 text-slate-500 dark:text-slate-400">
          Are you sure you want to delete &quot;{productName}&quot;?
          Products used by transactions are archived instead so historical
          records remain intact.
        </p>

        <div className="mt-5 grid grid-cols-2 gap-2">
          <ProductButton
            variant="secondary"
            onClick={onCancel}
            disabled={loading}
          >
            Cancel
          </ProductButton>

          <ProductButton
            variant="danger"
            onClick={onConfirm}
            loading={loading}
          >
            Delete
          </ProductButton>
        </div>
      </div>
    </div>
  );
}

export function ProductEmptyState() {
  return (
    <div className="grid min-h-72 place-items-center p-8 text-center">
      <div>
        <div className="mx-auto grid size-14 place-items-center rounded-full bg-indigo-50 text-indigo-600 dark:bg-indigo-500/10">
          <PackageOpen className="size-6" />
        </div>

        <h3 className="mt-4 text-sm font-semibold">No products found</h3>

        <p className="mt-1 text-xs text-slate-500">
          Add your first product to start managing inventory.
        </p>

        <a
          href="/products/add"
          className="mt-4 inline-flex h-9 items-center rounded-md bg-indigo-600 px-4 text-xs font-medium text-white"
        >
          Add Product
        </a>
      </div>
    </div>
  );
}

export function ProductSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <div className="space-y-3 p-4">
      {Array.from({ length: rows }).map((_, index) => (
        <div
          key={index}
          className="h-11 animate-pulse rounded-lg bg-slate-100 dark:bg-slate-800"
        />
      ))}
    </div>
  );
}

export function useProductToast() {
  const [toast, setToast] = useState<{
    message: string;
    type: "success" | "error";
  } | null>(null);

  return {
    toast,
    success(message: string) {
      setToast({ message, type: "success" });
    },
    error(message: string) {
      setToast({ message, type: "error" });
    },
    clear() {
      setToast(null);
    },
  };
}
```

==================================================
UPDATE FILE: src/components/brands/brand-ui.tsx
==================================================

File: src/components/brands/brand-ui.tsx

```tsx
"use client";

import type {
  ButtonHTMLAttributes,
  InputHTMLAttributes,
  ReactNode,
  SelectHTMLAttributes,
  TextareaHTMLAttributes,
} from "react";
import {
  CheckCircle2,
  CircleAlert,
  Info,
  LoaderCircle,
  X,
} from "lucide-react";

function cn(
  ...values: Array<
    string | false | null | undefined
  >
) {
  return values
    .filter(Boolean)
    .join(" ");
}

export function BrandCard({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  return (
    <div
      className={cn(
        "rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-[#0b1d2b]",
        className,
      )}
    >
      {children}
    </div>
  );
}

export function BrandButton({
  variant = "primary",
  loading,
  className,
  children,
  disabled,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?:
    | "primary"
    | "secondary"
    | "ghost"
    | "danger";
  loading?: boolean;
}) {
  const variants = {
    primary:
      "bg-gradient-to-r from-indigo-600 to-violet-600 text-white hover:brightness-105",
    secondary:
      "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800",
    ghost:
      "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800",
    danger:
      "bg-rose-600 text-white hover:bg-rose-700",
  };

  return (
    <button
      {...props}
      disabled={
        disabled || loading
      }
      className={cn(
        "inline-flex h-9 items-center justify-center gap-2 rounded-lg px-3 text-xs font-semibold shadow-sm transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 disabled:pointer-events-none disabled:opacity-50",
        variants[variant],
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

export function BrandInput({
  className,
  ...props
}: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      {...props}
      className={cn(
        "h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/10 dark:border-slate-700 dark:bg-slate-950/50 dark:text-slate-100 dark:hover:border-slate-600 dark:hover:border-slate-600",
        className,
      )}
    />
  );
}

export function BrandSelect({
  className,
  children,
  ...props
}: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      {...props}
      className={cn(
        "h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-800 outline-none transition hover:border-slate-300 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/10 dark:border-slate-700 dark:bg-slate-950/50 dark:text-slate-100 dark:hover:border-slate-600 dark:hover:border-slate-600",
        className,
      )}
    >
      {children}
    </select>
  );
}

export function BrandTextarea({
  className,
  ...props
}: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      {...props}
      className={cn(
        "min-h-28 w-full resize-y rounded-lg border border-slate-200 bg-white p-3 text-xs text-slate-800 outline-none transition hover:border-slate-300 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/10 dark:border-slate-700 dark:bg-slate-950/50 dark:text-slate-100 dark:hover:border-slate-600 dark:hover:border-slate-600",
        className,
      )}
    />
  );
}

export function BrandField({
  label,
  required,
  error,
  hint,
  children,
}: {
  label: string;
  required?: boolean;
  error?: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-[11px] font-medium text-slate-700 dark:text-slate-300">
        {label}
        {required && (
          <span className="ml-0.5 text-rose-500">
            *
          </span>
        )}
      </span>

      {children}

      {error ? (
        <span className="mt-1 block text-[10px] text-rose-500">
          {error}
        </span>
      ) : hint ? (
        <span className="mt-1 block text-[10px] text-slate-400">
          {hint}
        </span>
      ) : null}
    </label>
  );
}

export function BrandStatusBadge({
  active,
}: {
  active: boolean;
}) {
  return (
    <span
      className={
        active
          ? "inline-flex items-center rounded-md bg-emerald-50 px-2 py-1 text-[10px] font-semibold text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-400"
          : "inline-flex items-center rounded-md bg-rose-50 px-2 py-1 text-[10px] font-semibold text-rose-600 dark:bg-rose-500/10 dark:text-rose-400"
      }
    >
      {active
        ? "Active"
        : "Inactive"}
    </span>
  );
}

export function BrandLogo({
  name,
  url,
  size = "md",
}: {
  name: string;
  url?: string | null;
  size?: "sm" | "md" | "lg";
}) {
  const sizes = {
    sm: "size-9 rounded-lg text-[10px]",
    md: "size-11 rounded-xl text-xs",
    lg: "size-24 rounded-3xl text-xl",
  };

  if (url) {
    return (
      <div
        className={cn(
          "shrink-0 overflow-hidden border border-slate-200 bg-white dark:border-slate-700",
          sizes[size],
        )}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={url}
          alt={`${name} logo`}
          className="h-full w-full object-contain p-1"
        />
      </div>
    );
  }

  return (
    <div
      className={cn(
        "grid shrink-0 place-items-center bg-gradient-to-br from-indigo-600 to-violet-600 font-bold text-white",
        sizes[size],
      )}
    >
      {name
        .trim()
        .slice(0, 2)
        .toUpperCase()}
    </div>
  );
}

export function InlineMessage({
  tone,
  title,
  description,
  onClose,
}: {
  tone:
    | "success"
    | "error"
    | "warning"
    | "info";
  title: string;
  description?: string;
  onClose?: () => void;
}) {
  const styles = {
    success:
      "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300",
    error:
      "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300",
    warning:
      "border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300",
    info:
      "border-sky-200 bg-sky-50 text-sky-700 dark:border-sky-500/30 dark:bg-sky-500/10 dark:text-sky-300",
  };

  const Icon =
    tone === "success"
      ? CheckCircle2
      : tone === "error"
        ? CircleAlert
        : Info;

  return (
    <div
      className={cn(
        "flex items-start gap-3 rounded-xl border px-4 py-3 shadow-sm",
        styles[tone],
      )}
    >
      <Icon className="mt-0.5 size-4 shrink-0" />

      <div className="min-w-0 flex-1">
        <p className="text-xs font-semibold">
          {title}
        </p>

        {description && (
          <p className="mt-0.5 text-[10px] opacity-80">
            {description}
          </p>
        )}
      </div>

      {onClose && (
        <button
          type="button"
          onClick={onClose}
          className="grid size-6 place-items-center rounded-md hover:bg-black/5 dark:hover:bg-white/5"
          aria-label="Close message"
        >
          <X className="size-3.5" />
        </button>
      )}
    </div>
  );
}
```

==================================================
UPDATE FILE: src/components/units/unit-ui.tsx
==================================================

File: src/components/units/unit-ui.tsx

```tsx
"use client";

import type {
  ButtonHTMLAttributes,
  InputHTMLAttributes,
  ReactNode,
  SelectHTMLAttributes,
  TextareaHTMLAttributes,
} from "react";
import { CheckCircle2, CircleAlert, LoaderCircle, X } from "lucide-react";

function cn(...values: Array<string | false | null | undefined>) {
  return values.filter(Boolean).join(" ");
}

export function UnitCard({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  return (
    <div
      className={cn(
        "rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-[#0b1d2b]",
        className,
      )}
    >
      {children}
    </div>
  );
}

export function UnitButton({
  variant = "primary",
  loading,
  className,
  children,
  disabled,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "ghost" | "danger";
  loading?: boolean;
}) {
  const variants = {
    primary:
      "bg-gradient-to-r from-indigo-600 to-violet-600 text-white hover:brightness-105",
    secondary:
      "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800",
    ghost:
      "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800",
    danger: "bg-rose-600 text-white hover:bg-rose-700",
  };

  return (
    <button
      {...props}
      disabled={disabled || loading}
      className={cn(
        "inline-flex h-9 items-center justify-center gap-2 rounded-lg px-3 text-xs font-semibold shadow-sm transition disabled:pointer-events-none disabled:opacity-50",
        variants[variant],
        className,
      )}
    >
      {loading && <LoaderCircle className="size-4 animate-spin" />}
      {children}
    </button>
  );
}

export function UnitInput({
  className,
  ...props
}: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      {...props}
      className={cn(
        "h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs outline-none transition placeholder:text-slate-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/10 dark:border-slate-700 dark:bg-slate-950/50 dark:text-slate-100 dark:hover:border-slate-600 dark:hover:border-slate-600",
        className,
      )}
    />
  );
}

export function UnitSelect({
  className,
  children,
  ...props
}: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      {...props}
      className={cn(
        "h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs outline-none transition hover:border-slate-300 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/10 dark:border-slate-700 dark:bg-slate-950/50 dark:text-slate-100 dark:hover:border-slate-600 dark:hover:border-slate-600",
        className,
      )}
    >
      {children}
    </select>
  );
}

export function UnitTextarea({
  className,
  ...props
}: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      {...props}
      className={cn(
        "min-h-28 w-full resize-y rounded-lg border border-slate-200 bg-white p-3 text-xs outline-none transition hover:border-slate-300 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/10 dark:border-slate-700 dark:bg-slate-950/50 dark:text-slate-100 dark:hover:border-slate-600 dark:hover:border-slate-600",
        className,
      )}
    />
  );
}

export function UnitField({
  label,
  required,
  error,
  hint,
  children,
}: {
  label: string;
  required?: boolean;
  error?: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-[11px] font-medium text-slate-700 dark:text-slate-300">
        {label}
        {required && <span className="ml-0.5 text-rose-500">*</span>}
      </span>

      {children}

      {error ? (
        <span className="mt-1 block text-[10px] text-rose-500">{error}</span>
      ) : hint ? (
        <span className="mt-1 block text-[10px] text-slate-400">{hint}</span>
      ) : null}
    </label>
  );
}

export function UnitStatusBadge({ active }: { active: boolean }) {
  return (
    <span
      className={
        active
          ? "inline-flex rounded-md bg-emerald-50 px-2 py-1 text-[10px] font-semibold text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-400"
          : "inline-flex rounded-md bg-rose-50 px-2 py-1 text-[10px] font-semibold text-rose-600 dark:bg-rose-500/10 dark:text-rose-400"
      }
    >
      {active ? "Active" : "Inactive"}
    </span>
  );
}

export function UnitIcon({
  shortName,
  large = false,
}: {
  shortName: string;
  large?: boolean;
}) {
  return (
    <div
      className={
        large
          ? "grid size-24 place-items-center rounded-3xl bg-gradient-to-br from-indigo-600 to-violet-600 text-xl font-bold text-white shadow-lg shadow-indigo-500/20"
          : "grid size-10 place-items-center rounded-xl bg-indigo-50 text-[10px] font-bold text-indigo-600 dark:bg-indigo-500/10 dark:text-violet-300"
      }
    >
      {shortName.slice(0, 4).toUpperCase()}
    </div>
  );
}

export function InlineMessage({
  tone,
  title,
  onClose,
}: {
  tone: "success" | "error";
  title: string;
  onClose?: () => void;
}) {
  const success = tone === "success";
  const Icon = success ? CheckCircle2 : CircleAlert;

  return (
    <div
      className={
        success
          ? "flex items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-emerald-700 shadow-sm dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300"
          : "flex items-center gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-rose-700 shadow-sm dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300"
      }
    >
      <Icon className="size-4 shrink-0" />
      <p className="min-w-0 flex-1 text-xs font-semibold">{title}</p>

      {onClose && (
        <button
          type="button"
          onClick={onClose}
          className="grid size-7 place-items-center rounded-md hover:bg-black/5 dark:hover:bg-white/5"
        >
          <X className="size-3.5" />
        </button>
      )}
    </div>
  );
}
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
        "h-9 w-full rounded-md border border-slate-200 bg-white px-3 text-xs text-slate-800 outline-none placeholder:text-slate-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/10 dark:border-slate-700 dark:bg-slate-950/50 dark:text-slate-100 dark:hover:border-slate-600 dark:hover:border-slate-600",
        className,
      )}
    />
  );
}

export function ModuleSelect({
  className,
  children,
  ...props
}: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      {...props}
      className={cn(
        "h-9 w-full rounded-md border border-slate-200 bg-white px-3 text-xs text-slate-800 outline-none transition hover:border-slate-300 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/10 dark:border-slate-700 dark:bg-slate-950/50 dark:text-slate-100 dark:hover:border-slate-600 dark:hover:border-slate-600",
        className,
      )}
    >
      {children}
    </select>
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
        "min-h-20 w-full resize-y rounded-md border border-slate-200 bg-white p-3 text-xs text-slate-800 outline-none placeholder:text-slate-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/10 dark:border-slate-700 dark:bg-slate-950/50 dark:text-slate-100 dark:hover:border-slate-600 dark:hover:border-slate-600",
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
UPDATE FILE: src/components/pos/payment-dialog.tsx
==================================================

File: src/components/pos/payment-dialog.tsx

```tsx
"use client";

import { Building2, CreditCard, IndianRupee, Landmark, Plus, Trash2, WalletCards, X } from "lucide-react";
import { useMemo, useState, useTransition } from "react";
import { calculateCart, formatMoney, minorToMoney, toMinor } from "@/components/pos/pos-utils";
import { completeSaleAction } from "@/services/pos/mutations";
import type { CompletedSale, PosCartItem, PosCustomer, PosPaymentInput, PosPaymentMethod } from "@/types/pos";
import { cn } from "@/lib/utils";

const methods: Array<{ id: PosPaymentMethod; label: string; icon: typeof IndianRupee }> = [
  { id: "cash", label: "Cash", icon: IndianRupee },
  { id: "upi", label: "UPI", icon: WalletCards },
  { id: "card", label: "Card", icon: CreditCard },
  { id: "bank", label: "Bank", icon: Landmark },
  { id: "credit", label: "Credit", icon: Building2 },
];

export function PaymentDialog({
  customer,
  items,
  invoiceDiscount,
  notes,
  heldInvoiceId,
  onClose,
  onSuccess,
}: {
  customer: PosCustomer | null;
  items: PosCartItem[];
  invoiceDiscount: string;
  notes: string;
  heldInvoiceId: string | null;
  onClose: () => void;
  onSuccess: (sale: CompletedSale) => void;
}) {
  const totals = calculateCart(items, invoiceDiscount);
  const [split, setSplit] = useState(false);
  const [payments, setPayments] = useState<PosPaymentInput[]>([{ method: "cash", amount: minorToMoney(totals.grandTotal) }]);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const tenderedMinor = useMemo(() => payments.filter((item) => item.method !== "credit").reduce((sum, item) => sum + toMinor(item.amount), 0), [payments]);
  const creditMinor = useMemo(() => payments.filter((item) => item.method === "credit").reduce((sum, item) => sum + toMinor(item.amount), 0), [payments]);
  const allocatedMinor = tenderedMinor + creditMinor;
  const balanceMinor = Math.max(0, tenderedMinor - totals.grandTotal);
  const incompleteMinor = Math.max(0, totals.grandTotal - allocatedMinor);

  const chooseSingle = (method: PosPaymentMethod) => {
    setSplit(false);
    setPayments([{ method, amount: minorToMoney(totals.grandTotal) }]);
  };

  const updatePayment = (index: number, patch: Partial<PosPaymentInput>) => setPayments((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, ...patch } : item));

  const submit = () => {
    setError(null);
    if (incompleteMinor > 0) {
      setError(`Payment is incomplete by ${formatMoney(minorToMoney(incompleteMinor))}.`);
      return;
    }
    if (payments.some((payment) => payment.method === "credit") && !customer) {
      setError("Credit sales require a selected customer.");
      return;
    }

    startTransition(async () => {
      const result = await completeSaleAction({
        customerId: customer?.id ?? null,
        items: items.map((item) => ({ productId: item.productId, quantity: item.quantity, unitPrice: item.unitPrice, discountPercent: item.discountPercent })),
        invoiceDiscount,
        payments,
        notes,
        heldInvoiceId,
      });
      if (!result.ok || !result.data) {
        setError(result.error ?? "Payment failed. Please try again.");
        return;
      }
      onSuccess(result.data);
    });
  };

  return (
    <div className="fixed inset-0 z-[90] grid place-items-center bg-slate-950/50 p-4" role="dialog" aria-modal="true">
      <div className="w-full max-w-xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-[#0b1e2b]">
        <div className="flex h-12 items-center justify-between border-b border-slate-200 px-4 dark:border-slate-800"><h2 className="text-sm font-semibold">Collect Payment</h2><button type="button" onClick={onClose} disabled={isPending} className="grid size-8 place-items-center rounded-md hover:bg-slate-100 disabled:opacity-50 dark:hover:bg-slate-800"><X className="size-4" /></button></div>
        <div className="p-4">
          <div className="grid grid-cols-3 gap-2">
            <div className="rounded-xl border border-slate-200 p-3 dark:border-slate-700"><p className="text-[9px] text-slate-400">Total Amount</p><p className="mt-1 text-sm font-bold">{formatMoney(minorToMoney(totals.grandTotal))}</p></div>
            <div className="rounded-xl border border-slate-200 p-3 dark:border-slate-700"><p className="text-[9px] text-slate-400">Amount Received</p><p className="mt-1 text-sm font-bold text-emerald-600">{formatMoney(minorToMoney(tenderedMinor))}</p></div>
            <div className="rounded-xl border border-slate-200 p-3 dark:border-slate-700"><p className="text-[9px] text-slate-400">Balance to Return</p><p className="mt-1 text-sm font-bold text-emerald-600">{formatMoney(minorToMoney(balanceMinor))}</p></div>
          </div>

          <p className="mt-4 text-[10px] font-semibold text-slate-600 dark:text-slate-300">Payment Method</p>
          <div className="mt-2 grid grid-cols-5 gap-2">
            {methods.map((method) => { const Icon = method.icon; const active = !split && payments[0]?.method === method.id; return <button key={method.id} type="button" onClick={() => chooseSingle(method.id)} className={cn("flex h-10 items-center justify-center gap-1.5 rounded-lg border text-[10px] font-medium", active ? "border-indigo-500 bg-indigo-50 text-indigo-600 dark:bg-indigo-500/10 dark:text-indigo-300" : "border-slate-200 dark:border-slate-700")}><Icon className="size-3.5" />{method.label}</button>; })}
          </div>

          <div className="mt-4 flex items-center justify-between"><span className="text-[10px] font-semibold">Split Payment</span><button type="button" onClick={() => { setSplit((value) => !value); if (!split && payments.length === 1) setPayments([{ ...payments[0], amount: minorToMoney(Math.floor(totals.grandTotal / 2)) }, { method: "upi", amount: minorToMoney(totals.grandTotal - Math.floor(totals.grandTotal / 2)) }]); }} className={cn("relative h-6 w-11 rounded-full transition", split ? "bg-indigo-600" : "bg-slate-300 dark:bg-slate-700")}><span className={cn("absolute top-1 size-4 rounded-full bg-white transition", split ? "left-6" : "left-1")} /></button></div>

          {split && (
            <div className="mt-3 space-y-2">
              {payments.map((payment, index) => (
                <div key={`${payment.method}-${index}`} className="grid grid-cols-[1fr_1fr_auto] gap-2 rounded-lg border border-slate-200 p-2 dark:border-slate-700">
                  <select value={payment.method} onChange={(event) => updatePayment(index, { method: event.target.value as PosPaymentMethod })} className="h-9 rounded-md border border-slate-200 bg-white px-2 text-xs text-slate-700 outline-none transition hover:border-slate-300 focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:border-slate-600"><option value="cash">Cash</option><option value="upi">UPI</option><option value="card">Card</option><option value="bank">Bank</option><option value="credit">Credit</option></select>
                  <div className="relative"><span className="absolute left-2 top-1/2 -translate-y-1/2 text-xs text-slate-400">₹</span><input value={payment.amount} onChange={(event) => updatePayment(index, { amount: event.target.value.replace(/[^\d.]/g, "") })} className="h-9 w-full rounded-md border border-slate-200 bg-transparent pl-6 pr-2 text-xs outline-none dark:border-slate-700" /></div>
                  <button type="button" disabled={payments.length === 1} onClick={() => setPayments((current) => current.filter((_, itemIndex) => itemIndex !== index))} className="grid size-9 place-items-center rounded-md text-rose-500 disabled:opacity-30"><Trash2 className="size-4" /></button>
                </div>
              ))}
              <button type="button" onClick={() => setPayments((current) => [...current, { method: "cash", amount: "0.00" }])} className="inline-flex h-8 items-center gap-1.5 rounded-md border border-indigo-200 px-3 text-[10px] font-medium text-indigo-600 dark:border-indigo-800 dark:text-indigo-300"><Plus className="size-3" /> Add Another Payment</button>
            </div>
          )}

          {!split && (
            <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2"><div><label className="mb-1 block text-[9px] text-slate-400">Amount</label><input value={payments[0]?.amount ?? ""} onChange={(event) => updatePayment(0, { amount: event.target.value.replace(/[^\d.]/g, "") })} className="h-9 w-full rounded-md border border-slate-200 bg-transparent px-3 text-xs outline-none dark:border-slate-700" /></div>{payments[0]?.method !== "cash" && payments[0]?.method !== "credit" && <div><label className="mb-1 block text-[9px] text-slate-400">Reference / UTR</label><input value={payments[0]?.referenceNumber ?? ""} onChange={(event) => updatePayment(0, { referenceNumber: event.target.value })} className="h-9 w-full rounded-md border border-slate-200 bg-transparent px-3 text-xs outline-none dark:border-slate-700" /></div>}</div>
          )}

          {creditMinor > 0 && customer && <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-[10px] text-amber-700 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300">{formatMoney(minorToMoney(creditMinor))} will remain outstanding for {customer.name}.</div>}
          {error && <div className="mt-3 rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-600 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">{error}</div>}

          <div className="mt-5 flex gap-2"><button type="button" onClick={onClose} disabled={isPending} className="h-10 flex-1 rounded-lg border border-slate-200 text-xs font-medium dark:border-slate-700">Cancel</button><button type="button" onClick={submit} disabled={isPending} className="h-10 flex-[1.4] rounded-lg bg-gradient-to-r from-indigo-600 to-violet-600 text-xs font-semibold text-white disabled:opacity-50">{isPending ? "Processing Sale..." : "Complete Sale"}</button></div>
        </div>
      </div>
    </div>
  );
}
```

==================================================
NEW FILE: scripts/audit-theme-consistency.mjs
==================================================

File: scripts/audit-theme-consistency.mjs

```js
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve("src");
const EXTENSIONS = new Set([".ts", ".tsx"]);
const findings = [];

function walk(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return walk(full);
    return EXTENSIONS.has(path.extname(entry.name)) ? [full] : [];
  });
}

for (const file of walk(ROOT)) {
  const source = fs.readFileSync(file, "utf8");
  const lines = source.split(/\r?\n/);

  lines.forEach((line, index) => {
    const normalized = line.replace(/\s+/g, " ").trim();

    if (
      normalized.includes("bg-white") &&
      !normalized.includes("dark:bg-") &&
      !file.includes("/print/") &&
      !file.includes("invoice-share") &&
      !normalized.includes("bg-white shadow transition")
    ) {
      findings.push({
        file,
        line: index + 1,
        type: "LIGHT_SURFACE_WITHOUT_DARK",
        text: normalized,
      });
    }

    if (
      normalized.includes("hover:bg-slate-") &&
      !normalized.includes("dark:hover:bg-") &&
      !normalized.includes("dark:")
    ) {
      findings.push({
        file,
        line: index + 1,
        type: "HOVER_WITHOUT_DARK",
        text: normalized,
      });
    }

    if (
      normalized.includes("<select") &&
      normalized.includes("bg-transparent")
    ) {
      findings.push({
        file,
        line: index + 1,
        type: "TRANSPARENT_NATIVE_SELECT",
        text: normalized,
      });
    }

    if (
      normalized.includes('type="checkbox"') &&
      normalized.includes("is_active")
    ) {
      findings.push({
        file,
        line: index + 1,
        type: "RAW_STATUS_CHECKBOX",
        text: normalized,
      });
    }
  });
}

if (!findings.length) {
  console.log("Theme audit: no obvious light/dark consistency issues found.");
  process.exit(0);
}

console.log(`Theme audit: ${findings.length} item(s) need review.\n`);

for (const item of findings) {
  console.log(`${item.type}  ${path.relative(process.cwd(), item.file)}:${item.line}`);
  console.log(`  ${item.text.slice(0, 220)}\n`);
}

process.exitCode = 1;
```

# AFTER APPLYING THE FILES

Run:

```powershell
npm run build
```

Then:

```powershell
npm run dev
```

Optional project-wide theme scan:

```powershell
node scripts/audit-theme-consistency.mjs
```

## EXPECTED STATUS SWITCH UI

The following binary controls now use the same visible track + white knob pattern in Light and Dark themes:

- User Active Status
- Unit Active Status
- Brand Active Status
- Branch Main Branch
- Branch Active Status
- Product Track Inventory
- Product Serial Tracking
- Product Active Status
- User module/action permission switches
- Notification Preferences In-App switches

Off state:

- Light: slate track + white knob
- Dark: dark slate track + white knob

On state:

- Light: indigo track + white knob
- Dark: violet/indigo track + white knob

## DARK THEME VERIFICATION

Verify these areas after applying:

1. Open every native dropdown in dark mode, not only the closed select field.
2. Hover buttons, table action buttons and secondary controls.
3. Check browser autofilled Login/Profile fields.
4. Check date fields in Reports and Profit & Loss.
5. Check Branch filters and POS payment method dropdown.
6. Check Product, Unit, Brand, Supplier forms.
7. Check User Create/Edit and permission matrix.
8. Check Notification Preferences.
9. Test 320px, 375px, 430px, tablet and desktop widths.

## AUDIT SCRIPT NOTES

The audit script intentionally reports obvious patterns for manual review. White surfaces that should stay white are valid exceptions, especially:

- barcode/print paper
- product image preview canvas
- brand logo canvas
- switch knobs

Do not blindly add a dark background to those intentional white visual surfaces.
