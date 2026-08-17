# Billnivo — Runtime Errors, RPC Repair, Product Save Fixes & Common Message UI — Full Implementation

## 1. Existing project audit result

The uploaded project was inspected before preparing these changes. The main runtime failures are not caused by the React pages themselves: the current project tree contains the Dashboard/Reports and Profit & Loss query services, but the corresponding SQL migration files are missing from `supabase/migrations`. The generated CodeMD files contain those RPC definitions, while the installed project does not. Therefore calls to `billnivo_dashboard_summary`, `billnivo_report_data`, and `billnivo_profit_loss_report` can fail at runtime until the repair migrations below are applied.

The Product migration file exists, but Product Management currently hard-fails when `billnivo_product_stats` is unavailable and category create/update writes directly to `categories`. This implementation adds a compatibility fallback for statistics and a tenant-safe `billnivo_save_category` RPC so category writes use the same secure server/database pattern as product writes.

## 2. Confirmed findings

- `src/app/suppliers/9.ts` is the only obvious unwanted generated/source file found by the project scan. It also contains the old malformed purchase date expression, so it should be removed rather than compiled or retained.
- The live `src/components/purchases/purchase-table.tsx` already contains the corrected date expression: `new Date(`${purchase.purchase_date}T00:00:00`)`. No further purchase-table replacement is required.
- The current sidebar already contains separate **Shops**, **Users**, and **Branches** entries and no Settings navigation item.
- `package.json` and the root of `package-lock.json` agree on the declared dependencies. No additional npm package is required for the fixes in this document.
- `src/app/customers/page.tsx` still imports `formatMoney` from a Client Component.
- `src/components/inventory/inventory-stats.tsx` still imports `formatMoney` / `formatNumber` from a Client Component.
- Several modules use different error-page visual designs. The shared `ModuleErrorState` below makes route-level errors consistent.
- The toast system only supports success/error/info. It is extended to a single consistent success/error/warning/info design.
- `src/providers/billnivo-provider.tsx` contains a duplicated nested `if (duplicate)` statement in `updateUser`; it is corrected below.

## 3. One-line cleanup command

Run from the Billnivo project root in PowerShell:

```powershell
Remove-Item -LiteralPath ".\src\app\suppliers\9.ts" -Force -ErrorAction SilentlyContinue
```

## 4. Dependency / verification command

No new library is required. Reinstall exactly from the lockfile and verify the project with this single PowerShell line:

```powershell
npm ci; if ($LASTEXITCODE -eq 0) { npm run lint }; if ($LASTEXITCODE -eq 0) { npm run build }
```

## 5. Database migration order

Apply these three SQL migrations to Supabase before retesting Dashboard, Reports, Profit & Loss, Product statistics, category create/update, and product create/update:

```text
1. supabase/migrations/20260813_dashboard_reports_runtime_repair.sql
2. supabase/migrations/20260813_profit_loss_runtime_repair.sql
3. supabase/migrations/20260813_product_runtime_repair.sql
```

If you use the Supabase CLI, apply them through your normal migration workflow. Do not paste a service-role key into the browser or any `NEXT_PUBLIC_*` variable.

## 6. Files to create / update

- UPDATE FILE: `src/app/branches/error.tsx`
- UPDATE FILE: `src/app/customers/error.tsx`
- UPDATE FILE: `src/app/customers/page.tsx`
- UPDATE FILE: `src/app/dashboard/error.tsx`
- UPDATE FILE: `src/app/error.tsx`
- UPDATE FILE: `src/app/expenses/error.tsx`
- UPDATE FILE: `src/app/inventory/error.tsx`
- UPDATE FILE: `src/app/invoices/error.tsx`
- UPDATE FILE: `src/app/payments/dues/error.tsx`
- UPDATE FILE: `src/app/payments/error.tsx`
- UPDATE FILE: `src/app/products/error.tsx`
- UPDATE FILE: `src/app/profit-loss/error.tsx`
- UPDATE FILE: `src/app/purchases/error.tsx`
- UPDATE FILE: `src/app/reports/error.tsx`
- UPDATE FILE: `src/app/sales/pos/error.tsx`
- UPDATE FILE: `src/app/settings/shop-users/error.tsx`
- UPDATE FILE: `src/app/shops/error.tsx`
- UPDATE FILE: `src/app/suppliers/error.tsx`
- UPDATE FILE: `src/app/users/error.tsx`
- UPDATE FILE: `src/components/inventory/inventory-stats.tsx`
- UPDATE FILE: `src/components/products/categories-manager.tsx`
- UPDATE FILE: `src/components/products/product-form.tsx`
- NEW FILE: `src/components/ui/module-error-state.tsx`
- UPDATE FILE: `src/components/ui/toast.tsx`
- UPDATE FILE: `src/lib/format.ts`
- UPDATE FILE: `src/lib/safe-action-error.ts`
- NEW FILE: `src/lib/supabase-error.ts`
- UPDATE FILE: `src/providers/billnivo-provider.tsx`
- UPDATE FILE: `src/services/dashboard-reports/queries.ts`
- UPDATE FILE: `src/services/products/mutations.ts`
- UPDATE FILE: `src/services/products/queries.ts`
- UPDATE FILE: `src/services/profit-loss/queries.ts`
- NEW FILE: `supabase/migrations/20260813_dashboard_reports_runtime_repair.sql`
- NEW FILE: `supabase/migrations/20260813_product_runtime_repair.sql`
- NEW FILE: `supabase/migrations/20260813_profit_loss_runtime_repair.sql`

## 7. Complete code file-by-file

==================================================
UPDATE FILE: src/app/branches/error.tsx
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
UPDATE FILE: src/app/customers/error.tsx
==================================================

File: src/app/customers/error.tsx

```tsx
"use client";

import { ModuleErrorState } from "@/components/ui/module-error-state";

export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <ModuleErrorState title="Unable to load customers" reset={reset} />;
}
```

==================================================
UPDATE FILE: src/app/customers/page.tsx
==================================================

File: src/app/customers/page.tsx

```tsx
import { CircleDollarSign, Download, Plus, UserCheck, UserPlus, UsersRound } from "lucide-react";
import Link from "next/link";
import { Card } from "@/components/ui/primitives";
import { CustomerFilters } from "@/components/customers/customer-filters";
import { CustomerFormDrawer } from "@/components/customers/customer-form-drawer";
import { CustomerPagination } from "@/components/customers/customer-pagination";
import { CustomerTable } from "@/components/customers/customer-table";
import { formatMoney } from "@/lib/format";
import { getCustomer, getCustomerList, getCustomerStats } from "@/services/customers/queries";
import type { CustomerSort, CustomerStatusFilter } from "@/types/customer";

interface Props {
  searchParams: Promise<{ query?: string; status?: string; sort?: string; page?: string; pageSize?: string; drawer?: string; edit?: string }>;
}

export default async function CustomersPage({ searchParams }: Props) {
  const params = await searchParams;
  const page = Number(params.page || 1);
  const pageSize = Number(params.pageSize || 20);
  const [list, stats, editCustomer] = await Promise.all([
    getCustomerList({ query: params.query, status: (params.status ?? "all") as CustomerStatusFilter, sort: (params.sort ?? "name_asc") as CustomerSort, page, pageSize }),
    getCustomerStats(),
    params.edit ? getCustomer(params.edit) : Promise.resolve(null),
  ]);

  const cards = [
    { label: "Total Customers", value: stats.total_customers.toLocaleString("en-IN"), note: "All time", icon: UsersRound, tone: "text-indigo-600 bg-indigo-50 dark:bg-indigo-500/10 dark:text-indigo-400" },
    { label: "Active Customers", value: stats.active_customers.toLocaleString("en-IN"), note: "Currently active", icon: UserCheck, tone: "text-emerald-600 bg-emerald-50 dark:bg-emerald-500/10 dark:text-emerald-400" },
    { label: "Total Receivable", value: formatMoney(stats.total_receivable), note: "From all customers", icon: CircleDollarSign, tone: "text-orange-600 bg-orange-50 dark:bg-orange-500/10 dark:text-orange-400" },
    { label: "New Customers This Month", value: stats.new_this_month.toLocaleString("en-IN"), note: "Joined this month", icon: UserPlus, tone: "text-rose-600 bg-rose-50 dark:bg-rose-500/10 dark:text-rose-400" },
  ];

  return (
    <div className="mx-auto w-full max-w-[1540px] px-4 py-5 sm:px-6 lg:px-7">
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between"><div><div className="mb-2 text-[10px] text-slate-400">Home <span className="mx-1">›</span> Customers</div><h1 className="text-lg font-semibold tracking-tight">Customers</h1><p className="mt-0.5 text-[10px] text-slate-500">Manage customers, balances and purchase history.</p></div><Link href="/customers?drawer=add" className="inline-flex h-9 items-center justify-center gap-2 rounded-md bg-gradient-to-r from-indigo-600 to-violet-600 px-4 text-xs font-medium text-white shadow-sm"><Plus className="size-3.5" />Add Customer</Link></div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{cards.map(({ label, value, note, icon: Icon, tone }) => <Card key={label} className="flex min-h-[88px] items-center gap-3 p-4"><span className={`grid size-9 place-items-center rounded-full ${tone}`}><Icon className="size-4" /></span><div><p className="text-[10px] text-slate-500">{label}</p><p className="mt-0.5 text-base font-semibold">{value}</p><p className="text-[9px] text-slate-400">{note}</p></div></Card>)}</div>
      <Card className="mt-4 overflow-visible"><div className="flex flex-col gap-3 border-b border-slate-200 p-3 md:flex-row md:items-center md:justify-between dark:border-slate-800"><CustomerFilters /><a href={`/customers/export?${new URLSearchParams(Object.entries(params).filter(([key, value]) => Boolean(value) && ["query", "status", "sort"].includes(key)) as [string, string][]).toString()}`} className="inline-flex h-9 items-center justify-center gap-2 rounded-md border border-slate-200 px-3 text-[10px] font-medium text-slate-600 dark:border-slate-700 dark:text-slate-300"><Download className="size-3.5" />Export</a></div><CustomerTable customers={list.customers} /><CustomerPagination page={list.page} totalPages={list.totalPages} count={list.count} pageSize={list.pageSize} params={params} /></Card>
      <CustomerFormDrawer open={params.drawer === "add" || Boolean(params.edit)} customer={editCustomer} />
    </div>
  );
}
```

==================================================
UPDATE FILE: src/app/dashboard/error.tsx
==================================================

File: src/app/dashboard/error.tsx

```tsx
"use client";

import { ModuleErrorState } from "@/components/ui/module-error-state";

export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <ModuleErrorState title="Unable to load dashboard" reset={reset} />;
}
```

==================================================
UPDATE FILE: src/app/error.tsx
==================================================

File: src/app/error.tsx

```tsx
"use client";

import { ModuleErrorState } from "@/components/ui/module-error-state";
export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) { return <ModuleErrorState reset={reset} />; }
```

==================================================
UPDATE FILE: src/app/expenses/error.tsx
==================================================

File: src/app/expenses/error.tsx

```tsx
"use client";

import { ModuleErrorState } from "@/components/ui/module-error-state";

export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <ModuleErrorState title="Unable to load expenses" reset={reset} />;
}
```

==================================================
UPDATE FILE: src/app/inventory/error.tsx
==================================================

File: src/app/inventory/error.tsx

```tsx
"use client";

import { ModuleErrorState } from "@/components/ui/module-error-state";

export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <ModuleErrorState title="Unable to load inventory" reset={reset} />;
}
```

==================================================
UPDATE FILE: src/app/invoices/error.tsx
==================================================

File: src/app/invoices/error.tsx

```tsx
"use client";

import { ModuleErrorState } from "@/components/ui/module-error-state";

export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <ModuleErrorState title="Unable to load invoices" reset={reset} />;
}
```

==================================================
UPDATE FILE: src/app/payments/dues/error.tsx
==================================================

File: src/app/payments/dues/error.tsx

```tsx
"use client";

import { ModuleErrorState } from "@/components/ui/module-error-state";

export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <ModuleErrorState title="Unable to load receivables and payables" reset={reset} />;
}
```

==================================================
UPDATE FILE: src/app/payments/error.tsx
==================================================

File: src/app/payments/error.tsx

```tsx
"use client";

import { ModuleErrorState } from "@/components/ui/module-error-state";

export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <ModuleErrorState title="Unable to load payments" reset={reset} />;
}
```

==================================================
UPDATE FILE: src/app/products/error.tsx
==================================================

File: src/app/products/error.tsx

```tsx
"use client";

import { ModuleErrorState } from "@/components/ui/module-error-state";

export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <ModuleErrorState title="Unable to load products" reset={reset} />;
}
```

==================================================
UPDATE FILE: src/app/profit-loss/error.tsx
==================================================

File: src/app/profit-loss/error.tsx

```tsx
"use client";

import { ModuleErrorState } from "@/components/ui/module-error-state";

export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <ModuleErrorState title="Unable to load Profit & Loss" reset={reset} />;
}
```

==================================================
UPDATE FILE: src/app/purchases/error.tsx
==================================================

File: src/app/purchases/error.tsx

```tsx
"use client";

import { ModuleErrorState } from "@/components/ui/module-error-state";

export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <ModuleErrorState title="Unable to load purchases" reset={reset} />;
}
```

==================================================
UPDATE FILE: src/app/reports/error.tsx
==================================================

File: src/app/reports/error.tsx

```tsx
"use client";

import { ModuleErrorState } from "@/components/ui/module-error-state";

export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <ModuleErrorState title="Unable to load reports" reset={reset} />;
}
```

==================================================
UPDATE FILE: src/app/sales/pos/error.tsx
==================================================

File: src/app/sales/pos/error.tsx

```tsx
"use client";

import { ModuleErrorState } from "@/components/ui/module-error-state";

export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <ModuleErrorState title="Unable to load POS" reset={reset} />;
}
```

==================================================
UPDATE FILE: src/app/settings/shop-users/error.tsx
==================================================

File: src/app/settings/shop-users/error.tsx

```tsx
"use client";

import { ModuleErrorState } from "@/components/ui/module-error-state";

export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <ModuleErrorState title="Unable to load user settings" reset={reset} />;
}
```

==================================================
UPDATE FILE: src/app/shops/error.tsx
==================================================

File: src/app/shops/error.tsx

```tsx
"use client";

import { ModuleErrorState } from "@/components/ui/module-error-state";

export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <ModuleErrorState title="Unable to load shops" reset={reset} />;
}
```

==================================================
UPDATE FILE: src/app/suppliers/error.tsx
==================================================

File: src/app/suppliers/error.tsx

```tsx
"use client";

import { ModuleErrorState } from "@/components/ui/module-error-state";

export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <ModuleErrorState title="Unable to load suppliers" reset={reset} />;
}
```

==================================================
UPDATE FILE: src/app/users/error.tsx
==================================================

File: src/app/users/error.tsx

```tsx
"use client";

import { ModuleErrorState } from "@/components/ui/module-error-state";

export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <ModuleErrorState title="Unable to load users" reset={reset} />;
}
```

==================================================
UPDATE FILE: src/components/inventory/inventory-stats.tsx
==================================================

File: src/components/inventory/inventory-stats.tsx

```tsx
import {
  AlertTriangle,
  Boxes,
  IndianRupee,
  PackageCheck,
  PackageX,
  TrendingUp,
} from "lucide-react";
import { Card } from "@/components/ui/primitives";
import { formatMoney, formatNumber } from "@/lib/format";
import type { InventoryStats } from "@/types/inventory";

const items = [
  { key: "total_products", label: "Total Products", note: "Active products", icon: PackageCheck },
  { key: "total_stock_units", label: "Total Stock Units", note: "Across all products", icon: Boxes },
  { key: "stock_investment", label: "Stock Investment", note: "At purchase cost", icon: IndianRupee },
  { key: "potential_sales_value", label: "Potential Sales Value", note: "At selling price", icon: TrendingUp },
  { key: "low_stock_count", label: "Low Stock", note: "Needs attention", icon: AlertTriangle },
  { key: "out_of_stock_count", label: "Out of Stock", note: "Currently unavailable", icon: PackageX },
] as const;

export function InventoryStatsCards({ stats }: { stats: InventoryStats }) {
  return (
    <div className="grid grid-cols-2 gap-2.5 md:grid-cols-3 xl:grid-cols-6">
      {items.map((item) => {
        const Icon = item.icon;
        const value = stats[item.key];
        const formatted = item.key.includes("investment") || item.key.includes("value")
          ? formatMoney(value)
          : formatNumber(value, 0);
        return (
          <Card key={item.key} className="p-3.5 shadow-sm">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[9px] font-medium text-slate-400">{item.label}</p>
                <p className="mt-1 truncate text-base font-semibold tracking-tight text-slate-900 dark:text-white">{formatted}</p>
                <p className="mt-1 text-[9px] text-slate-400">{item.note}</p>
              </div>
              <div className="grid size-8 shrink-0 place-items-center rounded-lg bg-indigo-50 text-indigo-600 dark:bg-indigo-500/10 dark:text-indigo-300">
                <Icon className="size-4" />
              </div>
            </div>
          </Card>
        );
      })}
    </div>
  );
}
```

==================================================
UPDATE FILE: src/components/products/categories-manager.tsx
==================================================

File: src/components/products/categories-manager.tsx

```tsx
"use client";

import {
  Check,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import type { CategoryRecord } from "@/types/product";
import {
  createCategoryAction,
  deleteCategoryAction,
  updateCategoryAction,
} from "@/services/products/mutations";
import {
  ProductButton,
  ProductInput,
  ProductToast,
  useProductToast,
} from "@/components/products/product-ui";

export function CategoriesManager({
  categories,
}: {
  categories: CategoryRecord[];
}) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<CategoryRecord | null>(null);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [pending, startTransition] = useTransition();
  const notification = useProductToast();

  const filtered = useMemo(() => {
    const search = query.trim().toLowerCase();

    if (!search) return categories;

    return categories.filter(
      (category) =>
        category.name.toLowerCase().includes(search) ||
        category.description?.toLowerCase().includes(search),
    );
  }, [categories, query]);

  function clearEditor() {
    setAdding(false);
    setEditing(null);
    setName("");
    setDescription("");
  }

  function beginAdd() {
    setEditing(null);
    setAdding(true);
    setName("");
    setDescription("");
  }

  function beginEdit(category: CategoryRecord) {
    setAdding(false);
    setEditing(category);
    setName(category.name);
    setDescription(category.description ?? "");
  }

  function save() {
    startTransition(async () => {
      try {
        const result = editing ? await updateCategoryAction(editing.id, name, description, editing.is_active) : await createCategoryAction(name, description);
        if (result.ok) { notification.success(result.message); clearEditor(); router.refresh(); }
        else notification.error(result.message || "Something went wrong. Please try again.");
      } catch (error) {
        console.error("Category save failed", error);
        notification.error("Something went wrong. Please try again.");
      }
    });
  }

  function remove(category: CategoryRecord) {
    if (
      !window.confirm(
        `Delete category "${category.name}"? Categories currently in use will be archived.`,
      )
    ) {
      return;
    }

    startTransition(async () => {
      const result = await deleteCategoryAction(category.id);

      if (result.ok) {
        notification.success(result.message);
        router.refresh();
      } else {
        notification.error(result.message);
      }
    });
  }

  return (
    <>
      <div className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#0b1d2b]">
        <div className="flex flex-col gap-3 border-b border-slate-200 p-4 dark:border-slate-800 sm:flex-row sm:items-center">
          <div>
            <h2 className="text-sm font-semibold">Manage Categories</h2>
            <p className="mt-1 text-[10px] text-slate-400">
              Organize products into reusable categories.
            </p>
          </div>

          <ProductButton className="sm:ml-auto" onClick={beginAdd}>
            <Plus className="size-3.5" />
            Add Category
          </ProductButton>
        </div>

        {(adding || editing) && (
          <div className="grid gap-2 border-b border-indigo-100 bg-indigo-50/40 p-4 dark:border-indigo-500/20 dark:bg-indigo-500/5 sm:grid-cols-[1fr_2fr_auto]">
            <ProductInput
              placeholder="Category name"
              value={name}
              onChange={(event) => setName(event.target.value)}
            />

            <ProductInput
              placeholder="Description"
              value={description}
              onChange={(event) => setDescription(event.target.value)}
            />

            <div className="flex gap-2">
              <ProductButton loading={pending} onClick={save}>
                <Check className="size-3.5" />
                Save
              </ProductButton>

              <ProductButton
                variant="secondary"
                onClick={clearEditor}
                disabled={pending}
              >
                <X className="size-3.5" />
              </ProductButton>
            </div>
          </div>
        )}

        <div className="border-b border-slate-200 p-3 dark:border-slate-800">
          <div className="relative max-w-sm">
            <Search className="absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-slate-400" />
            <ProductInput
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search categories..."
              className="pl-9"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[620px]">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800">
                {[
                  "Category Name",
                  "Description",
                  "Product Count",
                  "Status",
                  "Edit",
                  "Delete",
                ].map((item) => (
                  <th
                    key={item}
                    className="px-4 py-3 text-left text-[10px] font-semibold text-slate-500"
                  >
                    {item}
                  </th>
                ))}
              </tr>
            </thead>

            <tbody>
              {filtered.map((category) => (
                <tr
                  key={category.id}
                  className="border-b border-slate-100 text-xs last:border-none dark:border-slate-800"
                >
                  <td className="px-4 py-3 font-medium">
                    {category.name}
                  </td>

                  <td className="px-4 py-3 text-slate-500">
                    {category.description || "—"}
                  </td>

                  <td className="px-4 py-3">
                    {category.product_count ?? 0}
                  </td>

                  <td className="px-4 py-3">
                    <span
                      className={
                        category.is_active
                          ? "rounded bg-emerald-50 px-2 py-1 text-[10px] text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-400"
                          : "rounded bg-slate-100 px-2 py-1 text-[10px] text-slate-500 dark:bg-slate-800"
                      }
                    >
                      {category.is_active ? "Active" : "Inactive"}
                    </span>
                  </td>

                  <td className="px-4 py-3">
                    <button
                      onClick={() => beginEdit(category)}
                      className="text-indigo-500"
                    >
                      <Pencil className="size-4" />
                    </button>
                  </td>

                  <td className="px-4 py-3">
                    <button
                      disabled={pending}
                      onClick={() => remove(category)}
                      className="text-red-500 disabled:opacity-50"
                    >
                      <Trash2 className="size-4" />
                    </button>
                  </td>
                </tr>
              ))}

              {!filtered.length && (
                <tr>
                  <td
                    colSpan={6}
                    className="px-4 py-12 text-center text-xs text-slate-400"
                  >
                    No categories found
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {notification.toast && (
        <ProductToast
          {...notification.toast}
          onClose={notification.clear}
        />
      )}
    </>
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

            <label className="mt-3 flex cursor-pointer items-center gap-2 text-xs">
              <input
                type="checkbox"
                checked={values.track_stock}
                onChange={(event) =>
                  setField("track_stock", event.target.checked)
                }
                className="accent-indigo-600"
              />
              Track inventory
            </label>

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
              <label className="flex items-center gap-2 text-xs">
                <input
                  type="checkbox"
                  checked={values.serial_tracking}
                  onChange={(event) => setField("serial_tracking", event.target.checked)}
                  className="accent-indigo-600"
                />
                Serial tracking
              </label>
              <label className="flex items-center gap-2 text-xs">
                <input
                  type="checkbox"
                  checked={values.is_active}
                  onChange={(event) => setField("is_active", event.target.checked)}
                  className="accent-indigo-600"
                />
                Product is active
              </label>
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
NEW FILE: src/components/ui/module-error-state.tsx
==================================================

File: src/components/ui/module-error-state.tsx

```tsx
"use client";

import { AlertCircle, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/primitives";

export function ModuleErrorState({ title = "Unable to load this page", description = "Something went wrong. Please try again.", reset }: { title?: string; description?: string; reset: () => void }) {
  return <div className="grid min-h-[55vh] place-items-center p-6"><div className="w-full max-w-md rounded-xl border border-rose-200 bg-white p-6 text-center shadow-sm dark:border-rose-900/60 dark:bg-[#0b1d2b]"><div className="mx-auto grid size-11 place-items-center rounded-full bg-rose-50 text-rose-500 dark:bg-rose-500/10"><AlertCircle className="size-5"/></div><h2 className="mt-4 text-base font-semibold text-slate-900 dark:text-white">{title}</h2><p className="mt-2 text-xs leading-5 text-slate-500 dark:text-slate-400">{description}</p><Button type="button" className="mt-5" onClick={reset}><RotateCcw className="size-3.5"/>Retry</Button></div></div>;
}
```

==================================================
UPDATE FILE: src/components/ui/toast.tsx
==================================================

File: src/components/ui/toast.tsx

```tsx
"use client";

import { AlertCircle, AlertTriangle, CheckCircle2, Info, X } from "lucide-react";
import { useBillnivo } from "@/providers/billnivo-provider";

const toneStyles = {
  success: { icon: CheckCircle2, border: "border-emerald-200 dark:border-emerald-900/70", iconClass: "text-emerald-500" },
  error: { icon: AlertCircle, border: "border-rose-200 dark:border-rose-900/70", iconClass: "text-rose-500" },
  warning: { icon: AlertTriangle, border: "border-amber-200 dark:border-amber-900/70", iconClass: "text-amber-500" },
  info: { icon: Info, border: "border-sky-200 dark:border-sky-900/70", iconClass: "text-sky-500" },
} as const;

export function ToastViewport() {
  const { toasts, removeToast } = useBillnivo();
  return (
    <div className="fixed right-4 top-4 z-[100] flex w-[min(380px,calc(100vw-2rem))] flex-col gap-2" aria-live="polite">
      {toasts.map((toast) => {
        const config = toneStyles[toast.tone];
        const Icon = config.icon;
        return (
          <div key={toast.id} role={toast.tone === "error" ? "alert" : "status"} className={`flex items-start gap-3 rounded-xl border bg-white p-4 shadow-xl dark:bg-[#0b1d2b] ${config.border}`}>
            <Icon className={`mt-0.5 size-5 shrink-0 ${config.iconClass}`} />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-slate-900 dark:text-white">{toast.title}</p>
              {toast.description ? <p className="mt-0.5 text-xs leading-5 text-slate-500 dark:text-slate-400">{toast.description}</p> : null}
            </div>
            <button type="button" onClick={() => removeToast(toast.id)} className="text-slate-400 hover:text-slate-700 dark:hover:text-white" aria-label="Close notification"><X className="size-4" /></button>
          </div>
        );
      })}
    </div>
  );
}
```

==================================================
UPDATE FILE: src/lib/format.ts
==================================================

File: src/lib/format.ts

```ts
export function formatMoney(value: number | string | null | undefined) {
  const amount = Number(value ?? 0);

  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number.isFinite(amount) ? amount : 0);
}

export function formatNumber(
  value: number | string | null | undefined,
  maximumFractionDigits = 2,
) {
  const amount = Number(value ?? 0);

  return new Intl.NumberFormat("en-IN", {
    maximumFractionDigits,
  }).format(Number.isFinite(amount) ? amount : 0);
}

export function formatDate(
  value: string | Date | null | undefined,
) {
  if (!value) return "—";

  const date = value instanceof Date
    ? value
    : new Date(value.includes("T") ? value : `${value}T00:00:00`);

  if (Number.isNaN(date.getTime())) return "—";

  return new Intl.DateTimeFormat("en-IN", {
    dateStyle: "medium",
  }).format(date);
}
```

==================================================
UPDATE FILE: src/lib/safe-action-error.ts
==================================================

File: src/lib/safe-action-error.ts

```ts
import { logSupabaseError } from "@/lib/supabase-error";

export interface ActionErrorResult {
  ok: false;
  message: string;
  fieldErrors?: Record<string, string>;
}

const USER_SAFE_MESSAGES = [
  "already exists", "is required", "must be", "invalid", "not found",
  "permission", "access denied", "cannot", "too large", "image file",
  "select ", "branch code", "sku", "barcode",
];

export function toUserMessage(error: unknown, fallback = "Something went wrong. Please try again.") {
  if (!(error instanceof Error)) return fallback;
  const message = error.message?.trim();
  if (!message) return fallback;
  const lower = message.toLowerCase();
  return USER_SAFE_MESSAGES.some((text) => lower.includes(text)) ? message : fallback;
}

export function actionFailure(error: unknown, context: string, fallback = "Something went wrong. Please try again."): ActionErrorResult {
  logSupabaseError(context, error);
  return { ok: false, message: toUserMessage(error, fallback) };
}
```

==================================================
NEW FILE: src/lib/supabase-error.ts
==================================================

File: src/lib/supabase-error.ts

```ts
import "server-only";

export interface SupabaseLikeError {
  message?: string;
  code?: string;
  details?: string;
  hint?: string;
}

export function logSupabaseError(context: string, error: unknown) {
  const value = (error ?? {}) as SupabaseLikeError;
  console.error(`[Billnivo] ${context}`, {
    code: value.code ?? null,
    message: value.message ?? String(error ?? "Unknown error"),
    details: value.details ?? null,
    hint: value.hint ?? null,
  });
}

export function isMissingRpc(error: unknown) {
  const value = (error ?? {}) as SupabaseLikeError;
  const message = `${value.message ?? ""} ${value.details ?? ""}`.toLowerCase();
  return value.code === "PGRST202" || value.code === "42883" || message.includes("could not find the function") || message.includes("does not exist");
}
```

==================================================
UPDATE FILE: src/providers/billnivo-provider.tsx
==================================================

File: src/providers/billnivo-provider.tsx

```tsx
"use client";

import {
  createContext,
  ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import {
  BillnivoUser,
  ShopProfile,
  UserFormValues,
} from "@/types";
import {
  initialShopProfile,
  initialUsers,
} from "@/lib/mock-data";
import { createId, delay } from "@/lib/utils";

export type ToastTone = "success" | "error" | "warning" | "info";

export interface ToastMessage {
  id: string;
  title: string;
  description?: string;
  tone: ToastTone;
}

interface BillnivoContextValue {
  users: BillnivoUser[];
  shop: ShopProfile;
  loading: boolean;
  toasts: ToastMessage[];
  addToast: (
    title: string,
    tone?: ToastTone,
    description?: string
  ) => void;
  removeToast: (id: string) => void;
  addUser: (values: UserFormValues) => Promise<BillnivoUser>;
  updateUser: (
    id: string,
    values: UserFormValues
  ) => Promise<BillnivoUser>;
  deleteUser: (id: string) => Promise<void>;
  toggleUserStatus: (id: string) => Promise<void>;
  resetPassword: (id: string) => Promise<void>;
  updateShop: (values: ShopProfile) => Promise<void>;
  getUser: (id: string) => BillnivoUser | undefined;
}

const BillnivoContext =
  createContext<BillnivoContextValue | undefined>(undefined);

const USERS_KEY = "billnivo-users";
const SHOP_KEY = "billnivo-shop";

export function BillnivoProvider({
  children,
}: {
  children: ReactNode;
}) {
  const [users, setUsers] =
    useState<BillnivoUser[]>(initialUsers);
  const [shop, setShop] =
    useState<ShopProfile>(initialShopProfile);
  const [loading, setLoading] = useState(true);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  useEffect(() => {
    try {
      const storedUsers = localStorage.getItem(USERS_KEY);
      const storedShop = localStorage.getItem(SHOP_KEY);

      if (storedUsers) {
        setUsers(JSON.parse(storedUsers));
      }

      if (storedShop) {
        setShop(JSON.parse(storedShop));
      }
    } catch {
      // Invalid localStorage should not prevent the UI from loading.
    } finally {
      window.setTimeout(() => setLoading(false), 450);
    }
  }, []);

  useEffect(() => {
    if (!loading) {
      localStorage.setItem(USERS_KEY, JSON.stringify(users));
    }
  }, [users, loading]);

  useEffect(() => {
    if (!loading) {
      localStorage.setItem(SHOP_KEY, JSON.stringify(shop));
    }
  }, [shop, loading]);

  const addToast = useCallback(
    (
      title: string,
      tone: ToastTone = "success",
      description?: string
    ) => {
      const id = crypto.randomUUID();

      setToasts((current) => [
        ...current,
        { id, title, description, tone },
      ]);

      window.setTimeout(() => {
        setToasts((current) =>
          current.filter((toast) => toast.id !== id)
        );
      }, 3800);
    },
    []
  );

  const removeToast = useCallback((id: string) => {
    setToasts((current) =>
      current.filter((toast) => toast.id !== id)
    );
  }, []);

  const throwMockServerError = (email: string) => {
    if (email.toLowerCase().endsWith("@error.test")) {
      throw new Error(
        "Unable to save user. Please try again."
      );
    }
  };

  const addUser = async (values: UserFormValues) => {
    await delay();
    throwMockServerError(values.email);

    const duplicate = users.some(
      (user) =>
        user.email.toLowerCase() ===
        values.email.toLowerCase()
    );

    if (duplicate) {
      throw new Error("A user with this email already exists.");
    }

    const user: BillnivoUser = {
      id: createId(),
      ...values,
      lastLogin: "Never",
    };

    setUsers((current) => [user, ...current]);
    addToast("User added successfully");

    return user;
  };

  const updateUser = async (
    id: string,
    values: UserFormValues
  ) => {
    await delay();
    throwMockServerError(values.email);

    const duplicate = users.some(
      (user) =>
        user.id !== id &&
        user.email.toLowerCase() ===
          values.email.toLowerCase()
    );

    if (duplicate) {
      throw new Error("A user with this email already exists.");
    }

    const existing = users.find((user) => user.id === id);

    if (!existing) {
      throw new Error("User could not be found.");
    }

    const updated: BillnivoUser = {
      ...existing,
      ...values,
    };

    setUsers((current) =>
      current.map((user) =>
        user.id === id ? updated : user
      )
    );

    addToast("User updated successfully");
    return updated;
  };

  const deleteUser = async (id: string) => {
    await delay(500);

    const user = users.find((item) => item.id === id);

    if (user?.role === "Owner") {
      throw new Error("The owner account cannot be deleted.");
    }

    setUsers((current) =>
      current.filter((user) => user.id !== id)
    );

    addToast("User deleted successfully");
  };

  const toggleUserStatus = async (id: string) => {
    await delay(350);

    setUsers((current) =>
      current.map((user) =>
        user.id === id
          ? {
              ...user,
              status:
                user.status === "Active"
                  ? "Inactive"
                  : "Active",
            }
          : user
      )
    );

    addToast("User status updated successfully");
  };

  const resetPassword = async (id: string) => {
    await delay(500);

    const user = users.find((item) => item.id === id);

    if (!user) {
      throw new Error("User could not be found.");
    }

    addToast(
      "Password reset link created",
      "success",
      `Mock reset instructions created for ${user.email}.`
    );
  };

  const updateShop = async (values: ShopProfile) => {
    await delay();

    if (
      values.email.toLowerCase().endsWith("@error.test")
    ) {
      throw new Error(
        "Unable to save shop details. Please try again."
      );
    }

    setShop(values);
    addToast("Shop details updated successfully");
  };

  const getUser = useCallback(
    (id: string) => users.find((user) => user.id === id),
    [users]
  );

  const value = useMemo(
    () => ({
      users,
      shop,
      loading,
      toasts,
      addToast,
      removeToast,
      addUser,
      updateUser,
      deleteUser,
      toggleUserStatus,
      resetPassword,
      updateShop,
      getUser,
    }),
    [
      users,
      shop,
      loading,
      toasts,
      addToast,
      removeToast,
      getUser,
    ]
  );

  return (
    <BillnivoContext.Provider value={value}>
      {children}
    </BillnivoContext.Provider>
  );
}

export function useBillnivo() {
  const context = useContext(BillnivoContext);

  if (!context) {
    throw new Error(
      "useBillnivo must be used inside BillnivoProvider."
    );
  }

  return context;
}
```

==================================================
UPDATE FILE: src/services/dashboard-reports/queries.ts
==================================================

File: src/services/dashboard-reports/queries.ts

```ts
import "server-only";

import { createClient } from "@/lib/supabase/server";
import { logSupabaseError } from "@/lib/supabase-error";
import { requireDashboardContext, requireReportsContext } from "@/services/dashboard-reports/auth";
import type { BranchOption, DashboardData, DatePreset, ReportInsights, ReportQuery, ReportResult, ReportType } from "@/types/dashboard-reports";

function n(value: unknown) { const x = Number(value ?? 0); return Number.isFinite(x) ? x : 0; }
function s(value: unknown) { return value == null ? "" : String(value); }
function iso(d: Date) { return d.toISOString().slice(0, 10); }

export function resolveReportRange(query: ReportQuery) {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const preset: DatePreset = query.preset ?? "month";
  let start = new Date(today); let end = new Date(today);
  if (preset === "yesterday") { start.setDate(start.getDate() - 1); end = new Date(start); }
  if (preset === "week") { const day = (today.getDay() + 6) % 7; start.setDate(today.getDate() - day); }
  if (preset === "month") { start = new Date(today.getFullYear(), today.getMonth(), 1); end = new Date(today.getFullYear(), today.getMonth() + 1, 0); }
  if (preset === "year") { start = new Date(today.getFullYear(), 0, 1); end = new Date(today.getFullYear(), 11, 31); }
  if (preset === "custom") {
    if (!query.start || !query.end) throw new Error("Select both start and end dates.");
    start = new Date(`${query.start}T00:00:00`); end = new Date(`${query.end}T00:00:00`);
    if (Number.isNaN(start.valueOf()) || Number.isNaN(end.valueOf()) || start > end) throw new Error("Invalid custom date range.");
  }
  return { preset, startDate: iso(start), endDate: iso(end) };
}

export async function getDashboardBranches(): Promise<BranchOption[]> {
  const context = await requireDashboardContext();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("billnivo_dashboard_branches");
  if (error) { logSupabaseError("billnivo_dashboard_branches failed", error); throw new Error("Unable to load branches."); }
  const rows = (Array.isArray(data) ? data : []).map((x) => {
    const r = x as Record<string, unknown>;
    return { id: s(r.id), name: s(r.name), code: r.code == null ? null : s(r.code) };
  }).filter((x) => x.id && x.name);
  return context.branchId ? rows.filter((x) => x.id === context.branchId) : rows;
}

export async function getDashboardData(branch?: string): Promise<DashboardData> {
  const context = await requireDashboardContext();
  const supabase = await createClient();
  const branchId = context.branchId ?? branch ?? null;
  const { data, error } = await supabase.rpc("billnivo_dashboard_summary", { p_branch_id: branchId });
  if (error) {
    logSupabaseError("billnivo_dashboard_summary failed", error);
    throw new Error("Unable to load dashboard data. Please try again.");
  }
  const raw = (data ?? {}) as Record<string, unknown>;
  const metric = (key: string) => {
    const x = (raw[key] ?? {}) as Record<string, unknown>;
    return { value: n(x.value), previous: n(x.previous), changePercent: x.change_percent == null ? null : n(x.change_percent) };
  };
  const product = (v: unknown) => { const x = v as Record<string, unknown>; return { id: x.id == null ? null : s(x.id), name: s(x.name), sku: x.sku == null ? null : s(x.sku), quantity: n(x.quantity), revenue: n(x.revenue), stock: n(x.stock), minimumStock: n(x.minimum_stock) }; };
  return {
    shopName: s(raw.shop_name || "Billnivo"), branchName: raw.branch_name == null ? null : s(raw.branch_name), generatedAt: s(raw.generated_at || new Date().toISOString()),
    todaySales: metric("today_sales"), todayProfit: metric("today_profit"), todayExpenses: metric("today_expenses"), todayInvoices: metric("today_invoices"),
    customerDue: n(raw.customer_due), supplierDue: n(raw.supplier_due), stockInvestment: n(raw.stock_investment), totalProducts: n(raw.total_products), lowStockCount: n(raw.low_stock_count), outOfStockCount: n(raw.out_of_stock_count),
    salesTrend: (Array.isArray(raw.sales_trend) ? raw.sales_trend : []).map((v) => { const x = v as Record<string, unknown>; return { date: s(x.date), label: s(x.label), sales: n(x.sales), profit: n(x.profit) }; }),
    paymentBreakdown: (Array.isArray(raw.payment_breakdown) ? raw.payment_breakdown : []).map((v) => { const x = v as Record<string, unknown>; return { method: s(x.method), amount: n(x.amount), percentage: n(x.percentage) }; }),
    recentInvoices: (Array.isArray(raw.recent_invoices) ? raw.recent_invoices : []).map((v) => { const x = v as Record<string, unknown>; return { id: s(x.id), invoiceNumber: s(x.invoice_number), customer: s(x.customer), amount: n(x.amount), paymentMethod: s(x.payment_method), paymentStatus: s(x.payment_status), invoiceDate: s(x.invoice_date) }; }),
    topProducts: (Array.isArray(raw.top_products) ? raw.top_products : []).map(product), lowStockProducts: (Array.isArray(raw.low_stock_products) ? raw.low_stock_products : []).map(product), outOfStockProducts: (Array.isArray(raw.out_of_stock_products) ? raw.out_of_stock_products : []).map(product),
    alerts: (Array.isArray(raw.alerts) ? raw.alerts : []).map((v) => { const x = v as Record<string, unknown>; return { type: s(x.type) as "low_stock" | "customer_due" | "supplier_due", title: s(x.title), detail: s(x.detail), amount: n(x.amount), count: n(x.count), href: s(x.href) }; }),
  };
}

const REPORT_TYPES: ReportType[] = ["sales","purchases","inventory","stock_investment","product_sales","customer_sales","payment_modes","expenses","customer_due","supplier_due","profit_loss"];
export async function getReport(query: ReportQuery): Promise<ReportResult> {
  const context = await requireReportsContext();
  const range = resolveReportRange(query);
  const type = REPORT_TYPES.includes(query.type as ReportType) ? query.type as ReportType : "sales";
  const branchId = context.branchId ?? query.branch ?? null;
  const page = Math.max(1, Math.floor(query.page ?? 1));
  const pageSize = Math.min(1000, Math.max(10, Math.floor(query.pageSize ?? 10)));
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("billnivo_report_data", {
    p_report_type: type,
    p_start_date: range.startDate,
    p_end_date: range.endDate,
    p_branch_id: branchId,
    p_search: query.search?.trim() || null,
    p_sort: query.sort || null,
    p_direction: query.direction ?? "desc",
    p_page: page,
    p_page_size: pageSize,
  });
  if (error) { logSupabaseError("billnivo_report_data failed", error); throw new Error("Unable to load report data. Please try again."); }
  const raw = (data ?? {}) as Record<string, unknown>;
  const total = n(raw.total);
  return {
    type, title: s(raw.title || "Report"), startDate: s(raw.start_date || range.startDate), endDate: s(raw.end_date || range.endDate), branchId, branchName: raw.branch_name == null ? null : s(raw.branch_name),
    columns: Array.isArray(raw.columns) ? raw.columns as ReportResult["columns"] : [], summary: Array.isArray(raw.summary) ? raw.summary as ReportResult["summary"] : [], rows: Array.isArray(raw.rows) ? raw.rows as ReportResult["rows"] : [], total, page, pageSize, totalPages: Math.max(1, Math.ceil(total / pageSize)), generatedAt: s(raw.generated_at || new Date().toISOString()),
  };
}

export async function getReportInsights(query: ReportQuery): Promise<ReportInsights> {
  const context = await requireReportsContext();
  const range = resolveReportRange(query);
  const branchId = context.branchId ?? query.branch ?? null;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("billnivo_report_insights", { p_start_date: range.startDate, p_end_date: range.endDate, p_branch_id: branchId });
  if (error) { console.error("billnivo_report_insights failed", error); throw new Error("Unable to load report charts."); }
  const raw = (data ?? {}) as Record<string, unknown>;
  return {
    trend: (Array.isArray(raw.trend) ? raw.trend : []).map((v) => { const x=v as Record<string,unknown>; return { date:s(x.date),label:s(x.label),sales:n(x.sales),profit:n(x.profit) }; }),
    paymentBreakdown: (Array.isArray(raw.payment_breakdown) ? raw.payment_breakdown : []).map((v) => { const x=v as Record<string,unknown>; return { method:s(x.method),amount:n(x.amount),percentage:n(x.percentage) }; }),
  };
}
```

==================================================
UPDATE FILE: src/services/products/mutations.ts
==================================================

File: src/services/products/mutations.ts

```ts
"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { logSupabaseError } from "@/lib/supabase-error";
import { requireProductManager } from "@/services/products/auth";
import { productFormDataToValues, validateProduct } from "@/validations/product";
import type { ActionResult } from "@/types/product";

function friendlyError(message: string) {
  const value = message.toLowerCase();
  if (value.includes("sku") && (value.includes("duplicate") || value.includes("unique"))) return "SKU already exists";
  if (value.includes("barcode") && (value.includes("duplicate") || value.includes("unique"))) return "Barcode already exists";
  if (value.includes("permission")) return "You do not have permission to perform this action.";
  if (value.includes("category")) return "Selected category is not available for this shop.";
  if (value.includes("brand")) return "Selected brand is not available for this shop.";
  if (value.includes("unit")) return "Selected unit is not available for this shop.";
  if (value.includes("supplier")) return "Selected supplier is not available for this shop.";
  if (value.includes("required") || value.includes("must be") || value.includes("cannot") || value.includes("invalid")) return message;
  return "Something went wrong. Please try again.";
}

async function uploadProductImage(image: File | null, shopId: string) {
  if (!image || image.size === 0) return null;
  if (!["image/jpeg", "image/png", "image/webp"].includes(image.type)) {
    throw new Error("Product image must be PNG, JPG or WEBP.");
  }
  if (image.size > 2 * 1024 * 1024) throw new Error("Product image must be 2 MB or smaller.");

  const supabase = await createClient();
  const extension = image.name.split(".").pop()?.toLowerCase() || "jpg";
  const path = `${shopId}/${crypto.randomUUID()}.${extension}`;
  const { error } = await supabase.storage.from("product-images").upload(path, image, {
    cacheControl: "3600",
    upsert: false,
    contentType: image.type,
  });
  if (error) throw new Error("Unable to upload product image.");
  const { data } = supabase.storage.from("product-images").getPublicUrl(path);
  return { url: data.publicUrl, path };
}

async function removeUploadedImage(path: string | null) {
  if (!path) return;
  const supabase = await createClient();
  await supabase.storage.from("product-images").remove([path]);
}

async function saveProduct(id: string | null, formData: FormData): Promise<ActionResult> {
  let uploadedPath: string | null = null;
  try {
    const context = await requireProductManager();
    const values = productFormDataToValues(formData);
    const validation = validateProduct(values);
    if (!validation.data) {
      return { ok: false, message: "Please correct the highlighted fields.", fieldErrors: validation.errors };
    }

    const image = formData.get("image");
    const uploaded = image instanceof File && image.size > 0
      ? await uploadProductImage(image, context.shopId)
      : null;
    uploadedPath = uploaded?.path ?? null;

    const supabase = await createClient();
    const payload = {
      ...validation.data,
      image_url: uploaded?.url ?? null,
      replace_image: Boolean(uploaded),
    };

    const { data, error } = await supabase.rpc("billnivo_save_product", {
      p_product_id: id,
      p_payload: payload,
    });

    if (error) {
      await removeUploadedImage(uploadedPath);
      logSupabaseError("billnivo_save_product failed", error);
      return { ok: false, message: friendlyError(error.message) };
    }

    const result = (data ?? {}) as { id?: string; mode?: string };
    revalidatePath("/products");
    revalidatePath("/products/categories");
    if (result.id) {
      revalidatePath(`/products/${result.id}`);
      revalidatePath(`/products/${result.id}/edit`);
    }

    return {
      ok: true,
      id: result.id,
      message: id ? "Product updated successfully" : "Product added successfully",
    };
  } catch (error) {
    await removeUploadedImage(uploadedPath);
    return { ok: false, message: friendlyError(error instanceof Error ? error.message : "Unable to save product") };
  }
}

export async function createProductAction(formData: FormData) {
  return saveProduct(null, formData);
}

export async function updateProductAction(id: string, formData: FormData) {
  return saveProduct(id, formData);
}

export async function setProductActiveAction(id: string, active: boolean): Promise<ActionResult> {
  try {
    await requireProductManager();
    const supabase = await createClient();
    const { error } = await supabase.rpc("billnivo_set_product_active", {
      p_product_id: id,
      p_active: active,
    });
    if (error) return { ok: false, message: friendlyError(error.message) };
    revalidatePath("/products");
    revalidatePath(`/products/${id}`);
    return { ok: true, message: active ? "Product activated successfully" : "Product archived successfully" };
  } catch (error) {
    return { ok: false, message: friendlyError(error instanceof Error ? error.message : "Unable to update product status") };
  }
}

export async function deleteProductAction(id: string): Promise<ActionResult> {
  try {
    await requireProductManager();
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("billnivo_delete_or_archive_product", { p_product_id: id });
    if (error) return { ok: false, message: friendlyError(error.message) };
    const result = (data ?? {}) as { action?: "deleted" | "archived" };
    revalidatePath("/products");
    return {
      ok: true,
      message: result.action === "deleted" ? "Product deleted successfully" : "Product archived successfully",
    };
  } catch (error) {
    return { ok: false, message: friendlyError(error instanceof Error ? error.message : "Unable to delete product") };
  }
}

export async function createCategoryAction(name: string, description: string): Promise<ActionResult> {
  try {
    const { shopId } = await requireProductManager();
    const trimmedName = name.trim();
    if (!trimmedName) return { ok: false, message: "Category name is required" };
    const supabase = await createClient();
    const { error } = await supabase.rpc("billnivo_save_category", { p_category_id: null, p_name: trimmedName, p_description: description.trim() || null, p_is_active: true });
    if (error) { logSupabaseError("billnivo_save_category create failed", error); return { ok: false, message: error.code === "23505" || error.message.toLowerCase().includes("already exists") ? "Category already exists" : friendlyError(error.message) }; }
    revalidatePath("/products/categories");
    revalidatePath("/products");
    return { ok: true, message: "Category added successfully" };
  } catch (error) {
    return { ok: false, message: friendlyError(error instanceof Error ? error.message : "Unable to add category") };
  }
}

export async function updateCategoryAction(
  id: string,
  name: string,
  description: string,
  isActive: boolean,
): Promise<ActionResult> {
  try {
    const { shopId } = await requireProductManager();
    if (!name.trim()) return { ok: false, message: "Category name is required" };
    const supabase = await createClient();
    const { error } = await supabase.rpc("billnivo_save_category", { p_category_id: id, p_name: name.trim(), p_description: description.trim() || null, p_is_active: isActive });
    if (error) { logSupabaseError("billnivo_save_category update failed", error); return { ok: false, message: error.code === "23505" || error.message.toLowerCase().includes("already exists") ? "Category already exists" : friendlyError(error.message) }; }
    revalidatePath("/products/categories");
    revalidatePath("/products");
    return { ok: true, message: "Category updated successfully" };
  } catch (error) {
    return { ok: false, message: friendlyError(error instanceof Error ? error.message : "Unable to update category") };
  }
}

export async function deleteCategoryAction(id: string): Promise<ActionResult> {
  try {
    await requireProductManager();
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("billnivo_delete_or_archive_category", { p_category_id: id });
    if (error) return { ok: false, message: friendlyError(error.message) };
    const result = (data ?? {}) as { action?: "deleted" | "archived" };
    revalidatePath("/products/categories");
    revalidatePath("/products");
    return {
      ok: true,
      message: result.action === "deleted" ? "Category deleted successfully" : "Category is in use and was archived instead",
    };
  } catch (error) {
    return { ok: false, message: friendlyError(error instanceof Error ? error.message : "Unable to delete category") };
  }
}

function parseCsvLine(line: string) {
  const cells: string[] = [];
  let value = "";
  let quoted = false;
  for (let index = 0; index < line.length; index += 1) {
    const char = line[index];
    if (char === '"') {
      if (quoted && line[index + 1] === '"') {
        value += '"';
        index += 1;
      } else {
        quoted = !quoted;
      }
    } else if (char === "," && !quoted) {
      cells.push(value);
      value = "";
    } else {
      value += char;
    }
  }
  cells.push(value);
  return cells;
}

export async function importProductsAction(formData: FormData): Promise<ActionResult> {
  try {
    const { shopId } = await requireProductManager();
    const file = formData.get("file");
    if (!(file instanceof File) || !file.size) return { ok: false, message: "Select a CSV file to import" };
    if (file.size > 5 * 1024 * 1024) return { ok: false, message: "CSV file must be 5 MB or smaller" };

    const text = await file.text();
    const lines = text.split(/\r?\n/).filter((line) => line.trim().length > 0);
    if (lines.length < 2) return { ok: false, message: "CSV file does not contain product rows" };

    const headers = parseCsvLine(lines[0]).map((value) => value.trim().toLowerCase());
    for (const required of ["name", "selling_price"]) {
      if (!headers.includes(required)) return { ok: false, message: `CSV is missing required column "${required}"` };
    }

    const supabase = await createClient();
    const [{ data: categories }, { data: brands }, { data: units }, { data: suppliers }] = await Promise.all([
      supabase.from("categories").select("id,name").eq("shop_id", shopId),
      supabase.from("brands").select("id,name").eq("shop_id", shopId),
      supabase.from("units").select("id,name").eq("shop_id", shopId),
      supabase.from("suppliers").select("id,name").eq("shop_id", shopId),
    ]);
    const lookup = (rows: Array<{ id: string; name: string }> | null) => new Map((rows ?? []).map((row) => [row.name.trim().toLowerCase(), row.id]));
    const categoryMap = lookup(categories);
    const brandMap = lookup(brands);
    const unitMap = lookup(units);
    const supplierMap = lookup(suppliers);

    const rows: Record<string, unknown>[] = [];
    for (const [rowIndex, line] of lines.slice(1).entries()) {
      const cells = parseCsvLine(line);
      const row = Object.fromEntries(headers.map((header, index) => [header, cells[index]?.trim() ?? ""]));
      if (!row.name) continue;
      const sellingPrice = Number(row.selling_price);
      if (!Number.isFinite(sellingPrice) || sellingPrice <= 0) {
        return { ok: false, message: `Invalid selling price on CSV row ${rowIndex + 2}` };
      }
      rows.push({
        name: row.name,
        sku: row.sku || null,
        barcode: row.barcode || null,
        description: row.description || null,
        purchase_price: Number(row.purchase_price || 0),
        selling_price: sellingPrice,
        mrp: row.mrp ? Number(row.mrp) : null,
        tax_rate: Number(row.tax_rate || 0),
        opening_stock: Number(row.opening_stock || 0),
        minimum_stock: Number(row.minimum_stock || 0),
        track_stock: row.track_stock?.toLowerCase() !== "false",
        is_active: row.is_active?.toLowerCase() !== "false",
        category_id: row.category ? categoryMap.get(row.category.toLowerCase()) ?? null : null,
        brand_id: row.brand ? brandMap.get(row.brand.toLowerCase()) ?? null : null,
        unit_id: row.unit ? unitMap.get(row.unit.toLowerCase()) ?? null : null,
        supplier_id: row.supplier ? supplierMap.get(row.supplier.toLowerCase()) ?? null : null,
        batch_number: row.batch_number || null,
        expiry_date: row.expiry_date || null,
        serial_tracking: row.serial_tracking?.toLowerCase() === "true",
      });
    }

    if (!rows.length) return { ok: false, message: "No valid products were found in the CSV" };
    if (rows.length > 1000) return { ok: false, message: "Import supports up to 1,000 products per file" };

    const { data, error } = await supabase.rpc("billnivo_import_products", { p_rows: rows });
    if (error) return { ok: false, message: friendlyError(error.message) };
    revalidatePath("/products");
    return { ok: true, message: `${Number(data ?? rows.length)} products imported successfully` };
  } catch (error) {
    return { ok: false, message: friendlyError(error instanceof Error ? error.message : "Unable to import products") };
  }
}
```

==================================================
UPDATE FILE: src/services/products/queries.ts
==================================================

File: src/services/products/queries.ts

```ts
import "server-only";

import { createClient } from "@/lib/supabase/server";
import { isMissingRpc, logSupabaseError } from "@/lib/supabase-error";
import { requireShopContext } from "@/services/products/auth";
import type {
  CategoryRecord,
  LookupOption,
  ProductDetail,
  ProductFilters,
  ProductFormOptions,
  ProductListItem,
  ProductListResult,
  ProductStats,
} from "@/types/product";

function cleanText(value?: string) {
  const text = value?.trim() ?? "";
  return text.length ? text : null;
}

export async function getProductList(filters: ProductFilters): Promise<ProductListResult> {
  await requireShopContext();
  const supabase = await createClient();
  const page = Math.max(1, filters.page ?? 1);
  const pageSize = Math.min(100, Math.max(5, filters.pageSize ?? 10));

  const { data, error } = await supabase.rpc("billnivo_product_list", {
    p_query: cleanText(filters.query),
    p_category_id: cleanText(filters.category),
    p_brand_id: cleanText(filters.brand),
    p_stock: filters.stock ?? "all",
    p_active: filters.active ?? "all",
    p_sort: filters.sort ?? "newest",
    p_page: page,
    p_page_size: pageSize,
  });

  if (error) throw new Error("Unable to load products.");

  const payload = (data ?? {}) as {
    products?: ProductListItem[];
    count?: number;
    page?: number;
    page_size?: number;
    total_pages?: number;
  };

  return {
    products: payload.products ?? [],
    count: Number(payload.count ?? 0),
    page: Number(payload.page ?? page),
    pageSize: Number(payload.page_size ?? pageSize),
    totalPages: Math.max(1, Number(payload.total_pages ?? 1)),
  };
}

export async function getProductStats(): Promise<ProductStats> {
  const { shopId } = await requireShopContext();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("billnivo_product_stats");
  if (!error) {
    const payload = (data ?? {}) as Record<string, unknown>;
    return { totalProducts: Number(payload.total_products ?? 0), inventoryValue: Number(payload.inventory_value ?? 0), lowStock: Number(payload.low_stock ?? 0), outOfStock: Number(payload.out_of_stock ?? 0) };
  }
  logSupabaseError("billnivo_product_stats failed", error);
  if (!isMissingRpc(error)) throw new Error("Unable to load product statistics.");

  // Compatibility fallback so the Products page still loads before the repair migration is applied.
  const { data: rows, error: fallbackError } = await supabase.from("products").select("purchase_price,current_stock,minimum_stock,track_stock,is_active").eq("shop_id", shopId);
  if (fallbackError) { logSupabaseError("product statistics fallback failed", fallbackError); throw new Error("Unable to load product statistics."); }
  return (rows ?? []).reduce<ProductStats>((stats, row) => {
    if (!row.is_active) return stats;
    const stock = Number(row.current_stock ?? 0);
    const minimum = Number(row.minimum_stock ?? 0);
    stats.totalProducts += 1;
    stats.inventoryValue += Number(row.purchase_price ?? 0) * stock;
    if (row.track_stock && stock <= 0) stats.outOfStock += 1;
    else if (row.track_stock && stock <= minimum) stats.lowStock += 1;
    return stats;
  }, { totalProducts: 0, inventoryValue: 0, lowStock: 0, outOfStock: 0 });
}

async function getLookup(
  table: "categories" | "brands" | "units" | "suppliers",
  shopId: string,
): Promise<LookupOption[]> {
  const supabase = await createClient();
  let query = supabase.from(table).select("id,name").eq("shop_id", shopId).eq("is_active", true).order("name");
  const { data, error } = await query;
  if (error) throw new Error(`Unable to load ${table}.`);
  return (data ?? []) as LookupOption[];
}

export async function getProductFormOptions(): Promise<ProductFormOptions> {
  const { shopId } = await requireShopContext();
  const [categories, brands, units, suppliers] = await Promise.all([
    getLookup("categories", shopId),
    getLookup("brands", shopId),
    getLookup("units", shopId),
    getLookup("suppliers", shopId),
  ]);
  return { categories, brands, units, suppliers };
}

export async function getProductById(id: string): Promise<ProductDetail | null> {
  const { shopId } = await requireShopContext();
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("products")
    .select(`
      id,shop_id,category_id,brand_id,unit_id,name,sku,barcode,description,image_url,
      purchase_price,selling_price,mrp,tax_rate,opening_stock,current_stock,minimum_stock,
      track_stock,is_active,batch_number,expiry_date,serial_tracking,created_at,updated_at,
      category:categories(id,name),brand:brands(id,name),unit:units(id,name)
    `)
    .eq("id", id)
    .eq("shop_id", shopId)
    .maybeSingle();

  if (error) throw new Error("Unable to load product.");
  if (!data) return null;

  const { data: supplierLink, error: supplierError } = await supabase
    .from("product_suppliers")
    .select("supplier:suppliers(id,name)")
    .eq("product_id", id)
    .eq("shop_id", shopId)
    .limit(1)
    .maybeSingle();

  if (supplierError) throw new Error("Unable to load product supplier.");

  const supplier = supplierLink?.supplier && !Array.isArray(supplierLink.supplier)
    ? (supplierLink.supplier as LookupOption)
    : Array.isArray(supplierLink?.supplier)
      ? ((supplierLink.supplier[0] as LookupOption | undefined) ?? null)
      : null;

  return { ...(data as unknown as ProductListItem), supplier };
}

export async function getCategories(): Promise<CategoryRecord[]> {
  await requireShopContext();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("billnivo_category_list");
  if (error) throw new Error("Unable to load categories.");
  return (data ?? []) as CategoryRecord[];
}

export async function getBarcodeProducts(ids?: string[]) {
  const { shopId } = await requireShopContext();
  const supabase = await createClient();
  let query = supabase
    .from("products")
    .select("id,name,sku,barcode,selling_price")
    .eq("shop_id", shopId)
    .eq("is_active", true)
    .order("name");
  if (ids?.length) query = query.in("id", ids);
  const { data, error } = await query.limit(200);
  if (error) throw new Error("Unable to load barcode products.");
  return data ?? [];
}
```

==================================================
UPDATE FILE: src/services/profit-loss/queries.ts
==================================================

File: src/services/profit-loss/queries.ts

```ts
import "server-only";

import { createClient } from "@/lib/supabase/server";
import { logSupabaseError } from "@/lib/supabase-error";
import { requireProfitLossContext } from "@/services/profit-loss/auth";
import type { BranchOption, ProfitLossQuery, ProfitLossReport } from "@/types/profit-loss";

function isoDate(date: Date) {
  return date.toISOString().slice(0, 10);
}

export function resolveDateRange(query: ProfitLossQuery) {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const preset = query.preset ?? "month";
  let start = new Date(today);
  let end = new Date(today);

  if (preset === "week") {
    const day = (today.getDay() + 6) % 7;
    start.setDate(today.getDate() - day);
  } else if (preset === "month") {
    start = new Date(today.getFullYear(), today.getMonth(), 1);
    end = new Date(today.getFullYear(), today.getMonth() + 1, 0);
  } else if (preset === "year") {
    start = new Date(today.getFullYear(), 0, 1);
    end = new Date(today.getFullYear(), 11, 31);
  } else if (preset === "custom") {
    if (!query.start || !query.end) throw new Error("Select both start and end dates.");
    start = new Date(`${query.start}T00:00:00`);
    end = new Date(`${query.end}T00:00:00`);
    if (Number.isNaN(start.valueOf()) || Number.isNaN(end.valueOf())) {
      throw new Error("Invalid custom date range.");
    }
    if (start > end) throw new Error("Start date cannot be after end date.");
  }

  return { preset, startDate: isoDate(start), endDate: isoDate(end) };
}

function num(value: unknown) {
  const parsed = Number(value ?? 0);
  return Number.isFinite(parsed) ? parsed : 0;
}

function normalizeReport(raw: Record<string, unknown>): ProfitLossReport {
  const summary = (raw.summary ?? {}) as Record<string, unknown>;
  const previous = (raw.previousPeriod ?? raw.previous_period ?? {}) as Record<string, unknown>;
  const comparison = (raw.comparison ?? {}) as Record<string, unknown>;
  const normalizeSummary = (x: Record<string, unknown>) => ({
    revenue: num(x.revenue), cogs: num(x.cogs), grossProfit: num(x.grossProfit ?? x.gross_profit),
    grossMargin: num(x.grossMargin ?? x.gross_margin), expenses: num(x.expenses),
    netProfit: num(x.netProfit ?? x.net_profit), netMargin: num(x.netMargin ?? x.net_margin),
    invoiceCount: num(x.invoiceCount ?? x.invoice_count), unitsSold: num(x.unitsSold ?? x.units_sold),
  });
  return {
    shopName: String(raw.shopName ?? raw.shop_name ?? "Billnivo"),
    startDate: String(raw.startDate ?? raw.start_date ?? ""),
    endDate: String(raw.endDate ?? raw.end_date ?? ""),
    branchId: (raw.branchId ?? raw.branch_id ?? null) as string | null,
    summary: normalizeSummary(summary),
    previousPeriod: normalizeSummary(previous),
    comparison: {
      revenue: comparison.revenue == null ? null : num(comparison.revenue),
      grossProfit: comparison.grossProfit == null && comparison.gross_profit == null ? null : num(comparison.grossProfit ?? comparison.gross_profit),
      expenses: comparison.expenses == null ? null : num(comparison.expenses),
      netProfit: comparison.netProfit == null && comparison.net_profit == null ? null : num(comparison.netProfit ?? comparison.net_profit),
    },
    trend: Array.isArray(raw.trend) ? raw.trend.map((v) => {
      const x = v as Record<string, unknown>;
      return { label: String(x.label ?? ""), date: String(x.date ?? ""), revenue: num(x.revenue), grossProfit: num(x.grossProfit ?? x.gross_profit), expenses: num(x.expenses), netProfit: num(x.netProfit ?? x.net_profit) };
    }) : [],
    expenseBreakdown: Array.isArray(raw.expenseBreakdown ?? raw.expense_breakdown) ? ((raw.expenseBreakdown ?? raw.expense_breakdown) as unknown[]).map((v) => {
      const x = v as Record<string, unknown>;
      return { categoryId: (x.categoryId ?? x.category_id ?? null) as string | null, category: String(x.category ?? "Uncategorized"), amount: num(x.amount), percentage: num(x.percentage) };
    }) : [],
    topProducts: normalizeProducts(raw.topProducts ?? raw.top_products),
    lowProfitProducts: normalizeProducts(raw.lowProfitProducts ?? raw.low_profit_products),
    generatedAt: String(raw.generatedAt ?? raw.generated_at ?? new Date().toISOString()),
  };
}

function normalizeProducts(value: unknown) {
  if (!Array.isArray(value)) return [];
  return value.map((v) => {
    const x = v as Record<string, unknown>;
    return { productId: (x.productId ?? x.product_id ?? null) as string | null, product: String(x.product ?? "Unknown product"), sku: (x.sku ?? null) as string | null, unitsSold: num(x.unitsSold ?? x.units_sold), revenue: num(x.revenue), cogs: num(x.cogs), profit: num(x.profit), margin: num(x.margin) };
  });
}

export async function getProfitLossReport(query: ProfitLossQuery): Promise<ProfitLossReport> {
  const context = await requireProfitLossContext();
  const range = resolveDateRange(query);
  const supabase = await createClient();

  const branchId = context.branchId ?? query.branch ?? null;
  const { data, error } = await supabase.rpc("billnivo_profit_loss_report", {
    p_start_date: range.startDate,
    p_end_date: range.endDate,
    p_branch_id: branchId,
  });
  if (error) {
    logSupabaseError("billnivo_profit_loss_report failed", error);
    throw new Error("Unable to calculate Profit & Loss. Please try again.");
  }
  return normalizeReport((data ?? {}) as Record<string, unknown>);
}

export async function getProfitLossBranches(): Promise<BranchOption[]> {
  const context = await requireProfitLossContext();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("billnivo_profit_loss_branches");
  if (error) {
    logSupabaseError("profit-loss branches failed", error);
    throw new Error("Unable to load branches.");
  }
  const branches = Array.isArray(data) ? data : [];
  const normalized = branches.map((row) => {
    const value = row as Record<string, unknown>;
    return { id: String(value.id ?? ""), name: String(value.name ?? "") };
  }).filter((row) => row.id && row.name);
  return context.branchId ? normalized.filter((row) => row.id === context.branchId) : normalized;
}
```

==================================================
NEW FILE: supabase/migrations/20260813_dashboard_reports_runtime_repair.sql
==================================================

File: supabase/migrations/20260813_dashboard_reports_runtime_repair.sql

```sql
-- Billnivo Dashboard & Reports
-- Read-only reporting functions. No dashboard/report storage tables are created.

create index if not exists invoices_shop_branch_date_report_idx on public.invoices(shop_id, branch_id, invoice_date desc) where status = 'completed';
create index if not exists invoice_items_shop_invoice_product_report_idx on public.invoice_items(shop_id, invoice_id, product_id);
create index if not exists payments_shop_branch_date_report_idx on public.payments(shop_id, branch_id, payment_date desc) where status = 'completed';
create index if not exists purchases_shop_branch_date_report_idx on public.purchases(shop_id, branch_id, purchase_date desc) where status = 'completed';
create index if not exists expenses_shop_branch_date_report_idx on public.expenses(shop_id, branch_id, expense_date desc);
create index if not exists products_shop_stock_report_idx on public.products(shop_id, is_active, current_stock, minimum_stock);

create or replace function public.billnivo_dashboard_branches()
returns table(id uuid, name text, code text)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user uuid := auth.uid();
  v_shop uuid;
  v_branch uuid;
  v_role text;
begin
  if v_user is null then raise exception 'Authentication required'; end if;
  select su.shop_id, su.branch_id, su.role into v_shop, v_branch, v_role
  from public.shop_users su where su.user_id=v_user and su.is_active=true order by su.created_at limit 1;
  if v_shop is null then raise exception 'No active shop membership'; end if;
  if v_branch is not null then
    return query select b.id, b.name::text, b.code::text from public.branches b where b.id=v_branch and b.shop_id=v_shop and b.is_active=true;
  else
    return query select b.id, b.name::text, b.code::text from public.branches b where b.shop_id=v_shop and b.is_active=true order by b.is_main desc,b.name;
  end if;
end;$$;

create or replace function public.billnivo_dashboard_summary(p_branch_id uuid default null)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user uuid := auth.uid(); v_shop uuid; v_member_branch uuid; v_role text; v_branch uuid; v_shop_name text; v_branch_name text;
  v_today date := current_date; v_yesterday date := current_date-1;
  sales_today numeric:=0; sales_prev numeric:=0; profit_today numeric:=0; profit_prev numeric:=0; expense_today numeric:=0; expense_prev numeric:=0; inv_today bigint:=0; inv_prev bigint:=0;
  customer_due numeric:=0; supplier_due numeric:=0; stock_investment numeric:=0; total_products bigint:=0; low_count bigint:=0; out_count bigint:=0;
  sales_trend jsonb:='[]'; pay_break jsonb:='[]'; recent jsonb:='[]'; top_products jsonb:='[]'; low_products jsonb:='[]'; out_products jsonb:='[]'; alerts jsonb:='[]';
  cogs_today numeric:=0; cogs_prev numeric:=0;
begin
  if v_user is null then raise exception 'Authentication required'; end if;
  select su.shop_id,su.branch_id,su.role into v_shop,v_member_branch,v_role from public.shop_users su where su.user_id=v_user and su.is_active=true order by su.created_at limit 1;
  if v_shop is null then raise exception 'No active shop membership'; end if;
  if v_role not in ('owner','admin','manager','cashier','inventory','accountant') then raise exception 'Permission denied'; end if;
  v_branch := coalesce(v_member_branch,p_branch_id);
  if v_member_branch is not null and p_branch_id is not null and p_branch_id<>v_member_branch then raise exception 'Branch access denied'; end if;
  if v_branch is not null and not exists(select 1 from public.branches b where b.id=v_branch and b.shop_id=v_shop and b.is_active=true) then raise exception 'Invalid branch'; end if;
  select s.name into v_shop_name from public.shops s where s.id=v_shop;
  if v_branch is not null then select b.name into v_branch_name from public.branches b where b.id=v_branch; end if;

  select coalesce(sum(i.total_amount),0),count(*) into sales_today,inv_today from public.invoices i where i.shop_id=v_shop and i.status='completed' and i.payment_status<>'refunded' and i.invoice_date::date=v_today and (v_branch is null or i.branch_id=v_branch);
  select coalesce(sum(i.total_amount),0),count(*) into sales_prev,inv_prev from public.invoices i where i.shop_id=v_shop and i.status='completed' and i.payment_status<>'refunded' and i.invoice_date::date=v_yesterday and (v_branch is null or i.branch_id=v_branch);
  select coalesce(sum(e.amount),0) into expense_today from public.expenses e where e.shop_id=v_shop and e.expense_date=v_today and (v_branch is null or e.branch_id=v_branch);
  select coalesce(sum(e.amount),0) into expense_prev from public.expenses e where e.shop_id=v_shop and e.expense_date=v_yesterday and (v_branch is null or e.branch_id=v_branch);
  select coalesce(sum(ii.quantity*ii.cost_price),0) into cogs_today from public.invoice_items ii join public.invoices i on i.id=ii.invoice_id where ii.shop_id=v_shop and i.status='completed' and i.payment_status<>'refunded' and i.invoice_date::date=v_today and (v_branch is null or i.branch_id=v_branch);
  select coalesce(sum(ii.quantity*ii.cost_price),0) into cogs_prev from public.invoice_items ii join public.invoices i on i.id=ii.invoice_id where ii.shop_id=v_shop and i.status='completed' and i.payment_status<>'refunded' and i.invoice_date::date=v_yesterday and (v_branch is null or i.branch_id=v_branch);
  profit_today := sales_today-cogs_today-expense_today; profit_prev:=sales_prev-cogs_prev-expense_prev;

  select coalesce(sum(i.due_amount),0) into customer_due from public.invoices i where i.shop_id=v_shop and i.status='completed' and i.due_amount>0 and (v_branch is null or i.branch_id=v_branch);
  select coalesce(sum(p.due_amount),0) into supplier_due from public.purchases p where p.shop_id=v_shop and p.status='completed' and p.due_amount>0 and (v_branch is null or p.branch_id=v_branch);
  select coalesce(sum(pr.current_stock*pr.purchase_price),0),count(*),count(*) filter(where pr.track_stock and pr.current_stock>0 and pr.current_stock<=pr.minimum_stock),count(*) filter(where pr.track_stock and pr.current_stock<=0)
    into stock_investment,total_products,low_count,out_count from public.products pr where pr.shop_id=v_shop and pr.is_active=true;

  select coalesce(jsonb_agg(jsonb_build_object('date',x.d,'label',to_char(x.d,'DD Mon'),'sales',x.sales,'profit',x.profit) order by x.d),'[]'::jsonb) into sales_trend
  from (select d::date d,coalesce((select sum(i.total_amount) from public.invoices i where i.shop_id=v_shop and i.status='completed' and i.payment_status<>'refunded' and i.invoice_date::date=d and (v_branch is null or i.branch_id=v_branch)),0) sales,
    coalesce((select sum(i.total_amount) from public.invoices i where i.shop_id=v_shop and i.status='completed' and i.payment_status<>'refunded' and i.invoice_date::date=d and (v_branch is null or i.branch_id=v_branch)),0)
    -coalesce((select sum(ii.quantity*ii.cost_price) from public.invoice_items ii join public.invoices i on i.id=ii.invoice_id where ii.shop_id=v_shop and i.status='completed' and i.payment_status<>'refunded' and i.invoice_date::date=d and (v_branch is null or i.branch_id=v_branch)),0)
    -coalesce((select sum(e.amount) from public.expenses e where e.shop_id=v_shop and e.expense_date=d and (v_branch is null or e.branch_id=v_branch)),0) profit
    from generate_series(v_today-6,v_today,'1 day') d) x;

  with methods as (select p.payment_method method,sum(p.amount) amount from public.payments p where p.shop_id=v_shop and p.status='completed' and p.payment_method<>'credit' and p.payment_date::date=v_today and (v_branch is null or p.branch_id=v_branch) group by p.payment_method union all select 'credit',coalesce(sum(i.due_amount),0) from public.invoices i where i.shop_id=v_shop and i.status='completed' and i.payment_status<>'refunded' and i.invoice_date::date=v_today and (v_branch is null or i.branch_id=v_branch) having coalesce(sum(i.due_amount),0)>0), totals as(select coalesce(sum(amount),0) t from methods)
  select coalesce(jsonb_agg(jsonb_build_object('method',m.method,'amount',m.amount,'percentage',case when t.t=0 then 0 else round(m.amount*100/t.t,2) end) order by m.amount desc),'[]'::jsonb) into pay_break from methods m cross join totals t;

  select coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) into recent from (select i.id,i.invoice_number,coalesce(c.name,'Walk-in Customer') customer,i.total_amount amount,coalesce((select string_agg(distinct p.payment_method,', ') from public.payments p where p.invoice_id=i.id and p.status='completed'),'credit') payment_method,i.payment_status,i.invoice_date from public.invoices i left join public.customers c on c.id=i.customer_id where i.shop_id=v_shop and i.status='completed' and (v_branch is null or i.branch_id=v_branch) order by i.invoice_date desc limit 5) x;
  select coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) into top_products from (select ii.product_id id,ii.product_name name,max(ii.sku) sku,sum(ii.quantity) quantity,sum(ii.line_total) revenue from public.invoice_items ii join public.invoices i on i.id=ii.invoice_id where ii.shop_id=v_shop and i.status='completed' and i.payment_status<>'refunded' and i.invoice_date>=now()-interval '30 days' and (v_branch is null or i.branch_id=v_branch) group by ii.product_id,ii.product_name order by sum(ii.quantity) desc limit 5) x;
  select coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) into low_products from (select p.id,p.name,p.sku,p.current_stock stock,p.minimum_stock from public.products p where p.shop_id=v_shop and p.is_active=true and p.track_stock and p.current_stock>0 and p.current_stock<=p.minimum_stock order by p.current_stock asc limit 5) x;
  select coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) into out_products from (select p.id,p.name,p.sku,p.current_stock stock,p.minimum_stock from public.products p where p.shop_id=v_shop and p.is_active=true and p.track_stock and p.current_stock<=0 order by p.name limit 5) x;
  alerts:=jsonb_build_array(
    jsonb_build_object('type','low_stock','title','Low Stock Alert','detail',low_count||' products are low on stock.','count',low_count,'href','/inventory?status=low_stock'),
    jsonb_build_object('type','customer_due','title','Customer Payment Due','detail','Outstanding from customers','amount',customer_due,'href','/payments/dues?tab=customers'),
    jsonb_build_object('type','supplier_due','title','Supplier Payment Due','detail','Outstanding to suppliers','amount',supplier_due,'href','/payments/dues?tab=suppliers')
  );
  return jsonb_build_object('shop_name',v_shop_name,'branch_name',v_branch_name,'generated_at',now(),
    'today_sales',jsonb_build_object('value',sales_today,'previous',sales_prev,'change_percent',case when sales_prev=0 then null else round((sales_today-sales_prev)*100/sales_prev,2) end),
    'today_profit',jsonb_build_object('value',profit_today,'previous',profit_prev,'change_percent',case when profit_prev=0 then null else round((profit_today-profit_prev)*100/abs(profit_prev),2) end),
    'today_expenses',jsonb_build_object('value',expense_today,'previous',expense_prev,'change_percent',case when expense_prev=0 then null else round((expense_today-expense_prev)*100/expense_prev,2) end),
    'today_invoices',jsonb_build_object('value',inv_today,'previous',inv_prev,'change_percent',case when inv_prev=0 then null else round((inv_today-inv_prev)*100.0/inv_prev,2) end),
    'customer_due',customer_due,'supplier_due',supplier_due,'stock_investment',stock_investment,'total_products',total_products,'low_stock_count',low_count,'out_of_stock_count',out_count,
    'sales_trend',sales_trend,'payment_breakdown',pay_break,'recent_invoices',recent,'top_products',top_products,'low_stock_products',low_products,'out_of_stock_products',out_products,'alerts',alerts);
end;$$;

create or replace function public.billnivo_report_data(
  p_report_type text,
  p_start_date date,
  p_end_date date,
  p_branch_id uuid default null,
  p_search text default null,
  p_sort text default null,
  p_direction text default 'desc',
  p_page integer default 1,
  p_page_size integer default 10
) returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user uuid:=auth.uid();v_shop uuid;v_member_branch uuid;v_role text;v_branch uuid;v_branch_name text;
  v_type text:=lower(coalesce(p_report_type,'sales'));v_dir text:=case when lower(p_direction)='asc' then 'asc' else 'desc' end;v_sort text;v_limit int:=least(1000,greatest(10,coalesce(p_page_size,10)));v_offset int:=(greatest(1,coalesce(p_page,1))-1)*least(1000,greatest(10,coalesce(p_page_size,10)));
  q text;v_total bigint:=0;v_rows jsonb:='[]';v_columns jsonb:='[]';v_summary jsonb:='[]';v_title text:='Report';
  v_revenue numeric:=0; v_cogs numeric:=0; v_expenses numeric:=0; v_gross_profit numeric:=0; v_net_profit numeric:=0;
begin
  if v_user is null then raise exception 'Authentication required'; end if;
  if p_start_date is null or p_end_date is null or p_start_date>p_end_date then raise exception 'Invalid date range'; end if;
  select su.shop_id,su.branch_id,su.role into v_shop,v_member_branch,v_role from public.shop_users su where su.user_id=v_user and su.is_active=true order by su.created_at limit 1;
  if v_shop is null then raise exception 'No active shop membership'; end if;
  if v_role not in ('owner','admin','manager','accountant') then raise exception 'Permission denied'; end if;
  v_branch:=coalesce(v_member_branch,p_branch_id);
  if v_member_branch is not null and p_branch_id is not null and p_branch_id<>v_member_branch then raise exception 'Branch access denied'; end if;
  if v_branch is not null and not exists(select 1 from public.branches b where b.id=v_branch and b.shop_id=v_shop and b.is_active=true) then raise exception 'Invalid branch'; end if;
  if v_branch is not null then select name into v_branch_name from public.branches where id=v_branch; end if;

  if v_type='sales' then
    v_title:='Sales Report';v_columns:='[{"key":"invoice_number","label":"Invoice","kind":"text"},{"key":"invoice_date","label":"Date","kind":"date"},{"key":"customer","label":"Customer"},{"key":"payment","label":"Payment"},{"key":"amount","label":"Amount","kind":"money"},{"key":"due","label":"Due","kind":"money"},{"key":"status","label":"Status","kind":"status"}]';
    select jsonb_build_array(jsonb_build_object('key','sales','label','Total Sales','value',coalesce(sum(total_amount),0),'kind','money'),jsonb_build_object('key','profit','label','Gross Profit','value',coalesce(sum(total_amount),0)-coalesce((select sum(ii.quantity*ii.cost_price) from public.invoice_items ii join public.invoices x on x.id=ii.invoice_id where ii.shop_id=v_shop and x.status='completed' and x.payment_status<>'refunded' and x.invoice_date::date between p_start_date and p_end_date and (v_branch is null or x.branch_id=v_branch)),0),'kind','money'),jsonb_build_object('key','count','label','Total Invoices','value',count(*),'kind','number'),jsonb_build_object('key','aov','label','Avg. Order Value','value',case when count(*)=0 then 0 else sum(total_amount)/count(*) end,'kind','money')) into v_summary from public.invoices i where i.shop_id=v_shop and i.status='completed' and i.payment_status<>'refunded' and i.invoice_date::date between p_start_date and p_end_date and (v_branch is null or i.branch_id=v_branch);
    v_sort:=case p_sort when 'invoice_number' then 'invoice_number' when 'invoice_date' then 'invoice_date' when 'customer' then 'customer' when 'amount' then 'amount' when 'due' then 'due' else 'invoice_date' end;
    q:=format($Q$select coalesce(max(__total),0),coalesce(jsonb_agg(to_jsonb(t)-'__total'),'[]'::jsonb) from (select i.id,i.invoice_number,i.invoice_date,coalesce(c.name,'Walk-in Customer') customer,coalesce((select string_agg(distinct p.payment_method,', ') from public.payments p where p.invoice_id=i.id and p.status='completed'),'credit') payment,i.total_amount amount,i.due_amount due,i.payment_status status,count(*) over() __total from public.invoices i left join public.customers c on c.id=i.customer_id where i.shop_id=$1 and i.status='completed' and i.payment_status<>'refunded' and i.invoice_date::date between $2 and $3 and ($4 is null or i.branch_id=$4) and ($5 is null or i.invoice_number ilike '%%'||$5||'%%' or c.name ilike '%%'||$5||'%%') order by %I %s limit $6 offset $7)t$Q$,v_sort,v_dir);
  elsif v_type='purchases' then
    v_title:='Purchase Report';v_columns:='[{"key":"purchase_number","label":"Purchase"},{"key":"purchase_date","label":"Date","kind":"date"},{"key":"supplier","label":"Supplier"},{"key":"amount","label":"Amount","kind":"money"},{"key":"paid","label":"Paid","kind":"money"},{"key":"due","label":"Due","kind":"money"},{"key":"status","label":"Status","kind":"status"}]';
    select jsonb_build_array(jsonb_build_object('key','purchases','label','Total Purchases','value',coalesce(sum(total_amount),0),'kind','money'),jsonb_build_object('key','paid','label','Paid','value',coalesce(sum(paid_amount),0),'kind','money'),jsonb_build_object('key','due','label','Supplier Due','value',coalesce(sum(due_amount),0),'kind','money'),jsonb_build_object('key','count','label','Purchases','value',count(*),'kind','number')) into v_summary from public.purchases p where p.shop_id=v_shop and p.status='completed' and p.purchase_date between p_start_date and p_end_date and (v_branch is null or p.branch_id=v_branch);
    v_sort:=case p_sort when 'purchase_number' then 'purchase_number' when 'purchase_date' then 'purchase_date' when 'supplier' then 'supplier' when 'amount' then 'amount' when 'due' then 'due' else 'purchase_date' end;
    q:=format($Q$select coalesce(max(__total),0),coalesce(jsonb_agg(to_jsonb(t)-'__total'),'[]'::jsonb) from (select p.id,p.purchase_number,p.purchase_date,s.name supplier,p.total_amount amount,p.paid_amount paid,p.due_amount due,p.payment_status status,count(*) over() __total from public.purchases p join public.suppliers s on s.id=p.supplier_id where p.shop_id=$1 and p.status='completed' and p.purchase_date between $2 and $3 and ($4 is null or p.branch_id=$4) and ($5 is null or p.purchase_number ilike '%%'||$5||'%%' or p.supplier_invoice_number ilike '%%'||$5||'%%' or s.name ilike '%%'||$5||'%%') order by %I %s limit $6 offset $7)t$Q$,v_sort,v_dir);
  elsif v_type in ('inventory','stock_investment') then
    v_title:=case when v_type='inventory' then 'Inventory Report' else 'Stock Investment Report' end;v_columns:='[{"key":"name","label":"Product"},{"key":"sku","label":"SKU"},{"key":"stock","label":"Current Stock","kind":"number"},{"key":"minimum","label":"Minimum","kind":"number"},{"key":"purchase_price","label":"Purchase Cost","kind":"money"},{"key":"selling_price","label":"Selling Price","kind":"money"},{"key":"investment","label":"Investment","kind":"money"},{"key":"status","label":"Status","kind":"status"}]';
    select jsonb_build_array(jsonb_build_object('key','products','label','Total Products','value',count(*),'kind','number'),jsonb_build_object('key','units','label','Stock Units','value',coalesce(sum(current_stock),0),'kind','number'),jsonb_build_object('key','investment','label','Stock Investment','value',coalesce(sum(current_stock*purchase_price),0),'kind','money'),jsonb_build_object('key','low','label','Low / Out Stock','value',count(*) filter(where track_stock and current_stock<=minimum_stock),'kind','number')) into v_summary from public.products where shop_id=v_shop and is_active=true;
    v_sort:=case p_sort when 'name' then 'name' when 'sku' then 'sku' when 'stock' then 'stock' when 'purchase_price' then 'purchase_price' when 'selling_price' then 'selling_price' when 'investment' then 'investment' else case when v_type='stock_investment' then 'investment' else 'name' end end;
    q:=format($Q$select coalesce(max(__total),0),coalesce(jsonb_agg(to_jsonb(t)-'__total'),'[]'::jsonb) from (select p.id,p.name,p.sku,p.current_stock stock,p.minimum_stock minimum,p.purchase_price,p.selling_price,p.current_stock*p.purchase_price investment,case when not p.track_stock then 'Not Tracked' when p.current_stock<=0 then 'Out of Stock' when p.current_stock<=p.minimum_stock then 'Low Stock' else 'In Stock' end status,count(*) over() __total from public.products p where p.shop_id=$1 and p.is_active=true and ($5 is null or p.name ilike '%%'||$5||'%%' or p.sku ilike '%%'||$5||'%%' or p.barcode ilike '%%'||$5||'%%') order by %I %s limit $6 offset $7)t$Q$,v_sort,v_dir);
  elsif v_type='product_sales' then
    v_title:='Product-wise Sales Report';v_columns:='[{"key":"product","label":"Product"},{"key":"sku","label":"SKU"},{"key":"units","label":"Units Sold","kind":"number"},{"key":"revenue","label":"Revenue","kind":"money"},{"key":"profit","label":"Profit","kind":"money"},{"key":"margin","label":"Margin","kind":"number"}]';
    select jsonb_build_array(jsonb_build_object('key','revenue','label','Product Revenue','value',coalesce(sum(i.total_amount),0),'kind','money'),jsonb_build_object('key','units','label','Units Sold','value',coalesce((select sum(ii.quantity) from public.invoice_items ii join public.invoices x on x.id=ii.invoice_id where ii.shop_id=v_shop and x.status='completed' and x.payment_status<>'refunded' and x.invoice_date::date between p_start_date and p_end_date and (v_branch is null or x.branch_id=v_branch)),0),'kind','number')) into v_summary from public.invoices i where i.shop_id=v_shop and i.status='completed' and i.payment_status<>'refunded' and i.invoice_date::date between p_start_date and p_end_date and (v_branch is null or i.branch_id=v_branch);
    v_sort:=case p_sort when 'product' then 'product' when 'sku' then 'sku' when 'units' then 'units' when 'revenue' then 'revenue' when 'profit' then 'profit' when 'margin' then 'margin' else 'revenue' end;
    q:=format($Q$select coalesce(max(__total),0),coalesce(jsonb_agg(to_jsonb(t)-'__total'),'[]'::jsonb) from (select min(ii.product_id::text) id,ii.product_name product,max(ii.sku) sku,sum(ii.quantity) units,sum(ii.line_total-ii.tax_amount) revenue,sum((ii.line_total-ii.tax_amount)-(ii.quantity*ii.cost_price)) profit,case when sum(ii.line_total-ii.tax_amount)=0 then 0 else round(sum((ii.line_total-ii.tax_amount)-(ii.quantity*ii.cost_price))*100/sum(ii.line_total-ii.tax_amount),2) end margin,count(*) over() __total from public.invoice_items ii join public.invoices i on i.id=ii.invoice_id where ii.shop_id=$1 and i.status='completed' and i.payment_status<>'refunded' and i.invoice_date::date between $2 and $3 and ($4 is null or i.branch_id=$4) and ($5 is null or ii.product_name ilike '%%'||$5||'%%' or ii.sku ilike '%%'||$5||'%%') group by ii.product_id,ii.product_name order by %I %s limit $6 offset $7)t$Q$,v_sort,v_dir);
  elsif v_type='customer_sales' then
    v_title:='Customer-wise Sales Report';v_columns:='[{"key":"customer","label":"Customer"},{"key":"mobile","label":"Mobile"},{"key":"invoices","label":"Invoices","kind":"number"},{"key":"sales","label":"Sales","kind":"money"},{"key":"paid","label":"Paid","kind":"money"},{"key":"due","label":"Due","kind":"money"}]';
    v_summary:=jsonb_build_array();v_sort:=case p_sort when 'customer' then 'customer' when 'invoices' then 'invoices' when 'sales' then 'sales' when 'paid' then 'paid' when 'due' then 'due' else 'sales' end;
    q:=format($Q$select coalesce(max(__total),0),coalesce(jsonb_agg(to_jsonb(t)-'__total'),'[]'::jsonb) from (select coalesce(c.id::text,'walk-in') id,coalesce(c.name,'Walk-in Customer') customer,c.mobile,count(i.id) invoices,sum(i.total_amount) sales,sum(i.paid_amount) paid,sum(i.due_amount) due,count(*) over() __total from public.invoices i left join public.customers c on c.id=i.customer_id where i.shop_id=$1 and i.status='completed' and i.payment_status<>'refunded' and i.invoice_date::date between $2 and $3 and ($4 is null or i.branch_id=$4) and ($5 is null or coalesce(c.name,'Walk-in Customer') ilike '%%'||$5||'%%' or c.mobile ilike '%%'||$5||'%%') group by c.id,c.name,c.mobile order by %I %s limit $6 offset $7)t$Q$,v_sort,v_dir);
  elsif v_type='payment_modes' then
    v_title:='Payment Mode Report';v_columns:='[{"key":"method","label":"Payment Mode"},{"key":"transactions","label":"Transactions","kind":"number"},{"key":"amount","label":"Amount","kind":"money"},{"key":"share","label":"Share %","kind":"number"}]';
    v_summary:=jsonb_build_array();v_sort:=case p_sort when 'method' then 'method' when 'transactions' then 'transactions' when 'amount' then 'amount' when 'share' then 'share' else 'amount' end;
    q:=format($Q$select coalesce(max(__total),0),coalesce(jsonb_agg(to_jsonb(t)-'__total'),'[]'::jsonb) from (select p.payment_method method,count(*) transactions,sum(p.amount) amount,round(sum(p.amount)*100/nullif(sum(sum(p.amount)) over(),0),2) share,count(*) over() __total from public.payments p where p.shop_id=$1 and p.status='completed' and p.payment_date::date between $2 and $3 and ($4 is null or p.branch_id=$4) and ($5 is null or p.payment_method ilike '%%'||$5||'%%' or p.payment_number ilike '%%'||$5||'%%') group by p.payment_method order by %I %s limit $6 offset $7)t$Q$,v_sort,v_dir);
  elsif v_type='expenses' then
    v_title:='Expense Report';v_columns:='[{"key":"date","label":"Date","kind":"date"},{"key":"title","label":"Expense"},{"key":"category","label":"Category"},{"key":"method","label":"Payment Mode"},{"key":"amount","label":"Amount","kind":"money"}]';
    select jsonb_build_array(jsonb_build_object('key','expenses','label','Total Expenses','value',coalesce(sum(amount),0),'kind','money'),jsonb_build_object('key','count','label','Expense Count','value',count(*),'kind','number')) into v_summary from public.expenses e where e.shop_id=v_shop and e.expense_date between p_start_date and p_end_date and (v_branch is null or e.branch_id=v_branch);
    v_sort:=case p_sort when 'date' then 'date' when 'title' then 'title' when 'category' then 'category' when 'method' then 'method' when 'amount' then 'amount' else 'date' end;
    q:=format($Q$select coalesce(max(__total),0),coalesce(jsonb_agg(to_jsonb(t)-'__total'),'[]'::jsonb) from (select e.id,e.expense_date date,e.title,coalesce(ec.name,'Uncategorized') category,e.payment_method method,e.amount,count(*) over() __total from public.expenses e left join public.expense_categories ec on ec.id=e.category_id where e.shop_id=$1 and e.expense_date between $2 and $3 and ($4 is null or e.branch_id=$4) and ($5 is null or e.title ilike '%%'||$5||'%%' or ec.name ilike '%%'||$5||'%%') order by %I %s limit $6 offset $7)t$Q$,v_sort,v_dir);
  elsif v_type='customer_due' then
    v_title:='Customer Due Report';v_columns:='[{"key":"customer","label":"Customer"},{"key":"mobile","label":"Mobile"},{"key":"invoices","label":"Invoices","kind":"number"},{"key":"total","label":"Invoice Total","kind":"money"},{"key":"paid","label":"Paid","kind":"money"},{"key":"due","label":"Outstanding","kind":"money"}]';
    v_summary:=jsonb_build_array();v_sort:=case p_sort when 'customer' then 'customer' when 'invoices' then 'invoices' when 'total' then 'total' when 'paid' then 'paid' when 'due' then 'due' else 'due' end;
    q:=format($Q$select coalesce(max(__total),0),coalesce(jsonb_agg(to_jsonb(t)-'__total'),'[]'::jsonb) from (select c.id,c.name customer,c.mobile,count(i.id) invoices,sum(i.total_amount) total,sum(i.paid_amount) paid,sum(i.due_amount) due,count(*) over() __total from public.customers c join public.invoices i on i.customer_id=c.id and i.shop_id=c.shop_id where c.shop_id=$1 and i.status='completed' and i.due_amount>0 and i.invoice_date::date between $2 and $3 and ($4 is null or i.branch_id=$4) and ($5 is null or c.name ilike '%%'||$5||'%%' or c.mobile ilike '%%'||$5||'%%') group by c.id,c.name,c.mobile order by %I %s limit $6 offset $7)t$Q$,v_sort,v_dir);
  elsif v_type='supplier_due' then
    v_title:='Supplier Due Report';v_columns:='[{"key":"supplier","label":"Supplier"},{"key":"mobile","label":"Mobile"},{"key":"purchases","label":"Purchases","kind":"number"},{"key":"total","label":"Purchase Total","kind":"money"},{"key":"paid","label":"Paid","kind":"money"},{"key":"due","label":"Outstanding","kind":"money"}]';
    v_summary:=jsonb_build_array();v_sort:=case p_sort when 'supplier' then 'supplier' when 'purchases' then 'purchases' when 'total' then 'total' when 'paid' then 'paid' when 'due' then 'due' else 'due' end;
    q:=format($Q$select coalesce(max(__total),0),coalesce(jsonb_agg(to_jsonb(t)-'__total'),'[]'::jsonb) from (select s.id,s.name supplier,s.mobile,count(p.id) purchases,sum(p.total_amount) total,sum(p.paid_amount) paid,sum(p.due_amount) due,count(*) over() __total from public.suppliers s join public.purchases p on p.supplier_id=s.id and p.shop_id=s.shop_id where s.shop_id=$1 and p.status='completed' and p.due_amount>0 and p.purchase_date between $2 and $3 and ($4 is null or p.branch_id=$4) and ($5 is null or s.name ilike '%%'||$5||'%%' or s.mobile ilike '%%'||$5||'%%') group by s.id,s.name,s.mobile order by %I %s limit $6 offset $7)t$Q$,v_sort,v_dir);
  elsif v_type='profit_loss' then
    v_title:='Profit & Loss Report';v_columns:='[{"key":"metric","label":"Metric"},{"key":"amount","label":"Amount","kind":"money"}]';
    select coalesce(sum(i.subtotal-i.item_discount-i.invoice_discount+i.round_off),0) into v_revenue from public.invoices i where i.shop_id=v_shop and i.status='completed' and i.payment_status<>'refunded' and i.invoice_date::date between p_start_date and p_end_date and (v_branch is null or i.branch_id=v_branch);
    select coalesce(sum(ii.quantity*ii.cost_price),0) into v_cogs from public.invoice_items ii join public.invoices i on i.id=ii.invoice_id where ii.shop_id=v_shop and i.status='completed' and i.payment_status<>'refunded' and i.invoice_date::date between p_start_date and p_end_date and (v_branch is null or i.branch_id=v_branch);
    select coalesce(sum(e.amount),0) into v_expenses from public.expenses e where e.shop_id=v_shop and e.expense_date between p_start_date and p_end_date and (v_branch is null or e.branch_id=v_branch);
    v_gross_profit:=v_revenue-v_cogs; v_net_profit:=v_gross_profit-v_expenses;
    v_summary:=jsonb_build_array(jsonb_build_object('key','revenue','label','Revenue','value',v_revenue,'kind','money'),jsonb_build_object('key','gross_profit','label','Gross Profit','value',v_gross_profit,'kind','money'),jsonb_build_object('key','expenses','label','Expenses','value',v_expenses,'kind','money'),jsonb_build_object('key','net_profit','label','Net Profit','value',v_net_profit,'kind','money'));
    v_rows:=jsonb_build_array(jsonb_build_object('metric','Revenue','amount',v_revenue),jsonb_build_object('metric','Cost of Goods Sold','amount',v_cogs),jsonb_build_object('metric','Gross Profit','amount',v_gross_profit),jsonb_build_object('metric','Expenses','amount',v_expenses),jsonb_build_object('metric','Net Profit','amount',v_net_profit)); v_total:=5;
    return jsonb_build_object('type',v_type,'title',v_title,'start_date',p_start_date,'end_date',p_end_date,'branch_name',v_branch_name,'columns',v_columns,'summary',v_summary,'rows',v_rows,'total',v_total,'generated_at',now());
  else raise exception 'Unsupported report type';
  end if;

  execute q into v_total,v_rows using v_shop,p_start_date,p_end_date,v_branch,nullif(trim(coalesce(p_search,'')),''),v_limit,v_offset;
  return jsonb_build_object('type',v_type,'title',v_title,'start_date',p_start_date,'end_date',p_end_date,'branch_name',v_branch_name,'columns',v_columns,'summary',v_summary,'rows',v_rows,'total',v_total,'generated_at',now());
end;$$;


create or replace function public.billnivo_report_insights(p_start_date date,p_end_date date,p_branch_id uuid default null)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare v_user uuid:=auth.uid();v_shop uuid;v_member_branch uuid;v_role text;v_branch uuid;v_trend jsonb:='[]';v_pay jsonb:='[]';begin
 if v_user is null then raise exception 'Authentication required'; end if;
 select su.shop_id,su.branch_id,su.role into v_shop,v_member_branch,v_role from public.shop_users su where su.user_id=v_user and su.is_active=true order by su.created_at limit 1;
 if v_shop is null or v_role not in ('owner','admin','manager','accountant') then raise exception 'Permission denied'; end if;
 v_branch:=coalesce(v_member_branch,p_branch_id);
 if v_member_branch is not null and p_branch_id is not null and p_branch_id<>v_member_branch then raise exception 'Branch access denied'; end if;
 select coalesce(jsonb_agg(jsonb_build_object('date',x.d,'label',to_char(x.d,'DD Mon'),'sales',x.sales,'profit',x.profit) order by x.d),'[]'::jsonb) into v_trend from (select d::date d,coalesce(sum(i.total_amount),0) sales,coalesce(sum(i.total_amount),0)-coalesce((select sum(ii.quantity*ii.cost_price) from public.invoice_items ii join public.invoices ix on ix.id=ii.invoice_id where ii.shop_id=v_shop and ix.status='completed' and ix.payment_status<>'refunded' and ix.invoice_date::date=d and (v_branch is null or ix.branch_id=v_branch)),0)-coalesce((select sum(e.amount) from public.expenses e where e.shop_id=v_shop and e.expense_date=d and (v_branch is null or e.branch_id=v_branch)),0) profit from generate_series(p_start_date,p_end_date,'1 day') d left join public.invoices i on i.shop_id=v_shop and i.status='completed' and i.payment_status<>'refunded' and i.invoice_date::date=d and (v_branch is null or i.branch_id=v_branch) group by d) x;
 with m as(select p.payment_method method,sum(p.amount) amount from public.payments p where p.shop_id=v_shop and p.status='completed' and p.payment_method<>'credit' and p.payment_date::date between p_start_date and p_end_date and (v_branch is null or p.branch_id=v_branch) group by p.payment_method union all select 'credit',coalesce(sum(i.due_amount),0) from public.invoices i where i.shop_id=v_shop and i.status='completed' and i.payment_status<>'refunded' and i.invoice_date::date between p_start_date and p_end_date and (v_branch is null or i.branch_id=v_branch) having coalesce(sum(i.due_amount),0)>0),t as(select coalesce(sum(amount),0) total from m) select coalesce(jsonb_agg(jsonb_build_object('method',m.method,'amount',m.amount,'percentage',case when t.total=0 then 0 else round(m.amount*100/t.total,2) end) order by m.amount desc),'[]'::jsonb) into v_pay from m cross join t;
 return jsonb_build_object('trend',v_trend,'payment_breakdown',v_pay);
end;$$;

revoke all on function public.billnivo_dashboard_branches() from public;
revoke all on function public.billnivo_dashboard_summary(uuid) from public;
revoke all on function public.billnivo_report_data(text,date,date,uuid,text,text,text,integer,integer) from public;
revoke all on function public.billnivo_report_insights(date,date,uuid) from public;
grant execute on function public.billnivo_dashboard_branches() to authenticated;
grant execute on function public.billnivo_dashboard_summary(uuid) to authenticated;
grant execute on function public.billnivo_report_data(text,date,date,uuid,text,text,text,integer,integer) to authenticated;
grant execute on function public.billnivo_report_insights(date,date,uuid) to authenticated;

-- RLS remains the database boundary for direct table access. Create only missing policies.
alter table public.invoices enable row level security;
alter table public.invoice_items enable row level security;
alter table public.payments enable row level security;
alter table public.purchases enable row level security;
alter table public.purchase_items enable row level security;
alter table public.products enable row level security;
alter table public.expenses enable row level security;
alter table public.expense_categories enable row level security;
alter table public.customers enable row level security;
alter table public.suppliers enable row level security;
alter table public.branches enable row level security;

do $$ declare t text; begin
  foreach t in array array['invoices','invoice_items','payments','purchases','purchase_items','products','expenses','expense_categories','customers','suppliers','branches'] loop
    if not exists(select 1 from pg_policies where schemaname='public' and tablename=t and policyname='billnivo_tenant_select') then
      execute format('create policy billnivo_tenant_select on public.%I for select to authenticated using (exists (select 1 from public.shop_users su where su.user_id=auth.uid() and su.is_active=true and su.shop_id=%I.shop_id))',t,t);
    end if;
  end loop;
end $$;
```

==================================================
NEW FILE: supabase/migrations/20260813_product_runtime_repair.sql
==================================================

File: supabase/migrations/20260813_product_runtime_repair.sql

```sql
-- Runtime repair for Product Management.
-- Recreates the stats RPC and adds an atomic tenant-safe category save RPC.

create or replace function public.billnivo_product_stats()
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_shop_id uuid;
begin
  select su.shop_id into v_shop_id from public.shop_users su where su.user_id=auth.uid() and su.is_active=true order by su.created_at asc limit 1;
  if v_shop_id is null then raise exception 'No active shop access'; end if;
  return (select jsonb_build_object(
    'total_products', count(*) filter (where p.is_active),
    'inventory_value', coalesce(sum(p.purchase_price*p.current_stock) filter (where p.is_active),0),
    'low_stock', count(*) filter (where p.is_active and p.track_stock and p.current_stock>0 and p.current_stock<=p.minimum_stock),
    'out_of_stock', count(*) filter (where p.is_active and p.track_stock and p.current_stock<=0)
  ) from public.products p where p.shop_id=v_shop_id);
end; $$;

revoke all on function public.billnivo_product_stats() from public;
grant execute on function public.billnivo_product_stats() to authenticated;

create or replace function public.billnivo_save_category(p_category_id uuid, p_name text, p_description text default null, p_is_active boolean default true)
returns uuid language plpgsql security definer set search_path = public, pg_temp as $$
declare v_shop_id uuid; v_role text; v_id uuid;
begin
  select su.shop_id,su.role into v_shop_id,v_role from public.shop_users su where su.user_id=auth.uid() and su.is_active=true order by su.created_at asc limit 1;
  if v_shop_id is null then raise exception 'No active shop access'; end if;
  if v_role not in ('owner','admin','manager','inventory') then raise exception 'Permission denied'; end if;
  if nullif(btrim(p_name),'') is null then raise exception 'Category name is required'; end if;
  if p_category_id is null then
    insert into public.categories(shop_id,name,description,is_active) values(v_shop_id,btrim(p_name),nullif(btrim(coalesce(p_description,'')),''),coalesce(p_is_active,true)) returning id into v_id;
  else
    update public.categories set name=btrim(p_name),description=nullif(btrim(coalesce(p_description,'')),''),is_active=coalesce(p_is_active,true),updated_at=now() where id=p_category_id and shop_id=v_shop_id returning id into v_id;
    if v_id is null then raise exception 'Category not found'; end if;
  end if;
  return v_id;
exception when unique_violation then raise exception 'Category already exists';
end; $$;

revoke all on function public.billnivo_save_category(uuid,text,text,boolean) from public;
grant execute on function public.billnivo_save_category(uuid,text,text,boolean) to authenticated;
```

==================================================
NEW FILE: supabase/migrations/20260813_profit_loss_runtime_repair.sql
==================================================

File: supabase/migrations/20260813_profit_loss_runtime_repair.sql

```sql
-- Billnivo Profit & Loss Management
-- Read-only reporting RPC. No duplicate dashboard/report tables are created.

create index if not exists invoices_shop_branch_date_status_idx
  on public.invoices(shop_id, branch_id, invoice_date, status, payment_status);
create index if not exists invoice_items_invoice_product_idx
  on public.invoice_items(invoice_id, product_id);
create index if not exists expenses_shop_branch_date_idx
  on public.expenses(shop_id, branch_id, expense_date);

create or replace function public.billnivo_profit_loss_report(
  p_start_date date,
  p_end_date date,
  p_branch_id uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user uuid := auth.uid();
  v_shop uuid;
  v_member_branch uuid;
  v_role text;
  v_branch uuid;
  v_days integer;
  v_prev_start date;
  v_prev_end date;
  v_result jsonb;
begin
  if v_user is null then raise exception 'Authentication required'; end if;
  if p_start_date is null or p_end_date is null or p_start_date > p_end_date then raise exception 'Invalid date range'; end if;
  if p_end_date - p_start_date > 1095 then raise exception 'Date range cannot exceed three years'; end if;

  select su.shop_id, su.branch_id, su.role into v_shop, v_member_branch, v_role
  from public.shop_users su where su.user_id = v_user and su.is_active = true limit 1;
  if v_shop is null then raise exception 'No active shop membership'; end if;
  if v_role not in ('owner','admin','manager','accountant') then raise exception 'Permission denied'; end if;

  if v_member_branch is not null then
    if p_branch_id is not null and p_branch_id <> v_member_branch then raise exception 'Branch access denied'; end if;
    v_branch := v_member_branch;
  else
    v_branch := p_branch_id;
  end if;
  if v_branch is not null and not exists(select 1 from public.branches b where b.id=v_branch and b.shop_id=v_shop and b.is_active=true) then raise exception 'Invalid branch'; end if;

  v_days := (p_end_date - p_start_date) + 1;
  v_prev_end := p_start_date - 1;
  v_prev_start := v_prev_end - (v_days - 1);

  with
  current_invoices as (
    select i.* from public.invoices i
    where i.shop_id=v_shop and (v_branch is null or i.branch_id=v_branch)
      and i.status='completed' and i.payment_status <> 'refunded'
      and i.invoice_date >= p_start_date::timestamptz and i.invoice_date < (p_end_date + 1)::timestamptz
  ),
  previous_invoices as (
    select i.* from public.invoices i
    where i.shop_id=v_shop and (v_branch is null or i.branch_id=v_branch)
      and i.status='completed' and i.payment_status <> 'refunded'
      and i.invoice_date >= v_prev_start::timestamptz and i.invoice_date < (v_prev_end + 1)::timestamptz
  ),
  cur_sales as (
    select coalesce(sum(greatest(i.subtotal-i.item_discount-i.invoice_discount+i.round_off,0)),0)::numeric as revenue,
           count(*)::numeric as invoice_count
    from current_invoices i
  ),
  cur_cogs as (
    select coalesce(sum(ii.quantity*ii.cost_price),0)::numeric as cogs,
           coalesce(sum(ii.quantity),0)::numeric as units_sold
    from public.invoice_items ii join current_invoices i on i.id=ii.invoice_id
  ),
  cur_exp as (
    select coalesce(sum(e.amount),0)::numeric as expenses
    from public.expenses e where e.shop_id=v_shop and (v_branch is null or e.branch_id=v_branch)
      and e.expense_date between p_start_date and p_end_date
      and (to_jsonb(e)->>'deleted_at') is null
  ),
  prev_sales as (
    select coalesce(sum(greatest(i.subtotal-i.item_discount-i.invoice_discount+i.round_off,0)),0)::numeric as revenue,
           count(*)::numeric as invoice_count from previous_invoices i
  ),
  prev_cogs as (
    select coalesce(sum(ii.quantity*ii.cost_price),0)::numeric as cogs,
           coalesce(sum(ii.quantity),0)::numeric as units_sold
    from public.invoice_items ii join previous_invoices i on i.id=ii.invoice_id
  ),
  prev_exp as (
    select coalesce(sum(e.amount),0)::numeric as expenses from public.expenses e
    where e.shop_id=v_shop and (v_branch is null or e.branch_id=v_branch)
      and e.expense_date between v_prev_start and v_prev_end and (to_jsonb(e)->>'deleted_at') is null
  ),
  cur_summary as (
    select s.revenue,c.cogs,(s.revenue-c.cogs) gross_profit,
      case when s.revenue=0 then 0 else ((s.revenue-c.cogs)/s.revenue)*100 end gross_margin,
      x.expenses,(s.revenue-c.cogs-x.expenses) net_profit,
      case when s.revenue=0 then 0 else ((s.revenue-c.cogs-x.expenses)/s.revenue)*100 end net_margin,
      s.invoice_count,c.units_sold from cur_sales s cross join cur_cogs c cross join cur_exp x
  ),
  prev_summary as (
    select s.revenue,c.cogs,(s.revenue-c.cogs) gross_profit,
      case when s.revenue=0 then 0 else ((s.revenue-c.cogs)/s.revenue)*100 end gross_margin,
      x.expenses,(s.revenue-c.cogs-x.expenses) net_profit,
      case when s.revenue=0 then 0 else ((s.revenue-c.cogs-x.expenses)/s.revenue)*100 end net_margin,
      s.invoice_count,c.units_sold from prev_sales s cross join prev_cogs c cross join prev_exp x
  ),
  raw_buckets as (
    select gs::date d from generate_series(p_start_date,p_end_date,case when v_days>180 then interval '1 month' when v_days>60 then interval '1 week' else interval '1 day' end) gs
  ),
  buckets as (
    select d, lead(d,1,p_end_date+1) over(order by d) next_d from raw_buckets
  ),
  trend as (
    select b.d,
      coalesce((select sum(greatest(i.subtotal-i.item_discount-i.invoice_discount+i.round_off,0)) from current_invoices i where i.invoice_date::date >= b.d and i.invoice_date::date < b.next_d),0) revenue,
      coalesce((select sum(ii.quantity*ii.cost_price) from public.invoice_items ii join current_invoices i on i.id=ii.invoice_id where i.invoice_date::date >= b.d and i.invoice_date::date < b.next_d),0) cogs,
      coalesce((select sum(e.amount) from public.expenses e where e.shop_id=v_shop and (v_branch is null or e.branch_id=v_branch) and e.expense_date >= b.d and e.expense_date < b.next_d and (to_jsonb(e)->>'deleted_at') is null),0) expenses
    from buckets b
  ),
  expense_breakdown as (
    select e.category_id,coalesce(ec.name,'Uncategorized') category,sum(e.amount)::numeric amount
    from public.expenses e left join public.expense_categories ec on ec.id=e.category_id
    where e.shop_id=v_shop and (v_branch is null or e.branch_id=v_branch) and e.expense_date between p_start_date and p_end_date and (to_jsonb(e)->>'deleted_at') is null
    group by e.category_id,ec.name
  ),
  expense_breakdown_pct as (
    select eb.*, case when sum(eb.amount) over()=0 then 0 else eb.amount/sum(eb.amount) over()*100 end percentage
    from expense_breakdown eb
  ),
  product_base as (
    select ii.product_id,ii.product_name product,ii.sku,sum(ii.quantity)::numeric units_sold,
      sum(greatest(ii.quantity*ii.selling_price-ii.discount_amount,0) - case when i.subtotal-i.item_discount=0 then 0 else i.invoice_discount*(greatest(ii.quantity*ii.selling_price-ii.discount_amount,0)/(i.subtotal-i.item_discount)) end)::numeric revenue,
      sum(ii.quantity*ii.cost_price)::numeric cogs
    from public.invoice_items ii join current_invoices i on i.id=ii.invoice_id
    group by ii.product_id,ii.product_name,ii.sku
  ),
  product_profit as (
    select *, (revenue-cogs)::numeric profit, case when revenue=0 then 0 else ((revenue-cogs)/revenue)*100 end::numeric margin from product_base
  )
  select jsonb_build_object(
    'shopName',(select name from public.shops where id=v_shop),'startDate',p_start_date,'endDate',p_end_date,'branchId',v_branch,'generatedAt',now(),
    'summary',(select jsonb_build_object('revenue',revenue,'cogs',cogs,'grossProfit',gross_profit,'grossMargin',gross_margin,'expenses',expenses,'netProfit',net_profit,'netMargin',net_margin,'invoiceCount',invoice_count,'unitsSold',units_sold) from cur_summary),
    'previousPeriod',(select jsonb_build_object('revenue',revenue,'cogs',cogs,'grossProfit',gross_profit,'grossMargin',gross_margin,'expenses',expenses,'netProfit',net_profit,'netMargin',net_margin,'invoiceCount',invoice_count,'unitsSold',units_sold) from prev_summary),
    'comparison',(select jsonb_build_object(
      'revenue',case when p.revenue=0 then null else ((c.revenue-p.revenue)/abs(p.revenue))*100 end,
      'grossProfit',case when p.gross_profit=0 then null else ((c.gross_profit-p.gross_profit)/abs(p.gross_profit))*100 end,
      'expenses',case when p.expenses=0 then null else ((c.expenses-p.expenses)/abs(p.expenses))*100 end,
      'netProfit',case when p.net_profit=0 then null else ((c.net_profit-p.net_profit)/abs(p.net_profit))*100 end) from cur_summary c cross join prev_summary p),
    'trend',coalesce((select jsonb_agg(jsonb_build_object('date',d,'label',to_char(d,case when v_days>180 then 'Mon' else 'DD Mon' end),'revenue',revenue,'grossProfit',revenue-cogs,'expenses',expenses,'netProfit',revenue-cogs-expenses) order by d) from trend),'[]'::jsonb),
    'expenseBreakdown',coalesce((select jsonb_agg(jsonb_build_object('categoryId',category_id,'category',category,'amount',amount,'percentage',percentage) order by amount desc) from expense_breakdown_pct),'[]'::jsonb),
    'topProducts',coalesce((select jsonb_agg(to_jsonb(x)) from (select product_id "productId",product,sku,units_sold "unitsSold",revenue,cogs,profit,margin from product_profit order by profit desc limit 10) x),'[]'::jsonb),
    'lowProfitProducts',coalesce((select jsonb_agg(to_jsonb(x)) from (select product_id "productId",product,sku,units_sold "unitsSold",revenue,cogs,profit,margin from product_profit order by margin asc,profit asc limit 10) x),'[]'::jsonb)
  ) into v_result;

  return v_result;
end;
$$;

revoke all on function public.billnivo_profit_loss_report(date,date,uuid) from public;
grant execute on function public.billnivo_profit_loss_report(date,date,uuid) to authenticated;


create or replace function public.billnivo_profit_loss_branches()
returns table(id uuid, name text)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user uuid := auth.uid();
  v_shop uuid;
  v_member_branch uuid;
  v_role text;
begin
  if v_user is null then raise exception 'Authentication required'; end if;
  select su.shop_id,su.branch_id,su.role into v_shop,v_member_branch,v_role
  from public.shop_users su where su.user_id=v_user and su.is_active=true limit 1;
  if v_shop is null or v_role not in ('owner','admin','manager','accountant') then raise exception 'Permission denied'; end if;
  return query select b.id,b.name::text from public.branches b
    where b.shop_id=v_shop and b.is_active=true and (v_member_branch is null or b.id=v_member_branch)
    order by b.is_main desc,b.name;
end;
$$;

revoke all on function public.billnivo_profit_loss_branches() from public;
grant execute on function public.billnivo_profit_loss_branches() to authenticated;
```

## 8. Retest checklist

- Open `/dashboard`: it should no longer fail on `billnivo_dashboard_summary`.
- Open `/reports`: it should no longer fail on `billnivo_report_data`.
- Open `/profit-loss`: it should no longer fail on `billnivo_profit_loss_report`.
- Open `/products`: Product statistics should load. If the RPC is temporarily missing, the page uses the RLS-protected compatibility query until the migration is applied.
- Add and edit a Product Category. Duplicate names should show a useful message; unexpected DB/API failures should show `Something went wrong. Please try again.` while detailed Supabase information stays in the server console.
- Add a product with optional category/brand/unit/supplier left blank and verify that the action returns to the idle button state on both success and failure.
- Open Customers and Inventory and verify there is no server-to-client formatter invocation error.
- Trigger route-level errors in multiple modules and verify the same error-state UI is used.
- Trigger success, error, warning and info toasts and verify the same toast layout is used everywhere.
- Verify Owner/Admin and non-admin user/branch visibility rules after the existing permission migrations.

## 9. Important note about the reported empty `{}` Supabase error

Next.js can render the Supabase error object as `{}` in the development console overlay. The new `logSupabaseError()` helper logs the useful `code`, `message`, `details`, and `hint` fields explicitly. This makes missing-RPC, permission, RLS, and schema errors diagnosable without exposing raw database details to end users.

# End of implementation
