# FILES TO CREATE / UPDATE

- NEW FILE: `src/types/unit.ts`
- NEW FILE: `src/validations/unit.ts`
- NEW FILE: `src/services/units/auth.ts`
- NEW FILE: `src/services/units/queries.ts`
- NEW FILE: `src/services/units/mutations.ts`
- NEW FILE: `src/components/units/unit-ui.tsx`
- NEW FILE: `src/components/units/unit-filters.tsx`
- NEW FILE: `src/components/units/unit-pagination.tsx`
- NEW FILE: `src/components/units/unit-actions.tsx`
- NEW FILE: `src/components/units/unit-form.tsx`
- NEW FILE: `src/components/units/unit-table.tsx`
- NEW FILE: `src/app/units/page.tsx`
- NEW FILE: `src/app/units/add/page.tsx`
- NEW FILE: `src/app/units/[id]/page.tsx`
- NEW FILE: `src/app/units/[id]/edit/page.tsx`
- NEW FILE: `src/app/units/loading.tsx`
- NEW FILE: `src/app/units/error.tsx`
- UPDATE FILE: `src/components/layout/sidebar.tsx`
- NEW FILE: `supabase/migrations/20260814_unit_management.sql`

# Billnivo — Unit Management — Full Next.js + Supabase Implementation

## Existing project inspection

The inspected Billnivo project already uses `public.units` as a Product/POS/Inventory lookup and joins it through `products.unit_id`. Existing source code confirms the real unit symbol column is `short_name` (not `symbol`). The Product Management migration already enables RLS on `public.units`, and the existing action-permission constraint contains `products` but not a dedicated `units` permission key.

Therefore this module:

- uses the existing `public.units` table,
- uses real columns already evidenced by the project: `id`, `shop_id`, `name`, `short_name`, `is_active`,
- uses the existing `products.unit_id -> units.id` relationship for product counts,
- uses `permission_key = 'products'`,
- does not invent `permission_key = 'units'`,
- resolves the shop from the authenticated `shop_users` row server-side,
- never trusts `shop_id` submitted from the browser.

## DATABASE CHANGES REQUIRED

The uploaded UI requires **Description**, **Updated Date**, and database-side list/stat/delete RPC support. Those fields/functions are not evidenced as existing in the inspected project source.

The migration below therefore safely adds only:

- `description text` if missing,
- `updated_at timestamptz` if missing,

and then creates the required Unit Management RPCs/RLS policies. It does **not** recreate the `units` table.

No additional npm package is required.

==================================================
NEW FILE: src/types/unit.ts
==================================================

File: src/types/unit.ts

```ts
export type UnitPermissionAction = "view" | "create" | "update" | "delete";

export interface UnitPermissions {
  enabled: boolean;
  canView: boolean;
  canCreate: boolean;
  canUpdate: boolean;
  canDelete: boolean;
}

export interface UnitAccessContext {
  userId: string;
  shopUserId: string;
  shopId: string;
  role: string;
  permissions: UnitPermissions;
}

export type UnitStatusFilter = "all" | "active" | "inactive";

export type UnitSort =
  | "newest"
  | "oldest"
  | "name_asc"
  | "name_desc"
  | "products_desc"
  | "products_asc";

export interface UnitFilters {
  query?: string;
  status?: UnitStatusFilter;
  sort?: UnitSort;
  page?: number;
  pageSize?: number;
}

export interface UnitRecord {
  id: string;
  shop_id: string;
  name: string;
  short_name: string;
  description: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string | null;
  product_count: number;
}

export interface UnitListResult {
  units: UnitRecord[];
  count: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface UnitStats {
  totalUnits: number;
  activeUnits: number;
  inactiveUnits: number;
  productsUsingUnits: number;
}

export interface UnitFormValues {
  name: string;
  shortName: string;
  description: string;
  isActive: boolean;
}

export interface UnitActionResult {
  ok: boolean;
  message: string;
  id?: string;
  fieldErrors?: Record<string, string>;
}
```

==================================================
NEW FILE: src/validations/unit.ts
==================================================

File: src/validations/unit.ts

```ts
import type { UnitFormValues } from "@/types/unit";

function normalizeShortName(value: string) {
  return value.trim().toUpperCase().replace(/\s+/g, "");
}

export function unitFormDataToValues(formData: FormData): UnitFormValues {
  return {
    name: String(formData.get("name") ?? "").trim(),
    shortName: normalizeShortName(String(formData.get("short_name") ?? "")),
    description: String(formData.get("description") ?? "").trim(),
    isActive: String(formData.get("is_active") ?? "") === "on",
  };
}

export function validateUnit(values: UnitFormValues) {
  const errors: Record<string, string> = {};

  if (!values.name) {
    errors.name = "Unit name is required.";
  } else if (values.name.length > 100) {
    errors.name = "Unit name must be 100 characters or fewer.";
  }

  if (!values.shortName) {
    errors.short_name = "Unit symbol / short name is required.";
  } else if (values.shortName.length > 20) {
    errors.short_name = "Unit symbol must be 20 characters or fewer.";
  } else if (!/^[A-Z0-9._/-]+$/.test(values.shortName)) {
    errors.short_name = "Use letters, numbers, dot, slash, underscore or hyphen only.";
  }

  if (values.description.length > 500) {
    errors.description = "Description must be 500 characters or fewer.";
  }

  return Object.keys(errors).length
    ? { errors }
    : { data: values, errors };
}
```

==================================================
NEW FILE: src/services/units/auth.ts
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

function effectivePermissions(role: string, rows: PermissionRow[] | null): UnitPermissions {
  if (role === "owner" || role === "admin") {
    return {
      enabled: true,
      canView: true,
      canCreate: true,
      canUpdate: true,
      canDelete: true,
    };
  }

  const row = rows?.find((item) => item.permission_key === "products");
  const enabled = Boolean(row?.enabled);

  return {
    enabled,
    canView: enabled && Boolean(row?.can_view),
    canCreate: enabled && Boolean(row?.can_create),
    canUpdate: enabled && Boolean(row?.can_update),
    canDelete: enabled && Boolean(row?.can_delete),
  };
}

export async function getUnitAccessContext(): Promise<UnitAccessContext> {
  const supabase = await createClient();

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) redirect("/login");

  const { data, error } = await supabase
    .from("shop_users")
    .select(
      "id,shop_id,role,shop_user_permissions(permission_key,enabled,can_view,can_create,can_update,can_delete)",
    )
    .eq("user_id", user.id)
    .eq("is_active", true)
    .is("deleted_at", null)
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();

  if (error) {
    throw new Error("Unable to verify Unit Management access.");
  }

  if (!data?.shop_id) {
    throw new Error("No active shop is assigned to this account.");
  }

  const role = String(data.role ?? "");
  const permissions = effectivePermissions(
    role,
    (data.shop_user_permissions ?? []) as PermissionRow[],
  );

  return {
    userId: user.id,
    shopUserId: data.id,
    shopId: data.shop_id,
    role,
    permissions,
  };
}

export async function requireUnitPermission(action: UnitPermissionAction) {
  const context = await getUnitAccessContext();

  const allowed =
    action === "view"
      ? context.permissions.canView
      : action === "create"
        ? context.permissions.canCreate
        : action === "update"
          ? context.permissions.canUpdate
          : context.permissions.canDelete;

  if (!allowed) {
    throw new Error("You do not have permission to perform this action.");
  }

  return context;
}
```

==================================================
NEW FILE: src/services/units/queries.ts
==================================================

File: src/services/units/queries.ts

```ts
import "server-only";

import { createClient } from "@/lib/supabase/server";
import { getUnitAccessContext, requireUnitPermission } from "@/services/units/auth";
import type {
  UnitFilters,
  UnitListResult,
  UnitRecord,
  UnitStats,
} from "@/types/unit";

function clean(value?: string) {
  const text = value?.trim() ?? "";
  return text || null;
}

export async function getUnitList(filters: UnitFilters): Promise<UnitListResult> {
  await requireUnitPermission("view");

  const page = Math.max(1, filters.page ?? 1);
  const pageSize = Math.min(100, Math.max(5, filters.pageSize ?? 10));
  const supabase = await createClient();

  const { data, error } = await supabase.rpc("billnivo_unit_list", {
    p_query: clean(filters.query),
    p_status: filters.status ?? "all",
    p_sort: filters.sort ?? "newest",
    p_page: page,
    p_page_size: pageSize,
  });

  if (error) {
    throw new Error("Unable to load units. Please try again.");
  }

  const payload = (data ?? {}) as {
    units?: UnitRecord[];
    count?: number;
    page?: number;
    page_size?: number;
    total_pages?: number;
  };

  return {
    units: (payload.units ?? []).map((unit) => ({
      ...unit,
      product_count: Number(unit.product_count ?? 0),
    })),
    count: Number(payload.count ?? 0),
    page: Number(payload.page ?? page),
    pageSize: Number(payload.page_size ?? pageSize),
    totalPages: Math.max(1, Number(payload.total_pages ?? 1)),
  };
}

export async function getUnitStats(): Promise<UnitStats> {
  await requireUnitPermission("view");

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("billnivo_unit_stats");

  if (error) {
    throw new Error("Unable to load unit statistics.");
  }

  const payload = (data ?? {}) as {
    total_units?: number;
    active_units?: number;
    inactive_units?: number;
    products_using_units?: number;
  };

  return {
    totalUnits: Number(payload.total_units ?? 0),
    activeUnits: Number(payload.active_units ?? 0),
    inactiveUnits: Number(payload.inactive_units ?? 0),
    productsUsingUnits: Number(payload.products_using_units ?? 0),
  };
}

export async function getUnitById(id: string): Promise<UnitRecord | null> {
  const { shopId } = await requireUnitPermission("view");
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("units")
    .select("id,shop_id,name,short_name,description,is_active,created_at,updated_at")
    .eq("id", id)
    .eq("shop_id", shopId)
    .maybeSingle();

  if (error) throw new Error("Unable to load unit.");
  if (!data) return null;

  const { count, error: countError } = await supabase
    .from("products")
    .select("id", { count: "exact", head: true })
    .eq("shop_id", shopId)
    .eq("unit_id", id);

  if (countError) throw new Error("Unable to load unit product count.");

  return {
    ...(data as Omit<UnitRecord, "product_count">),
    product_count: count ?? 0,
  };
}

export async function getUnitPagePermissions() {
  const context = await getUnitAccessContext();
  return context.permissions;
}
```

==================================================
NEW FILE: src/services/units/mutations.ts
==================================================

File: src/services/units/mutations.ts

```ts
"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireUnitPermission } from "@/services/units/auth";
import { unitFormDataToValues, validateUnit } from "@/validations/unit";
import type { UnitActionResult } from "@/types/unit";

function friendlyError(error: unknown) {
  const value = error as { code?: string; message?: string };
  const message = value?.message?.toLowerCase() ?? "";

  if (value?.code === "23505" || message.includes("duplicate")) {
    if (message.includes("short") || message.includes("symbol")) {
      return "Unit symbol / short name already exists.";
    }
    return "Unit name already exists.";
  }

  if (value?.code === "42501" || message.includes("permission")) {
    return "You do not have permission to perform this action.";
  }

  if (message.includes("not found")) return "Unit could not be found.";

  return "Unable to save unit. Please try again.";
}

async function saveUnit(
  id: string | null,
  formData: FormData,
): Promise<UnitActionResult> {
  try {
    const context = await requireUnitPermission(id ? "update" : "create");
    const values = unitFormDataToValues(formData);
    const validation = validateUnit(values);

    if (!validation.data) {
      return {
        ok: false,
        message: "Please correct the highlighted fields.",
        fieldErrors: validation.errors,
      };
    }

    const supabase = await createClient();

    const payload = {
      name: validation.data.name,
      short_name: validation.data.shortName,
      description: validation.data.description || null,
      is_active: validation.data.isActive,
      updated_at: new Date().toISOString(),
    };

    let unitId = id;

    if (id) {
      const { data, error } = await supabase
        .from("units")
        .update(payload)
        .eq("id", id)
        .eq("shop_id", context.shopId)
        .select("id")
        .maybeSingle();

      if (error) return { ok: false, message: friendlyError(error) };
      if (!data) return { ok: false, message: "Unit could not be found." };
    } else {
      const { data, error } = await supabase
        .from("units")
        .insert({
          shop_id: context.shopId,
          ...payload,
        })
        .select("id")
        .single();

      if (error) return { ok: false, message: friendlyError(error) };
      unitId = data.id;
    }

    revalidatePath("/units");
    revalidatePath("/products");
    revalidatePath("/inventory");

    if (unitId) {
      revalidatePath(`/units/${unitId}`);
      revalidatePath(`/units/${unitId}/edit`);
    }

    return {
      ok: true,
      id: unitId ?? undefined,
      message: id ? "Unit updated successfully" : "Unit added successfully",
    };
  } catch (error) {
    return { ok: false, message: friendlyError(error) };
  }
}

export async function createUnitAction(formData: FormData) {
  return saveUnit(null, formData);
}

export async function updateUnitAction(id: string, formData: FormData) {
  return saveUnit(id, formData);
}

export async function setUnitActiveAction(
  id: string,
  active: boolean,
): Promise<UnitActionResult> {
  try {
    const { shopId } = await requireUnitPermission("update");
    const supabase = await createClient();

    const { data, error } = await supabase
      .from("units")
      .update({
        is_active: active,
        updated_at: new Date().toISOString(),
      })
      .eq("id", id)
      .eq("shop_id", shopId)
      .select("id")
      .maybeSingle();

    if (error) {
      return {
        ok: false,
        message: "Unable to update unit status. Please try again.",
      };
    }

    if (!data) return { ok: false, message: "Unit could not be found." };

    revalidatePath("/units");
    revalidatePath(`/units/${id}`);
    revalidatePath("/products");

    return {
      ok: true,
      message: active
        ? "Unit activated successfully"
        : "Unit deactivated successfully",
    };
  } catch (error) {
    return { ok: false, message: friendlyError(error) };
  }
}

export async function deleteUnitAction(id: string): Promise<UnitActionResult> {
  try {
    await requireUnitPermission("delete");
    const supabase = await createClient();

    const { data, error } = await supabase.rpc("billnivo_delete_or_archive_unit", {
      p_unit_id: id,
    });

    if (error) return { ok: false, message: friendlyError(error) };

    const result = (data ?? {}) as { action?: "deleted" | "archived" };

    revalidatePath("/units");
    revalidatePath("/products");
    revalidatePath("/inventory");

    return {
      ok: true,
      message:
        result.action === "deleted"
          ? "Unit deleted successfully"
          : "Unit is used by products and was archived instead.",
    };
  } catch (error) {
    return { ok: false, message: friendlyError(error) };
  }
}
```

==================================================
NEW FILE: src/components/units/unit-ui.tsx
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
        "h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs outline-none transition placeholder:text-slate-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/10 dark:border-slate-700 dark:bg-slate-950/50 dark:text-slate-100",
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
        "h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/10 dark:border-slate-700 dark:bg-slate-950/50 dark:text-slate-100",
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
        "min-h-28 w-full resize-y rounded-lg border border-slate-200 bg-white p-3 text-xs outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/10 dark:border-slate-700 dark:bg-slate-950/50 dark:text-slate-100",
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
NEW FILE: src/components/units/unit-filters.tsx
==================================================

File: src/components/units/unit-filters.tsx

```tsx
"use client";

import { RotateCcw, Search } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { UnitButton, UnitSelect } from "@/components/units/unit-ui";

export function UnitFilters() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [query, setQuery] = useState(params.get("query") ?? "");

  useEffect(() => {
    const timeout = window.setTimeout(() => {
      const next = new URLSearchParams(params.toString());

      if (query.trim()) next.set("query", query.trim());
      else next.delete("query");

      next.delete("page");
      router.replace(`${pathname}?${next.toString()}`);
    }, 350);

    return () => window.clearTimeout(timeout);
  }, [query, pathname, router, params]);

  function setParam(key: string, value: string) {
    const next = new URLSearchParams(params.toString());

    if (!value || value === "all" || value === "newest") next.delete(key);
    else next.set(key, value);

    next.delete("page");
    router.replace(`${pathname}?${next.toString()}`);
  }

  function reset() {
    setQuery("");
    router.replace(pathname);
  }

  return (
    <div className="grid gap-2 md:grid-cols-[minmax(220px,1fr)_160px_170px_auto]">
      <div className="relative">
        <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search unit name or symbol..."
          className="h-10 w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 text-xs outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/10 dark:border-slate-700 dark:bg-slate-950/50"
        />
      </div>

      <UnitSelect
        value={params.get("status") ?? "all"}
        onChange={(event) => setParam("status", event.target.value)}
      >
        <option value="all">All Status</option>
        <option value="active">Active</option>
        <option value="inactive">Inactive</option>
      </UnitSelect>

      <UnitSelect
        value={params.get("sort") ?? "newest"}
        onChange={(event) => setParam("sort", event.target.value)}
      >
        <option value="newest">Newest First</option>
        <option value="oldest">Oldest First</option>
        <option value="name_asc">Name A-Z</option>
        <option value="name_desc">Name Z-A</option>
        <option value="products_desc">Most Products</option>
        <option value="products_asc">Fewest Products</option>
      </UnitSelect>

      <UnitButton type="button" variant="secondary" onClick={reset}>
        <RotateCcw className="size-3.5" />
        Reset
      </UnitButton>
    </div>
  );
}
```

==================================================
NEW FILE: src/components/units/unit-pagination.tsx
==================================================

File: src/components/units/unit-pagination.tsx

```tsx
import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";

function pageHref(
  searchParams: Record<string, string | undefined>,
  page: number,
) {
  const params = new URLSearchParams();

  Object.entries(searchParams).forEach(([key, value]) => {
    if (value && key !== "page") params.set(key, value);
  });

  params.set("page", String(page));
  return `?${params.toString()}`;
}

export function UnitPagination({
  page,
  pageSize,
  total,
  totalPages,
  searchParams,
}: {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
  searchParams: Record<string, string | undefined>;
}) {
  const start = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const end = Math.min(total, page * pageSize);

  return (
    <div className="flex flex-col gap-3 border-t border-slate-200 px-4 py-3 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800">
      <p className="text-[10px] text-slate-400">
        Showing {start} to {end} of {total} units
      </p>

      <div className="flex items-center gap-1">
        <Link
          href={page <= 1 ? "#" : pageHref(searchParams, page - 1)}
          aria-disabled={page <= 1}
          className="grid size-8 place-items-center rounded-md border border-slate-200 text-slate-500 aria-disabled:pointer-events-none aria-disabled:opacity-40 dark:border-slate-700"
        >
          <ChevronLeft className="size-3.5" />
        </Link>

        <span className="grid size-8 place-items-center rounded-md bg-gradient-to-r from-indigo-600 to-violet-600 text-[10px] font-semibold text-white">
          {page}
        </span>

        <Link
          href={page >= totalPages ? "#" : pageHref(searchParams, page + 1)}
          aria-disabled={page >= totalPages}
          className="grid size-8 place-items-center rounded-md border border-slate-200 text-slate-500 aria-disabled:pointer-events-none aria-disabled:opacity-40 dark:border-slate-700"
        >
          <ChevronRight className="size-3.5" />
        </Link>
      </div>
    </div>
  );
}
```

==================================================
NEW FILE: src/components/units/unit-actions.tsx
==================================================

File: src/components/units/unit-actions.tsx

```tsx
"use client";

import {
  Archive,
  Eye,
  MoreVertical,
  Pencil,
  Power,
  PowerOff,
  Trash2,
  X,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { InlineMessage, UnitButton } from "@/components/units/unit-ui";
import {
  deleteUnitAction,
  setUnitActiveAction,
} from "@/services/units/mutations";
import type { UnitPermissions, UnitRecord } from "@/types/unit";

type Mode = "activate" | "deactivate" | "delete" | null;

export function UnitActions({
  unit,
  permissions,
  compact = false,
}: {
  unit: UnitRecord;
  permissions: UnitPermissions;
  compact?: boolean;
}) {
  const router = useRouter();
  const ref = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<Mode>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{
    tone: "success" | "error";
    title: string;
  } | null>(null);

  useEffect(() => {
    const close = (event: MouseEvent) => {
      if (ref.current && !ref.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };

    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  async function confirm() {
    if (!mode) return;

    setBusy(true);

    try {
      const result =
        mode === "delete"
          ? await deleteUnitAction(unit.id)
          : await setUnitActiveAction(unit.id, mode === "activate");

      setMessage({
        tone: result.ok ? "success" : "error",
        title: result.message,
      });

      if (result.ok) {
        setMode(null);
        setOpen(false);
        router.refresh();
      }
    } finally {
      setBusy(false);
    }
  }

  const buttons = compact ? (
    <div className="flex flex-wrap gap-2">
      {permissions.canUpdate && (
        <Link
          href={`/units/${unit.id}/edit`}
          className="inline-flex h-9 items-center gap-2 rounded-lg bg-gradient-to-r from-indigo-600 to-violet-600 px-3 text-xs font-semibold text-white"
        >
          <Pencil className="size-3.5" />
          Edit Unit
        </Link>
      )}

      <Link
        href={`/products?unit=${unit.id}`}
        className="inline-flex h-9 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
      >
        <Eye className="size-3.5" />
        View Products
      </Link>

      {permissions.canUpdate && (
        <UnitButton
          variant={unit.is_active ? "danger" : "secondary"}
          onClick={() => setMode(unit.is_active ? "deactivate" : "activate")}
        >
          {unit.is_active ? <PowerOff className="size-3.5" /> : <Power className="size-3.5" />}
          {unit.is_active ? "Deactivate Unit" : "Activate Unit"}
        </UnitButton>
      )}
    </div>
  ) : (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        className="grid size-8 place-items-center rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
      >
        <MoreVertical className="size-4" />
      </button>

      {open && (
        <div className="absolute right-0 top-9 z-30 w-44 overflow-hidden rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl dark:border-slate-700 dark:bg-[#0d2030]">
          <Link
            href={`/units/${unit.id}`}
            className="flex items-center gap-2 rounded-lg px-3 py-2 text-[11px] hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <Eye className="size-3.5" />
            View
          </Link>

          {permissions.canUpdate && (
            <Link
              href={`/units/${unit.id}/edit`}
              className="flex items-center gap-2 rounded-lg px-3 py-2 text-[11px] hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <Pencil className="size-3.5" />
              Edit
            </Link>
          )}

          {permissions.canUpdate && (
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                setMode(unit.is_active ? "deactivate" : "activate");
              }}
              className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-[11px] hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              {unit.is_active ? <PowerOff className="size-3.5" /> : <Power className="size-3.5" />}
              {unit.is_active ? "Deactivate" : "Activate"}
            </button>
          )}

          {permissions.canDelete && (
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                setMode("delete");
              }}
              className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-[11px] text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-500/10"
            >
              <Archive className="size-3.5" />
              Delete / Archive
            </button>
          )}
        </div>
      )}
    </div>
  );

  return (
    <>
      {buttons}

      {mode && (
        <>
          <button
            type="button"
            onClick={() => !busy && setMode(null)}
            className="fixed inset-0 z-[70] bg-slate-950/40 backdrop-blur-[1px]"
          />

          <div className="fixed left-1/2 top-1/2 z-[75] w-[min(420px,calc(100vw-2rem))] -translate-x-1/2 -translate-y-1/2 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-700 dark:bg-[#0d2030]">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="text-sm font-semibold">
                  {mode === "delete"
                    ? "Delete Unit?"
                    : mode === "deactivate"
                      ? "Deactivate Unit?"
                      : "Activate Unit?"}
                </h2>

                <p className="mt-2 text-xs leading-5 text-slate-500 dark:text-slate-400">
                  {mode === "delete"
                    ? unit.product_count > 0
                      ? `This unit is currently used by ${unit.product_count} product${unit.product_count === 1 ? "" : "s"}. It will be archived instead of deleted to protect existing records.`
                      : "Are you sure you want to delete this unit? This action cannot be undone."
                    : mode === "deactivate"
                      ? "This unit will no longer be available for new product selection."
                      : "This unit will become active and available in Product Management."}
                </p>
              </div>

              <button
                type="button"
                disabled={busy}
                onClick={() => setMode(null)}
                className="grid size-8 place-items-center rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="size-4" />
              </button>
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <UnitButton
                variant="secondary"
                disabled={busy}
                onClick={() => setMode(null)}
              >
                Cancel
              </UnitButton>

              <UnitButton
                variant={mode === "activate" ? "primary" : "danger"}
                loading={busy}
                onClick={() => void confirm()}
              >
                {mode === "delete"
                  ? unit.product_count > 0
                    ? "Archive Unit"
                    : "Delete Unit"
                  : mode === "deactivate"
                    ? "Deactivate"
                    : "Activate"}
              </UnitButton>
            </div>
          </div>
        </>
      )}

      {message && (
        <div className="fixed bottom-5 right-5 z-[90] w-[min(360px,calc(100vw-2rem))]">
          <InlineMessage
            tone={message.tone}
            title={message.title}
            onClose={() => setMessage(null)}
          />
        </div>
      )}
    </>
  );
}
```

==================================================
NEW FILE: src/components/units/unit-form.tsx
==================================================

File: src/components/units/unit-form.tsx

```tsx
"use client";

import { Save, X } from "lucide-react";
import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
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

          <label className="flex items-center justify-between gap-4 rounded-xl border border-slate-200 p-4 dark:border-slate-700">
            <div>
              <p className="text-xs font-semibold">Active Status</p>
              <p className="mt-1 text-[10px] text-slate-400">
                Unit will be active and visible in Product Management.
              </p>
            </div>

            <span className="relative inline-flex">
              <input
                type="checkbox"
                name="is_active"
                defaultChecked={unit ? unit.is_active : true}
                className="peer sr-only"
              />
              <span className="h-6 w-11 rounded-full bg-slate-200 transition peer-checked:bg-indigo-600 dark:bg-slate-700" />
              <span className="absolute left-1 top-1 size-4 rounded-full bg-white shadow transition peer-checked:translate-x-5" />
            </span>
          </label>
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
NEW FILE: src/components/units/unit-table.tsx
==================================================

File: src/components/units/unit-table.tsx

```tsx
import Link from "next/link";
import { Box } from "lucide-react";
import { UnitActions } from "@/components/units/unit-actions";
import {
  UnitIcon,
  UnitStatusBadge,
} from "@/components/units/unit-ui";
import type { UnitPermissions, UnitRecord } from "@/types/unit";

function dateLabel(value: string) {
  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(new Date(value));
}

export function UnitTable({
  units,
  permissions,
}: {
  units: UnitRecord[];
  permissions: UnitPermissions;
}) {
  if (!units.length) {
    return (
      <div className="grid min-h-72 place-items-center p-6 text-center">
        <div>
          <div className="mx-auto grid size-16 place-items-center rounded-2xl bg-indigo-50 text-indigo-600 dark:bg-indigo-500/10 dark:text-violet-300">
            <Box className="size-7" />
          </div>

          <h3 className="mt-4 text-sm font-semibold">No units found</h3>
          <p className="mt-1 max-w-xs text-[11px] leading-5 text-slate-400">
            Create measurement units to use with your products.
          </p>

          {permissions.canCreate && (
            <Link
              href="/units/add"
              className="mt-4 inline-flex h-9 items-center rounded-lg bg-gradient-to-r from-indigo-600 to-violet-600 px-4 text-xs font-semibold text-white"
            >
              + Add Unit
            </Link>
          )}
        </div>
      </div>
    );
  }

  return (
    <>
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full min-w-[820px]">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50/70 text-left dark:border-slate-800 dark:bg-slate-900/30">
              {["Unit Name", "Symbol", "Description", "Products", "Status", "Created Date", "Actions"].map(
                (label) => (
                  <th
                    key={label}
                    className="px-4 py-3 text-[10px] font-semibold text-slate-500"
                  >
                    {label}
                  </th>
                ),
              )}
            </tr>
          </thead>

          <tbody>
            {units.map((unit) => (
              <tr
                key={unit.id}
                className="border-b border-slate-100 transition last:border-0 hover:bg-slate-50/60 dark:border-slate-800/80 dark:hover:bg-slate-900/30"
              >
                <td className="px-4 py-3">
                  <Link
                    href={`/units/${unit.id}`}
                    className="flex items-center gap-3"
                  >
                    <UnitIcon shortName={unit.short_name} />
                    <span className="text-[11px] font-semibold">{unit.name}</span>
                  </Link>
                </td>

                <td className="px-4 py-3 text-[10px] font-medium text-slate-500">
                  {unit.short_name}
                </td>

                <td className="max-w-60 px-4 py-3">
                  <p className="line-clamp-2 text-[10px] leading-4 text-slate-500">
                    {unit.description || "No description"}
                  </p>
                </td>

                <td className="px-4 py-3">
                  <Link
                    href={`/products?unit=${unit.id}`}
                    className="text-[10px] font-semibold text-indigo-600 hover:underline dark:text-violet-300"
                  >
                    {unit.product_count} Products
                  </Link>
                </td>

                <td className="px-4 py-3">
                  <UnitStatusBadge active={unit.is_active} />
                </td>

                <td className="px-4 py-3 text-[10px] text-slate-500">
                  {dateLabel(unit.created_at)}
                </td>

                <td className="px-4 py-3">
                  <UnitActions unit={unit} permissions={permissions} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="grid gap-3 p-3 md:hidden">
        {units.map((unit) => (
          <article
            key={unit.id}
            className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm dark:border-slate-800 dark:bg-[#0b1d2b]"
          >
            <div className="flex items-start gap-3">
              <UnitIcon shortName={unit.short_name} />

              <div className="min-w-0 flex-1">
                <Link
                  href={`/units/${unit.id}`}
                  className="block truncate text-xs font-semibold"
                >
                  {unit.name}
                </Link>

                <p className="mt-0.5 text-[9px] text-slate-400">
                  {unit.short_name} · {unit.product_count} Products
                </p>

                <div className="mt-2">
                  <UnitStatusBadge active={unit.is_active} />
                </div>
              </div>

              <UnitActions unit={unit} permissions={permissions} />
            </div>

            {unit.description && (
              <p className="mt-3 line-clamp-2 border-t border-slate-100 pt-3 text-[10px] leading-4 text-slate-500 dark:border-slate-800">
                {unit.description}
              </p>
            )}
          </article>
        ))}
      </div>
    </>
  );
}
```

==================================================
NEW FILE: src/app/units/page.tsx
==================================================

File: src/app/units/page.tsx

```tsx
import Link from "next/link";
import {
  Box,
  CircleCheckBig,
  CircleOff,
  PackageCheck,
  Plus,
} from "lucide-react";
import { UnitFilters } from "@/components/units/unit-filters";
import { UnitPagination } from "@/components/units/unit-pagination";
import { UnitTable } from "@/components/units/unit-table";
import { UnitCard } from "@/components/units/unit-ui";
import {
  getUnitList,
  getUnitPagePermissions,
  getUnitStats,
} from "@/services/units/queries";
import type { UnitSort, UnitStatusFilter } from "@/types/unit";

interface PageProps {
  searchParams: Promise<{
    query?: string;
    status?: string;
    sort?: string;
    page?: string;
    pageSize?: string;
  }>;
}

export default async function UnitsPage({ searchParams }: PageProps) {
  const params = await searchParams;

  const page = Math.max(1, Number(params.page ?? 1) || 1);
  const pageSize = [10, 20, 50].includes(Number(params.pageSize))
    ? Number(params.pageSize)
    : 10;

  const status = (
    ["active", "inactive"].includes(params.status ?? "")
      ? params.status
      : "all"
  ) as UnitStatusFilter;

  const sort = (
    ["oldest", "name_asc", "name_desc", "products_desc", "products_asc"].includes(
      params.sort ?? "",
    )
      ? params.sort
      : "newest"
  ) as UnitSort;

  const [result, stats, permissions] = await Promise.all([
    getUnitList({
      query: params.query,
      status,
      sort,
      page,
      pageSize,
    }),
    getUnitStats(),
    getUnitPagePermissions(),
  ]);

  const activePercent =
    stats.totalUnits > 0
      ? Math.round((stats.activeUnits / stats.totalUnits) * 100)
      : 0;

  return (
    <div className="min-w-0 p-4 sm:p-5">
      <div className="mx-auto max-w-[1440px] space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <p className="text-[10px] text-slate-400">Home › Inventory › Units</p>
            <h1 className="mt-1 text-lg font-bold tracking-tight sm:text-xl">
              Unit Management
            </h1>
            <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
              Manage measurement and selling units for your products.
            </p>
          </div>

          {permissions.canCreate && (
            <Link
              href="/units/add"
              className="inline-flex h-9 items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-indigo-600 to-violet-600 px-4 text-xs font-semibold text-white shadow-sm"
            >
              <Plus className="size-4" />
              Add Unit
            </Link>
          )}
        </div>

        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard label="Total Units" value={stats.totalUnits} note="All units" icon={Box} tone="indigo" />
          <StatCard
            label="Active Units"
            value={stats.activeUnits}
            note={`${activePercent}% of total`}
            icon={CircleCheckBig}
            tone="emerald"
          />
          <StatCard
            label="Inactive Units"
            value={stats.inactiveUnits}
            note="Currently hidden"
            icon={CircleOff}
            tone="rose"
          />
          <StatCard
            label="Products Using Units"
            value={stats.productsUsingUnits}
            note="Across all units"
            icon={PackageCheck}
            tone="sky"
          />
        </div>

        <UnitCard>
          <div className="p-3 sm:p-4">
            <UnitFilters />
          </div>

          <UnitTable units={result.units} permissions={permissions} />

          <UnitPagination
            page={result.page}
            pageSize={result.pageSize}
            total={result.count}
            totalPages={result.totalPages}
            searchParams={{
              query: params.query,
              status: params.status,
              sort: params.sort,
              pageSize: params.pageSize,
            }}
          />
        </UnitCard>
      </div>
    </div>
  );
}

function StatCard({
  label,
  value,
  note,
  icon: Icon,
  tone,
}: {
  label: string;
  value: number;
  note: string;
  icon: typeof Box;
  tone: "indigo" | "emerald" | "rose" | "sky";
}) {
  const styles = {
    indigo: "bg-indigo-50 text-indigo-600 dark:bg-indigo-500/10 dark:text-violet-300",
    emerald: "bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-300",
    rose: "bg-rose-50 text-rose-600 dark:bg-rose-500/10 dark:text-rose-300",
    sky: "bg-sky-50 text-sky-600 dark:bg-sky-500/10 dark:text-sky-300",
  };

  return (
    <UnitCard className="p-4">
      <div className="flex items-center gap-3">
        <div className={`grid size-10 shrink-0 place-items-center rounded-xl ${styles[tone]}`}>
          <Icon className="size-4.5" />
        </div>

        <div>
          <p className="text-[10px] text-slate-400">{label}</p>
          <p className="mt-0.5 text-lg font-bold">{value.toLocaleString("en-IN")}</p>
          <p className="text-[9px] text-slate-400">{note}</p>
        </div>
      </div>
    </UnitCard>
  );
}
```

==================================================
NEW FILE: src/app/units/add/page.tsx
==================================================

File: src/app/units/add/page.tsx

```tsx
import { UnitForm } from "@/components/units/unit-form";
import { createUnitAction } from "@/services/units/mutations";
import { requireUnitPermission } from "@/services/units/auth";

export default async function AddUnitPage() {
  await requireUnitPermission("create");

  return <UnitForm mode="add" action={createUnitAction} />;
}
```

==================================================
NEW FILE: src/app/units/[id]/edit/page.tsx
==================================================

File: src/app/units/[id]/edit/page.tsx

```tsx
import { notFound } from "next/navigation";
import { UnitForm } from "@/components/units/unit-form";
import { updateUnitAction } from "@/services/units/mutations";
import { getUnitById } from "@/services/units/queries";
import { requireUnitPermission } from "@/services/units/auth";

export default async function EditUnitPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireUnitPermission("update");

  const { id } = await params;
  const unit = await getUnitById(id);

  if (!unit) notFound();

  return (
    <UnitForm
      mode="edit"
      unit={unit}
      action={updateUnitAction.bind(null, id)}
    />
  );
}
```

==================================================
NEW FILE: src/app/units/[id]/page.tsx
==================================================

File: src/app/units/[id]/page.tsx

```tsx
import Link from "next/link";
import { ArrowLeft, CalendarDays, Package, Ruler } from "lucide-react";
import { notFound } from "next/navigation";
import { UnitActions } from "@/components/units/unit-actions";
import {
  UnitCard,
  UnitIcon,
  UnitStatusBadge,
} from "@/components/units/unit-ui";
import {
  getUnitById,
  getUnitPagePermissions,
} from "@/services/units/queries";

function dateTime(value: string | null) {
  if (!value) return "—";

  return new Intl.DateTimeFormat("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

export default async function UnitDetailsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  const [unit, permissions] = await Promise.all([
    getUnitById(id),
    getUnitPagePermissions(),
  ]);

  if (!unit) notFound();

  return (
    <div className="p-4 sm:p-5">
      <div className="mx-auto max-w-6xl space-y-4">
        <Link
          href="/units"
          className="inline-flex items-center gap-2 text-[11px] font-medium text-slate-500 hover:text-indigo-600"
        >
          <ArrowLeft className="size-3.5" />
          Back to Units
        </Link>

        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="flex items-center gap-4">
            <UnitIcon shortName={unit.short_name} large />

            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl font-bold">
                  {unit.name} ({unit.short_name})
                </h1>
                <UnitStatusBadge active={unit.is_active} />
              </div>

              <p className="mt-1 text-[11px] text-slate-400">
                Unit details and product usage information.
              </p>
            </div>
          </div>

          <UnitActions unit={unit} permissions={permissions} compact />
        </div>

        <UnitCard className="overflow-hidden">
          <div className="grid gap-px bg-slate-200 sm:grid-cols-2 lg:grid-cols-4 dark:bg-slate-800">
            <Detail icon={Ruler} label="Unit Symbol" value={unit.short_name} />
            <Detail
              icon={Package}
              label="Products"
              value={`${unit.product_count.toLocaleString("en-IN")} Products`}
              href={`/products?unit=${unit.id}`}
            />
            <Detail icon={CalendarDays} label="Created" value={dateTime(unit.created_at)} />
            <Detail icon={CalendarDays} label="Updated" value={dateTime(unit.updated_at)} />
          </div>
        </UnitCard>

        <UnitCard className="p-5">
          <h2 className="text-sm font-semibold">Description</h2>
          <p className="mt-3 whitespace-pre-wrap text-xs leading-6 text-slate-500 dark:text-slate-400">
            {unit.description || "No description has been added for this unit."}
          </p>
        </UnitCard>
      </div>
    </div>
  );
}

function Detail({
  icon: Icon,
  label,
  value,
  href,
}: {
  icon: typeof Ruler;
  label: string;
  value: string;
  href?: string;
}) {
  const content = (
    <div className="h-full bg-white p-4 dark:bg-[#0b1d2b]">
      <div className="flex items-center gap-2 text-slate-400">
        <Icon className="size-3.5" />
        <span className="text-[9px] uppercase tracking-wide">{label}</span>
      </div>
      <p className="mt-2 text-[11px] font-semibold">{value}</p>
    </div>
  );

  return href ? <Link href={href}>{content}</Link> : content;
}
```

==================================================
NEW FILE: src/app/units/loading.tsx
==================================================

File: src/app/units/loading.tsx

```tsx
export default function Loading() {
  return (
    <div className="p-4 sm:p-5">
      <div className="mx-auto max-w-[1440px] animate-pulse space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <div className="h-6 w-44 rounded bg-slate-200 dark:bg-slate-800" />
            <div className="mt-2 h-3 w-72 max-w-[70vw] rounded bg-slate-100 dark:bg-slate-800/70" />
          </div>
          <div className="h-9 w-28 rounded-lg bg-slate-200 dark:bg-slate-800" />
        </div>

        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, index) => (
            <div
              key={index}
              className="h-24 rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#0b1d2b]"
            />
          ))}
        </div>

        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#0b1d2b]">
          {Array.from({ length: 8 }).map((_, index) => (
            <div
              key={index}
              className="flex h-16 items-center gap-4 border-b border-slate-100 px-4 last:border-0 dark:border-slate-800"
            >
              <div className="size-9 rounded-lg bg-slate-100 dark:bg-slate-800" />
              <div className="h-3 w-32 rounded bg-slate-100 dark:bg-slate-800" />
              <div className="ml-auto h-3 w-20 rounded bg-slate-100 dark:bg-slate-800" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
```

==================================================
NEW FILE: src/app/units/error.tsx
==================================================

File: src/app/units/error.tsx

```tsx
"use client";

import { CircleAlert, RotateCcw } from "lucide-react";

export default function UnitError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const permission = error.message.toLowerCase().includes("permission");

  return (
    <div className="grid min-h-[calc(100vh-3.5rem)] place-items-center p-5">
      <section className="relative w-full max-w-lg overflow-hidden rounded-2xl border border-slate-200 bg-white p-7 text-center shadow-xl shadow-slate-900/5 dark:border-slate-800 dark:bg-[#0d2030]">
        <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-indigo-500 via-violet-500 to-fuchsia-500" />

        <div className="mx-auto grid size-14 place-items-center rounded-2xl bg-rose-50 text-rose-600 dark:bg-rose-500/10 dark:text-rose-300">
          <CircleAlert className="size-6" />
        </div>

        <h1 className="mt-5 text-lg font-bold">
          {permission ? "Unit Management access unavailable" : "Unable to load Unit Management"}
        </h1>

        <p className="mx-auto mt-2 max-w-md text-xs leading-6 text-slate-500 dark:text-slate-400">
          {permission
            ? "Your account does not currently have Product Management permission for Units."
            : "We could not load your units right now. Your data is safe. Please retry."}
        </p>

        {!permission && (
          <button
            type="button"
            onClick={reset}
            className="mt-5 inline-flex h-10 items-center gap-2 rounded-lg bg-gradient-to-r from-indigo-600 to-violet-600 px-4 text-xs font-semibold text-white"
          >
            <RotateCcw className="size-4" />
            Retry
          </button>
        )}
      </section>
    </div>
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
          mobileOpen ? "translate-x-0" : "-translate-x-full",
        )}
      >
        <div className="flex h-14 items-center justify-between px-5">
          <Link href="/">
            <BillnivoLogo />
          </Link>

          <button className="lg:hidden" onClick={onClose} aria-label="Close sidebar">
            <X className="size-4" />
          </button>
        </div>

        <nav className="flex-1 space-y-0.5 overflow-y-auto px-2 py-3">
          {navigation.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href || pathname.startsWith(`${item.href}/`);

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
              <p className="text-[10px] font-semibold">Need Help?</p>
              <p className="text-[9px] text-slate-400">We&apos;re here for you</p>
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
NEW FILE: supabase/migrations/20260814_unit_management.sql
==================================================

File: supabase/migrations/20260814_unit_management.sql

```sql
-- ============================================================
-- BILLNIVO - UNIT MANAGEMENT
-- Existing table: public.units
-- Existing symbol field confirmed by project: short_name
-- Permission key intentionally reused: products
-- ============================================================

create extension if not exists pg_trgm;

-- UI-required fields not evidenced in the inspected source.
alter table public.units
  add column if not exists description text,
  add column if not exists updated_at timestamptz not null default now();

create index if not exists units_shop_created_idx
  on public.units(shop_id, created_at desc);

create index if not exists units_shop_name_trgm_idx
  on public.units using gin(name gin_trgm_ops);

create unique index if not exists units_shop_name_unique_ci
  on public.units(shop_id, lower(btrim(name)));

create unique index if not exists units_shop_short_name_unique_ci
  on public.units(shop_id, lower(btrim(short_name)));

-- ------------------------------------------------------------
-- Existing permission model: Unit Management belongs to Products.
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
    left join public.shop_user_permissions sup
      on sup.shop_user_id = su.id
     and sup.permission_key = 'products'
    where su.user_id = auth.uid()
      and su.shop_id = p_shop_id
      and su.is_active = true
      and su.deleted_at is null
      and (
        su.role in ('owner','admin')
        or (
          coalesce(sup.enabled,false) = true
          and case lower(p_action)
            when 'view' then coalesce(sup.can_view,false)
            when 'create' then coalesce(sup.can_create,false)
            when 'update' then coalesce(sup.can_update,false)
            when 'delete' then coalesce(sup.can_delete,false)
            else false
          end
        )
      )
  );
$$;

revoke all on function public.billnivo_can_unit_action(uuid,text) from public;
grant execute on function public.billnivo_can_unit_action(uuid,text) to authenticated;

alter table public.units enable row level security;

drop policy if exists units_select_shop_members on public.units;
drop policy if exists units_insert_managers on public.units;
drop policy if exists units_update_managers on public.units;
drop policy if exists units_delete_managers on public.units;

drop policy if exists units_select_billnivo on public.units;
create policy units_select_billnivo
on public.units
for select
to authenticated
using (
  public.billnivo_can_unit_action(shop_id, 'view')
);

drop policy if exists units_insert_billnivo on public.units;
create policy units_insert_billnivo
on public.units
for insert
to authenticated
with check (
  public.billnivo_can_unit_action(shop_id, 'create')
);

drop policy if exists units_update_billnivo on public.units;
create policy units_update_billnivo
on public.units
for update
to authenticated
using (
  public.billnivo_can_unit_action(shop_id, 'update')
)
with check (
  public.billnivo_can_unit_action(shop_id, 'update')
);

drop policy if exists units_delete_billnivo on public.units;
create policy units_delete_billnivo
on public.units
for delete
to authenticated
using (
  public.billnivo_can_unit_action(shop_id, 'delete')
);

-- ------------------------------------------------------------
-- Database-side Unit List.
-- ------------------------------------------------------------
create or replace function public.billnivo_unit_list(
  p_query text default null,
  p_status text default 'all',
  p_sort text default 'newest',
  p_page integer default 1,
  p_page_size integer default 10
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user uuid := auth.uid();
  v_shop uuid;
  v_page integer := greatest(coalesce(p_page,1),1);
  v_page_size integer := least(greatest(coalesce(p_page_size,10),5),100);
  v_count bigint := 0;
  v_rows jsonb := '[]'::jsonb;
begin
  if v_user is null then
    raise exception 'Authentication required';
  end if;

  select su.shop_id
  into v_shop
  from public.shop_users su
  left join public.shop_user_permissions sup
    on sup.shop_user_id = su.id
   and sup.permission_key = 'products'
  where su.user_id = v_user
    and su.is_active = true
    and su.deleted_at is null
    and (
      su.role in ('owner','admin')
      or (
        coalesce(sup.enabled,false) = true
        and coalesce(sup.can_view,false) = true
      )
    )
  order by su.created_at
  limit 1;

  if v_shop is null then
    raise exception 'Permission denied';
  end if;

  with filtered as (
    select
      u.id,
      u.shop_id,
      u.name,
      u.short_name,
      u.description,
      u.is_active,
      u.created_at,
      u.updated_at,
      (
        select count(*)::bigint
        from public.products p
        where p.shop_id = u.shop_id
          and p.unit_id = u.id
      ) as product_count
    from public.units u
    where u.shop_id = v_shop
      and (
        p_query is null
        or btrim(p_query) = ''
        or u.name ilike '%' || p_query || '%'
        or u.short_name ilike '%' || p_query || '%'
      )
      and (
        coalesce(p_status,'all') = 'all'
        or (p_status = 'active' and u.is_active = true)
        or (p_status = 'inactive' and u.is_active = false)
      )
  ),
  counted as (
    select count(*)::bigint as total
    from filtered
  ),
  paged as (
    select *
    from filtered
    order by
      case when p_sort = 'name_asc' then lower(name) end asc,
      case when p_sort = 'name_desc' then lower(name) end desc,
      case when p_sort = 'products_desc' then product_count end desc,
      case when p_sort = 'products_asc' then product_count end asc,
      case when p_sort = 'oldest' then created_at end asc,
      case when coalesce(p_sort,'newest') = 'newest' then created_at end desc,
      created_at desc
    limit v_page_size
    offset ((v_page - 1) * v_page_size)
  )
  select
    coalesce((select total from counted),0),
    coalesce(
      (
        select jsonb_agg(
          jsonb_build_object(
            'id', x.id,
            'shop_id', x.shop_id,
            'name', x.name,
            'short_name', x.short_name,
            'description', x.description,
            'is_active', x.is_active,
            'created_at', x.created_at,
            'updated_at', x.updated_at,
            'product_count', x.product_count
          )
          order by
            case when p_sort = 'name_asc' then lower(x.name) end asc,
            case when p_sort = 'name_desc' then lower(x.name) end desc,
            case when p_sort = 'products_desc' then x.product_count end desc,
            case when p_sort = 'products_asc' then x.product_count end asc,
            case when p_sort = 'oldest' then x.created_at end asc,
            case when coalesce(p_sort,'newest') = 'newest' then x.created_at end desc,
            x.created_at desc
        )
        from paged x
      ),
      '[]'::jsonb
    )
  into v_count, v_rows;

  return jsonb_build_object(
    'units', v_rows,
    'count', v_count,
    'page', v_page,
    'page_size', v_page_size,
    'total_pages', greatest(ceil(v_count::numeric / v_page_size)::integer,1)
  );
end;
$$;

revoke all on function public.billnivo_unit_list(text,text,text,integer,integer) from public;
grant execute on function public.billnivo_unit_list(text,text,text,integer,integer) to authenticated;

-- ------------------------------------------------------------
-- Summary cards.
-- ------------------------------------------------------------
create or replace function public.billnivo_unit_stats()
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user uuid := auth.uid();
  v_shop uuid;
  v_total bigint := 0;
  v_active bigint := 0;
  v_inactive bigint := 0;
  v_products bigint := 0;
begin
  if v_user is null then
    raise exception 'Authentication required';
  end if;

  select su.shop_id
  into v_shop
  from public.shop_users su
  left join public.shop_user_permissions sup
    on sup.shop_user_id = su.id
   and sup.permission_key = 'products'
  where su.user_id = v_user
    and su.is_active = true
    and su.deleted_at is null
    and (
      su.role in ('owner','admin')
      or (
        coalesce(sup.enabled,false) = true
        and coalesce(sup.can_view,false) = true
      )
    )
  order by su.created_at
  limit 1;

  if v_shop is null then
    raise exception 'Permission denied';
  end if;

  select
    count(*)::bigint,
    count(*) filter (where is_active)::bigint,
    count(*) filter (where not is_active)::bigint
  into
    v_total,
    v_active,
    v_inactive
  from public.units
  where shop_id = v_shop;

  select count(*)::bigint
  into v_products
  from public.products
  where shop_id = v_shop
    and unit_id is not null;

  return jsonb_build_object(
    'total_units', coalesce(v_total,0),
    'active_units', coalesce(v_active,0),
    'inactive_units', coalesce(v_inactive,0),
    'products_using_units', coalesce(v_products,0)
  );
end;
$$;

revoke all on function public.billnivo_unit_stats() from public;
grant execute on function public.billnivo_unit_stats() to authenticated;

-- ------------------------------------------------------------
-- Safe delete/archive.
-- ------------------------------------------------------------
create or replace function public.billnivo_delete_or_archive_unit(
  p_unit_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user uuid := auth.uid();
  v_shop uuid;
  v_usage bigint := 0;
begin
  if v_user is null then
    raise exception 'Authentication required';
  end if;

  select su.shop_id
  into v_shop
  from public.shop_users su
  left join public.shop_user_permissions sup
    on sup.shop_user_id = su.id
   and sup.permission_key = 'products'
  where su.user_id = v_user
    and su.is_active = true
    and su.deleted_at is null
    and (
      su.role in ('owner','admin')
      or (
        coalesce(sup.enabled,false) = true
        and coalesce(sup.can_delete,false) = true
      )
    )
  order by su.created_at
  limit 1;

  if v_shop is null then
    raise exception 'Permission denied';
  end if;

  if not exists (
    select 1
    from public.units
    where id = p_unit_id
      and shop_id = v_shop
  ) then
    raise exception 'Unit not found';
  end if;

  select count(*)::bigint
  into v_usage
  from public.products
  where shop_id = v_shop
    and unit_id = p_unit_id;

  if v_usage > 0 then
    update public.units
    set
      is_active = false,
      updated_at = now()
    where id = p_unit_id
      and shop_id = v_shop;

    return jsonb_build_object(
      'action','archived',
      'product_count',v_usage
    );
  end if;

  delete from public.units
  where id = p_unit_id
    and shop_id = v_shop;

  return jsonb_build_object(
    'action','deleted',
    'product_count',0
  );
end;
$$;

revoke all on function public.billnivo_delete_or_archive_unit(uuid) from public;
grant execute on function public.billnivo_delete_or_archive_unit(uuid) to authenticated;

notify pgrst, 'reload schema';
```

## Apply order

1. Run `supabase/migrations/20260814_unit_management.sql` in the same Supabase project used by your Billnivo application.
2. Generate the application files from this Markdown file.
3. Run:

```powershell
npm run build
```

4. Restart:

```powershell
npm run dev
```

## Verification

- `/units` shows real shop-scoped units.
- Search matches `name` and real `short_name`.
- Status filter, sorting and pagination execute in PostgreSQL.
- Product counts use real `products.unit_id`.
- Add/Edit use real Supabase writes.
- Duplicate unit name/symbol is blocked per shop.
- Deleting an unused unit deletes it.
- Deleting a unit referenced by products archives it by setting `is_active = false`.
- Owner/Admin receive full access.
- Other roles use existing Product CRUD permissions.
- Light theme, dark theme and responsive mobile cards match the existing Billnivo module style.
