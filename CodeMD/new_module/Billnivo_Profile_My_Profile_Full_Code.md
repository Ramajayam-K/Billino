# FILES TO CREATE / UPDATE

- NEW FILE: `src/types/profile.ts`
- NEW FILE: `src/validations/profile.ts`
- NEW FILE: `src/services/profile/queries.ts`
- NEW FILE: `src/services/profile/mutations.ts`
- NEW FILE: `src/components/profile/profile-ui.tsx`
- NEW FILE: `src/components/profile/profile-summary.tsx`
- NEW FILE: `src/components/profile/edit-profile-dialog.tsx`
- NEW FILE: `src/components/profile/change-password-dialog.tsx`
- NEW FILE: `src/components/profile/profile-preferences.tsx`
- NEW FILE: `src/components/profile/header-profile-menu.tsx`
- NEW FILE: `src/app/profile/page.tsx`
- NEW FILE: `src/app/profile/loading.tsx`
- NEW FILE: `src/app/profile/error.tsx`
- UPDATE FILE: `src/components/layout/header.tsx`
- NEW FILE: `supabase/migrations/20260814_my_profile.sql`

# Billnivo — My Profile — Full Next.js + Supabase Implementation

## Existing project inspection

The uploaded/latest Billnivo source was inspected before generating this module.

The actual project already contains:

- Next.js 16 App Router
- React 19 + TypeScript
- Tailwind CSS
- `@supabase/ssr`
- `@supabase/supabase-js`
- Supabase browser client at `src/lib/supabase/client.ts`
- Supabase server client at `src/lib/supabase/server.ts`
- protected-route/session handling at `src/lib/supabase/proxy.ts`
- authenticated identity resolver at `src/services/auth/user-context.ts`
- existing `AuthProvider`
- existing `BillnivoProvider` / toast viewport
- existing Header at `src/components/layout/header.tsx`
- existing Sidebar at `src/components/layout/sidebar.tsx`
- existing logout action at `src/services/auth/actions.ts`
- the existing theme mechanism based on the `dark` class and `billnivo-theme` localStorage key

The actual `shop_users` fields used elsewhere in this project include:

- `id`
- `user_id`
- `shop_id`
- `branch_id`
- `full_name`
- `email`
- `mobile`
- `role`
- `is_active`
- `last_login_at`
- `created_at`
- `updated_at`
- `deleted_at`
- `access_type`

The existing project also already joins:

- `shop_users.shop_id -> shops`
- `shop_users.branch_id -> branches`

and already treats `branch_id = NULL` as **All Branches** in the authenticated identity resolver.

## Important implementation decisions

### Email

Email is **read-only** in My Profile.

The project uses Supabase Auth email as the login identity while also keeping an email value in `shop_users`. Updating only `shop_users.email` would create an inconsistent account. This profile implementation therefore displays the authenticated Supabase Auth email but does not provide self-service email editing.

Administrative email changes remain part of Users & Permissions.

### Shop / Branch / Role

These are read-only.

My Profile never accepts or updates:

- `user_id`
- `shop_user_id`
- `shop_id`
- `branch_id`
- `role`
- `is_active`

The current user therefore cannot grant themselves access or move themselves to another shop/branch.

### Profile photo

The inspected project has **no existing avatar/profile-photo column and no established user-avatar Supabase Storage bucket**.

Therefore this implementation does **not** silently invent photo persistence. It uses the existing Billnivo initials avatar fallback.

Optional photo support is documented under **DATABASE CHANGES REQUIRED / OPTIONAL** below.

### Theme

Theme preferences use the **existing Billnivo theme mechanism**, not another theme provider.

Supported choices:

- Light
- Dark
- System

The value is stored in the existing `billnivo-theme` localStorage key and updates the same root `dark` class used by the current Header/application.

### Language / Date Format

No persisted personal language or date-format fields were found in the inspected project.

They are therefore not faked as saveable profile settings.

### Timezone

`shops.timezone` is a shop-level setting. It is displayed read-only and is never updated from My Profile.

### Notification settings

The inspected project ZIP does not currently contain an installed `/notifications` route or persistent notification preferences. Therefore My Profile does not create a duplicate notification system.

If you apply the previously generated `Billnivo_Notification_Center_Full_Code.md`, the Header menu can safely expose `/notifications` afterwards.

## DATABASE CHANGES REQUIRED

The existing `shop_users` RLS permits self-read but the current update policy is intended for Owner/Admin administration. My Profile must not weaken that policy.

Instead, the migration creates a narrow `SECURITY DEFINER` RPC:

`public.billnivo_update_my_profile(full_name, mobile)`

It resolves `auth.uid()` inside PostgreSQL and updates **only**:

- `full_name`
- `mobile`
- `updated_at`

This allows safe self-service editing without granting the user permission to modify their own role, shop, branch, status or permissions.

No new required table or column is created.

### OPTIONAL — profile photo support

If you later want real profile-photo uploads, add a reviewed user-avatar design separately, for example:

- an `avatar_url` column on `shop_users` or a dedicated profile table
- a `profile-avatars` storage bucket
- user-scoped storage RLS
- upload/remove actions

That is intentionally **not** added by this module because it does not exist in the inspected project.

==================================================
NEW FILE: src/types/profile.ts
==================================================

File: src/types/profile.ts

```ts
import type { AuthRole } from "@/types/auth";

export interface MyProfile {
  authUserId: string;
  shopUserId: string;
  fullName: string;
  email: string;
  mobile: string | null;
  role: AuthRole;
  isActive: boolean;
  shopId: string;
  shopName: string;
  shopTimezone: string | null;
  branchId: string | null;
  branchName: string;
  branchCode: string | null;
  createdAt: string;
  updatedAt: string | null;
  lastLoginAt: string | null;
}

export interface ProfileActionResult {
  ok: boolean;
  message: string;
  fieldErrors?: Record<string, string>;
}

export type ProfileThemePreference = "light" | "dark" | "system";
```

==================================================
NEW FILE: src/validations/profile.ts
==================================================

File: src/validations/profile.ts

```ts
export interface ProfileFormValues {
  fullName: string;
  mobile: string;
}

export function profileFormDataToValues(formData: FormData): ProfileFormValues {
  return {
    fullName: String(formData.get("full_name") ?? "").trim(),
    mobile: String(formData.get("mobile") ?? "").trim(),
  };
}

export function validateProfile(values: ProfileFormValues) {
  const errors: Record<string, string> = {};

  if (!values.fullName) {
    errors.full_name = "Full name is required.";
  } else if (values.fullName.length > 120) {
    errors.full_name = "Full name must be 120 characters or fewer.";
  }

  if (values.mobile) {
    const digits = values.mobile.replace(/\D/g, "");

    if (digits.length < 8 || digits.length > 15) {
      errors.mobile = "Enter a valid mobile number.";
    }
  }

  return Object.keys(errors).length
    ? { errors }
    : {
        data: {
          fullName: values.fullName,
          mobile: values.mobile,
        },
        errors,
      };
}

export function validateNewPassword(
  currentPassword: string,
  newPassword: string,
  confirmPassword: string,
) {
  const errors: Record<string, string> = {};

  if (!currentPassword) {
    errors.currentPassword = "Current password is required.";
  }

  if (!newPassword) {
    errors.newPassword = "New password is required.";
  } else if (newPassword.length < 8) {
    errors.newPassword = "Password must be at least 8 characters.";
  }

  if (!confirmPassword) {
    errors.confirmPassword = "Confirm your new password.";
  } else if (newPassword !== confirmPassword) {
    errors.confirmPassword = "Passwords do not match.";
  }

  if (currentPassword && newPassword && currentPassword === newPassword) {
    errors.newPassword = "Choose a password different from your current password.";
  }

  return errors;
}
```

==================================================
NEW FILE: src/services/profile/queries.ts
==================================================

File: src/services/profile/queries.ts

```ts
import "server-only";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { AuthRole } from "@/types/auth";
import type { MyProfile } from "@/types/profile";

interface ShopRelation {
  name: string;
  timezone: string | null;
}

interface BranchRelation {
  name: string;
  code: string | null;
}

function one<T>(value: T | T[] | null | undefined): T | null {
  return Array.isArray(value) ? value[0] ?? null : value ?? null;
}

export async function getMyProfile(): Promise<MyProfile | null> {
  const supabase = await createClient();

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    redirect("/login?next=/profile");
  }

  const { data, error } = await supabase
    .from("shop_users")
    .select(
      "id,user_id,shop_id,branch_id,full_name,email,mobile,role,is_active,last_login_at,created_at,updated_at,deleted_at,shops!shop_users_shop_id_fkey(name,timezone),branches!shop_users_branch_id_fkey(name,code)",
    )
    .eq("user_id", user.id)
    .eq("is_active", true)
    .is("deleted_at", null)
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();

  if (error) {
    throw new Error("Unable to load your Billnivo profile.");
  }

  if (!data) return null;

  const shop = one(data.shops as unknown as ShopRelation | ShopRelation[] | null);
  const branch = one(
    data.branches as unknown as BranchRelation | BranchRelation[] | null,
  );

  return {
    authUserId: user.id,
    shopUserId: data.id,
    fullName: data.full_name || user.user_metadata?.full_name || user.email || "Billnivo User",
    email: user.email || data.email || "",
    mobile: data.mobile ?? null,
    role: data.role as AuthRole,
    isActive: Boolean(data.is_active),
    shopId: data.shop_id,
    shopName: shop?.name ?? "Billnivo Shop",
    shopTimezone: shop?.timezone ?? null,
    branchId: data.branch_id,
    branchName: branch?.name ?? "All Branches",
    branchCode: branch?.code ?? null,
    createdAt: data.created_at,
    updatedAt: data.updated_at ?? null,
    lastLoginAt: data.last_login_at ?? null,
  };
}
```

==================================================
NEW FILE: src/services/profile/mutations.ts
==================================================

File: src/services/profile/mutations.ts

```ts
"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import {
  profileFormDataToValues,
  validateProfile,
} from "@/validations/profile";
import type { ProfileActionResult } from "@/types/profile";

function friendlyProfileError(error: unknown) {
  const value = error as { code?: string; message?: string };
  const message = value?.message?.toLowerCase() ?? "";

  if (
    value?.code === "42501" ||
    message.includes("permission") ||
    message.includes("not allowed")
  ) {
    return "Your profile could not be updated with the current session.";
  }

  if (
    message.includes("jwt") ||
    message.includes("session")
  ) {
    return "Your session has expired. Please sign in again.";
  }

  return "Unable to update profile. Please try again.";
}

export async function updateMyProfileAction(
  formData: FormData,
): Promise<ProfileActionResult> {
  const values = profileFormDataToValues(formData);
  const validation = validateProfile(values);

  if (!validation.data) {
    return {
      ok: false,
      message: "Please correct the highlighted fields.",
      fieldErrors: validation.errors,
    };
  }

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

    const { error } = await supabase.rpc("billnivo_update_my_profile", {
      p_full_name: validation.data.fullName,
      p_mobile: validation.data.mobile || null,
    });

    if (error) {
      return {
        ok: false,
        message: friendlyProfileError(error),
      };
    }

    // Keep Supabase Auth display metadata aligned with shop_users.
    // Email/login identity is intentionally not changed here.
    const { error: metadataError } = await supabase.auth.updateUser({
      data: {
        full_name: validation.data.fullName,
      },
    });

    if (metadataError) {
      // The database profile is already safely updated.
      // Do not expose the raw Auth error to the user.
      console.warn("[Billnivo] Auth display metadata refresh failed.");
    }

    revalidatePath("/profile");
    revalidatePath("/", "layout");

    return {
      ok: true,
      message: "Profile updated successfully.",
    };
  } catch {
    return {
      ok: false,
      message: "Unable to update profile. Please try again.",
    };
  }
}
```

==================================================
NEW FILE: src/components/profile/profile-ui.tsx
==================================================

File: src/components/profile/profile-ui.tsx

```tsx
import type { ReactNode } from "react";
import type { AuthRole } from "@/types/auth";

export function ProfileCard({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      className={`rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-[#0b1d2b] ${className}`}
    >
      {children}
    </section>
  );
}

export function ProfileSectionTitle({
  title,
  action,
}: {
  title: string;
  action?: ReactNode;
}) {
  return (
    <div className="mb-4 flex items-center justify-between gap-3">
      <h2 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
        {title}
      </h2>
      {action}
    </div>
  );
}

export function DetailRow({
  label,
  value,
  children,
}: {
  label: string;
  value?: string | null;
  children?: ReactNode;
}) {
  return (
    <div className="grid grid-cols-[minmax(95px,0.8fr)_minmax(0,1.2fr)] gap-3 py-2 text-[10px]">
      <span className="text-slate-400">{label}</span>
      <span className="min-w-0 break-words text-right font-medium text-slate-700 dark:text-slate-200">
        {children ?? value ?? "—"}
      </span>
    </div>
  );
}

export function roleLabel(role: AuthRole) {
  if (role === "inventory") return "Inventory Staff";
  return role.charAt(0).toUpperCase() + role.slice(1);
}

export function RoleBadge({ role }: { role: AuthRole }) {
  return (
    <span className="inline-flex rounded-md border border-indigo-200 bg-indigo-50 px-2 py-1 text-[9px] font-semibold text-indigo-600 dark:border-indigo-500/20 dark:bg-indigo-500/10 dark:text-violet-300">
      {roleLabel(role)}
    </span>
  );
}

export function ActiveBadge({ active }: { active: boolean }) {
  return (
    <span
      className={
        active
          ? "inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2 py-1 text-[9px] font-semibold text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-300"
          : "inline-flex items-center gap-1 rounded-md bg-rose-50 px-2 py-1 text-[9px] font-semibold text-rose-600 dark:bg-rose-500/10 dark:text-rose-300"
      }
    >
      <span className="size-1.5 rounded-full bg-current" />
      {active ? "Active" : "Inactive"}
    </span>
  );
}

export function formatProfileDate(
  value: string | null,
  withTime = true,
) {
  if (!value) return "Not available";

  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    ...(withTime
      ? {
          hour: "2-digit",
          minute: "2-digit",
        }
      : {}),
  }).format(new Date(value));
}
```

==================================================
NEW FILE: src/components/profile/profile-summary.tsx
==================================================

File: src/components/profile/profile-summary.tsx

```tsx
"use client";

import {
  Building2,
  GitBranch,
  Mail,
  Pencil,
  Phone,
} from "lucide-react";
import { useState } from "react";
import { initials } from "@/lib/utils";
import { EditProfileDialog } from "@/components/profile/edit-profile-dialog";
import {
  ActiveBadge,
  ProfileCard,
  RoleBadge,
} from "@/components/profile/profile-ui";
import type { MyProfile } from "@/types/profile";

export function ProfileSummary({
  profile,
}: {
  profile: MyProfile;
}) {
  const [editOpen, setEditOpen] = useState(false);

  return (
    <>
      <ProfileCard className="p-4 sm:p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center">
          <div className="flex min-w-0 items-center gap-4">
            <div className="relative grid size-16 shrink-0 place-items-center rounded-full bg-gradient-to-br from-indigo-600 to-violet-600 text-lg font-bold text-white shadow-lg shadow-indigo-500/15">
              {initials(profile.fullName)}
              <span className="absolute -bottom-0.5 -right-0.5 grid size-5 place-items-center rounded-full border-2 border-white bg-indigo-600 text-[8px] text-white dark:border-[#0b1d2b]">
                ✓
              </span>
            </div>

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="truncate text-base font-bold">
                  {profile.fullName}
                </h2>
                <RoleBadge role={profile.role} />
              </div>

              <div className="mt-2 space-y-1">
                <p className="flex items-center gap-2 text-[10px] text-slate-500 dark:text-slate-400">
                  <Mail className="size-3" />
                  <span className="truncate">{profile.email}</span>
                </p>

                <p className="flex items-center gap-2 text-[10px] text-slate-500 dark:text-slate-400">
                  <Phone className="size-3" />
                  {profile.mobile || "No mobile number"}
                </p>
              </div>
            </div>
          </div>

          <div className="grid min-w-0 flex-1 gap-3 border-t border-slate-100 pt-4 sm:grid-cols-3 lg:ml-4 lg:border-l lg:border-t-0 lg:pl-5 lg:pt-0 dark:border-slate-800">
            <SummaryInfo
              icon={Building2}
              label="Shop"
              value={profile.shopName}
            />
            <SummaryInfo
              icon={GitBranch}
              label="Branch"
              value={
                profile.branchCode
                  ? `${profile.branchName} (${profile.branchCode})`
                  : profile.branchName
              }
            />
            <div>
              <p className="text-[9px] text-slate-400">Status</p>
              <div className="mt-2">
                <ActiveBadge active={profile.isActive} />
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setEditOpen(true)}
            className="inline-flex h-9 shrink-0 items-center justify-center gap-2 rounded-lg border border-slate-200 px-3 text-[10px] font-semibold hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
          >
            <Pencil className="size-3.5" />
            Edit Profile
          </button>
        </div>
      </ProfileCard>

      <EditProfileDialog
        profile={profile}
        open={editOpen}
        onClose={() => setEditOpen(false)}
      />
    </>
  );
}

function SummaryInfo({
  icon: Icon,
  label,
  value,
}: {
  icon: typeof Building2;
  label: string;
  value: string;
}) {
  return (
    <div className="min-w-0">
      <p className="flex items-center gap-1.5 text-[9px] text-slate-400">
        <Icon className="size-3" />
        {label}
      </p>
      <p className="mt-2 truncate text-[10px] font-medium">{value}</p>
    </div>
  );
}
```

==================================================
NEW FILE: src/components/profile/edit-profile-dialog.tsx
==================================================

File: src/components/profile/edit-profile-dialog.tsx

```tsx
"use client";

import {
  LoaderCircle,
  Mail,
  UserRound,
  X,
} from "lucide-react";
import {
  FormEvent,
  useEffect,
  useState,
} from "react";
import { useRouter } from "next/navigation";
import { useBillnivo } from "@/providers/billnivo-provider";
import { updateMyProfileAction } from "@/services/profile/mutations";
import type { MyProfile } from "@/types/profile";

export function EditProfileDialog({
  profile,
  open,
  onClose,
}: {
  profile: MyProfile;
  open: boolean;
  onClose: () => void;
}) {
  const router = useRouter();
  const { addToast } = useBillnivo();

  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!open) {
      setErrors({});
      setBusy(false);
    }
  }, [open]);

  if (!open) return null;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;

    setBusy(true);
    setErrors({});

    try {
      const result = await updateMyProfileAction(
        new FormData(event.currentTarget),
      );

      if (!result.ok) {
        setErrors(result.fieldErrors ?? {});
        addToast(result.message, "error");
        return;
      }

      addToast(result.message, "success");
      onClose();
      router.refresh();
    } catch {
      addToast("Unable to update profile. Please try again.", "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button
        type="button"
        className="fixed inset-0 z-[70] bg-slate-950/40 backdrop-blur-[1px]"
        onClick={() => !busy && onClose()}
        aria-label="Close edit profile"
      />

      <div className="fixed left-1/2 top-1/2 z-[75] max-h-[calc(100vh-2rem)] w-[min(620px,calc(100vw-2rem))] -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-[#0d2030]">
        <form onSubmit={submit}>
          <header className="flex items-start gap-3 border-b border-slate-200 p-5 dark:border-slate-800">
            <div className="min-w-0 flex-1">
              <h2 className="text-base font-bold">Edit Profile</h2>
              <p className="mt-1 text-[10px] text-slate-400">
                Update your personal information. Shop, branch, role and login
                email are managed separately.
              </p>
            </div>

            <button
              type="button"
              disabled={busy}
              onClick={onClose}
              className="grid size-8 place-items-center rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <X className="size-4" />
            </button>
          </header>

          <div className="grid gap-5 p-5 sm:grid-cols-[150px_1fr]">
            <div className="flex flex-col items-center">
              <div className="grid size-24 place-items-center rounded-full bg-gradient-to-br from-indigo-600 to-violet-600 text-2xl font-bold text-white">
                {profile.fullName
                  .split(/\s+/)
                  .map((part) => part[0])
                  .join("")
                  .slice(0, 2)
                  .toUpperCase()}
              </div>

              <p className="mt-3 text-center text-[9px] leading-5 text-slate-400">
                Profile photo upload is unavailable because this project does
                not currently have an avatar field/storage architecture.
              </p>
            </div>

            <div className="space-y-4">
              <Field
                label="Full Name"
                required
                error={errors.full_name}
              >
                <div className="relative">
                  <UserRound className="absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    name="full_name"
                    defaultValue={profile.fullName}
                    autoComplete="name"
                    className="h-10 w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 text-xs outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/10 dark:border-slate-700 dark:bg-slate-950/40"
                  />
                </div>
              </Field>

              <Field
                label="Email Address"
                hint="Login email is read-only in My Profile."
              >
                <div className="relative">
                  <Mail className="absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    value={profile.email}
                    readOnly
                    disabled
                    className="h-10 w-full cursor-not-allowed rounded-lg border border-slate-200 bg-slate-100 pl-9 pr-3 text-xs text-slate-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400"
                  />
                </div>
              </Field>

              <Field
                label="Mobile Number"
                error={errors.mobile}
              >
                <input
                  name="mobile"
                  defaultValue={profile.mobile ?? ""}
                  autoComplete="tel"
                  placeholder="+91 98765 43210"
                  className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/10 dark:border-slate-700 dark:bg-slate-950/40"
                />
              </Field>
            </div>
          </div>

          <footer className="flex flex-col-reverse gap-2 border-t border-slate-200 p-4 sm:flex-row sm:justify-end dark:border-slate-800">
            <button
              type="button"
              disabled={busy}
              onClick={onClose}
              className="h-9 rounded-lg border border-slate-200 px-4 text-[10px] font-semibold dark:border-slate-700"
            >
              Cancel
            </button>

            <button
              type="submit"
              disabled={busy}
              className="inline-flex h-9 min-w-32 items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-indigo-600 to-violet-600 px-4 text-[10px] font-semibold text-white disabled:opacity-60"
            >
              {busy && <LoaderCircle className="size-3.5 animate-spin" />}
              {busy ? "Saving..." : "Save Changes"}
            </button>
          </footer>
        </form>
      </div>
    </>
  );
}

function Field({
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
  children: React.ReactNode;
}) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-[10px] font-semibold">
        {label}
        {required && <span className="ml-0.5 text-rose-500">*</span>}
      </span>

      {children}

      {error ? (
        <span className="mt-1 block text-[9px] text-rose-500">{error}</span>
      ) : hint ? (
        <span className="mt-1 block text-[9px] text-slate-400">{hint}</span>
      ) : null}
    </label>
  );
}
```

==================================================
NEW FILE: src/components/profile/change-password-dialog.tsx
==================================================

File: src/components/profile/change-password-dialog.tsx

```tsx
"use client";

import {
  Check,
  Eye,
  EyeOff,
  LoaderCircle,
  X,
} from "lucide-react";
import {
  FormEvent,
  useState,
} from "react";
import { createClient } from "@/lib/supabase/client";
import { useBillnivo } from "@/providers/billnivo-provider";
import { validateNewPassword } from "@/validations/profile";

export function ChangePasswordDialog({
  email,
}: {
  email: string;
}) {
  const { addToast } = useBillnivo();

  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [show, setShow] = useState<Record<string, boolean>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [newPassword, setNewPassword] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;

    const form = new FormData(event.currentTarget);
    const currentPassword = String(form.get("current_password") ?? "");
    const nextPassword = String(form.get("new_password") ?? "");
    const confirmPassword = String(form.get("confirm_password") ?? "");

    const validation = validateNewPassword(
      currentPassword,
      nextPassword,
      confirmPassword,
    );

    if (Object.keys(validation).length) {
      setErrors(validation);
      return;
    }

    setBusy(true);
    setErrors({});

    try {
      const supabase = createClient();

      // Re-authenticate using the current password before changing it.
      // No password is logged or persisted by Billnivo.
      const { error: verifyError } = await supabase.auth.signInWithPassword({
        email,
        password: currentPassword,
      });

      if (verifyError) {
        setErrors({
          currentPassword: "Current password is incorrect.",
        });
        return;
      }

      const { error } = await supabase.auth.updateUser({
        password: nextPassword,
      });

      if (error) {
        const message = error.message.toLowerCase();

        addToast(
          message.includes("session")
            ? "Your session has expired. Please sign in again."
            : "Unable to update password. Please try again.",
          "error",
        );
        return;
      }

      addToast("Password updated successfully.", "success");
      setOpen(false);
      setNewPassword("");
    } catch {
      addToast("Unable to update password. Please try again.", "error");
    } finally {
      setBusy(false);
    }
  }

  const requirements = [
    {
      label: "At least 8 characters",
      ok: newPassword.length >= 8,
    },
    {
      label: "One uppercase letter",
      ok: /[A-Z]/.test(newPassword),
    },
    {
      label: "One lowercase letter",
      ok: /[a-z]/.test(newPassword),
    },
    {
      label: "One number",
      ok: /\d/.test(newPassword),
    },
  ];

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="h-9 w-full rounded-lg border border-indigo-200 px-3 text-[10px] font-semibold text-indigo-600 hover:bg-indigo-50 dark:border-indigo-500/30 dark:text-violet-300 dark:hover:bg-indigo-500/10"
      >
        Change Password
      </button>

      {open && (
        <>
          <button
            type="button"
            onClick={() => !busy && setOpen(false)}
            className="fixed inset-0 z-[70] bg-slate-950/45 backdrop-blur-[1px]"
            aria-label="Close password dialog"
          />

          <div className="fixed left-1/2 top-1/2 z-[75] max-h-[calc(100vh-2rem)] w-[min(760px,calc(100vw-2rem))] -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-[#0d2030]">
            <form onSubmit={submit}>
              <header className="flex items-center justify-between border-b border-slate-200 p-5 dark:border-slate-800">
                <div>
                  <h2 className="text-base font-bold">Change Password</h2>
                  <p className="mt-1 text-[10px] text-slate-400">
                    Verify your current password before setting a new one.
                  </p>
                </div>

                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setOpen(false)}
                  className="grid size-8 place-items-center rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <X className="size-4" />
                </button>
              </header>

              <div className="grid gap-5 p-5 md:grid-cols-[1fr_280px]">
                <div className="space-y-4">
                  <PasswordField
                    label="Current Password"
                    name="current_password"
                    visible={Boolean(show.current)}
                    onToggle={() =>
                      setShow((current) => ({
                        ...current,
                        current: !current.current,
                      }))
                    }
                    error={errors.currentPassword}
                  />

                  <PasswordField
                    label="New Password"
                    name="new_password"
                    visible={Boolean(show.new)}
                    onToggle={() =>
                      setShow((current) => ({
                        ...current,
                        new: !current.new,
                      }))
                    }
                    error={errors.newPassword}
                    onChange={setNewPassword}
                  />

                  <PasswordField
                    label="Confirm New Password"
                    name="confirm_password"
                    visible={Boolean(show.confirm)}
                    onToggle={() =>
                      setShow((current) => ({
                        ...current,
                        confirm: !current.confirm,
                      }))
                    }
                    error={errors.confirmPassword}
                  />
                </div>

                <aside className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-950/30">
                  <p className="text-[10px] font-semibold">
                    Password must contain:
                  </p>

                  <div className="mt-3 space-y-3">
                    {requirements.map((item) => (
                      <p
                        key={item.label}
                        className={`flex items-center gap-2 text-[9px] ${
                          item.ok
                            ? "text-emerald-600 dark:text-emerald-300"
                            : "text-slate-400"
                        }`}
                      >
                        <span
                          className={`grid size-4 place-items-center rounded-full ${
                            item.ok
                              ? "bg-emerald-50 dark:bg-emerald-500/10"
                              : "bg-slate-200 dark:bg-slate-800"
                          }`}
                        >
                          <Check className="size-2.5" />
                        </span>
                        {item.label}
                      </p>
                    ))}
                  </div>

                  <p className="mt-4 text-[9px] leading-5 text-slate-400">
                    Billnivo never stores your password in PostgreSQL or in
                    shop_users.
                  </p>
                </aside>
              </div>

              <footer className="flex flex-col-reverse gap-2 border-t border-slate-200 p-4 sm:flex-row sm:justify-end dark:border-slate-800">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setOpen(false)}
                  className="h-9 rounded-lg border border-slate-200 px-4 text-[10px] font-semibold dark:border-slate-700"
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={busy}
                  className="inline-flex h-9 min-w-36 items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-indigo-600 to-violet-600 px-4 text-[10px] font-semibold text-white disabled:opacity-60"
                >
                  {busy && <LoaderCircle className="size-3.5 animate-spin" />}
                  {busy ? "Updating..." : "Update Password"}
                </button>
              </footer>
            </form>
          </div>
        </>
      )}
    </>
  );
}

function PasswordField({
  label,
  name,
  visible,
  onToggle,
  error,
  onChange,
}: {
  label: string;
  name: string;
  visible: boolean;
  onToggle: () => void;
  error?: string;
  onChange?: (value: string) => void;
}) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-[10px] font-semibold">
        {label} <span className="text-rose-500">*</span>
      </span>

      <div className="relative">
        <input
          name={name}
          type={visible ? "text" : "password"}
          autoComplete={
            name === "current_password"
              ? "current-password"
              : "new-password"
          }
          onChange={(event) => onChange?.(event.target.value)}
          className={`h-10 w-full rounded-lg border bg-white px-3 pr-10 text-xs outline-none focus:ring-2 dark:bg-slate-950/40 ${
            error
              ? "border-rose-400 focus:border-rose-500 focus:ring-rose-500/10 dark:border-rose-500"
              : "border-slate-200 focus:border-indigo-500 focus:ring-indigo-500/10 dark:border-slate-700"
          }`}
        />

        <button
          type="button"
          onClick={onToggle}
          className="absolute right-2 top-1/2 grid size-7 -translate-y-1/2 place-items-center rounded-md text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
          aria-label={visible ? "Hide password" : "Show password"}
        >
          {visible ? (
            <EyeOff className="size-3.5" />
          ) : (
            <Eye className="size-3.5" />
          )}
        </button>
      </div>

      {error && (
        <span className="mt-1 block text-[9px] text-rose-500">{error}</span>
      )}
    </label>
  );
}
```

==================================================
NEW FILE: src/components/profile/profile-preferences.tsx
==================================================

File: src/components/profile/profile-preferences.tsx

```tsx
"use client";

import { Check, Monitor, Moon, Sun } from "lucide-react";
import {
  useEffect,
  useState,
} from "react";
import { useBillnivo } from "@/providers/billnivo-provider";
import type { ProfileThemePreference } from "@/types/profile";

function resolveTheme(preference: ProfileThemePreference) {
  if (preference === "system") {
    return window.matchMedia("(prefers-color-scheme: dark)").matches
      ? "dark"
      : "light";
  }

  return preference;
}

function applyTheme(preference: ProfileThemePreference) {
  const resolved = resolveTheme(preference);

  document.documentElement.classList.toggle("dark", resolved === "dark");
  localStorage.setItem("billnivo-theme", preference);
}

export function ProfilePreferences({
  timezone,
}: {
  timezone: string | null;
}) {
  const { addToast } = useBillnivo();

  const [theme, setTheme] = useState<ProfileThemePreference>("system");

  useEffect(() => {
    const saved = localStorage.getItem("billnivo-theme");

    if (saved === "light" || saved === "dark" || saved === "system") {
      setTheme(saved);
    } else {
      setTheme("system");
    }
  }, []);

  useEffect(() => {
    if (theme !== "system") return;

    const media = window.matchMedia("(prefers-color-scheme: dark)");

    const sync = () => {
      document.documentElement.classList.toggle("dark", media.matches);
    };

    media.addEventListener("change", sync);

    return () => {
      media.removeEventListener("change", sync);
    };
  }, [theme]);

  function choose(preference: ProfileThemePreference) {
    setTheme(preference);
    applyTheme(preference);
    addToast("Theme preference updated.", "success");
  }

  const choices: Array<{
    value: ProfileThemePreference;
    label: string;
    icon: typeof Sun;
  }> = [
    { value: "light", label: "Light", icon: Sun },
    { value: "dark", label: "Dark", icon: Moon },
    { value: "system", label: "System", icon: Monitor },
  ];

  return (
    <div className="space-y-5">
      <div>
        <p className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
          Theme
        </p>

        <div className="mt-2 grid grid-cols-3 gap-2">
          {choices.map((choice) => {
            const Icon = choice.icon;
            const active = theme === choice.value;

            return (
              <button
                key={choice.value}
                type="button"
                onClick={() => choose(choice.value)}
                className={`relative flex h-9 items-center justify-center gap-1.5 rounded-lg border text-[9px] font-semibold transition ${
                  active
                    ? "border-indigo-500 bg-indigo-50 text-indigo-600 dark:bg-indigo-500/10 dark:text-violet-300"
                    : "border-slate-200 text-slate-500 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
                }`}
              >
                <Icon className="size-3" />
                {choice.label}
                {active && (
                  <Check className="absolute right-1.5 top-1.5 size-2.5" />
                )}
              </button>
            );
          })}
        </div>
      </div>

      <div className="border-t border-slate-100 pt-4 dark:border-slate-800">
        <p className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
          Timezone
        </p>

        <div className="mt-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-[10px] font-medium dark:border-slate-700 dark:bg-slate-950/30">
          {timezone || "Not configured for this shop"}
        </div>

        <p className="mt-1.5 text-[9px] leading-4 text-slate-400">
          This is the shop timezone and is read-only from My Profile.
        </p>
      </div>

      <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-[9px] leading-5 text-slate-500 dark:border-slate-700 dark:bg-slate-950/30 dark:text-slate-400">
        Personal language and date-format persistence are not present in the
        inspected database, so Billnivo does not show a fake save control for
        those settings.
      </div>
    </div>
  );
}
```

==================================================
NEW FILE: src/components/profile/header-profile-menu.tsx
==================================================

File: src/components/profile/header-profile-menu.tsx

```tsx
"use client";

import {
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
        className="flex min-w-0 items-center gap-2 rounded-lg px-1.5 py-1 hover:bg-slate-100 dark:hover:bg-slate-800"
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
          <p className="text-[9px] text-slate-400">{role}</p>
        </div>

        <ChevronDown
          className={`hidden size-3 shrink-0 transition sm:block ${
            open ? "rotate-180" : ""
          }`}
        />
      </button>

      {open && (
        <>
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="fixed inset-0 z-40 bg-transparent sm:hidden"
            aria-label="Close profile menu"
          />

          <div className="fixed left-3 right-3 top-[4.1rem] z-50 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl sm:absolute sm:left-auto sm:right-0 sm:top-[calc(100%+8px)] sm:w-72 dark:border-slate-700 dark:bg-[#0d2030]">
            <div className="flex items-center gap-3 border-b border-slate-100 p-4 dark:border-slate-800">
              <div className="grid size-11 shrink-0 place-items-center rounded-full bg-gradient-to-br from-indigo-600 to-violet-600 text-xs font-bold text-white">
                {initials(name)}
              </div>

              <div className="min-w-0">
                <p className="truncate text-xs font-semibold">{name}</p>
                <p className="mt-0.5 text-[9px] text-indigo-600 dark:text-violet-300">
                  {role}
                </p>
                <p className="mt-1 truncate text-[9px] text-slate-400">
                  {email}
                </p>
              </div>
            </div>

            <div className="p-2">
              <Link
                href="/profile"
                onClick={() => setOpen(false)}
                className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-[10px] font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <UserRound className="size-4 text-slate-400" />
                My Profile
              </Link>
            </div>

            <div className="border-t border-slate-100 p-2 dark:border-slate-800">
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
NEW FILE: src/app/profile/page.tsx
==================================================

File: src/app/profile/page.tsx

```tsx
import {
  CalendarDays,
  KeyRound,
  Mail,
  ShieldCheck,
} from "lucide-react";
import { ProfileSummary } from "@/components/profile/profile-summary";
import {
  ActiveBadge,
  DetailRow,
  formatProfileDate,
  ProfileCard,
  ProfileSectionTitle,
  RoleBadge,
} from "@/components/profile/profile-ui";
import { ChangePasswordDialog } from "@/components/profile/change-password-dialog";
import { ProfilePreferences } from "@/components/profile/profile-preferences";
import { getMyProfile } from "@/services/profile/queries";

export default async function ProfilePage() {
  const profile = await getMyProfile();

  if (!profile) {
    return (
      <div className="grid min-h-[calc(100vh-3.5rem)] place-items-center p-5">
        <ProfileCard className="w-full max-w-lg p-7 text-center">
          <div className="mx-auto grid size-14 place-items-center rounded-2xl bg-amber-50 text-amber-600 dark:bg-amber-500/10 dark:text-amber-300">
            <ShieldCheck className="size-6" />
          </div>

          <h1 className="mt-5 text-lg font-bold">Profile setup incomplete</h1>

          <p className="mx-auto mt-2 max-w-md text-xs leading-6 text-slate-500 dark:text-slate-400">
            Your Billnivo user profile could not be found. Please contact your
            administrator.
          </p>
        </ProfileCard>
      </div>
    );
  }

  return (
    <div className="min-w-0 p-4 sm:p-5">
      <div className="mx-auto max-w-[1280px] space-y-4">
        <div>
          <h1 className="text-lg font-bold tracking-tight sm:text-xl">
            My Profile
          </h1>
          <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            Manage your personal information, account security and preferences.
          </p>
        </div>

        <ProfileSummary profile={profile} />

        <div className="grid gap-4 xl:grid-cols-3">
          <ProfileCard className="p-4">
            <ProfileSectionTitle title="Personal Information" />

            <DetailRow label="Full Name" value={profile.fullName} />
            <DetailRow label="Email Address" value={profile.email} />
            <DetailRow label="Mobile Number" value={profile.mobile || "Not added"} />

            <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-3 text-[9px] leading-5 text-slate-500 dark:border-slate-700 dark:bg-slate-950/30 dark:text-slate-400">
              Profile photo uses initials because avatar storage is not configured
              in the current project.
            </div>
          </ProfileCard>

          <ProfileCard className="p-4">
            <ProfileSectionTitle title="Work Information" />

            <DetailRow label="Shop" value={profile.shopName} />
            <DetailRow
              label="Branch"
              value={
                profile.branchCode
                  ? `${profile.branchName} (${profile.branchCode})`
                  : profile.branchName
              }
            />
            <DetailRow label="Role">
              <RoleBadge role={profile.role} />
            </DetailRow>
            <DetailRow label="Account Status">
              <ActiveBadge active={profile.isActive} />
            </DetailRow>
            <DetailRow
              label="User Since"
              value={formatProfileDate(profile.createdAt, false)}
            />
            <DetailRow
              label="Last Login"
              value={formatProfileDate(profile.lastLoginAt)}
            />

            <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-[9px] leading-5 text-amber-700 dark:border-amber-500/20 dark:bg-amber-500/10 dark:text-amber-300">
              Contact your administrator to change your shop, branch or role.
            </div>
          </ProfileCard>

          <ProfileCard className="p-4">
            <ProfileSectionTitle title="Security" />

            <div className="mb-4 grid size-9 place-items-center rounded-lg bg-indigo-50 text-indigo-600 dark:bg-indigo-500/10 dark:text-violet-300">
              <KeyRound className="size-4" />
            </div>

            <DetailRow label="Password" value="••••••••••••" />
            <DetailRow label="Account Email">
              <span className="inline-flex items-center gap-1.5">
                <Mail className="size-3 text-slate-400" />
                {profile.email}
              </span>
            </DetailRow>
            <DetailRow label="Account Status">
              <ActiveBadge active={profile.isActive} />
            </DetailRow>

            <div className="mt-4">
              <ChangePasswordDialog email={profile.email} />
            </div>
          </ProfileCard>
        </div>

        <div className="grid gap-4 xl:grid-cols-[1.55fr_1fr]">
          <ProfileCard className="p-4">
            <ProfileSectionTitle title="Preferences" />
            <ProfilePreferences timezone={profile.shopTimezone} />
          </ProfileCard>

          <ProfileCard className="p-4">
            <ProfileSectionTitle title="Account Information" />

            <DetailRow label="User ID" value={profile.authUserId} />
            <DetailRow label="Role">
              <RoleBadge role={profile.role} />
            </DetailRow>
            <DetailRow label="Account Status">
              <ActiveBadge active={profile.isActive} />
            </DetailRow>
            <DetailRow
              label="Created Date"
              value={formatProfileDate(profile.createdAt)}
            />
            <DetailRow
              label="Last Login"
              value={formatProfileDate(profile.lastLoginAt)}
            />

            <div className="mt-4 flex items-start gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-950/30">
              <CalendarDays className="mt-0.5 size-3.5 shrink-0 text-slate-400" />
              <p className="text-[9px] leading-5 text-slate-500 dark:text-slate-400">
                Shop, branch, role and account status are managed by authorized
                Users & Permissions administrators.
              </p>
            </div>
          </ProfileCard>
        </div>
      </div>
    </div>
  );
}
```

==================================================
NEW FILE: src/app/profile/loading.tsx
==================================================

File: src/app/profile/loading.tsx

```tsx
export default function ProfileLoading() {
  return (
    <div className="p-4 sm:p-5">
      <div className="mx-auto max-w-[1280px] animate-pulse space-y-4">
        <div>
          <div className="h-6 w-36 rounded bg-slate-200 dark:bg-slate-800" />
          <div className="mt-2 h-3 w-80 max-w-[75vw] rounded bg-slate-100 dark:bg-slate-800/70" />
        </div>

        <div className="h-32 rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#0b1d2b]" />

        <div className="grid gap-4 xl:grid-cols-3">
          {Array.from({ length: 3 }).map((_, index) => (
            <div
              key={index}
              className="h-72 rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#0b1d2b]"
            />
          ))}
        </div>

        <div className="grid gap-4 xl:grid-cols-[1.55fr_1fr]">
          <div className="h-72 rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#0b1d2b]" />
          <div className="h-72 rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#0b1d2b]" />
        </div>
      </div>
    </div>
  );
}
```

==================================================
NEW FILE: src/app/profile/error.tsx
==================================================

File: src/app/profile/error.tsx

```tsx
"use client";

import {
  CircleAlert,
  RotateCcw,
} from "lucide-react";

export default function ProfileError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="grid min-h-[calc(100vh-3.5rem)] place-items-center p-5">
      <section className="relative w-full max-w-lg overflow-hidden rounded-2xl border border-slate-200 bg-white p-7 text-center shadow-xl dark:border-slate-800 dark:bg-[#0d2030]">
        <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-indigo-500 via-violet-500 to-fuchsia-500" />

        <div className="mx-auto grid size-14 place-items-center rounded-2xl bg-rose-50 text-rose-600 dark:bg-rose-500/10 dark:text-rose-300">
          <CircleAlert className="size-6" />
        </div>

        <h1 className="mt-5 text-lg font-bold">Unable to load your profile</h1>

        <p className="mx-auto mt-2 max-w-md text-xs leading-6 text-slate-500 dark:text-slate-400">
          We could not load your account information right now. Please try again.
        </p>

        <button
          type="button"
          onClick={reset}
          className="mt-5 inline-flex h-10 items-center gap-2 rounded-lg bg-gradient-to-r from-indigo-600 to-violet-600 px-4 text-xs font-semibold text-white"
        >
          <RotateCcw className="size-4" />
          Retry
        </button>
      </section>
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
  Bell,
  Menu,
  Moon,
  Search,
  Store,
  Sun,
} from "lucide-react";
import {
  useEffect,
  useState,
} from "react";
import { useAuthIdentity } from "@/components/auth/auth-provider";
import { HeaderProfileMenu } from "@/components/profile/header-profile-menu";

type ThemePreference = "light" | "dark" | "system";

function resolvedDark(preference: ThemePreference) {
  if (preference === "system") {
    return window.matchMedia("(prefers-color-scheme: dark)").matches;
  }

  return preference === "dark";
}

export function Header({
  onOpenSidebar,
}: {
  onOpenSidebar: () => void;
}) {
  const identity = useAuthIdentity();
  const [dark, setDark] = useState(false);

  useEffect(() => {
    const stored = localStorage.getItem("billnivo-theme");

    const preference: ThemePreference =
      stored === "light" || stored === "dark" || stored === "system"
        ? stored
        : "system";

    const sync = () => {
      const enabled = resolvedDark(preference);
      document.documentElement.classList.toggle("dark", enabled);
      setDark(enabled);
    };

    sync();

    if (preference !== "system") return;

    const media = window.matchMedia("(prefers-color-scheme: dark)");
    media.addEventListener("change", sync);

    return () => media.removeEventListener("change", sync);
  }, []);

  function toggleTheme() {
    const next: ThemePreference = dark ? "light" : "dark";

    localStorage.setItem("billnivo-theme", next);
    document.documentElement.classList.toggle("dark", next === "dark");
    setDark(next === "dark");
  }

  return (
    <header className="fixed left-0 right-0 top-0 z-30 flex h-14 items-center border-b border-slate-200 bg-white/95 px-2 backdrop-blur sm:px-4 dark:border-slate-800 dark:bg-[#071521]/95 lg:left-[142px]">
      <button
        type="button"
        onClick={onOpenSidebar}
        className="mr-2 grid size-9 shrink-0 place-items-center rounded-md border border-slate-200 lg:hidden dark:border-slate-700"
        aria-label="Open navigation"
      >
        <Menu className="size-4" />
      </button>

      <div className="relative hidden w-[330px] xl:block">
        <Search className="absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-slate-400" />

        <input
          placeholder="Search transactions, products, customers..."
          className="h-8 w-full rounded-md border border-slate-200 bg-slate-50 pl-9 pr-16 text-[11px] outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
        />

        <span className="absolute right-2 top-1/2 -translate-y-1/2 rounded bg-white px-1.5 py-0.5 text-[8px] text-slate-400 shadow-sm dark:bg-slate-800">
          Ctrl + K
        </span>
      </div>

      <div className="ml-auto flex min-w-0 items-center gap-1.5 sm:gap-2">
        <div className="hidden h-8 max-w-52 items-center gap-2 rounded-md border border-slate-200 px-3 text-[10px] text-slate-600 md:flex dark:border-slate-700 dark:text-slate-300">
          <Store className="size-3.5 shrink-0" />
          <span className="truncate">
            {identity?.branchName ?? "All Branches"}
          </span>
        </div>

        {/*
          The inspected ZIP currently has no installed Notification Center route.
          Keep the existing bell intact. If Billnivo_Notification_Center_Full_Code.md
          is installed afterwards, replace this button with its NotificationBell
          component while keeping HeaderProfileMenu unchanged.
        */}
        <button
          type="button"
          className="relative grid size-8 shrink-0 place-items-center rounded-md hover:bg-slate-100 dark:hover:bg-slate-800"
          aria-label="Notifications"
        >
          <Bell className="size-4" />
        </button>

        <button
          type="button"
          onClick={toggleTheme}
          className="grid size-8 shrink-0 place-items-center rounded-md border border-slate-200 dark:border-slate-700"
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
NEW FILE: supabase/migrations/20260814_my_profile.sql
==================================================

File: supabase/migrations/20260814_my_profile.sql

```sql
-- ============================================================
-- BILLNIVO - MY PROFILE
-- Safe self-service update without weakening shop_users RLS.
-- ============================================================

create or replace function public.billnivo_update_my_profile(
  p_full_name text,
  p_mobile text default null
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_profile_id uuid;
  v_name text := btrim(coalesce(p_full_name, ''));
  v_mobile text := nullif(btrim(coalesce(p_mobile, '')), '');
begin
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;

  if v_name = '' then
    raise exception 'Full name is required';
  end if;

  if length(v_name) > 120 then
    raise exception 'Full name is too long';
  end if;

  if v_mobile is not null then
    if length(regexp_replace(v_mobile, '[^0-9]', '', 'g')) < 8
       or length(regexp_replace(v_mobile, '[^0-9]', '', 'g')) > 15 then
      raise exception 'Invalid mobile number';
    end if;
  end if;

  select su.id
  into v_profile_id
  from public.shop_users su
  where su.user_id = v_user_id
    and su.is_active = true
    and su.deleted_at is null
  order by su.created_at
  limit 1;

  if v_profile_id is null then
    raise exception 'Profile not found';
  end if;

  -- Intentionally update only self-service fields.
  -- Do NOT update shop_id, branch_id, role, is_active, email or permissions.
  update public.shop_users
  set
    full_name = v_name,
    mobile = v_mobile,
    updated_at = now()
  where id = v_profile_id;
end;
$$;

revoke all on function public.billnivo_update_my_profile(text,text) from public;
grant execute on function public.billnivo_update_my_profile(text,text) to authenticated;

notify pgrst, 'reload schema';
```

# Installation order

1. Apply:

`supabase/migrations/20260814_my_profile.sql`

to the same Supabase project used by:

`NEXT_PUBLIC_SUPABASE_URL`

2. Generate/update the files from this Markdown.

3. Run:

```powershell
npm run build
```

4. Restart:

```powershell
npm run dev
```

# Verification checklist

- `/profile` requires an authenticated Supabase user.
- Current profile is resolved from `auth.uid()` → `shop_users.user_id`.
- No `user_id` query parameter is trusted.
- Cashier/Manager/etc. can view their own profile without needing `users:view`.
- Full Name and Mobile can be edited.
- Login Email is read-only.
- Shop is read-only.
- Branch is read-only.
- Role is read-only.
- Account status is read-only.
- Password change re-authenticates against Supabase Auth first.
- No password is written to PostgreSQL.
- Existing Billnivo toast UI is reused.
- Existing Billnivo theme is reused.
- Light/Dark/System theme behavior uses the same root `dark` class.
- Shop timezone is displayed read-only.
- Missing personal language/date preferences are not falsely persisted.
- Missing avatar storage is not silently invented.
- Header profile dropdown shows actual authenticated name, role and email.
- Header dropdown includes My Profile and existing logout.
- Desktop/tablet/mobile layouts have no horizontal overflow.
