# Billnivo — Login + Supabase Auth Integration

## 1. Analyze the uploaded UI

The reference shows three Billnivo authentication states: a light desktop password-login layout, a dark desktop OTP-login layout with a forgot-password dialog, and a compact mobile login layout. The implementation preserves the existing Billnivo identity, violet primary actions, light/dark surfaces, split desktop composition, compact mobile card, validation/error states, OTP verification, reset-password flow, and existing internal application shell.

## 2. Module and features

Implemented: email/password login, email or phone OTP login, six-digit OTP verification, resend countdown, forgot-password recovery, recovery callback, reset-password form, session persistence, redirect authenticated users away from `/login`, server-side protection for Billnivo modules, active `shop_users` validation, reusable authenticated user/shop/branch/role context, theme support, loading/error/success states, and working logout from the existing header.

Create-account onboarding is not invented. The inspected project does not contain a signup/shop-onboarding route, so the login UI keeps the create-account affordance without silently creating a new tenant onboarding system.

## 3. Existing Supabase tables required

- `auth.users` — Supabase authentication identity and session.
- `shop_users` — authenticated user → `shop_id`, optional `branch_id`, role and active status.
- `shops` — shop name/context shown in authenticated UI.
- `branches` — optional branch name/context shown in authenticated UI.

No duplicate authentication/profile table is created.

## 4. Database relationships used

```text
auth.users
   ↓ user_id
shop_users ──→ shops
   └────────→ branches

authenticated session
   ↓
active shop_users membership
   ↓
Billnivo protected modules
```

The browser never supplies a trusted `shop_id` or `branch_id`. They are resolved from the authenticated Supabase user on the server.

## 5. Complete file/folder structure

```text
src/
├── app/
│   ├── login/
│   │   └── page.tsx
│   ├── reset-password/
│   │   └── page.tsx
│   ├── auth/
│   │   └── callback/
│   │       └── route.ts
│   └── layout.tsx                         # updated
├── components/
│   ├── auth/
│   │   ├── auth-provider.tsx
│   │   ├── auth-brand-panel.tsx
│   │   ├── auth-theme-toggle.tsx
│   │   ├── password-input.tsx
│   │   ├── otp-input.tsx
│   │   ├── forgot-password-dialog.tsx
│   │   ├── login-form.tsx
│   │   └── reset-password-form.tsx
│   └── layout/
│       ├── app-shell.tsx                  # updated
│       └── header.tsx                     # updated
├── lib/
│   └── supabase/
│       └── proxy.ts                       # updated
├── services/
│   └── auth/
│       ├── actions.ts
│       └── user-context.ts
└── types/
    └── auth.ts
```

## 6. Required npm packages

No new package is required. The implementation reuses the project's existing Next.js, React, Tailwind CSS, `@supabase/supabase-js`, `@supabase/ssr`, and Lucide React dependencies.

## 7. Installation commands

None required.

## 8. Environment variables

```env
NEXT_PUBLIC_SUPABASE_URL=...
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=...
```

No service-role key is used or exposed.

## 9–10. Complete code file-by-file

### NEW FILE: `src/types/auth.ts`

Strong types for authenticated Billnivo user, shop, branch and role context.

File: src/types/auth.ts


```ts
export type AuthRole =
  | "owner"
  | "admin"
  | "manager"
  | "cashier"
  | "inventory"
  | "accountant";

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
}

```

### NEW FILE: `src/services/auth/user-context.ts`

Server-only authenticated user/shop resolver using Supabase Auth and `shop_users`.

File: src/services/auth/user-context.ts


```ts
import "server-only";

import { createClient } from "@/lib/supabase/server";
import type { AuthIdentity, AuthRole } from "@/types/auth";

interface RelationName {
  name: string;
}

function relationName(value: RelationName | RelationName[] | null | undefined) {
  if (Array.isArray(value)) return value[0]?.name ?? null;
  return value?.name ?? null;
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
      "id,shop_id,branch_id,full_name,email,role,is_active,deleted_at,shops!shop_users_shop_id_fkey(name),branches!shop_users_branch_id_fkey(name)",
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
  };
}

```

### NEW FILE: `src/services/auth/actions.ts`

Server-side logout action that signs out from Supabase and redirects to login.

File: src/services/auth/actions.ts


```ts
"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export async function logoutAction() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login?loggedOut=1");
}

```

### NEW FILE: `src/components/auth/auth-provider.tsx`

Reusable client context for already server-resolved authenticated identity.

File: src/components/auth/auth-provider.tsx


```tsx
"use client";

import { createContext, ReactNode, useContext } from "react";
import type { AuthIdentity } from "@/types/auth";

const AuthContext = createContext<AuthIdentity | null>(null);

export function AuthProvider({
  identity,
  children,
}: {
  identity: AuthIdentity | null;
  children: ReactNode;
}) {
  return <AuthContext.Provider value={identity}>{children}</AuthContext.Provider>;
}

export function useAuthIdentity() {
  return useContext(AuthContext);
}

```

### NEW FILE: `src/components/auth/auth-brand-panel.tsx`

Responsive Billnivo branding/feature panel matching the supplied login design.

File: src/components/auth/auth-brand-panel.tsx


```tsx
import {
  BarChart3,
  Boxes,
  FileText,
  IndianRupee,
  PackageSearch,
  TrendingUp,
} from "lucide-react";
import { BillnivoLogo } from "@/components/ui/billnivo-logo";

const featureCards = [
  {
    icon: FileText,
    title: "Billing",
    description: "Create invoices, track payments",
  },
  {
    icon: PackageSearch,
    title: "Inventory",
    description: "Track stock, manage products",
  },
  {
    icon: BarChart3,
    title: "Reports",
    description: "Insights and reports for your business",
  },
];

export function AuthBrandPanel() {
  return (
    <section className="relative hidden overflow-hidden rounded-l-[28px] border-r border-slate-200 bg-white px-10 py-9 lg:flex lg:min-h-[650px] lg:flex-col dark:border-slate-800 dark:bg-[#081a29]">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_25%_45%,rgba(99,102,241,0.08),transparent_28%),radial-gradient(circle_at_70%_60%,rgba(59,130,246,0.06),transparent_24%)] dark:bg-[radial-gradient(circle_at_25%_45%,rgba(99,102,241,0.15),transparent_30%),radial-gradient(circle_at_70%_60%,rgba(56,189,248,0.07),transparent_26%)]" />

      <div className="relative z-10">
        <BillnivoLogo />
      </div>

      <div className="relative z-10 mt-14 max-w-[440px]">
        <h1 className="text-[31px] font-bold leading-[1.18] tracking-tight text-slate-950 dark:text-white">
          Billing made simple.
          <br />
          Business made <span className="text-indigo-600 dark:text-violet-400">smarter.</span>
        </h1>
        <p className="mt-4 max-w-[390px] text-[14px] leading-6 text-slate-500 dark:text-slate-400">
          Manage billing, inventory, customers, purchases and business reports from one place.
        </p>
      </div>

      <div className="relative z-10 mt-8 grid max-w-[490px] grid-cols-2 gap-3">
        <div className="col-span-2 rounded-2xl border border-indigo-100 bg-white/90 p-4 shadow-[0_18px_50px_-30px_rgba(79,70,229,.55)] dark:border-indigo-500/20 dark:bg-slate-900/70">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Sales Overview</p>
              <p className="mt-2 text-[10px] text-slate-400">Total Sales</p>
              <p className="mt-0.5 text-xl font-bold text-slate-950 dark:text-white">₹31,42,850</p>
              <p className="mt-1 text-[10px] font-medium text-emerald-500">↑ 16.7% vs last month</p>
            </div>
            <div className="rounded-xl bg-indigo-50 p-2 text-indigo-600 dark:bg-indigo-500/10 dark:text-indigo-300">
              <TrendingUp className="size-5" />
            </div>
          </div>
          <svg viewBox="0 0 320 88" className="mt-3 h-20 w-full" aria-hidden="true">
            <defs>
              <linearGradient id="loginChart" x1="0" x2="0" y1="0" y2="1">
                <stop offset="0" stopColor="currentColor" stopOpacity="0.2" />
                <stop offset="1" stopColor="currentColor" stopOpacity="0" />
              </linearGradient>
            </defs>
            <path d="M5 70 C30 55, 36 44, 57 53 S91 27, 112 39 S144 23, 166 34 S198 10, 216 31 S249 17, 267 26 S294 14, 315 20 L315 88 L5 88Z" fill="url(#loginChart)" className="text-indigo-500" />
            <path d="M5 70 C30 55, 36 44, 57 53 S91 27, 112 39 S144 23, 166 34 S198 10, 216 31 S249 17, 267 26 S294 14, 315 20" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" className="text-indigo-500" />
          </svg>
        </div>

        <div className="rounded-2xl border border-amber-100 bg-amber-50/70 p-4 dark:border-amber-400/15 dark:bg-amber-500/5">
          <div className="flex items-center gap-2 text-amber-600 dark:text-amber-400"><Boxes className="size-4" /><span className="text-[10px] font-semibold">Inventory</span></div>
          <p className="mt-3 text-lg font-bold text-slate-900 dark:text-white">1,082</p>
          <p className="text-[9px] text-slate-400">Low stock items</p>
        </div>

        <div className="rounded-2xl border border-sky-100 bg-sky-50/70 p-4 dark:border-sky-400/15 dark:bg-sky-500/5">
          <div className="flex items-center gap-2 text-sky-600 dark:text-sky-400"><IndianRupee className="size-4" /><span className="text-[10px] font-semibold">Stock Value</span></div>
          <p className="mt-3 text-lg font-bold text-slate-900 dark:text-white">₹8,45,000</p>
          <p className="text-[9px] text-slate-400">Total value</p>
        </div>
      </div>

      <div className="relative z-10 mt-auto grid grid-cols-3 gap-3 pt-8">
        {featureCards.map(({ icon: Icon, title, description }) => (
          <div key={title} className="rounded-xl border border-slate-200 bg-white/80 p-3 dark:border-slate-700 dark:bg-slate-900/50">
            <Icon className="size-4 text-indigo-600 dark:text-violet-400" />
            <p className="mt-2 text-[10px] font-semibold text-slate-900 dark:text-white">{title}</p>
            <p className="mt-1 text-[9px] leading-4 text-slate-400">{description}</p>
          </div>
        ))}
      </div>
    </section>
  );
}

```

### NEW FILE: `src/components/auth/password-input.tsx`

Reusable password field with show/hide behavior.

File: src/components/auth/password-input.tsx


```tsx
"use client";

import { Eye, EyeOff, LockKeyhole } from "lucide-react";
import { useState } from "react";

export function PasswordInput({
  value,
  onChange,
  error,
  placeholder = "Enter password",
  autoComplete = "current-password",
}: {
  value: string;
  onChange: (value: string) => void;
  error?: string;
  placeholder?: string;
  autoComplete?: string;
}) {
  const [visible, setVisible] = useState(false);

  return (
    <div>
      <div className="relative">
        <LockKeyhole className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
        <input
          type={visible ? "text" : "password"}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          autoComplete={autoComplete}
          placeholder={placeholder}
          className={`h-11 w-full rounded-lg border bg-white pl-10 pr-10 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:ring-2 focus:ring-indigo-500/20 dark:bg-slate-900 dark:text-white ${error ? "border-rose-400 focus:border-rose-500" : "border-slate-200 focus:border-indigo-500 dark:border-slate-700"}`}
        />
        <button
          type="button"
          onClick={() => setVisible((current) => !current)}
          className="absolute right-2.5 top-1/2 grid size-7 -translate-y-1/2 place-items-center rounded text-slate-400 hover:text-slate-700 dark:hover:text-white"
          aria-label={visible ? "Hide password" : "Show password"}
        >
          {visible ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
        </button>
      </div>
      {error && <p className="mt-1.5 text-[11px] text-rose-500">{error}</p>}
    </div>
  );
}

```

### NEW FILE: `src/components/auth/otp-input.tsx`

Six-digit OTP input used by the Supabase OTP verification flow.

File: src/components/auth/otp-input.tsx


```tsx
"use client";

import { useRef } from "react";

export function OtpInput({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const refs = useRef<Array<HTMLInputElement | null>>([]);
  const digits = Array.from({ length: 6 }, (_, index) => value[index] ?? "");

  const setDigit = (index: number, digit: string) => {
    const normalized = digit.replace(/\D/g, "").slice(-1);
    const next = [...digits];
    next[index] = normalized;
    onChange(next.join(""));
    if (normalized && index < 5) refs.current[index + 1]?.focus();
  };

  return (
    <div className="grid grid-cols-6 gap-2">
      {digits.map((digit, index) => (
        <input
          key={index}
          ref={(node) => { refs.current[index] = node; }}
          value={digit}
          onChange={(event) => setDigit(index, event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Backspace" && !digit && index > 0) refs.current[index - 1]?.focus();
          }}
          onPaste={(event) => {
            const pasted = event.clipboardData.getData("text").replace(/\D/g, "").slice(0, 6);
            if (pasted.length) {
              event.preventDefault();
              onChange(pasted);
              refs.current[Math.min(pasted.length, 6) - 1]?.focus();
            }
          }}
          inputMode="numeric"
          autoComplete={index === 0 ? "one-time-code" : "off"}
          maxLength={1}
          className="h-11 rounded-lg border border-slate-200 bg-white text-center text-sm font-semibold text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
          aria-label={`OTP digit ${index + 1}`}
        />
      ))}
    </div>
  );
}

```

### NEW FILE: `src/components/auth/forgot-password-dialog.tsx`

Forgot-password dialog using Supabase recovery email flow.

File: src/components/auth/forgot-password-dialog.tsx


```tsx
"use client";

import { Mail, X } from "lucide-react";
import { FormEvent, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { useBillnivo } from "@/providers/billnivo-provider";

export function ForgotPasswordDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { addToast } = useBillnivo();
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);

  if (!open) return null;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError("");
    const normalized = email.trim().toLowerCase();
    if (!normalized) {
      setError("Email is required.");
      return;
    }
    if (!/^\S+@\S+\.\S+$/.test(normalized)) {
      setError("Enter a valid email address.");
      return;
    }

    setSending(true);
    try {
      const supabase = createClient();
      const callback = `${window.location.origin}/auth/callback?next=/reset-password`;
      const { error: resetError } = await supabase.auth.resetPasswordForEmail(normalized, {
        redirectTo: callback,
      });
      if (resetError) throw resetError;
      addToast("Password reset instructions sent successfully.", "success");
    } catch (resetError) {
      console.error("Password reset request failed", resetError);
      addToast("Unable to send reset instructions. Please try again.", "error");
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-sm" role="dialog" aria-modal="true" aria-labelledby="forgot-title">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-700 dark:bg-[#102333]">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="forgot-title" className="text-lg font-semibold text-slate-950 dark:text-white">Forgot Password</h2>
            <p className="mt-1 text-xs leading-5 text-slate-500 dark:text-slate-400">Enter your email and we&apos;ll send password reset instructions.</p>
          </div>
          <button type="button" onClick={onClose} className="grid size-8 place-items-center rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800" aria-label="Close"><X className="size-4" /></button>
        </div>

        <form onSubmit={submit} className="mt-5 space-y-4">
          <div>
            <label className="mb-1.5 block text-[11px] font-medium text-slate-700 dark:text-slate-300">Email</label>
            <div className="relative">
              <Mail className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
              <input value={email} onChange={(event) => setEmail(event.target.value)} type="email" autoComplete="email" placeholder="you@example.com" className={`h-11 w-full rounded-lg border bg-white pl-10 pr-3 text-sm outline-none focus:ring-2 focus:ring-indigo-500/20 dark:bg-slate-900 dark:text-white ${error ? "border-rose-400" : "border-slate-200 focus:border-indigo-500 dark:border-slate-700"}`} />
            </div>
            {error && <p className="mt-1.5 text-[11px] text-rose-500">{error}</p>}
          </div>

          <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-[11px] leading-5 text-emerald-700 dark:border-emerald-500/20 dark:bg-emerald-500/10 dark:text-emerald-300">For privacy, Billnivo shows the same success message whether or not an account exists for that email.</div>

          <button type="submit" disabled={sending} className="h-11 w-full rounded-lg bg-gradient-to-r from-indigo-600 to-violet-600 text-sm font-semibold text-white shadow-sm transition hover:brightness-105 disabled:opacity-60">{sending ? "Sending..." : "Send reset link"}</button>
        </form>
      </div>
    </div>
  );
}

```

### NEW FILE: `src/components/auth/login-form.tsx`

Email/password and email/phone OTP login UI with validation and real Supabase Auth calls.

File: src/components/auth/login-form.tsx


```tsx
"use client";

import { Mail, Smartphone } from "lucide-react";
import { FormEvent, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { useBillnivo } from "@/providers/billnivo-provider";
import { PasswordInput } from "@/components/auth/password-input";
import { OtpInput } from "@/components/auth/otp-input";
import { ForgotPasswordDialog } from "@/components/auth/forgot-password-dialog";

const emailPattern = /^\S+@\S+\.\S+$/;
const phonePattern = /^\+?[1-9]\d{7,14}$/;

function normalizePhone(value: string) {
  const trimmed = value.trim();
  return trimmed.startsWith("+") ? `+${trimmed.slice(1).replace(/\D/g, "")}` : trimmed.replace(/\D/g, "");
}

function isPhone(value: string) {
  return phonePattern.test(normalizePhone(value));
}

function friendlyAuthError(message: string) {
  const lower = message.toLowerCase();
  if (lower.includes("invalid login credentials")) return "Invalid email or password.";
  if (lower.includes("email not confirmed")) return "Please verify your email before signing in.";
  if (lower.includes("token has expired") || lower.includes("otp_expired")) return "OTP expired. Please request a new code.";
  if (lower.includes("invalid") && lower.includes("otp")) return "Invalid OTP. Please enter the correct 6-digit code.";
  if (lower.includes("rate limit")) return "Too many attempts. Please wait a moment and try again.";
  return "Unable to sign in. Please try again.";
}

async function validateMembership() {
  const supabase = createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return { ok: false, message: "Unable to verify your account." };
  const { data: active, error } = await supabase
    .from("shop_users")
    .select("id")
    .eq("user_id", auth.user.id)
    .eq("is_active", true)
    .is("deleted_at", null)
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();
  if (error) return { ok: false, message: "Unable to verify your Billnivo account." };
  if (active) return { ok: true, message: "" };

  const { data: anyMembership } = await supabase
    .from("shop_users")
    .select("id,is_active")
    .eq("user_id", auth.user.id)
    .is("deleted_at", null)
    .limit(1)
    .maybeSingle();
  if (anyMembership && !anyMembership.is_active) return { ok: false, message: "Your account is inactive." };
  return { ok: false, message: "No Billnivo shop is assigned to this account." };
}

export function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const { addToast } = useBillnivo();
  const [mode, setMode] = useState<"password" | "otp">("password");
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [remember, setRemember] = useState(true);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [forgotOpen, setForgotOpen] = useState(false);
  const [otpSent, setOtpSent] = useState(false);
  const [otp, setOtp] = useState("");
  const [countdown, setCountdown] = useState(0);

  const nextPath = useMemo(() => {
    const next = params.get("next");
    return next && next.startsWith("/") && !next.startsWith("//") ? next : "/";
  }, [params]);

  useEffect(() => {
    const saved = localStorage.getItem("billnivo-login-identifier");
    if (saved) setIdentifier(saved);

    if (params.get("loggedOut") === "1") addToast("Logged out successfully.", "success");
    const reason = params.get("reason");
    if (reason === "inactive") setError("Your account is inactive.");
    if (reason === "membership") setError("No active Billnivo shop is assigned to this account.");
    if (params.get("authError") === "callback") setError("The authentication link is invalid or expired. Please try again.");
  }, [addToast, params]);

  useEffect(() => {
    if (countdown <= 0) return;
    const timer = window.setInterval(() => setCountdown((value) => Math.max(0, value - 1)), 1000);
    return () => window.clearInterval(timer);
  }, [countdown]);

  const finishLogin = async (successMessage: string) => {
    const membership = await validateMembership();
    if (!membership.ok) {
      await createClient().auth.signOut();
      setError(membership.message);
      return false;
    }
    if (remember) localStorage.setItem("billnivo-login-identifier", identifier.trim());
    else localStorage.removeItem("billnivo-login-identifier");
    addToast(successMessage, "success");
    router.replace(nextPath);
    router.refresh();
    return true;
  };

  const passwordLogin = async (event: FormEvent) => {
    event.preventDefault();
    setError("");
    const email = identifier.trim().toLowerCase();
    if (!email) return setError("Email is required.");
    if (!emailPattern.test(email)) {
      if (isPhone(identifier)) return setError("Use OTP Login to sign in with a mobile number.");
      return setError("Enter a valid email address.");
    }
    if (!password) return setError("Password is required.");

    setBusy(true);
    try {
      const { error: signInError } = await createClient().auth.signInWithPassword({ email, password });
      if (signInError) throw signInError;
      await finishLogin("Login successful. Welcome back!");
    } catch (signInError) {
      const message = signInError instanceof Error ? signInError.message : "";
      setError(friendlyAuthError(message));
    } finally {
      setBusy(false);
    }
  };

  const sendOtp = async () => {
    setError("");
    const value = identifier.trim();
    if (!value) return setError("Email or mobile number is required.");

    const supabase = createClient();
    setBusy(true);
    try {
      if (isPhone(value)) {
        const phone = normalizePhone(value);
        const { error: otpError } = await supabase.auth.signInWithOtp({ phone, options: { shouldCreateUser: false } });
        if (otpError) throw otpError;
      } else {
        const email = value.toLowerCase();
        if (!emailPattern.test(email)) return setError("Enter a valid email address or international mobile number.");
        const { error: otpError } = await supabase.auth.signInWithOtp({
          email,
          options: {
            shouldCreateUser: false,
            emailRedirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(nextPath)}`,
          },
        });
        if (otpError) throw otpError;
      }
      setOtpSent(true);
      setOtp("");
      setCountdown(30);
      addToast("OTP sent successfully.", "success");
    } catch (otpError) {
      const message = otpError instanceof Error ? otpError.message : "";
      setError(friendlyAuthError(message));
    } finally {
      setBusy(false);
    }
  };

  const verifyOtp = async () => {
    setError("");
    if (otp.length !== 6) return setError("Enter the 6-digit OTP.");
    const value = identifier.trim();
    setBusy(true);
    try {
      const supabase = createClient();
      const result = isPhone(value)
        ? await supabase.auth.verifyOtp({ phone: normalizePhone(value), token: otp, type: "sms" })
        : await supabase.auth.verifyOtp({ email: value.toLowerCase(), token: otp, type: "email" });
      if (result.error) throw result.error;
      await finishLogin("OTP verified successfully.");
    } catch (verifyError) {
      const message = verifyError instanceof Error ? verifyError.message : "";
      setError(friendlyAuthError(message) === "Unable to sign in. Please try again." ? "Invalid OTP. Please enter the correct 6-digit code." : friendlyAuthError(message));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <div className="w-full max-w-[430px] rounded-2xl border border-slate-200 bg-white p-6 shadow-[0_24px_70px_-38px_rgba(15,23,42,.4)] sm:p-7 dark:border-slate-700 dark:bg-[#102333]">
        <div className="grid grid-cols-2 border-b border-slate-200 dark:border-slate-700">
          <button type="button" onClick={() => { setMode("password"); setError(""); }} className={`relative pb-3 text-xs font-medium ${mode === "password" ? "text-slate-900 dark:text-white" : "text-slate-400"}`}>Password Login{mode === "password" && <span className="absolute inset-x-0 -bottom-px h-0.5 bg-indigo-600" />}</button>
          <button type="button" onClick={() => { setMode("otp"); setError(""); }} className={`relative pb-3 text-xs font-medium ${mode === "otp" ? "text-indigo-600 dark:text-violet-400" : "text-slate-400"}`}>OTP Login{mode === "otp" && <span className="absolute inset-x-0 -bottom-px h-0.5 bg-indigo-600" />}</button>
        </div>

        <div className="pt-6">
          <h2 className="text-2xl font-bold tracking-tight text-slate-950 dark:text-white">Welcome back</h2>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Sign in to continue to Billnivo</p>
        </div>

        {mode === "password" ? (
          <form onSubmit={passwordLogin} className="mt-6 space-y-4">
            <div>
              <label className="mb-1.5 block text-[11px] font-medium text-slate-700 dark:text-slate-300">Email or Mobile Number</label>
              <div className="relative"><Mail className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" /><input value={identifier} onChange={(event) => setIdentifier(event.target.value)} autoComplete="username" placeholder="Enter email or mobile number" className="h-11 w-full rounded-lg border border-slate-200 bg-white pl-10 pr-3 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-900 dark:text-white" /></div>
            </div>

            <div>
              <label className="mb-1.5 block text-[11px] font-medium text-slate-700 dark:text-slate-300">Password</label>
              <PasswordInput value={password} onChange={setPassword} />
            </div>

            <div className="flex items-center justify-between gap-3">
              <label className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400"><input type="checkbox" checked={remember} onChange={(event) => setRemember(event.target.checked)} className="size-3.5 rounded border-slate-300 accent-indigo-600" />Remember me</label>
              <button type="button" onClick={() => setForgotOpen(true)} className="text-[11px] font-medium text-indigo-600 hover:text-indigo-700 dark:text-violet-400">Forgot password?</button>
            </div>

            {error && <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2.5 text-[11px] leading-5 text-rose-600 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">{error}</div>}

            <button type="submit" disabled={busy} className="h-11 w-full rounded-lg bg-gradient-to-r from-indigo-600 to-violet-600 text-sm font-semibold text-white shadow-md shadow-indigo-500/15 transition hover:brightness-105 disabled:opacity-60">{busy ? "Signing in..." : "Sign In"}</button>

            <div className="flex items-center gap-3"><span className="h-px flex-1 bg-slate-200 dark:bg-slate-700" /><span className="text-[10px] text-slate-400">or</span><span className="h-px flex-1 bg-slate-200 dark:bg-slate-700" /></div>
            <button type="button" onClick={() => { setMode("otp"); setError(""); }} className="flex h-11 w-full items-center justify-center gap-2 rounded-lg border border-indigo-300 text-xs font-semibold text-indigo-600 hover:bg-indigo-50 dark:border-indigo-500/50 dark:text-violet-300 dark:hover:bg-indigo-500/10"><Smartphone className="size-4" />Sign in with OTP</button>
          </form>
        ) : (
          <div className="mt-6 space-y-4">
            <div>
              <label className="mb-1.5 block text-[11px] font-medium text-slate-700 dark:text-slate-300">Mobile Number or Email</label>
              <div className="relative"><Smartphone className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" /><input value={identifier} onChange={(event) => { setIdentifier(event.target.value); setOtpSent(false); setOtp(""); }} placeholder="+91 98765 43210 or you@example.com" className="h-11 w-full rounded-lg border border-slate-200 bg-white pl-10 pr-3 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-900 dark:text-white" /></div>
            </div>

            <button type="button" onClick={sendOtp} disabled={busy || (otpSent && countdown > 0)} className="h-11 w-full rounded-lg bg-gradient-to-r from-indigo-600 to-violet-600 text-sm font-semibold text-white disabled:opacity-60">{busy && !otpSent ? "Sending OTP..." : otpSent && countdown > 0 ? `Resend OTP in 00:${String(countdown).padStart(2, "0")}` : otpSent ? "Resend OTP" : "Send OTP"}</button>

            {otpSent && (
              <div className="space-y-3">
                <label className="block text-[11px] font-medium text-slate-700 dark:text-slate-300">Enter 6-digit OTP</label>
                <OtpInput value={otp} onChange={setOtp} />
                <button type="button" onClick={verifyOtp} disabled={busy || otp.length !== 6} className="h-11 w-full rounded-lg bg-gradient-to-r from-indigo-600 to-violet-600 text-sm font-semibold text-white disabled:opacity-60">{busy ? "Verifying..." : "Verify OTP"}</button>
              </div>
            )}

            {error && <div className="rounded-lg border border-rose-300 bg-rose-50 px-3 py-2.5 text-[11px] leading-5 text-rose-600 dark:border-rose-500/40 dark:bg-rose-500/10 dark:text-rose-300">{error}</div>}
          </div>
        )}

        <p className="mt-7 text-center text-[11px] text-slate-500 dark:text-slate-400">Don&apos;t have an account? <button type="button" onClick={() => addToast("Account creation is managed by your Billnivo administrator.", "info")} className="font-semibold text-indigo-600 dark:text-violet-400">Create account</button></p>
      </div>

      <ForgotPasswordDialog open={forgotOpen} onClose={() => setForgotOpen(false)} />
    </>
  );
}

```

### NEW FILE: `src/components/auth/auth-theme-toggle.tsx`

Login-page theme control reusing the project dark-class/localStorage theme behavior.

File: src/components/auth/auth-theme-toggle.tsx


```tsx
"use client";

import { Moon, Sun } from "lucide-react";
import { useEffect, useState } from "react";

export function AuthThemeToggle() {
  const [dark, setDark] = useState(false);

  useEffect(() => {
    const saved = localStorage.getItem("billnivo-theme");
    const preferred = window.matchMedia("(prefers-color-scheme: dark)").matches;
    const enabled = saved === "dark" || (!saved && preferred);
    document.documentElement.classList.toggle("dark", enabled);
    setDark(enabled);
  }, []);

  const toggle = () => {
    const next = !dark;
    setDark(next);
    document.documentElement.classList.toggle("dark", next);
    localStorage.setItem("billnivo-theme", next ? "dark" : "light");
  };

  return <button type="button" onClick={toggle} className="flex h-9 items-center gap-2 rounded-lg px-3 text-xs font-medium text-slate-500 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800" aria-label="Toggle theme">{dark ? <Moon className="size-4" /> : <Sun className="size-4 text-amber-500" />}<span>{dark ? "Dark" : "Light"}</span></button>;
}

```

### NEW FILE: `src/components/auth/reset-password-form.tsx`

Recovery-session password update form with confirmation and validation.

File: src/components/auth/reset-password-form.tsx


```tsx
"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { PasswordInput } from "@/components/auth/password-input";
import { createClient } from "@/lib/supabase/client";
import { useBillnivo } from "@/providers/billnivo-provider";

export function ResetPasswordForm() {
  const router = useRouter();
  const { addToast } = useBillnivo();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError("");
    if (password.length < 8) return setError("Password must be at least 8 characters.");
    if (password !== confirm) return setError("Passwords do not match.");
    setBusy(true);
    try {
      const { error: updateError } = await createClient().auth.updateUser({ password });
      if (updateError) throw updateError;
      addToast("Password updated successfully.", "success");
      await createClient().auth.signOut();
      router.replace("/login");
      router.refresh();
    } catch (updateError) {
      console.error("Password update failed", updateError);
      setError("Unable to update password. Request a new reset link and try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="mt-6 space-y-4">
      <div><label className="mb-1.5 block text-[11px] font-medium text-slate-700 dark:text-slate-300">New Password</label><PasswordInput value={password} onChange={setPassword} placeholder="Enter new password" autoComplete="new-password" /></div>
      <div><label className="mb-1.5 block text-[11px] font-medium text-slate-700 dark:text-slate-300">Confirm Password</label><PasswordInput value={confirm} onChange={setConfirm} placeholder="Confirm new password" autoComplete="new-password" /></div>
      {error && <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-[11px] text-rose-600 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">{error}</div>}
      <button type="submit" disabled={busy} className="h-11 w-full rounded-lg bg-gradient-to-r from-indigo-600 to-violet-600 text-sm font-semibold text-white disabled:opacity-60">{busy ? "Updating..." : "Update password"}</button>
    </form>
  );
}

```

### NEW FILE: `src/app/login/page.tsx`

Public login route that redirects already-authenticated active Billnivo users to the dashboard.

File: src/app/login/page.tsx


```tsx
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { AuthBrandPanel } from "@/components/auth/auth-brand-panel";
import { LoginForm } from "@/components/auth/login-form";
import { AuthThemeToggle } from "@/components/auth/auth-theme-toggle";
import { BillnivoLogo } from "@/components/ui/billnivo-logo";
import { getOptionalAuthIdentity } from "@/services/auth/user-context";

export const metadata = {
  title: "Login — Billnivo",
  description: "Sign in securely to Billnivo.",
};

export default async function LoginPage() {
  const identity = await getOptionalAuthIdentity();
  if (identity) redirect("/");

  return (
    <div className="min-h-screen bg-[#f7f8fc] px-4 py-5 text-slate-900 dark:bg-[#061521] dark:text-white sm:px-6 lg:flex lg:items-center lg:justify-center lg:py-8">
      <div className="mx-auto w-full max-w-[1260px] overflow-hidden rounded-[28px] border border-slate-200 bg-white shadow-[0_28px_100px_-45px_rgba(15,23,42,.35)] dark:border-slate-700 dark:bg-[#081a29]">
        <div className="grid lg:grid-cols-[1.05fr_.95fr]">
          <AuthBrandPanel />
          <section className="relative flex min-h-[650px] flex-col bg-white px-4 py-5 sm:px-8 lg:px-12 dark:bg-[#081a29]">
            <div className="flex items-center justify-between lg:justify-end">
              <BillnivoLogo className="lg:hidden" />
              <AuthThemeToggle />
            </div>
            <div className="mx-auto w-full max-w-[430px] pt-7 lg:hidden">
              <div className="grid grid-cols-3 gap-2 rounded-2xl border border-slate-200 bg-slate-50 p-2 dark:border-slate-700 dark:bg-slate-900/50">
                <div className="rounded-xl bg-white p-2.5 shadow-sm dark:bg-slate-900"><p className="text-[9px] text-slate-400">Sales</p><p className="mt-1 text-xs font-bold text-slate-900 dark:text-white">₹31.4L</p></div>
                <div className="rounded-xl bg-white p-2.5 shadow-sm dark:bg-slate-900"><p className="text-[9px] text-slate-400">Inventory</p><p className="mt-1 text-xs font-bold text-slate-900 dark:text-white">1,082</p></div>
                <div className="rounded-xl bg-white p-2.5 shadow-sm dark:bg-slate-900"><p className="text-[9px] text-slate-400">Stock</p><p className="mt-1 text-xs font-bold text-slate-900 dark:text-white">₹8.45L</p></div>
              </div>
            </div>
            <div className="mx-auto flex w-full flex-1 items-center justify-center py-6 sm:py-10">
              <Suspense fallback={<div className="h-[520px] w-full max-w-[430px] animate-pulse rounded-2xl border border-slate-200 bg-white/70 dark:border-slate-700 dark:bg-slate-900/50" />}><LoginForm /></Suspense>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}

```

### NEW FILE: `src/app/reset-password/page.tsx`

Password recovery page rendered outside the protected Billnivo application shell.

File: src/app/reset-password/page.tsx


```tsx
import { redirect } from "next/navigation";
import { AuthThemeToggle } from "@/components/auth/auth-theme-toggle";
import { ResetPasswordForm } from "@/components/auth/reset-password-form";
import { BillnivoLogo } from "@/components/ui/billnivo-logo";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Reset Password — Billnivo" };

export default async function ResetPasswordPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login?authError=callback");

  return (
    <div className="min-h-screen bg-[#f7f8fc] p-4 dark:bg-[#061521] sm:p-6">
      <div className="mx-auto flex max-w-5xl items-center justify-between"><BillnivoLogo /><AuthThemeToggle /></div>
      <div className="mx-auto mt-12 w-full max-w-md rounded-2xl border border-slate-200 bg-white p-7 shadow-xl dark:border-slate-700 dark:bg-[#102333]">
        <h1 className="text-2xl font-bold text-slate-950 dark:text-white">Set a new password</h1>
        <p className="mt-2 text-xs leading-5 text-slate-500 dark:text-slate-400">Choose a strong password for your Billnivo account.</p>
        <ResetPasswordForm />
      </div>
    </div>
  );
}

```

### NEW FILE: `src/app/auth/callback/route.ts`

Supabase PKCE auth callback for recovery and email-auth flows.

File: src/app/auth/callback/route.ts


```ts
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

function safeNext(value: string | null) {
  if (!value || !value.startsWith("/") || value.startsWith("//")) return "/";
  return value;
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const next = safeNext(url.searchParams.get("next"));

  if (!code) {
    return NextResponse.redirect(new URL("/login?authError=callback", url.origin));
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.exchangeCodeForSession(code);

  if (error) {
    console.error("Supabase auth callback failed", error);
    return NextResponse.redirect(new URL("/login?authError=callback", url.origin));
  }

  return NextResponse.redirect(new URL(next, url.origin));
}

```

### UPDATE FILE: `src/app/layout.tsx`

Root layout update that provides authenticated identity without replacing existing application UI.

File: src/app/layout.tsx


```tsx
import type { Metadata } from "next";
import "./globals.css";
import { AppShell } from "@/components/layout/app-shell";
import { AuthProvider } from "@/components/auth/auth-provider";
import { BillnivoProvider } from "@/providers/billnivo-provider";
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
            <AppShell>{children}</AppShell>
          </AuthProvider>
        </BillnivoProvider>
      </body>
    </html>
  );
}

```

### UPDATE FILE: `src/components/layout/app-shell.tsx`

Application shell update that excludes Sidebar/Header from public auth routes.

File: src/components/layout/app-shell.tsx


```tsx
"use client";

import { ReactNode, useState } from "react";
import { usePathname } from "next/navigation";
import { Header } from "@/components/layout/header";
import { Sidebar } from "@/components/layout/sidebar";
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
    <div className="min-h-screen bg-[#f8fafc] text-slate-900 dark:bg-[#081722] dark:text-slate-100">
      <Sidebar mobileOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />
      <Header onOpenSidebar={() => setSidebarOpen(true)} />
      <main className="min-h-screen pt-14 lg:pl-[142px]">{children}</main>
      <ToastViewport />
    </div>
  );
}

```

### UPDATE FILE: `src/components/layout/header.tsx`

Header update that shows the real authenticated user/shop context and working logout.

File: src/components/layout/header.tsx


```tsx
"use client";

import { Bell, ChevronDown, LogOut, Menu, Moon, Search, Store, Sun, UserRound } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useAuthIdentity } from "@/components/auth/auth-provider";
import { logoutAction } from "@/services/auth/actions";
import { initials } from "@/lib/utils";

function roleLabel(role?: string) {
  if (!role) return "";
  if (role === "inventory") return "Inventory Staff";
  return role.charAt(0).toUpperCase() + role.slice(1);
}

export function Header({ onOpenSidebar }: { onOpenSidebar: () => void }) {
  const identity = useAuthIdentity();
  const [dark, setDark] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const saved = localStorage.getItem("billnivo-theme");
    const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
    const enabled = saved === "dark" || (!saved && prefersDark);
    document.documentElement.classList.toggle("dark", enabled);
    setDark(enabled);
  }, []);

  useEffect(() => {
    const close = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) setMenuOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  const toggleTheme = () => {
    const next = !dark;
    setDark(next);
    document.documentElement.classList.toggle("dark", next);
    localStorage.setItem("billnivo-theme", next ? "dark" : "light");
  };

  const name = identity?.fullName ?? "Account";
  const branch = identity?.branchName ?? "Branch";
  const role = roleLabel(identity?.role);

  return (
    <header className="fixed left-0 right-0 top-0 z-30 flex h-14 items-center border-b border-slate-200 bg-white/95 px-4 backdrop-blur dark:border-slate-800 dark:bg-[#071521]/95 lg:left-[142px]">
      <button type="button" onClick={onOpenSidebar} className="mr-3 grid size-9 place-items-center rounded-md border border-slate-200 lg:hidden dark:border-slate-700" aria-label="Open navigation"><Menu className="size-4" /></button>
      <div className="relative hidden w-[330px] sm:block"><Search className="absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-slate-400" /><input placeholder="Search transactions, products, customers..." className="h-8 w-full rounded-md border border-slate-200 bg-slate-50 pl-9 pr-16 text-[11px] outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white" /><span className="absolute right-2 top-1/2 -translate-y-1/2 rounded bg-white px-1.5 py-0.5 text-[8px] text-slate-400 shadow-sm dark:bg-slate-800">Ctrl + K</span></div>
      <div className="ml-auto flex items-center gap-2">
        <div className="hidden h-8 items-center gap-2 rounded-md border border-slate-200 px-3 text-[10px] text-slate-600 md:flex dark:border-slate-700 dark:text-slate-300"><Store className="size-3.5" />{branch}<ChevronDown className="size-3" /></div>
        <button type="button" className="relative grid size-8 place-items-center rounded-md hover:bg-slate-100 dark:hover:bg-slate-800" aria-label="Notifications"><Bell className="size-4" /></button>
        <button type="button" onClick={toggleTheme} className="grid size-8 place-items-center rounded-md border border-slate-200 dark:border-slate-700" aria-label="Toggle theme">{dark ? <Sun className="size-4 text-amber-400" /> : <Moon className="size-4 text-slate-600" />}</button>
        <div ref={menuRef} className="relative border-l border-slate-200 pl-2 dark:border-slate-800">
          <button type="button" onClick={() => setMenuOpen((current) => !current)} className="flex items-center gap-2 rounded-lg px-1.5 py-1 hover:bg-slate-100 dark:hover:bg-slate-800" aria-expanded={menuOpen}>
            <div className="grid size-8 place-items-center rounded-full bg-slate-200 text-[10px] font-bold text-slate-700 dark:bg-slate-700 dark:text-white">{initials(name)}</div>
            <div className="hidden text-left sm:block"><p className="text-[10px] font-semibold text-slate-800 dark:text-slate-100">{name}</p><p className="text-[9px] text-slate-400">{role}</p></div>
            <ChevronDown className="hidden size-3 sm:block" />
          </button>
          {menuOpen && (
            <div className="absolute right-0 top-[calc(100%+8px)] w-56 rounded-xl border border-slate-200 bg-white p-2 shadow-xl dark:border-slate-700 dark:bg-slate-900">
              <div className="border-b border-slate-100 px-3 py-2 dark:border-slate-800"><p className="truncate text-xs font-semibold text-slate-900 dark:text-white">{name}</p><p className="mt-0.5 truncate text-[10px] text-slate-400">{identity?.email ?? identity?.shopName ?? "Billnivo"}</p></div>
              <a href="/settings/shop-users" className="mt-1 flex h-9 items-center gap-2 rounded-lg px-3 text-xs text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"><UserRound className="size-4" />Profile & users</a>
              <form action={logoutAction}>
                <button type="submit" className="flex h-9 w-full items-center gap-2 rounded-lg px-3 text-left text-xs font-medium text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-500/10"><LogOut className="size-4" />Sign out</button>
              </form>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}

```

### UPDATE FILE: `src/lib/supabase/proxy.ts`

Session refresh and server-side route protection for the existing Billnivo modules.

File: src/lib/supabase/proxy.ts


```ts
import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

const PUBLIC_PREFIXES = ["/invoice-share/", "/auth/"];
const PUBLIC_EXACT = new Set(["/login", "/reset-password"]);

function isPublicPath(pathname: string) {
  return PUBLIC_EXACT.has(pathname) || PUBLIC_PREFIXES.some((prefix) => pathname.startsWith(prefix));
}

function loginRedirect(request: NextRequest, reason?: "inactive" | "membership") {
  const url = request.nextUrl.clone();
  url.pathname = "/login";
  url.search = "";
  const next = `${request.nextUrl.pathname}${request.nextUrl.search}`;
  if (next !== "/") url.searchParams.set("next", next);
  if (reason) url.searchParams.set("reason", reason);
  return url;
}

export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        },
      },
    },
  );

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const pathname = request.nextUrl.pathname;
  const publicPath = isPublicPath(pathname);

  if (!user) {
    if (publicPath) return response;
    return NextResponse.redirect(loginRedirect(request));
  }

  if (pathname.startsWith("/auth/") || pathname === "/reset-password" || pathname.startsWith("/invoice-share/")) {
    return response;
  }

  const { data: activeMembership, error } = await supabase
    .from("shop_users")
    .select("id")
    .eq("user_id", user.id)
    .eq("is_active", true)
    .is("deleted_at", null)
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();

  if (error) {
    console.error("Unable to validate Billnivo membership in proxy", error);
    if (publicPath) return response;
    return NextResponse.redirect(loginRedirect(request, "membership"));
  }

  if (!activeMembership) {
    const { data: anyMembership } = await supabase
      .from("shop_users")
      .select("id,is_active")
      .eq("user_id", user.id)
      .is("deleted_at", null)
      .limit(1)
      .maybeSingle();
    const reason = anyMembership && !anyMembership.is_active ? "inactive" : "membership";
    if (publicPath) return response;
    return NextResponse.redirect(loginRedirect(request, reason));
  }

  if (pathname === "/login") {
    const url = request.nextUrl.clone();
    url.pathname = "/";
    url.search = "";
    return NextResponse.redirect(url);
  }

  return response;
}

```


## Route protection behavior

All application routes are protected by default in the existing Next.js `proxy` layer. Public exceptions are `/login`, `/reset-password`, `/auth/*`, and the existing token-protected `/invoice-share/*` customer routes. Unauthenticated requests are redirected before protected page rendering, and authenticated users must also have at least one active, non-deleted `shop_users` membership.


## Validation / verification

The new auth files were passed through the TypeScript parser. The uploaded project still has pre-existing parse errors in unrelated files (`src/app/suppliers/9.ts`, `src/components/purchases/purchase-table.tsx`, and `src/services/inventory/queries.ts`), so a clean whole-project `tsc` cannot complete until those existing files are repaired. No parse diagnostics were emitted for the new authentication files.

## 11. Supabase SELECT / session logic

Authentication begins with `supabase.auth.getUser()` on the server. The resolved Auth user ID is used to query an active, non-deleted `shop_users` row and related `shops`/`branches` names. Protected application content is rendered only when that active membership exists. This provides one reusable authenticated identity containing user, role, shop and branch information.

## 12. Sign-in logic

Password login uses Supabase `signInWithPassword` for email/password. The implementation does not invent unsupported mobile-password authentication. OTP login detects email versus phone and uses the appropriate Supabase OTP method. After successful authentication, the app verifies active Billnivo membership before allowing access to internal modules.

## 13. Password UPDATE logic

The recovery flow uses Supabase password-recovery email plus the PKCE callback route. Once Supabase establishes the recovery session, the reset form validates the new password and confirmation, then calls `supabase.auth.updateUser({ password })`. No password is stored in Billnivo tables.

## 14. Logout / session invalidation logic

Logout runs on the server through Supabase `signOut()`, then redirects to `/login`. Session refresh and route enforcement happen in the existing proxy path so protected module content is not intentionally rendered as a public page first.

## 15. OTP, reset and route behavior

OTP supports send, six-digit verification, invalid-code errors, resend countdown and duplicate-submit protection. Forgot password does not expose raw Supabase errors. `/login` and `/reset-password` use the authentication layout behavior, while internal Billnivo routes keep the existing Sidebar/Header shell.

## 16. Authentication and shop_id isolation

`shop_id`, `branch_id` and role are resolved only from the authenticated user's active `shop_users` record. They are not trusted from localStorage, query strings or form fields. Existing modules can consume the reusable authenticated identity instead of repeatedly guessing tenant context.

## 17. Required RLS policies

### DATABASE CHANGES REQUIRED

No new database migration is required by this authentication UI itself, assuming the existing Billnivo RLS policies already enforce tenant isolation. Existing business-table RLS remains the final security boundary. `shop_users` must permit the authenticated user to read the membership data necessary to resolve their active shop/branch/role. If that policy is missing in your database, add it using your existing RLS convention rather than introducing a second tenant model.

## 18. Run/test the authentication module

1. Copy/update the files above in the existing Billnivo project.
2. Keep the existing Supabase URL and publishable key in the environment.
3. Ensure Supabase Email/Password auth is enabled.
4. Enable/configure Phone auth only if you want phone OTP.
5. For six-digit email OTP, configure the Supabase email template to deliver the token.
6. Start the existing project with `npm run dev`.
7. Open `/login` while signed out.
8. Test password login with a real active `shop_users` account.
9. Test OTP send/verify and resend states.
10. Test forgot-password → callback → reset-password.
11. Open each existing Billnivo module while signed out and confirm redirect to `/login`.
12. Sign out from the existing header and confirm the session is cleared.

## 19. Authentication testing checklist

- [ ] `/login` renders without the internal Sidebar/Header.
- [ ] Light theme matches Billnivo styling.
- [ ] Dark theme matches Billnivo styling.
- [ ] Mobile layout has no horizontal overflow.
- [ ] Email/password login succeeds with real Supabase credentials.
- [ ] Invalid credentials show a friendly error.
- [ ] Missing email/password validation works.
- [ ] Password show/hide works.
- [ ] OTP send uses real Supabase Auth.
- [ ] Six-digit OTP verification works.
- [ ] Invalid/expired OTP is handled.
- [ ] OTP resend countdown works.
- [ ] Forgot-password recovery email works.
- [ ] Recovery callback establishes the reset session.
- [ ] New password validation works.
- [ ] Password update succeeds.
- [ ] Authenticated user is redirected away from `/login`.
- [ ] Unauthenticated protected routes redirect to `/login`.
- [ ] No protected content is intentionally exposed as a public route.
- [ ] Missing `shop_users` membership blocks internal access.
- [ ] Inactive `shop_users` membership blocks internal access.
- [ ] Header shows real authenticated user/shop information.
- [ ] Logout signs out from Supabase and redirects to `/login`.
- [ ] No service-role key is present in client code.
- [ ] No hardcoded user/shop IDs exist.
- [ ] No fake authentication state or mock login is used.

## Final verification

The authentication module reuses the existing Billnivo structure, Supabase clients, application shell, theme and UI conventions. It adds real Supabase password/OTP/recovery flows, secure server-resolved `shop_users` context, protected-route enforcement and logout without replacing the existing business modules or inventing a parallel authentication system.
