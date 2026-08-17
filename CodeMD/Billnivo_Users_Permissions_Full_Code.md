# Billnivo — Users & Permissions — Full Implementation

## 1. Existing project studied

This implementation targets the uploaded Billnivo Next.js App Router project and keeps its existing AppShell, Sidebar/Header, Tailwind light/dark theme, local toast viewport, Supabase SSR clients, Supabase Auth session handling, `shops`, `branches`, `shop_users`, and `shop_user_permissions` model. It replaces the old mock `/users` UI with real Supabase-backed User Management and does not create a second authentication system.

## 2. Existing schema used

`shop_users` is used with the fields already referenced by the project: `id`, `shop_id`, `branch_id`, `user_id`, `full_name`, `mobile`, `email`, `role`, `is_active`, `last_login_at`, `created_at`, `updated_at`, plus the existing soft-delete fields added by the earlier Shop/User migration. `shop_user_permissions` is upgraded to the requested 16 permission keys and action flags.

## 3. Security model

- Auth users are created only from a Server Action through the existing server-only Supabase admin helper.
- `SUPABASE_SERVICE_ROLE_KEY` is server-only and must never use a `NEXT_PUBLIC_` prefix.
- Membership creation/update/status/permission changes run through authenticated SECURITY DEFINER RPCs that validate `auth.uid()`, shop membership, role hierarchy, branch/shop relationship and action permissions.
- Owner/Admin have effective full access. Other roles use the `users` permission row.
- View-only non-admin users see only their own membership. Users with create/update/delete User Management authority can manage permitted users in their authorized shop.
- Users cannot deactivate themselves; non-owners cannot manage owner accounts or equal/higher roles; owner accounts cannot be deactivated.

## 4. Required server configuration

For secure Auth user creation/invitation, configure this only in the trusted Next.js server environment:

```env
SUPABASE_SERVICE_ROLE_KEY=your_server_only_service_role_key
NEXT_PUBLIC_APP_URL=http://localhost:3000
```

The service-role key is never read by a Client Component and is not exposed in browser code.

## 5. Database changes required

Run `supabase/migrations/20260813_users_permissions_management.sql` after the earlier Shop/User and Shop/Branch permission migrations. It adds the four action columns if missing, expands the permission-key constraint, updates RLS, and creates the secure User Management RPCs.

## 6. Files to create / update

```text
NEW FILE: src/types/user-management.ts
NEW FILE: src/validations/user-management.ts
UPDATE FILE: src/lib/supabase/admin.ts
NEW FILE: src/services/users/auth.ts
NEW FILE: src/services/users/queries.ts
NEW FILE: src/services/users/mutations.ts
NEW FILE: src/components/users/user-ui.tsx
NEW FILE: src/components/users/user-filters.tsx
NEW FILE: src/components/users/user-pagination.tsx
NEW FILE: src/components/users/permission-matrix.tsx
NEW FILE: src/components/users/permissions-editor.tsx
NEW FILE: src/components/users/user-form.tsx
NEW FILE: src/components/users/user-actions.tsx
NEW FILE: src/components/users/user-table.tsx
NEW FILE: src/app/users/page.tsx
NEW FILE: src/app/users/add/page.tsx
NEW FILE: src/app/users/[id]/page.tsx
NEW FILE: src/app/users/[id]/edit/page.tsx
NEW FILE: src/app/users/[id]/permissions/page.tsx
NEW FILE: src/app/users/loading.tsx
NEW FILE: src/app/users/error.tsx
UPDATE FILE: src/components/layout/sidebar.tsx
NEW FILE: supabase/migrations/20260813_users_permissions_management.sql
```

## 7. Complete code file-by-file

==================================================
NEW FILE: src/types/user-management.ts
==================================================

File: src/types/user-management.ts

```ts
export type UserRole = "owner" | "admin" | "manager" | "cashier" | "inventory" | "accountant";
export type UserStatus = "active" | "inactive";
export type UserPermissionAction = "view" | "create" | "update" | "delete";

export type UserPermissionKey =
  | "dashboard" | "counters" | "purchases" | "stock" | "pos" | "customers"
  | "expenses" | "profit" | "reports" | "shops" | "users" | "branches"
  | "products" | "suppliers" | "invoices" | "payments";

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

export interface UserShopOption { id: string; name: string; }
export interface UserBranchOption { id: string; shopId: string; name: string; code: string | null; isMain: boolean; }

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
  sort?: "name_asc" | "name_desc" | "created_desc" | "last_login_desc";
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
}

export interface ActionResult<T = undefined> {
  ok: boolean;
  message: string;
  data?: T;
  fieldErrors?: Record<string, string>;
}
```

==================================================
NEW FILE: src/validations/user-management.ts
==================================================

File: src/validations/user-management.ts

```ts
import type { UserFormInput, UserPermissionKey, UserPermissionValue, UserRole } from "@/types/user-management";

export const USER_ROLES: Array<{ value: UserRole; label: string; description: string }> = [
  { value: "owner", label: "Owner", description: "Full Access" },
  { value: "admin", label: "Admin", description: "Administrative Access" },
  { value: "manager", label: "Manager", description: "Operational Management" },
  { value: "cashier", label: "Cashier", description: "POS, Invoices, Payments and Customers" },
  { value: "inventory", label: "Inventory Staff", description: "Products, Suppliers, Purchases and Stock" },
  { value: "accountant", label: "Accountant", description: "Payments, Expenses, Profit & Loss and Reports" },
];

export const USER_PERMISSION_OPTIONS: Array<{ key: UserPermissionKey; label: string }> = [
  { key: "dashboard", label: "Dashboard" }, { key: "counters", label: "Counters" },
  { key: "purchases", label: "Purchases" }, { key: "stock", label: "Stock / Inventory" },
  { key: "pos", label: "POS" }, { key: "customers", label: "Customers" },
  { key: "expenses", label: "Expenses" }, { key: "profit", label: "Profit & Loss" },
  { key: "reports", label: "Reports" }, { key: "shops", label: "Shop Management" },
  { key: "users", label: "User Management" }, { key: "branches", label: "Branch Management" },
  { key: "products", label: "Products" }, { key: "suppliers", label: "Suppliers" },
  { key: "invoices", label: "Invoices" }, { key: "payments", label: "Payments" },
];

const roleDefaults: Record<UserRole, UserPermissionKey[]> = {
  owner: USER_PERMISSION_OPTIONS.map((x) => x.key),
  admin: USER_PERMISSION_OPTIONS.map((x) => x.key),
  manager: ["dashboard", "counters", "purchases", "stock", "pos", "customers", "expenses", "reports", "products", "suppliers", "invoices", "payments", "branches", "users"],
  cashier: ["dashboard", "counters", "pos", "customers", "invoices", "payments"],
  inventory: ["dashboard", "purchases", "stock", "products", "suppliers"],
  accountant: ["dashboard", "purchases", "expenses", "profit", "reports", "invoices", "payments"],
};

export function permissionsForRole(role: UserRole): UserPermissionValue[] {
  const allowed = new Set(roleDefaults[role]);
  return USER_PERMISSION_OPTIONS.map(({ key }) => {
    const enabled = allowed.has(key);
    if (key === "dashboard") return { key, enabled, canView: enabled, canCreate: false, canUpdate: false, canDelete: false };
    return { key, enabled, canView: enabled, canCreate: enabled, canUpdate: enabled, canDelete: role === "owner" || role === "admin" };
  });
}

export function normalizeUserPermissions(values: UserPermissionValue[]): UserPermissionValue[] {
  const map = new Map(values.map((value) => [value.key, value]));
  return USER_PERMISSION_OPTIONS.map(({ key }) => {
    const value = map.get(key);
    const enabled = Boolean(value?.enabled);
    return {
      key,
      enabled,
      canView: enabled && Boolean(value?.canView),
      canCreate: enabled && Boolean(value?.canCreate),
      canUpdate: enabled && Boolean(value?.canUpdate),
      canDelete: enabled && Boolean(value?.canDelete),
    };
  });
}

export function validateUserForm(input: UserFormInput, creating: boolean) {
  const errors: Record<string, string> = {};
  if (!input.fullName.trim()) errors.fullName = "Full name is required.";
  if (!input.email.trim()) errors.email = "Email is required.";
  else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.email.trim())) errors.email = "Enter a valid email address.";
  if (input.mobile.trim() && !/^\+?[0-9][0-9\s-]{7,18}$/.test(input.mobile.trim())) errors.mobile = "Enter a valid mobile number.";
  if (!input.shopId) errors.shopId = "Shop is required.";
  if (!USER_ROLES.some((item) => item.value === input.role)) errors.role = "Role is required.";
  if (creating && input.initialPassword && input.initialPassword.length < 8) errors.initialPassword = "Password must contain at least 8 characters.";
  return errors;
}
```

==================================================
UPDATE FILE: src/lib/supabase/admin.ts
==================================================

File: src/lib/supabase/admin.ts

```ts
import "server-only";

import { createClient as createSupabaseClient } from "@supabase/supabase-js";

export function createAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceRoleKey) {
    throw new Error("Secure user administration is not configured. Set SUPABASE_SERVICE_ROLE_KEY only in the trusted server environment.");
  }
  return createSupabaseClient(url, serviceRoleKey, { auth: { autoRefreshToken: false, persistSession: false } });
}
```

==================================================
NEW FILE: src/services/users/auth.ts
==================================================

File: src/services/users/auth.ts

```ts
import "server-only";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { UserAccessContext, UserMembershipAccess, UserModulePermissions, UserPermissionAction, UserRole } from "@/types/user-management";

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
  role: UserRole;
  shop_user_permissions: PermissionRow[] | null;
}

function effectiveUserPermissions(role: UserRole, rows: PermissionRow[] | null): UserModulePermissions {
  if (role === "owner" || role === "admin") {
    return { enabled: true, canView: true, canCreate: true, canUpdate: true, canDelete: true };
  }
  const row = rows?.find((item) => item.permission_key === "users");
  const enabled = Boolean(row?.enabled);
  return {
    enabled,
    canView: enabled && Boolean(row?.can_view),
    canCreate: enabled && Boolean(row?.can_create),
    canUpdate: enabled && Boolean(row?.can_update),
    canDelete: enabled && Boolean(row?.can_delete),
  };
}

export async function getUserAccessContext(): Promise<UserAccessContext> {
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) redirect("/login");

  const { data, error } = await supabase
    .from("shop_users")
    .select("id,shop_id,branch_id,role,shop_user_permissions(permission_key,enabled,can_view,can_create,can_update,can_delete)")
    .eq("user_id", user.id)
    .eq("is_active", true)
    .is("deleted_at", null)
    .order("created_at", { ascending: true });

  if (error) {
    console.error("User Management access lookup failed", error);
    throw new Error("Unable to verify User Management access.");
  }
  if (!data?.length) throw new Error("No active shop is assigned to this account.");

  const memberships: UserMembershipAccess[] = (data as MembershipRow[]).map((row) => ({
    shopUserId: row.id,
    shopId: row.shop_id,
    branchId: row.branch_id,
    role: row.role,
    permissions: effectiveUserPermissions(row.role, row.shop_user_permissions),
  }));

  return { userId: user.id, memberships };
}

function allows(membership: UserMembershipAccess, action: UserPermissionAction) {
  if (action === "view") return membership.permissions.canView;
  if (action === "create") return membership.permissions.canCreate;
  if (action === "update") return membership.permissions.canUpdate;
  return membership.permissions.canDelete;
}

export async function requireAnyUserPermission(action: UserPermissionAction) {
  const context = await getUserAccessContext();
  if (!context.memberships.some((membership) => allows(membership, action))) {
    throw new Error("You do not have permission to perform this action.");
  }
  return context;
}

export async function requireUserPermissionForShop(action: UserPermissionAction, shopId: string) {
  const context = await getUserAccessContext();
  const membership = context.memberships.find((item) => item.shopId === shopId && allows(item, action));
  if (!membership) throw new Error("You are not authorized to manage users for this shop.");
  return { context, membership };
}

export function canViewAllUsers(membership: UserMembershipAccess) {
  return membership.role === "owner" || membership.role === "admin" || membership.permissions.canCreate || membership.permissions.canUpdate || membership.permissions.canDelete;
}

export function roleRank(role: UserRole) {
  return ({ owner: 60, admin: 50, manager: 40, accountant: 30, inventory: 20, cashier: 10 } as const)[role];
}

export function assertTargetRole(actor: UserMembershipAccess, targetRole: UserRole, nextRole?: UserRole) {
  if (actor.role === "owner") return;
  if (targetRole === "owner" || nextRole === "owner") throw new Error("Only an owner can manage an owner account.");
  if (roleRank(targetRole) >= roleRank(actor.role)) throw new Error("You cannot manage a user with an equal or higher role.");
  if (nextRole && roleRank(nextRole) >= roleRank(actor.role)) throw new Error("You cannot assign a role equal to or higher than your own role.");
}
```

==================================================
NEW FILE: src/services/users/queries.ts
==================================================

File: src/services/users/queries.ts

```ts
import "server-only";

import { createClient } from "@/lib/supabase/server";
import { canViewAllUsers, requireAnyUserPermission } from "@/services/users/auth";
import { normalizeUserPermissions } from "@/validations/user-management";
import type { ManagedUser, UserBranchOption, UserFilters, UserListResult, UserPermissionValue, UserShopOption, UserStats } from "@/types/user-management";

interface NamedJoin { name: string; }
interface PermissionJoin {
  permission_key: UserPermissionValue["key"];
  enabled: boolean;
  can_view: boolean;
  can_create: boolean;
  can_update: boolean;
  can_delete: boolean;
}
interface UserDbRow {
  id: string; user_id: string; shop_id: string; branch_id: string | null;
  full_name: string; email: string | null; mobile: string | null; role: ManagedUser["role"];
  is_active: boolean; last_login_at: string | null; created_at: string; updated_at: string;
  shops: NamedJoin | NamedJoin[] | null; branches: NamedJoin | NamedJoin[] | null;
  shop_user_permissions: PermissionJoin[] | null;
}

function one(value: NamedJoin | NamedJoin[] | null) { return Array.isArray(value) ? (value[0] ?? null) : value; }
function mapUser(row: UserDbRow): ManagedUser {
  return {
    id: row.id, userId: row.user_id, shopId: row.shop_id, shopName: one(row.shops)?.name ?? "Shop",
    branchId: row.branch_id, branchName: one(row.branches)?.name ?? "All branches", fullName: row.full_name,
    email: row.email ?? "", mobile: row.mobile ?? "", role: row.role, isActive: row.is_active,
    lastLoginAt: row.last_login_at, createdAt: row.created_at, updatedAt: row.updated_at,
    permissions: normalizeUserPermissions((row.shop_user_permissions ?? []).map((p) => ({
      key: p.permission_key, enabled: p.enabled, canView: p.can_view, canCreate: p.can_create, canUpdate: p.can_update, canDelete: p.can_delete,
    }))),
  };
}

function visibility(context: Awaited<ReturnType<typeof requireAnyUserPermission>>) {
  const allShopIds = context.memberships.filter((m) => m.permissions.canView && canViewAllUsers(m)).map((m) => m.shopId);
  const ownIds = context.memberships.filter((m) => m.permissions.canView && !canViewAllUsers(m)).map((m) => m.shopUserId);
  return { allShopIds: [...new Set(allShopIds)], ownIds: [...new Set(ownIds)] };
}

function applyVisibility<T extends { in: Function; or: Function }>(query: T, allShopIds: string[], ownIds: string[]) {
  if (allShopIds.length && ownIds.length) return query.or(`shop_id.in.(${allShopIds.join(",")}),id.in.(${ownIds.join(",")})`);
  if (allShopIds.length) return query.in("shop_id", allShopIds);
  return query.in("id", ownIds.length ? ownIds : ["00000000-0000-0000-0000-000000000000"]);
}

export async function getUserManagementOptions(): Promise<{ shops: UserShopOption[]; branches: UserBranchOption[] }> {
  const context = await requireAnyUserPermission("view");
  const supabase = await createClient();
  const shopIds = [...new Set(context.memberships.filter((m) => m.permissions.canView).map((m) => m.shopId))];
  const visibleBranchIds = context.memberships.filter((m) => m.permissions.canView && !canViewAllUsers(m) && m.branchId).map((m) => m.branchId as string);
  const hasFullShop = new Set(context.memberships.filter((m) => m.permissions.canView && canViewAllUsers(m)).map((m) => m.shopId));

  const [{ data: shops, error: shopError }, { data: branches, error: branchError }] = await Promise.all([
    supabase.from("shops").select("id,name").in("id", shopIds).order("name"),
    supabase.from("branches").select("id,shop_id,name,code,is_main").in("shop_id", shopIds).eq("is_active", true).order("is_main", { ascending: false }).order("name"),
  ]);
  if (shopError) throw new Error("Unable to load shops.");
  if (branchError) throw new Error("Unable to load branches.");

  return {
    shops: (shops ?? []).map((s) => ({ id: s.id, name: s.name })),
    branches: (branches ?? []).filter((b) => hasFullShop.has(b.shop_id) || visibleBranchIds.includes(b.id)).map((b) => ({ id: b.id, shopId: b.shop_id, name: b.name, code: b.code, isMain: b.is_main })),
  };
}

export async function getUsers(filters: UserFilters = {}): Promise<UserListResult> {
  const context = await requireAnyUserPermission("view");
  const { allShopIds, ownIds } = visibility(context);
  const supabase = await createClient();
  const pageSize = Math.min(Math.max(filters.pageSize ?? 10, 5), 50);
  const page = Math.max(filters.page ?? 1, 1);
  const from = (page - 1) * pageSize;
  const to = from + pageSize - 1;

  let query = supabase.from("shop_users").select(
    "id,user_id,shop_id,branch_id,full_name,email,mobile,role,is_active,last_login_at,created_at,updated_at,shops!shop_users_shop_id_fkey(name),branches!shop_users_branch_id_fkey(name),shop_user_permissions(permission_key,enabled,can_view,can_create,can_update,can_delete)",
    { count: "exact" },
  ).is("deleted_at", null);
  query = applyVisibility(query, allShopIds, ownIds);

  const search = filters.query?.trim().replace(/[(),]/g, " ");
  if (search) query = query.or(`full_name.ilike.%${search}%,email.ilike.%${search}%,mobile.ilike.%${search}%`);
  if (filters.shopId) query = query.eq("shop_id", filters.shopId);
  if (filters.branchId) query = query.eq("branch_id", filters.branchId);
  if (filters.role && filters.role !== "all") query = query.eq("role", filters.role);
  if (filters.status && filters.status !== "all") query = query.eq("is_active", filters.status === "active");

  if (filters.sort === "name_desc") query = query.order("full_name", { ascending: false });
  else if (filters.sort === "created_desc") query = query.order("created_at", { ascending: false });
  else if (filters.sort === "last_login_desc") query = query.order("last_login_at", { ascending: false, nullsFirst: false });
  else query = query.order("full_name", { ascending: true });

  const { data, error, count } = await query.range(from, to);
  if (error) { console.error("User list query failed", error); throw new Error("Unable to load users."); }
  const total = count ?? 0;
  return { rows: ((data ?? []) as unknown as UserDbRow[]).map(mapUser), total, page, pageSize, totalPages: Math.max(1, Math.ceil(total / pageSize)) };
}

export async function getUserStats(): Promise<UserStats> {
  const context = await requireAnyUserPermission("view");
  const { allShopIds, ownIds } = visibility(context);
  const supabase = await createClient();
  const count = async (extra?: (q: any) => any) => {
    let q: any = supabase.from("shop_users").select("id", { count: "exact", head: true }).is("deleted_at", null);
    q = applyVisibility(q, allShopIds, ownIds); if (extra) q = extra(q);
    const { count: value, error } = await q; if (error) throw error; return value ?? 0;
  };
  try {
    const [total, active, adminsOwners, managers, cashiers] = await Promise.all([
      count(), count((q) => q.eq("is_active", true)), count((q) => q.in("role", ["owner", "admin"])), count((q) => q.eq("role", "manager")), count((q) => q.eq("role", "cashier")),
    ]);
    return { total, active, adminsOwners, managers, cashiers };
  } catch (error) { console.error("User stats query failed", error); throw new Error("Unable to load user statistics."); }
}

export async function getManagedUser(id: string): Promise<ManagedUser | null> {
  const context = await requireAnyUserPermission("view");
  const { allShopIds, ownIds } = visibility(context);
  const supabase = await createClient();
  let query = supabase.from("shop_users").select(
    "id,user_id,shop_id,branch_id,full_name,email,mobile,role,is_active,last_login_at,created_at,updated_at,shops!shop_users_shop_id_fkey(name),branches!shop_users_branch_id_fkey(name),shop_user_permissions(permission_key,enabled,can_view,can_create,can_update,can_delete)",
  ).eq("id", id).is("deleted_at", null);
  query = applyVisibility(query, allShopIds, ownIds);
  const { data, error } = await query.maybeSingle();
  if (error) { console.error("User detail query failed", error); throw new Error("Unable to load user details."); }
  return data ? mapUser(data as unknown as UserDbRow) : null;
}
```

==================================================
NEW FILE: src/services/users/mutations.ts
==================================================

File: src/services/users/mutations.ts

```ts
"use server";

import { revalidatePath } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { requireUserPermissionForShop } from "@/services/users/auth";
import { normalizeUserPermissions, validateUserForm } from "@/validations/user-management";
import type { ActionResult, UserFormInput, UserPermissionValue } from "@/types/user-management";

function failure(error: unknown, fallback: string): ActionResult {
  console.error(fallback, error);
  const message = error instanceof Error ? error.message : String(error ?? "");
  if (/permission|authorized|forbidden/i.test(message)) return { ok: false, message: "You do not have permission to perform this action." };
  if (/duplicate|already exists|already registered|unique/i.test(message)) return { ok: false, message: "User already exists." };
  if (/branch/i.test(message)) return { ok: false, message: "Select a valid branch for the selected shop." };
  if (/owner/i.test(message) || /your own account/i.test(message)) return { ok: false, message };
  return { ok: false, message: fallback };
}

async function findAuthUserByEmail(email: string) {
  const admin = createAdminClient();
  for (let page = 1; page <= 20; page += 1) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 100 });
    if (error) throw error;
    const found = data.users.find((user) => user.email?.toLowerCase() === email.toLowerCase());
    if (found) return found;
    if (data.users.length < 100) break;
  }
  return null;
}

export async function createUserAction(input: UserFormInput): Promise<ActionResult<{ id: string }>> {
  const normalized: UserFormInput = {
    ...input,
    fullName: input.fullName.trim(), email: input.email.trim().toLowerCase(), mobile: input.mobile.trim(),
    branchId: input.branchId || null,
  };
  const fieldErrors = validateUserForm(normalized, true);
  if (Object.keys(fieldErrors).length) return { ok: false, message: "Please correct the highlighted fields.", fieldErrors };

  await requireUserPermissionForShop("create", normalized.shopId);
  const supabase = await createClient();
  const admin = createAdminClient();
  let authUser = await findAuthUserByEmail(normalized.email);
  let createdAuthUser = false;

  try {
    if (!authUser) {
      if (normalized.initialPassword) {
        const { data, error } = await admin.auth.admin.createUser({
          email: normalized.email,
          password: normalized.initialPassword,
          email_confirm: true,
          user_metadata: { full_name: normalized.fullName },
        });
        if (error) throw error;
        authUser = data.user;
      } else {
        const appUrl = process.env.NEXT_PUBLIC_APP_URL;
        const redirectTo = appUrl ? `${appUrl.replace(/\/$/, "")}/auth/callback?next=/reset-password` : undefined;
        const { data, error } = await admin.auth.admin.inviteUserByEmail(normalized.email, {
          data: { full_name: normalized.fullName }, redirectTo,
        });
        if (error) throw error;
        authUser = data.user;
      }
      createdAuthUser = true;
    }
    if (!authUser) throw new Error("Unable to create authentication account.");

    const { data, error } = await supabase.rpc("billnivo_user_create_membership", {
      p_user_id: authUser.id,
      p_shop_id: normalized.shopId,
      p_branch_id: normalized.branchId,
      p_full_name: normalized.fullName,
      p_email: normalized.email,
      p_mobile: normalized.mobile || null,
      p_role: normalized.role,
      p_is_active: normalized.isActive,
    });
    if (error) throw error;

    revalidatePath("/users");
    return { ok: true, message: "User added successfully", data: { id: String(data) } };
  } catch (error) {
    if (createdAuthUser && authUser) {
      const { error: cleanupError } = await admin.auth.admin.deleteUser(authUser.id);
      if (cleanupError) console.error("Unable to rollback Auth user after membership failure", cleanupError);
    }
    return failure(error, "Unable to save user. Please try again.");
  }
}

export async function updateUserAction(id: string, input: UserFormInput): Promise<ActionResult> {
  const normalized: UserFormInput = {
    ...input,
    fullName: input.fullName.trim(), email: input.email.trim().toLowerCase(), mobile: input.mobile.trim(), branchId: input.branchId || null,
  };
  const fieldErrors = validateUserForm(normalized, false);
  if (Object.keys(fieldErrors).length) return { ok: false, message: "Please correct the highlighted fields.", fieldErrors };
  await requireUserPermissionForShop("update", normalized.shopId);

  const supabase = await createClient();
  const { data: target, error: targetError } = await supabase.from("shop_users").select("user_id").eq("id", id).eq("shop_id", normalized.shopId).maybeSingle();
  if (targetError || !target) return { ok: false, message: "User could not be found." };

  const { error } = await supabase.rpc("billnivo_user_update_membership", {
    p_staff_id: id, p_shop_id: normalized.shopId, p_branch_id: normalized.branchId,
    p_full_name: normalized.fullName, p_email: normalized.email, p_mobile: normalized.mobile || null,
    p_role: normalized.role, p_is_active: normalized.isActive,
  });
  if (error) return failure(error, "Unable to update user. Please try again.");

  try {
    const admin = createAdminClient();
    const { error: authError } = await admin.auth.admin.updateUserById(target.user_id, { email: normalized.email, user_metadata: { full_name: normalized.fullName } });
    if (authError) throw authError;
  } catch (error) {
    console.error("Auth profile update failed", error);
    return { ok: false, message: "User membership was updated, but the Supabase Auth email could not be updated. Please retry." };
  }

  revalidatePath("/users"); revalidatePath(`/users/${id}`);
  return { ok: true, message: "User updated successfully" };
}

export async function saveUserPermissionsAction(id: string, shopId: string, permissions: UserPermissionValue[]): Promise<ActionResult> {
  await requireUserPermissionForShop("update", shopId);
  const normalized = normalizeUserPermissions(permissions);
  const payload = normalized.map((p) => ({ permission_key: p.key, enabled: p.enabled, can_view: p.canView, can_create: p.canCreate, can_update: p.canUpdate, can_delete: p.canDelete }));
  const supabase = await createClient();
  const { error } = await supabase.rpc("billnivo_user_permissions_set", { p_staff_id: id, p_shop_id: shopId, p_permissions: payload });
  if (error) return failure(error, "Unable to update permissions. Please try again.");
  revalidatePath(`/users/${id}`); revalidatePath(`/users/${id}/permissions`); revalidatePath("/users");
  return { ok: true, message: "Permissions updated successfully" };
}

export async function changeUserBranchAction(id: string, shopId: string, branchId: string | null): Promise<ActionResult> {
  await requireUserPermissionForShop("update", shopId);
  const supabase = await createClient();
  const { error } = await supabase.rpc("billnivo_user_change_branch", { p_staff_id: id, p_shop_id: shopId, p_branch_id: branchId });
  if (error) return failure(error, "Unable to update branch assignment.");
  revalidatePath("/users"); revalidatePath(`/users/${id}`);
  return { ok: true, message: "Branch assignment updated successfully" };
}

export async function setUserStatusAction(id: string, shopId: string, active: boolean): Promise<ActionResult> {
  await requireUserPermissionForShop("delete", shopId);
  const supabase = await createClient();
  const { error } = await supabase.rpc("billnivo_user_set_status", { p_staff_id: id, p_shop_id: shopId, p_active: active });
  if (error) return failure(error, active ? "Unable to activate user." : "Unable to deactivate user.");
  revalidatePath("/users"); revalidatePath(`/users/${id}`);
  return { ok: true, message: active ? "User activated successfully" : "User deactivated successfully" };
}

export async function sendUserPasswordResetAction(id: string, shopId: string): Promise<ActionResult> {
  await requireUserPermissionForShop("update", shopId);
  const supabase = await createClient();
  const { data: target, error: readError } = await supabase.from("shop_users").select("email").eq("id", id).eq("shop_id", shopId).is("deleted_at", null).maybeSingle();
  if (readError || !target?.email) return { ok: false, message: "User email could not be found." };
  const appUrl = process.env.NEXT_PUBLIC_APP_URL;
  const redirectTo = appUrl ? `${appUrl.replace(/\/$/, "")}/auth/callback?next=/reset-password` : undefined;
  const { error } = await supabase.auth.resetPasswordForEmail(target.email, { redirectTo });
  if (error) return failure(error, "Unable to send password reset instructions.");
  return { ok: true, message: "Password reset instructions sent successfully" };
}
```

==================================================
NEW FILE: src/components/users/user-ui.tsx
==================================================

File: src/components/users/user-ui.tsx

```tsx
"use client";

import type { ReactNode } from "react";
import { cn, initials } from "@/lib/utils";
import type { ManagedUser, UserRole } from "@/types/user-management";

export function RoleBadge({ role }: { role: UserRole }) {
  const label = role === "inventory" ? "Inventory Staff" : role.charAt(0).toUpperCase() + role.slice(1);
  return <span className={cn("inline-flex rounded px-2 py-1 text-[10px] font-medium", role === "owner" || role === "admin" ? "bg-indigo-50 text-indigo-600 dark:bg-indigo-500/10 dark:text-indigo-300" : role === "manager" ? "bg-violet-50 text-violet-600 dark:bg-violet-500/10 dark:text-violet-300" : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300")}>{label}</span>;
}

export function UserAvatar({ user, size = "md" }: { user: Pick<ManagedUser, "fullName">; size?: "sm" | "md" | "lg" }) {
  return <div className={cn("grid shrink-0 place-items-center rounded-full bg-gradient-to-br from-indigo-100 to-violet-200 font-semibold text-indigo-700 dark:from-indigo-500/20 dark:to-violet-500/20 dark:text-indigo-200", size === "sm" ? "size-8 text-[10px]" : size === "lg" ? "size-20 text-xl" : "size-10 text-xs")}>{initials(user.fullName)}</div>;
}

export function UserEmpty({ canCreate }: { canCreate: boolean }) {
  return <div className="grid min-h-[340px] place-items-center rounded-xl border border-dashed border-slate-200 p-8 text-center dark:border-slate-700"><div><div className="mx-auto grid size-16 place-items-center rounded-2xl bg-indigo-50 text-3xl dark:bg-indigo-500/10">👥</div><h3 className="mt-4 text-sm font-semibold">No users found</h3><p className="mt-1 text-xs text-slate-400">Add employees and control their access to Billnivo.</p>{canCreate && <a href="/users/add" className="mt-4 inline-flex h-9 items-center rounded-md bg-gradient-to-r from-indigo-600 to-violet-600 px-4 text-xs font-medium text-white">+ Add User</a>}</div></div>;
}

export function StatCard({ title, value, note, icon }: { title: string; value: number; note: string; icon: ReactNode }) {
  return <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900/70"><div className="flex items-start justify-between"><div><p className="text-[10px] text-slate-500">{title}</p><p className="mt-1 text-xl font-semibold">{value}</p><p className="mt-1 text-[9px] text-slate-400">{note}</p></div><div className="grid size-9 place-items-center rounded-lg bg-indigo-50 text-indigo-600 dark:bg-indigo-500/10 dark:text-indigo-300">{icon}</div></div></div>;
}
```

==================================================
NEW FILE: src/components/users/user-filters.tsx
==================================================

File: src/components/users/user-filters.tsx

```tsx
"use client";

import { Search } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { Input, Select } from "@/components/ui/primitives";
import { USER_ROLES } from "@/validations/user-management";
import type { UserBranchOption, UserShopOption } from "@/types/user-management";

export function UserFilters({ shops, branches }: { shops: UserShopOption[]; branches: UserBranchOption[] }) {
  const router = useRouter(); const params = useSearchParams(); const [query, setQuery] = useState(params.get("q") ?? "");
  const set = (key: string, value: string) => { const next = new URLSearchParams(params.toString()); if (!value || value === "all") next.delete(key); else next.set(key, value); next.delete("page"); router.push(`/users?${next.toString()}`); };
  const selectedShop = params.get("shop") ?? "";
  return <div className="grid gap-2 rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900/70 md:grid-cols-[minmax(220px,1.5fr)_repeat(4,minmax(120px,1fr))]">
    <form onSubmit={(e) => { e.preventDefault(); set("q", query.trim()); }} className="relative"><Search className="absolute left-3 top-2.5 size-4 text-slate-400"/><Input value={query} onChange={(e) => setQuery(e.target.value)} className="pl-9" placeholder="Search name, email or mobile..."/></form>
    <Select value={selectedShop} onChange={(e) => set("shop", e.target.value)}><option value="">All Shops</option>{shops.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</Select>
    <Select value={params.get("branch") ?? ""} onChange={(e) => set("branch", e.target.value)}><option value="">All Branches</option>{branches.filter((b) => !selectedShop || b.shopId === selectedShop).map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</Select>
    <Select value={params.get("role") ?? "all"} onChange={(e) => set("role", e.target.value)}><option value="all">All Roles</option>{USER_ROLES.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}</Select>
    <Select value={params.get("status") ?? "all"} onChange={(e) => set("status", e.target.value)}><option value="all">All Status</option><option value="active">Active</option><option value="inactive">Inactive</option></Select>
  </div>;
}
```

==================================================
NEW FILE: src/components/users/user-pagination.tsx
==================================================

File: src/components/users/user-pagination.tsx

```tsx
"use client";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";

export function UserPagination({ page, totalPages, total, pageSize }: { page: number; totalPages: number; total: number; pageSize: number }) {
  const router = useRouter(); const params = useSearchParams();
  const go = (nextPage: number) => { const q = new URLSearchParams(params.toString()); q.set("page", String(nextPage)); router.push(`/users?${q.toString()}`); };
  const start = total ? (page - 1) * pageSize + 1 : 0; const end = Math.min(page * pageSize, total);
  return <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 px-4 py-3 text-[10px] text-slate-500 dark:border-slate-800"><span>Showing {start} to {end} of {total} users</span><div className="flex items-center gap-1"><button disabled={page <= 1} onClick={() => go(page - 1)} className="grid size-8 place-items-center rounded-md border border-slate-200 disabled:opacity-40 dark:border-slate-700"><ChevronLeft className="size-3.5"/></button><span className="grid size-8 place-items-center rounded-md bg-indigo-600 text-white">{page}</span><span className="px-2">of {totalPages}</span><button disabled={page >= totalPages} onClick={() => go(page + 1)} className="grid size-8 place-items-center rounded-md border border-slate-200 disabled:opacity-40 dark:border-slate-700"><ChevronRight className="size-3.5"/></button></div></div>;
}
```

==================================================
NEW FILE: src/components/users/permission-matrix.tsx
==================================================

File: src/components/users/permission-matrix.tsx

```tsx
"use client";

import { useMemo, useState } from "react";
import { RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/primitives";
import { cn } from "@/lib/utils";
import { USER_PERMISSION_OPTIONS, permissionsForRole } from "@/validations/user-management";
import type { UserPermissionKey, UserPermissionValue, UserRole } from "@/types/user-management";

type Feature = "enabled" | "canView" | "canCreate" | "canUpdate" | "canDelete";

function Toggle({ checked, disabled, onChange, label }: { checked: boolean; disabled?: boolean; onChange: (value: boolean) => void; label: string }) {
  return <button type="button" role="switch" aria-checked={checked} aria-label={label} disabled={disabled} onClick={() => onChange(!checked)} className={cn("relative h-5 w-9 rounded-full transition disabled:opacity-40", checked ? "bg-indigo-600" : "bg-slate-200 dark:bg-slate-700")}><span className={cn("absolute top-0.5 size-4 rounded-full bg-white transition", checked ? "left-[18px]" : "left-0.5")}/></button>;
}

export function PermissionMatrix({ initial, role, disabled = false, onSave }: { initial: UserPermissionValue[]; role: UserRole; disabled?: boolean; onSave: (permissions: UserPermissionValue[]) => Promise<void> }) {
  const [values, setValues] = useState(initial); const [saving, setSaving] = useState(false);
  const map = useMemo(() => new Map(values.map((v) => [v.key, v])), [values]);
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
  const save = async () => { setSaving(true); try { await onSave(values); } finally { setSaving(false); } };

  return <div className="space-y-4">
    <div className="flex flex-wrap items-center justify-between gap-2"><div className="flex flex-wrap gap-2"><Button type="button" size="sm" variant="secondary" disabled={disabled} onClick={() => selectAll(true)}>Select All</Button><Button type="button" size="sm" variant="secondary" disabled={disabled} onClick={() => selectAll(false)}>Clear All</Button><Button type="button" size="sm" variant="secondary" disabled={disabled} onClick={() => setValues(permissionsForRole(role))}><RotateCcw className="size-3.5"/>Reset to Role Default</Button></div><span className="text-[10px] text-slate-400">{USER_PERMISSION_OPTIONS.length} modules</span></div>
    <div className="hidden overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800 md:block"><table className="w-full text-left text-[10px]"><thead className="bg-slate-50 text-slate-500 dark:bg-slate-900"><tr><th className="px-3 py-2.5">Module</th>{["Access","View","Create","Update","Delete"].map((x) => <th key={x} className="px-3 py-2.5 text-center">{x}</th>)}</tr></thead><tbody>{USER_PERMISSION_OPTIONS.map(({ key, label }) => { const p = map.get(key)!; return <tr key={key} className="border-t border-slate-100 dark:border-slate-800"><td className="px-3 py-2.5 font-medium">{label}</td>{(["enabled","canView","canCreate","canUpdate","canDelete"] as Feature[]).map((feature) => <td key={feature} className="px-3 py-2 text-center"><Toggle checked={Boolean(p?.[feature])} disabled={disabled || (feature !== "enabled" && !p?.enabled)} onChange={(value) => setFeature(key, feature, value)} label={`${label} ${feature}`}/></td>)}</tr>; })}</tbody></table></div>
    <div className="space-y-3 md:hidden">{USER_PERMISSION_OPTIONS.map(({ key, label }) => { const p = map.get(key)!; return <div key={key} className="rounded-xl border border-slate-200 p-4 dark:border-slate-800"><div className="flex items-center justify-between"><h3 className="text-sm font-semibold">{label}</h3><Toggle checked={p.enabled} disabled={disabled} onChange={(v) => setFeature(key, "enabled", v)} label={`${label} access`}/></div><div className="mt-3 space-y-2">{(["canView","canCreate","canUpdate","canDelete"] as Feature[]).map((feature) => <div key={feature} className="flex items-center justify-between text-xs text-slate-500"><span>{feature.replace("can", "")}</span><Toggle checked={Boolean(p[feature])} disabled={disabled || !p.enabled} onChange={(v) => setFeature(key, feature, v)} label={`${label} ${feature}`}/></div>)}</div></div>; })}</div>
    {!disabled && <div className="flex justify-end"><Button type="button" loading={saving} onClick={save}>{saving ? "Saving permissions..." : "Save Permissions"}</Button></div>}
  </div>;
}
```

==================================================
NEW FILE: src/components/users/permissions-editor.tsx
==================================================

File: src/components/users/permissions-editor.tsx

```tsx
"use client";

import { PermissionMatrix } from "@/components/users/permission-matrix";
import { useBillnivo } from "@/providers/billnivo-provider";
import { saveUserPermissionsAction } from "@/services/users/mutations";
import type { ManagedUser } from "@/types/user-management";

export function PermissionsEditor({ user, disabled }: { user: ManagedUser; disabled?: boolean }) {
  const { addToast } = useBillnivo();
  return <PermissionMatrix initial={user.permissions} role={user.role} disabled={disabled} onSave={async (permissions) => {
    const result = await saveUserPermissionsAction(user.id, user.shopId, permissions);
    if (!result.ok) { addToast("Unable to update permissions", "error", result.message); throw new Error(result.message); }
    addToast(result.message, "success");
  }}/>;
}
```

==================================================
NEW FILE: src/components/users/user-form.tsx
==================================================

File: src/components/users/user-form.tsx

```tsx
"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button, Field, Input, Select } from "@/components/ui/primitives";
import { useBillnivo } from "@/providers/billnivo-provider";
import { USER_ROLES } from "@/validations/user-management";
import type { ActionResult, ManagedUser, UserBranchOption, UserFormInput, UserShopOption } from "@/types/user-management";

export function UserForm({ user, shops, branches, action }: { user?: ManagedUser; shops: UserShopOption[]; branches: UserBranchOption[]; action: (input: UserFormInput) => Promise<ActionResult> }) {
  const router = useRouter(); const { addToast } = useBillnivo(); const [pending, startTransition] = useTransition();
  const [shopId, setShopId] = useState(user?.shopId ?? shops[0]?.id ?? "");
  const [errors, setErrors] = useState<Record<string, string>>({}); const [message, setMessage] = useState("");
  const shopBranches = useMemo(() => branches.filter((b) => b.shopId === shopId), [branches, shopId]);

  return <form action={(formData) => startTransition(async () => {
    setErrors({}); setMessage("");
    const input: UserFormInput = {
      fullName: String(formData.get("fullName") ?? ""), email: String(formData.get("email") ?? ""), mobile: String(formData.get("mobile") ?? ""),
      shopId: String(formData.get("shopId") ?? ""), branchId: String(formData.get("branchId") ?? "") || null,
      role: String(formData.get("role") ?? "cashier") as UserFormInput["role"], isActive: formData.get("isActive") === "on",
      initialPassword: String(formData.get("initialPassword") ?? "") || undefined,
    };
    const result = await action(input);
    if (!result.ok) { setErrors(result.fieldErrors ?? {}); setMessage(result.message || "Something went wrong. Please try again."); addToast("Unable to save user", "error", result.message); return; }
    addToast(result.message, "success"); router.push(result.data && typeof result.data === "object" && "id" in result.data ? `/users/${String(result.data.id)}` : user ? `/users/${user.id}` : "/users"); router.refresh();
  })} className="flex min-h-0 flex-1 flex-col">
    <div className="flex-1 space-y-5 overflow-y-auto p-5">
      {message && <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700 dark:border-rose-900 dark:bg-rose-500/10 dark:text-rose-300">{message}</div>}
      <section><h3 className="mb-3 text-xs font-semibold">User Information</h3><div className="grid gap-3 sm:grid-cols-2">
        <Field label="Full Name" required error={errors.fullName}><Input name="fullName" defaultValue={user?.fullName ?? ""} placeholder="Ravi Kumar"/></Field>
        <Field label="Email" required error={errors.email}><Input name="email" type="email" defaultValue={user?.email ?? ""} placeholder="ravi@example.com"/></Field>
        <Field label="Mobile Number" error={errors.mobile}><Input name="mobile" defaultValue={user?.mobile ?? ""} placeholder="+91 98765 43210"/></Field>
        <Field label="Role" required error={errors.role}><Select name="role" defaultValue={user?.role ?? "cashier"}>{USER_ROLES.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}</Select></Field>
      </div></section>
      <section><h3 className="mb-3 text-xs font-semibold">Shop & Branch Assignment</h3><div className="grid gap-3 sm:grid-cols-2">
        <Field label="Shop" required error={errors.shopId}><Select name="shopId" value={shopId} onChange={(e) => setShopId(e.target.value)}>{shops.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</Select></Field>
        <Field label="Branch" error={errors.branchId}><Select name="branchId" defaultValue={user?.branchId ?? ""}><option value="">All branches / unassigned</option>{shopBranches.map((b) => <option key={b.id} value={b.id}>{b.name}{b.isMain ? " (Main)" : ""}</option>)}</Select></Field>
      </div></section>
      {!user && <section><h3 className="mb-3 text-xs font-semibold">Authentication</h3><Field label="Initial Password" error={errors.initialPassword} hint="Optional. Leave blank to send a Supabase invitation email."><Input name="initialPassword" type="password" autoComplete="new-password" placeholder="Minimum 8 characters"/></Field><p className="mt-2 text-[10px] text-slate-400">User creation runs only on the server. SUPABASE_SERVICE_ROLE_KEY must never use a NEXT_PUBLIC_ prefix.</p></section>}
      <section className="rounded-xl border border-slate-200 p-4 dark:border-slate-800"><label className="flex items-center justify-between gap-3"><span><span className="block text-xs font-medium">Active Status</span><span className="text-[10px] text-slate-400">Inactive users cannot access Billnivo.</span></span><input name="isActive" type="checkbox" defaultChecked={user?.isActive ?? true} className="size-4 accent-indigo-600"/></label></section>
    </div>
    <div className="flex justify-end gap-2 border-t border-slate-200 p-4 dark:border-slate-800"><Button type="button" variant="secondary" disabled={pending} onClick={() => router.back()}>Cancel</Button><Button type="submit" loading={pending}>{user ? "Save Changes" : "Create User"}</Button></div>
  </form>;
}
```

==================================================
NEW FILE: src/components/users/user-actions.tsx
==================================================

File: src/components/users/user-actions.tsx

```tsx
"use client";

import Link from "next/link";
import { KeyRound, MoreVertical, Pencil, ShieldCheck, UserCheck, UserX } from "lucide-react";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/primitives";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { useBillnivo } from "@/providers/billnivo-provider";
import { sendUserPasswordResetAction, setUserStatusAction } from "@/services/users/mutations";
import type { ManagedUser, UserModulePermissions } from "@/types/user-management";

export function UserActions({ user, permissions }: { user: ManagedUser; permissions: UserModulePermissions }) {
  const { addToast } = useBillnivo(); const [open, setOpen] = useState(false); const [confirm, setConfirm] = useState(false); const [pending, startTransition] = useTransition();
  const runStatus = () => startTransition(async () => { const result = await setUserStatusAction(user.id, user.shopId, !user.isActive); if (result.ok) { addToast(result.message, "success"); setConfirm(false); location.reload(); } else addToast("Unable to update user", "error", result.message); });
  const reset = () => startTransition(async () => { const result = await sendUserPasswordResetAction(user.id, user.shopId); addToast(result.ok ? result.message : "Unable to reset password", result.ok ? "success" : "error", result.ok ? undefined : result.message); setOpen(false); });
  return <div className="relative"><button type="button" onClick={() => setOpen((v) => !v)} className="grid size-8 place-items-center rounded-md border border-slate-200 text-slate-500 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"><MoreVertical className="size-4"/></button>{open && <div className="absolute right-0 top-9 z-30 w-48 rounded-lg border border-slate-200 bg-white p-1 shadow-xl dark:border-slate-700 dark:bg-slate-900">
    <Link href={`/users/${user.id}`} className="flex items-center gap-2 rounded-md px-3 py-2 text-xs hover:bg-slate-100 dark:hover:bg-slate-800">View</Link>
    {permissions.canUpdate && <><Link href={`/users/${user.id}/edit`} className="flex items-center gap-2 rounded-md px-3 py-2 text-xs hover:bg-slate-100 dark:hover:bg-slate-800"><Pencil className="size-3.5"/>Edit</Link><Link href={`/users/${user.id}/permissions`} className="flex items-center gap-2 rounded-md px-3 py-2 text-xs hover:bg-slate-100 dark:hover:bg-slate-800"><ShieldCheck className="size-3.5"/>Manage Permissions</Link><button type="button" disabled={pending} onClick={reset} className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-xs hover:bg-slate-100 disabled:opacity-50 dark:hover:bg-slate-800"><KeyRound className="size-3.5"/>Reset Password</button></>}
    {permissions.canDelete && <button type="button" onClick={() => { setOpen(false); setConfirm(true); }} className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-xs text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10">{user.isActive ? <UserX className="size-3.5"/> : <UserCheck className="size-3.5"/>}{user.isActive ? "Deactivate" : "Activate"}</button>}
  </div>}
  <ConfirmDialog open={confirm} title={user.isActive ? "Deactivate User?" : "Activate User?"} description={user.isActive ? "This user will no longer be able to access Billnivo." : "This user will be able to access Billnivo again."} confirmLabel={user.isActive ? "Deactivate" : "Activate"} loading={pending} onClose={() => setConfirm(false)} onConfirm={runStatus}/></div>;
}

export function PasswordResetButton({ user }: { user: ManagedUser }) {
  const { addToast } = useBillnivo(); const [pending, startTransition] = useTransition();
  return <Button variant="secondary" loading={pending} onClick={() => startTransition(async () => { const result = await sendUserPasswordResetAction(user.id, user.shopId); addToast(result.ok ? result.message : "Unable to reset password", result.ok ? "success" : "error", result.ok ? undefined : result.message); })}><KeyRound className="size-4"/>Reset Password</Button>;
}
```

==================================================
NEW FILE: src/components/users/user-table.tsx
==================================================

File: src/components/users/user-table.tsx

```tsx
import Link from "next/link";
import { UserActions } from "@/components/users/user-actions";
import { RoleBadge, UserAvatar, UserEmpty } from "@/components/users/user-ui";
import { UserPagination } from "@/components/users/user-pagination";
import type { UserListResult, UserModulePermissions } from "@/types/user-management";

function when(value: string | null) { if (!value) return "Never"; return new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value)); }

export function UserTable({ result, permissions }: { result: UserListResult; permissions: UserModulePermissions }) {
  if (!result.rows.length) return <UserEmpty canCreate={permissions.canCreate}/>;
  return <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900/70"><div className="overflow-x-auto"><table className="min-w-[980px] w-full text-left text-[10px]"><thead className="bg-slate-50 text-slate-500 dark:bg-slate-900"><tr>{["User","Contact","Shop","Branch","Role","Status","Last Login","Actions"].map((h) => <th key={h} className="px-4 py-3 font-medium">{h}</th>)}</tr></thead><tbody>{result.rows.map((user) => <tr key={user.id} className="border-t border-slate-100 dark:border-slate-800"><td className="px-4 py-3"><Link href={`/users/${user.id}`} className="flex items-center gap-2"><UserAvatar user={user} size="sm"/><span className="font-medium text-slate-800 dark:text-slate-100">{user.fullName}</span></Link></td><td className="px-4 py-3"><div>{user.email}</div><div className="text-slate-400">{user.mobile || "—"}</div></td><td className="px-4 py-3">{user.shopName}</td><td className="px-4 py-3">{user.branchName}</td><td className="px-4 py-3"><RoleBadge role={user.role}/></td><td className="px-4 py-3"><span className={user.isActive ? "rounded bg-emerald-50 px-2 py-1 text-emerald-600 dark:bg-emerald-500/10" : "rounded bg-rose-50 px-2 py-1 text-rose-600 dark:bg-rose-500/10"}>{user.isActive ? "Active" : "Inactive"}</span></td><td className="px-4 py-3 text-slate-500">{when(user.lastLoginAt)}</td><td className="px-4 py-3"><UserActions user={user} permissions={permissions}/></td></tr>)}</tbody></table></div><UserPagination page={result.page} totalPages={result.totalPages} total={result.total} pageSize={result.pageSize}/></div>;
}
```

==================================================
NEW FILE: src/app/users/page.tsx
==================================================

File: src/app/users/page.tsx

```tsx
import Link from "next/link";
import { ShieldCheck, UserRoundCheck, UsersRound, WalletCards } from "lucide-react";
import { UserFilters } from "@/components/users/user-filters";
import { UserTable } from "@/components/users/user-table";
import { StatCard } from "@/components/users/user-ui";
import { getUserAccessContext } from "@/services/users/auth";
import { getUserManagementOptions, getUsers, getUserStats } from "@/services/users/queries";
import type { UserFilters as Filters, UserModulePermissions, UserRole } from "@/types/user-management";

interface Props { searchParams: Promise<Record<string, string | string[] | undefined>>; }
const first = (value: string | string[] | undefined) => Array.isArray(value) ? value[0] : value;

export default async function UsersPage({ searchParams }: Props) {
  const access = await getUserAccessContext();
  const visible = access.memberships.filter((m) => m.permissions.canView);
  if (!visible.length) throw new Error("You do not have permission to view User Management.");
  const permissions: UserModulePermissions = {
    enabled: true,
    canView: true,
    canCreate: access.memberships.some((m) => m.permissions.canCreate),
    canUpdate: access.memberships.some((m) => m.permissions.canUpdate),
    canDelete: access.memberships.some((m) => m.permissions.canDelete),
  };
  const p = await searchParams;
  const filters: Filters = {
    query: first(p.q), shopId: first(p.shop), branchId: first(p.branch), role: (first(p.role) as UserRole | undefined) ?? "all",
    status: (first(p.status) as "active" | "inactive" | undefined) ?? "all", page: Number(first(p.page) ?? 1), pageSize: 10,
  };
  const [result, stats, options] = await Promise.all([getUsers(filters), getUserStats(), getUserManagementOptions()]);
  return <div className="space-y-4 p-4 sm:p-6"><div className="flex flex-wrap items-start justify-between gap-3"><div><h1 className="text-xl font-semibold">Users &amp; Staff</h1><p className="mt-1 text-xs text-slate-400">Manage employees, roles, branch access and permissions.</p></div>{permissions.canCreate && <Link href="/users/add" className="inline-flex h-9 items-center rounded-md bg-gradient-to-r from-indigo-600 to-violet-600 px-4 text-xs font-medium text-white">+ Add User</Link>}</div>
  <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5"><StatCard title="Total Users" value={stats.total} note="All time" icon={<UsersRound className="size-4"/>}/><StatCard title="Active Users" value={stats.active} note="Currently active" icon={<UserRoundCheck className="size-4"/>}/><StatCard title="Admins / Owners" value={stats.adminsOwners} note="Full access" icon={<ShieldCheck className="size-4"/>}/><StatCard title="Managers" value={stats.managers} note="Team leads" icon={<UsersRound className="size-4"/>}/><StatCard title="Cashiers" value={stats.cashiers} note="POS operators" icon={<WalletCards className="size-4"/>}/></div>
  <UserFilters shops={options.shops} branches={options.branches}/><UserTable result={result} permissions={permissions}/></div>;
}
```

==================================================
NEW FILE: src/app/users/add/page.tsx
==================================================

File: src/app/users/add/page.tsx

```tsx
import { UserForm } from "@/components/users/user-form";
import { createUserAction } from "@/services/users/mutations";
import { requireAnyUserPermission } from "@/services/users/auth";
import { getUserManagementOptions } from "@/services/users/queries";

export default async function AddUserPage() {
  await requireAnyUserPermission("create");
  const options = await getUserManagementOptions();
  return <div className="fixed inset-0 z-50 bg-slate-950/30 backdrop-blur-[1px]"><aside className="ml-auto flex h-full w-full max-w-[650px] flex-col border-l border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-[#081824]"><div className="border-b border-slate-200 px-5 py-4 dark:border-slate-800"><h1 className="text-base font-semibold">Add User</h1><p className="mt-1 text-[10px] text-slate-400">Create a Supabase Auth account and assign Billnivo access.</p></div><UserForm shops={options.shops} branches={options.branches} action={createUserAction}/></aside></div>;
}
```

==================================================
NEW FILE: src/app/users/[id]/page.tsx
==================================================

File: src/app/users/[id]/page.tsx

```tsx
import Link from "next/link";
import { Building2, CalendarDays, KeyRound, Mail, MapPin, Pencil, ShieldCheck, Smartphone, UserRound } from "lucide-react";
import { notFound } from "next/navigation";
import { PasswordResetButton } from "@/components/users/user-actions";
import { RoleBadge, UserAvatar } from "@/components/users/user-ui";
import { Card } from "@/components/ui/primitives";
import { getUserAccessContext } from "@/services/users/auth";
import { getManagedUser } from "@/services/users/queries";

function date(value: string | null) { return value ? new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value)) : "Never"; }
function Info({ icon: Icon, label, value }: { icon: typeof Mail; label: string; value: string }) { return <div className="flex gap-2.5"><div className="grid size-8 shrink-0 place-items-center rounded-lg bg-slate-100 text-slate-500 dark:bg-slate-800"><Icon className="size-4"/></div><div><p className="text-[9px] uppercase tracking-wide text-slate-400">{label}</p><p className="mt-0.5 text-xs font-medium">{value || "—"}</p></div></div>; }

export default async function UserDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params; const [user, access] = await Promise.all([getManagedUser(id), getUserAccessContext()]); if (!user) notFound();
  const membership = access.memberships.find((m) => m.shopId === user.shopId); const canUpdate = Boolean(membership?.permissions.canUpdate); const canDelete = Boolean(membership?.permissions.canDelete);
  return <div className="space-y-4 p-4 sm:p-6"><div className="flex flex-wrap items-start justify-between gap-3"><div><div className="mb-2 text-[10px] text-slate-400"><Link href="/users">Users</Link> <span className="mx-1">›</span> {user.fullName}</div><div className="flex items-center gap-2"><h1 className="text-xl font-semibold">{user.fullName}</h1><span className={user.isActive ? "rounded bg-emerald-50 px-2 py-1 text-[10px] text-emerald-600 dark:bg-emerald-500/10" : "rounded bg-rose-50 px-2 py-1 text-[10px] text-rose-600 dark:bg-rose-500/10"}>{user.isActive ? "Active" : "Inactive"}</span></div><p className="mt-1 text-xs text-slate-400">User details and access information.</p></div><div className="flex flex-wrap gap-2">{canUpdate && <><Link href={`/users/${id}/edit`} className="inline-flex h-9 items-center gap-2 rounded-md bg-gradient-to-r from-indigo-600 to-violet-600 px-4 text-xs font-medium text-white"><Pencil className="size-3.5"/>Edit User</Link><Link href={`/users/${id}/permissions`} className="inline-flex h-9 items-center gap-2 rounded-md border border-slate-200 bg-white px-4 text-xs font-medium dark:border-slate-700 dark:bg-slate-900"><ShieldCheck className="size-3.5"/>Manage Permissions</Link><PasswordResetButton user={user}/></>}</div></div>
  <Card className="p-5"><div className="flex flex-col gap-5 sm:flex-row"><UserAvatar user={user} size="lg"/><div className="flex-1"><div className="flex flex-wrap items-center gap-2"><h2 className="text-lg font-semibold">{user.fullName}</h2><RoleBadge role={user.role}/></div><div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3"><Info icon={Mail} label="Email" value={user.email}/><Info icon={Smartphone} label="Mobile" value={user.mobile}/><Info icon={Building2} label="Shop" value={user.shopName}/><Info icon={MapPin} label="Branch" value={user.branchName}/><Info icon={UserRound} label="Role" value={user.role === "inventory" ? "Inventory Staff" : user.role}/><Info icon={KeyRound} label="Last Login" value={date(user.lastLoginAt)}/></div></div></div></Card>
  <div className="grid gap-4 lg:grid-cols-3"><Card className="p-5"><p className="text-[10px] text-slate-400">Account Details</p><div className="mt-3 space-y-3 text-xs"><div className="flex justify-between"><span className="text-slate-400">Created</span><span>{date(user.createdAt)}</span></div><div className="flex justify-between"><span className="text-slate-400">Updated</span><span>{date(user.updatedAt)}</span></div><div className="flex justify-between"><span className="text-slate-400">Permission modules</span><span>{user.permissions.filter((p) => p.enabled).length}</span></div></div></Card><Card className="p-5 lg:col-span-2"><p className="text-[10px] text-slate-400">Access Summary</p><div className="mt-3 grid gap-2 sm:grid-cols-2 md:grid-cols-4">{user.permissions.map((p) => <div key={p.key} className="rounded-lg border border-slate-200 p-3 dark:border-slate-800"><p className="text-xs font-medium">{p.key}</p><p className={p.enabled ? "mt-1 text-[10px] text-emerald-500" : "mt-1 text-[10px] text-slate-400"}>{p.enabled ? "Enabled" : "Disabled"}</p></div>)}</div></Card></div>
  {canDelete && <p className="text-[10px] text-slate-400">Deactivation is available from the Users list action menu and is protected server-side.</p>}</div>;
}
```

==================================================
NEW FILE: src/app/users/[id]/edit/page.tsx
==================================================

File: src/app/users/[id]/edit/page.tsx

```tsx
import { notFound } from "next/navigation";
import { UserForm } from "@/components/users/user-form";
import { requireAnyUserPermission } from "@/services/users/auth";
import { getManagedUser, getUserManagementOptions } from "@/services/users/queries";
import { updateUserAction } from "@/services/users/mutations";

export default async function EditUserPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAnyUserPermission("update"); const { id } = await params;
  const [user, options] = await Promise.all([getManagedUser(id), getUserManagementOptions()]); if (!user) notFound();
  return <div className="fixed inset-0 z-50 bg-slate-950/30 backdrop-blur-[1px]"><aside className="ml-auto flex h-full w-full max-w-[650px] flex-col border-l border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-[#081824]"><div className="border-b border-slate-200 px-5 py-4 dark:border-slate-800"><h1 className="text-base font-semibold">Edit User</h1><p className="mt-1 text-[10px] text-slate-400">Update user identity, role, shop and branch assignment.</p></div><UserForm user={user} shops={options.shops} branches={options.branches} action={(input) => updateUserAction(id, input)}/></aside></div>;
}
```

==================================================
NEW FILE: src/app/users/[id]/permissions/page.tsx
==================================================

File: src/app/users/[id]/permissions/page.tsx

```tsx
import Link from "next/link";
import { notFound } from "next/navigation";
import { PermissionsEditor } from "@/components/users/permissions-editor";
import { RoleBadge, UserAvatar } from "@/components/users/user-ui";
import { Card } from "@/components/ui/primitives";
import { getUserAccessContext } from "@/services/users/auth";
import { getManagedUser } from "@/services/users/queries";
import { USER_ROLES } from "@/validations/user-management";

export default async function UserPermissionsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params; const [user, access] = await Promise.all([getManagedUser(id), getUserAccessContext()]); if (!user) notFound();
  const membership = access.memberships.find((m) => m.shopId === user.shopId); if (!membership?.permissions.canUpdate) throw new Error("You do not have permission to update user permissions.");
  return <div className="space-y-4 p-4 sm:p-6"><div className="flex items-start justify-between gap-3"><div><h1 className="text-xl font-semibold">User Permissions</h1><p className="mt-1 text-xs text-slate-400">Control which Billnivo modules and actions this user can access.</p></div><Link href="/users" className="text-xs font-medium text-indigo-600">← Back to Users</Link></div>
  <Card className="p-4"><div className="flex flex-wrap items-center gap-4"><UserAvatar user={user}/><div className="min-w-[180px]"><p className="text-sm font-semibold">{user.fullName}</p><p className="text-[10px] text-slate-400">{user.email}</p></div><div><p className="text-[9px] text-slate-400">Role</p><RoleBadge role={user.role}/></div><div><p className="text-[9px] text-slate-400">Shop</p><p className="text-xs">{user.shopName}</p></div><div><p className="text-[9px] text-slate-400">Branch</p><p className="text-xs">{user.branchName}</p></div></div></Card>
  <div className="grid gap-2 sm:grid-cols-3 lg:grid-cols-6">{USER_ROLES.map((role) => <div key={role.value} className={role.value === user.role ? "rounded-xl border border-indigo-500 bg-indigo-50 p-3 dark:bg-indigo-500/10" : "rounded-xl border border-slate-200 p-3 dark:border-slate-800"}><p className="text-xs font-semibold">{role.label}</p><p className="mt-1 text-[9px] text-slate-400">{role.description}</p></div>)}</div>
  <Card className="p-4"><PermissionsEditor user={user}/></Card></div>;
}
```

==================================================
NEW FILE: src/app/users/loading.tsx
==================================================

File: src/app/users/loading.tsx

```tsx
import { Skeleton } from "@/components/ui/primitives";
export default function Loading() { return <div className="space-y-4 p-4 sm:p-6"><div className="flex justify-between"><div><Skeleton className="h-6 w-40"/><Skeleton className="mt-2 h-3 w-72"/></div><Skeleton className="h-9 w-24"/></div><div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">{Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-24 rounded-xl"/>)}</div><Skeleton className="h-14 rounded-xl"/><Skeleton className="h-[420px] rounded-xl"/></div>; }
```

==================================================
NEW FILE: src/app/users/error.tsx
==================================================

File: src/app/users/error.tsx

```tsx
"use client";
import { Button } from "@/components/ui/primitives";
export default function ErrorPage({ reset }: { error: Error; reset: () => void }) { return <div className="grid min-h-[60vh] place-items-center p-6"><div className="max-w-md rounded-xl border border-rose-200 bg-white p-6 text-center shadow-sm dark:border-rose-900 dark:bg-[#0b1c2a]"><h2 className="text-base font-semibold">Unable to load Users &amp; Permissions</h2><p className="mt-2 text-xs text-slate-500">Something went wrong while loading user data. Please try again.</p><Button className="mt-4" onClick={reset}>Retry</Button></div></div>; }
```

==================================================
UPDATE FILE: src/components/layout/sidebar.tsx
==================================================

File: src/components/layout/sidebar.tsx

```tsx
"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BarChart3, Boxes, Building2, CircleDollarSign, Contact, CreditCard, FileBarChart, FileText, Gauge, GitBranch, HandCoins, Package, Receipt, ShoppingCart, Truck, Users, X } from "lucide-react";
import { BillnivoLogo } from "@/components/ui/billnivo-logo";
import { cn } from "@/lib/utils";

const navigation = [
  { label: "Dashboard", icon: Gauge, href: "/dashboard" }, { label: "Sales / POS", icon: ShoppingCart, href: "/sales/pos" },
  { label: "Products", icon: Package, href: "/products" }, { label: "Purchases", icon: Receipt, href: "/purchases" },
  { label: "Inventory", icon: Boxes, href: "/inventory" }, { label: "Customers", icon: Contact, href: "/customers" },
  { label: "Suppliers", icon: Truck, href: "/suppliers" }, { label: "Invoices", icon: FileText, href: "/invoices" },
  { label: "Payments", icon: CreditCard, href: "/payments" }, { label: "Expenses", icon: HandCoins, href: "/expenses" },
  { label: "Profit & Loss", icon: BarChart3, href: "/profit-loss" }, { label: "Reports", icon: FileBarChart, href: "/reports" },
  { label: "Shops", icon: Building2, href: "/shops" }, { label: "Users", icon: Users, href: "/users" }, { label: "Branches", icon: GitBranch, href: "/branches" },
];

export function Sidebar({ mobileOpen, onClose }: { mobileOpen: boolean; onClose: () => void }) {
  const pathname = usePathname();
  return <>{mobileOpen && <button className="fixed inset-0 z-40 bg-slate-950/40 lg:hidden" onClick={onClose} aria-label="Close navigation"/>}<aside className={cn("fixed inset-y-0 left-0 z-50 flex w-[142px] flex-col border-r border-slate-200 bg-white transition-transform dark:border-slate-800 dark:bg-[#071521] lg:translate-x-0", mobileOpen ? "translate-x-0" : "-translate-x-full")}><div className="flex h-14 items-center justify-between px-5"><Link href="/"><BillnivoLogo/></Link><button className="lg:hidden" onClick={onClose} aria-label="Close sidebar"><X className="size-4"/></button></div><nav className="flex-1 space-y-0.5 overflow-y-auto px-2 py-3">{navigation.map((item) => { const Icon = item.icon; const active = pathname === item.href || pathname.startsWith(`${item.href}/`); return <Link href={item.href} key={item.label} onClick={onClose} className={cn("flex h-8 items-center gap-2.5 rounded-md px-3 text-[11px] font-medium transition", active ? "bg-gradient-to-r from-indigo-600 to-violet-600 text-white shadow-sm" : "text-slate-500 hover:bg-slate-100 hover:text-slate-950 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white")}><Icon className="size-3.5"/><span>{item.label}</span></Link>; })}</nav><div className="m-3 rounded-xl border border-slate-200 p-3 dark:border-slate-800"><div className="flex gap-2"><CircleDollarSign className="size-4 text-indigo-500"/><div><p className="text-[10px] font-semibold">Need Help?</p><p className="text-[9px] text-slate-400">We&apos;re here for you</p></div></div><button type="button" className="mt-3 h-8 w-full rounded-md border border-slate-200 text-[10px] font-medium text-indigo-600 dark:border-slate-700 dark:text-indigo-400">Contact Support</button></div></aside></>;
}
```

==================================================
NEW FILE: supabase/migrations/20260813_users_permissions_management.sql
==================================================

File: supabase/migrations/20260813_users_permissions_management.sql

```sql
-- ============================================================
-- BILLNIVO - USERS & PERMISSIONS
-- Apply after the existing shop/user migration and before using /users.
-- ============================================================

alter table public.shop_user_permissions
  add column if not exists can_view boolean not null default false,
  add column if not exists can_create boolean not null default false,
  add column if not exists can_update boolean not null default false,
  add column if not exists can_delete boolean not null default false;

update public.shop_user_permissions
set can_view = enabled,
    can_create = enabled,
    can_update = enabled,
    can_delete = enabled
where enabled = true
  and can_view = false and can_create = false and can_update = false and can_delete = false;

alter table public.shop_user_permissions drop constraint if exists shop_user_permissions_permission_key_check;
alter table public.shop_user_permissions add constraint shop_user_permissions_permission_key_check check (
  permission_key in (
    'dashboard','counters','purchases','stock','pos','customers','expenses','profit','reports',
    'shops','users','branches','products','suppliers','invoices','payments'
  )
);

delete from public.shop_user_permissions where permission_key = 'settings';

create or replace function public.billnivo_has_action_permission(
  p_shop_id uuid,
  p_permission_key text,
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
      on p.shop_user_id = su.id and p.permission_key = p_permission_key
    where su.user_id = auth.uid()
      and su.shop_id = p_shop_id
      and su.is_active = true
      and su.deleted_at is null
      and (
        su.role in ('owner','admin')
        or (
          coalesce(p.enabled,false) = true
          and case p_action
            when 'view' then coalesce(p.can_view,false)
            when 'create' then coalesce(p.can_create,false)
            when 'update' then coalesce(p.can_update,false)
            when 'delete' then coalesce(p.can_delete,false)
            else false
          end
        )
      )
  );
$$;
revoke all on function public.billnivo_has_action_permission(uuid,text,text) from public;
grant execute on function public.billnivo_has_action_permission(uuid,text,text) to authenticated;

-- User records: own membership is always readable; other rows require users:view.
drop policy if exists billnivo_shop_users_select on public.shop_users;
create policy billnivo_shop_users_select on public.shop_users
for select to authenticated
using (user_id = auth.uid() or public.billnivo_has_action_permission(shop_id,'users','view'));

-- Permission rows: own permission rows can be read; managers need users:view.
drop policy if exists billnivo_staff_permissions_select on public.shop_user_permissions;
create policy billnivo_staff_permissions_select on public.shop_user_permissions
for select to authenticated
using (
  public.billnivo_has_action_permission(shop_id,'users','view')
  or exists (select 1 from public.shop_users su where su.id = shop_user_id and su.user_id = auth.uid())
);

-- Shop/branch labels required by the user screen remain tenant scoped.
drop policy if exists billnivo_branches_select on public.branches;
create policy billnivo_branches_select on public.branches
for select to authenticated
using (
  public.billnivo_has_shop_role(shop_id, array['owner','admin','manager','cashier','inventory','accountant'])
  or public.billnivo_has_action_permission(shop_id,'users','view')
  or public.billnivo_has_action_permission(shop_id,'branches','view')
);

create or replace function public.billnivo_user_actor(p_shop_id uuid, p_action text)
returns public.shop_users
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare v_actor public.shop_users%rowtype;
begin
  select * into v_actor
  from public.shop_users
  where user_id = auth.uid() and shop_id = p_shop_id and is_active = true and deleted_at is null
  order by created_at limit 1;
  if v_actor.id is null then raise exception 'You are not authorized for this shop.'; end if;
  if not public.billnivo_has_action_permission(p_shop_id,'users',p_action) then raise exception 'You do not have permission to perform this action.'; end if;
  return v_actor;
end;
$$;
revoke all on function public.billnivo_user_actor(uuid,text) from public;
grant execute on function public.billnivo_user_actor(uuid,text) to authenticated;

create or replace function public.billnivo_role_rank(p_role text)
returns integer language sql immutable as $$
  select case p_role when 'owner' then 60 when 'admin' then 50 when 'manager' then 40 when 'accountant' then 30 when 'inventory' then 20 when 'cashier' then 10 else 0 end;
$$;

create or replace function public.billnivo_assert_user_target(
  p_actor public.shop_users,
  p_target public.shop_users,
  p_next_role text default null
)
returns void language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if p_target.id is null then raise exception 'User not found.'; end if;
  if p_actor.role = 'owner' then return; end if;
  if p_target.role = 'owner' or p_next_role = 'owner' then raise exception 'Only an owner can manage an owner account.'; end if;
  if public.billnivo_role_rank(p_target.role) >= public.billnivo_role_rank(p_actor.role) then raise exception 'You cannot manage a user with an equal or higher role.'; end if;
  if p_next_role is not null and public.billnivo_role_rank(p_next_role) >= public.billnivo_role_rank(p_actor.role) then raise exception 'You cannot assign a role equal to or higher than your own role.'; end if;
end;
$$;

create or replace function public.billnivo_seed_role_permissions(p_shop_id uuid, p_staff_id uuid, p_role text)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare v_key text; v_enabled boolean;
begin
  delete from public.shop_user_permissions where shop_user_id = p_staff_id;
  foreach v_key in array array['dashboard','counters','purchases','stock','pos','customers','expenses','profit','reports','shops','users','branches','products','suppliers','invoices','payments'] loop
    v_enabled := case
      when p_role in ('owner','admin') then true
      when p_role = 'manager' then v_key = any(array['dashboard','counters','purchases','stock','pos','customers','expenses','reports','products','suppliers','invoices','payments','branches','users'])
      when p_role = 'cashier' then v_key = any(array['dashboard','counters','pos','customers','invoices','payments'])
      when p_role = 'inventory' then v_key = any(array['dashboard','purchases','stock','products','suppliers'])
      when p_role = 'accountant' then v_key = any(array['dashboard','purchases','expenses','profit','reports','invoices','payments'])
      else false end;
    insert into public.shop_user_permissions(shop_id,shop_user_id,permission_key,enabled,can_view,can_create,can_update,can_delete)
    values (p_shop_id,p_staff_id,v_key,v_enabled,v_enabled,
      case when v_key='dashboard' then false else v_enabled end,
      case when v_key='dashboard' then false else v_enabled end,
      case when p_role in ('owner','admin') and v_key<>'dashboard' then v_enabled else false end)
    on conflict (shop_user_id,permission_key) do update set
      enabled=excluded.enabled,can_view=excluded.can_view,can_create=excluded.can_create,can_update=excluded.can_update,can_delete=excluded.can_delete,updated_at=now();
  end loop;
end;
$$;

create or replace function public.billnivo_user_create_membership(
  p_user_id uuid, p_shop_id uuid, p_branch_id uuid, p_full_name text, p_email text,
  p_mobile text, p_role text, p_is_active boolean
)
returns uuid language plpgsql security definer set search_path = public, pg_temp as $$
declare v_actor public.shop_users%rowtype; v_staff_id uuid;
begin
  v_actor := public.billnivo_user_actor(p_shop_id,'create');
  if p_role not in ('owner','admin','manager','cashier','inventory','accountant') then raise exception 'Invalid role.'; end if;
  if v_actor.role <> 'owner' and public.billnivo_role_rank(p_role) >= public.billnivo_role_rank(v_actor.role) then raise exception 'You cannot assign a role equal to or higher than your own role.'; end if;
  if p_branch_id is not null and not exists(select 1 from public.branches where id=p_branch_id and shop_id=p_shop_id and is_active=true) then raise exception 'Invalid branch.'; end if;
  if exists(select 1 from public.shop_users where shop_id=p_shop_id and user_id=p_user_id and deleted_at is null) then raise exception 'User already exists.'; end if;
  insert into public.shop_users(shop_id,branch_id,user_id,full_name,email,mobile,role,is_active)
  values(p_shop_id,p_branch_id,p_user_id,btrim(p_full_name),lower(btrim(p_email)),nullif(btrim(coalesce(p_mobile,'')),''),p_role,p_is_active)
  returning id into v_staff_id;
  perform public.billnivo_seed_role_permissions(p_shop_id,v_staff_id,p_role);
  return v_staff_id;
end;
$$;
revoke all on function public.billnivo_user_create_membership(uuid,uuid,uuid,text,text,text,text,boolean) from public;
grant execute on function public.billnivo_user_create_membership(uuid,uuid,uuid,text,text,text,text,boolean) to authenticated;

create or replace function public.billnivo_user_update_membership(
  p_staff_id uuid, p_shop_id uuid, p_branch_id uuid, p_full_name text, p_email text,
  p_mobile text, p_role text, p_is_active boolean
)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare v_actor public.shop_users%rowtype; v_target public.shop_users%rowtype;
begin
  v_actor := public.billnivo_user_actor(p_shop_id,'update');
  select * into v_target from public.shop_users where id=p_staff_id and shop_id=p_shop_id and deleted_at is null for update;
  perform public.billnivo_assert_user_target(v_actor,v_target,p_role);
  if v_target.user_id=auth.uid() and p_is_active=false then raise exception 'You cannot deactivate your own account.'; end if;
  if p_branch_id is not null and not exists(select 1 from public.branches where id=p_branch_id and shop_id=p_shop_id and is_active=true) then raise exception 'Invalid branch.'; end if;
  update public.shop_users set branch_id=p_branch_id,full_name=btrim(p_full_name),email=lower(btrim(p_email)),mobile=nullif(btrim(coalesce(p_mobile,'')),''),role=p_role,is_active=p_is_active where id=p_staff_id;
  if v_target.role <> p_role then perform public.billnivo_seed_role_permissions(p_shop_id,p_staff_id,p_role); end if;
end;
$$;
revoke all on function public.billnivo_user_update_membership(uuid,uuid,uuid,text,text,text,text,boolean) from public;
grant execute on function public.billnivo_user_update_membership(uuid,uuid,uuid,text,text,text,text,boolean) to authenticated;

create or replace function public.billnivo_user_permissions_set(p_staff_id uuid,p_shop_id uuid,p_permissions jsonb)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare v_actor public.shop_users%rowtype; v_target public.shop_users%rowtype; v_item jsonb; v_key text;
begin
  v_actor := public.billnivo_user_actor(p_shop_id,'update');
  select * into v_target from public.shop_users where id=p_staff_id and shop_id=p_shop_id and deleted_at is null for update;
  perform public.billnivo_assert_user_target(v_actor,v_target,null);
  if v_target.user_id=auth.uid() then raise exception 'You cannot change your own User Management permissions from this screen.'; end if;
  if v_target.role in ('owner','admin') then raise exception 'Owner and Admin permissions are enforced as full access by role.'; end if;
  for v_item in select * from jsonb_array_elements(coalesce(p_permissions,'[]'::jsonb)) loop
    v_key := v_item->>'permission_key';
    if v_key not in ('dashboard','counters','purchases','stock','pos','customers','expenses','profit','reports','shops','users','branches','products','suppliers','invoices','payments') then raise exception 'Invalid permission key.'; end if;
    insert into public.shop_user_permissions(shop_id,shop_user_id,permission_key,enabled,can_view,can_create,can_update,can_delete)
    values(p_shop_id,p_staff_id,v_key,coalesce((v_item->>'enabled')::boolean,false),coalesce((v_item->>'can_view')::boolean,false),coalesce((v_item->>'can_create')::boolean,false),coalesce((v_item->>'can_update')::boolean,false),coalesce((v_item->>'can_delete')::boolean,false))
    on conflict(shop_user_id,permission_key) do update set enabled=excluded.enabled,can_view=excluded.can_view,can_create=excluded.can_create,can_update=excluded.can_update,can_delete=excluded.can_delete,updated_at=now();
  end loop;
end;
$$;
revoke all on function public.billnivo_user_permissions_set(uuid,uuid,jsonb) from public;
grant execute on function public.billnivo_user_permissions_set(uuid,uuid,jsonb) to authenticated;

create or replace function public.billnivo_user_change_branch(p_staff_id uuid,p_shop_id uuid,p_branch_id uuid)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare v_actor public.shop_users%rowtype; v_target public.shop_users%rowtype;
begin
  v_actor := public.billnivo_user_actor(p_shop_id,'update');
  select * into v_target from public.shop_users where id=p_staff_id and shop_id=p_shop_id and deleted_at is null for update;
  perform public.billnivo_assert_user_target(v_actor,v_target,null);
  if p_branch_id is not null and not exists(select 1 from public.branches where id=p_branch_id and shop_id=p_shop_id and is_active=true) then raise exception 'Invalid branch.'; end if;
  update public.shop_users set branch_id=p_branch_id where id=p_staff_id;
end;
$$;
revoke all on function public.billnivo_user_change_branch(uuid,uuid,uuid) from public;
grant execute on function public.billnivo_user_change_branch(uuid,uuid,uuid) to authenticated;

create or replace function public.billnivo_user_set_status(p_staff_id uuid,p_shop_id uuid,p_active boolean)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare v_actor public.shop_users%rowtype; v_target public.shop_users%rowtype;
begin
  v_actor := public.billnivo_user_actor(p_shop_id,'delete');
  select * into v_target from public.shop_users where id=p_staff_id and shop_id=p_shop_id and deleted_at is null for update;
  perform public.billnivo_assert_user_target(v_actor,v_target,null);
  if v_target.user_id=auth.uid() and p_active=false then raise exception 'You cannot deactivate your own account.'; end if;
  if v_target.role='owner' and p_active=false then raise exception 'The owner account cannot be deactivated.'; end if;
  update public.shop_users set is_active=p_active where id=p_staff_id;
end;
$$;
revoke all on function public.billnivo_user_set_status(uuid,uuid,boolean) from public;
grant execute on function public.billnivo_user_set_status(uuid,uuid,boolean) to authenticated;
```

## 8. Apply / verify

After adding this MD to your `CodeMD` folder, run your existing installer and then apply the SQL migration. Recommended checks:

```bash
npm run lint && npm run build
```

Test with Owner, Admin, Manager and Cashier accounts, including a user with `users.enabled=true` but only `can_view=true`.