# Billnivo — Shop Management — Full Implementation

## 1. Existing project studied
This implementation is designed for the uploaded Billnivo Next.js App Router project. It reuses the existing Supabase server client, Billnivo provider/toast viewport, shared UI primitives, AppShell, sidebar/header shell, Tailwind styling, authentication membership model, and existing `shop_users` / `shop_user_permissions` architecture.

## 2. UI coverage
The module follows the supplied Shop Management reference: responsive shop list, KPI cards, search and filters, Add/Edit drawer, detail view, status badges, actions menu, confirmation dialogs, light/dark styling, mobile-safe tables, loading state, empty state, success/error toasts and logo upload.

## 3. Functional coverage
- Real Supabase `public.shops` list/detail/insert/update/status operations.
- Database-side pagination using Supabase `.range()` with exact count.
- Search across name, owner, mobile, email and GST number.
- Business type, status and city filters plus server-side sorting.
- Shop logo upload to the existing `shop-assets` storage bucket.
- `active`, `inactive`, `suspended` only; no additional shop status is introduced.
- Server-side authorization for `shops` permission using `enabled`, `can_view`, `can_create`, `can_update`, `can_delete`.
- Owner/Admin receive full Shop Management access; other roles use explicit permission flags.
- Existing user permission UI/RPCs are upgraded to persist granular CRUD access without breaking old boolean permission payloads.
- No service-role key is used by Shop Management.

## 4. Required npm packages
No additional package is required. The module uses packages already present in the uploaded project (`next`, `react`, `lucide-react`, `@supabase/ssr`, `@supabase/supabase-js`).

## 5. Database migration
Run the included `supabase/migrations/20260813_shop_management.sql` after the existing Shop/User migration.

## 6. Files to create / update
```text
src/app/shops/[id]/edit/page.tsx
src/app/shops/[id]/page.tsx
src/app/shops/add/page.tsx
src/app/shops/error.tsx
src/app/shops/loading.tsx
src/app/shops/page.tsx
src/components/layout/sidebar.tsx
src/components/shop-users/permission-grid.tsx
src/components/shops/shop-filters.tsx
src/components/shops/shop-form.tsx
src/components/shops/shop-pagination.tsx
src/components/shops/shop-status-dialog.tsx
src/components/shops/shop-table.tsx
src/components/shops/shop-ui.tsx
src/services/shop-users/mutations.ts
src/services/shop-users/queries.ts
src/services/shops/auth.ts
src/services/shops/mutations.ts
src/services/shops/queries.ts
src/types/shop-users.ts
src/types/shop.ts
src/validations/shop-users.ts
src/validations/shop.ts
supabase/migrations/20260813_shop_management.sql
```

## 7. Complete code file-by-file

File: src/app/shops/[id]/edit/page.tsx

```tsx
import { notFound } from "next/navigation";
import { ShopForm } from "@/components/shops/shop-form";
import { assertShopScope, requireShopPermission } from "@/services/shops/auth";
import { getShopById } from "@/services/shops/queries";

export default async function EditShopPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const context = await requireShopPermission("update");
  assertShopScope(context, id);
  const shop = await getShopById(id);
  if (!shop) notFound();
  return <ShopForm shop={shop} />;
}
```

File: src/app/shops/[id]/page.tsx

```tsx
import { ArrowLeft, Building2, CalendarDays, MapPin, Pencil, UsersRound } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ShopStatusBadge } from "@/components/shops/shop-ui";
import { Card } from "@/components/ui/primitives";
import { assertShopScope, requireShopPermission } from "@/services/shops/auth";
import { getShopById } from "@/services/shops/queries";

function value(input: string | null | undefined) { return input?.trim() || "—"; }

export default async function ShopDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const context = await requireShopPermission("view");
  assertShopScope(context, id);
  const shop = await getShopById(id);
  if (!shop) notFound();

  return (
    <div className="p-4 md:p-5 xl:p-6"><div className="mx-auto max-w-[1200px] space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"><div><Link href="/shops" className="inline-flex items-center gap-1 text-[10px] text-slate-400 hover:text-indigo-600"><ArrowLeft className="size-3" />Back to Shops</Link><div className="mt-2 flex items-center gap-2"><h1 className="text-xl font-semibold">{shop.name}</h1><ShopStatusBadge status={shop.status} /></div><p className="mt-1 text-[11px] text-slate-400">{shop.businessType || "Business profile"}</p></div><div className="flex flex-wrap gap-2">{context.permissions.canUpdate && <Link href={`/shops/${shop.id}/edit`} className="inline-flex h-9 items-center gap-2 rounded-md bg-gradient-to-r from-indigo-600 to-violet-600 px-4 text-xs font-medium text-white"><Pencil className="size-3.5" />Edit Shop</Link>}<Link href={`/branches?shop_id=${shop.id}`} className="inline-flex h-9 items-center gap-2 rounded-md border border-slate-200 bg-white px-4 text-xs font-medium dark:border-slate-700 dark:bg-slate-900"><Building2 className="size-3.5" />Manage Branches</Link><Link href={`/settings/shop-users?shop_id=${shop.id}`} className="inline-flex h-9 items-center gap-2 rounded-md border border-slate-200 bg-white px-4 text-xs font-medium dark:border-slate-700 dark:bg-slate-900"><UsersRound className="size-3.5" />Manage Users</Link></div></div>
      <Card className="p-5"><div className="grid gap-5 lg:grid-cols-[110px_1fr]"><div className="grid size-24 place-items-center overflow-hidden rounded-2xl bg-indigo-50 text-indigo-600 dark:bg-indigo-500/10">{shop.logoUrl ? <img src={shop.logoUrl} alt={`${shop.name} logo`} className="size-full object-cover" /> : <Building2 className="size-10" />}</div><div className="grid gap-x-6 gap-y-4 sm:grid-cols-2 lg:grid-cols-4">{[["Owner Name",shop.ownerName],["Business Type",shop.businessType],["Mobile Number",shop.mobile],["Email Address",shop.email],["GST Number",shop.gstNumber],["Tax Number",shop.taxNumber],["Currency",shop.currency],["Invoice Prefix",shop.invoicePrefix]].map(([label,val]) => <div key={label}><p className="text-[9px] text-slate-400">{label}</p><p className="mt-1 text-[11px] font-medium">{value(val)}</p></div>)}</div></div></Card>
      <div className="grid gap-4 lg:grid-cols-2"><Card className="p-5"><h2 className="flex items-center gap-2 text-xs font-semibold"><MapPin className="size-4 text-indigo-500" />Address Information</h2><dl className="mt-4 grid grid-cols-[100px_1fr] gap-x-4 gap-y-2 text-[11px]"><dt className="text-slate-400">Address</dt><dd>{value(shop.address)}</dd><dt className="text-slate-400">City</dt><dd>{value(shop.city)}</dd><dt className="text-slate-400">State</dt><dd>{value(shop.state)}</dd><dt className="text-slate-400">Country</dt><dd>{value(shop.country)}</dd><dt className="text-slate-400">Postal Code</dt><dd>{value(shop.postalCode)}</dd></dl></Card><Card className="p-5"><h2 className="flex items-center gap-2 text-xs font-semibold"><CalendarDays className="size-4 text-indigo-500" />Billing Settings</h2><dl className="mt-4 grid grid-cols-[130px_1fr] gap-x-4 gap-y-2 text-[11px]"><dt className="text-slate-400">Currency</dt><dd>{value(shop.currency)}</dd><dt className="text-slate-400">Financial Year Start</dt><dd>{value(shop.financialYearStart)}</dd><dt className="text-slate-400">Invoice Prefix</dt><dd>{value(shop.invoicePrefix)}</dd><dt className="text-slate-400">Timezone</dt><dd>{value(shop.timezone)}</dd></dl></Card></div>
      <Card className="grid gap-4 p-5 sm:grid-cols-2"><div><p className="text-[9px] text-slate-400">Created On</p><p className="mt-1 text-[11px] font-medium">{new Date(shop.createdAt).toLocaleString("en-IN")}</p></div><div><p className="text-[9px] text-slate-400">Last Updated</p><p className="mt-1 text-[11px] font-medium">{new Date(shop.updatedAt).toLocaleString("en-IN")}</p></div></Card>
    </div></div>
  );
}
```

File: src/app/shops/add/page.tsx

```tsx
import { ShopForm } from "@/components/shops/shop-form";
import { requireShopPermission } from "@/services/shops/auth";

export default async function AddShopPage() {
  await requireShopPermission("create");
  return <ShopForm />;
}
```

File: src/app/shops/error.tsx

```tsx
"use client";

import { AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/primitives";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return <div className="grid min-h-[70vh] place-items-center p-6"><div className="max-w-md rounded-xl border border-rose-200 bg-white p-6 text-center shadow-sm dark:border-rose-500/30 dark:bg-slate-900"><AlertCircle className="mx-auto size-8 text-rose-500" /><h2 className="mt-3 text-sm font-semibold">Unable to load Shop Management</h2><p className="mt-2 text-xs text-slate-500">Something went wrong while loading shop data. Please try again.</p><Button className="mt-4" onClick={reset}>Retry</Button></div></div>;
}
```

File: src/app/shops/loading.tsx

```tsx
import { Skeleton } from "@/components/ui/primitives";

export default function Loading() {
  return <div className="p-5"><div className="mx-auto max-w-[1500px] space-y-4"><div className="flex justify-between"><div><Skeleton className="h-6 w-44" /><Skeleton className="mt-2 h-3 w-64" /></div><Skeleton className="h-9 w-28" /></div><div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="h-24" />)}</div><Skeleton className="h-14" /><Skeleton className="h-[420px]" /></div></div>;
}
```

File: src/app/shops/page.tsx

```tsx
import { Plus } from "lucide-react";
import Link from "next/link";
import { ShopFilters } from "@/components/shops/shop-filters";
import { ShopPagination } from "@/components/shops/shop-pagination";
import { ShopStatsCards } from "@/components/shops/shop-ui";
import { ShopTable } from "@/components/shops/shop-table";
import { requireShopPermission } from "@/services/shops/auth";
import { getShopFilterOptions, getShopList, getShopStats } from "@/services/shops/queries";
import type { ShopStatus } from "@/types/shop";

interface PageProps { searchParams: Promise<Record<string, string | string[] | undefined>>; }
function one(value: string | string[] | undefined) { return Array.isArray(value) ? value[0] : value; }

export default async function ShopsPage({ searchParams }: PageProps) {
  const params = await searchParams;
  const context = await requireShopPermission("view");
  const page = Math.max(Number(one(params.page) ?? 1) || 1, 1);
  const pageSize = Math.min(Math.max(Number(one(params.pageSize) ?? 10) || 10, 5), 50);
  const [result, stats, options] = await Promise.all([
    getShopList({
      page,
      pageSize,
      query: one(params.q) ?? "",
      businessType: one(params.businessType) ?? "all",
      status: (one(params.status) ?? "all") as ShopStatus | "all",
      city: one(params.city) ?? "all",
      sort: (one(params.sort) ?? "created_desc") as "created_desc" | "created_asc" | "name_asc" | "name_desc" | "city_asc",
    }),
    getShopStats(),
    getShopFilterOptions(),
  ]);

  return (
    <div className="p-4 md:p-5 xl:p-6">
      <div className="mx-auto max-w-[1500px] space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between"><div><h1 className="text-xl font-semibold tracking-tight">Shop Management</h1><p className="mt-1 text-[11px] text-slate-400">Manage your business profiles and shop settings.</p></div>{context.permissions.canCreate && <Link href="/shops/add" className="inline-flex h-9 items-center justify-center gap-2 rounded-md bg-gradient-to-r from-indigo-600 to-violet-600 px-4 text-xs font-medium text-white shadow-sm"><Plus className="size-3.5" />Add Shop</Link>}</div>
        <ShopStatsCards stats={stats} />
        <ShopFilters options={options} />
        <section className="overflow-visible rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900/70"><ShopTable shops={result.rows} permissions={context.permissions} /><ShopPagination page={result.page} totalPages={result.totalPages} total={result.total} pageSize={result.pageSize} /></section>
      </div>
    </div>
  );
}
```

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
  Store,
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
  { label: "Shops", icon: Store, href: "/shops" },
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

File: src/components/shop-users/permission-grid.tsx

```tsx
"use client";

import { Boxes, Building2, ChartNoAxesCombined, FileBarChart2, LayoutDashboard, Monitor, PackageOpen, ReceiptIndianRupee, Settings, ShoppingCart, UsersRound } from "lucide-react";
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
  shops: Building2,
};

const features: Array<{ key: "canView" | "canCreate" | "canUpdate" | "canDelete"; label: string }> = [
  { key: "canView", label: "View" },
  { key: "canCreate", label: "Create" },
  { key: "canUpdate", label: "Update" },
  { key: "canDelete", label: "Delete" },
];

export function PermissionGrid({ value, onChange, disabled = false }: { value: PermissionValue[]; onChange: (value: PermissionValue[]) => void; disabled?: boolean }) {
  const current = new Map(value.map((item) => [item.key, item]));
  const all = PERMISSION_OPTIONS.every((item) => current.get(item.key)?.enabled);

  function setModule(key: PermissionKey, enabled: boolean) {
    onChange(PERMISSION_OPTIONS.map((option) => {
      const old = current.get(option.key) ?? { key: option.key, enabled: false, canView: false, canCreate: false, canUpdate: false, canDelete: false };
      if (option.key !== key) return old;
      return { ...old, enabled, canView: enabled, canCreate: enabled, canUpdate: enabled, canDelete: enabled };
    }));
  }

  function setFeature(key: PermissionKey, feature: "canView" | "canCreate" | "canUpdate" | "canDelete", checked: boolean) {
    onChange(PERMISSION_OPTIONS.map((option) => {
      const old = current.get(option.key) ?? { key: option.key, enabled: false, canView: false, canCreate: false, canUpdate: false, canDelete: false };
      if (option.key !== key) return old;
      const next = { ...old, [feature]: checked };
      if (feature !== "canView" && checked) next.canView = true;
      next.enabled = next.canView || next.canCreate || next.canUpdate || next.canDelete;
      if (!next.canView) { next.canCreate = false; next.canUpdate = false; next.canDelete = false; }
      return next;
    }));
  }

  return (
    <div>
      <div className="mb-3 flex items-center justify-between"><div><h3 className="text-[11px] font-semibold text-slate-700 dark:text-slate-200">Permissions</h3><p className="mt-0.5 text-[9px] text-slate-400">Enable modules and control view/create/update/delete access.</p></div><label className="flex items-center gap-2 text-[10px] text-slate-500"><input type="checkbox" checked={all} disabled={disabled} onChange={(event) => onChange(PERMISSION_OPTIONS.map((item) => ({ key: item.key, enabled: event.target.checked, canView: event.target.checked, canCreate: event.target.checked, canUpdate: event.target.checked, canDelete: event.target.checked })))} className="accent-indigo-600" />Select All</label></div>
      <div className="space-y-2">{PERMISSION_OPTIONS.map((item) => { const Icon = icons[item.key]; const permission = current.get(item.key) ?? { key: item.key, enabled: false, canView: false, canCreate: false, canUpdate: false, canDelete: false }; return <div key={item.key} className="rounded-lg border border-slate-200 p-2.5 dark:border-slate-700"><div className="flex items-center justify-between"><span className="flex items-center gap-2 text-[10px] font-medium"><Icon className="size-3.5 text-slate-500" />{item.label}</span><button type="button" disabled={disabled} onClick={() => setModule(item.key, !permission.enabled)} className={cn("relative h-5 w-9 rounded-full transition", permission.enabled ? "bg-indigo-600" : "bg-slate-200 dark:bg-slate-700")}><span className={cn("absolute top-0.5 size-4 rounded-full bg-white transition", permission.enabled ? "left-4.5" : "left-0.5")} /></button></div>{permission.enabled && <div className="mt-2 grid grid-cols-4 gap-1.5">{features.map((feature) => <label key={feature.key} className="flex items-center gap-1.5 rounded-md bg-slate-50 px-2 py-1.5 text-[9px] dark:bg-slate-800/70"><input type="checkbox" disabled={disabled} checked={permission[feature.key]} onChange={(event) => setFeature(item.key, feature.key, event.target.checked)} className="accent-indigo-600" />{feature.label}</label>)}</div>}</div>; })}</div>
    </div>
  );
}
```

File: src/components/shops/shop-filters.tsx

```tsx
"use client";

import { Search, SlidersHorizontal } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { Input, Select } from "@/components/ui/primitives";
import type { ShopFilterOptions } from "@/types/shop";

export function ShopFilters({ options }: { options: ShopFilterOptions }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [query, setQuery] = useState(params.get("q") ?? "");

  function setParam(key: string, value: string) {
    const next = new URLSearchParams(params.toString());
    if (!value || value === "all") next.delete(key); else next.set(key, value);
    next.delete("page");
    router.push(`${pathname}?${next.toString()}`);
  }

  return (
    <div className="grid gap-2 rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900/70 lg:grid-cols-[minmax(240px,1fr)_180px_140px_160px_170px]">
      <form onSubmit={(event) => { event.preventDefault(); setParam("q", query.trim()); }} className="relative">
        <Search className="absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-slate-400" />
        <Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search shop, owner, mobile, email or GST..." className="pl-9" />
      </form>
      <Select value={params.get("businessType") ?? "all"} onChange={(event) => setParam("businessType", event.target.value)}><option value="all">Business Type: All</option>{options.businessTypes.map((value) => <option key={value} value={value}>{value}</option>)}</Select>
      <Select value={params.get("status") ?? "all"} onChange={(event) => setParam("status", event.target.value)}><option value="all">Status: All</option><option value="active">Active</option><option value="inactive">Inactive</option><option value="suspended">Suspended</option></Select>
      <Select value={params.get("city") ?? "all"} onChange={(event) => setParam("city", event.target.value)}><option value="all">City: All</option>{options.cities.map((value) => <option key={value} value={value}>{value}</option>)}</Select>
      <Select value={params.get("sort") ?? "created_desc"} onChange={(event) => setParam("sort", event.target.value)} aria-label="Sort shops"><option value="created_desc">Newest first</option><option value="created_asc">Oldest first</option><option value="name_asc">Name A-Z</option><option value="name_desc">Name Z-A</option><option value="city_asc">City A-Z</option></Select>
      <div className="hidden items-center gap-1 text-[10px] text-slate-400 lg:col-span-5 lg:flex"><SlidersHorizontal className="size-3" />Filters use database queries and reset pagination automatically.</div>
    </div>
  );
}
```

File: src/components/shops/shop-form.tsx

```tsx
"use client";

import { Building2, Upload, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { FormEvent, useMemo, useRef, useState, useTransition } from "react";
import { Button, Field, Input, Select, Textarea } from "@/components/ui/primitives";
import { useBillnivo } from "@/providers/billnivo-provider";
import { createShopAction, updateShopAction } from "@/services/shops/mutations";
import type { ShopFormValues, ShopRecord } from "@/types/shop";
import { BUSINESS_TYPE_OPTIONS, CURRENCY_OPTIONS, emptyShopValues, SHOP_STATUS_OPTIONS, TIMEZONE_OPTIONS } from "@/validations/shop";

function fromShop(shop?: ShopRecord | null): ShopFormValues {
  if (!shop) return emptyShopValues();
  return {
    name: shop.name,
    ownerName: shop.ownerName,
    businessType: shop.businessType,
    mobile: shop.mobile,
    email: shop.email,
    gstNumber: shop.gstNumber,
    taxNumber: shop.taxNumber,
    address: shop.address,
    city: shop.city,
    state: shop.state,
    country: shop.country,
    postalCode: shop.postalCode,
    currency: shop.currency,
    financialYearStart: shop.financialYearStart,
    invoicePrefix: shop.invoicePrefix,
    timezone: shop.timezone,
    status: shop.status,
    existingLogoUrl: shop.logoUrl,
  };
}

export function ShopForm({ shop }: { shop?: ShopRecord | null }) {
  const router = useRouter();
  const { addToast } = useBillnivo();
  const initial = useMemo(() => fromShop(shop), [shop]);
  const [values, setValues] = useState(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState("");
  const [preview, setPreview] = useState<string | null>(shop?.logoUrl ?? null);
  const [logo, setLogo] = useState<File | null>(null);
  const [pending, startTransition] = useTransition();
  const fileRef = useRef<HTMLInputElement>(null);

  const set = (key: keyof ShopFormValues, value: string) => {
    setValues((current) => ({ ...current, [key]: value }));
    setErrors((current) => ({ ...current, [key]: "" }));
  };

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError("");
    startTransition(async () => {
      const result = shop ? await updateShopAction(shop.id, values, logo) : await createShopAction(values, logo);
      if (!result.ok) {
        setFormError(result.message || "Something went wrong. Please try again.");
        setErrors(result.fieldErrors ?? {});
        addToast(result.message || "Something went wrong. Please try again.", "error");
        return;
      }
      addToast(result.message, "success");
      const id = shop?.id ?? result.data?.id;
      router.push(id ? `/shops/${id}` : "/shops");
      router.refresh();
    });
  }

  return (
    <div className="fixed inset-0 z-[70] bg-slate-950/35 backdrop-blur-[1px]" onMouseDown={(event) => { if (event.target === event.currentTarget && !pending) router.push("/shops"); }}>
      <aside className="ml-auto flex h-full w-full max-w-[760px] flex-col border-l border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-[#0b1c29]">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800"><div><h1 className="text-sm font-semibold">{shop ? "Edit Shop" : "Add Shop"}</h1><p className="mt-0.5 text-[10px] text-slate-400">{shop ? "Update business, contact and billing settings." : "Create a new Billnivo shop profile."}</p></div><button type="button" onClick={() => router.push(shop ? `/shops/${shop.id}` : "/shops")} disabled={pending} className="grid size-8 place-items-center rounded-md hover:bg-slate-100 dark:hover:bg-slate-800" aria-label="Close"><X className="size-4" /></button></div>
        <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
          <div className="flex-1 overflow-y-auto p-5">
            {formError && <div className="mb-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">{formError}</div>}
            <section><h2 className="text-[11px] font-semibold">Business Information</h2><div className="mt-3 grid gap-4 sm:grid-cols-2 xl:grid-cols-3"><Field label="Shop Name" required error={errors.name}><Input value={values.name} onChange={(e) => set("name", e.target.value)} placeholder="Enter shop name" /></Field><Field label="Owner Name"><Input value={values.ownerName} onChange={(e) => set("ownerName", e.target.value)} placeholder="Enter owner name" /></Field><Field label="Business Type"><Select value={values.businessType} onChange={(e) => set("businessType", e.target.value)}><option value="">Select business type</option>{BUSINESS_TYPE_OPTIONS.map((item) => <option key={item}>{item}</option>)}</Select></Field></div></section>
            <section className="mt-5 border-t border-slate-100 pt-5 dark:border-slate-800"><h2 className="text-[11px] font-semibold">Shop Logo</h2><div className="mt-3 flex items-center gap-4"><button type="button" onClick={() => fileRef.current?.click()} className="grid size-24 place-items-center overflow-hidden rounded-xl border border-dashed border-slate-300 bg-slate-50 text-slate-400 dark:border-slate-700 dark:bg-slate-950/40">{preview ? <img src={preview} alt="Shop logo preview" className="size-full object-cover" /> : <div className="text-center"><Building2 className="mx-auto size-6" /><span className="mt-1 block text-[9px]">Upload logo</span></div>}</button><div><Button type="button" variant="secondary" size="sm" onClick={() => fileRef.current?.click()}><Upload className="size-3.5" />Upload logo</Button><p className="mt-2 text-[9px] text-slate-400">PNG, JPG, WebP or SVG. Up to 2 MB.</p>{errors.logo && <p className="mt-1 text-[10px] text-rose-500">{errors.logo}</p>}</div><input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" className="hidden" onChange={(e) => { const file = e.target.files?.[0] ?? null; setLogo(file); if (file) setPreview(URL.createObjectURL(file)); }} /></div></section>
            <section className="mt-5 border-t border-slate-100 pt-5 dark:border-slate-800"><h2 className="text-[11px] font-semibold">Contact Information</h2><div className="mt-3 grid gap-4 sm:grid-cols-2"><Field label="Mobile" error={errors.mobile}><Input value={values.mobile} onChange={(e) => set("mobile", e.target.value)} placeholder="+91 98765 43210" /></Field><Field label="Email" error={errors.email}><Input type="email" value={values.email} onChange={(e) => set("email", e.target.value)} placeholder="example@domain.com" /></Field></div></section>
            <section className="mt-5 border-t border-slate-100 pt-5 dark:border-slate-800"><h2 className="text-[11px] font-semibold">Tax Information</h2><div className="mt-3 grid gap-4 sm:grid-cols-2"><Field label="GST Number" error={errors.gstNumber}><Input value={values.gstNumber} onChange={(e) => set("gstNumber", e.target.value)} placeholder="27ABCDE1234F1Z5" /></Field><Field label="Tax Number"><Input value={values.taxNumber} onChange={(e) => set("taxNumber", e.target.value)} placeholder="Enter tax number" /></Field></div></section>
            <section className="mt-5 border-t border-slate-100 pt-5 dark:border-slate-800"><h2 className="text-[11px] font-semibold">Address</h2><div className="mt-3 grid gap-4 sm:grid-cols-2"><Field label="Address" className="sm:col-span-2"><Textarea value={values.address} onChange={(e) => set("address", e.target.value)} placeholder="Enter full address" className="min-h-20" /></Field><Field label="City"><Input value={values.city} onChange={(e) => set("city", e.target.value)} /></Field><Field label="State"><Input value={values.state} onChange={(e) => set("state", e.target.value)} /></Field><Field label="Country" required error={errors.country}><Input value={values.country} onChange={(e) => set("country", e.target.value)} /></Field><Field label="Postal Code" error={errors.postalCode}><Input value={values.postalCode} onChange={(e) => set("postalCode", e.target.value)} /></Field></div></section>
            <section className="mt-5 border-t border-slate-100 pt-5 dark:border-slate-800"><h2 className="text-[11px] font-semibold">Billing Settings</h2><div className="mt-3 grid gap-4 sm:grid-cols-2 xl:grid-cols-4"><Field label="Currency" required><Select value={values.currency} onChange={(e) => set("currency", e.target.value)}>{CURRENCY_OPTIONS.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}</Select></Field><Field label="Financial Year Start"><Select value={values.financialYearStart} onChange={(e) => set("financialYearStart", e.target.value)}>{["January","April","July","October"].map((month) => <option key={month}>{month}</option>)}</Select></Field><Field label="Invoice Prefix" required error={errors.invoicePrefix}><Input value={values.invoicePrefix} onChange={(e) => set("invoicePrefix", e.target.value)} /></Field><Field label="Timezone" required error={errors.timezone}><Select value={values.timezone} onChange={(e) => set("timezone", e.target.value)}>{TIMEZONE_OPTIONS.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}</Select></Field></div></section>
            <section className="mt-5 border-t border-slate-100 pt-5 dark:border-slate-800"><h2 className="text-[11px] font-semibold">Status</h2><div className="mt-3 flex flex-wrap gap-5">{SHOP_STATUS_OPTIONS.map((item) => <label key={item.value} className="flex items-center gap-2 text-xs"><input type="radio" name="status" value={item.value} checked={values.status === item.value} onChange={() => set("status", item.value)} className="accent-indigo-600" />{item.label}</label>)}</div>{errors.status && <p className="mt-1 text-[10px] text-rose-500">{errors.status}</p>}</section>
          </div>
          <div className="grid grid-cols-2 gap-2 border-t border-slate-200 p-4 dark:border-slate-800"><Button type="button" variant="secondary" onClick={() => router.push(shop ? `/shops/${shop.id}` : "/shops")} disabled={pending}>Cancel</Button><Button type="submit" loading={pending}>{shop ? "Save Changes" : "Create Shop"}</Button></div>
        </form>
      </aside>
    </div>
  );
}
```

File: src/components/shops/shop-pagination.tsx

```tsx
"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Select } from "@/components/ui/primitives";

export function ShopPagination({ page, totalPages, total, pageSize }: { page: number; totalPages: number; total: number; pageSize: number }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const start = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const end = Math.min(page * pageSize, total);

  function go(nextPage: number, nextSize = pageSize) {
    const next = new URLSearchParams(params.toString());
    next.set("page", String(Math.max(1, Math.min(nextPage, totalPages))));
    next.set("pageSize", String(nextSize));
    router.push(`${pathname}?${next.toString()}`);
  }

  return (
    <div className="flex flex-col gap-3 border-t border-slate-200 px-4 py-3 text-[10px] text-slate-500 dark:border-slate-800 sm:flex-row sm:items-center">
      <span>Showing {start} to {end} of {total} shops</span>
      <div className="ml-auto flex items-center gap-1">
        <button type="button" onClick={() => go(page - 1)} disabled={page <= 1} className="grid size-8 place-items-center rounded-md border border-slate-200 disabled:opacity-40 dark:border-slate-700"><ChevronLeft className="size-3.5" /></button>
        {Array.from({ length: Math.min(totalPages, 5) }, (_, index) => {
          const first = Math.max(1, Math.min(page - 2, totalPages - 4));
          const number = first + index;
          if (number > totalPages) return null;
          return <button key={number} type="button" onClick={() => go(number)} className={number === page ? "size-8 rounded-md bg-indigo-600 text-white" : "size-8 rounded-md border border-slate-200 dark:border-slate-700"}>{number}</button>;
        })}
        <button type="button" onClick={() => go(page + 1)} disabled={page >= totalPages} className="grid size-8 place-items-center rounded-md border border-slate-200 disabled:opacity-40 dark:border-slate-700"><ChevronRight className="size-3.5" /></button>
      </div>
      <Select value={String(pageSize)} onChange={(event) => go(1, Number(event.target.value))} className="h-8 w-[95px] text-[10px]"><option value="5">5 / page</option><option value="10">10 / page</option><option value="20">20 / page</option><option value="50">50 / page</option></Select>
    </div>
  );
}
```

File: src/components/shops/shop-status-dialog.tsx

```tsx
"use client";

import { AlertTriangle, LoaderCircle, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/primitives";
import { useBillnivo } from "@/providers/billnivo-provider";
import { setShopStatusAction } from "@/services/shops/mutations";
import type { ShopStatus } from "@/types/shop";

const copy = {
  active: { title: "Activate Shop?", text: "Are you sure you want to activate this shop?", button: "Activate" },
  inactive: { title: "Deactivate Shop?", text: "Are you sure you want to deactivate this shop?", button: "Deactivate" },
  suspended: { title: "Suspend Shop?", text: "Are you sure you want to suspend this shop?", button: "Suspend" },
};

export function ShopStatusDialog({ shopId, status, onClose }: { shopId: string; status: ShopStatus; onClose: () => void }) {
  const router = useRouter();
  const { addToast } = useBillnivo();
  const [pending, setPending] = useState(false);
  const item = copy[status];

  async function confirm() {
    setPending(true);
    const result = await setShopStatusAction(shopId, status);
    setPending(false);
    if (!result.ok) { addToast(result.message || "Something went wrong. Please try again.", "error"); return; }
    addToast(result.message, "success");
    onClose();
    router.refresh();
  }

  return (
    <div className="fixed inset-0 z-[90] grid place-items-center bg-slate-950/55 p-4" onMouseDown={(event) => { if (event.target === event.currentTarget && !pending) onClose(); }}>
      <div className="w-full max-w-[360px] rounded-xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-700 dark:bg-[#0b1c29]">
        <div className="flex items-start gap-3"><div className="grid size-9 place-items-center rounded-full bg-amber-50 text-amber-600 dark:bg-amber-500/10"><AlertTriangle className="size-4" /></div><div className="min-w-0 flex-1"><h3 className="text-sm font-semibold">{item.title}</h3><p className="mt-2 text-xs leading-5 text-slate-500 dark:text-slate-400">{item.text}</p></div><button type="button" disabled={pending} onClick={onClose} aria-label="Close"><X className="size-4 text-slate-400" /></button></div>
        <div className="mt-5 flex justify-end gap-2"><Button type="button" variant="secondary" onClick={onClose} disabled={pending}>Cancel</Button><Button type="button" variant={status === "active" ? "primary" : "danger"} onClick={confirm} disabled={pending}>{pending && <LoaderCircle className="size-4 animate-spin" />}{item.button}</Button></div>
      </div>
    </div>
  );
}
```

File: src/components/shops/shop-table.tsx

```tsx
"use client";

import { Building2, MoreVertical, Pencil, Power, ShieldAlert } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { ShopStatusBadge } from "@/components/shops/shop-ui";
import { ShopStatusDialog } from "@/components/shops/shop-status-dialog";
import type { ShopPermissions, ShopRecord, ShopStatus } from "@/types/shop";

export function ShopTable({ shops, permissions }: { shops: ShopRecord[]; permissions: ShopPermissions }) {
  const [menuId, setMenuId] = useState<string | null>(null);
  const [statusAction, setStatusAction] = useState<{ id: string; status: ShopStatus } | null>(null);

  if (!shops.length) {
    return (
      <div className="grid min-h-[330px] place-items-center p-8 text-center">
        <div><div className="mx-auto grid size-16 place-items-center rounded-2xl bg-indigo-50 text-indigo-600 dark:bg-indigo-500/10"><Building2 className="size-8" /></div><h3 className="mt-4 text-sm font-semibold">No shops found</h3><p className="mt-1 text-xs text-slate-400">Create your first shop or adjust the current filters.</p>{permissions.canCreate && <Link href="/shops/add" className="mt-4 inline-flex h-9 items-center rounded-md bg-gradient-to-r from-indigo-600 to-violet-600 px-4 text-xs font-medium text-white">+ Add Shop</Link>}</div>
      </div>
    );
  }

  return (
    <>
      <div className="overflow-x-auto">
        <table className="min-w-[1180px] w-full border-collapse text-left">
          <thead><tr className="border-b border-slate-200 bg-slate-50/70 text-[9px] uppercase tracking-wide text-slate-400 dark:border-slate-800 dark:bg-slate-950/30"><th className="px-4 py-3">Shop</th><th className="px-3 py-3">Owner</th><th className="px-3 py-3">Business Type</th><th className="px-3 py-3">Contact</th><th className="px-3 py-3">GST / Tax</th><th className="px-3 py-3">Location</th><th className="px-3 py-3">Currency</th><th className="px-3 py-3">Invoice Prefix</th><th className="px-3 py-3">Status</th><th className="px-3 py-3 text-right">Actions</th></tr></thead>
          <tbody>
            {shops.map((shop) => (
              <tr key={shop.id} className="border-b border-slate-100 text-[10px] text-slate-600 last:border-b-0 hover:bg-slate-50/60 dark:border-slate-800 dark:text-slate-300 dark:hover:bg-slate-800/30">
                <td className="px-4 py-3"><Link href={`/shops/${shop.id}`} className="flex items-center gap-2.5"><div className="grid size-8 shrink-0 place-items-center overflow-hidden rounded-lg bg-indigo-50 text-indigo-600 dark:bg-indigo-500/10">{shop.logoUrl ? <img src={shop.logoUrl} alt="" className="size-full object-cover" /> : <Building2 className="size-4" />}</div><span className="font-semibold text-slate-800 hover:text-indigo-600 dark:text-slate-100">{shop.name}</span></Link></td>
                <td className="px-3 py-3">{shop.ownerName || "—"}</td>
                <td className="px-3 py-3">{shop.businessType || "—"}</td>
                <td className="px-3 py-3"><div>{shop.mobile || "—"}</div><div className="mt-0.5 max-w-[150px] truncate text-[9px] text-slate-400">{shop.email || "—"}</div></td>
                <td className="px-3 py-3">{shop.gstNumber || shop.taxNumber || "—"}</td>
                <td className="px-3 py-3">{[shop.city, shop.state].filter(Boolean).join(", ") || "—"}</td>
                <td className="px-3 py-3">{shop.currency}</td>
                <td className="px-3 py-3">{shop.invoicePrefix}</td>
                <td className="px-3 py-3"><ShopStatusBadge status={shop.status} /></td>
                <td className="relative px-3 py-3 text-right">
                  <button type="button" onClick={() => setMenuId(menuId === shop.id ? null : shop.id)} className="grid size-8 place-items-center rounded-md border border-slate-200 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800" aria-label={`Actions for ${shop.name}`}><MoreVertical className="size-3.5" /></button>
                  {menuId === shop.id && <div className="absolute right-3 top-11 z-20 w-40 rounded-lg border border-slate-200 bg-white p-1.5 text-left shadow-xl dark:border-slate-700 dark:bg-slate-900"><Link href={`/shops/${shop.id}`} className="block rounded-md px-2.5 py-2 text-[10px] hover:bg-slate-100 dark:hover:bg-slate-800">View</Link>{permissions.canUpdate && <Link href={`/shops/${shop.id}/edit`} className="flex items-center gap-2 rounded-md px-2.5 py-2 text-[10px] hover:bg-slate-100 dark:hover:bg-slate-800"><Pencil className="size-3" />Edit</Link>}{permissions.canUpdate && shop.status !== "active" && <button type="button" onClick={() => { setStatusAction({ id: shop.id, status: "active" }); setMenuId(null); }} className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-[10px] hover:bg-slate-100 dark:hover:bg-slate-800"><Power className="size-3" />Activate</button>}{permissions.canUpdate && shop.status !== "inactive" && <button type="button" onClick={() => { setStatusAction({ id: shop.id, status: "inactive" }); setMenuId(null); }} className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-[10px] text-amber-600 hover:bg-amber-50 dark:hover:bg-amber-500/10"><Power className="size-3" />Deactivate</button>}{permissions.canDelete && shop.status !== "suspended" && <button type="button" onClick={() => { setStatusAction({ id: shop.id, status: "suspended" }); setMenuId(null); }} className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-[10px] text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10"><ShieldAlert className="size-3" />Suspend</button>}</div>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {statusAction && <ShopStatusDialog shopId={statusAction.id} status={statusAction.status} onClose={() => setStatusAction(null)} />}
    </>
  );
}
```

File: src/components/shops/shop-ui.tsx

```tsx
import { Building2, CircleCheckBig, CircleOff, ShieldAlert } from "lucide-react";
import { Card } from "@/components/ui/primitives";
import { cn } from "@/lib/utils";
import type { ShopStats, ShopStatus } from "@/types/shop";

export function ShopStatusBadge({ status }: { status: ShopStatus }) {
  const styles = {
    active: "bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-400",
    inactive: "bg-amber-50 text-amber-600 dark:bg-amber-500/10 dark:text-amber-400",
    suspended: "bg-rose-50 text-rose-600 dark:bg-rose-500/10 dark:text-rose-400",
  };
  return <span className={cn("inline-flex rounded px-2 py-1 text-[10px] font-medium capitalize", styles[status])}>{status}</span>;
}

export function ShopStatsCards({ stats }: { stats: ShopStats }) {
  const total = Math.max(stats.total, 1);
  const cards = [
    { label: "Total Shops", value: stats.total, note: "All registered shops", icon: Building2 },
    { label: "Active Shops", value: stats.active, note: `${((stats.active / total) * 100).toFixed(1)}% of total`, icon: CircleCheckBig },
    { label: "Inactive Shops", value: stats.inactive, note: `${((stats.inactive / total) * 100).toFixed(1)}% of total`, icon: CircleOff },
    { label: "Suspended Shops", value: stats.suspended, note: `${((stats.suspended / total) * 100).toFixed(1)}% of total`, icon: ShieldAlert },
  ];

  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {cards.map((item) => {
        const Icon = item.icon;
        return (
          <Card key={item.label} className="flex items-center gap-3 p-4 shadow-sm">
            <div className="grid size-9 place-items-center rounded-lg bg-indigo-50 text-indigo-600 dark:bg-indigo-500/10 dark:text-indigo-400"><Icon className="size-4" /></div>
            <div><p className="text-[10px] text-slate-400">{item.label}</p><p className="mt-0.5 text-lg font-semibold tracking-tight">{item.value.toLocaleString("en-IN")}</p><p className="text-[9px] text-slate-400">{item.note}</p></div>
          </Card>
        );
      })}
    </div>
  );
}
```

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

    const permissionObject = Object.fromEntries(normalized.permissions.map((item) => [item.key, { enabled: item.enabled, can_view: item.canView, can_create: item.canCreate, can_update: item.canUpdate, can_delete: item.canDelete }]));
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
  const permissionObject = Object.fromEntries(normalized.permissions.map((item) => [item.key, { enabled: item.enabled, can_view: item.canView, can_create: item.canCreate, can_update: item.canUpdate, can_delete: item.canDelete }]));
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
  can_view: boolean;
  can_create: boolean;
  can_update: boolean;
  can_delete: boolean;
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
      canView: item.can_view,
      canCreate: item.can_create,
      canUpdate: item.can_update,
      canDelete: item.can_delete,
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
      "id,user_id,full_name,mobile,email,role,branch_id,is_active,last_login_at,access_type,branches!shop_users_branch_id_fkey(name),shop_user_permissions(permission_key,enabled,can_view,can_create,can_update,can_delete)",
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
      "id,user_id,full_name,mobile,email,role,branch_id,is_active,last_login_at,access_type,branches!shop_users_branch_id_fkey(name),shop_user_permissions(permission_key,enabled,can_view,can_create,can_update,can_delete)",
    )
    .eq("shop_id", context.shopId)
    .eq("id", id)
    .is("deleted_at", null)
    .single();

  if (error || !data) throw new Error("User could not be found.");
  return mapStaff(data as unknown as StaffDbRow);
}
```

File: src/services/shops/auth.ts

```ts
import "server-only";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { ShopAccessContext, ShopPermissionAction, ShopPermissions } from "@/types/shop";

interface PermissionRow {
  permission_key: string;
  enabled: boolean | null;
  can_view: boolean | null;
  can_create: boolean | null;
  can_update: boolean | null;
  can_delete: boolean | null;
}

function effectivePermissions(role: string, rows: PermissionRow[] | null): ShopPermissions {
  if (role === "owner" || role === "admin") {
    return { enabled: true, canView: true, canCreate: true, canUpdate: true, canDelete: true };
  }

  const row = rows?.find((item) => item.permission_key === "shops");
  const enabled = Boolean(row?.enabled);
  return {
    enabled,
    canView: enabled && Boolean(row?.can_view),
    canCreate: enabled && Boolean(row?.can_create),
    canUpdate: enabled && Boolean(row?.can_update),
    canDelete: enabled && Boolean(row?.can_delete),
  };
}

export async function getShopAccessContext(): Promise<ShopAccessContext> {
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
    console.error("Shop access lookup failed", error);
    throw new Error("Unable to verify Shop Management access.");
  }

  if (!data) throw new Error("No active shop is assigned to this account.");

  const permissions = effectivePermissions(
    String(data.role),
    (data.shop_user_permissions ?? []) as PermissionRow[],
  );

  return {
    userId: user.id,
    shopUserId: data.id,
    shopId: data.shop_id,
    role: String(data.role),
    permissions,
    scopeAllShops: data.role === "owner" || data.role === "admin" || permissions.enabled,
  };
}

export async function requireShopPermission(action: ShopPermissionAction): Promise<ShopAccessContext> {
  const context = await getShopAccessContext();
  const allowed =
    action === "view"
      ? context.permissions.canView
      : action === "create"
        ? context.permissions.canCreate
        : action === "update"
          ? context.permissions.canUpdate
          : context.permissions.canDelete;

  if (!allowed) throw new Error("You do not have permission to perform this action.");
  return context;
}

export function assertShopScope(context: ShopAccessContext, shopId: string) {
  if (!context.scopeAllShops && context.shopId !== shopId) {
    throw new Error("You are not authorized to access this shop.");
  }
}
```

File: src/services/shops/mutations.ts

```ts
"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { assertShopScope, requireShopPermission } from "@/services/shops/auth";
import { validateShopInput } from "@/validations/shop";
import type { ShopActionResult, ShopFormValues, ShopStatus } from "@/types/shop";

const LOGO_TYPES = ["image/png", "image/jpeg", "image/webp", "image/svg+xml"];

function clean(input: ShopFormValues): ShopFormValues {
  return {
    ...input,
    name: input.name.trim(),
    ownerName: input.ownerName.trim(),
    businessType: input.businessType.trim(),
    mobile: input.mobile.trim(),
    email: input.email.trim().toLowerCase(),
    gstNumber: input.gstNumber.trim().toUpperCase(),
    taxNumber: input.taxNumber.trim(),
    address: input.address.trim(),
    city: input.city.trim(),
    state: input.state.trim(),
    country: input.country.trim() || "India",
    postalCode: input.postalCode.trim(),
    currency: input.currency.trim() || "INR",
    financialYearStart: input.financialYearStart.trim() || "April",
    invoicePrefix: input.invoicePrefix.trim() || "INV",
    timezone: input.timezone.trim() || "Asia/Kolkata",
  };
}

function toDb(values: ShopFormValues, logoUrl?: string | null) {
  return {
    name: values.name,
    owner_name: values.ownerName || null,
    business_type: values.businessType || null,
    mobile: values.mobile || null,
    email: values.email || null,
    gst_number: values.gstNumber || null,
    tax_number: values.taxNumber || null,
    address: values.address || null,
    city: values.city || null,
    state: values.state || null,
    country: values.country || "India",
    postal_code: values.postalCode || null,
    currency: values.currency || "INR",
    financial_year_start: values.financialYearStart || "April",
    invoice_prefix: values.invoicePrefix || "INV",
    timezone: values.timezone || "Asia/Kolkata",
    status: values.status,
    ...(logoUrl !== undefined ? { logo_url: logoUrl } : {}),
  };
}

function friendlyError(error: unknown, fallback: string) {
  const message = error instanceof Error ? error.message : String(error ?? "");
  if (/permission|policy|forbidden|not authorized/i.test(message)) return "You do not have permission to perform this action.";
  if (/duplicate|unique/i.test(message)) return "A shop with the same unique information already exists.";
  return fallback;
}

async function uploadLogo(shopId: string, logo?: File | null): Promise<ShopActionResult<{ logoUrl: string | null }>> {
  if (!logo || logo.size === 0) return { ok: true, message: "", data: { logoUrl: null } };
  if (logo.size > 2 * 1024 * 1024) {
    return { ok: false, message: "Shop logo must be smaller than 2 MB.", fieldErrors: { logo: "Maximum file size is 2 MB." } };
  }
  if (!LOGO_TYPES.includes(logo.type)) {
    return { ok: false, message: "Unsupported shop logo format.", fieldErrors: { logo: "Use PNG, JPG, WebP or SVG." } };
  }

  const extension = logo.name.split(".").pop()?.toLowerCase() || "png";
  const path = `${shopId}/logo-${Date.now()}.${extension}`;
  const supabase = await createClient();
  const { error } = await supabase.storage
    .from("shop-assets")
    .upload(path, new Uint8Array(await logo.arrayBuffer()), { contentType: logo.type, upsert: true });
  if (error) {
    console.error("Shop logo upload failed", error);
    return { ok: false, message: "Unable to upload the shop logo. Please try again." };
  }
  const { data } = supabase.storage.from("shop-assets").getPublicUrl(path);
  return { ok: true, message: "", data: { logoUrl: data.publicUrl } };
}

export async function createShopAction(values: ShopFormValues, logo?: File | null): Promise<ShopActionResult<{ id: string }>> {
  await requireShopPermission("create");
  const normalized = clean(values);
  const fieldErrors = validateShopInput(normalized);
  if (Object.keys(fieldErrors).length) {
    return { ok: false, message: "Please correct the highlighted fields.", fieldErrors };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.from("shops").insert(toDb(normalized, null)).select("id").single();
  if (error || !data) {
    console.error("Create shop failed", error);
    return { ok: false, message: friendlyError(error, "Unable to add shop. Please try again.") };
  }

  if (logo && logo.size > 0) {
    const uploaded = await uploadLogo(data.id, logo);
    if (!uploaded.ok) {
      await supabase.from("shops").delete().eq("id", data.id);
      return uploaded;
    }
    const { error: logoUpdateError } = await supabase
      .from("shops")
      .update({ logo_url: uploaded.data?.logoUrl ?? null })
      .eq("id", data.id);
    if (logoUpdateError) console.error("Unable to save uploaded shop logo URL", logoUpdateError);
  }

  revalidatePath("/shops");
  return { ok: true, message: "Shop added successfully", data: { id: data.id } };
}

export async function updateShopAction(id: string, values: ShopFormValues, logo?: File | null): Promise<ShopActionResult> {
  const context = await requireShopPermission("update");
  assertShopScope(context, id);
  const normalized = clean(values);
  const fieldErrors = validateShopInput(normalized);
  if (Object.keys(fieldErrors).length) {
    return { ok: false, message: "Please correct the highlighted fields.", fieldErrors };
  }

  let logoUrl = normalized.existingLogoUrl || null;
  if (logo && logo.size > 0) {
    const uploaded = await uploadLogo(id, logo);
    if (!uploaded.ok) return uploaded;
    logoUrl = uploaded.data?.logoUrl ?? null;
  }

  const supabase = await createClient();
  const { error } = await supabase.from("shops").update(toDb(normalized, logoUrl)).eq("id", id);
  if (error) {
    console.error("Update shop failed", error);
    return { ok: false, message: friendlyError(error, "Unable to save shop. Please try again.") };
  }

  revalidatePath("/shops");
  revalidatePath(`/shops/${id}`);
  return { ok: true, message: "Shop updated successfully" };
}

export async function setShopStatusAction(id: string, status: ShopStatus): Promise<ShopActionResult> {
  const context = await requireShopPermission(status === "suspended" ? "delete" : "update");
  assertShopScope(context, id);
  if (!context.permissions.canUpdate) {
    return { ok: false, message: "You do not have permission to change shop status." };
  }
  if (!(["active", "inactive", "suspended"] as ShopStatus[]).includes(status)) {
    return { ok: false, message: "Invalid shop status." };
  }

  const supabase = await createClient();
  const { error } = await supabase.from("shops").update({ status }).eq("id", id);
  if (error) {
    console.error("Shop status update failed", error);
    return { ok: false, message: friendlyError(error, "Unable to update shop status. Please try again.") };
  }

  revalidatePath("/shops");
  revalidatePath(`/shops/${id}`);
  return {
    ok: true,
    message: status === "active" ? "Shop activated successfully" : status === "inactive" ? "Shop deactivated successfully" : "Shop suspended successfully",
  };
}
```

File: src/services/shops/queries.ts

```ts
import "server-only";

import { createClient } from "@/lib/supabase/server";
import { assertShopScope, requireShopPermission } from "@/services/shops/auth";
import type {
  ShopFilterOptions,
  ShopFilters,
  ShopListResult,
  ShopRecord,
  ShopStats,
} from "@/types/shop";

type ShopDbRow = {
  id: string;
  name: string;
  owner_name: string | null;
  business_type: string | null;
  mobile: string | null;
  email: string | null;
  gst_number: string | null;
  tax_number: string | null;
  address: string | null;
  city: string | null;
  state: string | null;
  country: string | null;
  postal_code: string | null;
  currency: string | null;
  financial_year_start: string | null;
  invoice_prefix: string | null;
  logo_url: string | null;
  status: "active" | "inactive" | "suspended";
  timezone: string | null;
  created_at: string;
  updated_at: string;
};

const SELECT_FIELDS =
  "id,name,owner_name,business_type,mobile,email,gst_number,tax_number,address,city,state,country,postal_code,currency,financial_year_start,invoice_prefix,logo_url,status,timezone,created_at,updated_at";

function mapShop(row: ShopDbRow): ShopRecord {
  return {
    id: row.id,
    name: row.name,
    ownerName: row.owner_name ?? "",
    businessType: row.business_type ?? "",
    mobile: row.mobile ?? "",
    email: row.email ?? "",
    gstNumber: row.gst_number ?? "",
    taxNumber: row.tax_number ?? "",
    address: row.address ?? "",
    city: row.city ?? "",
    state: row.state ?? "",
    country: row.country ?? "India",
    postalCode: row.postal_code ?? "",
    currency: row.currency ?? "INR",
    financialYearStart: row.financial_year_start ?? "April",
    invoicePrefix: row.invoice_prefix ?? "INV",
    logoUrl: row.logo_url,
    status: row.status,
    timezone: row.timezone ?? "Asia/Kolkata",
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function getShopList(filters: ShopFilters = {}): Promise<ShopListResult> {
  const context = await requireShopPermission("view");
  const supabase = await createClient();
  const pageSize = Math.min(Math.max(filters.pageSize ?? 10, 5), 50);
  const page = Math.max(filters.page ?? 1, 1);
  const from = (page - 1) * pageSize;
  const to = from + pageSize - 1;

  let query = supabase.from("shops").select(SELECT_FIELDS, { count: "exact" });
  if (!context.scopeAllShops) query = query.eq("id", context.shopId);

  const search = filters.query?.trim();
  if (search) {
    const safe = search.replace(/[(),]/g, " ").trim();
    query = query.or(
      `name.ilike.%${safe}%,owner_name.ilike.%${safe}%,mobile.ilike.%${safe}%,email.ilike.%${safe}%,gst_number.ilike.%${safe}%`,
    );
  }
  if (filters.businessType && filters.businessType !== "all") {
    query = query.eq("business_type", filters.businessType);
  }
  if (filters.status && filters.status !== "all") query = query.eq("status", filters.status);
  if (filters.city && filters.city !== "all") query = query.eq("city", filters.city);

  const sort = filters.sort ?? "created_desc";
  if (sort === "name_asc") query = query.order("name", { ascending: true });
  else if (sort === "name_desc") query = query.order("name", { ascending: false });
  else if (sort === "city_asc") query = query.order("city", { ascending: true, nullsFirst: false });
  else if (sort === "created_asc") query = query.order("created_at", { ascending: true });
  else query = query.order("created_at", { ascending: false });

  const { data, error, count } = await query.range(from, to);
  if (error) {
    console.error("Shop list query failed", error);
    throw new Error("Unable to load shops.");
  }

  const total = count ?? 0;
  return {
    rows: ((data ?? []) as ShopDbRow[]).map(mapShop),
    total,
    page,
    pageSize,
    totalPages: Math.max(1, Math.ceil(total / pageSize)),
  };
}

export async function getShopById(id: string): Promise<ShopRecord | null> {
  const context = await requireShopPermission("view");
  assertShopScope(context, id);
  const supabase = await createClient();
  const { data, error } = await supabase.from("shops").select(SELECT_FIELDS).eq("id", id).maybeSingle();

  if (error) {
    console.error("Shop detail query failed", error);
    throw new Error("Unable to load shop details.");
  }
  return data ? mapShop(data as ShopDbRow) : null;
}

export async function getShopStats(): Promise<ShopStats> {
  const context = await requireShopPermission("view");
  const supabase = await createClient();

  if (!context.scopeAllShops) {
    const { data, error } = await supabase.from("shops").select("status").eq("id", context.shopId).maybeSingle();
    if (error) throw new Error("Unable to load shop statistics.");
    return {
      total: data ? 1 : 0,
      active: data?.status === "active" ? 1 : 0,
      inactive: data?.status === "inactive" ? 1 : 0,
      suspended: data?.status === "suspended" ? 1 : 0,
    };
  }

  const { data, error } = await supabase.rpc("billnivo_shop_stats");
  if (error) {
    console.error("Shop stats RPC failed", error);
    throw new Error("Unable to load shop statistics.");
  }
  const row = (data ?? {}) as Record<string, number>;
  return {
    total: Number(row.total ?? 0),
    active: Number(row.active ?? 0),
    inactive: Number(row.inactive ?? 0),
    suspended: Number(row.suspended ?? 0),
  };
}

export async function getShopFilterOptions(): Promise<ShopFilterOptions> {
  const context = await requireShopPermission("view");
  const supabase = await createClient();

  if (!context.scopeAllShops) {
    const { data } = await supabase
      .from("shops")
      .select("business_type,city")
      .eq("id", context.shopId)
      .maybeSingle();
    return {
      businessTypes: data?.business_type ? [data.business_type] : [],
      cities: data?.city ? [data.city] : [],
    };
  }

  const { data, error } = await supabase.rpc("billnivo_shop_filter_options");
  if (error) {
    console.error("Shop filter options RPC failed", error);
    return { businessTypes: [], cities: [] };
  }
  const value = (data ?? {}) as { business_types?: string[]; cities?: string[] };
  return {
    businessTypes: value.business_types ?? [],
    cities: value.cities ?? [],
  };
}
```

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
  | "settings"
  | "shops";

export interface PermissionValue {
  key: PermissionKey;
  enabled: boolean;
  canView: boolean;
  canCreate: boolean;
  canUpdate: boolean;
  canDelete: boolean;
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

File: src/types/shop.ts

```ts
export type ShopStatus = "active" | "inactive" | "suspended";
export type ShopPermissionAction = "view" | "create" | "update" | "delete";

export interface ShopPermissions {
  enabled: boolean;
  canView: boolean;
  canCreate: boolean;
  canUpdate: boolean;
  canDelete: boolean;
}

export interface ShopAccessContext {
  userId: string;
  shopUserId: string;
  shopId: string;
  role: string;
  permissions: ShopPermissions;
  scopeAllShops: boolean;
}

export interface ShopRecord {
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
  logoUrl: string | null;
  status: ShopStatus;
  timezone: string;
  createdAt: string;
  updatedAt: string;
}

export interface ShopListResult {
  rows: ShopRecord[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface ShopStats {
  total: number;
  active: number;
  inactive: number;
  suspended: number;
}

export interface ShopFilters {
  query?: string;
  businessType?: string;
  status?: ShopStatus | "all";
  city?: string;
  sort?: "created_desc" | "created_asc" | "name_asc" | "name_desc" | "city_asc";
  page?: number;
  pageSize?: number;
}

export interface ShopFilterOptions {
  businessTypes: string[];
  cities: string[];
}

export interface ShopFormValues {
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
  status: ShopStatus;
  existingLogoUrl?: string | null;
}

export interface ShopActionResult<T = undefined> {
  ok: boolean;
  message: string;
  data?: T;
  fieldErrors?: Record<string, string>;
}
```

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
  { key: "shops", label: "Shops" },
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
  return PERMISSION_OPTIONS.map(({ key }) => {
    const on = enabled.has(key);
    return { key, enabled: on, canView: on, canCreate: on, canUpdate: on, canDelete: on };
  });
}

export function normalizePermissions(values: PermissionValue[]): PermissionValue[] {
  const current = new Map(values.map((item) => [item.key, item]));
  return PERMISSION_OPTIONS.map(({ key }) => {
    const value = current.get(key);
    const enabled = Boolean(value?.enabled);
    return {
      key,
      enabled,
      canView: enabled && Boolean(value?.canView ?? enabled),
      canCreate: enabled && Boolean(value?.canCreate ?? enabled),
      canUpdate: enabled && Boolean(value?.canUpdate ?? enabled),
      canDelete: enabled && Boolean(value?.canDelete ?? enabled),
    };
  });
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

File: src/validations/shop.ts

```ts
import type { ShopFormValues, ShopStatus } from "@/types/shop";

export const SHOP_STATUS_OPTIONS: Array<{ value: ShopStatus; label: string }> = [
  { value: "active", label: "Active" },
  { value: "inactive", label: "Inactive" },
  { value: "suspended", label: "Suspended" },
];

export const BUSINESS_TYPE_OPTIONS = [
  "Retail",
  "Wholesale",
  "Grocery",
  "Apparel",
  "Electronics",
  "Restaurant",
  "Service",
  "Manufacturing",
  "Other",
];

export const CURRENCY_OPTIONS = [
  { value: "INR", label: "INR - Indian Rupee" },
  { value: "USD", label: "USD - US Dollar" },
  { value: "EUR", label: "EUR - Euro" },
  { value: "GBP", label: "GBP - Pound Sterling" },
];

export const TIMEZONE_OPTIONS = [
  { value: "Asia/Kolkata", label: "Asia/Kolkata (UTC +05:30)" },
  { value: "Asia/Dubai", label: "Asia/Dubai (UTC +04:00)" },
  { value: "UTC", label: "UTC" },
];

export function emptyShopValues(): ShopFormValues {
  return {
    name: "",
    ownerName: "",
    businessType: "",
    mobile: "",
    email: "",
    gstNumber: "",
    taxNumber: "",
    address: "",
    city: "",
    state: "",
    country: "India",
    postalCode: "",
    currency: "INR",
    financialYearStart: "April",
    invoicePrefix: "INV",
    timezone: "Asia/Kolkata",
    status: "active",
    existingLogoUrl: null,
  };
}

export function validateShopInput(input: ShopFormValues) {
  const errors: Record<string, string> = {};
  const email = input.email.trim();
  const mobile = input.mobile.trim();
  const gst = input.gstNumber.trim().toUpperCase();
  const postal = input.postalCode.trim();

  if (!input.name.trim()) errors.name = "Shop name is required.";
  if (input.name.trim().length > 140) errors.name = "Shop name must be 140 characters or fewer.";

  if (mobile && !/^\+?[0-9][0-9\s-]{7,18}$/.test(mobile)) {
    errors.mobile = "Enter a valid mobile number.";
  }

  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    errors.email = "Enter a valid email address.";
  }

  if (gst && !/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][A-Z0-9]Z[A-Z0-9]$/.test(gst)) {
    errors.gstNumber = "Enter a valid 15-character GST number.";
  }

  if (postal && !/^[0-9A-Za-z -]{3,12}$/.test(postal)) {
    errors.postalCode = "Enter a valid postal code.";
  }

  if (!input.country.trim()) errors.country = "Country is required.";
  if (!input.currency.trim()) errors.currency = "Currency is required.";
  if (!input.invoicePrefix.trim()) errors.invoicePrefix = "Invoice prefix is required.";
  if (!input.timezone.trim()) errors.timezone = "Timezone is required.";
  if (!SHOP_STATUS_OPTIONS.some((option) => option.value === input.status)) {
    errors.status = "Select a valid status.";
  }

  return errors;
}
```

File: supabase/migrations/20260813_shop_management.sql

```sql
-- ============================================================
-- BILLNIVO - SHOP MANAGEMENT + GRANULAR USER PERMISSIONS
-- Apply after 20260811_shop_user_management.sql
-- ============================================================

alter table public.shop_user_permissions
  add column if not exists can_view boolean not null default false,
  add column if not exists can_create boolean not null default false,
  add column if not exists can_update boolean not null default false,
  add column if not exists can_delete boolean not null default false;

-- Preserve existing module access as full CRUD so existing users do not lose access.
update public.shop_user_permissions
set can_view = enabled,
    can_create = enabled,
    can_update = enabled,
    can_delete = enabled
where enabled = true
  and can_view = false
  and can_create = false
  and can_update = false
  and can_delete = false;

alter table public.shop_user_permissions
  drop constraint if exists shop_user_permissions_permission_key_check;

alter table public.shop_user_permissions
  add constraint shop_user_permissions_permission_key_check
  check (
    permission_key in (
      'dashboard','counters','purchases','stock','pos','customers',
      'expenses','profit','reports','settings','shops'
    )
  );

create index if not exists shops_management_search_idx
  on public.shops using gin (
    (coalesce(name,'') || ' ' || coalesce(owner_name,'') || ' ' ||
     coalesce(mobile,'') || ' ' || coalesce(email,'') || ' ' ||
     coalesce(gst_number,'')) gin_trgm_ops
  );

create index if not exists shops_management_filters_idx
  on public.shops(status, business_type, city, created_at desc);

-- One helper used by RLS. Owner/admin have full Shop Management access.
-- Other roles receive only the explicitly granted feature action.
create or replace function public.billnivo_has_shop_management_access(p_action text)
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
     and sup.permission_key = 'shops'
    where su.user_id = auth.uid()
      and su.is_active = true
      and su.deleted_at is null
      and (
        su.role in ('owner','admin')
        or (
          coalesce(sup.enabled, false) = true
          and case p_action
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

revoke all on function public.billnivo_has_shop_management_access(text) from public;
grant execute on function public.billnivo_has_shop_management_access(text) to authenticated;

-- Replace shop policies with action-aware Shop Management policies.
drop policy if exists billnivo_shops_select on public.shops;
create policy billnivo_shops_select on public.shops
for select to authenticated
using (public.billnivo_has_shop_management_access('view'));

drop policy if exists billnivo_shops_insert on public.shops;
create policy billnivo_shops_insert on public.shops
for insert to authenticated
with check (public.billnivo_has_shop_management_access('create'));

drop policy if exists billnivo_shops_update on public.shops;
create policy billnivo_shops_update on public.shops
for update to authenticated
using (public.billnivo_has_shop_management_access('update'))
with check (public.billnivo_has_shop_management_access('update'));

drop policy if exists billnivo_shops_delete on public.shops;
create policy billnivo_shops_delete on public.shops
for delete to authenticated
using (public.billnivo_has_shop_management_access('delete'));

-- Logo writes use the same feature permissions. Public reads remain provided by the bucket.
drop policy if exists billnivo_shop_management_assets_insert on storage.objects;
create policy billnivo_shop_management_assets_insert on storage.objects
for insert to authenticated
with check (
  bucket_id = 'shop-assets'
  and public.billnivo_has_shop_management_access('create')
);

drop policy if exists billnivo_shop_management_assets_update on storage.objects;
create policy billnivo_shop_management_assets_update on storage.objects
for update to authenticated
using (
  bucket_id = 'shop-assets'
  and public.billnivo_has_shop_management_access('update')
)
with check (
  bucket_id = 'shop-assets'
  and public.billnivo_has_shop_management_access('update')
);

create or replace function public.billnivo_shop_stats()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  result jsonb;
begin
  if not public.billnivo_has_shop_management_access('view') then
    raise exception 'You do not have permission to view shops.';
  end if;

  select jsonb_build_object(
    'total', count(*),
    'active', count(*) filter (where status = 'active'),
    'inactive', count(*) filter (where status = 'inactive'),
    'suspended', count(*) filter (where status = 'suspended')
  ) into result
  from public.shops;

  return result;
end;
$$;

revoke all on function public.billnivo_shop_stats() from public;
grant execute on function public.billnivo_shop_stats() to authenticated;

create or replace function public.billnivo_shop_filter_options()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  result jsonb;
begin
  if not public.billnivo_has_shop_management_access('view') then
    raise exception 'You do not have permission to view shops.';
  end if;

  select jsonb_build_object(
    'business_types', coalesce((select jsonb_agg(value order by value) from (select distinct business_type as value from public.shops where nullif(btrim(business_type),'') is not null) q), '[]'::jsonb),
    'cities', coalesce((select jsonb_agg(value order by value) from (select distinct city as value from public.shops where nullif(btrim(city),'') is not null) q), '[]'::jsonb)
  ) into result;

  return result;
end;
$$;

revoke all on function public.billnivo_shop_filter_options() from public;
grant execute on function public.billnivo_shop_filter_options() to authenticated;

-- Existing user-management RPCs now accept either old boolean values or
-- new {enabled,can_view,can_create,can_update,can_delete} objects.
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
  v_enabled boolean;
begin
  select * into v_actor from public.billnivo_assert_staff_actor();
  if v_actor.shop_id is null then raise exception 'You do not have permission to manage users.'; end if;
  if p_role not in ('owner','admin','manager','cashier','inventory','accountant') then raise exception 'Invalid role.'; end if;
  if p_role = 'owner' and v_actor.role <> 'owner' then raise exception 'Only the owner can assign the owner role.'; end if;
  if p_access_type not in ('password','invitation') then raise exception 'Invalid access type.'; end if;
  if not exists (select 1 from public.branches b where b.id = p_branch_id and b.shop_id = v_actor.shop_id and b.is_active = true) then raise exception 'Invalid branch.'; end if;

  select su.id into v_staff_id from public.shop_users su where su.shop_id = v_actor.shop_id and su.user_id = p_user_id for update;
  if v_staff_id is null then
    insert into public.shop_users (shop_id,branch_id,user_id,full_name,mobile,email,role,is_active,access_type)
    values (v_actor.shop_id,p_branch_id,p_user_id,btrim(p_full_name),nullif(btrim(p_mobile),''),lower(btrim(p_email)),p_role,p_is_active,p_access_type)
    returning id into v_staff_id;
  else
    update public.shop_users set branch_id=p_branch_id,full_name=btrim(p_full_name),mobile=nullif(btrim(p_mobile),''),email=lower(btrim(p_email)),role=p_role,is_active=p_is_active,access_type=p_access_type,deleted_at=null,deleted_by=null where id=v_staff_id;
  end if;

  delete from public.shop_user_permissions where shop_user_id = v_staff_id;
  for v_key, v_value in select * from jsonb_each(coalesce(p_permissions, '{}'::jsonb)) loop
    if v_key in ('dashboard','counters','purchases','stock','pos','customers','expenses','profit','reports','settings','shops') then
      v_enabled := case when jsonb_typeof(v_value) = 'boolean' then (v_value #>> '{}')::boolean else coalesce((v_value->>'enabled')::boolean,false) end;
      insert into public.shop_user_permissions(shop_id,shop_user_id,permission_key,enabled,can_view,can_create,can_update,can_delete)
      values (
        v_actor.shop_id,v_staff_id,v_key,v_enabled,
        case when jsonb_typeof(v_value)='boolean' then v_enabled else coalesce((v_value->>'can_view')::boolean,v_enabled) end,
        case when jsonb_typeof(v_value)='boolean' then v_enabled else coalesce((v_value->>'can_create')::boolean,v_enabled) end,
        case when jsonb_typeof(v_value)='boolean' then v_enabled else coalesce((v_value->>'can_update')::boolean,v_enabled) end,
        case when jsonb_typeof(v_value)='boolean' then v_enabled else coalesce((v_value->>'can_delete')::boolean,v_enabled) end
      );
    end if;
  end loop;
  return v_staff_id;
end;
$$;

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
  v_enabled boolean;
begin
  select * into v_actor from public.billnivo_assert_staff_actor();
  if v_actor.shop_id is null then raise exception 'You do not have permission to manage users.'; end if;
  select * into v_target from public.shop_users where id=p_staff_id and shop_id=v_actor.shop_id and deleted_at is null for update;
  if v_target.id is null then raise exception 'User not found.'; end if;
  if v_target.role='owner' and v_actor.role<>'owner' then raise exception 'Only the owner can edit the owner account.'; end if;
  if p_role='owner' and v_actor.role<>'owner' then raise exception 'Only the owner can assign the owner role.'; end if;
  if v_target.user_id=auth.uid() and p_is_active=false then raise exception 'You cannot deactivate your own account.'; end if;
  if not exists (select 1 from public.branches b where b.id=p_branch_id and b.shop_id=v_actor.shop_id and b.is_active=true) then raise exception 'Invalid branch.'; end if;

  update public.shop_users set full_name=btrim(p_full_name),mobile=nullif(btrim(p_mobile),''),email=lower(btrim(p_email)),role=p_role,branch_id=p_branch_id,is_active=p_is_active,access_type=p_access_type where id=p_staff_id;
  delete from public.shop_user_permissions where shop_user_id=p_staff_id;
  for v_key, v_value in select * from jsonb_each(coalesce(p_permissions, '{}'::jsonb)) loop
    if v_key in ('dashboard','counters','purchases','stock','pos','customers','expenses','profit','reports','settings','shops') then
      v_enabled := case when jsonb_typeof(v_value) = 'boolean' then (v_value #>> '{}')::boolean else coalesce((v_value->>'enabled')::boolean,false) end;
      insert into public.shop_user_permissions(shop_id,shop_user_id,permission_key,enabled,can_view,can_create,can_update,can_delete)
      values (
        v_actor.shop_id,p_staff_id,v_key,v_enabled,
        case when jsonb_typeof(v_value)='boolean' then v_enabled else coalesce((v_value->>'can_view')::boolean,v_enabled) end,
        case when jsonb_typeof(v_value)='boolean' then v_enabled else coalesce((v_value->>'can_create')::boolean,v_enabled) end,
        case when jsonb_typeof(v_value)='boolean' then v_enabled else coalesce((v_value->>'can_update')::boolean,v_enabled) end,
        case when jsonb_typeof(v_value)='boolean' then v_enabled else coalesce((v_value->>'can_delete')::boolean,v_enabled) end
      );
    end if;
  end loop;
end;
$$;
```

## 8. Apply
Place this Markdown file in the same `CodeMD` folder used by `create_billnivo_files_multi_md.php`, then run:

```bash
php create_billnivo_files_multi_md.php ./CodeMD .
```

The installer format in this document intentionally uses exact `File: path` lines followed immediately by fenced code blocks so the existing parser can detect every target file.