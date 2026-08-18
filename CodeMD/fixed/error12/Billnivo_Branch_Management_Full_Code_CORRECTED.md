# Billnivo — Branch Management — Full Implementation

## 1. Existing project inspection
The existing Billnivo source uses Next.js App Router, TypeScript, Tailwind CSS, the shared `AppShell`, `Sidebar`, `Header`, `BillnivoProvider` toast system, Supabase SSR clients in `src/lib/supabase`, and `shop_users` / `shop_user_permissions` for authenticated authorization. This module reuses those conventions and does not create duplicate auth or Supabase clients.


## Correction audit applied
- Fixed the Branch detail action dialog symbol mismatch (`BranchStatusDialog` vs `BranchConfirmDialog`).
- Reworked Branch table action menus to use the project `FloatingActionMenu`, preventing clipping/overflow inside responsive tables.
- Made the confirmation modal mobile-safe with viewport height limits, internal scrolling, bottom-sheet behavior on small screens, Escape/backdrop closing, and body scroll lock.
- Replaced default Branch filter selects with the project `Select` primitive and upgraded search input styling.
- Updated the Branch form to use project input/select/switch primitives for consistent light/dark modern styling.
- Project audit scripts no longer flag Branch Management for overlay clipping or transparent/default select styling.
- A full `npm run build` could not be executed in this sandbox because the uploaded archive does not contain `node_modules` and dependency installation is unavailable here; source-level/import/audit checks were completed instead.

## 2. Branch Management features
This implementation adds real Supabase-backed branch list/add/view/edit, database-side pagination, search/filter/sort, status changes, atomic main-branch switching, role/permission enforcement, shop/branch isolation, responsive desktop/mobile UI, loading/empty/error states, confirmation dialogs, and Billnivo success/error toasts.

## 3. Database changes required
Apply `supabase/migrations/20260813_branch_management.sql`. The migration does not add columns to `public.branches`; it only ensures granular permission columns exist, adds the atomic `billnivo_set_main_branch` RPC, and guarantees one main branch per shop with a partial unique index.

## 4. Files to create / update
- NEW FILE: `src/types/branch.ts`
- NEW FILE: `src/validations/branch.ts`
- NEW FILE: `src/services/branches/auth.ts`
- NEW FILE: `src/services/branches/queries.ts`
- NEW FILE: `src/services/branches/mutations.ts`
- NEW FILE: `src/components/branches/branch-ui.tsx`
- NEW FILE: `src/components/branches/branch-filters.tsx`
- NEW FILE: `src/components/branches/branch-pagination.tsx`
- NEW FILE: `src/components/branches/branch-status-dialog.tsx`
- NEW FILE: `src/components/branches/branch-form.tsx`
- NEW FILE: `src/components/branches/branch-table.tsx`
- NEW FILE: `src/components/branches/branch-detail-actions.tsx`
- NEW FILE: `src/app/branches/page.tsx`
- NEW FILE: `src/app/branches/add/page.tsx`
- NEW FILE: `src/app/branches/[id]/edit/page.tsx`
- NEW FILE: `src/app/branches/[id]/page.tsx`
- NEW FILE: `src/app/branches/loading.tsx`
- NEW FILE: `src/app/branches/error.tsx`
- UPDATE FILE: `src/components/layout/sidebar.tsx`
- UPDATE FILE: `src/types/shop-users.ts`
- UPDATE FILE: `src/validations/shop-users.ts`
- UPDATE FILE: `src/components/shop-users/permission-grid.tsx`
- NEW FILE: `supabase/migrations/20260813_branch_management.sql`

## 5. Complete code file-by-file

==================================================
NEW FILE: src/types/branch.ts
==================================================

File: src/types/branch.ts

```ts
export type BranchPermissionAction = "view" | "create" | "update" | "delete";

export interface BranchPermissions {
  enabled: boolean;
  canView: boolean;
  canCreate: boolean;
  canUpdate: boolean;
  canDelete: boolean;
}

export interface BranchMembership {
  shopUserId: string;
  shopId: string;
  branchId: string | null;
  role: string;
  permissions: BranchPermissions;
}

export interface BranchAccessContext {
  userId: string;
  memberships: BranchMembership[];
}

export interface BranchShopOption {
  id: string;
  name: string;
}

export interface BranchRecord {
  id: string;
  shopId: string;
  shopName: string;
  name: string;
  code: string;
  mobile: string;
  email: string;
  address: string;
  city: string;
  state: string;
  postalCode: string;
  isMain: boolean;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface BranchFormValues {
  shopId: string;
  name: string;
  code: string;
  mobile: string;
  email: string;
  address: string;
  city: string;
  state: string;
  postalCode: string;
  isMain: boolean;
  isActive: boolean;
}

export interface BranchFilters {
  query?: string;
  shopId?: string;
  status?: "all" | "active" | "inactive";
  branchType?: "all" | "main" | "other";
  sort?: "name_asc" | "name_desc" | "created_desc" | "created_asc";
  page?: number;
  pageSize?: number;
}

export interface BranchListResult {
  rows: BranchRecord[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface BranchStats {
  total: number;
  active: number;
  inactive: number;
  main: number;
}

export interface BranchActionResult<T = undefined> {
  ok: boolean;
  message: string;
  data?: T;
  fieldErrors?: Record<string, string>;
}
```

==================================================
NEW FILE: src/validations/branch.ts
==================================================

File: src/validations/branch.ts

```ts
import type { BranchFormValues } from "@/types/branch";

export function validateBranchInput(values: BranchFormValues) {
  const errors: Record<string, string> = {};
  if (!values.shopId.trim()) errors.shopId = "Shop is required.";
  if (!values.name.trim()) errors.name = "Branch name is required.";
  if (values.code.trim().length > 30) errors.code = "Branch code must be 30 characters or fewer.";
  if (values.mobile.trim() && !/^\+?[0-9][0-9\s-]{7,18}$/.test(values.mobile.trim())) {
    errors.mobile = "Enter a valid mobile number.";
  }
  if (values.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email.trim())) {
    errors.email = "Enter a valid email address.";
  }
  if (values.postalCode.trim() && !/^[A-Za-z0-9 -]{3,12}$/.test(values.postalCode.trim())) {
    errors.postalCode = "Enter a valid postal code.";
  }
  return errors;
}
```

==================================================
NEW FILE: src/services/branches/auth.ts
==================================================

File: src/services/branches/auth.ts

```ts
import "server-only";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type {
  BranchAccessContext,
  BranchMembership,
  BranchPermissionAction,
  BranchPermissions,
} from "@/types/branch";

interface PermissionRow {
  permission_key: string;
  enabled: boolean | null;
  can_view: boolean | null;
  can_create: boolean | null;
  can_update: boolean | null;
  can_delete: boolean | null;
}

interface MembershipRow {
  id: string;
  shop_id: string;
  branch_id: string | null;
  role: string;
  shop_user_permissions: PermissionRow[] | null;
}

function effectivePermissions(role: string, rows: PermissionRow[] | null): BranchPermissions {
  if (role === "owner" || role === "admin") {
    return { enabled: true, canView: true, canCreate: true, canUpdate: true, canDelete: true };
  }

  const row = rows?.find((item) => item.permission_key === "branches");
  const enabled = Boolean(row?.enabled);
  return {
    enabled,
    canView: enabled && Boolean(row?.can_view),
    canCreate: enabled && Boolean(row?.can_create),
    canUpdate: enabled && Boolean(row?.can_update),
    canDelete: enabled && Boolean(row?.can_delete),
  };
}

export async function getBranchAccessContext(): Promise<BranchAccessContext> {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) redirect("/login");

  const { data, error } = await supabase
    .from("shop_users")
    .select(
      "id,shop_id,branch_id,role,shop_user_permissions(permission_key,enabled,can_view,can_create,can_update,can_delete)",
    )
    .eq("user_id", user.id)
    .eq("is_active", true)
    .is("deleted_at", null)
    .order("created_at", { ascending: true });

  if (error) {
    console.error("Branch access lookup failed", error);
    throw new Error("Unable to verify Branch Management access.");
  }
  if (!data?.length) throw new Error("No active shop is assigned to this account.");

  const memberships: BranchMembership[] = (data as MembershipRow[]).map((row) => ({
    shopUserId: row.id,
    shopId: row.shop_id,
    branchId: row.branch_id,
    role: row.role,
    permissions: effectivePermissions(row.role, row.shop_user_permissions),
  }));

  return { userId: user.id, memberships };
}

function allows(membership: BranchMembership, action: BranchPermissionAction) {
  if (action === "view") return membership.permissions.canView;
  if (action === "create") return membership.permissions.canCreate;
  if (action === "update") return membership.permissions.canUpdate;
  return membership.permissions.canDelete;
}

export async function requireAnyBranchPermission(action: BranchPermissionAction) {
  const context = await getBranchAccessContext();
  if (!context.memberships.some((membership) => allows(membership, action))) {
    throw new Error("You do not have permission to perform this action.");
  }
  return context;
}

export async function requireBranchPermissionForShop(action: BranchPermissionAction, shopId: string) {
  const context = await getBranchAccessContext();
  const membership = context.memberships.find((item) => item.shopId === shopId && allows(item, action));
  if (!membership) throw new Error("You are not authorized to manage branches for this shop.");
  return { context, membership };
}

export function canAccessBranch(membership: BranchMembership, branchId: string) {
  if (membership.role === "owner" || membership.role === "admin") return true;
  return membership.branchId === branchId;
}

export function visibleBranchScope(context: BranchAccessContext) {
  const unrestrictedShopIds = context.memberships
    .filter((membership) => (membership.role === "owner" || membership.role === "admin") && membership.permissions.canView)
    .map((membership) => membership.shopId);
  const branchIds = context.memberships
    .filter((membership) => membership.permissions.canView && membership.role !== "owner" && membership.role !== "admin")
    .map((membership) => membership.branchId)
    .filter((value): value is string => Boolean(value));
  return { unrestrictedShopIds: [...new Set(unrestrictedShopIds)], branchIds: [...new Set(branchIds)] };
}
```

==================================================
NEW FILE: src/services/branches/queries.ts
==================================================

File: src/services/branches/queries.ts

```ts
import "server-only";

import { createClient } from "@/lib/supabase/server";
import {
  canAccessBranch,
  getBranchAccessContext,
  requireAnyBranchPermission,
  visibleBranchScope,
} from "@/services/branches/auth";
import type {
  BranchFilters,
  BranchListResult,
  BranchRecord,
  BranchShopOption,
  BranchStats,
} from "@/types/branch";

interface ShopJoin { id: string; name: string }
interface BranchRow {
  id: string;
  shop_id: string;
  name: string;
  code: string | null;
  mobile: string | null;
  email: string | null;
  address: string | null;
  city: string | null;
  state: string | null;
  postal_code: string | null;
  is_main: boolean;
  is_active: boolean;
  created_at: string;
  updated_at: string;
  shops: ShopJoin | ShopJoin[] | null;
}

function oneShop(value: BranchRow["shops"]): ShopJoin | null {
  if (!value) return null;
  return Array.isArray(value) ? (value[0] ?? null) : value;
}

function mapBranch(row: BranchRow): BranchRecord {
  const shop = oneShop(row.shops);
  return {
    id: row.id,
    shopId: row.shop_id,
    shopName: shop?.name ?? "Shop",
    name: row.name,
    code: row.code ?? "",
    mobile: row.mobile ?? "",
    email: row.email ?? "",
    address: row.address ?? "",
    city: row.city ?? "",
    state: row.state ?? "",
    postalCode: row.postal_code ?? "",
    isMain: row.is_main,
    isActive: row.is_active,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function applyVisibleScope<T extends { in: Function; or: Function }>(query: T, unrestrictedShopIds: string[], branchIds: string[]) {
  if (unrestrictedShopIds.length && branchIds.length) {
    return query.or(`shop_id.in.(${unrestrictedShopIds.join(",")}),id.in.(${branchIds.join(",")})`) as T;
  }
  if (unrestrictedShopIds.length) return query.in("shop_id", unrestrictedShopIds) as T;
  if (branchIds.length) return query.in("id", branchIds) as T;
  return query.in("id", ["00000000-0000-0000-0000-000000000000"]) as T;
}

export async function getBranchShopOptions(): Promise<BranchShopOption[]> {
  const context = await requireAnyBranchPermission("view");
  const shopIds = [...new Set(context.memberships.filter((m) => m.permissions.canView).map((m) => m.shopId))];
  if (!shopIds.length) return [];
  const supabase = await createClient();
  const { data, error } = await supabase.from("shops").select("id,name").in("id", shopIds).order("name");
  if (error) throw new Error("Unable to load shops.");
  return (data ?? []).map((shop) => ({ id: shop.id, name: shop.name }));
}

export async function getBranchCreateShopOptions(): Promise<BranchShopOption[]> {
  const context = await requireAnyBranchPermission("create");
  const shopIds = [...new Set(context.memberships.filter((m) => m.permissions.canCreate).map((m) => m.shopId))];
  const supabase = await createClient();
  const { data, error } = await supabase.from("shops").select("id,name").in("id", shopIds).order("name");
  if (error) throw new Error("Unable to load shops.");
  return (data ?? []).map((shop) => ({ id: shop.id, name: shop.name }));
}

export async function getBranchList(filters: BranchFilters = {}): Promise<BranchListResult> {
  const context = await requireAnyBranchPermission("view");
  const { unrestrictedShopIds, branchIds } = visibleBranchScope(context);
  const supabase = await createClient();
  const pageSize = Math.min(Math.max(filters.pageSize ?? 10, 5), 50);
  const page = Math.max(filters.page ?? 1, 1);
  const from = (page - 1) * pageSize;
  const to = from + pageSize - 1;

  let query = supabase
    .from("branches")
    .select("id,shop_id,name,code,mobile,email,address,city,state,postal_code,is_main,is_active,created_at,updated_at,shops!branches_shop_id_fkey(id,name)", { count: "exact" });

  query = applyVisibleScope(query, unrestrictedShopIds, branchIds);

  const q = filters.query?.trim().replace(/[(),]/g, " ");
  if (q) query = query.or(`name.ilike.%${q}%,code.ilike.%${q}%,mobile.ilike.%${q}%,email.ilike.%${q}%,city.ilike.%${q}%`);
  if (filters.shopId && filters.shopId !== "all") query = query.eq("shop_id", filters.shopId);
  if (filters.status === "active") query = query.eq("is_active", true);
  if (filters.status === "inactive") query = query.eq("is_active", false);
  if (filters.branchType === "main") query = query.eq("is_main", true);
  if (filters.branchType === "other") query = query.eq("is_main", false);

  const sort = filters.sort ?? "name_asc";
  if (sort === "name_desc") query = query.order("name", { ascending: false });
  else if (sort === "created_desc") query = query.order("created_at", { ascending: false });
  else if (sort === "created_asc") query = query.order("created_at", { ascending: true });
  else query = query.order("name", { ascending: true });

  const { data, error, count } = await query.range(from, to);
  if (error) {
    console.error("Branch list query failed", error);
    throw new Error("Unable to load branches.");
  }

  const total = count ?? 0;
  return {
    rows: ((data ?? []) as unknown as BranchRow[]).map(mapBranch),
    total,
    page,
    pageSize,
    totalPages: Math.max(1, Math.ceil(total / pageSize)),
  };
}

export async function getBranchStats(): Promise<BranchStats> {
  const context = await requireAnyBranchPermission("view");
  const { unrestrictedShopIds, branchIds } = visibleBranchScope(context);
  const supabase = await createClient();

  const count = async (kind: "all" | "active" | "inactive" | "main") => {
    let query = supabase.from("branches").select("id", { count: "exact", head: true });
    query = applyVisibleScope(query, unrestrictedShopIds, branchIds);
    if (kind === "active") query = query.eq("is_active", true);
    if (kind === "inactive") query = query.eq("is_active", false);
    if (kind === "main") query = query.eq("is_main", true);
    const { count: value, error } = await query;
    if (error) throw error;
    return value ?? 0;
  };

  try {
    const [total, active, inactive, main] = await Promise.all([count("all"), count("active"), count("inactive"), count("main")]);
    return { total, active, inactive, main };
  } catch (error) {
    console.error("Branch stats failed", error);
    throw new Error("Unable to load branch statistics.");
  }
}

export async function getBranchById(id: string): Promise<BranchRecord | null> {
  const context = await getBranchAccessContext();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("branches")
    .select("id,shop_id,name,code,mobile,email,address,city,state,postal_code,is_main,is_active,created_at,updated_at,shops!branches_shop_id_fkey(id,name)")
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error("Unable to load branch details.");
  if (!data) return null;

  const row = data as unknown as BranchRow;
  const allowed = context.memberships.some(
    (item) => item.shopId === row.shop_id && item.permissions.canView && canAccessBranch(item, row.id),
  );
  if (!allowed) return null;
  return mapBranch(row);
}

export async function getBranchActivityStats(id: string) {
  const branch = await getBranchById(id);
  if (!branch) return null;
  const supabase = await createClient();

  const [{ count: users }, { count: invoices }, sales] = await Promise.all([
    supabase.from("shop_users").select("id", { count: "exact", head: true }).eq("branch_id", id).eq("is_active", true).is("deleted_at", null),
    supabase.from("invoices").select("id", { count: "exact", head: true }).eq("branch_id", id),
    supabase.from("invoices").select("grand_total").eq("branch_id", id).neq("status", "cancelled"),
  ]);

  const totalSales = (sales.data ?? []).reduce((sum, row) => sum + Number(row.grand_total ?? 0), 0);
  return { totalUsers: users ?? 0, totalInvoices: invoices ?? 0, totalSales };
}
```

==================================================
NEW FILE: src/services/branches/mutations.ts
==================================================

File: src/services/branches/mutations.ts

```ts
"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import {
  canAccessBranch,
  getBranchAccessContext,
  requireBranchPermissionForShop,
} from "@/services/branches/auth";
import { validateBranchInput } from "@/validations/branch";
import type { BranchActionResult, BranchFormValues } from "@/types/branch";

function normalize(values: BranchFormValues): BranchFormValues {
  return {
    ...values,
    shopId: values.shopId.trim(),
    name: values.name.trim(),
    code: values.code.trim().toUpperCase(),
    mobile: values.mobile.trim(),
    email: values.email.trim().toLowerCase(),
    address: values.address.trim(),
    city: values.city.trim(),
    state: values.state.trim(),
    postalCode: values.postalCode.trim(),
  };
}

function dbValues(values: BranchFormValues) {
  return {
    shop_id: values.shopId,
    name: values.name,
    code: values.code || null,
    mobile: values.mobile || null,
    email: values.email || null,
    address: values.address || null,
    city: values.city || null,
    state: values.state || null,
    postal_code: values.postalCode || null,
    is_main: values.isMain,
    is_active: values.isActive,
  };
}

function friendlyError(error: unknown, fallback: string) {
  const message = error instanceof Error ? error.message : String(error ?? "");
  if (/branches_shop_id_code|duplicate key|unique/i.test(message)) return "Branch code already exists for this shop.";
  if (/permission|policy|forbidden|not authorized/i.test(message)) return "You do not have permission to perform this action.";
  return fallback;
}

async function setMainBranch(branchId: string) {
  const supabase = await createClient();
  const { error } = await supabase.rpc("billnivo_set_main_branch", { p_branch_id: branchId });
  if (error) throw error;
}

async function authorizeExistingBranch(id: string, action: "update" | "delete") {
  const supabase = await createClient();
  const { data, error } = await supabase.from("branches").select("id,shop_id").eq("id", id).maybeSingle();
  if (error || !data) throw new Error("Branch could not be found.");
  const context = await getBranchAccessContext();
  const membership = context.memberships.find((item) => {
    if (item.shopId !== data.shop_id || !canAccessBranch(item, id)) return false;
    return action === "update" ? item.permissions.canUpdate : item.permissions.canDelete;
  });
  if (!membership) throw new Error("You are not authorized to manage this branch.");
  return { supabase, shopId: data.shop_id };
}

export async function createBranchAction(values: BranchFormValues): Promise<BranchActionResult<{ id: string }>> {
  const normalized = normalize(values);
  const fieldErrors = validateBranchInput(normalized);
  if (Object.keys(fieldErrors).length) return { ok: false, message: "Please correct the highlighted fields.", fieldErrors };

  try {
    await requireBranchPermissionForShop("create", normalized.shopId);
    const supabase = await createClient();
    const payload = { ...dbValues(normalized), is_main: false };
    const { data, error } = await supabase.from("branches").insert(payload).select("id").single();
    if (error || !data) {
      console.error("Create branch failed", error);
      return { ok: false, message: friendlyError(error, "Unable to save branch. Please try again.") };
    }
    if (normalized.isMain) {
      try { await setMainBranch(data.id); }
      catch (error) {
        await supabase.from("branches").delete().eq("id", data.id);
        console.error("Set main branch failed after insert", error);
        return { ok: false, message: friendlyError(error, "Unable to set the new branch as main. Please try again.") };
      }
    }
    revalidatePath("/branches");
    return { ok: true, message: "Branch added successfully", data: { id: data.id } };
  } catch (error) {
    return { ok: false, message: friendlyError(error, "Unable to save branch. Please try again.") };
  }
}

export async function updateBranchAction(id: string, values: BranchFormValues): Promise<BranchActionResult> {
  const normalized = normalize(values);
  const fieldErrors = validateBranchInput(normalized);
  if (Object.keys(fieldErrors).length) return { ok: false, message: "Please correct the highlighted fields.", fieldErrors };

  try {
    const { supabase, shopId } = await authorizeExistingBranch(id, "update");
    if (shopId !== normalized.shopId) {
      await requireBranchPermissionForShop("update", normalized.shopId);
    }
    const { error } = await supabase.from("branches").update({ ...dbValues(normalized), is_main: false }).eq("id", id);
    if (error) {
      console.error("Update branch failed", error);
      return { ok: false, message: friendlyError(error, "Unable to save branch. Please try again.") };
    }
    if (normalized.isMain) await setMainBranch(id);
    revalidatePath("/branches");
    revalidatePath(`/branches/${id}`);
    return { ok: true, message: "Branch updated successfully" };
  } catch (error) {
    return { ok: false, message: friendlyError(error, "Unable to save branch. Please try again.") };
  }
}

export async function setBranchActiveAction(id: string, active: boolean): Promise<BranchActionResult> {
  try {
    const { supabase } = await authorizeExistingBranch(id, active ? "update" : "delete");
    const { data: current } = await supabase.from("branches").select("is_main").eq("id", id).single();
    if (!active && current?.is_main) return { ok: false, message: "Set another main branch before deactivating this branch." };
    const { error } = await supabase.from("branches").update({ is_active: active }).eq("id", id);
    if (error) return { ok: false, message: friendlyError(error, "Unable to update branch status. Please try again.") };
    revalidatePath("/branches");
    revalidatePath(`/branches/${id}`);
    return { ok: true, message: active ? "Branch activated successfully" : "Branch deactivated successfully" };
  } catch (error) {
    return { ok: false, message: friendlyError(error, "Unable to update branch status. Please try again.") };
  }
}

export async function setMainBranchAction(id: string): Promise<BranchActionResult> {
  try {
    await authorizeExistingBranch(id, "update");
    await setMainBranch(id);
    revalidatePath("/branches");
    revalidatePath(`/branches/${id}`);
    return { ok: true, message: "Main branch updated successfully" };
  } catch (error) {
    return { ok: false, message: friendlyError(error, "Unable to change the main branch. Please try again.") };
  }
}
```

==================================================
NEW FILE: src/components/branches/branch-ui.tsx
==================================================

File: src/components/branches/branch-ui.tsx

```tsx
import { Building2, CheckCircle2, Crown, MapPin, XCircle } from "lucide-react";
import { cn } from "@/lib/utils";

export function BranchStatusBadge({ active }: { active: boolean }) {
  return <span className={cn("inline-flex items-center rounded-full px-2 py-0.5 text-[9px] font-semibold", active ? "bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-400" : "bg-rose-50 text-rose-600 dark:bg-rose-500/10 dark:text-rose-400")}>{active ? "Active" : "Inactive"}</span>;
}

export function BranchTypeBadge({ main }: { main: boolean }) {
  return main ? <span className="inline-flex items-center gap-1 rounded-full bg-violet-50 px-2 py-0.5 text-[9px] font-semibold text-violet-600 dark:bg-violet-500/10 dark:text-violet-300"><Crown className="size-2.5" />Main Branch</span> : <span className="text-[9px] text-slate-500 dark:text-slate-400">Sales Branch</span>;
}

export function BranchStatCard({ label, value, note, tone = "indigo", icon: Icon = Building2 }: { label: string; value: number; note: string; tone?: "indigo" | "emerald" | "rose" | "violet"; icon?: typeof Building2 }) {
  const toneClass = { indigo: "bg-indigo-50 text-indigo-600 dark:bg-indigo-500/10 dark:text-indigo-300", emerald: "bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-300", rose: "bg-rose-50 text-rose-600 dark:bg-rose-500/10 dark:text-rose-300", violet: "bg-violet-50 text-violet-600 dark:bg-violet-500/10 dark:text-violet-300" }[tone];
  return <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-[#0b1c29]"><div className="flex items-start gap-3"><span className={cn("grid size-9 place-items-center rounded-lg", toneClass)}><Icon className="size-4" /></span><div><p className="text-[10px] text-slate-500 dark:text-slate-400">{label}</p><p className="mt-1 text-xl font-semibold tracking-tight">{String(value).padStart(2, "0")}</p><p className="mt-0.5 text-[9px] text-slate-400">{note}</p></div></div></div>;
}

export function DetailRow({ label, children }: { label: string; children: React.ReactNode }) {
  return <div><p className="text-[9px] text-slate-400">{label}</p><div className="mt-1 text-[11px] font-medium text-slate-700 dark:text-slate-200">{children || "—"}</div></div>;
}

export const BranchIcons = { Building2, CheckCircle2, XCircle, Crown, MapPin };
```

==================================================
NEW FILE: src/components/branches/branch-filters.tsx
==================================================

File: src/components/branches/branch-filters.tsx

```tsx
"use client";

import { Search } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Input, Select } from "@/components/ui/primitives";
import type { BranchShopOption } from "@/types/branch";

function setParam(params: URLSearchParams, key: string, value: string) {
  if (!value || value === "all") params.delete(key);
  else params.set(key, value);
  params.delete("page");
}

export function BranchFilters({ shops }: { shops: BranchShopOption[] }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const update = (key: string, value: string) => {
    const params = new URLSearchParams(searchParams.toString());
    setParam(params, key, value);
    const query = params.toString();
    router.push(query ? `${pathname}?${query}` : pathname);
  };

  return (
    <div className="grid min-w-0 gap-2 rounded-xl border border-slate-200 bg-white p-3 shadow-sm dark:border-slate-800 dark:bg-[#0b1c29] sm:grid-cols-2 xl:grid-cols-[minmax(260px,1fr)_180px_150px_160px_150px]">
      <label className="relative min-w-0 sm:col-span-2 xl:col-span-1">
        <span className="sr-only">Search branches</span>
        <Search className="pointer-events-none absolute left-3 top-1/2 z-10 size-3.5 -translate-y-1/2 text-slate-400" />
        <Input
          defaultValue={searchParams.get("query") ?? ""}
          onKeyDown={(event) => {
            if (event.key === "Enter") update("query", event.currentTarget.value.trim());
          }}
          placeholder="Search name, code, mobile, email or city..."
          className="h-9 pl-9 text-[11px]"
        />
      </label>

      <Select
        aria-label="Filter by shop"
        value={searchParams.get("shopId") ?? "all"}
        onChange={(event) => update("shopId", event.target.value)}
        className="h-9 text-[11px]"
      >
        <option value="all">All Shops</option>
        {shops.map((shop) => <option value={shop.id} key={shop.id}>{shop.name}</option>)}
      </Select>

      <Select
        aria-label="Filter by status"
        value={searchParams.get("status") ?? "all"}
        onChange={(event) => update("status", event.target.value)}
        className="h-9 text-[11px]"
      >
        <option value="all">All Status</option>
        <option value="active">Active</option>
        <option value="inactive">Inactive</option>
      </Select>

      <Select
        aria-label="Filter by branch type"
        value={searchParams.get("branchType") ?? "all"}
        onChange={(event) => update("branchType", event.target.value)}
        className="h-9 text-[11px]"
      >
        <option value="all">All Types</option>
        <option value="main">Main Branch</option>
        <option value="other">Other Branch</option>
      </Select>

      <Select
        aria-label="Sort branches"
        value={searchParams.get("sort") ?? "name_asc"}
        onChange={(event) => update("sort", event.target.value)}
        className="h-9 text-[11px]"
      >
        <option value="name_asc">Name A-Z</option>
        <option value="name_desc">Name Z-A</option>
        <option value="created_desc">Newest</option>
        <option value="created_asc">Oldest</option>
      </Select>
    </div>
  );
}
```

==================================================
NEW FILE: src/components/branches/branch-pagination.tsx
==================================================

File: src/components/branches/branch-pagination.tsx

```tsx
"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

export function BranchPagination({ page, totalPages, total, pageSize }: { page: number; totalPages: number; total: number; pageSize: number }) {
  const router = useRouter(); const pathname = usePathname(); const searchParams = useSearchParams();
  const go = (next: number) => { const params = new URLSearchParams(searchParams.toString()); params.set("page", String(next)); router.push(`${pathname}?${params.toString()}`); };
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1; const to = Math.min(page * pageSize, total);
  return <div className="flex flex-col gap-3 border-t border-slate-200 px-4 py-3 text-[10px] text-slate-500 dark:border-slate-800 sm:flex-row sm:items-center sm:justify-between"><span>Showing {from} to {to} of {total} branches</span><div className="flex items-center gap-1"><button disabled={page <= 1} onClick={() => go(page - 1)} className="grid size-7 place-items-center rounded border border-slate-200 disabled:opacity-40 dark:border-slate-700"><ChevronLeft className="size-3" /></button><span className="grid size-7 place-items-center rounded bg-indigo-600 font-semibold text-white">{page}</span><button disabled={page >= totalPages} onClick={() => go(page + 1)} className="grid size-7 place-items-center rounded border border-slate-200 disabled:opacity-40 dark:border-slate-700"><ChevronRight className="size-3" /></button></div></div>;
}
```

==================================================
NEW FILE: src/components/branches/branch-status-dialog.tsx
==================================================

File: src/components/branches/branch-status-dialog.tsx

```tsx
"use client";

import { AlertTriangle, Crown, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { useBillnivo } from "@/providers/billnivo-provider";
import { setBranchActiveAction, setMainBranchAction } from "@/services/branches/mutations";

export function BranchConfirmDialog({ branchId, mode, onClose }: { branchId: string; mode: "deactivate" | "activate" | "main"; onClose: () => void }) {
  const router = useRouter();
  const { addToast } = useBillnivo();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");
  const title = mode === "main" ? "Change Main Branch?" : mode === "deactivate" ? "Deactivate Branch?" : "Activate Branch?";
  const copy = mode === "main" ? "This branch will become the new main branch for its shop." : `Are you sure you want to ${mode} this branch?`;
  const button = mode === "main" ? "Confirm" : mode === "deactivate" ? "Deactivate" : "Activate";

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !pending) onClose();
    };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [onClose, pending]);

  const run = () => startTransition(async () => {
    setError("");
    const result = mode === "main" ? await setMainBranchAction(branchId) : await setBranchActiveAction(branchId, mode === "activate");
    if (!result.ok) {
      setError(result.message);
      addToast(result.message || "Something went wrong. Please try again.", "error");
      return;
    }
    addToast(result.message, "success");
    onClose();
    router.refresh();
  });

  return (
    <div className="fixed inset-0 z-[130] flex items-end justify-center overflow-y-auto bg-slate-950/60 p-0 backdrop-blur-[2px] sm:items-center sm:p-4" onMouseDown={(event) => { if (event.target === event.currentTarget && !pending) onClose(); }}>
      <div role="dialog" aria-modal="true" aria-labelledby="branch-confirm-title" className="w-full max-w-[420px] max-h-[calc(100dvh-1rem)] overflow-y-auto rounded-t-2xl border border-slate-200 bg-white p-4 shadow-2xl dark:border-slate-700 dark:bg-[#102331] sm:rounded-2xl sm:p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-start gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-full bg-amber-50 text-amber-500 dark:bg-amber-500/10">{mode === "main" ? <Crown className="size-4" /> : <AlertTriangle className="size-4" />}</span>
            <div className="min-w-0">
              <h3 id="branch-confirm-title" className="text-sm font-semibold text-slate-900 dark:text-white">{title}</h3>
              <p className="mt-1 text-[11px] leading-5 text-slate-500 dark:text-slate-400">{copy}</p>
            </div>
          </div>
          <button type="button" aria-label="Close dialog" disabled={pending} onClick={onClose} className="grid size-8 shrink-0 place-items-center rounded-lg text-slate-500 hover:bg-slate-100 disabled:opacity-50 dark:text-slate-300 dark:hover:bg-slate-800"><X className="size-4" /></button>
        </div>

        {error && <p role="alert" className="mt-4 break-words rounded-lg bg-rose-50 p-3 text-[11px] text-rose-600 dark:bg-rose-500/10 dark:text-rose-300">{error}</p>}

        <div className="mt-5 grid grid-cols-2 gap-2 sm:flex sm:justify-end">
          <button type="button" disabled={pending} onClick={onClose} className="h-10 rounded-lg border border-slate-200 px-4 text-[11px] font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800">Cancel</button>
          <button type="button" disabled={pending} onClick={run} className={mode === "deactivate" ? "h-10 rounded-lg bg-rose-600 px-4 text-[11px] font-semibold text-white hover:bg-rose-700 disabled:opacity-60" : "h-10 rounded-lg bg-gradient-to-r from-indigo-600 to-violet-600 px-4 text-[11px] font-semibold text-white hover:from-indigo-700 hover:to-violet-700 disabled:opacity-60"}>{pending ? "Saving..." : button}</button>
        </div>
      </div>
    </div>
  );
}
```

==================================================
NEW FILE: src/components/branches/branch-form.tsx
==================================================

File: src/components/branches/branch-form.tsx

```tsx
"use client";

import { ArrowLeft, LoaderCircle } from "lucide-react";
import { useRouter } from "next/navigation";
import { FormEvent, useState, useTransition } from "react";
import { Input as UiInput, Select, Switch } from "@/components/ui/primitives";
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

function BranchInput({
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

      <UiInput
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

                <Select
                  value={values.shopId}
                  onChange={(event) => set("shopId", event.target.value)}
                  className={errors.shopId ? "h-10 border-rose-400 text-[11px] dark:border-rose-500" : "h-10 text-[11px]"}
                >
                  {shops.map((shop) => (
                    <option key={shop.id} value={shop.id}>
                      {shop.name}
                    </option>
                  ))}
                </Select>

                {errors.shopId && (
                  <span className="mt-1 block text-[9px] text-rose-500">
                    {errors.shopId}
                  </span>
                )}
              </label>

              <BranchInput
                label="Branch Name"
                name="name"
                value={values.name}
                onChange={set}
                error={errors.name}
                required
                placeholder="Chennai Main Branch"
              />

              <BranchInput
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
              <BranchInput
                label="Mobile Number"
                name="mobile"
                value={values.mobile}
                onChange={set}
                error={errors.mobile}
                placeholder="+91 98765 41230"
              />

              <BranchInput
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
                <BranchInput
                  label="Address"
                  name="address"
                  value={values.address}
                  onChange={set}
                  error={errors.address}
                  placeholder="123, Velachery Main Road"
                />
              </div>

              <BranchInput
                label="City"
                name="city"
                value={values.city}
                onChange={set}
                error={errors.city}
                placeholder="Chennai"
              />

              <BranchInput
                label="State"
                name="state"
                value={values.state}
                onChange={set}
                error={errors.state}
                placeholder="Tamil Nadu"
              />

              <BranchInput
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
NEW FILE: src/components/branches/branch-table.tsx
==================================================

File: src/components/branches/branch-table.tsx

```tsx
"use client";

import { Crown, EllipsisVertical, Eye, Pencil, Power, UserRoundCog } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { BranchConfirmDialog } from "@/components/branches/branch-status-dialog";
import { BranchStatusBadge, BranchTypeBadge } from "@/components/branches/branch-ui";
import { FloatingActionMenu, floatingMenuDangerClass, floatingMenuItemClass } from "@/components/ui/floating-action-menu";
import type { BranchRecord } from "@/types/branch";

export function BranchTable({ rows, permissionsByShop }: { rows: BranchRecord[]; permissionsByShop: Record<string, { canUpdate: boolean; canDelete: boolean }> }) {
  const [menu, setMenu] = useState<string | null>(null);
  const [dialog, setDialog] = useState<{ id: string; mode: "activate" | "deactivate" | "main" } | null>(null);

  if (!rows.length) {
    return <div className="grid min-h-[310px] place-items-center p-8 text-center"><div><div className="mx-auto grid size-16 place-items-center rounded-2xl bg-indigo-50 text-indigo-600 dark:bg-indigo-500/10"><Crown className="size-7" /></div><h3 className="mt-4 text-sm font-semibold">No branches found</h3><p className="mt-1 text-[10px] text-slate-400">Add your first branch to start managing business locations.</p><Link href="/branches/add" className="mt-4 inline-flex h-9 items-center rounded-md bg-gradient-to-r from-indigo-600 to-violet-600 px-4 text-[10px] font-semibold text-white">+ Add Branch</Link></div></div>;
  }

  return <>
    <div className="hidden overflow-x-auto md:block">
      <table className="w-full min-w-[980px] text-left">
        <thead className="border-y border-slate-200 bg-slate-50 text-[9px] uppercase tracking-wide text-slate-400 dark:border-slate-800 dark:bg-[#0d2130]"><tr><th className="px-4 py-3">Branch</th><th>Code</th><th>Shop</th><th>Contact</th><th>Location</th><th>Branch Type</th><th>Status</th><th className="pr-4 text-right">Actions</th></tr></thead>
        <tbody>{rows.map((branch) => {
          const permission = permissionsByShop[branch.shopId] ?? { canUpdate: false, canDelete: false };
          return <tr key={branch.id} className="border-b border-slate-100 text-[10px] last:border-0 dark:border-slate-800">
            <td className="px-4 py-3"><Link href={`/branches/${branch.id}`} className="font-semibold text-slate-700 hover:text-indigo-600 dark:text-slate-200">{branch.name}</Link><div className="mt-1"><BranchTypeBadge main={branch.isMain} /></div></td>
            <td className="text-slate-500">{branch.code || "—"}</td>
            <td>{branch.shopName}</td>
            <td><div>{branch.mobile || "—"}</div><div className="mt-0.5 text-[9px] text-slate-400">{branch.email || "—"}</div></td>
            <td>{[branch.city, branch.state].filter(Boolean).join(", ") || "—"}</td>
            <td><BranchTypeBadge main={branch.isMain} /></td>
            <td><BranchStatusBadge active={branch.isActive} /></td>
            <td className="pr-4 text-right">
              <FloatingActionMenu
                open={menu === branch.id}
                onOpenChange={(open) => setMenu(open ? branch.id : null)}
                width={176}
                trigger={<button type="button" aria-label={`Actions for ${branch.name}`} onClick={() => setMenu(menu === branch.id ? null : branch.id)} className="grid size-8 place-items-center rounded-lg border border-slate-200 bg-white text-slate-500 transition hover:border-indigo-300 hover:text-indigo-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"><EllipsisVertical className="size-3.5" /></button>}
              >
                <Link href={`/branches/${branch.id}`} onClick={() => setMenu(null)} className={floatingMenuItemClass}><Eye className="size-3.5" />View</Link>
                {permission.canUpdate && <Link href={`/branches/${branch.id}/edit`} onClick={() => setMenu(null)} className={floatingMenuItemClass}><Pencil className="size-3.5" />Edit</Link>}
                <Link href={`/settings/shop-users?branchId=${branch.id}`} onClick={() => setMenu(null)} className={floatingMenuItemClass}><UserRoundCog className="size-3.5" />Manage Users</Link>
                {permission.canUpdate && !branch.isMain && <button type="button" onClick={() => { setDialog({ id: branch.id, mode: "main" }); setMenu(null); }} className={floatingMenuItemClass}><Crown className="size-3.5" />Set as Main</button>}
                {(permission.canUpdate || permission.canDelete) && !branch.isMain && <button type="button" onClick={() => { setDialog({ id: branch.id, mode: branch.isActive ? "deactivate" : "activate" }); setMenu(null); }} className={floatingMenuDangerClass}><Power className="size-3.5" />{branch.isActive ? "Deactivate" : "Activate"}</button>}
              </FloatingActionMenu>
            </td>
          </tr>;
        })}</tbody>
      </table>
    </div>

    <div className="space-y-2 p-3 md:hidden">{rows.map((branch) => <Link key={branch.id} href={`/branches/${branch.id}`} className="block min-w-0 rounded-xl border border-slate-200 bg-white p-3 shadow-sm dark:border-slate-700 dark:bg-slate-900/50"><div className="flex min-w-0 items-start justify-between gap-3"><div className="min-w-0"><p className="truncate text-[11px] font-semibold">{branch.name}</p><p className="mt-1 truncate text-[9px] text-slate-400">{branch.code || "No code"} • {branch.shopName}</p></div><BranchStatusBadge active={branch.isActive} /></div><p className="mt-2 truncate text-[9px] text-slate-500">{[branch.city, branch.state].filter(Boolean).join(", ") || "No location"}</p></Link>)}</div>
    {dialog && <BranchConfirmDialog branchId={dialog.id} mode={dialog.mode} onClose={() => setDialog(null)} />}
  </>;
}
```

==================================================
NEW FILE: src/components/branches/branch-detail-actions.tsx
==================================================

File: src/components/branches/branch-detail-actions.tsx

```tsx
"use client";

import { Crown, Pencil, Power, UserRoundCog } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { BranchConfirmDialog } from "@/components/branches/branch-status-dialog";
import type { BranchRecord } from "@/types/branch";

export function BranchDetailActions({ branch, canUpdate, canDelete }: { branch: BranchRecord; canUpdate: boolean; canDelete: boolean }) {
  const [mode, setMode] = useState<"main" | "activate" | "deactivate" | null>(null);

  return <>
    <div className="flex flex-wrap gap-2">
      {canUpdate && <Link href={`/branches/${branch.id}/edit`} className="inline-flex h-9 items-center gap-2 rounded-md bg-gradient-to-r from-indigo-600 to-violet-600 px-4 text-[10px] font-semibold text-white"><Pencil className="size-3"/>Edit Branch</Link>}
      <Link href={`/settings/shop-users?branchId=${branch.id}`} className="inline-flex h-9 items-center gap-2 rounded-md border border-slate-200 px-4 text-[10px] font-medium dark:border-slate-700"><UserRoundCog className="size-3"/>Manage Users</Link>
      {canUpdate && !branch.isMain && <button type="button" onClick={() => setMode("main")} className="inline-flex h-9 items-center gap-2 rounded-md border border-slate-200 px-4 text-[10px] font-medium dark:border-slate-700"><Crown className="size-3"/>Set as Main Branch</button>}
      {(canUpdate || canDelete) && !branch.isMain && <button type="button" onClick={() => setMode(branch.isActive ? "deactivate" : "activate")} className="inline-flex h-9 items-center gap-2 rounded-md border border-rose-200 px-4 text-[10px] font-medium text-rose-600 dark:border-rose-900 dark:text-rose-400"><Power className="size-3"/>{branch.isActive ? "Deactivate" : "Activate"}</button>}
    </div>
    {mode && <BranchConfirmDialog branchId={branch.id} mode={mode} onClose={() => setMode(null)} />}
  </>;
}
```

==================================================
NEW FILE: src/app/branches/page.tsx
==================================================

File: src/app/branches/page.tsx

```tsx
import { Building2, CheckCircle2, Crown, Plus, XCircle } from "lucide-react";
import Link from "next/link";
import { BranchFilters } from "@/components/branches/branch-filters";
import { BranchPagination } from "@/components/branches/branch-pagination";
import { BranchTable } from "@/components/branches/branch-table";
import { BranchStatCard } from "@/components/branches/branch-ui";
import { requireAnyBranchPermission } from "@/services/branches/auth";
import { getBranchList, getBranchShopOptions, getBranchStats } from "@/services/branches/queries";

export default async function BranchesPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const context = await requireAnyBranchPermission("view");
  const params = await searchParams;
  const value = (key: string) => typeof params[key] === "string" ? String(params[key]) : undefined;
  const filters = { query: value("query"), shopId: value("shopId"), status: value("status") as "all" | "active" | "inactive" | undefined, branchType: value("branchType") as "all" | "main" | "other" | undefined, sort: value("sort") as "name_asc" | "name_desc" | "created_desc" | "created_asc" | undefined, page: Number(value("page") ?? 1), pageSize: 10 };
  const [list, stats, shops] = await Promise.all([getBranchList(filters), getBranchStats(), getBranchShopOptions()]);
  const memberships = context.memberships.filter((m) => m.permissions.canView);
  const canCreate = context.memberships.some((m) => m.permissions.canCreate);
  const permissionsByShop = Object.fromEntries(
    [...new Set(list.rows.map((row) => row.shopId))].map((shopId) => {
      const shopMemberships = context.memberships.filter((m) => m.shopId === shopId);
      return [shopId, { canUpdate: shopMemberships.some((m) => m.permissions.canUpdate), canDelete: shopMemberships.some((m) => m.permissions.canDelete) }];
    }),
  );
  return <div className="p-4 sm:p-6"><div className="mx-auto max-w-[1450px]"><div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"><div><h1 className="text-xl font-semibold tracking-tight">Branch Management</h1><p className="mt-1 text-[10px] text-slate-500 dark:text-slate-400">Manage your business locations and branches.</p></div>{canCreate && <Link href="/branches/add" className="inline-flex h-9 items-center justify-center gap-2 rounded-md bg-gradient-to-r from-indigo-600 to-violet-600 px-4 text-[10px] font-semibold text-white shadow-sm"><Plus className="size-3.5" />Add Branch</Link>}</div>
  <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4"><BranchStatCard label="Total Branches" value={stats.total} note="All locations" icon={Building2} /><BranchStatCard label="Active Branches" value={stats.active} note={stats.total ? `${Math.round((stats.active / stats.total) * 100)}% of total` : "0% of total"} tone="emerald" icon={CheckCircle2} /><BranchStatCard label="Inactive Branches" value={stats.inactive} note={stats.total ? `${Math.round((stats.inactive / stats.total) * 100)}% of total` : "0% of total"} tone="rose" icon={XCircle} /><BranchStatCard label="Main Branch" value={stats.main} note="Primary location" tone="violet" icon={Crown} /></div>
  <div className="mt-4"><BranchFilters shops={shops} /></div><div className="mt-3 overflow-visible rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-[#0b1c29]"><BranchTable rows={list.rows} permissionsByShop={permissionsByShop} /><BranchPagination page={list.page} totalPages={list.totalPages} total={list.total} pageSize={list.pageSize} /></div></div></div>;
}
```

==================================================
NEW FILE: src/app/branches/add/page.tsx
==================================================

File: src/app/branches/add/page.tsx

```tsx
import { BranchForm } from "@/components/branches/branch-form";
import { requireAnyBranchPermission } from "@/services/branches/auth";
import { getBranchCreateShopOptions } from "@/services/branches/queries";

export default async function AddBranchPage() {
  await requireAnyBranchPermission("create");
  const shops = await getBranchCreateShopOptions();
  return <BranchForm shops={shops} />;
}
```

==================================================
NEW FILE: src/app/branches/[id]/edit/page.tsx
==================================================

File: src/app/branches/[id]/edit/page.tsx

```tsx
import { notFound } from "next/navigation";
import { BranchForm } from "@/components/branches/branch-form";
import { requireAnyBranchPermission } from "@/services/branches/auth";
import { getBranchById, getBranchCreateShopOptions } from "@/services/branches/queries";

export default async function EditBranchPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAnyBranchPermission("update");
  const { id } = await params;
  const [branch, shops] = await Promise.all([getBranchById(id), getBranchCreateShopOptions()]);
  if (!branch) notFound();
  if (!shops.some((shop) => shop.id === branch.shopId)) shops.push({ id: branch.shopId, name: branch.shopName });
  return <BranchForm shops={shops} branch={branch} />;
}
```

==================================================
NEW FILE: src/app/branches/[id]/page.tsx
==================================================

File: src/app/branches/[id]/page.tsx

```tsx
import { CalendarDays, MapPin, ReceiptIndianRupee, UsersRound } from "lucide-react";
import { notFound } from "next/navigation";
import { BranchDetailActions } from "@/components/branches/branch-detail-actions";
import { BranchStatusBadge, BranchTypeBadge, DetailRow } from "@/components/branches/branch-ui";
import { getBranchAccessContext } from "@/services/branches/auth";
import { getBranchActivityStats, getBranchById } from "@/services/branches/queries";

const money = (value: number) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(value);

export default async function BranchDetailsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [branch, access, stats] = await Promise.all([getBranchById(id), getBranchAccessContext(), getBranchActivityStats(id)]);
  if (!branch) notFound();
  const shopMemberships = access.memberships.filter((m) => m.shopId === branch.shopId);
  const canUpdate = shopMemberships.some((m) => m.permissions.canUpdate);
  const canDelete = shopMemberships.some((m) => m.permissions.canDelete);
  return <div className="p-4 sm:p-6"><div className="mx-auto max-w-6xl"><div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"><div><div className="flex flex-wrap items-center gap-2"><h1 className="text-xl font-semibold">{branch.name}</h1><BranchStatusBadge active={branch.isActive} /><BranchTypeBadge main={branch.isMain} /></div><p className="mt-1 text-[10px] text-slate-400">Branch details and information</p></div><BranchDetailActions branch={branch} canUpdate={canUpdate} canDelete={canDelete} /></div>
  <div className="mt-5 grid gap-4 lg:grid-cols-[220px_1fr]"><div className="grid min-h-[210px] place-items-center rounded-xl border border-slate-200 bg-gradient-to-br from-indigo-50 to-violet-50 text-indigo-600 dark:border-slate-800 dark:from-indigo-500/10 dark:to-violet-500/10"><MapPin className="size-20" /></div><div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-[#0b1c29]"><div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3"><DetailRow label="Shop Name">{branch.shopName}</DetailRow><DetailRow label="Branch Code">{branch.code}</DetailRow><DetailRow label="Mobile Number">{branch.mobile}</DetailRow><DetailRow label="Email Address">{branch.email}</DetailRow><DetailRow label="Address">{branch.address}</DetailRow><DetailRow label="City">{branch.city}</DetailRow><DetailRow label="State">{branch.state}</DetailRow><DetailRow label="Postal Code">{branch.postalCode}</DetailRow><DetailRow label="Created Date">{new Date(branch.createdAt).toLocaleString("en-IN")}</DetailRow><DetailRow label="Updated Date">{new Date(branch.updatedAt).toLocaleString("en-IN")}</DetailRow></div></div></div>
  <div className="mt-4 grid gap-3 sm:grid-cols-3"><div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#0b1c29]"><UsersRound className="size-4 text-indigo-500" /><p className="mt-3 text-[9px] text-slate-400">Total Users</p><p className="mt-1 text-lg font-semibold">{stats?.totalUsers ?? 0}</p></div><div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#0b1c29]"><CalendarDays className="size-4 text-emerald-500" /><p className="mt-3 text-[9px] text-slate-400">Total Invoices</p><p className="mt-1 text-lg font-semibold">{stats?.totalInvoices ?? 0}</p></div><div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#0b1c29]"><ReceiptIndianRupee className="size-4 text-violet-500" /><p className="mt-3 text-[9px] text-slate-400">Total Sales</p><p className="mt-1 text-lg font-semibold">{money(stats?.totalSales ?? 0)}</p></div></div></div></div>;
}
```

==================================================
NEW FILE: src/app/branches/loading.tsx
==================================================

File: src/app/branches/loading.tsx

```tsx
export default function Loading() { return <div className="p-6"><div className="mx-auto max-w-[1450px] animate-pulse"><div className="h-7 w-48 rounded bg-slate-200 dark:bg-slate-800" /><div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{Array.from({ length: 4 }).map((_, i) => <div key={i} className="h-24 rounded-xl bg-slate-200 dark:bg-slate-800" />)}</div><div className="mt-4 h-12 rounded-xl bg-slate-200 dark:bg-slate-800" /><div className="mt-3 h-80 rounded-xl bg-slate-200 dark:bg-slate-800" /></div></div>; }
```

==================================================
NEW FILE: src/app/branches/error.tsx
==================================================

File: src/app/branches/error.tsx

```tsx
"use client";

import { ModuleErrorState } from "@/components/ui/module-error-state";

export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <ModuleErrorState title="Unable to load branches" reset={reset} />;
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
UPDATE FILE: src/types/shop-users.ts
==================================================

File: src/types/shop-users.ts

```ts
export type ShopRole =
  | "owner"
  | "admin"
  | "manager"
  | "cashier"
  | "inventory"
  | "accountant";

export type UserStatus = "active" | "inactive";
export type AccessType = "password" | "invitation";

export type PermissionKey =
  | "dashboard"
  | "counters"
  | "purchases"
  | "stock"
  | "pos"
  | "customers"
  | "expenses"
  | "profit"
  | "reports"
  | "settings";

export interface PermissionValue {
  key: PermissionKey;
  enabled: boolean;
}

export interface ShopContext {
  userId: string;
  shopUserId: string;
  shopId: string;
  branchId: string | null;
  role: ShopRole;
}

export interface ShopProfileRecord {
  id: string;
  name: string;
  ownerName: string;
  businessType: string;
  mobile: string;
  email: string;
  gstNumber: string;
  taxNumber: string;
  address: string;
  city: string;
  state: string;
  country: string;
  postalCode: string;
  currency: string;
  financialYearStart: string;
  invoicePrefix: string;
  timezone: string;
  logoUrl: string | null;
  status: "active" | "inactive" | "suspended";
}

export interface BranchOption {
  id: string;
  name: string;
  code: string | null;
  isMain: boolean;
}

export interface StaffUser {
  id: string;
  userId: string;
  fullName: string;
  mobile: string;
  email: string;
  role: ShopRole;
  branchId: string | null;
  branchName: string;
  status: UserStatus;
  lastLoginAt: string | null;
  accessType: AccessType;
  permissions: PermissionValue[];
}

export interface StaffStats {
  totalUsers: number;
  activeUsers: number;
  cashiers: number;
  managers: number;
}

export interface StaffListResult {
  rows: StaffUser[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface StaffFilters {
  query?: string;
  role?: ShopRole | "all";
  status?: UserStatus | "all";
  page?: number;
  pageSize?: number;
}

export interface StaffFormInput {
  id?: string;
  fullName: string;
  mobile: string;
  email: string;
  role: ShopRole;
  branchId: string | null;
  status: UserStatus;
  accessType: AccessType;
  password?: string;
  permissions: PermissionValue[];
}

export interface ActionResult<T = undefined> {
  ok: boolean;
  message: string;
  data?: T;
  fieldErrors?: Record<string, string>;
}
```

==================================================
UPDATE FILE: src/validations/shop-users.ts
==================================================

File: src/validations/shop-users.ts

```ts
import type {
  PermissionKey,
  PermissionValue,
  ShopRole,
  StaffFormInput,
} from "@/types/shop-users";

export const ROLE_OPTIONS: Array<{ value: ShopRole; label: string }> = [
  { value: "owner", label: "Owner" },
  { value: "admin", label: "Admin" },
  { value: "manager", label: "Manager" },
  { value: "cashier", label: "Cashier" },
  { value: "inventory", label: "Inventory Staff" },
  { value: "accountant", label: "Accountant" },
];

export const PERMISSION_OPTIONS: Array<{ key: PermissionKey; label: string }> = [
  { key: "dashboard", label: "Dashboard" },
  { key: "counters", label: "Counters" },
  { key: "purchases", label: "Purchases" },
  { key: "stock", label: "Stock" },
  { key: "pos", label: "POS" },
  { key: "customers", label: "Customers" },
  { key: "expenses", label: "Expenses" },
  { key: "profit", label: "Profit" },
  { key: "reports", label: "Reports" },
  { key: "settings", label: "Settings" },
];

const roleDefaults: Record<ShopRole, PermissionKey[]> = {
  owner: PERMISSION_OPTIONS.map((item) => item.key),
  admin: PERMISSION_OPTIONS.map((item) => item.key),
  manager: [
    "dashboard",
    "counters",
    "purchases",
    "stock",
    "pos",
    "customers",
    "expenses",
    "reports",
  ],
  cashier: ["dashboard", "counters", "pos", "customers"],
  inventory: ["dashboard", "purchases", "stock"],
  accountant: ["dashboard", "purchases", "expenses", "profit", "reports"],
};

export function permissionsForRole(role: ShopRole): PermissionValue[] {
  const enabled = new Set(roleDefaults[role]);
  return PERMISSION_OPTIONS.map(({ key }) => ({ key, enabled: enabled.has(key) }));
}

export function normalizePermissions(values: PermissionValue[]): PermissionValue[] {
  const current = new Map(values.map((item) => [item.key, Boolean(item.enabled)]));
  return PERMISSION_OPTIONS.map(({ key }) => ({ key, enabled: current.get(key) ?? false }));
}

export function validateStaffInput(input: StaffFormInput, creating: boolean) {
  const errors: Record<string, string> = {};
  const email = input.email.trim().toLowerCase();
  const mobile = input.mobile.trim();

  if (!input.fullName.trim()) errors.fullName = "Full name is required.";
  if (!mobile) errors.mobile = "Mobile number is required.";
  if (mobile && !/^\+?[0-9][0-9\s-]{7,18}$/.test(mobile)) {
    errors.mobile = "Enter a valid mobile number.";
  }
  if (!email) errors.email = "Email is required.";
  else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    errors.email = "Enter a valid email address.";
  }
  if (!ROLE_OPTIONS.some((item) => item.value === input.role)) errors.role = "Select a valid role.";
  if (!input.branchId) errors.branchId = "Branch is required.";
  if (creating && input.accessType === "password") {
    if (!input.password || input.password.length < 8) {
      errors.password = "Initial password must contain at least 8 characters.";
    }
  }

  return errors;
}

export function validateShopFields(input: Record<string, string>) {
  const errors: Record<string, string> = {};
  if (!input.name?.trim()) errors.name = "Shop name is required.";
  if (!input.ownerName?.trim()) errors.ownerName = "Owner name is required.";
  if (!input.mobile?.trim()) errors.mobile = "Mobile number is required.";
  if (!input.email?.trim()) errors.email = "Email is required.";
  else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.email)) errors.email = "Enter a valid email address.";
  if (!input.address?.trim()) errors.address = "Address is required.";
  if (!input.city?.trim()) errors.city = "City is required.";
  if (!input.state?.trim()) errors.state = "State is required.";
  if (!input.country?.trim()) errors.country = "Country is required.";
  if (!input.currency?.trim()) errors.currency = "Currency is required.";
  if (!input.financialYearStart?.trim()) errors.financialYearStart = "Financial year start is required.";
  if (!input.invoicePrefix?.trim()) errors.invoicePrefix = "Invoice prefix is required.";
  return errors;
}
```

==================================================
UPDATE FILE: src/components/shop-users/permission-grid.tsx
==================================================

File: src/components/shop-users/permission-grid.tsx

```tsx
"use client";

import { LayoutDashboard, ShoppingCart, PackageOpen, Boxes, Monitor, UsersRound, ReceiptIndianRupee, ChartNoAxesCombined, FileBarChart2, Settings } from "lucide-react";
import { cn } from "@/lib/utils";
import { PERMISSION_OPTIONS } from "@/validations/shop-users";
import type { PermissionKey, PermissionValue } from "@/types/shop-users";

const icons: Record<PermissionKey, typeof LayoutDashboard> = {
  dashboard: LayoutDashboard,
  counters: Monitor,
  purchases: ShoppingCart,
  stock: Boxes,
  pos: PackageOpen,
  customers: UsersRound,
  expenses: ReceiptIndianRupee,
  profit: ChartNoAxesCombined,
  reports: FileBarChart2,
  settings: Settings,
};

export function PermissionGrid({ value, onChange, disabled = false }: { value: PermissionValue[]; onChange: (value: PermissionValue[]) => void; disabled?: boolean }) {
  const enabled = new Map(value.map((item) => [item.key, item.enabled]));
  const all = PERMISSION_OPTIONS.every((item) => enabled.get(item.key));

  const setOne = (key: PermissionKey, next: boolean) => {
    onChange(PERMISSION_OPTIONS.map((item) => ({ key: item.key, enabled: item.key === key ? next : Boolean(enabled.get(item.key)) })));
  };

  return (
    <div>
      <div className="mb-2 flex items-center justify-between">
        <div>
          <h3 className="text-[11px] font-semibold text-slate-700 dark:text-slate-200">Permissions</h3>
          <p className="mt-0.5 text-[9px] text-slate-400">Select permission groups for this user.</p>
        </div>
        <label className="flex items-center gap-2 text-[10px] text-slate-500">
          <input type="checkbox" checked={all} disabled={disabled} onChange={(event) => onChange(PERMISSION_OPTIONS.map((item) => ({ key: item.key, enabled: event.target.checked })))} className="accent-indigo-600" />
          Select All
        </label>
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        {PERMISSION_OPTIONS.map((item) => {
          const Icon = icons[item.key];
          const checked = Boolean(enabled.get(item.key));
          return (
            <button key={item.key} type="button" disabled={disabled} onClick={() => setOne(item.key, !checked)} className="flex h-9 items-center justify-between rounded-md border border-slate-200 px-2.5 text-left dark:border-slate-700 disabled:opacity-60">
              <span className="flex items-center gap-2 text-[10px] font-medium text-slate-600 dark:text-slate-300"><Icon className="size-3.5" />{item.label}</span>
              <span className={cn("relative h-4 w-7 rounded-full transition", checked ? "bg-indigo-600" : "bg-slate-200 dark:bg-slate-700")}>
                <span className={cn("absolute top-0.5 size-3 rounded-full bg-white transition", checked ? "left-3.5" : "left-0.5")} />
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
```

==================================================
NEW FILE: supabase/migrations/20260813_branch_management.sql
==================================================

File: supabase/migrations/20260813_branch_management.sql

```sql
begin;

-- Permission columns may already exist from the user/shop permission upgrade.
alter table public.shop_user_permissions add column if not exists can_view boolean not null default true;
alter table public.shop_user_permissions add column if not exists can_create boolean not null default true;
alter table public.shop_user_permissions add column if not exists can_update boolean not null default true;
alter table public.shop_user_permissions add column if not exists can_delete boolean not null default true;

-- The branches table and UNIQUE(shop_id, code) constraint already exist per project requirements.
-- This RPC changes the main branch atomically and performs its own authenticated permission check.
create or replace function public.billnivo_set_main_branch(p_branch_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_shop_id uuid;
  v_allowed boolean := false;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  select b.shop_id into v_shop_id
  from public.branches b
  where b.id = p_branch_id
  for update;

  if v_shop_id is null then
    raise exception 'Branch not found';
  end if;

  select exists (
    select 1
    from public.shop_users su
    left join public.shop_user_permissions sup
      on sup.shop_user_id = su.id
     and sup.permission_key = 'branches'
    where su.user_id = auth.uid()
      and su.shop_id = v_shop_id
      and su.is_active = true
      and su.deleted_at is null
      and (
        su.role in ('owner', 'admin')
        or (sup.enabled = true and sup.can_update = true)
      )
  ) into v_allowed;

  if not v_allowed then
    raise exception 'Not authorized to change the main branch';
  end if;

  update public.branches
  set is_main = false, updated_at = now()
  where shop_id = v_shop_id and is_main = true and id <> p_branch_id;

  update public.branches
  set is_main = true, is_active = true, updated_at = now()
  where id = p_branch_id;
end;
$$;

revoke all on function public.billnivo_set_main_branch(uuid) from public;
grant execute on function public.billnivo_set_main_branch(uuid) to authenticated;

-- Optional hard guarantee: at most one main branch per shop.
create unique index if not exists branches_one_main_per_shop_idx
on public.branches (shop_id)
where is_main = true;

commit;
```

