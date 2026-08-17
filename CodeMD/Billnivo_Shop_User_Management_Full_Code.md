# Billnivo — Shop & User Management — Full Implementation

## 1. Analyze the uploaded UI

The reference is a split desktop administration workspace. The left half is **Shop Profile**, with logo upload and compact business fields. The right half is **Users & Staff**, containing four KPI cards, user search/filter controls, a staff table, pagination and an **Add User** drawer. The lower state confirms the same layout in Billnivo dark theme. The drawer contains user identity, role, branch, password/invitation access, status and a two-column permission grid.

Responsive adaptation keeps the existing Billnivo shell: on smaller widths the two main panels stack, the shared sidebar becomes its existing drawer, tables scroll horizontally, and the user form remains a viewport-height right drawer.

## 2. Identify the module and features

Implemented: Shop Profile, shop logo, business/contact/tax/address/currency/financial-year/invoice-prefix/timezone fields, staff list, server-side search/filter/pagination, Owner/Admin/Manager/Cashier/Inventory Staff/Accountant roles, branch assignment, active/inactive status, last login display, Add/View/Edit user, secure deactivate/reactivate, soft-delete membership, permission management, Supabase Auth password user creation, Supabase Auth invitation, reset-password email, current-user password change, validation, loading, empty, success and API/server-error states.

## 3. Existing Supabase tables required

The module reuses `shops`, `branches` and `shop_users`. `shops` already has the core business profile fields and `logo_url`; `branches` is already shop-scoped; `shop_users` already maps `auth.users.id` to `shop_id`, optional `branch_id`, role, active state and `last_login_at`. No duplicate shop or user profile table is created.

The base schema does **not** have per-user module permissions, a stored access type, soft-delete membership fields, or the timezone visible in the design. Those gaps are handled explicitly in the migration under **DATABASE CHANGES REQUIRED**.

## 4. Database relationships used

```text
auth.users
   │
   ▼
shop_users ─────────────► shops
   │                        │
   ├── branch_id ─────────► branches
   │
   └── id ────────────────► shop_user_permissions
```

The browser never supplies a trusted tenant id. Server reads/actions resolve `auth.uid()` -> active `shop_users` -> `shop_id` before accessing shop/staff records. Supabase RLS remains the final database boundary.

## 5. Complete file/folder structure

```text
src/
├── app/
│   ├── page.tsx                         # update
│   ├── settings/shop-users/
│   │   ├── page.tsx
│   │   ├── loading.tsx
│   │   └── error.tsx
│   └── users/[id]/
│       ├── page.tsx                     # update legacy route
│       └── edit/page.tsx                # update legacy route
├── components/
│   ├── layout/
│   │   ├── header.tsx                   # update
│   │   └── sidebar.tsx                  # update
│   └── shop-users/
│       ├── permission-grid.tsx
│       ├── shop-profile-form.tsx
│       ├── shop-user-management.tsx
│       ├── user-drawer.tsx
│       └── users-panel.tsx
├── lib/supabase/
│   └── admin.ts
├── services/shop-users/
│   ├── auth.ts
│   ├── queries.ts
│   └── mutations.ts
├── types/
│   └── shop-users.ts
└── validations/
    └── shop-users.ts

supabase/migrations/
└── 20260811_shop_user_management.sql
```

## 6. Required npm packages

No new npm dependency is required. The existing Billnivo package already contains Next.js, React, TypeScript, Tailwind CSS, `@supabase/ssr`, `@supabase/supabase-js` and Lucide React.

## 7. Installation commands

No installation command is required.

## 8. Environment variables required

Keep the existing public variables and add the two values required for **server-side Auth administration and redirect links**:

```env
NEXT_PUBLIC_SUPABASE_URL=...
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=...
NEXT_PUBLIC_APP_URL=https://your-billnivo-domain.example

# SERVER ONLY. Never expose this in a client component or NEXT_PUBLIC_ variable.
SUPABASE_SERVICE_ROLE_KEY=...
```

`SUPABASE_SERVICE_ROLE_KEY` is genuinely required for `auth.admin.createUser`, `inviteUserByEmail` and administrative Auth-profile updates. It is imported only from a `server-only` module. If you prefer not to keep that key in the Next.js server environment, move those three Auth Admin operations to a trusted Supabase Edge Function; the browser still must never receive the key.

## 9. Complete code file-by-file

### NEW FILE: `src/types/shop-users.ts`

Strong types for shop profile, staff, roles, permissions, filters and action responses.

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

### NEW FILE: `src/validations/shop-users.ts`

Reusable validation plus role and permission defaults.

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

### NEW FILE: `src/lib/supabase/admin.ts`

Server-only Supabase Auth Admin client used only for creating/inviting/updating staff Auth accounts.

File: src/lib/supabase/admin.ts

```ts
import "server-only";

import { createClient as createSupabaseClient } from "@supabase/supabase-js";

export function createAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !serviceRoleKey) {
    throw new Error(
      "Server user administration is not configured. Add SUPABASE_SERVICE_ROLE_KEY to the server environment.",
    );
  }

  return createSupabaseClient(url, serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}
```

### NEW FILE: `src/services/shop-users/auth.ts`

Authenticated tenant and role resolution for this protected module.

File: src/services/shop-users/auth.ts

```ts
import "server-only";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { ShopContext, ShopRole } from "@/types/shop-users";

export type ShopUsersPermission = "read" | "manage" | "shop_update";

const roleAccess: Record<ShopUsersPermission, ShopRole[]> = {
  read: ["owner", "admin", "manager"],
  manage: ["owner", "admin"],
  shop_update: ["owner", "admin"],
};

export async function requireShopUsersContext(
  permission: ShopUsersPermission = "read",
): Promise<ShopContext> {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) redirect("/login");

  const { data, error } = await supabase
    .from("shop_users")
    .select("id,shop_id,branch_id,role,is_active,deleted_at")
    .eq("user_id", user.id)
    .eq("is_active", true)
    .is("deleted_at", null)
    .limit(1)
    .maybeSingle();

  if (error) {
    console.error("Unable to resolve shop user context", error);
    throw new Error("Unable to verify your Billnivo account.");
  }

  if (!data) throw new Error("No active shop is assigned to this account.");

  const role = data.role as ShopRole;
  if (!roleAccess[permission].includes(role)) {
    throw new Error("You do not have permission to perform this action.");
  }

  return {
    userId: user.id,
    shopUserId: data.id,
    shopId: data.shop_id,
    branchId: data.branch_id,
    role,
  };
}
```

### NEW FILE: `src/services/shop-users/queries.ts`

Shop, branch, user, permission, statistics, search and pagination reads.

File: src/services/shop-users/queries.ts

```ts
import "server-only";

import { createClient } from "@/lib/supabase/server";
import { requireShopUsersContext } from "@/services/shop-users/auth";
import { normalizePermissions } from "@/validations/shop-users";
import type {
  BranchOption,
  PermissionValue,
  ShopProfileRecord,
  StaffFilters,
  StaffListResult,
  StaffStats,
  StaffUser,
} from "@/types/shop-users";

interface BranchJoin {
  name: string;
}

interface PermissionJoin {
  permission_key: PermissionValue["key"];
  enabled: boolean;
}

interface StaffDbRow {
  id: string;
  user_id: string;
  full_name: string;
  mobile: string | null;
  email: string | null;
  role: StaffUser["role"];
  branch_id: string | null;
  is_active: boolean;
  last_login_at: string | null;
  access_type: StaffUser["accessType"] | null;
  branches: BranchJoin | BranchJoin[] | null;
  shop_user_permissions: PermissionJoin[] | null;
}

function singleBranch(value: StaffDbRow["branches"]): BranchJoin | null {
  if (!value) return null;
  return Array.isArray(value) ? (value[0] ?? null) : value;
}

function mapStaff(row: StaffDbRow): StaffUser {
  const branch = singleBranch(row.branches);
  const permissions = normalizePermissions(
    (row.shop_user_permissions ?? []).map((item) => ({
      key: item.permission_key,
      enabled: item.enabled,
    })),
  );

  return {
    id: row.id,
    userId: row.user_id,
    fullName: row.full_name,
    mobile: row.mobile ?? "",
    email: row.email ?? "",
    role: row.role,
    branchId: row.branch_id,
    branchName: branch?.name ?? "All branches",
    status: row.is_active ? "active" : "inactive",
    lastLoginAt: row.last_login_at,
    accessType: row.access_type ?? "password",
    permissions,
  };
}

export async function getShopProfile(): Promise<ShopProfileRecord> {
  const context = await requireShopUsersContext("read");
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("shops")
    .select(
      "id,name,owner_name,business_type,mobile,email,gst_number,tax_number,address,city,state,country,postal_code,currency,financial_year_start,invoice_prefix,timezone,logo_url,status",
    )
    .eq("id", context.shopId)
    .single();

  if (error || !data) {
    console.error("Shop profile query failed", error);
    throw new Error("Unable to load shop details.");
  }

  return {
    id: data.id,
    name: data.name,
    ownerName: data.owner_name ?? "",
    businessType: data.business_type ?? "",
    mobile: data.mobile ?? "",
    email: data.email ?? "",
    gstNumber: data.gst_number ?? "",
    taxNumber: data.tax_number ?? "",
    address: data.address ?? "",
    city: data.city ?? "",
    state: data.state ?? "",
    country: data.country ?? "India",
    postalCode: data.postal_code ?? "",
    currency: data.currency ?? "INR",
    financialYearStart: data.financial_year_start ?? "",
    invoicePrefix: data.invoice_prefix ?? "INV",
    timezone: data.timezone ?? "Asia/Kolkata",
    logoUrl: data.logo_url,
    status: data.status,
  };
}

export async function getBranches(): Promise<BranchOption[]> {
  const context = await requireShopUsersContext("read");
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("branches")
    .select("id,name,code,is_main")
    .eq("shop_id", context.shopId)
    .eq("is_active", true)
    .order("is_main", { ascending: false })
    .order("name", { ascending: true });

  if (error) {
    console.error("Branch query failed", error);
    throw new Error("Unable to load branches.");
  }

  return (data ?? []).map((branch) => ({
    id: branch.id,
    name: branch.name,
    code: branch.code,
    isMain: branch.is_main,
  }));
}

export async function getStaffStats(): Promise<StaffStats> {
  await requireShopUsersContext("read");
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("billnivo_staff_stats");

  if (error) {
    console.error("Staff stats RPC failed", error);
    throw new Error("Unable to load user statistics.");
  }

  const value = (data ?? {}) as Record<string, number>;
  return {
    totalUsers: Number(value.total_users ?? 0),
    activeUsers: Number(value.active_users ?? 0),
    cashiers: Number(value.cashiers ?? 0),
    managers: Number(value.managers ?? 0),
  };
}

export async function getStaffList(filters: StaffFilters = {}): Promise<StaffListResult> {
  const context = await requireShopUsersContext("read");
  const supabase = await createClient();
  const pageSize = Math.min(Math.max(filters.pageSize ?? 5, 5), 50);
  const page = Math.max(filters.page ?? 1, 1);
  const from = (page - 1) * pageSize;
  const to = from + pageSize - 1;

  let query = supabase
    .from("shop_users")
    .select(
      "id,user_id,full_name,mobile,email,role,branch_id,is_active,last_login_at,access_type,branches!shop_users_branch_id_fkey(name),shop_user_permissions(permission_key,enabled)",
      { count: "exact" },
    )
    .eq("shop_id", context.shopId)
    .is("deleted_at", null);

  const search = filters.query?.trim();
  if (search) {
    const safe = search.replace(/[(),]/g, " ").trim();
    query = query.or(
      `full_name.ilike.%${safe}%,email.ilike.%${safe}%,mobile.ilike.%${safe}%`,
    );
  }
  if (filters.role && filters.role !== "all") query = query.eq("role", filters.role);
  if (filters.status && filters.status !== "all") query = query.eq("is_active", filters.status === "active");

  const { data, error, count } = await query
    .order("created_at", { ascending: true })
    .range(from, to);

  if (error) {
    console.error("Staff list query failed", error);
    throw new Error("Unable to load users.");
  }

  const rows = (data ?? []) as unknown as StaffDbRow[];
  const total = count ?? 0;
  return {
    rows: rows.map(mapStaff),
    total,
    page,
    pageSize,
    totalPages: Math.max(1, Math.ceil(total / pageSize)),
  };
}

export async function getStaffUser(id: string): Promise<StaffUser> {
  const context = await requireShopUsersContext("read");
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("shop_users")
    .select(
      "id,user_id,full_name,mobile,email,role,branch_id,is_active,last_login_at,access_type,branches!shop_users_branch_id_fkey(name),shop_user_permissions(permission_key,enabled)",
    )
    .eq("shop_id", context.shopId)
    .eq("id", id)
    .is("deleted_at", null)
    .single();

  if (error || !data) throw new Error("User could not be found.");
  return mapStaff(data as unknown as StaffDbRow);
}
```

### NEW FILE: `src/services/shop-users/mutations.ts`

Server Actions for shop updates, Auth user creation/invitation, staff updates, status, archive and passwords.

File: src/services/shop-users/mutations.ts

```ts
"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireShopUsersContext } from "@/services/shop-users/auth";
import {
  normalizePermissions,
  validateShopFields,
  validateStaffInput,
} from "@/validations/shop-users";
import type { ActionResult, StaffFormInput } from "@/types/shop-users";

function text(formData: FormData, key: string) {
  return String(formData.get(key) ?? "").trim();
}

function friendlyError(error: unknown, fallback: string) {
  const message = error instanceof Error ? error.message : "";
  if (/already.*registered|already exists|duplicate/i.test(message)) return "A user with this email already exists.";
  if (/permission|not allowed|forbidden/i.test(message)) return "You do not have permission to perform this action.";
  if (/branch/i.test(message)) return "Select a valid branch for this shop.";
  return fallback;
}

export async function updateShopAction(formData: FormData): Promise<ActionResult<{ logoUrl: string | null }>> {
  const context = await requireShopUsersContext("shop_update");
  const values = {
    name: text(formData, "name"),
    ownerName: text(formData, "ownerName"),
    businessType: text(formData, "businessType"),
    mobile: text(formData, "mobile"),
    email: text(formData, "email").toLowerCase(),
    gstNumber: text(formData, "gstNumber"),
    taxNumber: text(formData, "taxNumber"),
    address: text(formData, "address"),
    city: text(formData, "city"),
    state: text(formData, "state"),
    country: text(formData, "country"),
    postalCode: text(formData, "postalCode"),
    currency: text(formData, "currency"),
    financialYearStart: text(formData, "financialYearStart"),
    invoicePrefix: text(formData, "invoicePrefix"),
    timezone: text(formData, "timezone") || "Asia/Kolkata",
  };
  const fieldErrors = validateShopFields(values);
  if (Object.keys(fieldErrors).length) {
    return { ok: false, message: "Please correct the highlighted fields.", fieldErrors };
  }

  const supabase = await createClient();
  let logoUrl: string | null = text(formData, "existingLogoUrl") || null;
  const logo = formData.get("logo");

  if (logo instanceof File && logo.size > 0) {
    if (logo.size > 2 * 1024 * 1024) {
      return { ok: false, message: "Shop logo must be smaller than 2 MB.", fieldErrors: { logo: "Maximum file size is 2 MB." } };
    }
    if (!["image/png", "image/jpeg", "image/svg+xml", "image/webp"].includes(logo.type)) {
      return { ok: false, message: "Unsupported shop logo format.", fieldErrors: { logo: "Use PNG, JPG, WebP or SVG." } };
    }

    const extension = logo.name.split(".").pop()?.toLowerCase() || "png";
    const path = `${context.shopId}/logo-${Date.now()}.${extension}`;
    const bytes = new Uint8Array(await logo.arrayBuffer());
    const { error: uploadError } = await supabase.storage
      .from("shop-assets")
      .upload(path, bytes, { contentType: logo.type, upsert: true });
    if (uploadError) {
      console.error("Shop logo upload failed", uploadError);
      return { ok: false, message: "Unable to upload the shop logo. Please try again." };
    }
    const { data: publicUrl } = supabase.storage.from("shop-assets").getPublicUrl(path);
    logoUrl = publicUrl.publicUrl;
  }

  const { error } = await supabase
    .from("shops")
    .update({
      name: values.name,
      owner_name: values.ownerName,
      business_type: values.businessType || null,
      mobile: values.mobile,
      email: values.email,
      gst_number: values.gstNumber || null,
      tax_number: values.taxNumber || null,
      address: values.address,
      city: values.city,
      state: values.state,
      country: values.country,
      postal_code: values.postalCode || null,
      currency: values.currency,
      financial_year_start: values.financialYearStart,
      invoice_prefix: values.invoicePrefix,
      timezone: values.timezone,
      logo_url: logoUrl,
    })
    .eq("id", context.shopId);

  if (error) {
    console.error("Shop update failed", error);
    return { ok: false, message: "Unable to save shop details. Please try again." };
  }

  revalidatePath("/settings/shop-users");
  return { ok: true, message: "Shop details updated successfully.", data: { logoUrl } };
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

export async function createStaffAction(input: StaffFormInput): Promise<ActionResult<{ id: string }>> {
  const context = await requireShopUsersContext("manage");
  const normalized: StaffFormInput = {
    ...input,
    fullName: input.fullName.trim(),
    mobile: input.mobile.trim(),
    email: input.email.trim().toLowerCase(),
    permissions: normalizePermissions(input.permissions),
  };
  const fieldErrors = validateStaffInput(normalized, true);
  if (Object.keys(fieldErrors).length) return { ok: false, message: "Please correct the highlighted fields.", fieldErrors };

  const supabase = await createClient();
  const { data: duplicate } = await supabase
    .from("shop_users")
    .select("id")
    .eq("shop_id", context.shopId)
    .ilike("email", normalized.email)
    .is("deleted_at", null)
    .maybeSingle();
  if (duplicate) return { ok: false, message: "A user with this email already exists in this shop.", fieldErrors: { email: "Email already exists." } };

  const admin = createAdminClient();
  let authUser = await findAuthUserByEmail(normalized.email);
  const existingAuthUser = Boolean(authUser);
  let createdAuthUser = false;

  try {
    if (!authUser) {
      if (normalized.accessType === "invitation") {
        const redirectTo = `${process.env.NEXT_PUBLIC_APP_URL ?? ""}/auth/callback?next=/settings/shop-users`;
        const { data, error } = await admin.auth.admin.inviteUserByEmail(normalized.email, {
          data: { full_name: normalized.fullName },
          redirectTo: redirectTo.startsWith("http") ? redirectTo : undefined,
        });
        if (error) throw error;
        authUser = data.user;
      } else {
        const { data, error } = await admin.auth.admin.createUser({
          email: normalized.email,
          password: normalized.password,
          email_confirm: true,
          user_metadata: { full_name: normalized.fullName },
        });
        if (error) throw error;
        authUser = data.user;
      }
      createdAuthUser = true;
    } else if (normalized.accessType === "password") {
      return {
        ok: false,
        message: "This email already has a Supabase Auth account. Use Send Invitation or choose another email.",
        fieldErrors: { email: "Existing Auth account." },
      };
    }

    if (!authUser) throw new Error("Unable to create the authentication account.");

    const permissionObject = Object.fromEntries(normalized.permissions.map((item) => [item.key, item.enabled]));
    const { data, error } = await supabase.rpc("billnivo_create_staff_membership", {
      p_user_id: authUser.id,
      p_full_name: normalized.fullName,
      p_mobile: normalized.mobile,
      p_email: normalized.email,
      p_role: normalized.role,
      p_branch_id: normalized.branchId,
      p_is_active: normalized.status === "active",
      p_access_type: normalized.accessType,
      p_permissions: permissionObject,
    });
    if (error) throw error;

    revalidatePath("/settings/shop-users");
    return { ok: true, message: existingAuthUser ? "Existing Supabase Auth account added to this shop successfully." : normalized.accessType === "invitation" ? "User invitation created successfully." : "User added successfully.", data: { id: String(data) } };
  } catch (error) {
    console.error("Create staff failed", error);
    if (createdAuthUser && authUser) {
      const { error: cleanupError } = await admin.auth.admin.deleteUser(authUser.id);
      if (cleanupError) console.error("Auth cleanup after staff failure failed", cleanupError);
    }
    return { ok: false, message: friendlyError(error, "Unable to create user. Please try again.") };
  }
}

export async function updateStaffAction(input: StaffFormInput & { id: string; userId: string }): Promise<ActionResult> {
  await requireShopUsersContext("manage");
  const normalized = {
    ...input,
    fullName: input.fullName.trim(),
    mobile: input.mobile.trim(),
    email: input.email.trim().toLowerCase(),
    permissions: normalizePermissions(input.permissions),
  };
  const fieldErrors = validateStaffInput(normalized, false);
  if (Object.keys(fieldErrors).length) return { ok: false, message: "Please correct the highlighted fields.", fieldErrors };

  const supabase = await createClient();
  const permissionObject = Object.fromEntries(normalized.permissions.map((item) => [item.key, item.enabled]));
  const { error } = await supabase.rpc("billnivo_update_staff", {
    p_staff_id: normalized.id,
    p_full_name: normalized.fullName,
    p_mobile: normalized.mobile,
    p_email: normalized.email,
    p_role: normalized.role,
    p_branch_id: normalized.branchId,
    p_is_active: normalized.status === "active",
    p_access_type: normalized.accessType,
    p_permissions: permissionObject,
  });
  if (error) {
    console.error("Staff DB update failed", error);
    return { ok: false, message: friendlyError(error, "Unable to update user. Please try again.") };
  }

  try {
    const admin = createAdminClient();
    const { error: authError } = await admin.auth.admin.updateUserById(normalized.userId, {
      email: normalized.email,
      user_metadata: { full_name: normalized.fullName },
    });
    if (authError) throw authError;
  } catch (error) {
    console.error("Auth profile update after staff update failed", error);
    return { ok: false, message: "User access was updated, but the authentication email could not be changed. Please retry or reset the user's email in Supabase Auth." };
  }

  revalidatePath("/settings/shop-users");
  return { ok: true, message: "User updated successfully." };
}

export async function setStaffStatusAction(id: string, active: boolean): Promise<ActionResult> {
  await requireShopUsersContext("manage");
  const supabase = await createClient();
  const { error } = await supabase.rpc("billnivo_set_staff_status", { p_staff_id: id, p_active: active });
  if (error) return { ok: false, message: friendlyError(error, "Unable to update user status.") };
  revalidatePath("/settings/shop-users");
  return { ok: true, message: active ? "User activated successfully." : "User deactivated successfully." };
}

export async function archiveStaffAction(id: string): Promise<ActionResult> {
  await requireShopUsersContext("manage");
  const supabase = await createClient();
  const { error } = await supabase.rpc("billnivo_archive_staff", { p_staff_id: id });
  if (error) return { ok: false, message: friendlyError(error, "Unable to delete user.") };
  revalidatePath("/settings/shop-users");
  return { ok: true, message: "User deleted successfully." };
}

export async function sendPasswordResetAction(email: string): Promise<ActionResult> {
  await requireShopUsersContext("manage");
  const supabase = await createClient();
  const redirectTo = `${process.env.NEXT_PUBLIC_APP_URL ?? ""}/auth/update-password`;
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: redirectTo.startsWith("http") ? redirectTo : undefined,
  });
  if (error) {
    console.error("Password reset email failed", error);
    return { ok: false, message: "Unable to send the password reset email." };
  }
  return { ok: true, message: "Password reset email sent successfully." };
}

export async function changeMyPasswordAction(password: string): Promise<ActionResult> {
  await requireShopUsersContext("read");
  if (password.length < 8) return { ok: false, message: "Password must contain at least 8 characters." };
  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password });
  if (error) return { ok: false, message: "Unable to change your password." };
  return { ok: true, message: "Password changed successfully." };
}
```

### NEW FILE: `src/components/shop-users/permission-grid.tsx`

Reusable permission toggle grid matching the reference drawer.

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

### NEW FILE: `src/components/shop-users/shop-profile-form.tsx`

Real Supabase-backed shop profile form and logo upload.

File: src/components/shop-users/shop-profile-form.tsx

```tsx
"use client";

import { FormEvent, useRef, useState } from "react";
import { Camera, Save, Upload } from "lucide-react";
import { Button, Field, Input, Select } from "@/components/ui/primitives";
import { BillnivoLogo } from "@/components/ui/billnivo-logo";
import { updateShopAction } from "@/services/shop-users/mutations";
import { useBillnivo } from "@/providers/billnivo-provider";
import type { ShopProfileRecord } from "@/types/shop-users";

export function ShopProfileForm({ shop, canEdit }: { shop: ShopProfileRecord; canEdit: boolean }) {
  const { addToast } = useBillnivo();
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [preview, setPreview] = useState<string | null>(shop.logoUrl);
  const fileRef = useRef<HTMLInputElement>(null);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!canEdit) return;
    setSaving(true);
    setErrors({});
    const formData = new FormData(event.currentTarget);
    const result = await updateShopAction(formData);
    setSaving(false);
    if (!result.ok) {
      setErrors(result.fieldErrors ?? {});
      addToast(result.message, "error");
      return;
    }
    if (result.data?.logoUrl) setPreview(result.data.logoUrl);
    addToast(result.message, "success");
  };

  const fiscalLabel = shop.financialYearStart
    ? (() => {
        const start = new Date(`${shop.financialYearStart}T00:00:00`);
        if (Number.isNaN(start.getTime())) return shop.financialYearStart;
        const end = new Date(start);
        end.setFullYear(end.getFullYear() + 1);
        end.setDate(end.getDate() - 1);
        return `${start.toLocaleDateString("en-IN", { month: "short", year: "numeric" })} - ${end.toLocaleDateString("en-IN", { month: "short", year: "numeric" })}`;
      })()
    : "Not configured";

  return (
    <section className="min-w-0 border-b border-slate-200 bg-white dark:border-slate-800 dark:bg-[#081722] xl:border-b-0 xl:border-r">
      <form onSubmit={submit} className="p-4 md:p-5">
        <div className="mb-5 flex items-start justify-between gap-4">
          <div>
            <div className="mb-2 flex items-center gap-2 text-[10px] text-slate-400"><span>Settings</span><span>›</span><span>Shop &amp; Users</span><span>›</span><span className="text-slate-600 dark:text-slate-300">Shop Profile</span></div>
            <h1 className="text-xl font-semibold tracking-tight">Shop Profile</h1>
            <p className="mt-1 text-[11px] text-slate-400">Manage your shop details and business information.</p>
          </div>
          {canEdit && <Button type="submit" size="sm" loading={saving}><Save className="size-3.5" />Save Changes</Button>}
        </div>

        <div className="rounded-xl border border-slate-200 p-4 dark:border-slate-800">
          <div className="grid gap-4 lg:grid-cols-[120px_1fr]">
            <div>
              <p className="mb-2 text-[11px] font-medium text-slate-600 dark:text-slate-300">Shop Logo</p>
              <button type="button" disabled={!canEdit} onClick={() => fileRef.current?.click()} className="relative flex h-[142px] w-full flex-col items-center justify-center rounded-lg border border-dashed border-slate-300 bg-slate-50 text-center dark:border-slate-700 dark:bg-slate-950/40 disabled:cursor-default">
                {preview ? <img src={preview} alt="Shop logo" className="size-16 rounded-xl object-cover" /> : <div className="grid size-16 place-items-center rounded-xl bg-indigo-50 dark:bg-indigo-500/10"><BillnivoLogo /></div>}
                {canEdit && <span className="absolute right-2 top-2 grid size-6 place-items-center rounded-full bg-slate-900 text-white dark:bg-slate-700"><Camera className="size-3" /></span>}
                <span className="mt-3 flex items-center gap-1 text-[10px] font-medium text-slate-600 dark:text-slate-300"><Upload className="size-3" />Click to upload</span>
                <span className="mt-1 text-[8px] text-slate-400">PNG, JPG, WebP or SVG. Max 2MB</span>
              </button>
              <input ref={fileRef} name="logo" type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" className="hidden" onChange={(event) => { const file = event.target.files?.[0]; if (file) setPreview(URL.createObjectURL(file)); }} />
              <input type="hidden" name="existingLogoUrl" defaultValue={shop.logoUrl ?? ""} />
              {errors.logo && <p className="mt-1 text-[10px] text-rose-500">{errors.logo}</p>}
            </div>

            <fieldset disabled={!canEdit || saving} className="grid gap-x-3 gap-y-4 sm:grid-cols-2 xl:grid-cols-3 disabled:opacity-75">
              <Field label="Shop Name" required error={errors.name}><Input name="name" defaultValue={shop.name} /></Field>
              <Field label="Owner Name" required error={errors.ownerName}><Input name="ownerName" defaultValue={shop.ownerName} /></Field>
              <Field label="Business Type"><Select name="businessType" defaultValue={shop.businessType}><option value="">Select type</option><option>Retail</option><option>Wholesale</option><option>Service</option><option>Restaurant</option><option>Manufacturing</option><option>Other</option></Select></Field>
              <Field label="Mobile" required error={errors.mobile}><Input name="mobile" defaultValue={shop.mobile} /></Field>
              <Field label="Email" required error={errors.email}><Input name="email" type="email" defaultValue={shop.email} /></Field>
              <Field label="GST / Tax Number"><Input name="gstNumber" defaultValue={shop.gstNumber || shop.taxNumber} /></Field>
              <Field label="Address" required error={errors.address} className="sm:col-span-2"><Input name="address" defaultValue={shop.address} /></Field>
              <Field label="City" required error={errors.city}><Input name="city" defaultValue={shop.city} /></Field>
              <Field label="State" required error={errors.state}><Input name="state" defaultValue={shop.state} /></Field>
              <Field label="Country" required error={errors.country}><Input name="country" defaultValue={shop.country} /></Field>
              <Field label="PIN / Postal Code"><Input name="postalCode" defaultValue={shop.postalCode} /></Field>
              <Field label="Currency" required error={errors.currency}><Select name="currency" defaultValue={shop.currency}><option value="INR">INR - Indian Rupee (₹)</option><option value="USD">USD - US Dollar ($)</option><option value="EUR">EUR - Euro (€)</option><option value="GBP">GBP - Pound Sterling (£)</option></Select></Field>
              <Field label="Financial Year" required error={errors.financialYearStart} hint={fiscalLabel}><Input name="financialYearStart" type="date" defaultValue={shop.financialYearStart} /></Field>
              <Field label="Invoice Prefix" required error={errors.invoicePrefix}><Input name="invoicePrefix" defaultValue={shop.invoicePrefix} /></Field>
              <Field label="Timezone" className="sm:col-span-2 xl:col-span-3"><Select name="timezone" defaultValue={shop.timezone}><option value="Asia/Kolkata">(GMT+05:30) India Standard Time (Asia/Kolkata)</option><option value="Asia/Dubai">(GMT+04:00) Gulf Standard Time (Asia/Dubai)</option><option value="UTC">UTC</option></Select></Field>
              <input type="hidden" name="taxNumber" value={shop.taxNumber} />
            </fieldset>
          </div>
        </div>
      </form>
    </section>
  );
}
```

### NEW FILE: `src/components/shop-users/user-drawer.tsx`

Add/View/Edit user drawer with role, branch, access type, permissions and password flows.

File: src/components/shop-users/user-drawer.tsx

```tsx
"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import { Eye, KeyRound, Mail, UserRound, X } from "lucide-react";
import { Button, Field, Input, Select } from "@/components/ui/primitives";
import { PermissionGrid } from "@/components/shop-users/permission-grid";
import {
  createStaffAction,
  sendPasswordResetAction,
  updateStaffAction,
  changeMyPasswordAction,
} from "@/services/shop-users/mutations";
import {
  permissionsForRole,
  ROLE_OPTIONS,
} from "@/validations/shop-users";
import { useBillnivo } from "@/providers/billnivo-provider";
import type {
  AccessType,
  BranchOption,
  ShopRole,
  StaffFormInput,
  StaffUser,
  UserStatus,
} from "@/types/shop-users";

export type UserDrawerMode = "add" | "view" | "edit";

function emptyForm(branches: BranchOption[]): StaffFormInput {
  return {
    fullName: "",
    mobile: "",
    email: "",
    role: "cashier",
    branchId: branches[0]?.id ?? null,
    status: "active",
    accessType: "password",
    password: "",
    permissions: permissionsForRole("cashier"),
  };
}

function fromUser(user: StaffUser): StaffFormInput {
  return {
    id: user.id,
    fullName: user.fullName,
    mobile: user.mobile,
    email: user.email,
    role: user.role,
    branchId: user.branchId,
    status: user.status,
    accessType: user.accessType,
    permissions: user.permissions,
  };
}

export function UserDrawer({
  open,
  mode,
  user,
  branches,
  currentUserId,
  onClose,
  onSaved,
}: {
  open: boolean;
  mode: UserDrawerMode;
  user: StaffUser | null;
  branches: BranchOption[];
  currentUserId: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { addToast } = useBillnivo();
  const [values, setValues] = useState<StaffFormInput>(() => emptyForm(branches));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [newPassword, setNewPassword] = useState("");
  const isView = mode === "view";
  const title = mode === "add" ? "Add User" : mode === "edit" ? "Edit User" : "User Details";

  useEffect(() => {
    if (!open) return;
    setValues(user ? fromUser(user) : emptyForm(branches));
    setErrors({});
    setNewPassword("");
  }, [open, user, branches]);

  const branchName = useMemo(
    () => branches.find((branch) => branch.id === values.branchId)?.name ?? "Not assigned",
    [branches, values.branchId],
  );

  if (!open) return null;

  const setField = <K extends keyof StaffFormInput>(key: K, value: StaffFormInput[K]) => {
    setValues((current) => ({ ...current, [key]: value }));
    setErrors((current) => ({ ...current, [key]: "" }));
  };

  const setRole = (role: ShopRole) => {
    setValues((current) => ({ ...current, role, permissions: permissionsForRole(role) }));
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (isView) return;
    setBusy(true);
    setErrors({});
    const result = mode === "add"
      ? await createStaffAction(values)
      : await updateStaffAction({ ...values, id: user!.id, userId: user!.userId });
    setBusy(false);
    if (!result.ok) {
      setErrors(result.fieldErrors ?? {});
      addToast(result.message, "error");
      return;
    }
    addToast(result.message, "success");
    onSaved();
    onClose();
  };

  const resetPassword = async () => {
    if (!user) return;
    setBusy(true);
    const result = await sendPasswordResetAction(user.email);
    setBusy(false);
    addToast(result.message, result.ok ? "success" : "error");
  };

  const changePassword = async () => {
    if (!user || user.userId !== currentUserId) return;
    setBusy(true);
    const result = await changeMyPasswordAction(newPassword);
    setBusy(false);
    addToast(result.message, result.ok ? "success" : "error");
    if (result.ok) setNewPassword("");
  };

  return (
    <>
      <button type="button" aria-label="Close user panel" className="fixed inset-0 z-[70] bg-slate-950/35 backdrop-blur-[1px]" onClick={onClose} />
      <aside className="fixed inset-y-0 right-0 z-[80] w-full max-w-[420px] overflow-y-auto border-l border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-[#0b1d2a]">
        <form onSubmit={submit} className="flex min-h-full flex-col">
          <div className="flex items-start justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800">
            <div>
              <h2 className="text-base font-semibold">{title}</h2>
              <p className="mt-1 text-[10px] text-slate-400">{mode === "add" ? "Create a new user and set permissions." : isView ? "View staff account, branch and permissions." : "Update account, branch, role and permissions."}</p>
            </div>
            <button type="button" onClick={onClose} className="text-slate-400 hover:text-slate-700 dark:hover:text-white"><X className="size-4" /></button>
          </div>

          <fieldset disabled={busy || isView} className="flex-1 space-y-5 p-5 disabled:opacity-80">
            {isView && user && (
              <div className="flex items-center gap-3 rounded-xl border border-slate-200 p-3 dark:border-slate-700">
                <div className="grid size-10 place-items-center rounded-full bg-indigo-50 text-indigo-600 dark:bg-indigo-500/10 dark:text-indigo-300"><UserRound className="size-5" /></div>
                <div className="min-w-0"><p className="truncate text-sm font-semibold">{user.fullName}</p><p className="truncate text-[10px] text-slate-400">{user.email} · {branchName}</p></div>
              </div>
            )}

            <section>
              <h3 className="mb-3 text-[11px] font-semibold text-slate-700 dark:text-slate-200">User Details</h3>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Full Name" required error={errors.fullName} className="sm:col-span-2"><Input value={values.fullName} onChange={(e) => setField("fullName", e.target.value)} /></Field>
                <Field label="Mobile" required error={errors.mobile}><Input value={values.mobile} onChange={(e) => setField("mobile", e.target.value)} /></Field>
                <Field label="Email" required error={errors.email}><Input type="email" value={values.email} onChange={(e) => setField("email", e.target.value)} /></Field>
                <Field label="Role" required error={errors.role}><Select value={values.role} onChange={(e) => setRole(e.target.value as ShopRole)}>{ROLE_OPTIONS.map((role) => <option key={role.value} value={role.value}>{role.label}</option>)}</Select></Field>
                <Field label="Branch" required error={errors.branchId}><Select value={values.branchId ?? ""} onChange={(e) => setField("branchId", e.target.value || null)}><option value="">Select branch</option>{branches.map((branch) => <option key={branch.id} value={branch.id}>{branch.name}{branch.isMain ? " (Main)" : ""}</option>)}</Select></Field>
              </div>
            </section>

            {mode === "add" && (
              <section>
                <h3 className="mb-3 text-[11px] font-semibold text-slate-700 dark:text-slate-200">Access Type</h3>
                <div className="grid gap-2 sm:grid-cols-2">
                  {(["password", "invitation"] as AccessType[]).map((type) => (
                    <button key={type} type="button" onClick={() => setField("accessType", type)} className={`rounded-lg border p-3 text-left ${values.accessType === type ? "border-indigo-500 bg-indigo-50/60 dark:bg-indigo-500/10" : "border-slate-200 dark:border-slate-700"}`}>
                      <div className="flex items-center gap-2 text-[11px] font-medium">{type === "password" ? <KeyRound className="size-4" /> : <Mail className="size-4" />}{type === "password" ? "Set Password" : "Send Invitation"}</div>
                      <p className="mt-1 text-[9px] leading-4 text-slate-400">{type === "password" ? "Create the Auth account with an initial password." : "Supabase sends an invitation email."}</p>
                    </button>
                  ))}
                </div>
                {values.accessType === "password" && <Field label="Initial Password" required error={errors.password} className="mt-3"><Input type="password" value={values.password ?? ""} onChange={(e) => setField("password", e.target.value)} autoComplete="new-password" /></Field>}
              </section>
            )}

            <Field label="Status"><Select value={values.status} onChange={(e) => setField("status", e.target.value as UserStatus)}><option value="active">Active</option><option value="inactive">Inactive</option></Select></Field>
            <PermissionGrid value={values.permissions} onChange={(permissions) => setField("permissions", permissions)} disabled={isView} />

            {isView && user && (
              <section className="rounded-xl border border-slate-200 p-3 dark:border-slate-700">
                <p className="text-[10px] uppercase tracking-wide text-slate-400">Last Login</p>
                <p className="mt-1 text-xs font-medium">{user.lastLoginAt ? new Date(user.lastLoginAt).toLocaleString("en-IN") : "Never"}</p>
              </section>
            )}

            {isView && user?.userId === currentUserId && (
              <section className="rounded-xl border border-slate-200 p-3 dark:border-slate-700">
                <h3 className="text-[11px] font-semibold">Change My Password</h3>
                <div className="mt-2 flex gap-2"><Input type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} placeholder="New password (8+ characters)" /><Button type="button" size="sm" loading={busy} onClick={changePassword}>Change</Button></div>
              </section>
            )}
          </fieldset>

          <div className="flex gap-2 border-t border-slate-200 p-4 dark:border-slate-800">
            {isView && user ? (
              <><Button type="button" variant="secondary" className="flex-1" onClick={onClose}>Close</Button><Button type="button" variant="secondary" className="flex-1" loading={busy} onClick={resetPassword}><KeyRound className="size-3.5" />Reset Password</Button></>
            ) : (
              <><Button type="button" variant="secondary" className="flex-1" onClick={onClose}>Cancel</Button><Button type="submit" className="flex-1" loading={busy}>{mode === "add" ? "Create User" : "Update User"}</Button></>
            )}
          </div>
        </form>
      </aside>
    </>
  );
}
```

### NEW FILE: `src/components/shop-users/users-panel.tsx`

User statistics, database-backed search/filter/pagination table and user actions.

File: src/components/shop-users/users-panel.tsx

```tsx
"use client";

import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ChevronLeft, ChevronRight, Eye, Filter, MoreVertical, Pencil, Plus, Search, ShieldCheck, Trash2, UserRoundCheck, Users, WalletCards } from "lucide-react";
import { Button, Card, Select } from "@/components/ui/primitives";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { UserDrawer, type UserDrawerMode } from "@/components/shop-users/user-drawer";
import { archiveStaffAction, setStaffStatusAction } from "@/services/shop-users/mutations";
import { ROLE_OPTIONS } from "@/validations/shop-users";
import { useBillnivo } from "@/providers/billnivo-provider";
import type { BranchOption, ShopRole, StaffListResult, StaffStats, StaffUser } from "@/types/shop-users";

const roleLabel = (role: ShopRole) => ROLE_OPTIONS.find((item) => item.value === role)?.label ?? role;

export function UsersPanel({ list, stats, branches, canManage, currentUserId }: { list: StaffListResult; stats: StaffStats; branches: BranchOption[]; canManage: boolean; currentUserId: string }) {
  const router = useRouter();
  const params = useSearchParams();
  const { addToast } = useBillnivo();
  const [search, setSearch] = useState(params.get("q") ?? "");
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerMode, setDrawerMode] = useState<UserDrawerMode>("add");
  const [selected, setSelected] = useState<StaffUser | null>(null);
  const [menuId, setMenuId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<StaffUser | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const push = (updates: Record<string, string | null>) => {
    const next = new URLSearchParams(params.toString());
    Object.entries(updates).forEach(([key, value]) => value ? next.set(key, value) : next.delete(key));
    if (!("page" in updates)) next.set("page", "1");
    router.push(`/settings/shop-users?${next.toString()}`);
  };

  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (search !== (params.get("q") ?? "")) push({ q: search || null });
    }, 350);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search]);

  const openDrawer = (mode: UserDrawerMode, user: StaffUser | null = null) => {
    setDrawerMode(mode);
    setSelected(user);
    setDrawerOpen(true);
    setMenuId(null);
  };

  const toggle = async (user: StaffUser) => {
    setBusyId(user.id);
    const result = await setStaffStatusAction(user.id, user.status !== "active");
    setBusyId(null);
    addToast(result.message, result.ok ? "success" : "error");
    if (result.ok) router.refresh();
  };

  const remove = async () => {
    if (!deleteTarget) return;
    setBusyId(deleteTarget.id);
    const result = await archiveStaffAction(deleteTarget.id);
    setBusyId(null);
    addToast(result.message, result.ok ? "success" : "error");
    if (result.ok) {
      setDeleteTarget(null);
      router.refresh();
    }
  };

  const cards = [
    { label: "Total Users", value: stats.totalUsers, caption: "All time", icon: Users, tone: "text-violet-600 bg-violet-50 dark:bg-violet-500/10" },
    { label: "Active Users", value: stats.activeUsers, caption: "Currently active", icon: UserRoundCheck, tone: "text-emerald-600 bg-emerald-50 dark:bg-emerald-500/10" },
    { label: "Cashiers", value: stats.cashiers, caption: "Can access POS", icon: WalletCards, tone: "text-sky-600 bg-sky-50 dark:bg-sky-500/10" },
    { label: "Managers", value: stats.managers, caption: "Have full access", icon: ShieldCheck, tone: "text-orange-600 bg-orange-50 dark:bg-orange-500/10" },
  ];

  return (
    <section className="min-w-0 bg-white dark:bg-[#081722]">
      <div className="p-4 md:p-5">
        <div className="mb-5 flex items-start justify-between gap-4">
          <div>
            <div className="mb-2 flex items-center gap-2 text-[10px] text-slate-400"><span>Settings</span><span>›</span><span>Shop &amp; Users</span><span>›</span><span className="text-slate-600 dark:text-slate-300">Users &amp; Staff</span></div>
            <h1 className="text-xl font-semibold tracking-tight">Users &amp; Staff</h1>
            <p className="mt-1 text-[11px] text-slate-400">Manage users, roles and permissions across your business.</p>
          </div>
          {canManage && <Button size="sm" onClick={() => openDrawer("add")}><Plus className="size-3.5" />Add User</Button>}
        </div>

        <div className="mb-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {cards.map((item) => <Card key={item.label} className="p-4"><div className="flex items-center gap-3"><div className={`grid size-9 place-items-center rounded-full ${item.tone}`}><item.icon className="size-4" /></div><div><p className="text-[10px] text-slate-500">{item.label}</p><p className="mt-0.5 text-xl font-semibold">{item.value}</p><p className="text-[9px] text-slate-400">{item.caption}</p></div></div></Card>)}
        </div>

        <Card className="overflow-visible">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 p-3 dark:border-slate-800">
            <div className="flex flex-1 flex-wrap gap-2">
              <label className="relative min-w-[190px] flex-1"><Search className="absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-slate-400" /><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search users..." className="h-8 w-full rounded-md border border-slate-200 bg-transparent pl-8 pr-3 text-[11px] outline-none focus:border-indigo-500 dark:border-slate-700" /></label>
              <Select className="h-8 w-[135px] text-[11px]" value={params.get("role") ?? "all"} onChange={(e) => push({ role: e.target.value === "all" ? null : e.target.value })}><option value="all">All roles</option>{ROLE_OPTIONS.map((role) => <option key={role.value} value={role.value}>{role.label}</option>)}</Select>
              <Select className="h-8 w-[120px] text-[11px]" value={params.get("status") ?? "all"} onChange={(e) => push({ status: e.target.value === "all" ? null : e.target.value })}><option value="all">All status</option><option value="active">Active</option><option value="inactive">Inactive</option></Select>
            </div>
            <Button variant="secondary" size="sm" onClick={() => push({ q: null, role: null, status: null, page: "1" })}><Filter className="size-3.5" />Clear</Button>
          </div>

          {list.rows.length === 0 ? (
            <div className="grid min-h-[300px] place-items-center p-8 text-center"><div><div className="mx-auto grid size-14 place-items-center rounded-full bg-slate-100 text-slate-400 dark:bg-slate-800"><Users className="size-6" /></div><h3 className="mt-4 text-sm font-semibold">No users found</h3><p className="mt-1 text-xs text-slate-400">Change the search filters or add your first staff member.</p>{canManage && <Button className="mt-4" size="sm" onClick={() => openDrawer("add")}><Plus className="size-3.5" />Add User</Button>}</div></div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] text-left text-[10px]">
                <thead className="border-b border-slate-200 bg-slate-50 text-slate-500 dark:border-slate-800 dark:bg-slate-950/30"><tr><th className="px-3 py-2 font-medium">Employee</th><th className="px-3 py-2 font-medium">Email / Mobile</th><th className="px-3 py-2 font-medium">Role</th><th className="px-3 py-2 font-medium">Branch</th><th className="px-3 py-2 font-medium">Status</th><th className="px-3 py-2 font-medium">Last Login</th><th className="px-3 py-2 text-right font-medium">Actions</th></tr></thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {list.rows.map((user) => (
                    <tr key={user.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="px-3 py-2"><div className="flex items-center gap-2"><div className="grid size-7 place-items-center rounded-full bg-indigo-50 font-semibold text-indigo-600 dark:bg-indigo-500/10">{user.fullName.split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase()}</div><div><p className="font-medium text-slate-700 dark:text-slate-200">{user.fullName}</p><p className="text-[9px] text-slate-400">{user.mobile}</p></div></div></td>
                      <td className="px-3 py-2 text-slate-500"><p>{user.email}</p><p>{user.mobile}</p></td>
                      <td className="px-3 py-2"><span className="rounded bg-indigo-50 px-2 py-1 text-[9px] font-medium text-indigo-600 dark:bg-indigo-500/10 dark:text-indigo-300">{roleLabel(user.role)}</span></td>
                      <td className="px-3 py-2 text-slate-500">{user.branchName}</td>
                      <td className="px-3 py-2"><span className={`rounded px-2 py-1 text-[9px] font-medium ${user.status === "active" ? "bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-400" : "bg-rose-50 text-rose-600 dark:bg-rose-500/10 dark:text-rose-400"}`}>{user.status === "active" ? "Active" : "Inactive"}</span></td>
                      <td className="px-3 py-2 text-slate-500">{user.lastLoginAt ? new Date(user.lastLoginAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" }) : "Never"}</td>
                      <td className="relative px-3 py-2 text-right"><button type="button" disabled={busyId === user.id} onClick={() => setMenuId(menuId === user.id ? null : user.id)} className="rounded border border-slate-200 p-1.5 text-slate-500 dark:border-slate-700"><MoreVertical className="size-3.5" /></button>{menuId === user.id && <div className="absolute right-3 top-9 z-30 w-40 rounded-lg border border-slate-200 bg-white p-1 shadow-xl dark:border-slate-700 dark:bg-slate-900"><button className="flex w-full items-center gap-2 rounded px-2 py-2 text-left hover:bg-slate-100 dark:hover:bg-slate-800" onClick={() => openDrawer("view", user)}><Eye className="size-3.5" />View User</button>{canManage && <><button className="flex w-full items-center gap-2 rounded px-2 py-2 text-left hover:bg-slate-100 dark:hover:bg-slate-800" onClick={() => openDrawer("edit", user)}><Pencil className="size-3.5" />Edit User</button><button className="flex w-full items-center gap-2 rounded px-2 py-2 text-left hover:bg-slate-100 dark:hover:bg-slate-800" disabled={user.role === "owner"} onClick={() => toggle(user)}>{user.status === "active" ? "Deactivate" : "Activate"}</button><button className="flex w-full items-center gap-2 rounded px-2 py-2 text-left text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10" disabled={user.role === "owner"} onClick={() => { setDeleteTarget(user); setMenuId(null); }}><Trash2 className="size-3.5" />Delete User</button></>}</div>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div className="flex items-center justify-between border-t border-slate-200 px-3 py-2 text-[10px] text-slate-400 dark:border-slate-800"><span>Showing {list.total === 0 ? 0 : (list.page - 1) * list.pageSize + 1} to {Math.min(list.page * list.pageSize, list.total)} of {list.total} users</span><div className="flex items-center gap-1"><button disabled={list.page <= 1} onClick={() => push({ page: String(Math.max(1, list.page - 1)) })} className="grid size-7 place-items-center rounded border border-slate-200 disabled:opacity-40 dark:border-slate-700"><ChevronLeft className="size-3.5" /></button><span className="grid size-7 place-items-center rounded bg-indigo-600 text-white">{list.page}</span><span>/ {list.totalPages}</span><button disabled={list.page >= list.totalPages} onClick={() => push({ page: String(Math.min(list.totalPages, list.page + 1)) })} className="grid size-7 place-items-center rounded border border-slate-200 disabled:opacity-40 dark:border-slate-700"><ChevronRight className="size-3.5" /></button></div></div>
        </Card>
      </div>

      <UserDrawer open={drawerOpen} mode={drawerMode} user={selected} branches={branches} currentUserId={currentUserId} onClose={() => setDrawerOpen(false)} onSaved={() => router.refresh()} />
      <ConfirmDialog open={Boolean(deleteTarget)} title="Delete this user?" description={deleteTarget ? `You are about to remove ${deleteTarget.fullName} from this shop. Their historical transactions will be preserved.` : ""} confirmLabel="Delete User" loading={Boolean(deleteTarget && busyId === deleteTarget.id)} onClose={() => setDeleteTarget(null)} onConfirm={remove} />
    </section>
  );
}
```

### NEW FILE: `src/components/shop-users/shop-user-management.tsx`

Responsive two-column module composition matching the uploaded design.

File: src/components/shop-users/shop-user-management.tsx

```tsx
import { ShopProfileForm } from "@/components/shop-users/shop-profile-form";
import { UsersPanel } from "@/components/shop-users/users-panel";
import type {
  BranchOption,
  ShopProfileRecord,
  StaffListResult,
  StaffStats,
} from "@/types/shop-users";

export function ShopUserManagement({
  shop,
  branches,
  staff,
  stats,
  canManage,
  currentUserId,
}: {
  shop: ShopProfileRecord;
  branches: BranchOption[];
  staff: StaffListResult;
  stats: StaffStats;
  canManage: boolean;
  currentUserId: string;
}) {
  return (
    <div className="grid min-h-[calc(100vh-3.5rem)] xl:grid-cols-[44%_56%]">
      <ShopProfileForm shop={shop} canEdit={canManage} />
      <UsersPanel list={staff} stats={stats} branches={branches} canManage={canManage} currentUserId={currentUserId} />
    </div>
  );
}
```

### NEW FILE: `src/app/settings/shop-users/page.tsx`

Protected server-rendered Shop & User Management route.

File: src/app/settings/shop-users/page.tsx

```tsx
import { ShopUserManagement } from "@/components/shop-users/shop-user-management";
import { requireShopUsersContext } from "@/services/shop-users/auth";
import {
  getBranches,
  getShopProfile,
  getStaffList,
  getStaffStats,
} from "@/services/shop-users/queries";
import type { ShopRole, UserStatus } from "@/types/shop-users";

interface PageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

function one(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

export default async function ShopUsersPage({ searchParams }: PageProps) {
  const params = await searchParams;
  const context = await requireShopUsersContext("read");
  const page = Math.max(Number(one(params.page) ?? 1) || 1, 1);
  const role = (one(params.role) ?? "all") as ShopRole | "all";
  const status = (one(params.status) ?? "all") as UserStatus | "all";
  const query = one(params.q) ?? "";

  const [shop, branches, staff, stats] = await Promise.all([
    getShopProfile(),
    getBranches(),
    getStaffList({ page, pageSize: 5, role, status, query }),
    getStaffStats(),
  ]);

  return (
    <ShopUserManagement
      shop={shop}
      branches={branches}
      staff={staff}
      stats={stats}
      canManage={context.role === "owner" || context.role === "admin"}
      currentUserId={context.userId}
    />
  );
}
```

### NEW FILE: `src/app/settings/shop-users/loading.tsx`

Module loading skeleton.

File: src/app/settings/shop-users/loading.tsx

```tsx
import { Skeleton } from "@/components/ui/primitives";

export default function Loading() {
  return (
    <div className="grid min-h-[calc(100vh-3.5rem)] xl:grid-cols-[44%_56%]">
      <div className="border-r border-slate-200 p-5 dark:border-slate-800">
        <Skeleton className="h-7 w-40" />
        <Skeleton className="mt-2 h-3 w-72" />
        <Skeleton className="mt-5 h-[520px] w-full rounded-xl" />
      </div>
      <div className="p-5">
        <Skeleton className="h-7 w-44" />
        <div className="mt-5 grid grid-cols-2 gap-3 xl:grid-cols-4">{Array.from({ length: 4 }).map((_, index) => <Skeleton key={index} className="h-24 rounded-xl" />)}</div>
        <Skeleton className="mt-4 h-[430px] w-full rounded-xl" />
      </div>
    </div>
  );
}
```

### NEW FILE: `src/app/settings/shop-users/error.tsx`

Module error state with retry.

File: src/app/settings/shop-users/error.tsx

```tsx
"use client";

import { AlertTriangle, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/primitives";

export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="grid min-h-[calc(100vh-3.5rem)] place-items-center p-6">
      <div className="max-w-md rounded-2xl border border-rose-200 bg-white p-7 text-center shadow-sm dark:border-rose-500/30 dark:bg-slate-900">
        <div className="mx-auto grid size-12 place-items-center rounded-full bg-rose-50 text-rose-600 dark:bg-rose-500/10"><AlertTriangle className="size-6" /></div>
        <h1 className="mt-4 text-lg font-semibold">Unable to load Shop &amp; Users</h1>
        <p className="mt-2 text-sm text-slate-500">Something went wrong while loading your shop or staff data. Please try again.</p>
        <Button className="mt-5" onClick={reset}><RotateCcw className="size-4" />Retry</Button>
      </div>
    </div>
  );
}
```

### UPDATE FILE: `src/components/layout/header.tsx`

Removes hardcoded header user/branch data and resolves the authenticated user from Supabase.

File: src/components/layout/header.tsx

```tsx
"use client";

import { Bell, ChevronDown, Menu, Moon, Search, Store, Sun } from "lucide-react";
import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { initials } from "@/lib/utils";

interface HeaderIdentity {
  name: string;
  role: string;
  branch: string;
}

export function Header({ onOpenSidebar }: { onOpenSidebar: () => void }) {
  const [dark, setDark] = useState(false);
  const [identity, setIdentity] = useState<HeaderIdentity>({ name: "Account", role: "", branch: "Branch" });

  useEffect(() => {
    const saved = localStorage.getItem("billnivo-theme");
    const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
    const enabled = saved === "dark" || (!saved && prefersDark);
    document.documentElement.classList.toggle("dark", enabled);
    setDark(enabled);
  }, []);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      const supabase = createClient();
      const { data: auth } = await supabase.auth.getUser();
      if (!auth.user) return;
      const { data } = await supabase
        .from("shop_users")
        .select("full_name,role,branch_id,branches!shop_users_branch_id_fkey(name)")
        .eq("user_id", auth.user.id)
        .eq("is_active", true)
        .is("deleted_at", null)
        .limit(1)
        .maybeSingle();
      if (!data || cancelled) return;
      const branchValue = data.branches as unknown as { name: string } | { name: string }[] | null;
      const branch = Array.isArray(branchValue) ? branchValue[0]?.name : branchValue?.name;
      setIdentity({
        name: data.full_name || auth.user.email || "Account",
        role: String(data.role ?? "").replace(/^./, (char) => char.toUpperCase()),
        branch: branch ?? "All Branches",
      });
    };
    void load();
    return () => { cancelled = true; };
  }, []);

  const toggleTheme = () => {
    const next = !dark;
    setDark(next);
    document.documentElement.classList.toggle("dark", next);
    localStorage.setItem("billnivo-theme", next ? "dark" : "light");
  };

  return (
    <header className="fixed left-0 right-0 top-0 z-30 flex h-14 items-center border-b border-slate-200 bg-white/95 px-4 backdrop-blur dark:border-slate-800 dark:bg-[#071521]/95 lg:left-[142px]">
      <button type="button" onClick={onOpenSidebar} className="mr-3 grid size-9 place-items-center rounded-md border border-slate-200 lg:hidden dark:border-slate-700" aria-label="Open navigation"><Menu className="size-4" /></button>
      <div className="relative hidden w-[330px] sm:block"><Search className="absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-slate-400" /><input placeholder="Search transactions, products, customers..." className="h-8 w-full rounded-md border border-slate-200 bg-slate-50 pl-9 pr-16 text-[11px] outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white" /><span className="absolute right-2 top-1/2 -translate-y-1/2 rounded bg-white px-1.5 py-0.5 text-[8px] text-slate-400 shadow-sm dark:bg-slate-800">Ctrl + K</span></div>
      <div className="ml-auto flex items-center gap-2">
        <div className="hidden h-8 items-center gap-2 rounded-md border border-slate-200 px-3 text-[10px] text-slate-600 md:flex dark:border-slate-700 dark:text-slate-300"><Store className="size-3.5" />{identity.branch}<ChevronDown className="size-3" /></div>
        <button className="relative grid size-8 place-items-center rounded-md hover:bg-slate-100 dark:hover:bg-slate-800"><Bell className="size-4" /></button>
        <button type="button" onClick={toggleTheme} className="grid size-8 place-items-center rounded-md border border-slate-200 dark:border-slate-700" aria-label="Toggle theme">{dark ? <Sun className="size-4 text-amber-400" /> : <Moon className="size-4 text-slate-600" />}</button>
        <div className="flex items-center gap-2 border-l border-slate-200 pl-2 dark:border-slate-800"><div className="grid size-8 place-items-center rounded-full bg-slate-200 text-[10px] font-bold text-slate-700 dark:bg-slate-700 dark:text-white">{initials(identity.name)}</div><div className="hidden sm:block"><p className="text-[10px] font-semibold text-slate-800 dark:text-slate-100">{identity.name}</p><p className="text-[9px] text-slate-400">{identity.role}</p></div><ChevronDown className="hidden size-3 sm:block" /></div>
      </div>
    </header>
  );
}
```

### UPDATE FILE: `src/components/layout/sidebar.tsx`

Links Users and Settings to the real module and preserves pathname-based active states.

File: src/components/layout/sidebar.tsx

```tsx
"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BarChart3,
  Boxes,
  CircleDollarSign,
  Contact,
  CreditCard,
  FileBarChart,
  FileText,
  Gauge,
  HandCoins,
  Package,
  Receipt,
  Settings,
  ShoppingCart,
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
  { label: "Customers", icon: Contact, href: "/customers" },
  { label: "Suppliers", icon: Truck, href: "/suppliers" },
  { label: "Invoices", icon: FileText, href: "/invoices" },
  { label: "Payments", icon: CreditCard, href: "/payments" },
  { label: "Expenses", icon: HandCoins, href: "/expenses" },
  { label: "Profit & Loss", icon: BarChart3, href: "/profit-loss" },
  { label: "Reports", icon: FileBarChart, href: "/reports" },
  { label: "Users", icon: Users, href: "/settings/shop-users" },
  { label: "Settings", icon: Settings, href: "/settings/shop-users" },
];

export function Sidebar({ mobileOpen, onClose }: { mobileOpen: boolean; onClose: () => void }) {
  const pathname = usePathname();

  return (
    <>
      {mobileOpen && <button className="fixed inset-0 z-40 bg-slate-950/40 lg:hidden" onClick={onClose} aria-label="Close navigation" />}
      <aside className={cn("fixed inset-y-0 left-0 z-50 flex w-[142px] flex-col border-r border-slate-200 bg-white transition-transform dark:border-slate-800 dark:bg-[#071521] lg:translate-x-0", mobileOpen ? "translate-x-0" : "-translate-x-full")}>
        <div className="flex h-14 items-center justify-between px-5"><Link href="/"><BillnivoLogo /></Link><button className="lg:hidden" onClick={onClose} aria-label="Close sidebar"><X className="size-4" /></button></div>
        <nav className="flex-1 space-y-0.5 overflow-y-auto px-2 py-3">
          {navigation.map((item) => {
            const Icon = item.icon;
            const active = item.href !== "#" && (pathname === item.href || (item.href !== "/" && pathname.startsWith(`${item.href}/`)));
            return (
              <Link href={item.href} key={item.label} onClick={onClose} className={cn("flex h-8 items-center gap-2.5 rounded-md px-3 text-[11px] font-medium transition", active ? "bg-gradient-to-r from-indigo-600 to-violet-600 text-white shadow-sm" : "text-slate-500 hover:bg-slate-100 hover:text-slate-950 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white")}>
                <Icon className="size-3.5" /><span>{item.label}</span>
              </Link>
            );
          })}
        </nav>
        <div className="m-3 rounded-xl border border-slate-200 p-3 dark:border-slate-800"><div className="flex gap-2"><CircleDollarSign className="size-4 text-indigo-500" /><div><p className="text-[10px] font-semibold text-slate-700 dark:text-slate-200">Need Help?</p><p className="mt-0.5 text-[9px] text-slate-400">We&apos;re here for you</p></div></div><button type="button" className="mt-3 h-8 w-full rounded-md border border-slate-200 text-[10px] font-medium text-indigo-600 dark:border-slate-700 dark:text-indigo-400">Contact Support</button></div>
      </aside>
    </>
  );
}
```

### UPDATE FILE: `src/app/page.tsx`

Redirects the old mock Shop/User landing page to the real protected module.

File: src/app/page.tsx

```tsx
import { redirect } from "next/navigation";

export default function HomePage() {
  redirect("/settings/shop-users");
}
```

### UPDATE FILE: `src/app/users/[id]/page.tsx`

Redirects the legacy mock user detail route to the real management module.

File: src/app/users/[id]/page.tsx

```tsx
import { redirect } from "next/navigation";

export default async function LegacyUserDetailPage() {
  redirect("/settings/shop-users");
}
```

### UPDATE FILE: `src/app/users/[id]/edit/page.tsx`

Redirects the legacy mock user edit route to the real management module.

File: src/app/users/[id]/edit/page.tsx

```tsx
import { redirect } from "next/navigation";

export default async function LegacyUserEditPage() {
  redirect("/settings/shop-users");
}
```

## 10. Exact path before every code block

Every implementation block above includes its exact project path and whether it is a new or updated file. The database migration is intentionally separated below.

## 11. Supabase SELECT logic

The protected page resolves the authenticated membership first. It then queries only that membership's `shop_id`. Shop and branch reads are server-side. Staff search is sent to PostgreSQL using `ILIKE` across `full_name`, `email` and `mobile`; role/status filters are database predicates, and pagination uses Supabase `.range()`. Permissions are loaded through the `shop_user_permissions` relationship. KPI cards use `billnivo_staff_stats()` rather than downloading every staff row.

## 12. Supabase INSERT logic

User creation has two coordinated layers. The trusted server creates or invites the Supabase Auth account using the server-only Admin client. It then calls `billnivo_create_staff_membership(...)`, which validates the actor, shop, branch and role and creates/restores the `shop_users` membership together with its permission rows in one PostgreSQL transaction. If a newly created Auth account cannot be attached to the shop, the server attempts to clean that Auth account up.

Shop logo upload uses the authenticated server Supabase client and a tenant-prefixed Storage path (`shop_id/...`). The Storage RLS policy independently verifies that the uploader is an Owner/Admin of that shop.

## 13. Supabase UPDATE logic

Shop edits update only `shops.id = authenticated shop_id`. Staff edits call `billnivo_update_staff(...)`, which row-locks and validates the target, prevents unauthorized Owner-role changes, validates the branch, updates the membership and rewrites permission rows transactionally. The trusted server then synchronizes the Auth email/name. Status changes use a dedicated RPC that prevents deactivating the Owner or the currently authenticated user.

## 14. DELETE/archive logic

Staff membership is **soft deleted**, not destructively removed. `billnivo_archive_staff(...)` sets `is_active = false`, `deleted_at` and `deleted_by`. It never deletes historical invoices, payments, purchases or other records, and it does not delete `auth.users`, because the same Auth identity may legitimately belong to another Billnivo shop. The Owner account and current user cannot delete themselves through this operation.

## 15. Search/filter/pagination logic

Search and filters are represented in the URL (`q`, `role`, `status`, `page`). Text search is debounced by 350 ms before navigation. Every navigation causes the Server Component to execute a fresh tenant-scoped PostgreSQL query. No full staff table is downloaded for browser-side filtering or pagination.

## 16. Authentication and shop_id isolation

`requireShopUsersContext()` uses Supabase Auth `getUser()`, loads an active, non-deleted `shop_users` membership and returns the server-only `shopId`, `branchId`, role and user id. Shop profile changes and user mutations accept no browser-supplied `shop_id`. PostgreSQL functions independently resolve `auth.uid()` and the actor's membership again before changing staff data.

Read access is Owner/Admin/Manager. User management and Shop Profile mutation are Owner/Admin only. Owner assignment/editing receives an extra Owner-only check.

## 17. Required RLS policies

The migration enables tenant RLS for `shops`, `branches`, `shop_users` and `shop_user_permissions`, creates an authorization helper and applies role-aware read/write policies. It also creates tenant-restricted Storage policies for shop logo writes.

# DATABASE CHANGES REQUIRED

The base schema cannot store the permission toggles shown in the UI, access type, soft-delete state, or timezone. The following migration is therefore required. It does **not** duplicate `shops`, `branches`, `shop_users` or any business transaction table.

File: supabase/migrations/20260811_shop_user_management.sql

```sql
-- ============================================================
-- BILLNIVO - SHOP & USER MANAGEMENT
-- Apply after the base Tables(1).sql schema.
-- ============================================================

-- Fields required by the supplied Shop/User UI that are not present
-- in the base schema.
alter table public.shops
  add column if not exists timezone varchar(100) not null default 'Asia/Kolkata';

alter table public.shop_users
  add column if not exists access_type varchar(20) not null default 'password'
    check (access_type in ('password', 'invitation')),
  add column if not exists deleted_at timestamptz,
  add column if not exists deleted_by uuid references auth.users(id) on delete set null;

-- Per-user module permission overrides are not represented in the base schema.
create table if not exists public.shop_user_permissions (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops(id) on delete cascade,
  shop_user_id uuid not null references public.shop_users(id) on delete cascade,
  permission_key varchar(40) not null check (
    permission_key in (
      'dashboard','counters','purchases','stock','pos',
      'customers','expenses','profit','reports','settings'
    )
  ),
  enabled boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (shop_user_id, permission_key)
);

create trigger shop_user_permissions_set_updated_at
before update on public.shop_user_permissions
for each row execute function public.set_updated_at();

create index if not exists shop_users_shop_active_idx
  on public.shop_users(shop_id, is_active, role)
  where deleted_at is null;
create index if not exists shop_users_shop_search_idx
  on public.shop_users using gin ((coalesce(full_name,'') || ' ' || coalesce(email,'') || ' ' || coalesce(mobile,'')) gin_trgm_ops);
create unique index if not exists shop_users_shop_email_unique
  on public.shop_users(shop_id, lower(email))
  where deleted_at is null and email is not null and btrim(email) <> '';
create index if not exists shop_user_permissions_staff_idx
  on public.shop_user_permissions(shop_user_id, permission_key);

-- Central authorization helper. SECURITY DEFINER avoids recursive RLS while
-- still checking auth.uid() and the requested shop.
create or replace function public.billnivo_has_shop_role(
  p_shop_id uuid,
  p_roles text[]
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
    where su.user_id = auth.uid()
      and su.shop_id = p_shop_id
      and su.is_active = true
      and su.deleted_at is null
      and su.role = any(p_roles)
  );
$$;

revoke all on function public.billnivo_has_shop_role(uuid, text[]) from public;
grant execute on function public.billnivo_has_shop_role(uuid, text[]) to authenticated;

create or replace function public.billnivo_has_permission(
  p_shop_id uuid,
  p_permission_key text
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
     and sup.permission_key = p_permission_key
    where su.user_id = auth.uid()
      and su.shop_id = p_shop_id
      and su.is_active = true
      and su.deleted_at is null
      and (
        su.role in ('owner','admin')
        or coalesce(sup.enabled, false) = true
      )
  );
$$;

revoke all on function public.billnivo_has_permission(uuid, text) from public;
grant execute on function public.billnivo_has_permission(uuid, text) to authenticated;

-- RLS for Shop/User management records.
alter table public.shops enable row level security;
alter table public.branches enable row level security;
alter table public.shop_users enable row level security;
alter table public.shop_user_permissions enable row level security;

drop policy if exists billnivo_shops_select on public.shops;
create policy billnivo_shops_select on public.shops
for select to authenticated
using (public.billnivo_has_shop_role(id, array['owner','admin','manager','cashier','inventory','accountant']));

drop policy if exists billnivo_shops_update on public.shops;
create policy billnivo_shops_update on public.shops
for update to authenticated
using (public.billnivo_has_shop_role(id, array['owner','admin']))
with check (public.billnivo_has_shop_role(id, array['owner','admin']));

drop policy if exists billnivo_branches_select on public.branches;
create policy billnivo_branches_select on public.branches
for select to authenticated
using (public.billnivo_has_shop_role(shop_id, array['owner','admin','manager','cashier','inventory','accountant']));

drop policy if exists billnivo_shop_users_select on public.shop_users;
create policy billnivo_shop_users_select on public.shop_users
for select to authenticated
using (
  user_id = auth.uid()
  or public.billnivo_has_shop_role(shop_id, array['owner','admin','manager'])
);

drop policy if exists billnivo_shop_users_insert on public.shop_users;
create policy billnivo_shop_users_insert on public.shop_users
for insert to authenticated
with check (public.billnivo_has_shop_role(shop_id, array['owner','admin']));

drop policy if exists billnivo_shop_users_update on public.shop_users;
create policy billnivo_shop_users_update on public.shop_users
for update to authenticated
using (public.billnivo_has_shop_role(shop_id, array['owner','admin']))
with check (public.billnivo_has_shop_role(shop_id, array['owner','admin']));

drop policy if exists billnivo_staff_permissions_select on public.shop_user_permissions;
create policy billnivo_staff_permissions_select on public.shop_user_permissions
for select to authenticated
using (
  public.billnivo_has_shop_role(shop_id, array['owner','admin','manager'])
  or exists (
    select 1 from public.shop_users su
    where su.id = shop_user_id and su.user_id = auth.uid()
  )
);

drop policy if exists billnivo_staff_permissions_insert on public.shop_user_permissions;
create policy billnivo_staff_permissions_insert on public.shop_user_permissions
for insert to authenticated
with check (public.billnivo_has_shop_role(shop_id, array['owner','admin']));

drop policy if exists billnivo_staff_permissions_update on public.shop_user_permissions;
create policy billnivo_staff_permissions_update on public.shop_user_permissions
for update to authenticated
using (public.billnivo_has_shop_role(shop_id, array['owner','admin']))
with check (public.billnivo_has_shop_role(shop_id, array['owner','admin']));

drop policy if exists billnivo_staff_permissions_delete on public.shop_user_permissions;
create policy billnivo_staff_permissions_delete on public.shop_user_permissions
for delete to authenticated
using (public.billnivo_has_shop_role(shop_id, array['owner','admin']));

-- Shop logo bucket. The logo itself is public; writes remain tenant-scoped.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'shop-assets',
  'shop-assets',
  true,
  2097152,
  array['image/png','image/jpeg','image/webp','image/svg+xml']
)
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists billnivo_shop_assets_insert on storage.objects;
create policy billnivo_shop_assets_insert on storage.objects
for insert to authenticated
with check (
  bucket_id = 'shop-assets'
  and exists (
    select 1 from public.shop_users su
    where su.user_id = auth.uid()
      and su.is_active = true
      and su.deleted_at is null
      and su.role in ('owner','admin')
      and name like su.shop_id::text || '/%'
  )
);

drop policy if exists billnivo_shop_assets_update on storage.objects;
create policy billnivo_shop_assets_update on storage.objects
for update to authenticated
using (
  bucket_id = 'shop-assets'
  and exists (
    select 1 from public.shop_users su
    where su.user_id = auth.uid()
      and su.is_active = true
      and su.deleted_at is null
      and su.role in ('owner','admin')
      and name like su.shop_id::text || '/%'
  )
)
with check (
  bucket_id = 'shop-assets'
  and exists (
    select 1 from public.shop_users su
    where su.user_id = auth.uid()
      and su.is_active = true
      and su.deleted_at is null
      and su.role in ('owner','admin')
      and name like su.shop_id::text || '/%'
  )
);

-- Helper used by dashboard statistic cards.
create or replace function public.billnivo_staff_stats()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_shop_id uuid;
  v_role text;
  result jsonb;
begin
  select su.shop_id, su.role
    into v_shop_id, v_role
  from public.shop_users su
  where su.user_id = auth.uid()
    and su.is_active = true
    and su.deleted_at is null
  order by su.created_at
  limit 1;

  if v_shop_id is null or v_role not in ('owner','admin','manager') then
    raise exception 'You do not have permission to view users.';
  end if;

  select jsonb_build_object(
    'total_users', count(*) filter (where deleted_at is null),
    'active_users', count(*) filter (where deleted_at is null and is_active = true),
    'cashiers', count(*) filter (where deleted_at is null and role = 'cashier'),
    'managers', count(*) filter (where deleted_at is null and role in ('owner','admin','manager'))
  ) into result
  from public.shop_users
  where shop_id = v_shop_id;

  return result;
end;
$$;

revoke all on function public.billnivo_staff_stats() from public;
grant execute on function public.billnivo_staff_stats() to authenticated;

create or replace function public.billnivo_assert_staff_actor()
returns table(shop_id uuid, role text, actor_user_id uuid, actor_shop_user_id uuid)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select su.shop_id, su.role, su.user_id, su.id
  from public.shop_users su
  where su.user_id = auth.uid()
    and su.is_active = true
    and su.deleted_at is null
    and su.role in ('owner','admin')
  order by su.created_at
  limit 1;
$$;

revoke all on function public.billnivo_assert_staff_actor() from public;
grant execute on function public.billnivo_assert_staff_actor() to authenticated;

create or replace function public.billnivo_create_staff_membership(
  p_user_id uuid,
  p_full_name text,
  p_mobile text,
  p_email text,
  p_role text,
  p_branch_id uuid,
  p_is_active boolean,
  p_access_type text,
  p_permissions jsonb
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_actor record;
  v_staff_id uuid;
  v_key text;
  v_value jsonb;
begin
  select * into v_actor from public.billnivo_assert_staff_actor();
  if v_actor.shop_id is null then raise exception 'You do not have permission to manage users.'; end if;
  if p_role not in ('owner','admin','manager','cashier','inventory','accountant') then raise exception 'Invalid role.'; end if;
  if p_role = 'owner' and v_actor.role <> 'owner' then raise exception 'Only the owner can assign the owner role.'; end if;
  if p_access_type not in ('password','invitation') then raise exception 'Invalid access type.'; end if;
  if not exists (select 1 from public.branches b where b.id = p_branch_id and b.shop_id = v_actor.shop_id and b.is_active = true) then raise exception 'Invalid branch.'; end if;

  select su.id into v_staff_id
  from public.shop_users su
  where su.shop_id = v_actor.shop_id and su.user_id = p_user_id
  for update;

  if v_staff_id is null then
    insert into public.shop_users (
      shop_id, branch_id, user_id, full_name, mobile, email,
      role, is_active, access_type
    ) values (
      v_actor.shop_id, p_branch_id, p_user_id, btrim(p_full_name),
      nullif(btrim(p_mobile),''), lower(btrim(p_email)), p_role,
      p_is_active, p_access_type
    ) returning id into v_staff_id;
  else
    update public.shop_users
    set branch_id = p_branch_id,
        full_name = btrim(p_full_name),
        mobile = nullif(btrim(p_mobile),''),
        email = lower(btrim(p_email)),
        role = p_role,
        is_active = p_is_active,
        access_type = p_access_type,
        deleted_at = null,
        deleted_by = null
    where id = v_staff_id;
  end if;

  delete from public.shop_user_permissions where shop_user_id = v_staff_id;
  for v_key, v_value in select * from jsonb_each(coalesce(p_permissions, '{}'::jsonb)) loop
    if v_key in ('dashboard','counters','purchases','stock','pos','customers','expenses','profit','reports','settings') then
      insert into public.shop_user_permissions(shop_id, shop_user_id, permission_key, enabled)
      values (v_actor.shop_id, v_staff_id, v_key, coalesce((v_value #>> '{}')::boolean, false));
    end if;
  end loop;

  return v_staff_id;
end;
$$;

revoke all on function public.billnivo_create_staff_membership(uuid,text,text,text,text,uuid,boolean,text,jsonb) from public;
grant execute on function public.billnivo_create_staff_membership(uuid,text,text,text,text,uuid,boolean,text,jsonb) to authenticated;

create or replace function public.billnivo_update_staff(
  p_staff_id uuid,
  p_full_name text,
  p_mobile text,
  p_email text,
  p_role text,
  p_branch_id uuid,
  p_is_active boolean,
  p_access_type text,
  p_permissions jsonb
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_actor record;
  v_target public.shop_users%rowtype;
  v_key text;
  v_value jsonb;
begin
  select * into v_actor from public.billnivo_assert_staff_actor();
  if v_actor.shop_id is null then raise exception 'You do not have permission to manage users.'; end if;

  select * into v_target from public.shop_users
  where id = p_staff_id and shop_id = v_actor.shop_id and deleted_at is null
  for update;
  if v_target.id is null then raise exception 'User not found.'; end if;
  if v_target.role = 'owner' and v_actor.role <> 'owner' then raise exception 'Only the owner can edit the owner account.'; end if;
  if p_role = 'owner' and v_actor.role <> 'owner' then raise exception 'Only the owner can assign the owner role.'; end if;
  if v_target.user_id = auth.uid() and p_is_active = false then raise exception 'You cannot deactivate your own account.'; end if;
  if not exists (select 1 from public.branches b where b.id = p_branch_id and b.shop_id = v_actor.shop_id and b.is_active = true) then raise exception 'Invalid branch.'; end if;

  update public.shop_users
  set full_name = btrim(p_full_name),
      mobile = nullif(btrim(p_mobile),''),
      email = lower(btrim(p_email)),
      role = p_role,
      branch_id = p_branch_id,
      is_active = p_is_active,
      access_type = p_access_type
  where id = p_staff_id;

  delete from public.shop_user_permissions where shop_user_id = p_staff_id;
  for v_key, v_value in select * from jsonb_each(coalesce(p_permissions, '{}'::jsonb)) loop
    if v_key in ('dashboard','counters','purchases','stock','pos','customers','expenses','profit','reports','settings') then
      insert into public.shop_user_permissions(shop_id, shop_user_id, permission_key, enabled)
      values (v_actor.shop_id, p_staff_id, v_key, coalesce((v_value #>> '{}')::boolean, false));
    end if;
  end loop;
end;
$$;

revoke all on function public.billnivo_update_staff(uuid,text,text,text,text,uuid,boolean,text,jsonb) from public;
grant execute on function public.billnivo_update_staff(uuid,text,text,text,text,uuid,boolean,text,jsonb) to authenticated;

create or replace function public.billnivo_set_staff_status(p_staff_id uuid, p_active boolean)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_actor record;
  v_target public.shop_users%rowtype;
begin
  select * into v_actor from public.billnivo_assert_staff_actor();
  if v_actor.shop_id is null then raise exception 'You do not have permission to manage users.'; end if;
  select * into v_target from public.shop_users where id = p_staff_id and shop_id = v_actor.shop_id and deleted_at is null for update;
  if v_target.id is null then raise exception 'User not found.'; end if;
  if v_target.role = 'owner' then raise exception 'The owner account cannot be deactivated.'; end if;
  if v_target.user_id = auth.uid() and p_active = false then raise exception 'You cannot deactivate your own account.'; end if;
  update public.shop_users set is_active = p_active where id = p_staff_id;
end;
$$;

revoke all on function public.billnivo_set_staff_status(uuid, boolean) from public;
grant execute on function public.billnivo_set_staff_status(uuid, boolean) to authenticated;

create or replace function public.billnivo_archive_staff(p_staff_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_actor record;
  v_target public.shop_users%rowtype;
begin
  select * into v_actor from public.billnivo_assert_staff_actor();
  if v_actor.shop_id is null then raise exception 'You do not have permission to manage users.'; end if;
  select * into v_target from public.shop_users where id = p_staff_id and shop_id = v_actor.shop_id and deleted_at is null for update;
  if v_target.id is null then raise exception 'User not found.'; end if;
  if v_target.role = 'owner' then raise exception 'The owner account cannot be deleted.'; end if;
  if v_target.user_id = auth.uid() then raise exception 'You cannot delete your own account.'; end if;
  update public.shop_users
  set is_active = false, deleted_at = now(), deleted_by = auth.uid()
  where id = p_staff_id;
end;
$$;

revoke all on function public.billnivo_archive_staff(uuid) from public;
grant execute on function public.billnivo_archive_staff(uuid) to authenticated;
```

## 18. How to run/test the module

1. Apply `supabase/migrations/20260811_shop_user_management.sql` to the existing Supabase project.
2. Add `SUPABASE_SERVICE_ROLE_KEY` to the **server environment only** and set `NEXT_PUBLIC_APP_URL` to the Billnivo application origin.
3. Copy the ZIP overlay into the existing Billnivo project root.
4. Start the normal development command (`npm run dev`).
5. Sign in as an Owner or Admin and open `/settings/shop-users`.
6. Save Shop Profile changes and verify the `shops` row and logo URL.
7. Create one password user and one invitation user; verify both `auth.users` and `shop_users`.
8. Edit role/branch/permissions, deactivate/reactivate, send a reset email, and soft-delete a non-owner user.
9. Sign in as Manager and verify read-only access.
10. Sign in as Cashier/Inventory/Accountant and verify the page rejects unauthorized access.
11. Repeat with dark mode and desktop/tablet/mobile widths.

## 19. CRUD testing checklist

- [ ] Unauthenticated access redirects to login.
- [ ] Owner can load Shop Profile and Users & Staff.
- [ ] Admin can load and manage staff.
- [ ] Manager can read but cannot add/edit/delete staff.
- [ ] Cashier/Inventory/Accountant cannot open user administration.
- [ ] Shop data is read from the authenticated user's real `shop_id`.
- [ ] Shop update cannot target another `shop_id`.
- [ ] Logo upload accepts only supported image types and <= 2 MB.
- [ ] Logo Storage path begins with the authenticated shop id.
- [ ] Staff search runs in PostgreSQL.
- [ ] Role filter runs in PostgreSQL.
- [ ] Status filter runs in PostgreSQL.
- [ ] Pagination uses database ranges.
- [ ] Empty staff state renders correctly.
- [ ] Add password user creates an Auth user and shop membership.
- [ ] Add invitation user invokes Supabase Auth invitation flow.
- [ ] Duplicate shop email is rejected.
- [ ] Existing Auth identity can be attached without creating a duplicate Auth account.
- [ ] Branch must belong to the current shop.
- [ ] Owner role cannot be assigned by an Admin.
- [ ] Owner account cannot be deactivated or deleted.
- [ ] User cannot deactivate or delete their own membership.
- [ ] Edit updates real `shop_users` data.
- [ ] Permission toggles persist in `shop_user_permissions`.
- [ ] Deactivate/reactivate works.
- [ ] Delete performs a soft archive and preserves historical business records.
- [ ] Password reset sends through Supabase Auth.
- [ ] Current user can change their own password.
- [ ] Last-login value displays the real `shop_users.last_login_at` value.
- [ ] Success messages use the existing Billnivo toast system.
- [ ] Server/database failures show user-friendly messages.
- [ ] Light theme matches the supplied visual identity.
- [ ] Dark theme matches the supplied visual identity.
- [ ] Two panels stack cleanly below desktop width.
- [ ] User drawer fits the mobile viewport.
- [ ] Staff table scrolls without page-level horizontal overflow.
- [ ] No service-role key is imported by a Client Component.
- [ ] No shop/user mock records are used by the new module.

### Verification note

The generated Shop/User implementation was integrated into a copy of the uploaded Billnivo source for a TypeScript project check. The project-wide compiler reaches pre-existing syntax errors in `src/app/suppliers/9.ts` and `src/components/purchases/purchase-table.tsx` before it can complete a clean build. Those unrelated files are not modified here. The Shop/User source contains no placeholders such as `TODO`, fake records, `setTimeout` API simulation or hardcoded business users.
