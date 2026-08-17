# FILES TO CREATE / UPDATE

- NEW FILE: `src/types/brand.ts`
- NEW FILE: `src/validations/brand.ts`
- NEW FILE: `src/services/brands/auth.ts`
- NEW FILE: `src/services/brands/queries.ts`
- NEW FILE: `src/services/brands/mutations.ts`
- NEW FILE: `src/components/brands/brand-ui.tsx`
- NEW FILE: `src/components/brands/brand-filters.tsx`
- NEW FILE: `src/components/brands/brand-pagination.tsx`
- NEW FILE: `src/components/brands/brand-actions.tsx`
- NEW FILE: `src/components/brands/brand-form.tsx`
- NEW FILE: `src/components/brands/brand-table.tsx`
- NEW FILE: `src/app/brands/page.tsx`
- NEW FILE: `src/app/brands/add/page.tsx`
- NEW FILE: `src/app/brands/[id]/page.tsx`
- NEW FILE: `src/app/brands/[id]/edit/page.tsx`
- NEW FILE: `src/app/brands/loading.tsx`
- NEW FILE: `src/app/brands/error.tsx`
- UPDATE FILE: `src/components/layout/sidebar.tsx`
- UPDATE FILE: `next.config.ts`
- NEW FILE: `supabase/migrations/20260814_brand_management.sql`

# Billnivo — Brand Management — Full Implementation

## Existing project inspection

The inspected Billnivo project already uses Next.js App Router, TypeScript, React, Tailwind CSS, Supabase SSR clients, `shop_users`, `shop_user_permissions`, the shared Sidebar/Header shell, and the existing Billnivo light/dark design system.

The current project already has a `brands` relationship from `products.brand_id -> brands.id`, enables RLS on `public.brands`, and uses brands as a Product Management lookup. The existing granular permission constraint supports `products` but does not contain a dedicated `brands` permission key, so Brand Management intentionally uses `permission_key = 'products'` with `enabled`, `can_view`, `can_create`, `can_update`, and `can_delete`.

## DATABASE CHANGES REQUIRED

The source tree proves that `brands` already supports the fields needed by current Product lookup code (`id`, `shop_id`, `name`, `is_active`). The current project does not contain evidence that the UI-only fields `code`, `logo_url`, or `description` already exist.

The migration below therefore uses **`ADD COLUMN IF NOT EXISTS`** for only these UI-required fields:

- `code`
- `logo_url`
- `description`
- `updated_at` (needed by the requested Brand Details screen)

It does not recreate the `brands` table and does not add a new permission key.

The migration also adds:
- tenant-safe uniqueness for brand name/code,
- a `brand-logos` Supabase Storage bucket,
- action-aware storage policies using the existing Product permission model,
- database-side Brand List search/filter/sort/pagination/product-count RPC,
- Brand summary statistics RPC,
- safe delete-or-archive RPC.

No new npm package is required.

==================================================
NEW FILE: src/types/brand.ts
==================================================

File: src/types/brand.ts

```ts
export type BrandPermissionAction =
  | "view"
  | "create"
  | "update"
  | "delete";

export interface BrandPermissions {
  enabled: boolean;
  canView: boolean;
  canCreate: boolean;
  canUpdate: boolean;
  canDelete: boolean;
}

export interface BrandAccessContext {
  userId: string;
  shopUserId: string;
  shopId: string;
  role: string;
  permissions: BrandPermissions;
}

export type BrandStatusFilter =
  | "all"
  | "active"
  | "inactive";

export type BrandSort =
  | "newest"
  | "oldest"
  | "name_asc"
  | "name_desc"
  | "products_desc"
  | "products_asc";

export interface BrandFilters {
  query?: string;
  status?: BrandStatusFilter;
  sort?: BrandSort;
  page?: number;
  pageSize?: number;
}

export interface BrandListItem {
  id: string;
  shop_id: string;
  name: string;
  code: string | null;
  logo_url: string | null;
  description: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string | null;
  product_count: number;
}

export interface BrandListResult {
  brands: BrandListItem[];
  count: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface BrandStats {
  totalBrands: number;
  activeBrands: number;
  inactiveBrands: number;
  productsWithBrands: number;
}

export interface BrandFormValues {
  name: string;
  code: string;
  description: string;
  isActive: boolean;
}

export interface BrandActionResult {
  ok: boolean;
  message: string;
  id?: string;
  fieldErrors?: Record<string, string>;
}
```

==================================================
NEW FILE: src/validations/brand.ts
==================================================

File: src/validations/brand.ts

```ts
import type {
  BrandFormValues,
} from "@/types/brand";

function normalizeCode(value: string) {
  return value
    .trim()
    .toUpperCase()
    .replace(/\s+/g, "-");
}

export function brandFormDataToValues(
  formData: FormData,
): BrandFormValues {
  return {
    name: String(
      formData.get("name") ?? "",
    ).trim(),
    code: normalizeCode(
      String(formData.get("code") ?? ""),
    ),
    description: String(
      formData.get("description") ?? "",
    ).trim(),
    isActive:
      String(
        formData.get("is_active") ?? "",
      ) === "on",
  };
}

export function validateBrand(
  values: BrandFormValues,
): {
  data?: BrandFormValues;
  errors: Record<string, string>;
} {
  const errors: Record<string, string> = {};

  if (!values.name) {
    errors.name = "Brand name is required.";
  } else if (values.name.length > 120) {
    errors.name =
      "Brand name must be 120 characters or fewer.";
  }

  if (values.code.length > 80) {
    errors.code =
      "Brand code must be 80 characters or fewer.";
  }

  if (
    values.code &&
    !/^[A-Z0-9][A-Z0-9_-]*$/.test(
      values.code,
    )
  ) {
    errors.code =
      "Brand code can contain letters, numbers, hyphens and underscores.";
  }

  if (values.description.length > 500) {
    errors.description =
      "Description must be 500 characters or fewer.";
  }

  return Object.keys(errors).length
    ? { errors }
    : { data: values, errors };
}
```

==================================================
NEW FILE: src/services/brands/auth.ts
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

  const row = rows?.find(
    (item) =>
      item.permission_key === "products",
  );

  const enabled = Boolean(row?.enabled);

  return {
    enabled,
    canView:
      enabled && Boolean(row?.can_view),
    canCreate:
      enabled && Boolean(row?.can_create),
    canUpdate:
      enabled && Boolean(row?.can_update),
    canDelete:
      enabled && Boolean(row?.can_delete),
  };
}

export async function getBrandAccessContext():
  Promise<BrandAccessContext> {
  const supabase = await createClient();

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    redirect("/login");
  }

  const { data, error } = await supabase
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

  const role = String(data.role ?? "");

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
NEW FILE: src/services/brands/queries.ts
==================================================

File: src/services/brands/queries.ts

```ts
import "server-only";

import { createClient } from "@/lib/supabase/server";
import {
  getBrandAccessContext,
  requireBrandPermission,
} from "@/services/brands/auth";
import type {
  BrandFilters,
  BrandListItem,
  BrandListResult,
  BrandStats,
} from "@/types/brand";

function cleanText(value?: string) {
  const text = value?.trim() ?? "";
  return text || null;
}

export async function getBrandList(
  filters: BrandFilters,
): Promise<BrandListResult> {
  await requireBrandPermission("view");

  const supabase = await createClient();

  const page = Math.max(
    1,
    filters.page ?? 1,
  );

  const pageSize = Math.min(
    100,
    Math.max(5, filters.pageSize ?? 10),
  );

  const { data, error } =
    await supabase.rpc(
      "billnivo_brand_list",
      {
        p_query: cleanText(
          filters.query,
        ),
        p_status:
          filters.status ?? "all",
        p_sort:
          filters.sort ?? "newest",
        p_page: page,
        p_page_size: pageSize,
      },
    );

  if (error) {
    throw new Error(
      "Unable to load brands. Please try again.",
    );
  }

  const payload = (data ?? {}) as {
    brands?: BrandListItem[];
    count?: number;
    page?: number;
    page_size?: number;
    total_pages?: number;
  };

  return {
    brands: (payload.brands ??
      []).map((brand) => ({
      ...brand,
      product_count: Number(
        brand.product_count ?? 0,
      ),
    })),
    count: Number(payload.count ?? 0),
    page: Number(payload.page ?? page),
    pageSize: Number(
      payload.page_size ?? pageSize,
    ),
    totalPages: Math.max(
      1,
      Number(
        payload.total_pages ?? 1,
      ),
    ),
  };
}

export async function getBrandStats():
  Promise<BrandStats> {
  await requireBrandPermission("view");

  const supabase = await createClient();

  const { data, error } =
    await supabase.rpc(
      "billnivo_brand_stats",
    );

  if (error) {
    throw new Error(
      "Unable to load brand statistics.",
    );
  }

  const payload = (data ?? {}) as {
    total_brands?: number;
    active_brands?: number;
    inactive_brands?: number;
    products_with_brands?: number;
  };

  return {
    totalBrands: Number(
      payload.total_brands ?? 0,
    ),
    activeBrands: Number(
      payload.active_brands ?? 0,
    ),
    inactiveBrands: Number(
      payload.inactive_brands ?? 0,
    ),
    productsWithBrands: Number(
      payload.products_with_brands ?? 0,
    ),
  };
}

export async function getBrandById(
  id: string,
): Promise<BrandListItem | null> {
  const { shopId } =
    await requireBrandPermission("view");

  const supabase = await createClient();

  const { data, error } = await supabase
    .from("brands")
    .select(
      "id,shop_id,name,code,logo_url,description,is_active,created_at,updated_at",
    )
    .eq("id", id)
    .eq("shop_id", shopId)
    .maybeSingle();

  if (error) {
    throw new Error(
      "Unable to load brand.",
    );
  }

  if (!data) return null;

  const {
    count,
    error: countError,
  } = await supabase
    .from("products")
    .select("id", {
      count: "exact",
      head: true,
    })
    .eq("shop_id", shopId)
    .eq("brand_id", id);

  if (countError) {
    throw new Error(
      "Unable to load brand product count.",
    );
  }

  return {
    ...(data as Omit<
      BrandListItem,
      "product_count"
    >),
    product_count: count ?? 0,
  };
}

export async function getBrandPagePermissions() {
  const context =
    await getBrandAccessContext();

  return context.permissions;
}
```

==================================================
NEW FILE: src/services/brands/mutations.ts
==================================================

File: src/services/brands/mutations.ts

```ts
"use server";

import {
  revalidatePath,
} from "next/cache";
import { createClient } from "@/lib/supabase/server";
import {
  requireBrandPermission,
} from "@/services/brands/auth";
import {
  brandFormDataToValues,
  validateBrand,
} from "@/validations/brand";
import type {
  BrandActionResult,
} from "@/types/brand";

function friendlyError(
  error: unknown,
): string {
  const value = error as {
    code?: string;
    message?: string;
    details?: string;
  };

  const message =
    value?.message?.trim() ?? "";

  const lower =
    message.toLowerCase();

  if (
    value?.code === "23505" ||
    lower.includes("already exists") ||
    lower.includes("duplicate")
  ) {
    if (lower.includes("code")) {
      return "Brand code already exists.";
    }

    return "Brand already exists.";
  }

  if (
    lower.includes("permission") ||
    value?.code === "42501"
  ) {
    return "You do not have permission to perform this action.";
  }

  if (lower.includes("required")) {
    return message;
  }

  if (lower.includes("not found")) {
    return "Brand could not be found.";
  }

  return "Unable to save brand. Please try again.";
}

function logoPathFromUrl(
  value: string | null | undefined,
) {
  if (!value) return null;

  const marker =
    "/storage/v1/object/public/brand-logos/";

  const index = value.indexOf(marker);

  if (index < 0) return null;

  return decodeURIComponent(
    value.slice(
      index + marker.length,
    ),
  );
}

async function uploadBrandLogo(
  file: File | null,
  shopId: string,
) {
  if (!file || file.size === 0) {
    return null;
  }

  const allowed = [
    "image/jpeg",
    "image/png",
    "image/webp",
    "image/svg+xml",
  ];

  if (!allowed.includes(file.type)) {
    throw new Error(
      "Brand logo must be PNG, JPG, WEBP or SVG.",
    );
  }

  if (
    file.size >
    2 * 1024 * 1024
  ) {
    throw new Error(
      "Brand logo must be 2 MB or smaller.",
    );
  }

  const extension =
    file.name
      .split(".")
      .pop()
      ?.toLowerCase() || "png";

  const path =
    `${shopId}/${crypto.randomUUID()}.${extension}`;

  const supabase = await createClient();

  const { error } =
    await supabase.storage
      .from("brand-logos")
      .upload(path, file, {
        cacheControl: "3600",
        upsert: false,
        contentType: file.type,
      });

  if (error) {
    throw new Error(
      "Unable to upload brand logo.",
    );
  }

  const { data } =
    supabase.storage
      .from("brand-logos")
      .getPublicUrl(path);

  return {
    path,
    url: data.publicUrl,
  };
}

async function removeLogo(
  path: string | null,
) {
  if (!path) return;

  const supabase = await createClient();

  await supabase.storage
    .from("brand-logos")
    .remove([path]);
}

async function saveBrand(
  id: string | null,
  formData: FormData,
): Promise<BrandActionResult> {
  let uploadedPath: string | null =
    null;

  try {
    const context =
      await requireBrandPermission(
        id ? "update" : "create",
      );

    const values =
      brandFormDataToValues(
        formData,
      );

    const validation =
      validateBrand(values);

    if (!validation.data) {
      return {
        ok: false,
        message:
          "Please correct the highlighted fields.",
        fieldErrors:
          validation.errors,
      };
    }

    const supabase =
      await createClient();

    let existingLogo:
      | string
      | null = null;

    if (id) {
      const {
        data: existing,
        error: existingError,
      } = await supabase
        .from("brands")
        .select("id,logo_url")
        .eq("id", id)
        .eq(
          "shop_id",
          context.shopId,
        )
        .maybeSingle();

      if (
        existingError ||
        !existing
      ) {
        return {
          ok: false,
          message:
            "Brand could not be found.",
        };
      }

      existingLogo =
        existing.logo_url ?? null;
    }

    const logo = formData.get(
      "logo",
    );

    const uploaded =
      logo instanceof File &&
      logo.size > 0
        ? await uploadBrandLogo(
            logo,
            context.shopId,
          )
        : null;

    uploadedPath =
      uploaded?.path ?? null;

    const payload = {
      name: validation.data.name,
      code:
        validation.data.code ||
        null,
      description:
        validation.data
          .description || null,
      is_active:
        validation.data.isActive,
      ...(uploaded
        ? {
            logo_url:
              uploaded.url,
          }
        : {}),
      updated_at:
        new Date().toISOString(),
    };

    if (id) {
      const { error } =
        await supabase
          .from("brands")
          .update(payload)
          .eq("id", id)
          .eq(
            "shop_id",
            context.shopId,
          );

      if (error) {
        await removeLogo(
          uploadedPath,
        );

        return {
          ok: false,
          message:
            friendlyError(error),
        };
      }

      if (uploaded) {
        await removeLogo(
          logoPathFromUrl(
            existingLogo,
          ),
        );
      }
    } else {
      const {
        data,
        error,
      } = await supabase
        .from("brands")
        .insert({
          ...payload,
          shop_id:
            context.shopId,
        })
        .select("id")
        .single();

      if (error) {
        await removeLogo(
          uploadedPath,
        );

        return {
          ok: false,
          message:
            friendlyError(error),
        };
      }

      id = data.id;
    }

    revalidatePath("/brands");
    revalidatePath("/products");

    if (id) {
      revalidatePath(
        `/brands/${id}`,
      );

      revalidatePath(
        `/brands/${id}/edit`,
      );
    }

    return {
      ok: true,
      id: id ?? undefined,
      message: formData.get(
        "_mode",
      ) === "edit"
        ? "Brand updated successfully"
        : "Brand added successfully",
    };
  } catch (error) {
    await removeLogo(
      uploadedPath,
    );

    const raw =
      error instanceof Error
        ? error.message
        : "";

    if (
      raw.includes(
        "Brand logo",
      )
    ) {
      return {
        ok: false,
        message: raw,
      };
    }

    return {
      ok: false,
      message:
        friendlyError(error),
    };
  }
}

export async function createBrandAction(
  formData: FormData,
) {
  return saveBrand(
    null,
    formData,
  );
}

export async function updateBrandAction(
  id: string,
  formData: FormData,
) {
  return saveBrand(
    id,
    formData,
  );
}

export async function setBrandActiveAction(
  id: string,
  active: boolean,
): Promise<BrandActionResult> {
  try {
    const { shopId } =
      await requireBrandPermission(
        "update",
      );

    const supabase =
      await createClient();

    const { error } =
      await supabase
        .from("brands")
        .update({
          is_active: active,
          updated_at:
            new Date().toISOString(),
        })
        .eq("id", id)
        .eq("shop_id", shopId);

    if (error) {
      return {
        ok: false,
        message:
          "Unable to update brand status. Please try again.",
      };
    }

    revalidatePath("/brands");
    revalidatePath(
      `/brands/${id}`,
    );
    revalidatePath("/products");

    return {
      ok: true,
      message: active
        ? "Brand activated successfully"
        : "Brand deactivated successfully",
    };
  } catch (error) {
    return {
      ok: false,
      message:
        friendlyError(error),
    };
  }
}

export async function deleteBrandAction(
  id: string,
): Promise<BrandActionResult> {
  try {
    await requireBrandPermission(
      "delete",
    );

    const supabase =
      await createClient();

    const {
      data: existing,
    } = await supabase
      .from("brands")
      .select("logo_url")
      .eq("id", id)
      .maybeSingle();

    const { data, error } =
      await supabase.rpc(
        "billnivo_delete_or_archive_brand",
        {
          p_brand_id: id,
        },
      );

    if (error) {
      return {
        ok: false,
        message:
          friendlyError(error),
      };
    }

    const result = (data ??
      {}) as {
      action?:
        | "deleted"
        | "archived";
    };

    if (
      result.action ===
      "deleted"
    ) {
      await removeLogo(
        logoPathFromUrl(
          existing?.logo_url,
        ),
      );
    }

    revalidatePath("/brands");
    revalidatePath("/products");

    return {
      ok: true,
      message:
        result.action ===
        "deleted"
          ? "Brand deleted successfully"
          : "Brand is used by products and was archived instead.",
    };
  } catch (error) {
    return {
      ok: false,
      message:
        friendlyError(error),
    };
  }
}
```

==================================================
NEW FILE: src/components/brands/brand-ui.tsx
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
        "h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/10 dark:border-slate-700 dark:bg-slate-950/50 dark:text-slate-100",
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
        "h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-800 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/10 dark:border-slate-700 dark:bg-slate-950/50 dark:text-slate-100",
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
        "min-h-28 w-full resize-y rounded-lg border border-slate-200 bg-white p-3 text-xs text-slate-800 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/10 dark:border-slate-700 dark:bg-slate-950/50 dark:text-slate-100",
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
NEW FILE: src/components/brands/brand-filters.tsx
==================================================

File: src/components/brands/brand-filters.tsx

```tsx
"use client";

import {
  RotateCcw,
  Search,
} from "lucide-react";
import {
  usePathname,
  useRouter,
  useSearchParams,
} from "next/navigation";
import {
  useEffect,
  useState,
} from "react";
import {
  BrandButton,
  BrandSelect,
} from "@/components/brands/brand-ui";

export function BrandFilters() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();

  const [query, setQuery] =
    useState(
      params.get("query") ?? "",
    );

  useEffect(() => {
    const timeout =
      window.setTimeout(() => {
        const next =
          new URLSearchParams(
            params.toString(),
          );

        if (query.trim()) {
          next.set(
            "query",
            query.trim(),
          );
        } else {
          next.delete("query");
        }

        next.delete("page");

        router.replace(
          `${pathname}?${next.toString()}`,
        );
      }, 350);

    return () =>
      window.clearTimeout(timeout);
  }, [
    query,
    pathname,
    router,
    params,
  ]);

  function setParam(
    key: string,
    value: string,
  ) {
    const next =
      new URLSearchParams(
        params.toString(),
      );

    if (
      !value ||
      value === "all" ||
      value === "newest"
    ) {
      next.delete(key);
    } else {
      next.set(key, value);
    }

    next.delete("page");

    router.replace(
      `${pathname}?${next.toString()}`,
    );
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
          onChange={(event) =>
            setQuery(
              event.target.value,
            )
          }
          placeholder="Search brand name or code..."
          className="h-10 w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 text-xs outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/10 dark:border-slate-700 dark:bg-slate-950/50"
        />
      </div>

      <BrandSelect
        value={
          params.get("status") ??
          "all"
        }
        onChange={(event) =>
          setParam(
            "status",
            event.target.value,
          )
        }
      >
        <option value="all">
          All Status
        </option>
        <option value="active">
          Active
        </option>
        <option value="inactive">
          Inactive
        </option>
      </BrandSelect>

      <BrandSelect
        value={
          params.get("sort") ??
          "newest"
        }
        onChange={(event) =>
          setParam(
            "sort",
            event.target.value,
          )
        }
      >
        <option value="newest">
          Newest First
        </option>
        <option value="oldest">
          Oldest First
        </option>
        <option value="name_asc">
          Name A-Z
        </option>
        <option value="name_desc">
          Name Z-A
        </option>
        <option value="products_desc">
          Most Products
        </option>
        <option value="products_asc">
          Fewest Products
        </option>
      </BrandSelect>

      <BrandButton
        type="button"
        variant="secondary"
        onClick={reset}
      >
        <RotateCcw className="size-3.5" />
        Reset
      </BrandButton>
    </div>
  );
}
```

==================================================
NEW FILE: src/components/brands/brand-pagination.tsx
==================================================

File: src/components/brands/brand-pagination.tsx

```tsx
import Link from "next/link";
import {
  ChevronLeft,
  ChevronRight,
} from "lucide-react";

function hrefForPage(
  searchParams: Record<
    string,
    string | undefined
  >,
  page: number,
) {
  const params =
    new URLSearchParams();

  Object.entries(
    searchParams,
  ).forEach(([key, value]) => {
    if (
      value &&
      key !== "page"
    ) {
      params.set(key, value);
    }
  });

  params.set(
    "page",
    String(page),
  );

  return `?${params.toString()}`;
}

export function BrandPagination({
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
  searchParams: Record<
    string,
    string | undefined
  >;
}) {
  const start =
    total === 0
      ? 0
      : (page - 1) *
          pageSize +
        1;

  const end = Math.min(
    total,
    page * pageSize,
  );

  const pages =
    Array.from(
      {
        length:
          totalPages,
      },
      (_, index) =>
        index + 1,
    ).filter(
      (value) =>
        value === 1 ||
        value === totalPages ||
        Math.abs(
          value - page,
        ) <= 1,
    );

  return (
    <div className="flex flex-col gap-3 border-t border-slate-200 px-4 py-3 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800">
      <p className="text-[10px] text-slate-400">
        Showing {start} to {end} of{" "}
        {total} brands
      </p>

      <div className="flex items-center gap-1">
        <Link
          aria-disabled={
            page <= 1
          }
          href={
            page <= 1
              ? "#"
              : hrefForPage(
                  searchParams,
                  page - 1,
                )
          }
          className="grid size-8 place-items-center rounded-md border border-slate-200 text-slate-500 aria-disabled:pointer-events-none aria-disabled:opacity-40 dark:border-slate-700"
        >
          <ChevronLeft className="size-3.5" />
        </Link>

        {pages.map(
          (value) => (
            <Link
              key={value}
              href={hrefForPage(
                searchParams,
                value,
              )}
              className={
                value === page
                  ? "grid size-8 place-items-center rounded-md bg-gradient-to-r from-indigo-600 to-violet-600 text-[10px] font-semibold text-white"
                  : "grid size-8 place-items-center rounded-md text-[10px] font-medium text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              }
            >
              {value}
            </Link>
          ),
        )}

        <Link
          aria-disabled={
            page >= totalPages
          }
          href={
            page >= totalPages
              ? "#"
              : hrefForPage(
                  searchParams,
                  page + 1,
                )
          }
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
NEW FILE: src/components/brands/brand-actions.tsx
==================================================

File: src/components/brands/brand-actions.tsx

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
import {
  useEffect,
  useRef,
  useState,
} from "react";
import { useRouter } from "next/navigation";
import {
  BrandButton,
  InlineMessage,
} from "@/components/brands/brand-ui";
import {
  deleteBrandAction,
  setBrandActiveAction,
} from "@/services/brands/mutations";
import type {
  BrandListItem,
  BrandPermissions,
} from "@/types/brand";

type ConfirmMode =
  | "activate"
  | "deactivate"
  | "delete"
  | null;

export function BrandActions({
  brand,
  permissions,
  compact = false,
}: {
  brand: BrandListItem;
  permissions: BrandPermissions;
  compact?: boolean;
}) {
  const router = useRouter();

  const [open, setOpen] =
    useState(false);

  const [mode, setMode] =
    useState<ConfirmMode>(null);

  const [busy, setBusy] =
    useState(false);

  const [message, setMessage] =
    useState<{
      tone: "success" | "error";
      title: string;
    } | null>(null);

  const ref =
    useRef<HTMLDivElement>(null);

  useEffect(() => {
    const close = (
      event: MouseEvent,
    ) => {
      if (
        ref.current &&
        !ref.current.contains(
          event.target as Node,
        )
      ) {
        setOpen(false);
      }
    };

    document.addEventListener(
      "mousedown",
      close,
    );

    return () =>
      document.removeEventListener(
        "mousedown",
        close,
      );
  }, []);

  async function confirm() {
    if (!mode) return;

    setBusy(true);

    try {
      const result =
        mode === "delete"
          ? await deleteBrandAction(
              brand.id,
            )
          : await setBrandActiveAction(
              brand.id,
              mode === "activate",
            );

      setMessage({
        tone: result.ok
          ? "success"
          : "error",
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

  if (compact) {
    return (
      <>
        <div className="flex flex-wrap gap-2">
          {permissions.canUpdate && (
            <Link
              href={`/brands/${brand.id}/edit`}
              className="inline-flex h-9 items-center gap-2 rounded-lg bg-gradient-to-r from-indigo-600 to-violet-600 px-3 text-xs font-semibold text-white"
            >
              <Pencil className="size-3.5" />
              Edit Brand
            </Link>
          )}

          {permissions.canUpdate && (
            <BrandButton
              variant="secondary"
              onClick={() =>
                setMode(
                  brand.is_active
                    ? "deactivate"
                    : "activate",
                )
              }
            >
              {brand.is_active ? (
                <PowerOff className="size-3.5" />
              ) : (
                <Power className="size-3.5" />
              )}
              {brand.is_active
                ? "Deactivate"
                : "Activate"}
            </BrandButton>
          )}

          {permissions.canDelete && (
            <BrandButton
              variant="danger"
              onClick={() =>
                setMode("delete")
              }
            >
              <Trash2 className="size-3.5" />
              Delete / Archive
            </BrandButton>
          )}
        </div>

        <ConfirmationDialog
          brand={brand}
          mode={mode}
          busy={busy}
          onClose={() =>
            !busy && setMode(null)
          }
          onConfirm={() =>
            void confirm()
          }
        />

        {message && (
          <div className="fixed bottom-5 right-5 z-[90] w-[min(360px,calc(100vw-2rem))]">
            <InlineMessage
              tone={message.tone}
              title={message.title}
              onClose={() =>
                setMessage(null)
              }
            />
          </div>
        )}
      </>
    );
  }

  return (
    <>
      <div
        ref={ref}
        className="relative"
      >
        <button
          type="button"
          onClick={() =>
            setOpen(
              (value) => !value,
            )
          }
          className="grid size-8 place-items-center rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
          aria-label="Brand actions"
        >
          <MoreVertical className="size-4" />
        </button>

        {open && (
          <div className="absolute right-0 top-9 z-30 w-44 overflow-hidden rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl dark:border-slate-700 dark:bg-[#0d2030]">
            <Link
              href={`/brands/${brand.id}`}
              className="flex items-center gap-2 rounded-lg px-3 py-2 text-[11px] hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <Eye className="size-3.5" />
              View
            </Link>

            {permissions.canUpdate && (
              <Link
                href={`/brands/${brand.id}/edit`}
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
                  setMode(
                    brand.is_active
                      ? "deactivate"
                      : "activate",
                  );
                }}
                className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-[11px] hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                {brand.is_active ? (
                  <PowerOff className="size-3.5" />
                ) : (
                  <Power className="size-3.5" />
                )}
                {brand.is_active
                  ? "Deactivate"
                  : "Activate"}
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

      <ConfirmationDialog
        brand={brand}
        mode={mode}
        busy={busy}
        onClose={() =>
          !busy && setMode(null)
        }
        onConfirm={() =>
          void confirm()
        }
      />

      {message && (
        <div className="fixed bottom-5 right-5 z-[90] w-[min(360px,calc(100vw-2rem))]">
          <InlineMessage
            tone={message.tone}
            title={message.title}
            onClose={() =>
              setMessage(null)
            }
          />
        </div>
      )}
    </>
  );
}

function ConfirmationDialog({
  brand,
  mode,
  busy,
  onClose,
  onConfirm,
}: {
  brand: BrandListItem;
  mode: ConfirmMode;
  busy: boolean;
  onClose: () => void;
  onConfirm: () => void;
}) {
  if (!mode) return null;

  const title =
    mode === "delete"
      ? "Delete Brand?"
      : mode === "deactivate"
        ? "Deactivate Brand?"
        : "Activate Brand?";

  const description =
    mode === "delete"
      ? brand.product_count > 0
        ? `This brand is currently used by ${brand.product_count} product${brand.product_count === 1 ? "" : "s"}. It will be archived instead of deleted to protect existing product records.`
        : "Are you sure you want to delete this brand? This action cannot be undone."
      : mode === "deactivate"
        ? "This brand will no longer be available for new product selection."
        : "This brand will become active and available in Product Management.";

  return (
    <>
      <button
        type="button"
        onClick={onClose}
        className="fixed inset-0 z-[70] bg-slate-950/40 backdrop-blur-[1px]"
        aria-label="Close confirmation"
      />

      <div className="fixed left-1/2 top-1/2 z-[75] w-[min(420px,calc(100vw-2rem))] -translate-x-1/2 -translate-y-1/2 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-700 dark:bg-[#0d2030]">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-sm font-semibold">
              {title}
            </h2>

            <p className="mt-2 text-xs leading-5 text-slate-500 dark:text-slate-400">
              {description}
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            className="grid size-8 shrink-0 place-items-center rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="size-4" />
          </button>
        </div>

        <div className="mt-5 flex justify-end gap-2">
          <BrandButton
            type="button"
            variant="secondary"
            disabled={busy}
            onClick={onClose}
          >
            Cancel
          </BrandButton>

          <BrandButton
            type="button"
            variant={
              mode === "activate"
                ? "primary"
                : "danger"
            }
            loading={busy}
            onClick={onConfirm}
          >
            {mode === "delete"
              ? brand.product_count > 0
                ? "Archive Brand"
                : "Delete Brand"
              : mode === "deactivate"
                ? "Deactivate"
                : "Activate"}
          </BrandButton>
        </div>
      </div>
    </>
  );
}
```

==================================================
NEW FILE: src/components/brands/brand-form.tsx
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

            <label className="flex items-center justify-between gap-4 rounded-xl border border-slate-200 p-4 dark:border-slate-700">
              <div>
                <p className="text-xs font-semibold">
                  Active Status
                </p>

                <p className="mt-1 text-[10px] text-slate-400">
                  Brand will be visible in Product Management.
                </p>
              </div>

              <span className="relative inline-flex">
                <input
                  type="checkbox"
                  name="is_active"
                  defaultChecked={
                    brand
                      ? brand.is_active
                      : true
                  }
                  className="peer sr-only"
                />

                <span className="h-6 w-11 rounded-full bg-slate-200 transition peer-checked:bg-indigo-600 dark:bg-slate-700" />

                <span className="absolute left-1 top-1 size-4 rounded-full bg-white shadow transition peer-checked:translate-x-5" />
              </span>
            </label>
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
NEW FILE: src/components/brands/brand-table.tsx
==================================================

File: src/components/brands/brand-table.tsx

```tsx
import Link from "next/link";
import {
  Package,
} from "lucide-react";
import {
  BrandActions,
} from "@/components/brands/brand-actions";
import {
  BrandLogo,
  BrandStatusBadge,
} from "@/components/brands/brand-ui";
import type {
  BrandListItem,
  BrandPermissions,
} from "@/types/brand";

function dateLabel(
  value: string,
) {
  return new Intl.DateTimeFormat(
    "en-IN",
    {
      day: "2-digit",
      month: "short",
      year: "numeric",
    },
  ).format(
    new Date(value),
  );
}

export function BrandTable({
  brands,
  permissions,
}: {
  brands: BrandListItem[];
  permissions: BrandPermissions;
}) {
  if (!brands.length) {
    return (
      <div className="grid min-h-72 place-items-center p-6 text-center">
        <div>
          <div className="mx-auto grid size-16 place-items-center rounded-2xl bg-indigo-50 text-indigo-600 dark:bg-indigo-500/10 dark:text-violet-300">
            <Package className="size-7" />
          </div>

          <h3 className="mt-4 text-sm font-semibold">
            No brands found
          </h3>

          <p className="mt-1 max-w-xs text-[11px] leading-5 text-slate-400">
            Create your first brand to organize products or change your search filters.
          </p>

          {permissions.canCreate && (
            <Link
              href="/brands/add"
              className="mt-4 inline-flex h-9 items-center rounded-lg bg-gradient-to-r from-indigo-600 to-violet-600 px-4 text-xs font-semibold text-white"
            >
              + Add Brand
            </Link>
          )}
        </div>
      </div>
    );
  }

  return (
    <>
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full min-w-[880px] border-collapse">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50/70 text-left dark:border-slate-800 dark:bg-slate-900/30">
              {[
                "Brand",
                "Brand Code",
                "Description",
                "Products",
                "Status",
                "Created Date",
                "Actions",
              ].map((label) => (
                <th
                  key={label}
                  className="px-4 py-3 text-[10px] font-semibold text-slate-500"
                >
                  {label}
                </th>
              ))}
            </tr>
          </thead>

          <tbody>
            {brands.map((brand) => (
              <tr
                key={brand.id}
                className="border-b border-slate-100 transition last:border-0 hover:bg-slate-50/60 dark:border-slate-800/80 dark:hover:bg-slate-900/30"
              >
                <td className="px-4 py-3">
                  <Link
                    href={`/brands/${brand.id}`}
                    className="flex items-center gap-3"
                  >
                    <BrandLogo
                      name={brand.name}
                      url={brand.logo_url}
                      size="sm"
                    />

                    <span className="text-[11px] font-semibold text-slate-800 dark:text-slate-100">
                      {brand.name}
                    </span>
                  </Link>
                </td>

                <td className="px-4 py-3 text-[10px] text-slate-500">
                  {brand.code || "—"}
                </td>

                <td className="max-w-60 px-4 py-3">
                  <p className="line-clamp-2 text-[10px] leading-4 text-slate-500">
                    {brand.description ||
                      "No description"}
                  </p>
                </td>

                <td className="px-4 py-3">
                  <Link
                    href={`/products?brand=${brand.id}`}
                    className="text-[10px] font-semibold text-indigo-600 hover:underline dark:text-violet-300"
                  >
                    {brand.product_count} Products
                  </Link>
                </td>

                <td className="px-4 py-3">
                  <BrandStatusBadge
                    active={
                      brand.is_active
                    }
                  />
                </td>

                <td className="px-4 py-3 text-[10px] text-slate-500">
                  {dateLabel(
                    brand.created_at,
                  )}
                </td>

                <td className="px-4 py-3">
                  <BrandActions
                    brand={brand}
                    permissions={
                      permissions
                    }
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="grid gap-3 p-3 md:hidden">
        {brands.map((brand) => (
          <article
            key={brand.id}
            className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm dark:border-slate-800 dark:bg-[#0b1d2b]"
          >
            <div className="flex items-start gap-3">
              <Link
                href={`/brands/${brand.id}`}
              >
                <BrandLogo
                  name={brand.name}
                  url={brand.logo_url}
                  size="md"
                />
              </Link>

              <div className="min-w-0 flex-1">
                <Link
                  href={`/brands/${brand.id}`}
                  className="block truncate text-xs font-semibold"
                >
                  {brand.name}
                </Link>

                <p className="mt-0.5 text-[9px] text-slate-400">
                  {brand.code || "No code"}
                </p>

                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <span className="text-[10px] font-semibold text-indigo-600 dark:text-violet-300">
                    {brand.product_count} Products
                  </span>

                  <BrandStatusBadge
                    active={
                      brand.is_active
                    }
                  />
                </div>
              </div>

              <BrandActions
                brand={brand}
                permissions={
                  permissions
                }
              />
            </div>

            {brand.description && (
              <p className="mt-3 line-clamp-2 border-t border-slate-100 pt-3 text-[10px] leading-4 text-slate-500 dark:border-slate-800">
                {brand.description}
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
NEW FILE: src/app/brands/page.tsx
==================================================

File: src/app/brands/page.tsx

```tsx
import Link from "next/link";
import {
  CircleCheckBig,
  CircleOff,
  PackageCheck,
  Plus,
  Tags,
} from "lucide-react";
import {
  BrandFilters,
} from "@/components/brands/brand-filters";
import {
  BrandPagination,
} from "@/components/brands/brand-pagination";
import {
  BrandTable,
} from "@/components/brands/brand-table";
import {
  BrandCard,
} from "@/components/brands/brand-ui";
import {
  getBrandList,
  getBrandPagePermissions,
  getBrandStats,
} from "@/services/brands/queries";
import type {
  BrandSort,
  BrandStatusFilter,
} from "@/types/brand";

interface PageProps {
  searchParams: Promise<{
    query?: string;
    status?: string;
    sort?: string;
    page?: string;
    pageSize?: string;
  }>;
}

function parsePage(value?: string) {
  const page = Number(value);
  return Number.isFinite(page)
    ? Math.max(1, page)
    : 1;
}

function parsePageSize(
  value?: string,
) {
  const size = Number(value);

  return [10, 20, 50].includes(size)
    ? size
    : 10;
}

export default async function BrandsPage({
  searchParams,
}: PageProps) {
  const params = await searchParams;

  const filters = {
    query: params.query,
    status: (
      ["active", "inactive"].includes(
        params.status ?? "",
      )
        ? params.status
        : "all"
    ) as BrandStatusFilter,
    sort: (
      [
        "oldest",
        "name_asc",
        "name_desc",
        "products_desc",
        "products_asc",
      ].includes(
        params.sort ?? "",
      )
        ? params.sort
        : "newest"
    ) as BrandSort,
    page: parsePage(
      params.page,
    ),
    pageSize:
      parsePageSize(
        params.pageSize,
      ),
  };

  const [
    result,
    stats,
    permissions,
  ] = await Promise.all([
    getBrandList(filters),
    getBrandStats(),
    getBrandPagePermissions(),
  ]);

  if (
    !permissions.enabled ||
    !permissions.canView
  ) {
    throw new Error(
      "You do not have permission to view Brand Management.",
    );
  }

  const activePercent =
    stats.totalBrands > 0
      ? Math.round(
          (stats.activeBrands /
            stats.totalBrands) *
            100,
        )
      : 0;

  return (
    <div className="min-w-0 p-4 sm:p-5">
      <div className="mx-auto max-w-[1440px] space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h1 className="text-lg font-bold tracking-tight sm:text-xl">
              Brand Management
            </h1>

            <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
              Manage product brands used across your inventory.
            </p>
          </div>

          {permissions.canCreate && (
            <Link
              href="/brands/add"
              className="inline-flex h-9 items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-indigo-600 to-violet-600 px-4 text-xs font-semibold text-white shadow-sm"
            >
              <Plus className="size-4" />
              Add Brand
            </Link>
          )}
        </div>

        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard
            label="Total Brands"
            value={stats.totalBrands}
            note="All brands"
            icon={Tags}
            tone="indigo"
          />

          <StatCard
            label="Active Brands"
            value={stats.activeBrands}
            note={`${activePercent}% of total`}
            icon={CircleCheckBig}
            tone="emerald"
          />

          <StatCard
            label="Inactive Brands"
            value={stats.inactiveBrands}
            note="Currently hidden"
            icon={CircleOff}
            tone="rose"
          />

          <StatCard
            label="Products with Brands"
            value={
              stats.productsWithBrands
            }
            note="Across all brands"
            icon={PackageCheck}
            tone="sky"
          />
        </div>

        <BrandCard>
          <div className="p-3 sm:p-4">
            <BrandFilters />
          </div>

          <BrandTable
            brands={
              result.brands
            }
            permissions={
              permissions
            }
          />

          <BrandPagination
            page={result.page}
            pageSize={
              result.pageSize
            }
            total={result.count}
            totalPages={
              result.totalPages
            }
            searchParams={{
              query:
                params.query,
              status:
                params.status,
              sort:
                params.sort,
              pageSize:
                params.pageSize,
            }}
          />
        </BrandCard>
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
  icon: typeof Tags;
  tone:
    | "indigo"
    | "emerald"
    | "rose"
    | "sky";
}) {
  const styles = {
    indigo:
      "bg-indigo-50 text-indigo-600 dark:bg-indigo-500/10 dark:text-violet-300",
    emerald:
      "bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-300",
    rose:
      "bg-rose-50 text-rose-600 dark:bg-rose-500/10 dark:text-rose-300",
    sky:
      "bg-sky-50 text-sky-600 dark:bg-sky-500/10 dark:text-sky-300",
  };

  return (
    <BrandCard className="p-4">
      <div className="flex items-center gap-3">
        <div
          className={`grid size-10 shrink-0 place-items-center rounded-xl ${styles[tone]}`}
        >
          <Icon className="size-4.5" />
        </div>

        <div className="min-w-0">
          <p className="text-[10px] text-slate-400">
            {label}
          </p>

          <p className="mt-0.5 text-lg font-bold">
            {value.toLocaleString(
              "en-IN",
            )}
          </p>

          <p className="text-[9px] text-slate-400">
            {note}
          </p>
        </div>
      </div>
    </BrandCard>
  );
}
```

==================================================
NEW FILE: src/app/brands/add/page.tsx
==================================================

File: src/app/brands/add/page.tsx

```tsx
import {
  BrandForm,
} from "@/components/brands/brand-form";
import {
  createBrandAction,
} from "@/services/brands/mutations";
import {
  requireBrandPermission,
} from "@/services/brands/auth";

export default async function AddBrandPage() {
  await requireBrandPermission(
    "create",
  );

  return (
    <BrandForm
      mode="add"
      action={
        createBrandAction
      }
    />
  );
}
```

==================================================
NEW FILE: src/app/brands/[id]/edit/page.tsx
==================================================

File: src/app/brands/[id]/edit/page.tsx

```tsx
import {
  notFound,
} from "next/navigation";
import {
  BrandForm,
} from "@/components/brands/brand-form";
import {
  updateBrandAction,
} from "@/services/brands/mutations";
import {
  getBrandById,
} from "@/services/brands/queries";
import {
  requireBrandPermission,
} from "@/services/brands/auth";

export default async function EditBrandPage({
  params,
}: {
  params: Promise<{
    id: string;
  }>;
}) {
  await requireBrandPermission(
    "update",
  );

  const { id } = await params;

  const brand =
    await getBrandById(id);

  if (!brand) {
    notFound();
  }

  return (
    <BrandForm
      mode="edit"
      brand={brand}
      action={
        updateBrandAction.bind(
          null,
          id,
        )
      }
    />
  );
}
```

==================================================
NEW FILE: src/app/brands/[id]/page.tsx
==================================================

File: src/app/brands/[id]/page.tsx

```tsx
import Link from "next/link";
import {
  ArrowLeft,
  CalendarDays,
  Package,
  Tag,
} from "lucide-react";
import {
  notFound,
} from "next/navigation";
import {
  BrandActions,
} from "@/components/brands/brand-actions";
import {
  BrandCard,
  BrandLogo,
  BrandStatusBadge,
} from "@/components/brands/brand-ui";
import {
  getBrandById,
  getBrandPagePermissions,
} from "@/services/brands/queries";

function dateTime(
  value: string | null,
) {
  if (!value) return "—";

  return new Intl.DateTimeFormat(
    "en-IN",
    {
      dateStyle: "medium",
      timeStyle: "short",
    },
  ).format(
    new Date(value),
  );
}

export default async function BrandDetailsPage({
  params,
}: {
  params: Promise<{
    id: string;
  }>;
}) {
  const { id } = await params;

  const [
    brand,
    permissions,
  ] = await Promise.all([
    getBrandById(id),
    getBrandPagePermissions(),
  ]);

  if (!brand) {
    notFound();
  }

  return (
    <div className="p-4 sm:p-5">
      <div className="mx-auto max-w-6xl space-y-4">
        <Link
          href="/brands"
          className="inline-flex items-center gap-2 text-[11px] font-medium text-slate-500 hover:text-indigo-600"
        >
          <ArrowLeft className="size-3.5" />
          Back to Brands
        </Link>

        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="flex min-w-0 items-center gap-4">
            <BrandLogo
              name={brand.name}
              url={brand.logo_url}
              size="lg"
            />

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="truncate text-xl font-bold">
                  {brand.name}
                </h1>

                <BrandStatusBadge
                  active={
                    brand.is_active
                  }
                />
              </div>

              <p className="mt-1 text-[11px] text-slate-400">
                Brand details and product usage
              </p>
            </div>
          </div>

          <BrandActions
            brand={brand}
            permissions={
              permissions
            }
            compact
          />
        </div>

        <BrandCard className="overflow-hidden">
          <div className="grid gap-px bg-slate-200 sm:grid-cols-2 lg:grid-cols-4 dark:bg-slate-800">
            <DetailItem
              icon={Tag}
              label="Brand Code"
              value={
                brand.code || "—"
              }
            />

            <DetailItem
              icon={Package}
              label="Products"
              value={`${brand.product_count.toLocaleString("en-IN")} Products`}
              href={`/products?brand=${brand.id}`}
            />

            <DetailItem
              icon={CalendarDays}
              label="Created"
              value={dateTime(
                brand.created_at,
              )}
            />

            <DetailItem
              icon={CalendarDays}
              label="Updated"
              value={dateTime(
                brand.updated_at,
              )}
            />
          </div>
        </BrandCard>

        <BrandCard className="p-5">
          <h2 className="text-sm font-semibold">
            Description
          </h2>

          <p className="mt-3 whitespace-pre-wrap text-xs leading-6 text-slate-500 dark:text-slate-400">
            {brand.description ||
              "No description has been added for this brand."}
          </p>
        </BrandCard>

        <div className="grid gap-3 sm:grid-cols-2">
          <BrandCard className="p-5">
            <p className="text-[10px] uppercase tracking-wide text-slate-400">
              Product Usage
            </p>

            <p className="mt-2 text-2xl font-bold">
              {brand.product_count.toLocaleString(
                "en-IN",
              )}
            </p>

            <p className="mt-1 text-[10px] text-slate-400">
              Products currently assigned to this brand.
            </p>

            <Link
              href={`/products?brand=${brand.id}`}
              className="mt-4 inline-flex h-9 items-center rounded-lg border border-slate-200 px-3 text-xs font-semibold text-indigo-600 hover:bg-indigo-50 dark:border-slate-700 dark:text-violet-300 dark:hover:bg-indigo-500/10"
            >
              View Products
            </Link>
          </BrandCard>

          <BrandCard className="p-5">
            <p className="text-[10px] uppercase tracking-wide text-slate-400">
              Record Status
            </p>

            <div className="mt-3">
              <BrandStatusBadge
                active={
                  brand.is_active
                }
              />
            </div>

            <p className="mt-3 text-[10px] leading-5 text-slate-400">
              Inactive brands are retained for historical product records but are hidden from new product selection.
            </p>
          </BrandCard>
        </div>
      </div>
    </div>
  );
}

function DetailItem({
  icon: Icon,
  label,
  value,
  href,
}: {
  icon: typeof Tag;
  label: string;
  value: string;
  href?: string;
}) {
  const content = (
    <div className="h-full bg-white p-4 dark:bg-[#0b1d2b]">
      <div className="flex items-center gap-2 text-slate-400">
        <Icon className="size-3.5" />
        <span className="text-[9px] uppercase tracking-wide">
          {label}
        </span>
      </div>

      <p className="mt-2 text-[11px] font-semibold">
        {value}
      </p>
    </div>
  );

  return href ? (
    <Link
      href={href}
      className="block hover:text-indigo-600"
    >
      {content}
    </Link>
  ) : (
    content
  );
}
```

==================================================
NEW FILE: src/app/brands/loading.tsx
==================================================

File: src/app/brands/loading.tsx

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
          {Array.from({
            length: 4,
          }).map((_, index) => (
            <div
              key={index}
              className="h-24 rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#0b1d2b]"
            />
          ))}
        </div>

        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#0b1d2b]">
          <div className="h-16 border-b border-slate-200 dark:border-slate-800" />

          {Array.from({
            length: 7,
          }).map((_, index) => (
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
NEW FILE: src/app/brands/error.tsx
==================================================

File: src/app/brands/error.tsx

```tsx
"use client";

import {
  CircleAlert,
  RotateCcw,
} from "lucide-react";

export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & {
    digest?: string;
  };
  reset: () => void;
}) {
  const permission =
    error.message
      .toLowerCase()
      .includes("permission");

  return (
    <div className="grid min-h-[calc(100vh-3.5rem)] place-items-center p-5">
      <section className="relative w-full max-w-lg overflow-hidden rounded-2xl border border-slate-200 bg-white p-7 text-center shadow-xl shadow-slate-900/5 dark:border-slate-800 dark:bg-[#0d2030]">
        <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-indigo-500 via-violet-500 to-fuchsia-500" />

        <div className="mx-auto grid size-14 place-items-center rounded-2xl bg-rose-50 text-rose-600 dark:bg-rose-500/10 dark:text-rose-300">
          <CircleAlert className="size-6" />
        </div>

        <h1 className="mt-5 text-lg font-bold">
          {permission
            ? "Brand Management access unavailable"
            : "Unable to load Brand Management"}
        </h1>

        <p className="mx-auto mt-2 max-w-md text-xs leading-6 text-slate-500 dark:text-slate-400">
          {permission
            ? "Your account does not currently have permission to view this module. Contact your shop Owner or Admin if you need access."
            : "We could not load your brands right now. Your data is safe. Please retry in a moment."}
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
import {
  usePathname,
} from "next/navigation";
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
  ShoppingCart,
  Tags,
  Truck,
  Users,
  X,
} from "lucide-react";
import {
  BillnivoLogo,
} from "@/components/ui/billnivo-logo";
import {
  cn,
} from "@/lib/utils";

const navigation = [
  {
    label: "Dashboard",
    icon: Gauge,
    href: "/dashboard",
  },
  {
    label: "Sales / POS",
    icon: ShoppingCart,
    href: "/sales/pos",
  },
  {
    label: "Products",
    icon: Package,
    href: "/products",
  },
  {
    label: "Brands",
    icon: Tags,
    href: "/brands",
  },
  {
    label: "Purchases",
    icon: Receipt,
    href: "/purchases",
  },
  {
    label: "Inventory",
    icon: Boxes,
    href: "/inventory",
  },
  {
    label: "Customers",
    icon: Contact,
    href: "/customers",
  },
  {
    label: "Suppliers",
    icon: Truck,
    href: "/suppliers",
  },
  {
    label: "Invoices",
    icon: FileText,
    href: "/invoices",
  },
  {
    label: "Payments",
    icon: CreditCard,
    href: "/payments",
  },
  {
    label: "Expenses",
    icon: HandCoins,
    href: "/expenses",
  },
  {
    label: "Profit & Loss",
    icon: BarChart3,
    href: "/profit-loss",
  },
  {
    label: "Reports",
    icon: FileBarChart,
    href: "/reports",
  },
  {
    label: "Shops",
    icon: Building2,
    href: "/shops",
  },
  {
    label: "Users",
    icon: Users,
    href: "/users",
  },
  {
    label: "Branches",
    icon: GitBranch,
    href: "/branches",
  },
];

export function Sidebar({
  mobileOpen,
  onClose,
}: {
  mobileOpen: boolean;
  onClose: () => void;
}) {
  const pathname =
    usePathname();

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
          {navigation.map(
            (item) => {
              const Icon =
                item.icon;

              const active =
                pathname ===
                  item.href ||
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
                  <span>
                    {item.label}
                  </span>
                </Link>
              );
            },
          )}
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
UPDATE FILE: next.config.ts
==================================================

File: next.config.ts

```ts
import type {
  NextConfig,
} from "next";

const nextConfig: NextConfig = {
  experimental: {
    serverActions: {
      // Brand logos and Product images are limited by application
      // validation to 2 MB. Allow multipart/FormData overhead while
      // keeping a bounded Server Action request size.
      bodySizeLimit: "5mb",
    },
  },
};

export default nextConfig;
```

==================================================
NEW FILE: supabase/migrations/20260814_brand_management.sql
==================================================

File: supabase/migrations/20260814_brand_management.sql

```sql
-- ============================================================
-- BILLNIVO - BRAND MANAGEMENT
-- ============================================================
-- Existing table: public.brands
-- Existing product relationship: products.brand_id -> brands.id
-- Permission key intentionally reused: products
-- ============================================================

create extension if not exists pgcrypto;
create extension if not exists pg_trgm;

-- ------------------------------------------------------------
-- UI fields not evidenced in the inspected project source.
-- Added explicitly and safely for the requested Brand UI.
-- ------------------------------------------------------------
alter table public.brands
  add column if not exists code varchar(80),
  add column if not exists logo_url text,
  add column if not exists description text,
  add column if not exists updated_at timestamptz not null default now();

-- Normalize empty codes so the unique index behaves naturally.
update public.brands
set code = null
where code is not null
  and btrim(code) = '';

create index if not exists brands_shop_created_idx
  on public.brands(shop_id, created_at desc);

create index if not exists brands_shop_name_trgm_idx
  on public.brands using gin(name gin_trgm_ops);

create unique index if not exists brands_shop_name_unique_ci
  on public.brands(shop_id, lower(btrim(name)));

create unique index if not exists brands_shop_code_unique_ci
  on public.brands(shop_id, lower(btrim(code)))
  where code is not null and btrim(code) <> '';

-- ------------------------------------------------------------
-- Action-aware permission helper.
-- Uses products because the existing permission-key constraint
-- does not contain a dedicated brands key.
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
    left join public.shop_user_permissions sup
      on sup.shop_user_id = su.id
     and sup.permission_key = 'products'
    where su.user_id = auth.uid()
      and su.shop_id = p_shop_id
      and su.is_active = true
      and su.deleted_at is null
      and (
        su.role in ('owner', 'admin')
        or (
          coalesce(sup.enabled, false) = true
          and case lower(p_action)
            when 'view' then coalesce(sup.can_view, false)
            when 'create' then coalesce(sup.can_create, false)
            when 'update' then coalesce(sup.can_update, false)
            when 'delete' then coalesce(sup.can_delete, false)
            else false
          end
        )
      )
  );
$$;

revoke all on function public.billnivo_can_brand_action(uuid,text) from public;
grant execute on function public.billnivo_can_brand_action(uuid,text) to authenticated;

-- ------------------------------------------------------------
-- Brand RLS aligned to granular Product permissions.
-- ------------------------------------------------------------
alter table public.brands enable row level security;

drop policy if exists brands_select_shop_members on public.brands;
drop policy if exists brands_insert_managers on public.brands;
drop policy if exists brands_update_managers on public.brands;
drop policy if exists brands_delete_managers on public.brands;

drop policy if exists brands_select_billnivo on public.brands;
create policy brands_select_billnivo
on public.brands
for select
to authenticated
using (
  public.billnivo_can_brand_action(shop_id, 'view')
);

drop policy if exists brands_insert_billnivo on public.brands;
create policy brands_insert_billnivo
on public.brands
for insert
to authenticated
with check (
  public.billnivo_can_brand_action(shop_id, 'create')
);

drop policy if exists brands_update_billnivo on public.brands;
create policy brands_update_billnivo
on public.brands
for update
to authenticated
using (
  public.billnivo_can_brand_action(shop_id, 'update')
)
with check (
  public.billnivo_can_brand_action(shop_id, 'update')
);

drop policy if exists brands_delete_billnivo on public.brands;
create policy brands_delete_billnivo
on public.brands
for delete
to authenticated
using (
  public.billnivo_can_brand_action(shop_id, 'delete')
);

-- ------------------------------------------------------------
-- Brand logo storage bucket.
-- ------------------------------------------------------------
insert into storage.buckets (
  id,
  name,
  public,
  file_size_limit,
  allowed_mime_types
)
values (
  'brand-logos',
  'brand-logos',
  true,
  2097152,
  array[
    'image/jpeg',
    'image/png',
    'image/webp',
    'image/svg+xml'
  ]
)
on conflict (id)
do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists brand_logos_insert_billnivo on storage.objects;
create policy brand_logos_insert_billnivo
on storage.objects
for insert
to authenticated
with check (
  bucket_id = 'brand-logos'
  and public.billnivo_can_brand_action(
    ((storage.foldername(name))[1])::uuid,
    'create'
  )
);

drop policy if exists brand_logos_update_billnivo on storage.objects;
create policy brand_logos_update_billnivo
on storage.objects
for update
to authenticated
using (
  bucket_id = 'brand-logos'
  and public.billnivo_can_brand_action(
    ((storage.foldername(name))[1])::uuid,
    'update'
  )
)
with check (
  bucket_id = 'brand-logos'
  and public.billnivo_can_brand_action(
    ((storage.foldername(name))[1])::uuid,
    'update'
  )
);

drop policy if exists brand_logos_delete_billnivo on storage.objects;
create policy brand_logos_delete_billnivo
on storage.objects
for delete
to authenticated
using (
  bucket_id = 'brand-logos'
  and public.billnivo_can_brand_action(
    ((storage.foldername(name))[1])::uuid,
    'delete'
  )
);

-- ------------------------------------------------------------
-- Database-side Brand List:
-- tenant isolation + search + filter + sorting + pagination
-- + actual product count.
-- ------------------------------------------------------------
create or replace function public.billnivo_brand_list(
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
  v_page integer := greatest(coalesce(p_page, 1), 1);
  v_page_size integer := least(greatest(coalesce(p_page_size, 10), 5), 100);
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
      b.id,
      b.shop_id,
      b.name,
      b.code,
      b.logo_url,
      b.description,
      b.is_active,
      b.created_at,
      b.updated_at,
      (
        select count(*)::bigint
        from public.products p
        where p.shop_id = b.shop_id
          and p.brand_id = b.id
      ) as product_count
    from public.brands b
    where b.shop_id = v_shop
      and (
        p_query is null
        or btrim(p_query) = ''
        or b.name ilike '%' || p_query || '%'
        or coalesce(b.code,'') ilike '%' || p_query || '%'
      )
      and (
        coalesce(p_status,'all') = 'all'
        or (p_status = 'active' and b.is_active = true)
        or (p_status = 'inactive' and b.is_active = false)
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
    coalesce((select total from counted), 0),
    coalesce(
      (
        select jsonb_agg(
          jsonb_build_object(
            'id', x.id,
            'shop_id', x.shop_id,
            'name', x.name,
            'code', x.code,
            'logo_url', x.logo_url,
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
    'brands', v_rows,
    'count', v_count,
    'page', v_page,
    'page_size', v_page_size,
    'total_pages',
      greatest(
        ceil(v_count::numeric / v_page_size)::integer,
        1
      )
  );
end;
$$;

revoke all on function public.billnivo_brand_list(text,text,text,integer,integer) from public;
grant execute on function public.billnivo_brand_list(text,text,text,integer,integer) to authenticated;

-- ------------------------------------------------------------
-- Summary cards.
-- ------------------------------------------------------------
create or replace function public.billnivo_brand_stats()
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
  from public.brands
  where shop_id = v_shop;

  select count(*)::bigint
  into v_products
  from public.products
  where shop_id = v_shop
    and brand_id is not null;

  return jsonb_build_object(
    'total_brands', coalesce(v_total,0),
    'active_brands', coalesce(v_active,0),
    'inactive_brands', coalesce(v_inactive,0),
    'products_with_brands', coalesce(v_products,0)
  );
end;
$$;

revoke all on function public.billnivo_brand_stats() from public;
grant execute on function public.billnivo_brand_stats() to authenticated;

-- ------------------------------------------------------------
-- Delete safely when unused, archive when referenced.
-- ------------------------------------------------------------
create or replace function public.billnivo_delete_or_archive_brand(
  p_brand_id uuid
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
    from public.brands
    where id = p_brand_id
      and shop_id = v_shop
  ) then
    raise exception 'Brand not found';
  end if;

  select count(*)::bigint
  into v_usage
  from public.products
  where shop_id = v_shop
    and brand_id = p_brand_id;

  if v_usage > 0 then
    update public.brands
    set
      is_active = false,
      updated_at = now()
    where id = p_brand_id
      and shop_id = v_shop;

    return jsonb_build_object(
      'action',
      'archived',
      'product_count',
      v_usage
    );
  end if;

  delete from public.brands
  where id = p_brand_id
    and shop_id = v_shop;

  return jsonb_build_object(
    'action',
    'deleted',
    'product_count',
    0
  );
end;
$$;

revoke all on function public.billnivo_delete_or_archive_brand(uuid) from public;
grant execute on function public.billnivo_delete_or_archive_brand(uuid) to authenticated;

-- Make new functions immediately visible to Supabase/PostgREST.
notify pgrst, 'reload schema';
```

## Required setup order

1. Apply `supabase/migrations/20260814_brand_management.sql` to the same Supabase project used by `NEXT_PUBLIC_SUPABASE_URL`.
2. Generate/update the application files from this Markdown file.
3. Restart Next.js because `next.config.ts` is updated.
4. Verify with:

```powershell
npm run build
```

5. Start the application again:

```powershell
npm run dev
```

## Functional verification

- `/brands` loads only brands from the authenticated user's shop.
- Search is database-side.
- Status filter is database-side.
- Sort is database-side.
- Pagination is database-side.
- Product count comes from the real `products.brand_id` relationship.
- `/brands/add` performs a real insert.
- `/brands/[id]` only loads a brand from the authorized shop.
- `/brands/[id]/edit` performs a real update.
- Activate/Deactivate updates `is_active`.
- Delete removes an unused brand.
- Delete archives a brand when existing products reference it.
- Brand logo uploads use Supabase Storage and stay shop-scoped.
- Owner/Admin have full Brand access.
- Other roles use the existing `products` permission row and its CRUD flags.
- Desktop shows the full table.
- Mobile shows touch-friendly brand cards.
- Light and dark themes reuse the existing Billnivo classes.
