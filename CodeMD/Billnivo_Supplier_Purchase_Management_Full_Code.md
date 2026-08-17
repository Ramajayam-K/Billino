# Billnivo — Supplier & Purchase Management — Full Implementation

## 1. Analyze the uploaded UI
The reference contains four primary states: light Supplier List, light Purchases/New Purchase drawer, dark Add Supplier drawer, and dark Purchase Management with edit/payment/cancel states. The implementation mirrors the compact Billnivo shell, KPI cards, tables, right-side drawers, confirmation dialogs, status badges, responsive behavior, and light/dark surfaces.

## 2. Module and features
Supplier CRUD/archive, supplier profile/history/ledger, purchase CRUD/cancel, purchase item search, payment recording, stock updates, purchase PDF/print, search/filter/sort/pagination, CSV export, validation, loading/empty/error states, tenant isolation and role authorization are implemented.

## 3. Existing Supabase tables required
`shops`, `branches`, `shop_users`, `suppliers`, `products`, `units`, `purchases`, `purchase_items`, `supplier_payments`, and `stock_ledger`.

## 4. Database relationships
`auth.users -> shop_users -> shops/branches`; `purchases.supplier_id -> suppliers`; `purchase_items.purchase_id -> purchases`; `purchase_items.product_id -> products`; `supplier_payments.purchase_id -> purchases`; stock movements write to `products.current_stock` and `stock_ledger`.

## 5. Complete file/folder structure
```text
src/app/api/purchases/products/route.ts
src/app/purchases/[id]/edit/page.tsx
src/app/purchases/[id]/page.tsx
src/app/purchases/[id]/pdf/route.ts
src/app/purchases/add/page.tsx
src/app/purchases/error.tsx
src/app/purchases/export/route.ts
src/app/purchases/loading.tsx
src/app/purchases/page.tsx
src/app/suppliers/[id]/edit/page.tsx
src/app/suppliers/[id]/page.tsx
src/app/suppliers/add/page.tsx
src/app/suppliers/error.tsx
src/app/suppliers/export/route.ts
src/app/suppliers/loading.tsx
src/app/suppliers/page.tsx
src/components/layout/sidebar.tsx
src/components/purchases/product-search.tsx
src/components/purchases/purchase-actions.tsx
src/components/purchases/purchase-filters.tsx
src/components/purchases/purchase-form.tsx
src/components/purchases/purchase-table.tsx
src/components/purchases/record-payment-dialog.tsx
src/components/supplier-purchases/module-ui.tsx
src/components/suppliers/supplier-filters.tsx
src/components/suppliers/supplier-form.tsx
src/components/suppliers/supplier-table.tsx
src/services/supplier-purchases/auth.ts
src/services/supplier-purchases/mutations.ts
src/services/supplier-purchases/queries.ts
src/types/supplier-purchase.ts
src/validations/purchase.ts
src/validations/supplier.ts
supabase/migrations/20260811_supplier_purchase_management.sql
```

## 6. Required npm packages
The existing module uses `decimal.js` for exact decimal form calculations and `pdf-lib` for purchase PDFs in addition to the project packages.

## 7. Installation commands
```bash
npm install decimal.js pdf-lib
```

## 8. Environment variables
```env
NEXT_PUBLIC_SUPABASE_URL=...
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=...
```
No service-role key is used by this module.

## 9–10. Complete code file-by-file

File: src/app/api/purchases/products/route.ts

```ts
import { NextRequest, NextResponse } from "next/server";
import { searchPurchaseProducts } from "@/services/supplier-purchases/queries";

export async function GET(
  request: NextRequest,
) {
  const query =
    request.nextUrl.searchParams.get(
      "q",
    ) ?? "";

  if (query.trim().length < 2) {
    return NextResponse.json({
      products: [],
    });
  }

  try {
    const products =
      await searchPurchaseProducts(
        query,
      );

    return NextResponse.json({
      products,
    });
  } catch (error) {
    console.error(
      "Purchase product search route failed",
      error,
    );

    return NextResponse.json(
      {
        message:
          "Unable to search products.",
        products: [],
      },
      {
        status: 500,
      },
    );
  }
}
```

File: src/app/purchases/[id]/edit/page.tsx

```tsx
import {
  notFound,
} from "next/navigation";
import {
  PurchaseForm,
} from "@/components/purchases/purchase-form";
import {
  updatePurchaseAction,
} from "@/services/supplier-purchases/mutations";
import {
  getActiveSuppliers,
  getPurchaseById,
} from "@/services/supplier-purchases/queries";
import {
  requireShopContext,
} from "@/services/supplier-purchases/auth";

interface EditPurchasePageProps {
  params: Promise<{
    id: string;
  }>;
}

export default async function EditPurchasePage({
  params,
}: EditPurchasePageProps) {
  await requireShopContext(
    "purchase_write",
  );

  const { id } = await params;

  const [purchase, suppliers] =
    await Promise.all([
      getPurchaseById(id),
      getActiveSuppliers(),
    ]);

  if (
    !purchase ||
    purchase.status === "cancelled"
  ) {
    notFound();
  }

  async function action(
    formData: FormData,
  ) {
    "use server";

    return updatePurchaseAction(
      id,
      formData,
    );
  }

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/30 backdrop-blur-[1px]">
      <aside className="ml-auto h-full w-full max-w-[760px] overflow-hidden border-l border-slate-200 shadow-2xl dark:border-slate-800">
        <PurchaseForm
          mode="edit"
          suppliers={suppliers}
          purchase={purchase}
          action={action}
        />
      </aside>
    </div>
  );
}
```

File: src/app/purchases/[id]/page.tsx

```tsx
import {
  ArrowLeft,
  CalendarDays,
  FileText,
  MapPin,
  Phone,
} from "lucide-react";
import Link from "next/link";
import {
  notFound,
} from "next/navigation";
import {
  ModuleCard,
  PaymentStatusBadge,
} from "@/components/supplier-purchases/module-ui";
import {
  PurchaseActions,
} from "@/components/purchases/purchase-actions";
import {
  getPurchaseById,
} from "@/services/supplier-purchases/queries";
import {
  money,
  quantity,
} from "@/lib/money";

interface PurchasePageProps {
  params: Promise<{
    id: string;
  }>;
}

export default async function PurchasePage({
  params,
}: PurchasePageProps) {
  const { id } = await params;
  const purchase =
    await getPurchaseById(id);

  if (!purchase) {
    notFound();
  }

  return (
    <div className="min-h-[calc(100vh-3.5rem)] bg-slate-50 p-4 dark:bg-[#071521] md:p-5 print:bg-white print:p-0 print:text-black">
      <div className="mx-auto max-w-6xl">
        <div className="mb-5 flex flex-wrap items-end justify-between gap-3 print:mb-3">
          <div>
            <Link
              href="/purchases"
              className="mb-3 inline-flex items-center gap-1.5 text-xs text-slate-500 hover:text-indigo-600 print:hidden"
            >
              <ArrowLeft className="size-3.5" />
              Back to Purchases
            </Link>

            <div className="flex items-center gap-2">
              <h1 className="text-xl font-semibold">
                {
                  purchase.purchase_number
                }
              </h1>

              {purchase.status ===
              "cancelled" ? (
                <span className="rounded bg-red-50 px-2 py-1 text-[9px] text-red-600">
                  Cancelled
                </span>
              ) : (
                <PaymentStatusBadge
                  status={
                    purchase.payment_status
                  }
                />
              )}
            </div>

            <p className="mt-1 text-[11px] text-slate-400">
              Purchase details, payment
              history and inventory impact.
            </p>
          </div>

          <PurchaseActions
            purchaseId={purchase.id}
            purchaseNumber={
              purchase.purchase_number
            }
            status={purchase.status}
            dueAmount={
              purchase.due_amount
            }
          />
        </div>

        <div className="grid gap-4 lg:grid-cols-[1fr_330px]">
          <ModuleCard className="overflow-hidden print:border-slate-300">
            <div className="grid gap-4 border-b border-slate-200 p-5 dark:border-slate-800 sm:grid-cols-2">
              <Info
                icon={FileText}
                label="Supplier"
                value={
                  purchase.supplier.name
                }
              />

              <Info
                icon={FileText}
                label="Supplier Invoice"
                value={
                  purchase.supplier_invoice_number ||
                  "—"
                }
              />

              <Info
                icon={CalendarDays}
                label="Purchase Date"
                value={
                  purchase.purchase_date
                }
              />

              <Info
                icon={CalendarDays}
                label="Due Date"
                value={
                  purchase.due_date ||
                  "—"
                }
              />

              <Info
                icon={Phone}
                label="Supplier Contact"
                value={
                  purchase.supplier.mobile ||
                  purchase.supplier.email ||
                  "—"
                }
              />

              <Info
                icon={MapPin}
                label="Supplier Address"
                value={
                  purchase.supplier.address ||
                  "—"
                }
              />
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[720px]">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800">
                    {[
                      "Product",
                      "Qty",
                      "Price",
                      "Discount",
                      "Tax",
                      "Total",
                    ].map(
                      (heading) => (
                        <th
                          key={
                            heading
                          }
                          className="px-4 py-3 text-left text-[10px] text-slate-500"
                        >
                          {
                            heading
                          }
                        </th>
                      ),
                    )}
                  </tr>
                </thead>

                <tbody>
                  {purchase.items.map(
                    (item) => (
                      <tr
                        key={item.id}
                        className="border-b border-slate-100 text-xs last:border-none dark:border-slate-800"
                      >
                        <td className="px-4 py-3">
                          <p className="font-medium">
                            {
                              item.product_name
                            }
                          </p>
                          <p className="text-[9px] text-slate-400">
                            {
                              item.sku ||
                              "—"
                            }
                          </p>
                        </td>

                        <td className="px-4 py-3">
                          {quantity(
                            item.quantity,
                          )}{" "}
                          {item.unit_name ||
                            ""}
                        </td>

                        <td className="px-4 py-3">
                          {money(
                            item.purchase_price,
                          )}
                        </td>

                        <td className="px-4 py-3">
                          {money(
                            item.discount_amount,
                          )}
                        </td>

                        <td className="px-4 py-3">
                          {Number(
                            item.tax_rate,
                          ).toFixed(
                            2,
                          )}
                          %
                        </td>

                        <td className="px-4 py-3 font-medium">
                          {money(
                            item.line_total,
                          )}
                        </td>
                      </tr>
                    ),
                  )}
                </tbody>
              </table>
            </div>
          </ModuleCard>

          <div className="space-y-4">
            <ModuleCard className="p-4 print:border-slate-300">
              <h2 className="text-xs font-semibold">
                Purchase Summary
              </h2>

              <div className="mt-3">
                <Summary
                  label="Subtotal"
                  value={money(
                    purchase.subtotal,
                  )}
                />

                <Summary
                  label="Purchase Discount"
                  value={`- ${money(
                    purchase.discount_amount,
                  )}`}
                />

                <Summary
                  label="Tax / GST"
                  value={money(
                    purchase.tax_amount,
                  )}
                />

                <Summary
                  label="Other Charges"
                  value={money(
                    purchase.other_charges,
                  )}
                />

                <div className="my-2 border-t border-slate-200 dark:border-slate-800" />

                <Summary
                  label="Grand Total"
                  value={money(
                    purchase.total_amount,
                  )}
                  strong
                />

                <Summary
                  label="Amount Paid"
                  value={money(
                    purchase.paid_amount,
                  )}
                />

                <Summary
                  label="Balance Due"
                  value={money(
                    purchase.due_amount,
                  )}
                  danger={
                    Number(
                      purchase.due_amount,
                    ) > 0
                  }
                />
              </div>
            </ModuleCard>

            <ModuleCard className="overflow-hidden print:border-slate-300">
              <div className="border-b border-slate-200 px-4 py-3 dark:border-slate-800">
                <h2 className="text-xs font-semibold">
                  Payment History
                </h2>
              </div>

              {purchase.payments.length ? (
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {purchase.payments.map(
                    (payment) => (
                      <div
                        key={
                          payment.id
                        }
                        className="flex items-start justify-between gap-4 p-4"
                      >
                        <div>
                          <p className="text-xs font-medium capitalize">
                            {
                              payment.payment_method
                            }
                          </p>

                          <p className="mt-1 text-[9px] text-slate-400">
                            {new Intl.DateTimeFormat(
                              "en-IN",
                              {
                                dateStyle:
                                  "medium",
                              },
                            ).format(
                              new Date(
                                payment.payment_date,
                              ),
                            )}
                          </p>

                          {payment.reference_number && (
                            <p className="mt-0.5 text-[9px] text-slate-400">
                              Ref:{" "}
                              {
                                payment.reference_number
                              }
                            </p>
                          )}
                        </div>

                        <strong className="text-xs">
                          {money(
                            payment.amount,
                          )}
                        </strong>
                      </div>
                    ),
                  )}
                </div>
              ) : (
                <p className="p-4 text-xs text-slate-400">
                  No payments recorded.
                </p>
              )}
            </ModuleCard>
          </div>
        </div>
      </div>
    </div>
  );
}

function Info({
  icon: Icon,
  label,
  value,
}: {
  icon: typeof Phone;
  label: string;
  value: string;
}) {
  return (
    <div className="flex gap-2.5">
      <div className="grid size-8 shrink-0 place-items-center rounded-lg bg-slate-100 text-slate-500 dark:bg-slate-800 print:bg-slate-100">
        <Icon className="size-4" />
      </div>

      <div>
        <p className="text-[9px] uppercase tracking-wide text-slate-400">
          {label}
        </p>
        <p className="mt-0.5 text-xs font-medium">
          {value}
        </p>
      </div>
    </div>
  );
}

function Summary({
  label,
  value,
  strong,
  danger,
}: {
  label: string;
  value: string;
  strong?: boolean;
  danger?: boolean;
}) {
  return (
    <div className="flex justify-between gap-3 py-1.5 text-[10px]">
      <span
        className={
          strong
            ? "font-semibold"
            : "text-slate-500"
        }
      >
        {label}
      </span>

      <span
        className={`${strong ? "font-semibold" : ""} ${
          danger
            ? "text-red-500"
            : ""
        }`}
      >
        {value}
      </span>
    </div>
  );
}
```

File: src/app/purchases/[id]/pdf/route.ts

```ts
import {
  NextResponse,
} from "next/server";
import {
  PDFDocument,
  StandardFonts,
  rgb,
} from "pdf-lib";
import {
  getPurchaseById,
} from "@/services/supplier-purchases/queries";

interface PdfRouteProps {
  params: Promise<{
    id: string;
  }>;
}

function inr(value: string | number) {
  return `INR ${Number(value).toFixed(2)}`;
}

export async function GET(
  _request: Request,
  { params }: PdfRouteProps,
) {
  try {
    const { id } = await params;

    const purchase =
      await getPurchaseById(id);

    if (!purchase) {
      return NextResponse.json(
        {
          message:
            "Purchase not found.",
        },
        {
          status: 404,
        },
      );
    }

    const pdf =
      await PDFDocument.create();

    let page = pdf.addPage([
      595.28,
      841.89,
    ]);

    const regular =
      await pdf.embedFont(
        StandardFonts.Helvetica,
      );

    const bold =
      await pdf.embedFont(
        StandardFonts.HelveticaBold,
      );

    let y = 800;

    function text(
      value: string,
      x: number,
      size = 10,
      font = regular,
    ) {
      page.drawText(value, {
        x,
        y,
        size,
        font,
        color: rgb(
          0.12,
          0.16,
          0.22,
        ),
      });
    }

    function next(
      amount = 18,
    ) {
      y -= amount;

      if (y < 70) {
        page = pdf.addPage([
          595.28,
          841.89,
        ]);
        y = 800;
      }
    }

    text(
      "Billnivo Purchase",
      40,
      18,
      bold,
    );
    next(28);

    text(
      purchase.purchase_number,
      40,
      12,
      bold,
    );
    next();

    text(
      `Supplier: ${purchase.supplier.name}`,
      40,
    );
    next();

    text(
      `Purchase Date: ${purchase.purchase_date}`,
      40,
    );
    next();

    text(
      `Due Date: ${purchase.due_date ?? "-"}`,
      40,
    );
    next();

    text(
      `Supplier Invoice: ${purchase.supplier_invoice_number ?? "-"}`,
      40,
    );
    next(28);

    text(
      "Items",
      40,
      12,
      bold,
    );
    next(20);

    for (const item of purchase.items) {
      const line = [
        item.product_name,
        `Qty ${item.quantity}`,
        `Price ${inr(item.purchase_price)}`,
        `Total ${inr(item.line_total)}`,
      ].join(" | ");

      text(
        line.slice(0, 90),
        40,
        9,
      );
      next(16);
    }

    next(10);

    text(
      `Subtotal: ${inr(purchase.subtotal)}`,
      330,
      10,
      bold,
    );
    next();

    text(
      `Discount: ${inr(purchase.discount_amount)}`,
      330,
    );
    next();

    text(
      `Tax: ${inr(purchase.tax_amount)}`,
      330,
    );
    next();

    text(
      `Other Charges: ${inr(purchase.other_charges)}`,
      330,
    );
    next();

    text(
      `Grand Total: ${inr(purchase.total_amount)}`,
      330,
      11,
      bold,
    );
    next();

    text(
      `Paid: ${inr(purchase.paid_amount)}`,
      330,
    );
    next();

    text(
      `Balance Due: ${inr(purchase.due_amount)}`,
      330,
      10,
      bold,
    );

    const bytes =
      await pdf.save();

    return new NextResponse(
      Buffer.from(bytes),
      {
        headers: {
          "Content-Type":
            "application/pdf",
          "Content-Disposition": `attachment; filename="${purchase.purchase_number}.pdf"`,
        },
      },
    );
  } catch (error) {
    console.error(
      "Purchase PDF generation failed",
      error,
    );

    return NextResponse.json(
      {
        message:
          "Unable to generate purchase PDF.",
      },
      {
        status: 500,
      },
    );
  }
}
```

File: src/app/purchases/add/page.tsx

```tsx
import {
  PurchaseForm,
} from "@/components/purchases/purchase-form";
import {
  createPurchaseAction,
} from "@/services/supplier-purchases/mutations";
import {
  getActiveSuppliers,
} from "@/services/supplier-purchases/queries";
import {
  requireShopContext,
} from "@/services/supplier-purchases/auth";

export default async function AddPurchasePage() {
  await requireShopContext(
    "purchase_write",
  );

  const suppliers =
    await getActiveSuppliers();

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/30 backdrop-blur-[1px]">
      <aside className="ml-auto h-full w-full max-w-[760px] overflow-hidden border-l border-slate-200 shadow-2xl dark:border-slate-800">
        <PurchaseForm
          mode="add"
          suppliers={suppliers}
          action={
            createPurchaseAction
          }
        />
      </aside>
    </div>
  );
}
```

File: src/app/purchases/error.tsx

```tsx
"use client";

import {
  AlertTriangle,
} from "lucide-react";
import {
  ModuleButton,
} from "@/components/supplier-purchases/module-ui";

export default function PurchasesError({
  reset,
}: {
  error: Error & {
    digest?: string;
  };
  reset: () => void;
}) {
  return (
    <div className="grid min-h-[calc(100vh-3.5rem)] place-items-center bg-slate-50 p-5 text-center dark:bg-[#071521]">
      <div>
        <AlertTriangle className="mx-auto size-8 text-red-500" />

        <h1 className="mt-4 text-base font-semibold">
          Unable to load purchases
        </h1>

        <p className="mt-2 text-xs text-slate-500">
          Check your connection,
          database functions or access
          permissions.
        </p>

        <ModuleButton
          className="mt-4"
          onClick={reset}
        >
          Try Again
        </ModuleButton>
      </div>
    </div>
  );
}
```

File: src/app/purchases/export/route.ts

```ts
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { requireShopContext } from "@/services/supplier-purchases/auth";

function csvCell(value: unknown) { const s = String(value ?? ""); return `"${s.replaceAll('"','""')}"`; }

export async function GET(request: NextRequest) {
  const context = await requireShopContext("read");
  const supabase = await createClient();
  const s = request.nextUrl.searchParams;
  const { data, error } = await supabase.rpc("billnivo_purchase_list", {
    p_shop_id: context.shopId,
    p_search: s.get('query')?.trim() || null,
    p_supplier_id: s.get('supplier') || null,
    p_payment_status: s.get('paymentStatus') || 'all',
    p_status: s.get('status') || 'all',
    p_sort: s.get('sort') || 'newest',
    p_offset: 0,
    p_limit: 5000,
  });
  if (error) return NextResponse.json({ message: "Unable to export purchases." }, { status: 500 });
  const rows = [
    ['Purchase Number','Supplier Invoice','Date','Due Date','Supplier','Items','Total','Paid','Due','Payment Status','Status'],
    ...(data ?? []).map((r: Record<string, unknown>) => [r.purchase_number,r.supplier_invoice_number,r.purchase_date,r.due_date,r.supplier_name,r.item_count,r.total_amount,r.paid_amount,r.due_amount,r.payment_status,r.status])
  ];
  const csv = rows.map(row => row.map(csvCell).join(',')).join('\n');
  return new NextResponse(csv, { headers: { 'Content-Type':'text/csv; charset=utf-8', 'Content-Disposition':'attachment; filename="billnivo-purchases.csv"' } });
}

```

File: src/app/purchases/loading.tsx

```tsx
export default function PurchasesLoading() {
  return (
    <div className="min-h-screen bg-slate-50 p-5 dark:bg-[#071521]">
      <div className="mx-auto max-w-[1450px]">
        <div className="h-16 animate-pulse rounded-xl bg-slate-100 dark:bg-slate-800" />

        <div className="mt-4 space-y-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#0b1d2b]">
          {Array.from({
            length: 7,
          }).map((_, index) => (
            <div
              key={index}
              className="h-11 animate-pulse rounded-lg bg-slate-100 dark:bg-slate-800"
            />
          ))}
        </div>
      </div>
    </div>
  );
}
```

File: src/app/purchases/page.tsx

```tsx
import {
  ChevronLeft,
  ChevronRight,
  Download,
  Plus,
} from "lucide-react";
import Link from "next/link";
import {
  ModuleButton,
  ModuleCard,
} from "@/components/supplier-purchases/module-ui";
import {
  PurchaseFilters,
} from "@/components/purchases/purchase-filters";
import {
  PurchaseTable,
} from "@/components/purchases/purchase-table";
import {
  getActiveSuppliers,
  getPurchaseList,
} from "@/services/supplier-purchases/queries";

interface PurchasesPageProps {
  searchParams: Promise<{
    query?: string;
    supplier?: string;
    paymentStatus?:
      | "all"
      | "paid"
      | "partial"
      | "unpaid";
    status?:
      | "all"
      | "completed"
      | "draft"
      | "cancelled";
    sort?:
      | "newest"
      | "oldest"
      | "amount_desc";
    page?: string;
  }>;
}

function pageHref(
  params: Record<
    string,
    string | undefined
  >,
  page: number,
) {
  const search =
    new URLSearchParams();

  for (const [key, value] of Object.entries(
    params,
  )) {
    if (
      key !== "page" &&
      value
    ) {
      search.set(key, value);
    }
  }

  search.set("page", String(page));

  return `/purchases?${search.toString()}`;
}

export default async function PurchasesPage({
  searchParams,
}: PurchasesPageProps) {
  const params =
    await searchParams;

  const [list, suppliers] =
    await Promise.all([
      getPurchaseList({
        query: params.query,
        supplierId:
          params.supplier,
        paymentStatus:
          params.paymentStatus ??
          "all",
        status:
          params.status ?? "all",
        sort:
          params.sort ?? "newest",
        page: Number(
          params.page ?? 1,
        ),
        pageSize: 20,
      }),
      getActiveSuppliers(),
    ]);

  return (
    <div className="min-h-[calc(100vh-3.5rem)] bg-slate-50 p-3 dark:bg-[#071521] sm:p-4 md:p-5">
      <div className="mx-auto max-w-[1450px]">
        <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <div className="mb-2 flex items-center gap-2 text-[10px] text-slate-400">
              <span>Home</span>
              <span>›</span>
              <span>Purchases</span>
            </div>

            <h1 className="text-xl font-semibold tracking-tight">
              Purchases
            </h1>

            <p className="mt-1 text-[11px] text-slate-400">
              Track supplier purchases,
              bills and payment status.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <a href={`/purchases/export?${new URLSearchParams(Object.entries(params).filter(([,v]) => Boolean(v)) as Array<[string,string]>).toString()}`}>
              <ModuleButton variant="secondary">
                <Download className="size-3.5" />
                Export
              </ModuleButton>
            </a>

            <Link href="/purchases/add">
              <ModuleButton>
                <Plus className="size-3.5" />
                New Purchase
              </ModuleButton>
            </Link>
          </div>
        </div>

        <ModuleCard className="overflow-visible">
          <PurchaseFilters
            suppliers={suppliers}
          />

          <PurchaseTable
            purchases={
              list.purchases
            }
          />

          {list.count > 0 && (
            <div className="flex items-center border-t border-slate-200 px-4 py-3 dark:border-slate-800">
              <p className="text-[9px] text-slate-400">
                Showing{" "}
                {(list.page - 1) *
                  list.pageSize +
                  1}{" "}
                to{" "}
                {Math.min(
                  list.page *
                    list.pageSize,
                  list.count,
                )}{" "}
                of {list.count} purchases
              </p>

              <div className="ml-auto flex gap-1">
                <Link
                  href={pageHref(
                    params,
                    Math.max(
                      1,
                      list.page - 1,
                    ),
                  )}
                  className={
                    list.page <= 1
                      ? "pointer-events-none opacity-40"
                      : ""
                  }
                >
                  <span className="grid size-8 place-items-center rounded-md border border-slate-200 dark:border-slate-700">
                    <ChevronLeft className="size-3.5" />
                  </span>
                </Link>

                <span className="grid size-8 place-items-center rounded-md bg-indigo-600 text-[10px] text-white">
                  {list.page}
                </span>

                <Link
                  href={pageHref(
                    params,
                    Math.min(
                      list.totalPages,
                      list.page + 1,
                    ),
                  )}
                  className={
                    list.page >=
                    list.totalPages
                      ? "pointer-events-none opacity-40"
                      : ""
                  }
                >
                  <span className="grid size-8 place-items-center rounded-md border border-slate-200 dark:border-slate-700">
                    <ChevronRight className="size-3.5" />
                  </span>
                </Link>
              </div>
            </div>
          )}
        </ModuleCard>
      </div>
    </div>
  );
}
```

File: src/app/suppliers/[id]/edit/page.tsx

```tsx
import { notFound } from "next/navigation";
import { SupplierForm } from "@/components/suppliers/supplier-form";
import { updateSupplierAction } from "@/services/supplier-purchases/mutations";
import { getSupplierById } from "@/services/supplier-purchases/queries";
import { requireShopContext } from "@/services/supplier-purchases/auth";

interface PageProps { params: Promise<{ id: string }> }

export default async function EditSupplierPage({ params }: PageProps) {
  await requireShopContext("supplier_manage");
  const { id } = await params;
  const supplier = await getSupplierById(id);
  if (!supplier) notFound();

  async function action(formData: FormData) {
    "use server";
    return updateSupplierAction(id, formData);
  }

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/30 backdrop-blur-[1px]">
      <aside className="ml-auto h-full w-full max-w-[620px] overflow-hidden">
        <SupplierForm supplier={supplier} action={action} />
      </aside>
    </div>
  );
}

```

File: src/app/suppliers/[id]/page.tsx

```tsx
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Building2, Mail, MapPin, Pencil, Phone } from "lucide-react";
import { ModuleButton, ModuleCard, PaymentStatusBadge } from "@/components/supplier-purchases/module-ui";
import { getSupplierById, getSupplierLedger, getSupplierPurchaseHistory } from "@/services/supplier-purchases/queries";
import { money } from "@/lib/money";

interface PageProps { params: Promise<{ id: string }> }

export default async function SupplierDetailPage({ params }: PageProps) {
  const { id } = await params;
  const [supplier, purchases, ledger] = await Promise.all([
    getSupplierById(id),
    getSupplierPurchaseHistory(id),
    getSupplierLedger(id),
  ]);
  if (!supplier) notFound();

  const purchaseTotal = purchases.reduce((sum, p) => sum + Number(p.total_amount || 0), 0);
  const paidTotal = purchases.reduce((sum, p) => sum + Number(p.paid_amount || 0), 0);
  const dueTotal = purchases.reduce((sum, p) => sum + Number(p.due_amount || 0), Number(supplier.opening_balance || 0));

  return (
    <div className="min-h-[calc(100vh-3.5rem)] bg-slate-50 p-3 dark:bg-[#071521] sm:p-4 md:p-5">
      <div className="mx-auto max-w-[1450px] space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <Link href="/suppliers" className="mb-2 inline-flex items-center gap-1 text-xs text-slate-500 hover:text-indigo-600"><ArrowLeft className="size-3.5"/>Back to Suppliers</Link>
            <h1 className="text-xl font-semibold">{supplier.name}</h1>
            <p className="mt-1 text-[11px] text-slate-400">Supplier profile, purchase history, payments and ledger.</p>
          </div>
          <Link href={`/suppliers/${id}/edit`}><ModuleButton><Pencil className="size-3.5"/>Edit Supplier</ModuleButton></Link>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {[['Total Purchases', money(purchaseTotal)],['Amount Paid', money(paidTotal)],['Outstanding', money(dueTotal)],['Credit Days', `${supplier.credit_days} days`]].map(([label,value]) => (
            <ModuleCard key={label} className="p-4"><p className="text-[10px] text-slate-500">{label}</p><p className="mt-1 text-lg font-semibold">{value}</p></ModuleCard>
          ))}
        </div>

        <div className="grid gap-4 lg:grid-cols-[340px_1fr]">
          <ModuleCard className="p-4">
            <h2 className="text-xs font-semibold">Supplier Information</h2>
            <div className="mt-4 space-y-3 text-xs">
              <Info icon={Building2} label="Contact Person" value={supplier.contact_person || '—'} />
              <Info icon={Phone} label="Mobile" value={supplier.mobile || '—'} />
              <Info icon={Mail} label="Email" value={supplier.email || '—'} />
              <Info icon={MapPin} label="Address" value={supplier.address || '—'} />
              <div><p className="text-[9px] uppercase text-slate-400">GST / Tax</p><p className="mt-1">{supplier.gst_number || supplier.tax_number || '—'}</p></div>
              <div><p className="text-[9px] uppercase text-slate-400">Notes</p><p className="mt-1 whitespace-pre-wrap">{supplier.notes || '—'}</p></div>
            </div>
          </ModuleCard>

          <div className="space-y-4">
            <ModuleCard className="overflow-hidden">
              <div className="border-b border-slate-200 px-4 py-3 dark:border-slate-800"><h2 className="text-xs font-semibold">Purchase History</h2></div>
              {purchases.length ? <div className="overflow-x-auto"><table className="w-full min-w-[720px] text-[10px]"><thead><tr className="border-b border-slate-200 dark:border-slate-800">{['Purchase','Date','Total','Paid','Due','Status'].map(h=><th key={h} className="px-3 py-3 text-left text-slate-500">{h}</th>)}</tr></thead><tbody>{purchases.map(p=><tr key={p.id} className="border-b border-slate-100 last:border-0 dark:border-slate-800"><td className="px-3 py-3"><Link className="text-indigo-600 dark:text-indigo-400" href={`/purchases/${p.id}`}>{p.purchase_number}</Link></td><td className="px-3 py-3">{p.purchase_date}</td><td className="px-3 py-3">{money(p.total_amount)}</td><td className="px-3 py-3">{money(p.paid_amount)}</td><td className="px-3 py-3">{money(p.due_amount)}</td><td className="px-3 py-3"><PaymentStatusBadge status={p.payment_status}/></td></tr>)}</tbody></table></div> : <p className="p-6 text-center text-xs text-slate-400">No purchases for this supplier yet.</p>}
            </ModuleCard>

            <ModuleCard className="overflow-hidden">
              <div className="border-b border-slate-200 px-4 py-3 dark:border-slate-800"><h2 className="text-xs font-semibold">Supplier Ledger</h2></div>
              {ledger.length ? <div className="overflow-x-auto"><table className="w-full min-w-[760px] text-[10px]"><thead><tr className="border-b border-slate-200 dark:border-slate-800">{['Date','Type','Reference','Debit','Credit','Balance','Notes'].map(h=><th key={h} className="px-3 py-3 text-left text-slate-500">{h}</th>)}</tr></thead><tbody>{ledger.map((row,index)=><tr key={`${row.reference}-${index}`} className="border-b border-slate-100 last:border-0 dark:border-slate-800"><td className="px-3 py-3">{row.entry_date}</td><td className="px-3 py-3">{row.entry_type}</td><td className="px-3 py-3">{row.reference || '—'}</td><td className="px-3 py-3">{money(row.debit)}</td><td className="px-3 py-3">{money(row.credit)}</td><td className="px-3 py-3 font-medium">{money(row.running_balance)}</td><td className="px-3 py-3 text-slate-500">{row.notes || '—'}</td></tr>)}</tbody></table></div> : <p className="p-6 text-center text-xs text-slate-400">No ledger activity yet.</p>}
            </ModuleCard>
          </div>
        </div>
      </div>
    </div>
  );
}

function Info({ icon: Icon, label, value }: { icon: typeof Building2; label: string; value: string }) {
  return <div className="flex gap-2"><Icon className="mt-0.5 size-3.5 shrink-0 text-slate-400"/><div><p className="text-[9px] uppercase text-slate-400">{label}</p><p className="mt-0.5">{value}</p></div></div>;
}

```

File: src/app/suppliers/add/page.tsx

```tsx
import { SupplierForm } from "@/components/suppliers/supplier-form";
import { createSupplierAction } from "@/services/supplier-purchases/mutations";
import { requireShopContext } from "@/services/supplier-purchases/auth";

export default async function AddSupplierPage() {
  await requireShopContext("supplier_manage");

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/30 backdrop-blur-[1px]">
      <aside className="ml-auto h-full w-full max-w-[620px] overflow-hidden">
        <SupplierForm action={createSupplierAction} />
      </aside>
    </div>
  );
}

```

File: src/app/suppliers/error.tsx

```tsx
"use client";
export default function ErrorPage({ reset }: { error: Error; reset: () => void }) { return <div className="grid min-h-[60vh] place-items-center p-6"><div className="max-w-md rounded-xl border border-red-200 bg-white p-6 text-center shadow-sm dark:border-red-900 dark:bg-[#102331]"><h2 className="text-base font-semibold">Unable to load suppliers</h2><p className="mt-2 text-xs text-slate-500">Something went wrong while loading supplier data.</p><button onClick={reset} className="mt-4 rounded-md bg-indigo-600 px-4 py-2 text-xs font-medium text-white">Retry</button></div></div>; }

```

File: src/app/suppliers/export/route.ts

```ts
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { requireShopContext } from "@/services/supplier-purchases/auth";

function csvCell(value: unknown) { const s = String(value ?? ""); return `"${s.replaceAll('"','""')}"`; }

export async function GET(request: NextRequest) {
  const context = await requireShopContext("read");
  const supabase = await createClient();
  const q = request.nextUrl.searchParams.get("query")?.trim() || null;
  const status = request.nextUrl.searchParams.get("status") || "all";
  const sort = request.nextUrl.searchParams.get("sort") || "name_asc";
  const { data, error } = await supabase.rpc("billnivo_supplier_list", { p_shop_id: context.shopId, p_search: q, p_status: status, p_sort: sort, p_offset: 0, p_limit: 5000 });
  if (error) return NextResponse.json({ message: "Unable to export suppliers." }, { status: 500 });
  const rows = [
    ['Supplier','Contact Person','Mobile','Email','GST/Tax','Total Purchases','Paid','Outstanding','Status'],
    ...(data ?? []).map((r: Record<string, unknown>) => [r.name,r.contact_person,r.mobile,r.email,r.gst_number ?? r.tax_number,r.total_purchases,r.paid_amount,r.outstanding_amount,r.is_active ? 'Active':'Inactive'])
  ];
  const csv = rows.map(row => row.map(csvCell).join(',')).join('\n');
  return new NextResponse(csv, { headers: { 'Content-Type':'text/csv; charset=utf-8', 'Content-Disposition':'attachment; filename="billnivo-suppliers.csv"' } });
}

```

File: src/app/suppliers/loading.tsx

```tsx
export default function Loading() {
  return <div className="min-h-[calc(100vh-3.5rem)] bg-slate-50 p-5 dark:bg-[#071521]"><div className="mx-auto max-w-[1450px] animate-pulse space-y-4"><div className="h-7 w-40 rounded bg-slate-200 dark:bg-slate-800"/><div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{Array.from({length:4}).map((_,i)=><div key={i} className="h-24 rounded-xl bg-slate-200 dark:bg-slate-800"/>)}</div><div className="h-[420px] rounded-xl bg-slate-200 dark:bg-slate-800"/></div></div>;
}

```

File: src/app/suppliers/page.tsx

```tsx
import {
  Banknote,
  Download,
  ChevronLeft,
  ChevronRight,
  Plus,
  ReceiptIndianRupee,
  UserRoundCheck,
  UsersRound,
} from "lucide-react";
import Link from "next/link";
import {
  SupplierFilters,
} from "@/components/suppliers/supplier-filters";
import {
  SupplierTable,
} from "@/components/suppliers/supplier-table";
import {
  ModuleButton,
  ModuleCard,
} from "@/components/supplier-purchases/module-ui";
import {
  getSupplierList,
  getSupplierStats,
} from "@/services/supplier-purchases/queries";
import { money } from "@/lib/money";

interface SuppliersPageProps {
  searchParams: Promise<{
    query?: string;
    status?: "all" | "active" | "inactive";
    sort?:
      | "name_asc"
      | "name_desc"
      | "outstanding_desc";
    page?: string;
  }>;
}

function pageHref(
  params: Record<
    string,
    string | undefined
  >,
  page: number,
) {
  const search =
    new URLSearchParams();

  for (const [key, value] of Object.entries(
    params,
  )) {
    if (
      key !== "page" &&
      value
    ) {
      search.set(key, value);
    }
  }

  search.set("page", String(page));

  return `/suppliers?${search.toString()}`;
}

export default async function SuppliersPage({
  searchParams,
}: SuppliersPageProps) {
  const params =
    await searchParams;

  const [list, stats] =
    await Promise.all([
      getSupplierList({
        query: params.query,
        status:
          params.status ?? "all",
        sort:
          params.sort ??
          "name_asc",
        page: Number(
          params.page ?? 1,
        ),
        pageSize: 20,
      }),
      getSupplierStats(),
    ]);

  const cards = [
    {
      label: "Total Suppliers",
      value:
        stats.total_suppliers.toLocaleString(
          "en-IN",
        ),
      note: `Active ${stats.active_suppliers}`,
      icon: UsersRound,
      iconClass:
        "bg-violet-50 text-violet-600 dark:bg-violet-500/10 dark:text-violet-400",
    },
    {
      label: "Total Purchases",
      value: money(
        stats.month_purchases,
      ),
      note: "This month",
      icon: ReceiptIndianRupee,
      iconClass:
        "bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-400",
    },
    {
      label: "Amount Paid",
      value: money(
        stats.month_paid,
      ),
      note: "This month",
      icon: Banknote,
      iconClass:
        "bg-green-50 text-green-600 dark:bg-green-500/10 dark:text-green-400",
    },
    {
      label: "Amount Payable",
      value: money(
        stats.total_payable,
      ),
      note: `Overdue ${stats.overdue_count}`,
      icon: UserRoundCheck,
      iconClass:
        "bg-red-50 text-red-600 dark:bg-red-500/10 dark:text-red-400",
    },
  ];

  return (
    <div className="min-h-[calc(100vh-3.5rem)] bg-slate-50 p-3 dark:bg-[#071521] sm:p-4 md:p-5">
      <div className="mx-auto max-w-[1450px]">
        <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <div className="mb-2 flex items-center gap-2 text-[10px] text-slate-400">
              <span>Home</span>
              <span>›</span>
              <span>Suppliers</span>
            </div>

            <h1 className="text-xl font-semibold tracking-tight">
              Suppliers
            </h1>

            <p className="mt-1 text-[11px] text-slate-400">
              Manage supplier details,
              purchase history and
              payables.
            </p>
          </div>

          <div className="flex gap-2">
          <a href={`/suppliers/export?${new URLSearchParams(Object.entries(params).filter(([,v]) => Boolean(v)) as Array<[string,string]>).toString()}`}><ModuleButton variant="secondary"><Download className="size-3.5"/>Export</ModuleButton></a>
          <Link href="/suppliers/add">
            <ModuleButton>
              <Plus className="size-3.5" />
              Add Supplier
            </ModuleButton>
          </Link>
          </div>
        </div>

        <div className="mb-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {cards.map((card) => {
            const Icon = card.icon;

            return (
              <ModuleCard
                key={card.label}
                className="flex min-h-24 items-center gap-3 p-4"
              >
                <div
                  className={`grid size-10 shrink-0 place-items-center rounded-full ${card.iconClass}`}
                >
                  <Icon className="size-4" />
                </div>

                <div>
                  <p className="text-[10px] text-slate-500">
                    {card.label}
                  </p>
                  <p className="mt-0.5 text-xl font-semibold">
                    {card.value}
                  </p>
                  <p className="mt-0.5 text-[9px] text-slate-400">
                    {card.note}
                  </p>
                </div>
              </ModuleCard>
            );
          })}
        </div>

        <ModuleCard className="overflow-visible">
          <SupplierFilters />
          <SupplierTable
            suppliers={
              list.suppliers
            }
          />

          {list.count > 0 && (
            <div className="flex items-center border-t border-slate-200 px-4 py-3 dark:border-slate-800">
              <p className="text-[9px] text-slate-400">
                Showing{" "}
                {(list.page - 1) *
                  list.pageSize +
                  1}{" "}
                to{" "}
                {Math.min(
                  list.page *
                    list.pageSize,
                  list.count,
                )}{" "}
                of {list.count} suppliers
              </p>

              <div className="ml-auto flex gap-1">
                <Link
                  href={pageHref(
                    params,
                    Math.max(
                      1,
                      list.page - 1,
                    ),
                  )}
                  className={
                    list.page <= 1
                      ? "pointer-events-none opacity-40"
                      : ""
                  }
                >
                  <span className="grid size-8 place-items-center rounded-md border border-slate-200 dark:border-slate-700">
                    <ChevronLeft className="size-3.5" />
                  </span>
                </Link>

                <span className="grid size-8 place-items-center rounded-md bg-indigo-600 text-[10px] text-white">
                  {list.page}
                </span>

                <Link
                  href={pageHref(
                    params,
                    Math.min(
                      list.totalPages,
                      list.page + 1,
                    ),
                  )}
                  className={
                    list.page >=
                    list.totalPages
                      ? "pointer-events-none opacity-40"
                      : ""
                  }
                >
                  <span className="grid size-8 place-items-center rounded-md border border-slate-200 dark:border-slate-700">
                    <ChevronRight className="size-3.5" />
                  </span>
                </Link>
              </div>
            </div>
          )}
        </ModuleCard>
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
  { label: "Payments", icon: CreditCard, href: "/payments" },
  { label: "Expenses", icon: HandCoins, href: "/expenses" },
  { label: "Profit & Loss", icon: BarChart3, href: "/profit-loss" },
  { label: "Reports", icon: FileBarChart, href: "/reports" },
  { label: "Users", icon: Users, href: "/settings/shop-users" },
  { label: "Settings", icon: Settings, href: "/settings/shop-users" },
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
          mobileOpen
            ? "translate-x-0"
            : "-translate-x-full"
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
                    : "text-slate-500 hover:bg-slate-100 hover:text-slate-950 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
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
              <p className="text-[10px] font-semibold text-slate-700 dark:text-slate-200">
                Need Help?
              </p>
              <p className="mt-0.5 text-[9px] text-slate-400">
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

File: src/components/purchases/product-search.tsx

```tsx
"use client";

import {
  Search,
  X,
} from "lucide-react";
import {
  useEffect,
  useRef,
  useState,
} from "react";
import type {
  ProductSearchResult,
} from "@/types/supplier-purchase";
import {
  ModuleInput,
} from "@/components/supplier-purchases/module-ui";
import {
  money,
  quantity,
} from "@/lib/money";

export function ProductSearch({
  onSelect,
}: {
  onSelect: (
    product: ProductSearchResult,
  ) => void;
}) {
  const [query, setQuery] =
    useState("");
  const [results, setResults] =
    useState<ProductSearchResult[]>(
      [],
    );
  const [loading, setLoading] =
    useState(false);
  const controllerRef =
    useRef<AbortController | null>(
      null,
    );

  useEffect(() => {
    if (query.trim().length < 2) {
      setResults([]);
      setLoading(false);
      return;
    }

    const timeout =
      window.setTimeout(
        async () => {
          controllerRef.current?.abort();

          const controller =
            new AbortController();

          controllerRef.current =
            controller;

          setLoading(true);

          try {
            const response =
              await fetch(
                `/api/purchases/products?q=${encodeURIComponent(
                  query.trim(),
                )}`,
                {
                  signal:
                    controller.signal,
                },
              );

            const json =
              (await response.json()) as {
                products?: ProductSearchResult[];
              };

            setResults(
              json.products ?? [],
            );
          } catch (error) {
            if (
              !(
                error instanceof DOMException &&
                error.name ===
                  "AbortError"
              )
            ) {
              setResults([]);
            }
          } finally {
            setLoading(false);
          }
        },
        300,
      );

    return () => {
      window.clearTimeout(timeout);
    };
  }, [query]);

  return (
    <div className="relative">
      <Search className="absolute left-3 top-1/2 z-10 size-3.5 -translate-y-1/2 text-slate-400" />

      <ModuleInput
        value={query}
        onChange={(event) =>
          setQuery(event.target.value)
        }
        placeholder="Search product by name / SKU / barcode"
        className="pl-9 pr-8"
      />

      {query && (
        <button
          type="button"
          onClick={() => {
            setQuery("");
            setResults([]);
          }}
          className="absolute right-2.5 top-1/2 -translate-y-1/2"
        >
          <X className="size-3.5 text-slate-400" />
        </button>
      )}

      {(results.length > 0 ||
        loading) && (
        <div className="absolute left-0 right-0 top-11 z-40 overflow-hidden rounded-lg border border-slate-200 bg-white shadow-xl dark:border-slate-700 dark:bg-slate-900">
          {loading && (
            <div className="px-3 py-3 text-xs text-slate-400">
              Searching products...
            </div>
          )}

          {results.map(
            (product) => (
              <button
                key={product.id}
                type="button"
                onClick={() => {
                  onSelect(product);
                  setQuery("");
                  setResults([]);
                }}
                className="flex w-full items-center justify-between gap-4 border-b border-slate-100 px-3 py-2.5 text-left last:border-0 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800"
              >
                <div>
                  <p className="text-xs font-medium">
                    {product.name}
                  </p>

                  <p className="mt-0.5 text-[9px] text-slate-400">
                    SKU:{" "}
                    {product.sku ||
                      "—"}{" "}
                    · Stock:{" "}
                    {quantity(
                      product.current_stock,
                    )}{" "}
                    {product.unit_name ||
                      ""}
                  </p>
                </div>

                <span className="whitespace-nowrap text-[10px] font-medium">
                  {money(
                    product.purchase_price,
                  )}
                </span>
              </button>
            ),
          )}
        </div>
      )}
    </div>
  );
}
```

File: src/components/purchases/purchase-actions.tsx

```tsx
"use client";

import {
  Ban,
  Banknote,
  Download,
  Pencil,
  Printer,
} from "lucide-react";
import Link from "next/link";
import {
  useRouter,
} from "next/navigation";
import {
  useState,
  useTransition,
} from "react";
import {
  cancelPurchaseAction,
} from "@/services/supplier-purchases/mutations";
import {
  ConfirmDialog,
  ModuleButton,
  ModuleToast,
  useModuleToast,
} from "@/components/supplier-purchases/module-ui";
import { RecordPaymentDialog } from "./record-payment-dialog";

export function PurchaseActions({
  purchaseId,
  purchaseNumber,
  status,
  dueAmount,
}: {
  purchaseId: string;
  purchaseNumber: string;
  status: string;
  dueAmount: string | number;
}) {
  const router = useRouter();
  const [paymentOpen, setPaymentOpen] =
    useState(false);
  const [cancelOpen, setCancelOpen] =
    useState(false);
  const [pending, startTransition] =
    useTransition();
  const notification =
    useModuleToast();

  function cancel() {
    startTransition(async () => {
      const result =
        await cancelPurchaseAction(
          purchaseId,
        );

      if (result.ok) {
        notification.success(
          result.message,
        );
        setCancelOpen(false);
        router.refresh();
      } else {
        notification.error(
          result.message,
        );
      }
    });
  }

  return (
    <>
      <div className="flex flex-wrap gap-2 print:hidden">
        {status !== "cancelled" && (
          <Link
            href={`/purchases/${purchaseId}/edit`}
          >
            <ModuleButton variant="secondary">
              <Pencil className="size-3.5" />
              Edit
            </ModuleButton>
          </Link>
        )}

        {status !== "cancelled" &&
          Number(dueAmount) > 0 && (
            <ModuleButton
              onClick={() =>
                setPaymentOpen(true)
              }
            >
              <Banknote className="size-3.5" />
              Record Payment
            </ModuleButton>
          )}

        <ModuleButton
          variant="secondary"
          onClick={() =>
            window.print()
          }
        >
          <Printer className="size-3.5" />
          Print
        </ModuleButton>

        <a
          href={`/purchases/${purchaseId}/pdf`}
        >
          <ModuleButton variant="secondary">
            <Download className="size-3.5" />
            PDF
          </ModuleButton>
        </a>

        {status !== "cancelled" && (
          <ModuleButton
            variant="danger"
            onClick={() =>
              setCancelOpen(true)
            }
          >
            <Ban className="size-3.5" />
            Cancel Purchase
          </ModuleButton>
        )}
      </div>

      <RecordPaymentDialog
        open={paymentOpen}
        purchaseId={purchaseId}
        dueAmount={dueAmount}
        onClose={() =>
          setPaymentOpen(false)
        }
      />

      <ConfirmDialog
        open={cancelOpen}
        title={`Cancel purchase ${purchaseNumber}?`}
        description="Inventory quantities and supplier dues will be adjusted. Existing supplier payments remain in the supplier ledger as supplier credit."
        confirmText="Cancel Purchase"
        loading={pending}
        onCancel={() =>
          setCancelOpen(false)
        }
        onConfirm={cancel}
      />

      {notification.toast && (
        <ModuleToast
          {...notification.toast}
          onClose={
            notification.clear
          }
        />
      )}
    </>
  );
}
```

File: src/components/purchases/purchase-filters.tsx

```tsx
"use client";

import {
  Filter,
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
  ModuleInput,
  ModuleSelect,
} from "@/components/supplier-purchases/module-ui";

export function PurchaseFilters({
  suppliers,
}: {
  suppliers: Array<{
    id: string;
    name: string;
  }>;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();

  const [query, setQuery] = useState(
    params.get("query") ?? "",
  );

  function update(
    key: string,
    value: string,
  ) {
    const next = new URLSearchParams(
      params.toString(),
    );

    if (
      !value ||
      value === "all" ||
      (key === "sort" &&
        value === "newest")
    ) {
      next.delete(key);
    } else {
      next.set(key, value);
    }

    next.delete("page");

    router.replace(
      `${pathname}?${next.toString()}`,
      {
        scroll: false,
      },
    );
  }

  useEffect(() => {
    const timeout =
      window.setTimeout(() => {
        if (
          query !==
          (params.get("query") ?? "")
        ) {
          update("query", query);
        }
      }, 350);

    return () =>
      window.clearTimeout(timeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query]);

  return (
    <div className="grid gap-2 border-b border-slate-200 p-3 dark:border-slate-800 sm:grid-cols-2 xl:grid-cols-[minmax(240px,1fr)_180px_145px_145px_145px_auto]">
      <div className="relative">
        <Search className="absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-slate-400" />

        <ModuleInput
          value={query}
          onChange={(event) =>
            setQuery(event.target.value)
          }
          placeholder="Search purchase no., supplier invoice or supplier..."
          className="pl-9"
        />
      </div>

      <ModuleSelect
        value={
          params.get("supplier") ??
          "all"
        }
        onChange={(event) =>
          update(
            "supplier",
            event.target.value,
          )
        }
      >
        <option value="all">
          All Suppliers
        </option>

        {suppliers.map(
          (supplier) => (
            <option
              key={supplier.id}
              value={supplier.id}
            >
              {supplier.name}
            </option>
          ),
        )}
      </ModuleSelect>

      <ModuleSelect
        value={
          params.get(
            "paymentStatus",
          ) ?? "all"
        }
        onChange={(event) =>
          update(
            "paymentStatus",
            event.target.value,
          )
        }
      >
        <option value="all">
          All Payments
        </option>
        <option value="paid">
          Paid
        </option>
        <option value="partial">
          Partial
        </option>
        <option value="unpaid">
          Unpaid
        </option>
      </ModuleSelect>

      <ModuleSelect
        value={
          params.get("status") ?? "all"
        }
        onChange={(event) =>
          update(
            "status",
            event.target.value,
          )
        }
      >
        <option value="all">
          All Status
        </option>
        <option value="completed">
          Completed
        </option>
        <option value="draft">
          Draft
        </option>
        <option value="cancelled">
          Cancelled
        </option>
      </ModuleSelect>

      <ModuleSelect
        value={
          params.get("sort") ??
          "newest"
        }
        onChange={(event) =>
          update(
            "sort",
            event.target.value,
          )
        }
      >
        <option value="newest">
          Newest
        </option>
        <option value="oldest">
          Oldest
        </option>
        <option value="amount_desc">
          Highest Amount
        </option>
      </ModuleSelect>

      <div className="flex h-9 items-center justify-center gap-2 rounded-md border border-slate-200 px-3 text-xs text-slate-500 dark:border-slate-700">
        <Filter className="size-3.5" />
        Filter
      </div>
    </div>
  );
}
```

File: src/components/purchases/purchase-form.tsx

```tsx
"use client";

import {
  CalendarDays,
  Plus,
  Save,
  Trash2,
  X,
} from "lucide-react";
import {
  useRouter,
} from "next/navigation";
import {
  FormEvent,
  useMemo,
  useState,
} from "react";
import Decimal from "decimal.js";
import type {
  ActionResult,
  PaymentMethod,
  ProductSearchResult,
  PurchaseDetail,
  PurchaseDraftItem,
  PurchaseFormPayload,
} from "@/types/supplier-purchase";
import {
  calculatePurchaseLine,
  calculatePurchaseTotals,
  money,
  plainMoney,
} from "@/lib/money";
import { ProductSearch } from "./product-search";
import {
  ModuleButton,
  ModuleField,
  ModuleInput,
  ModuleSelect,
  ModuleTextarea,
  ModuleToast,
  useModuleToast,
} from "@/components/supplier-purchases/module-ui";

interface SupplierOption {
  id: string;
  name: string;
  credit_days: number;
}

interface PurchaseFormProps {
  mode: "add" | "edit";
  suppliers: SupplierOption[];
  purchase?: PurchaseDetail;
  action: (
    formData: FormData,
  ) => Promise<ActionResult>;
}

function isoToday() {
  const date = new Date();

  return [
    date.getFullYear(),
    String(
      date.getMonth() + 1,
    ).padStart(2, "0"),
    String(
      date.getDate(),
    ).padStart(2, "0"),
  ].join("-");
}

function draftItems(
  purchase?: PurchaseDetail,
): PurchaseDraftItem[] {
  return (
    purchase?.items.map((item) => ({
      key: item.id,
      product_id:
        item.product_id,
      product_name:
        item.product_name,
      sku: item.sku ?? "",
      unit_name:
        item.unit_name ?? "",
      quantity: String(
        item.quantity,
      ),
      purchase_price: String(
        item.purchase_price,
      ),
      discount_amount: String(
        item.discount_amount,
      ),
      tax_rate: String(
        item.tax_rate,
      ),
    })) ?? []
  );
}

export function PurchaseForm({
  mode,
  suppliers,
  purchase,
  action,
}: PurchaseFormProps) {
  const router = useRouter();

  const [supplierId, setSupplierId] =
    useState(
      purchase?.supplier_id ?? "",
    );

  const [
    supplierInvoiceNumber,
    setSupplierInvoiceNumber,
  ] = useState(
    purchase?.supplier_invoice_number ??
      "",
  );

  const [
    purchaseDate,
    setPurchaseDate,
  ] = useState(
    purchase?.purchase_date ??
      isoToday(),
  );

  const [dueDate, setDueDate] =
    useState(
      purchase?.due_date ?? "",
    );

  const [
    purchaseDiscount,
    setPurchaseDiscount,
  ] = useState(
    String(
      purchase?.discount_amount ??
        "0.00",
    ),
  );

  const [
    otherCharges,
    setOtherCharges,
  ] = useState(
    String(
      purchase?.other_charges ??
        "0.00",
    ),
  );

  const [notes, setNotes] =
    useState(
      purchase?.notes ?? "",
    );

  const [amountPaid, setAmountPaid] =
    useState(
      mode === "add"
        ? "0.00"
        : String(
            purchase?.paid_amount ??
              "0.00",
          ),
    );

  const [
    paymentMethod,
    setPaymentMethod,
  ] = useState<PaymentMethod>(
    "credit",
  );

  const [
    paymentReference,
    setPaymentReference,
  ] = useState("");

  const [items, setItems] =
    useState<PurchaseDraftItem[]>(
      () => draftItems(purchase),
    );

  const [errors, setErrors] =
    useState<Record<string, string>>(
      {},
    );

  const [loading, setLoading] =
    useState(false);

  const notification =
    useModuleToast();

  const totals = useMemo(
    () =>
      calculatePurchaseTotals(
        items.map((item) => ({
          quantity:
            item.quantity || 0,
          purchasePrice:
            item.purchase_price || 0,
          discountAmount:
            item.discount_amount || 0,
          taxRate:
            item.tax_rate || 0,
        })),
        purchaseDiscount || 0,
        otherCharges || 0,
      ),
    [
      items,
      purchaseDiscount,
      otherCharges,
    ],
  );

  const effectivePaid =
    mode === "edit"
      ? new Decimal(
          purchase?.paid_amount ?? 0,
        )
      : paymentMethod === "credit"
        ? new Decimal(0)
        : new Decimal(
            amountPaid || 0,
          );

  const balanceDue =
    Decimal.max(
      totals.grandTotal.minus(
        effectivePaid,
      ),
      0,
    );

  function addProduct(
    product: ProductSearchResult,
  ) {
    const existing =
      items.find(
        (item) =>
          item.product_id ===
          product.id,
      );

    if (existing) {
      setItems((current) =>
        current.map((item) =>
          item.product_id ===
          product.id
            ? {
                ...item,
                quantity: new Decimal(
                  item.quantity || 0,
                )
                  .plus(1)
                  .toString(),
              }
            : item,
        ),
      );

      return;
    }

    setItems((current) => [
      ...current,
      {
        key: crypto.randomUUID(),
        product_id: product.id,
        product_name:
          product.name,
        sku: product.sku ?? "",
        unit_name:
          product.unit_name ?? "",
        quantity: "1",
        purchase_price: String(
          product.purchase_price,
        ),
        discount_amount: "0",
        tax_rate: String(
          product.tax_rate,
        ),
      },
    ]);

    setErrors((current) => ({
      ...current,
      items: "",
    }));
  }

  function updateItem(
    key: string,
    field:
      | "quantity"
      | "purchase_price"
      | "discount_amount"
      | "tax_rate",
    value: string,
  ) {
    setItems((current) =>
      current.map((item) =>
        item.key === key
          ? {
              ...item,
              [field]: value,
            }
          : item,
      ),
    );
  }

  function removeItem(key: string) {
    setItems((current) =>
      current.filter(
        (item) =>
          item.key !== key,
      ),
    );
  }

  function changeSupplier(
    id: string,
  ) {
    setSupplierId(id);

    if (
      mode === "add" &&
      purchaseDate
    ) {
      const supplier =
        suppliers.find(
          (item) =>
            item.id === id,
        );

      if (supplier) {
        const date = new Date(
          `${purchaseDate}T00:00:00`,
        );

        date.setDate(
          date.getDate() +
            supplier.credit_days,
        );

        setDueDate(
          [
            date.getFullYear(),
            String(
              date.getMonth() + 1,
            ).padStart(2, "0"),
            String(
              date.getDate(),
            ).padStart(2, "0"),
          ].join("-"),
        );
      }
    }
  }

  async function submit(
    event: FormEvent,
  ) {
    event.preventDefault();

    if (loading) {
      return;
    }

    const payload: PurchaseFormPayload =
      {
        supplier_id: supplierId,
        supplier_invoice_number:
          supplierInvoiceNumber,
        purchase_date: purchaseDate,
        due_date: dueDate,
        discount_amount:
          purchaseDiscount,
        other_charges:
          otherCharges,
        notes,
        amount_paid:
          mode === "add"
            ? amountPaid
            : String(
                purchase?.paid_amount ??
                  0,
              ),
        payment_method:
          mode === "add"
            ? paymentMethod
            : "credit",
        payment_reference:
          paymentReference,
        items: items.map((item) => ({
          product_id:
            item.product_id,
          quantity:
            item.quantity,
          purchase_price:
            item.purchase_price,
          discount_amount:
            item.discount_amount,
          tax_rate:
            item.tax_rate,
        })),
      };

    const formData =
      new FormData();

    formData.set(
      "payload",
      JSON.stringify(payload),
    );

    setErrors({});
    setLoading(true);

    const result =
      await action(formData);

    setLoading(false);

    if (!result.ok) {
      setErrors(
        result.fieldErrors ?? {},
      );
      notification.error(
        result.message,
      );
      return;
    }

    notification.success(
      result.message,
    );

    window.setTimeout(() => {
      router.push(
        result.id
          ? `/purchases/${result.id}`
          : "/purchases",
      );
      router.refresh();
    }, 600);
  }

  return (
    <>
      <form
        onSubmit={submit}
        className="flex h-full min-h-0 flex-col bg-white dark:bg-[#0b1d2b]"
      >
        <div className="flex items-start justify-between border-b border-slate-200 px-4 py-3 dark:border-slate-800">
          <div>
            <h1 className="text-sm font-semibold">
              {mode === "add"
                ? "New Purchase"
                : "Edit Purchase"}
            </h1>

            {purchase && (
              <p className="mt-1 text-[10px] text-slate-400">
                {
                  purchase.purchase_number
                }
              </p>
            )}
          </div>

          <button
            type="button"
            onClick={() =>
              router.back()
            }
            className="grid size-8 place-items-center rounded-md hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="size-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4">
          <div className="grid gap-3 md:grid-cols-2">
            <ModuleField
              label="Supplier"
              required
              error={
                errors.supplier_id
              }
            >
              <ModuleSelect
                value={supplierId}
                onChange={(event) =>
                  changeSupplier(
                    event.target.value,
                  )
                }
              >
                <option value="">
                  Select supplier
                </option>

                {suppliers.map(
                  (supplier) => (
                    <option
                      key={
                        supplier.id
                      }
                      value={
                        supplier.id
                      }
                    >
                      {
                        supplier.name
                      }
                    </option>
                  ),
                )}
              </ModuleSelect>
            </ModuleField>

            <ModuleField
              label="Supplier Invoice Number"
            >
              <ModuleInput
                value={
                  supplierInvoiceNumber
                }
                onChange={(event) =>
                  setSupplierInvoiceNumber(
                    event.target.value,
                  )
                }
                placeholder="Supplier invoice no."
              />
            </ModuleField>

            <ModuleField
              label="Purchase Date"
              required
              error={
                errors.purchase_date
              }
            >
              <ModuleInput
                type="date"
                value={purchaseDate}
                onChange={(event) =>
                  setPurchaseDate(
                    event.target.value,
                  )
                }
              />
            </ModuleField>

            <ModuleField
              label="Due Date"
              error={errors.due_date}
            >
              <ModuleInput
                type="date"
                value={dueDate}
                min={purchaseDate}
                onChange={(event) =>
                  setDueDate(
                    event.target.value,
                  )
                }
              />
            </ModuleField>
          </div>

          <div className="my-5 border-t border-slate-200 dark:border-slate-800" />

          <div>
            <h2 className="text-xs font-semibold">
              Add Products
            </h2>

            <div className="mt-3">
              <ProductSearch
                onSelect={addProduct}
              />
            </div>

            {errors.items && (
              <p className="mt-2 text-[10px] text-red-500">
                {errors.items}
              </p>
            )}

            <div className="mt-3 overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-700">
              <table className="w-full min-w-[780px]">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-700">
                    {[
                      "Product",
                      "Qty",
                      "Purchase Price",
                      "Discount",
                      "Tax %",
                      "Line Total",
                      "",
                    ].map(
                      (heading) => (
                        <th
                          key={
                            heading
                          }
                          className="px-2 py-2 text-left text-[9px] font-semibold text-slate-500"
                        >
                          {
                            heading
                          }
                        </th>
                      ),
                    )}
                  </tr>
                </thead>

                <tbody>
                  {items.map(
                    (item) => {
                      const line =
                        calculatePurchaseLine(
                          {
                            quantity:
                              item.quantity ||
                              0,
                            purchasePrice:
                              item.purchase_price ||
                              0,
                            discountAmount:
                              item.discount_amount ||
                              0,
                            taxRate:
                              item.tax_rate ||
                              0,
                          },
                        );

                      return (
                        <tr
                          key={
                            item.key
                          }
                          className="border-b border-slate-100 last:border-0 dark:border-slate-800"
                        >
                          <td className="px-2 py-2">
                            <p className="text-[10px] font-medium">
                              {
                                item.product_name
                              }
                            </p>
                            <p className="text-[8px] text-slate-400">
                              {
                                item.sku ||
                                "No SKU"
                              }
                            </p>
                          </td>

                          <td className="w-24 px-2 py-2">
                            <ModuleInput
                              type="number"
                              min="0.001"
                              step="0.001"
                              value={
                                item.quantity
                              }
                              onChange={(
                                event,
                              ) =>
                                updateItem(
                                  item.key,
                                  "quantity",
                                  event
                                    .target
                                    .value,
                                )
                              }
                            />
                          </td>

                          <td className="w-32 px-2 py-2">
                            <ModuleInput
                              type="number"
                              min="0"
                              step="0.01"
                              value={
                                item.purchase_price
                              }
                              onChange={(
                                event,
                              ) =>
                                updateItem(
                                  item.key,
                                  "purchase_price",
                                  event
                                    .target
                                    .value,
                                )
                              }
                            />
                          </td>

                          <td className="w-28 px-2 py-2">
                            <ModuleInput
                              type="number"
                              min="0"
                              step="0.01"
                              value={
                                item.discount_amount
                              }
                              onChange={(
                                event,
                              ) =>
                                updateItem(
                                  item.key,
                                  "discount_amount",
                                  event
                                    .target
                                    .value,
                                )
                              }
                            />
                          </td>

                          <td className="w-24 px-2 py-2">
                            <ModuleInput
                              type="number"
                              min="0"
                              max="100"
                              step="0.001"
                              value={
                                item.tax_rate
                              }
                              onChange={(
                                event,
                              ) =>
                                updateItem(
                                  item.key,
                                  "tax_rate",
                                  event
                                    .target
                                    .value,
                                )
                              }
                            />
                          </td>

                          <td className="whitespace-nowrap px-2 py-2 text-[10px] font-medium">
                            {money(
                              line.total,
                            )}
                          </td>

                          <td className="px-2 py-2">
                            <button
                              type="button"
                              onClick={() =>
                                removeItem(
                                  item.key,
                                )
                              }
                              className="text-red-500"
                            >
                              <Trash2 className="size-3.5" />
                            </button>
                          </td>
                        </tr>
                      );
                    },
                  )}

                  {!items.length && (
                    <tr>
                      <td
                        colSpan={7}
                        className="px-3 py-8 text-center text-[10px] text-slate-400"
                      >
                        Search and add
                        products to this
                        purchase.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className="mt-5 grid gap-5 lg:grid-cols-[1fr_320px]">
            <div>
              <ModuleField label="Notes">
                <ModuleTextarea
                  value={notes}
                  onChange={(event) =>
                    setNotes(
                      event.target.value,
                    )
                  }
                  placeholder="Purchase notes"
                />
              </ModuleField>

              {mode === "add" && (
                <div className="mt-4">
                  <h2 className="text-xs font-semibold">
                    Payment Method
                  </h2>

                  <div className="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-5">
                    {(
                      [
                        "cash",
                        "upi",
                        "card",
                        "bank",
                        "credit",
                      ] as PaymentMethod[]
                    ).map(
                      (method) => (
                        <button
                          key={
                            method
                          }
                          type="button"
                          onClick={() =>
                            setPaymentMethod(
                              method,
                            )
                          }
                          className={`h-9 rounded-md border text-[10px] font-medium capitalize ${
                            paymentMethod ===
                            method
                              ? "border-indigo-600 bg-indigo-50 text-indigo-600 dark:bg-indigo-500/10"
                              : "border-slate-200 dark:border-slate-700"
                          }`}
                        >
                          {method}
                        </button>
                      ),
                    )}
                  </div>

                  {paymentMethod !==
                    "credit" && (
                    <div className="mt-3 grid gap-3 sm:grid-cols-2">
                      <ModuleField
                        label="Amount Paid"
                        error={
                          errors.amount_paid
                        }
                      >
                        <ModuleInput
                          type="number"
                          min="0"
                          step="0.01"
                          max={plainMoney(
                            totals.grandTotal,
                          )}
                          value={
                            amountPaid
                          }
                          onChange={(
                            event,
                          ) =>
                            setAmountPaid(
                              event
                                .target
                                .value,
                            )
                          }
                        />
                      </ModuleField>

                      <ModuleField label="Reference / UTR">
                        <ModuleInput
                          value={
                            paymentReference
                          }
                          onChange={(
                            event,
                          ) =>
                            setPaymentReference(
                              event
                                .target
                                .value,
                            )
                          }
                          placeholder="Optional reference"
                        />
                      </ModuleField>
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="rounded-lg border border-slate-200 p-4 dark:border-slate-700">
              <SummaryRow
                label="Subtotal"
                value={money(
                  totals.subtotal,
                )}
              />

              <SummaryRow
                label="Item Discount"
                value={`- ${money(
                  totals.itemDiscount,
                )}`}
              />

              <SummaryRow
                label="Tax / GST"
                value={money(
                  totals.tax,
                )}
              />

              <div className="my-2 grid grid-cols-[1fr_130px] items-center gap-3">
                <span className="text-[10px] text-slate-500">
                  Purchase Discount
                </span>

                <ModuleInput
                  type="number"
                  min="0"
                  step="0.01"
                  value={
                    purchaseDiscount
                  }
                  onChange={(event) =>
                    setPurchaseDiscount(
                      event.target.value,
                    )
                  }
                />
              </div>

              <div className="my-2 grid grid-cols-[1fr_130px] items-center gap-3">
                <span className="text-[10px] text-slate-500">
                  Other Charges
                </span>

                <ModuleInput
                  type="number"
                  min="0"
                  step="0.01"
                  value={otherCharges}
                  onChange={(event) =>
                    setOtherCharges(
                      event.target.value,
                    )
                  }
                />
              </div>

              <div className="my-3 border-t border-slate-200 dark:border-slate-700" />

              <SummaryRow
                label="Grand Total"
                value={money(
                  totals.grandTotal,
                )}
                strong
              />

              <SummaryRow
                label="Amount Paid"
                value={money(
                  effectivePaid,
                )}
              />

              <SummaryRow
                label="Balance Due"
                value={money(
                  balanceDue,
                )}
                danger={
                  balanceDue.gt(0)
                }
              />
            </div>
          </div>
        </div>

        <div className="flex flex-col-reverse gap-2 border-t border-slate-200 p-4 dark:border-slate-800 sm:flex-row sm:justify-end">
          <ModuleButton
            type="button"
            variant="secondary"
            disabled={loading}
            onClick={() =>
              router.back()
            }
          >
            Cancel
          </ModuleButton>

          <ModuleButton
            type="submit"
            loading={loading}
          >
            <Save className="size-3.5" />
            {mode === "add"
              ? "Save Purchase"
              : "Save Changes"}
          </ModuleButton>
        </div>
      </form>

      {notification.toast && (
        <ModuleToast
          {...notification.toast}
          onClose={
            notification.clear
          }
        />
      )}
    </>
  );
}

function SummaryRow({
  label,
  value,
  strong,
  danger,
}: {
  label: string;
  value: string;
  strong?: boolean;
  danger?: boolean;
}) {
  return (
    <div className="flex items-center justify-between gap-3 py-1.5 text-[10px]">
      <span
        className={
          strong
            ? "font-semibold"
            : "text-slate-500"
        }
      >
        {label}
      </span>

      <span
        className={`${
          strong
            ? "font-semibold"
            : ""
        } ${
          danger
            ? "text-red-500"
            : ""
        }`}
      >
        {value}
      </span>
    </div>
  );
}
```

File: src/components/purchases/purchase-table.tsx

```tsx
"use client";

import {
  Eye,
  MoreVertical,
  Pencil,
} from "lucide-react";
import Link from "next/link";
import {
  useState,
} from "react";
import type {
  PurchaseListItem,
} from "@/types/supplier-purchase";
import { money } from "@/lib/money";
import {
  EmptyState,
  PaymentStatusBadge,
} from "@/components/supplier-purchases/module-ui";

export function PurchaseTable({
  purchases,
}: {
  purchases: PurchaseListItem[];
}) {
  const [menuId, setMenuId] =
    useState<string | null>(null);

  if (!purchases.length) {
    return (
      <EmptyState
        title="No purchases found"
        description="Record your first supplier purchase to update stock and payables."
        action={
          <Link
            href="/purchases/add"
            className="inline-flex h-9 items-center rounded-md bg-indigo-600 px-4 text-xs font-medium text-white"
          >
            New Purchase
          </Link>
        }
      />
    );
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[950px]">
        <thead>
          <tr className="border-b border-slate-200 dark:border-slate-800">
            {[
              "Purchase Number",
              "Date",
              "Supplier",
              "Items",
              "Total",
              "Paid",
              "Due",
              "Payment Status",
              "Actions",
            ].map((heading) => (
              <th
                key={heading}
                className="px-3 py-3 text-left text-[10px] font-semibold text-slate-500"
              >
                {heading}
              </th>
            ))}
          </tr>
        </thead>

        <tbody>
          {purchases.map(
            (purchase) => (
              <tr
                key={purchase.id}
                className="border-b border-slate-100 text-[10px] last:border-none hover:bg-slate-50/60 dark:border-slate-800 dark:hover:bg-slate-800/30"
              >
                <td className="px-3 py-3">
                  <Link
                    href={`/purchases/${purchase.id}`}
                    className="font-medium text-indigo-600 dark:text-indigo-400"
                  >
                    {
                      purchase.purchase_number
                    }
                  </Link>

                  {purchase.supplier_invoice_number && (
                    <p className="mt-0.5 text-[8px] text-slate-400">
                      Supplier:{" "}
                      {
                        purchase.supplier_invoice_number
                      }
                    </p>
                  )}
                </td>

                <td className="whitespace-nowrap px-3 py-3 text-slate-500">
                  {new Intl.DateTimeFormat(
                    "en-IN",
                    {
                      dateStyle:
                        "medium",
                    },
                  ).format(
                    new Date(`${purchase.purchase_date}T00:00:00`),
                  )}
                </td>

                <td className="px-3 py-3">
                  {
                    purchase.supplier_name
                  }
                </td>

                <td className="px-3 py-3">
                  {
                    purchase.item_count
                  }
                </td>

                <td className="whitespace-nowrap px-3 py-3 font-medium">
                  {money(
                    purchase.total_amount,
                  )}
                </td>

                <td className="whitespace-nowrap px-3 py-3">
                  {money(
                    purchase.paid_amount,
                  )}
                </td>

                <td className="whitespace-nowrap px-3 py-3">
                  {money(
                    purchase.due_amount,
                  )}
                </td>

                <td className="px-3 py-3">
                  {purchase.status ===
                  "cancelled" ? (
                    <span className="rounded bg-slate-100 px-2 py-1 text-[9px] text-slate-500 dark:bg-slate-800">
                      Cancelled
                    </span>
                  ) : (
                    <PaymentStatusBadge
                      status={
                        purchase.payment_status
                      }
                    />
                  )}
                </td>

                <td className="relative px-3 py-3">
                  <button
                    type="button"
                    onClick={() =>
                      setMenuId(
                        menuId ===
                          purchase.id
                          ? null
                          : purchase.id,
                      )
                    }
                    className="grid size-8 place-items-center rounded-md border border-slate-200 hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
                  >
                    <MoreVertical className="size-3.5" />
                  </button>

                  {menuId ===
                    purchase.id && (
                    <div className="absolute right-10 top-9 z-30 w-36 rounded-lg border border-slate-200 bg-white p-1 shadow-xl dark:border-slate-700 dark:bg-slate-900">
                      <Link
                        href={`/purchases/${purchase.id}`}
                        className="flex items-center gap-2 rounded px-3 py-2 text-xs hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        <Eye className="size-3.5" />
                        View
                      </Link>

                      {purchase.status !==
                        "cancelled" && (
                        <Link
                          href={`/purchases/${purchase.id}/edit`}
                          className="flex items-center gap-2 rounded px-3 py-2 text-xs hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          <Pencil className="size-3.5" />
                          Edit
                        </Link>
                      )}
                    </div>
                  )}
                </td>
              </tr>
            ),
          )}
        </tbody>
      </table>
    </div>
  );
}
```

File: src/components/purchases/record-payment-dialog.tsx

```tsx
"use client";

import {
  X,
} from "lucide-react";
import {
  FormEvent,
  useState,
} from "react";
import { useRouter } from "next/navigation";
import {
  recordSupplierPaymentAction,
} from "@/services/supplier-purchases/mutations";
import {
  ModuleButton,
  ModuleField,
  ModuleInput,
  ModuleSelect,
  ModuleTextarea,
  ModuleToast,
  useModuleToast,
} from "@/components/supplier-purchases/module-ui";
import {
  money,
} from "@/lib/money";

export function RecordPaymentDialog({
  open,
  purchaseId,
  dueAmount,
  onClose,
}: {
  open: boolean;
  purchaseId: string;
  dueAmount: string | number;
  onClose: () => void;
}) {
  const router = useRouter();

  const [loading, setLoading] =
    useState(false);
  const notification =
    useModuleToast();

  if (!open) {
    return null;
  }

  async function submit(
    event: FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault();

    if (loading) {
      return;
    }

    const formData =
      new FormData(
        event.currentTarget,
      );

    setLoading(true);

    const result =
      await recordSupplierPaymentAction(
        purchaseId,
        formData,
      );

    setLoading(false);

    if (!result.ok) {
      notification.error(
        result.message,
      );
      return;
    }

    notification.success(
      result.message,
    );

    router.refresh();

    window.setTimeout(() => {
      onClose();
    }, 450);
  }

  return (
    <>
      <div className="fixed inset-0 z-[120] grid place-items-end bg-slate-950/55 p-3 backdrop-blur-sm sm:place-items-center">
        <form
          onSubmit={submit}
          className="w-full max-w-md rounded-xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-[#102331]"
        >
          <div className="flex items-start justify-between border-b border-slate-200 p-4 dark:border-slate-800">
            <div>
              <h2 className="text-sm font-semibold">
                Record Payment
              </h2>
              <p className="mt-1 text-[10px] text-slate-400">
                Balance due:{" "}
                {money(dueAmount)}
              </p>
            </div>

            <button
              type="button"
              onClick={onClose}
            >
              <X className="size-4" />
            </button>
          </div>

          <div className="grid gap-3 p-4 sm:grid-cols-2">
            <ModuleField
              label="Amount"
              required
            >
              <ModuleInput
                name="amount"
                type="number"
                min="0.01"
                max={String(
                  dueAmount,
                )}
                step="0.01"
                required
              />
            </ModuleField>

            <ModuleField
              label="Payment Date"
              required
            >
              <ModuleInput
                name="payment_date"
                type="date"
                defaultValue={
                  new Date()
                    .toISOString()
                    .slice(0, 10)
                }
                required
              />
            </ModuleField>

            <ModuleField
              label="Payment Method"
              required
            >
              <ModuleSelect
                name="payment_method"
                defaultValue="cash"
              >
                <option value="cash">
                  Cash
                </option>
                <option value="upi">
                  UPI
                </option>
                <option value="card">
                  Card
                </option>
                <option value="bank">
                  Bank
                </option>
              </ModuleSelect>
            </ModuleField>

            <ModuleField label="Reference / UTR">
              <ModuleInput
                name="reference_number"
                placeholder="Optional reference"
              />
            </ModuleField>

            <div className="sm:col-span-2">
              <ModuleField label="Notes">
                <ModuleTextarea
                  name="notes"
                  placeholder="Payment notes"
                />
              </ModuleField>
            </div>
          </div>

          <div className="flex justify-end gap-2 border-t border-slate-200 p-4 dark:border-slate-800">
            <ModuleButton
              type="button"
              variant="secondary"
              disabled={loading}
              onClick={onClose}
            >
              Cancel
            </ModuleButton>

            <ModuleButton
              type="submit"
              loading={loading}
            >
              Record Payment
            </ModuleButton>
          </div>
        </form>
      </div>

      {notification.toast && (
        <ModuleToast
          {...notification.toast}
          onClose={
            notification.clear
          }
        />
      )}
    </>
  );
}
```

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
        "h-9 w-full rounded-md border border-slate-200 bg-white px-3 text-xs text-slate-800 outline-none placeholder:text-slate-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/10 dark:border-slate-700 dark:bg-slate-950/50 dark:text-slate-100",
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
        "h-9 w-full rounded-md border border-slate-200 bg-white px-3 text-xs text-slate-800 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/10 dark:border-slate-700 dark:bg-slate-950/50 dark:text-slate-100",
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
        "min-h-20 w-full resize-y rounded-md border border-slate-200 bg-white p-3 text-xs text-slate-800 outline-none placeholder:text-slate-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/10 dark:border-slate-700 dark:bg-slate-950/50 dark:text-slate-100",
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

File: src/components/suppliers/supplier-filters.tsx

```tsx
"use client";

import {
  Filter,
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
  ModuleInput,
  ModuleSelect,
} from "@/components/supplier-purchases/module-ui";

export function SupplierFilters() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();

  const [query, setQuery] = useState(
    params.get("query") ?? "",
  );

  function update(
    key: string,
    value: string,
  ) {
    const next = new URLSearchParams(
      params.toString(),
    );

    if (
      !value ||
      value === "all" ||
      value === "name_asc"
    ) {
      next.delete(key);
    } else {
      next.set(key, value);
    }

    next.delete("page");

    router.replace(
      `${pathname}?${next.toString()}`,
      {
        scroll: false,
      },
    );
  }

  useEffect(() => {
    const timeout =
      window.setTimeout(() => {
        if (
          query !==
          (params.get("query") ?? "")
        ) {
          update("query", query);
        }
      }, 350);

    return () =>
      window.clearTimeout(timeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query]);

  return (
    <div className="flex flex-col gap-2 border-b border-slate-200 p-3 dark:border-slate-800 sm:flex-row">
      <div className="relative flex-1">
        <Search className="absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-slate-400" />

        <ModuleInput
          value={query}
          onChange={(event) =>
            setQuery(event.target.value)
          }
          placeholder="Search suppliers by name, contact, mobile or email..."
          className="pl-9"
        />
      </div>

      <ModuleSelect
        value={
          params.get("status") ?? "all"
        }
        onChange={(event) =>
          update(
            "status",
            event.target.value,
          )
        }
        className="sm:w-36"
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
      </ModuleSelect>

      <ModuleSelect
        value={
          params.get("sort") ??
          "name_asc"
        }
        onChange={(event) =>
          update(
            "sort",
            event.target.value,
          )
        }
        className="sm:w-44"
      >
        <option value="name_asc">
          Name A-Z
        </option>
        <option value="name_desc">
          Name Z-A
        </option>
        <option value="outstanding_desc">
          Highest Outstanding
        </option>
      </ModuleSelect>

      <div className="flex h-9 items-center justify-center gap-2 rounded-md border border-slate-200 px-3 text-xs text-slate-500 dark:border-slate-700">
        <Filter className="size-3.5" />
        Filter
      </div>
    </div>
  );
}
```

File: src/components/suppliers/supplier-form.tsx

```tsx
"use client";

import {
  Save,
  X,
} from "lucide-react";
import {
  useRouter,
} from "next/navigation";
import {
  FormEvent,
  useState,
} from "react";
import type {
  ActionResult,
  Supplier,
} from "@/types/supplier-purchase";
import {
  ModuleButton,
  ModuleField,
  ModuleInput,
  ModuleSelect,
  ModuleTextarea,
  ModuleToast,
  useModuleToast,
} from "@/components/supplier-purchases/module-ui";

export function SupplierForm({
  supplier,
  action,
}: {
  supplier?: Supplier;
  action: (
    formData: FormData,
  ) => Promise<ActionResult>;
}) {
  const router = useRouter();

  const [errors, setErrors] =
    useState<Record<string, string>>({});
  const [loading, setLoading] =
    useState(false);
  const notification =
    useModuleToast();

  async function submit(
    event: FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault();

    if (loading) {
      return;
    }

    const form =
      event.currentTarget;
    const formData =
      new FormData(form);

    setLoading(true);
    setErrors({});

    const result =
      await action(formData);

    setLoading(false);

    if (!result.ok) {
      setErrors(
        result.fieldErrors ?? {},
      );
      notification.error(
        result.message,
      );
      return;
    }

    notification.success(
      result.message,
    );

    router.push("/suppliers");
    router.refresh();
  }

  return (
    <>
      <form
        onSubmit={submit}
        className="flex h-full w-full flex-col overflow-hidden border-l border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-[#102331]"
      >
        <div className="flex items-start justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800">
          <div>
            <h1 className="text-sm font-semibold">
              {supplier
                ? "Edit Supplier"
                : "Add Supplier"}
            </h1>

            <p className="mt-1 text-[10px] text-slate-400">
              Manage supplier contact,
              payment terms and opening
              balance.
            </p>
          </div>

          <button
            type="button"
            onClick={() =>
              router.back()
            }
            className="grid size-8 place-items-center rounded-md hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="size-4" />
          </button>
        </div>

        <div className="grid flex-1 gap-4 overflow-y-auto p-5 sm:grid-cols-2">
          <ModuleField
            label="Supplier Name"
            required
            error={errors.name}
          >
            <ModuleInput
              name="name"
              defaultValue={
                supplier?.name ?? ""
              }
              placeholder="Supplier name"
            />
          </ModuleField>

          <ModuleField
            label="Contact Person"
            error={
              errors.contact_person
            }
          >
            <ModuleInput
              name="contact_person"
              defaultValue={
                supplier?.contact_person ??
                ""
              }
              placeholder="Contact person"
            />
          </ModuleField>

          <ModuleField
            label="Mobile"
            required
            error={errors.mobile}
          >
            <ModuleInput
              name="mobile"
              defaultValue={
                supplier?.mobile ?? ""
              }
              placeholder="Enter mobile number"
            />
          </ModuleField>

          <ModuleField
            label="Email"
            error={errors.email}
          >
            <ModuleInput
              name="email"
              type="email"
              defaultValue={
                supplier?.email ?? ""
              }
              placeholder="supplier@example.com"
            />
          </ModuleField>

          <ModuleField
            label="GST / Tax Number"
          >
            <ModuleInput
              name="gst_number"
              defaultValue={
                supplier?.gst_number ??
                ""
              }
              placeholder="GST number"
            />
          </ModuleField>

          <ModuleField
            label="Tax Number"
          >
            <ModuleInput
              name="tax_number"
              defaultValue={
                supplier?.tax_number ??
                ""
              }
              placeholder="Optional tax ID"
            />
          </ModuleField>

          <div className="sm:col-span-2">
            <ModuleField label="Address">
              <ModuleTextarea
                name="address"
                defaultValue={
                  supplier?.address ?? ""
                }
                placeholder="Supplier address"
              />
            </ModuleField>
          </div>

          <ModuleField
            label="Opening Balance (₹)"
            error={
              errors.opening_balance
            }
          >
            <ModuleInput
              name="opening_balance"
              type="number"
              min="0"
              step="0.01"
              defaultValue={String(
                supplier?.opening_balance ??
                  "0.00",
              )}
            />
          </ModuleField>

          <ModuleField
            label="Credit Days"
            error={errors.credit_days}
          >
            <ModuleInput
              name="credit_days"
              type="number"
              min="0"
              step="1"
              defaultValue={String(
                supplier?.credit_days ??
                  0,
              )}
            />
          </ModuleField>

          <div className="sm:col-span-2">
            <ModuleField label="Notes">
              <ModuleTextarea
                name="notes"
                defaultValue={
                  supplier?.notes ?? ""
                }
                placeholder="Supplier notes"
              />
            </ModuleField>
          </div>

          <ModuleField label="Status">
            <ModuleSelect
              name="is_active"
              defaultValue={
                supplier?.is_active ===
                false
                  ? "false"
                  : "true"
              }
            >
              <option value="true">
                Active
              </option>
              <option value="false">
                Inactive
              </option>
            </ModuleSelect>
          </ModuleField>
        </div>

        <div className="flex justify-end gap-2 border-t border-slate-200 p-4 dark:border-slate-800">
          <ModuleButton
            type="button"
            variant="secondary"
            disabled={loading}
            onClick={() =>
              router.back()
            }
          >
            Cancel
          </ModuleButton>

          <ModuleButton
            type="submit"
            loading={loading}
          >
            <Save className="size-3.5" />
            {supplier
              ? "Save Changes"
              : "Save Supplier"}
          </ModuleButton>
        </div>
      </form>

      {notification.toast && (
        <ModuleToast
          {...notification.toast}
          onClose={
            notification.clear
          }
        />
      )}
    </>
  );
}
```

File: src/components/suppliers/supplier-table.tsx

```tsx
"use client";

import {
  Eye,
  MoreVertical,
  Pencil,
  Trash2,
} from "lucide-react";
import Link from "next/link";
import {
  useRouter,
} from "next/navigation";
import {
  useState,
  useTransition,
} from "react";
import type {
  SupplierSummary,
} from "@/types/supplier-purchase";
import {
  deleteSupplierAction,
} from "@/services/supplier-purchases/mutations";
import { money } from "@/lib/money";
import {
  ActiveBadge,
  ConfirmDialog,
  EmptyState,
  ModuleToast,
  useModuleToast,
} from "@/components/supplier-purchases/module-ui";

export function SupplierTable({
  suppliers,
}: {
  suppliers: SupplierSummary[];
}) {
  const router = useRouter();

  const [menuId, setMenuId] =
    useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] =
    useState<SupplierSummary | null>(
      null,
    );

  const [pending, startTransition] =
    useTransition();

  const notification =
    useModuleToast();

  if (!suppliers.length) {
    return (
      <EmptyState
        title="No suppliers found"
        description="Add your first supplier to start tracking purchases and payables."
        action={
          <Link
            href="/suppliers/add"
            className="inline-flex h-9 items-center rounded-md bg-indigo-600 px-4 text-xs font-medium text-white"
          >
            Add Supplier
          </Link>
        }
      />
    );
  }

  function removeSupplier() {
    if (!deleteTarget) {
      return;
    }

    startTransition(async () => {
      const result =
        await deleteSupplierAction(
          deleteTarget.id,
        );

      if (result.ok) {
        notification.success(
          result.message,
        );
        router.refresh();
      } else {
        notification.error(
          result.message,
        );
      }

      setDeleteTarget(null);
      setMenuId(null);
    });
  }

  return (
    <>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[920px]">
          <thead>
            <tr className="border-b border-slate-200 dark:border-slate-800">
              {[
                "Supplier",
                "Contact",
                "GST/Tax ID",
                "Total Purchases",
                "Paid",
                "Outstanding",
                "Status",
                "Actions",
              ].map((heading) => (
                <th
                  key={heading}
                  className="px-4 py-3 text-left text-[10px] font-semibold text-slate-500"
                >
                  {heading}
                </th>
              ))}
            </tr>
          </thead>

          <tbody>
            {suppliers.map(
              (supplier) => (
                <tr
                  key={supplier.id}
                  className="border-b border-slate-100 text-[11px] last:border-none hover:bg-slate-50/60 dark:border-slate-800 dark:hover:bg-slate-800/30"
                >
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2.5">
                      <div className="grid size-8 shrink-0 place-items-center rounded-full border border-indigo-200 bg-indigo-50 text-[10px] font-bold text-indigo-600 dark:border-indigo-500/20 dark:bg-indigo-500/10">
                        {supplier.name
                          .split(" ")
                          .slice(0, 2)
                          .map(
                            (part) =>
                              part[0],
                          )
                          .join("")
                          .toUpperCase()}
                      </div>

                      <div>
                        <Link
                          href={`/suppliers/${supplier.id}`}
                          className="font-medium text-slate-800 hover:text-indigo-600 dark:text-slate-100"
                        >
                          {supplier.name}
                        </Link>

                        {supplier.address && (
                          <p className="mt-0.5 max-w-[210px] truncate text-[9px] text-slate-400">
                            {
                              supplier.address
                            }
                          </p>
                        )}
                      </div>
                    </div>
                  </td>

                  <td className="px-4 py-3">
                    <p className="text-slate-700 dark:text-slate-200">
                      {supplier.contact_person ||
                        "—"}
                    </p>
                    <p className="mt-0.5 text-[9px] text-slate-400">
                      {supplier.mobile ||
                        supplier.email ||
                        "—"}
                    </p>
                  </td>

                  <td className="px-4 py-3 text-slate-500">
                    {supplier.gst_number ||
                      supplier.tax_number ||
                      "—"}
                  </td>

                  <td className="px-4 py-3">
                    {money(
                      supplier.total_purchases,
                    )}
                  </td>

                  <td className="px-4 py-3">
                    {money(
                      supplier.total_paid,
                    )}
                  </td>

                  <td className="px-4 py-3 font-medium">
                    {money(
                      supplier.outstanding,
                    )}
                  </td>

                  <td className="px-4 py-3">
                    <ActiveBadge
                      active={
                        supplier.is_active
                      }
                    />
                  </td>

                  <td className="relative px-4 py-3">
                    <button
                      type="button"
                      onClick={() =>
                        setMenuId(
                          menuId ===
                            supplier.id
                            ? null
                            : supplier.id,
                        )
                      }
                      className="grid size-8 place-items-center rounded-md border border-slate-200 hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
                    >
                      <MoreVertical className="size-3.5" />
                    </button>

                    {menuId ===
                      supplier.id && (
                      <div className="absolute right-12 top-8 z-30 w-40 rounded-lg border border-slate-200 bg-white p-1 shadow-xl dark:border-slate-700 dark:bg-slate-900">
                        <Link
                          href={`/suppliers/${supplier.id}`}
                          className="flex items-center gap-2 rounded px-3 py-2 text-xs hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          <Eye className="size-3.5" />
                          View
                        </Link>

                        <Link
                          href={`/suppliers/${supplier.id}/edit`}
                          className="flex items-center gap-2 rounded px-3 py-2 text-xs hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          <Pencil className="size-3.5" />
                          Edit
                        </Link>

                        <button
                          type="button"
                          onClick={() =>
                            setDeleteTarget(
                              supplier,
                            )
                          }
                          className="flex w-full items-center gap-2 rounded px-3 py-2 text-left text-xs text-red-600 hover:bg-red-50 dark:hover:bg-red-500/10"
                        >
                          <Trash2 className="size-3.5" />
                          Delete / Archive
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              ),
            )}
          </tbody>
        </table>
      </div>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Supplier?"
        description={
          deleteTarget
            ? `Are you sure you want to delete "${deleteTarget.name}"? If purchase history exists, Billnivo will archive the supplier instead of deleting historical data.`
            : ""
        }
        confirmText="Delete"
        loading={pending}
        onCancel={() =>
          setDeleteTarget(null)
        }
        onConfirm={removeSupplier}
      />

      {notification.toast && (
        <ModuleToast
          {...notification.toast}
          onClose={
            notification.clear
          }
        />
      )}
    </>
  );
}
```

File: src/services/supplier-purchases/auth.ts

```ts
import "server-only";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type {
  ShopContext,
  ShopRole,
} from "@/types/supplier-purchase";

export type ModulePermission =
  | "read"
  | "supplier_manage"
  | "purchase_write"
  | "purchase_cancel"
  | "payment";

const permissions: Record<
  ModulePermission,
  ShopRole[]
> = {
  read: [
    "owner",
    "admin",
    "manager",
    "inventory",
    "accountant",
  ],
  supplier_manage: [
    "owner",
    "admin",
    "manager",
  ],
  purchase_write: [
    "owner",
    "admin",
    "manager",
    "inventory",
  ],
  purchase_cancel: [
    "owner",
    "admin",
    "manager",
  ],
  payment: [
    "owner",
    "admin",
    "manager",
    "accountant",
  ],
};

export async function requireShopContext(
  permission: ModulePermission = "read",
): Promise<ShopContext> {
  const supabase = await createClient();

  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    redirect("/login");
  }

  const { data: membership, error } = await supabase
    .from("shop_users")
    .select("shop_id,branch_id,role,is_active")
    .eq("user_id", user.id)
    .eq("is_active", true)
    .limit(1)
    .maybeSingle();

  if (error) {
    console.error("shop_users lookup failed", error);
    throw new Error(
      "Unable to verify your Billnivo account.",
    );
  }

  if (!membership) {
    throw new Error(
      "No active shop is assigned to this account.",
    );
  }

  const role = membership.role as ShopRole;

  if (!permissions[permission].includes(role)) {
    throw new Error(
      "You do not have permission to perform this action.",
    );
  }

  return {
    userId: user.id,
    shopId: membership.shop_id,
    branchId: membership.branch_id,
    role,
  };
}
```

File: src/services/supplier-purchases/mutations.ts

```ts
"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import {
  requireShopContext,
} from "./auth";
import {
  validateSupplier,
} from "@/validations/supplier";
import {
  parsePurchaseFormData,
  validatePurchase,
} from "@/validations/purchase";
import type {
  ActionResult,
  SupplierFormValues,
} from "@/types/supplier-purchase";

function friendlySupabaseError(
  error: {
    code?: string;
    message?: string;
  } | null,
  fallback: string,
) {
  if (!error) {
    return fallback;
  }

  if (error.code === "42501") {
    return "You do not have permission to perform this action.";
  }

  if (
    error.code === "23505" &&
    error.message
      ?.toLowerCase()
      .includes("supplier_invoice")
  ) {
    return "This supplier invoice number already exists for this supplier.";
  }

  if (
    error.message
      ?.toLowerCase()
      .includes("duplicate supplier invoice")
  ) {
    return "This supplier invoice number already exists for this supplier.";
  }

  if (
    error.message
      ?.toLowerCase()
      .includes("insufficient stock")
  ) {
    return "This purchase cannot be changed because some purchased stock has already been consumed.";
  }

  return fallback;
}

function supplierValues(
  formData: FormData,
): SupplierFormValues {
  return {
    name: String(
      formData.get("name") ?? "",
    ),
    contact_person: String(
      formData.get("contact_person") ?? "",
    ),
    mobile: String(
      formData.get("mobile") ?? "",
    ),
    email: String(
      formData.get("email") ?? "",
    ),
    gst_number: String(
      formData.get("gst_number") ?? "",
    ),
    tax_number: String(
      formData.get("tax_number") ?? "",
    ),
    address: String(
      formData.get("address") ?? "",
    ),
    opening_balance: String(
      formData.get("opening_balance") ??
        "0",
    ),
    credit_days: String(
      formData.get("credit_days") ?? "0",
    ),
    notes: String(
      formData.get("notes") ?? "",
    ),
    is_active:
      formData.get("is_active") !==
      "false",
  };
}

export async function createSupplierAction(
  formData: FormData,
): Promise<ActionResult> {
  try {
    const context =
      await requireShopContext(
        "supplier_manage",
      );

    const validation = validateSupplier(
      supplierValues(formData),
    );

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

    const { data, error } = await supabase
      .from("suppliers")
      .insert({
        shop_id: context.shopId,
        ...validation.data,
      })
      .select("id")
      .single();

    if (error || !data) {
      console.error(
        "Create supplier failed",
        error,
      );

      return {
        ok: false,
        message: friendlySupabaseError(
          error,
          "Unable to save supplier. Please try again.",
        ),
      };
    }

    revalidatePath("/suppliers");

    return {
      ok: true,
      id: data.id,
      message:
        "Supplier added successfully",
    };
  } catch (error) {
    return {
      ok: false,
      message:
        error instanceof Error
          ? error.message
          : "Unable to save supplier.",
    };
  }
}

export async function updateSupplierAction(
  id: string,
  formData: FormData,
): Promise<ActionResult> {
  try {
    const context =
      await requireShopContext(
        "supplier_manage",
      );

    const validation = validateSupplier(
      supplierValues(formData),
    );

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

    const { error } = await supabase
      .from("suppliers")
      .update(validation.data)
      .eq("shop_id", context.shopId)
      .eq("id", id);

    if (error) {
      console.error(
        "Update supplier failed",
        error,
      );

      return {
        ok: false,
        message: friendlySupabaseError(
          error,
          "Unable to update supplier.",
        ),
      };
    }

    revalidatePath("/suppliers");
    revalidatePath(`/suppliers/${id}`);

    return {
      ok: true,
      id,
      message:
        "Supplier updated successfully",
    };
  } catch (error) {
    return {
      ok: false,
      message:
        error instanceof Error
          ? error.message
          : "Unable to update supplier.",
    };
  }
}

export async function deleteSupplierAction(
  id: string,
): Promise<ActionResult> {
  try {
    const context =
      await requireShopContext(
        "supplier_manage",
      );

    const supabase =
      await createClient();

    const { count, error: countError } =
      await supabase
        .from("purchases")
        .select("id", {
          count: "exact",
          head: true,
        })
        .eq("shop_id", context.shopId)
        .eq("supplier_id", id);

    if (countError) {
      throw countError;
    }

    if ((count ?? 0) > 0) {
      const { error } = await supabase
        .from("suppliers")
        .update({
          is_active: false,
        })
        .eq("shop_id", context.shopId)
        .eq("id", id);

      if (error) {
        throw error;
      }

      revalidatePath("/suppliers");

      return {
        ok: true,
        message:
          "Supplier archived successfully",
      };
    }

    const { error } = await supabase
      .from("suppliers")
      .delete()
      .eq("shop_id", context.shopId)
      .eq("id", id);

    if (error) {
      throw error;
    }

    revalidatePath("/suppliers");

    return {
      ok: true,
      message:
        "Supplier deleted successfully",
    };
  } catch (error) {
    console.error(
      "Delete supplier failed",
      error,
    );

    return {
      ok: false,
      message:
        "Unable to delete supplier.",
    };
  }
}

export async function createPurchaseAction(
  formData: FormData,
): Promise<ActionResult> {
  try {
    const context =
      await requireShopContext(
        "purchase_write",
      );

    const payload =
      parsePurchaseFormData(formData);

    if (!payload) {
      return {
        ok: false,
        message:
          "Invalid purchase form data.",
      };
    }

    const validation =
      validatePurchase(payload);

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

    const input = validation.data;

    const { data, error } =
      await supabase.rpc(
        "billnivo_create_purchase",
        {
          p_shop_id:
            context.shopId,
          p_branch_id:
            context.branchId,
          p_supplier_id:
            input.supplier_id,
          p_supplier_invoice_number:
            input.supplier_invoice_number,
          p_purchase_date:
            input.purchase_date,
          p_due_date:
            input.due_date,
          p_discount_amount:
            input.discount_amount,
          p_other_charges:
            input.other_charges,
          p_notes: input.notes,
          p_amount_paid:
            input.amount_paid,
          p_payment_method:
            input.payment_method,
          p_payment_reference:
            input.payment_reference,
          p_items: input.items,
        },
      );

    if (error) {
      console.error(
        "Create purchase RPC failed",
        error,
      );

      return {
        ok: false,
        message: friendlySupabaseError(
          error,
          "Unable to save purchase. Please try again.",
        ),
      };
    }

    const id =
      typeof data === "string"
        ? data
        : String(data);

    revalidatePath("/purchases");
    revalidatePath("/suppliers");

    return {
      ok: true,
      id,
      message:
        "Purchase recorded successfully",
    };
  } catch (error) {
    return {
      ok: false,
      message:
        error instanceof Error
          ? error.message
          : "Unable to save purchase.",
    };
  }
}

export async function updatePurchaseAction(
  id: string,
  formData: FormData,
): Promise<ActionResult> {
  try {
    const context =
      await requireShopContext(
        "purchase_write",
      );

    const payload =
      parsePurchaseFormData(formData);

    if (!payload) {
      return {
        ok: false,
        message:
          "Invalid purchase form data.",
      };
    }

    const validation =
      validatePurchase(payload);

    if (!validation.data) {
      return {
        ok: false,
        message:
          "Please correct the highlighted fields.",
        fieldErrors:
          validation.errors,
      };
    }

    const input = validation.data;
    const supabase =
      await createClient();

    const { error } = await supabase.rpc(
      "billnivo_update_purchase",
      {
        p_shop_id:
          context.shopId,
        p_purchase_id: id,
        p_supplier_id:
          input.supplier_id,
        p_supplier_invoice_number:
          input.supplier_invoice_number,
        p_purchase_date:
          input.purchase_date,
        p_due_date:
          input.due_date,
        p_discount_amount:
          input.discount_amount,
        p_other_charges:
          input.other_charges,
        p_notes: input.notes,
        p_items: input.items,
      },
    );

    if (error) {
      console.error(
        "Update purchase RPC failed",
        error,
      );

      return {
        ok: false,
        message: friendlySupabaseError(
          error,
          "Unable to update purchase.",
        ),
      };
    }

    revalidatePath("/purchases");
    revalidatePath(`/purchases/${id}`);
    revalidatePath("/suppliers");

    return {
      ok: true,
      id,
      message:
        "Purchase updated successfully",
    };
  } catch (error) {
    return {
      ok: false,
      message:
        error instanceof Error
          ? error.message
          : "Unable to update purchase.",
    };
  }
}

export async function cancelPurchaseAction(
  id: string,
): Promise<ActionResult> {
  try {
    const context =
      await requireShopContext(
        "purchase_cancel",
      );

    const supabase =
      await createClient();

    const { error } = await supabase.rpc(
      "billnivo_cancel_purchase",
      {
        p_shop_id:
          context.shopId,
        p_purchase_id: id,
      },
    );

    if (error) {
      console.error(
        "Cancel purchase failed",
        error,
      );

      return {
        ok: false,
        message: friendlySupabaseError(
          error,
          "Unable to cancel purchase.",
        ),
      };
    }

    revalidatePath("/purchases");
    revalidatePath(`/purchases/${id}`);
    revalidatePath("/suppliers");

    return {
      ok: true,
      message:
        "Purchase cancelled successfully",
    };
  } catch (error) {
    return {
      ok: false,
      message:
        error instanceof Error
          ? error.message
          : "Unable to cancel purchase.",
    };
  }
}

export async function recordSupplierPaymentAction(
  purchaseId: string,
  formData: FormData,
): Promise<ActionResult> {
  try {
    const context =
      await requireShopContext("payment");

    const amount = String(
      formData.get("amount") ?? "",
    );
    const method = String(
      formData.get("payment_method") ??
        "",
    );
    const reference = String(
      formData.get("reference_number") ??
        "",
    );
    const date = String(
      formData.get("payment_date") ?? "",
    );
    const notes = String(
      formData.get("notes") ?? "",
    );

    if (!amount || Number(amount) <= 0) {
      return {
        ok: false,
        message:
          "Payment amount must be greater than zero.",
      };
    }

    if (
      ![
        "cash",
        "upi",
        "card",
        "bank",
      ].includes(method)
    ) {
      return {
        ok: false,
        message:
          "Select a valid payment method.",
      };
    }

    if (!date) {
      return {
        ok: false,
        message:
          "Payment date is required.",
      };
    }

    const supabase =
      await createClient();

    const { error } = await supabase.rpc(
      "billnivo_record_supplier_payment",
      {
        p_shop_id:
          context.shopId,
        p_purchase_id:
          purchaseId,
        p_amount: amount,
        p_payment_method: method,
        p_reference_number:
          reference.trim() || null,
        p_payment_date: date,
        p_notes:
          notes.trim() || null,
      },
    );

    if (error) {
      console.error(
        "Supplier payment failed",
        error,
      );

      const message =
        error.message
          ?.toLowerCase()
          .includes("greater than balance")
          ? "Payment amount cannot be greater than the purchase balance."
          : "Unable to record supplier payment.";

      return {
        ok: false,
        message,
      };
    }

    revalidatePath("/purchases");
    revalidatePath(
      `/purchases/${purchaseId}`,
    );
    revalidatePath("/suppliers");

    return {
      ok: true,
      message:
        "Payment recorded successfully",
    };
  } catch (error) {
    return {
      ok: false,
      message:
        error instanceof Error
          ? error.message
          : "Unable to record payment.",
    };
  }
}
```

File: src/services/supplier-purchases/queries.ts

```ts
import "server-only";

import { createClient } from "@/lib/supabase/server";
import { requireShopContext } from "./auth";
import type {
  ProductSearchResult,
  PurchaseDetail,
  PurchaseListItem,
  Supplier,
  SupplierLedgerEntry,
  SupplierStats,
  SupplierSummary,
} from "@/types/supplier-purchase";

export interface SupplierListParams {
  query?: string;
  status?: "all" | "active" | "inactive";
  sort?: "name_asc" | "name_desc" | "outstanding_desc";
  page?: number;
  pageSize?: number;
}

export interface PurchaseListParams {
  query?: string;
  supplierId?: string;
  paymentStatus?:
    | "all"
    | "paid"
    | "partial"
    | "unpaid";
  status?:
    | "all"
    | "completed"
    | "draft"
    | "cancelled";
  sort?: "newest" | "oldest" | "amount_desc";
  page?: number;
  pageSize?: number;
}

export async function getSupplierList(
  params: SupplierListParams,
) {
  const context = await requireShopContext("read");
  const supabase = await createClient();

  const page = Math.max(1, params.page ?? 1);
  const pageSize = Math.min(
    100,
    Math.max(5, params.pageSize ?? 20),
  );

  const { data, error } = await supabase.rpc(
    "billnivo_supplier_list",
    {
      p_shop_id: context.shopId,
      p_search: params.query?.trim() || null,
      p_status: params.status ?? "all",
      p_sort: params.sort ?? "name_asc",
      p_offset: (page - 1) * pageSize,
      p_limit: pageSize,
    },
  );

  if (error) {
    console.error("Supplier list query failed", error);
    throw new Error("Unable to load suppliers.");
  }

  const suppliers =
    (data ?? []) as SupplierSummary[];

  const count = Number(
    suppliers[0]?.total_count ?? 0,
  );

  return {
    suppliers,
    count,
    page,
    pageSize,
    totalPages: Math.max(
      1,
      Math.ceil(count / pageSize),
    ),
  };
}

export async function getSupplierStats(): Promise<SupplierStats> {
  const context = await requireShopContext("read");
  const supabase = await createClient();

  const { data, error } = await supabase.rpc(
    "billnivo_supplier_stats",
    {
      p_shop_id: context.shopId,
    },
  );

  if (error) {
    console.error("Supplier stats failed", error);
    throw new Error(
      "Unable to load supplier statistics.",
    );
  }

  const result = Array.isArray(data)
    ? data[0]
    : data;

  return {
    total_suppliers: Number(
      result?.total_suppliers ?? 0,
    ),
    active_suppliers: Number(
      result?.active_suppliers ?? 0,
    ),
    month_purchases:
      result?.month_purchases ?? 0,
    month_paid: result?.month_paid ?? 0,
    total_payable:
      result?.total_payable ?? 0,
    overdue_count: Number(
      result?.overdue_count ?? 0,
    ),
  };
}

export async function getSupplierById(
  id: string,
): Promise<Supplier | null> {
  const context = await requireShopContext("read");
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("suppliers")
    .select("*")
    .eq("shop_id", context.shopId)
    .eq("id", id)
    .maybeSingle();

  if (error) {
    console.error("Supplier detail failed", error);
    throw new Error("Unable to load supplier.");
  }

  return data as Supplier | null;
}

export async function getSupplierPurchaseHistory(
  supplierId: string,
) {
  const context = await requireShopContext("read");
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("purchases")
    .select(
      `
        id,
        purchase_number,
        supplier_invoice_number,
        purchase_date,
        due_date,
        total_amount,
        paid_amount,
        due_amount,
        payment_status,
        status
      `,
    )
    .eq("shop_id", context.shopId)
    .eq("supplier_id", supplierId)
    .order("purchase_date", {
      ascending: false,
    })
    .limit(100);

  if (error) {
    console.error(
      "Supplier purchase history failed",
      error,
    );
    throw new Error(
      "Unable to load supplier purchase history.",
    );
  }

  return data ?? [];
}

export async function getSupplierLedger(
  supplierId: string,
): Promise<SupplierLedgerEntry[]> {
  const context = await requireShopContext("read");
  const supabase = await createClient();

  const { data, error } = await supabase.rpc(
    "billnivo_supplier_ledger",
    {
      p_shop_id: context.shopId,
      p_supplier_id: supplierId,
    },
  );

  if (error) {
    console.error("Supplier ledger failed", error);
    throw new Error(
      "Unable to load supplier ledger.",
    );
  }

  return (data ?? []) as SupplierLedgerEntry[];
}

export async function getActiveSuppliers() {
  const context = await requireShopContext("read");
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("suppliers")
    .select("id,name,credit_days")
    .eq("shop_id", context.shopId)
    .eq("is_active", true)
    .order("name")
    .limit(500);

  if (error) {
    throw new Error("Unable to load suppliers.");
  }

  return data ?? [];
}

export async function getPurchaseList(
  params: PurchaseListParams,
) {
  const context = await requireShopContext("read");
  const supabase = await createClient();

  const page = Math.max(1, params.page ?? 1);
  const pageSize = Math.min(
    100,
    Math.max(5, params.pageSize ?? 20),
  );

  const { data, error } = await supabase.rpc(
    "billnivo_purchase_list",
    {
      p_shop_id: context.shopId,
      p_search: params.query?.trim() || null,
      p_supplier_id:
        params.supplierId || null,
      p_payment_status:
        params.paymentStatus ?? "all",
      p_status: params.status ?? "all",
      p_sort: params.sort ?? "newest",
      p_offset: (page - 1) * pageSize,
      p_limit: pageSize,
    },
  );

  if (error) {
    console.error("Purchase list failed", error);
    throw new Error("Unable to load purchases.");
  }

  const purchases =
    (data ?? []) as PurchaseListItem[];

  const count = Number(
    purchases[0]?.total_count ?? 0,
  );

  return {
    purchases,
    count,
    page,
    pageSize,
    totalPages: Math.max(
      1,
      Math.ceil(count / pageSize),
    ),
  };
}

interface RelatedSupplier {
  id: string;
  name: string;
  mobile: string | null;
  email: string | null;
  address: string | null;
}

interface RelatedProduct {
  id: string;
  name: string;
  sku: string | null;
  unit:
    | {
        short_name: string;
      }
    | Array<{
        short_name: string;
      }>
    | null;
}

export async function getPurchaseById(
  id: string,
): Promise<PurchaseDetail | null> {
  const context = await requireShopContext("read");
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("purchases")
    .select(
      `
      *,
      supplier:suppliers(
        id,
        name,
        mobile,
        email,
        address
      ),
      items:purchase_items(
        id,
        product_id,
        quantity,
        purchase_price,
        discount_amount,
        tax_rate,
        tax_amount,
        line_total,
        product:products(
          id,
          name,
          sku,
          unit:units(short_name)
        )
      ),
      payments:supplier_payments(
        id,
        amount,
        payment_method,
        reference_number,
        payment_date,
        notes
      )
      `,
    )
    .eq("shop_id", context.shopId)
    .eq("id", id)
    .maybeSingle();

  if (error) {
    console.error("Purchase detail failed", error);
    throw new Error("Unable to load purchase.");
  }

  if (!data) {
    return null;
  }

  const supplierRaw = Array.isArray(
    data.supplier,
  )
    ? data.supplier[0]
    : data.supplier;

  const supplier =
    supplierRaw as RelatedSupplier;

  const items = (
    (data.items ?? []) as Array<{
      id: string;
      product_id: string;
      quantity: string | number;
      purchase_price: string | number;
      discount_amount: string | number;
      tax_rate: string | number;
      tax_amount: string | number;
      line_total: string | number;
      product:
        | RelatedProduct
        | RelatedProduct[];
    }>
  ).map((item) => {
    const product = Array.isArray(item.product)
      ? item.product[0]
      : item.product;

    const unit = Array.isArray(product?.unit)
      ? product.unit[0]
      : product?.unit;

    return {
      id: item.id,
      product_id: item.product_id,
      product_name:
        product?.name ?? "Unknown product",
      sku: product?.sku ?? null,
      unit_name:
        unit?.short_name ?? null,
      quantity: item.quantity,
      purchase_price:
        item.purchase_price,
      discount_amount:
        item.discount_amount,
      tax_rate: item.tax_rate,
      tax_amount: item.tax_amount,
      line_total: item.line_total,
    };
  });

  return {
    id: data.id,
    shop_id: data.shop_id,
    branch_id: data.branch_id,
    supplier_id: data.supplier_id,
    purchase_number:
      data.purchase_number,
    supplier_invoice_number:
      data.supplier_invoice_number,
    purchase_date: data.purchase_date,
    due_date: data.due_date,
    subtotal: data.subtotal,
    discount_amount:
      data.discount_amount,
    tax_amount: data.tax_amount,
    other_charges: data.other_charges,
    total_amount: data.total_amount,
    paid_amount: data.paid_amount,
    due_amount: data.due_amount,
    payment_status:
      data.payment_status,
    status: data.status,
    notes: data.notes,
    created_at: data.created_at,
    updated_at: data.updated_at,
    supplier,
    items,
    payments: data.payments ?? [],
  };
}

export async function searchPurchaseProducts(
  search: string,
): Promise<ProductSearchResult[]> {
  const context = await requireShopContext("read");
  const supabase = await createClient();

  const clean = search
    .replace(/[,%()]/g, " ")
    .trim();

  if (clean.length < 2) {
    return [];
  }

  const { data, error } = await supabase
    .from("products")
    .select(
      `
      id,
      name,
      sku,
      barcode,
      purchase_price,
      tax_rate,
      current_stock,
      unit:units(short_name)
      `,
    )
    .eq("shop_id", context.shopId)
    .eq("is_active", true)
    .or(
      `name.ilike.%${clean}%,sku.ilike.%${clean}%,barcode.ilike.%${clean}%`,
    )
    .order("name")
    .limit(20);

  if (error) {
    console.error("Product search failed", error);
    throw new Error(
      "Unable to search products.",
    );
  }

  return (data ?? []).map((row) => {
    const unit = Array.isArray(row.unit)
      ? row.unit[0]
      : row.unit;

    return {
      id: row.id,
      name: row.name,
      sku: row.sku,
      barcode: row.barcode,
      purchase_price:
        row.purchase_price,
      tax_rate: row.tax_rate,
      current_stock:
        row.current_stock,
      unit_name:
        unit?.short_name ?? null,
    };
  });
}
```

File: src/types/supplier-purchase.ts

```ts
export type ShopRole =
  | "owner"
  | "admin"
  | "manager"
  | "cashier"
  | "inventory"
  | "accountant";

export type PaymentMethod =
  | "cash"
  | "upi"
  | "card"
  | "bank"
  | "credit";

export type PurchasePaymentStatus =
  | "paid"
  | "partial"
  | "unpaid";

export type PurchaseStatus =
  | "draft"
  | "completed"
  | "cancelled";

export type Numeric = string | number;

export interface ShopContext {
  userId: string;
  shopId: string;
  branchId: string | null;
  role: ShopRole;
}

export interface Supplier {
  id: string;
  shop_id: string;
  name: string;
  contact_person: string | null;
  mobile: string | null;
  email: string | null;
  gst_number: string | null;
  tax_number: string | null;
  address: string | null;
  opening_balance: Numeric;
  credit_days: number;
  notes: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface SupplierSummary extends Supplier {
  total_purchases: Numeric;
  total_paid: Numeric;
  outstanding: Numeric;
  total_count: number;
}

export interface SupplierStats {
  total_suppliers: number;
  active_suppliers: number;
  month_purchases: Numeric;
  month_paid: Numeric;
  total_payable: Numeric;
  overdue_count: number;
}

export interface SupplierLedgerEntry {
  entry_date: string;
  entry_type:
    | "opening_balance"
    | "purchase"
    | "payment";
  reference_id: string | null;
  reference_number: string | null;
  debit: Numeric;
  credit: Numeric;
  running_balance: Numeric;
  notes: string | null;
}

export interface SupplierFormValues {
  name: string;
  contact_person: string;
  mobile: string;
  email: string;
  gst_number: string;
  tax_number: string;
  address: string;
  opening_balance: string;
  credit_days: string;
  notes: string;
  is_active: boolean;
}

export interface ProductSearchResult {
  id: string;
  name: string;
  sku: string | null;
  barcode: string | null;
  purchase_price: Numeric;
  tax_rate: Numeric;
  current_stock: Numeric;
  unit_name: string | null;
}

export interface PurchaseListItem {
  id: string;
  purchase_number: string;
  supplier_invoice_number: string | null;
  purchase_date: string;
  due_date: string | null;
  supplier_id: string;
  supplier_name: string;
  item_count: number;
  total_amount: Numeric;
  paid_amount: Numeric;
  due_amount: Numeric;
  payment_status: PurchasePaymentStatus;
  status: PurchaseStatus;
  total_count: number;
}

export interface PurchaseItem {
  id: string;
  product_id: string;
  product_name: string;
  sku: string | null;
  unit_name: string | null;
  quantity: Numeric;
  purchase_price: Numeric;
  discount_amount: Numeric;
  tax_rate: Numeric;
  tax_amount: Numeric;
  line_total: Numeric;
}

export interface SupplierPayment {
  id: string;
  amount: Numeric;
  payment_method: string;
  reference_number: string | null;
  payment_date: string;
  notes: string | null;
}

export interface PurchaseDetail {
  id: string;
  shop_id: string;
  branch_id: string | null;
  supplier_id: string;
  purchase_number: string;
  supplier_invoice_number: string | null;
  purchase_date: string;
  due_date: string | null;
  subtotal: Numeric;
  discount_amount: Numeric;
  tax_amount: Numeric;
  other_charges: Numeric;
  total_amount: Numeric;
  paid_amount: Numeric;
  due_amount: Numeric;
  payment_status: PurchasePaymentStatus;
  status: PurchaseStatus;
  notes: string | null;
  created_at: string;
  updated_at: string;
  supplier: {
    id: string;
    name: string;
    mobile: string | null;
    email: string | null;
    address: string | null;
  };
  items: PurchaseItem[];
  payments: SupplierPayment[];
}

export interface PurchaseDraftItem {
  key: string;
  product_id: string;
  product_name: string;
  sku: string;
  unit_name: string;
  quantity: string;
  purchase_price: string;
  discount_amount: string;
  tax_rate: string;
}

export interface PurchaseFormPayload {
  supplier_id: string;
  supplier_invoice_number: string;
  purchase_date: string;
  due_date: string;
  discount_amount: string;
  other_charges: string;
  notes: string;
  amount_paid: string;
  payment_method: PaymentMethod;
  payment_reference: string;
  items: Array<{
    product_id: string;
    quantity: string;
    purchase_price: string;
    discount_amount: string;
    tax_rate: string;
  }>;
}

export interface ActionResult {
  ok: boolean;
  message: string;
  id?: string;
  fieldErrors?: Record<string, string>;
}
```

File: src/validations/purchase.ts

```ts
import Decimal from "decimal.js";
import type {
  PaymentMethod,
  PurchaseFormPayload,
} from "@/types/supplier-purchase";

export interface ValidPurchaseInput {
  supplier_id: string;
  supplier_invoice_number: string | null;
  purchase_date: string;
  due_date: string | null;
  discount_amount: string;
  other_charges: string;
  notes: string | null;
  amount_paid: string;
  payment_method: PaymentMethod;
  payment_reference: string | null;
  items: Array<{
    product_id: string;
    quantity: string;
    purchase_price: string;
    discount_amount: string;
    tax_rate: string;
  }>;
}

function parseNonNegative(
  value: string,
  field: string,
  errors: Record<string, string>,
  scale = 2,
) {
  try {
    const number = new Decimal(value || 0);

    if (number.isNegative()) {
      errors[field] = "Value cannot be negative";
      return "0";
    }

    return number.toDecimalPlaces(scale).toFixed(scale);
  } catch {
    errors[field] = "Enter a valid number";
    return "0";
  }
}

export function validatePurchase(
  payload: PurchaseFormPayload,
): {
  data?: ValidPurchaseInput;
  errors: Record<string, string>;
} {
  const errors: Record<string, string> = {};

  if (!payload.supplier_id) {
    errors.supplier_id = "Supplier is required";
  }

  if (!payload.purchase_date) {
    errors.purchase_date = "Purchase date is required";
  }

  if (
    payload.due_date &&
    payload.purchase_date &&
    payload.due_date < payload.purchase_date
  ) {
    errors.due_date =
      "Due date cannot be before purchase date";
  }

  if (!payload.items.length) {
    errors.items = "Add at least one product";
  }

  const discount = parseNonNegative(
    payload.discount_amount,
    "discount_amount",
    errors,
  );

  const otherCharges = parseNonNegative(
    payload.other_charges,
    "other_charges",
    errors,
  );

  let amountPaid = parseNonNegative(
    payload.amount_paid,
    "amount_paid",
    errors,
  );

  if (payload.payment_method === "credit") {
    amountPaid = "0.00";
  }

  const items = payload.items.map((item, index) => {
    if (!item.product_id) {
      errors[`items.${index}.product_id`] =
        "Product is required";
    }

    let qty = "0.000";

    try {
      const quantity = new Decimal(item.quantity);

      if (quantity.lte(0)) {
        errors[`items.${index}.quantity`] =
          "Quantity must be greater than zero";
      }

      qty = quantity.toDecimalPlaces(3).toFixed(3);
    } catch {
      errors[`items.${index}.quantity`] =
        "Enter a valid quantity";
    }

    const purchasePrice = parseNonNegative(
      item.purchase_price,
      `items.${index}.purchase_price`,
      errors,
    );

    const itemDiscount = parseNonNegative(
      item.discount_amount,
      `items.${index}.discount_amount`,
      errors,
    );

    let taxRate = "0.000";

    try {
      const tax = new Decimal(item.tax_rate || 0);

      if (tax.isNegative() || tax.gt(100)) {
        errors[`items.${index}.tax_rate`] =
          "Tax must be between 0 and 100";
      }

      taxRate = tax.toDecimalPlaces(3).toFixed(3);
    } catch {
      errors[`items.${index}.tax_rate`] =
        "Enter a valid tax rate";
    }

    return {
      product_id: item.product_id,
      quantity: qty,
      purchase_price: purchasePrice,
      discount_amount: itemDiscount,
      tax_rate: taxRate,
    };
  });

  if (Object.keys(errors).length) {
    return { errors };
  }

  return {
    errors,
    data: {
      supplier_id: payload.supplier_id,
      supplier_invoice_number:
        payload.supplier_invoice_number.trim() || null,
      purchase_date: payload.purchase_date,
      due_date: payload.due_date || null,
      discount_amount: discount,
      other_charges: otherCharges,
      notes: payload.notes.trim() || null,
      amount_paid: amountPaid,
      payment_method: payload.payment_method,
      payment_reference:
        payload.payment_reference.trim() || null,
      items,
    },
  };
}

export function parsePurchaseFormData(
  formData: FormData,
): PurchaseFormPayload | null {
  const raw = formData.get("payload");

  if (typeof raw !== "string") {
    return null;
  }

  try {
    return JSON.parse(raw) as PurchaseFormPayload;
  } catch {
    return null;
  }
}
```

File: src/validations/supplier.ts

```ts
import Decimal from "decimal.js";
import type { SupplierFormValues } from "@/types/supplier-purchase";

export interface ValidSupplierInput {
  name: string;
  contact_person: string | null;
  mobile: string | null;
  email: string | null;
  gst_number: string | null;
  tax_number: string | null;
  address: string | null;
  opening_balance: string;
  credit_days: number;
  notes: string | null;
  is_active: boolean;
}

function optional(value: string) {
  const cleaned = value.trim();
  return cleaned ? cleaned : null;
}

export function validateSupplier(
  values: SupplierFormValues,
): {
  data?: ValidSupplierInput;
  errors: Record<string, string>;
} {
  const errors: Record<string, string> = {};

  if (!values.name.trim()) {
    errors.name = "Supplier name is required";
  }

  if (
    values.email.trim() &&
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email.trim())
  ) {
    errors.email = "Enter a valid email address";
  }

  if (
    values.mobile.trim() &&
    values.mobile.replace(/\D/g, "").length < 8
  ) {
    errors.mobile = "Enter a valid mobile number";
  }

  let openingBalance = new Decimal(0);

  try {
    openingBalance = new Decimal(values.opening_balance || 0);

    if (openingBalance.isNegative()) {
      errors.opening_balance =
        "Opening balance cannot be negative";
    }
  } catch {
    errors.opening_balance =
      "Enter a valid opening balance";
  }

  const creditDays = Number(values.credit_days || 0);

  if (
    !Number.isInteger(creditDays) ||
    creditDays < 0 ||
    creditDays > 3650
  ) {
    errors.credit_days = "Enter valid credit days";
  }

  if (Object.keys(errors).length) {
    return { errors };
  }

  return {
    errors,
    data: {
      name: values.name.trim(),
      contact_person: optional(values.contact_person),
      mobile: optional(values.mobile),
      email: optional(values.email),
      gst_number: optional(values.gst_number),
      tax_number: optional(values.tax_number),
      address: optional(values.address),
      opening_balance: openingBalance
        .toDecimalPlaces(2)
        .toFixed(2),
      credit_days: creditDays,
      notes: optional(values.notes),
      is_active: values.is_active,
    },
  };
}
```

### DATABASE CHANGES REQUIRED: `supabase/migrations/20260811_supplier_purchase_management.sql`

```sql
-- ============================================================
-- BILLNIVO
-- Supplier & Purchase Management support
-- ============================================================

-- ------------------------------------------------------------
-- Duplicate supplier invoice protection
-- ------------------------------------------------------------

create unique index if not exists
  purchases_supplier_invoice_unique
on public.purchases(
  shop_id,
  supplier_id,
  supplier_invoice_number
)
where
  supplier_invoice_number is not null
  and btrim(supplier_invoice_number) <> '';


-- ------------------------------------------------------------
-- Authorization helper
-- ------------------------------------------------------------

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
      and su.role = any(p_roles)
  );
$$;

revoke all
on function public.billnivo_has_shop_role(uuid, text[])
from public;

grant execute
on function public.billnivo_has_shop_role(uuid, text[])
to authenticated;


-- ------------------------------------------------------------
-- Enable RLS for module tables
-- ------------------------------------------------------------

alter table public.suppliers enable row level security;
alter table public.purchases enable row level security;
alter table public.purchase_items enable row level security;
alter table public.supplier_payments enable row level security;
alter table public.stock_ledger enable row level security;
alter table public.products enable row level security;


-- ------------------------------------------------------------
-- Suppliers RLS
-- ------------------------------------------------------------

drop policy if exists
  billnivo_suppliers_select
on public.suppliers;

create policy billnivo_suppliers_select
on public.suppliers
for select
to authenticated
using (
  public.billnivo_has_shop_role(
    shop_id,
    array[
      'owner',
      'admin',
      'manager',
      'inventory',
      'accountant'
    ]
  )
);


drop policy if exists
  billnivo_suppliers_insert
on public.suppliers;

create policy billnivo_suppliers_insert
on public.suppliers
for insert
to authenticated
with check (
  public.billnivo_has_shop_role(
    shop_id,
    array[
      'owner',
      'admin',
      'manager'
    ]
  )
);


drop policy if exists
  billnivo_suppliers_update
on public.suppliers;

create policy billnivo_suppliers_update
on public.suppliers
for update
to authenticated
using (
  public.billnivo_has_shop_role(
    shop_id,
    array[
      'owner',
      'admin',
      'manager'
    ]
  )
)
with check (
  public.billnivo_has_shop_role(
    shop_id,
    array[
      'owner',
      'admin',
      'manager'
    ]
  )
);


drop policy if exists
  billnivo_suppliers_delete
on public.suppliers;

create policy billnivo_suppliers_delete
on public.suppliers
for delete
to authenticated
using (
  public.billnivo_has_shop_role(
    shop_id,
    array[
      'owner',
      'admin',
      'manager'
    ]
  )
);


-- ------------------------------------------------------------
-- Purchases read RLS
-- Writes are normally performed through the secure transaction RPCs.
-- ------------------------------------------------------------

drop policy if exists
  billnivo_purchases_select
on public.purchases;

create policy billnivo_purchases_select
on public.purchases
for select
to authenticated
using (
  public.billnivo_has_shop_role(
    shop_id,
    array[
      'owner',
      'admin',
      'manager',
      'inventory',
      'accountant'
    ]
  )
);


drop policy if exists
  billnivo_purchase_items_select
on public.purchase_items;

create policy billnivo_purchase_items_select
on public.purchase_items
for select
to authenticated
using (
  public.billnivo_has_shop_role(
    shop_id,
    array[
      'owner',
      'admin',
      'manager',
      'inventory',
      'accountant'
    ]
  )
);


drop policy if exists
  billnivo_supplier_payments_select
on public.supplier_payments;

create policy billnivo_supplier_payments_select
on public.supplier_payments
for select
to authenticated
using (
  public.billnivo_has_shop_role(
    shop_id,
    array[
      'owner',
      'admin',
      'manager',
      'inventory',
      'accountant'
    ]
  )
);


drop policy if exists
  billnivo_stock_ledger_select
on public.stock_ledger;

create policy billnivo_stock_ledger_select
on public.stock_ledger
for select
to authenticated
using (
  public.billnivo_has_shop_role(
    shop_id,
    array[
      'owner',
      'admin',
      'manager',
      'inventory',
      'accountant'
    ]
  )
);


-- Product lookup required by purchase product search.
-- All active shop users can read their own shop's products.
drop policy if exists
  billnivo_products_shop_member_select
on public.products;

create policy billnivo_products_shop_member_select
on public.products
for select
to authenticated
using (
  exists (
    select 1
    from public.shop_users su
    where su.user_id = auth.uid()
      and su.shop_id = products.shop_id
      and su.is_active = true
  )
);


-- ============================================================
-- Supplier list
-- ============================================================

create or replace function public.billnivo_supplier_list(
  p_shop_id uuid,
  p_search text default null,
  p_status text default 'all',
  p_sort text default 'name_asc',
  p_offset integer default 0,
  p_limit integer default 20
)
returns table (
  id uuid,
  shop_id uuid,
  name varchar,
  contact_person varchar,
  mobile varchar,
  email varchar,
  gst_number varchar,
  tax_number varchar,
  address text,
  opening_balance numeric,
  credit_days integer,
  notes text,
  is_active boolean,
  created_at timestamptz,
  updated_at timestamptz,
  total_purchases numeric,
  total_paid numeric,
  outstanding numeric,
  total_count bigint
)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
begin
  if not public.billnivo_has_shop_role(
    p_shop_id,
    array[
      'owner',
      'admin',
      'manager',
      'inventory',
      'accountant'
    ]
  ) then
    raise exception 'permission denied'
      using errcode = '42501';
  end if;

  return query
  with purchase_totals as (
    select
      p.supplier_id,
      coalesce(
        sum(p.total_amount)
          filter (
            where p.status <> 'cancelled'
          ),
        0
      )::numeric as purchases_total
    from public.purchases p
    where p.shop_id = p_shop_id
    group by p.supplier_id
  ),
  payment_totals as (
    select
      sp.supplier_id,
      coalesce(sum(sp.amount), 0)::numeric
        as payments_total
    from public.supplier_payments sp
    where sp.shop_id = p_shop_id
    group by sp.supplier_id
  ),
  rows as (
    select
      s.*,
      coalesce(
        pt.purchases_total,
        0
      ) as purchases_total,
      coalesce(
        pay.payments_total,
        0
      ) as payments_total,
      (
        s.opening_balance
        + coalesce(
            pt.purchases_total,
            0
          )
        - coalesce(
            pay.payments_total,
            0
          )
      )::numeric as balance
    from public.suppliers s
    left join purchase_totals pt
      on pt.supplier_id = s.id
    left join payment_totals pay
      on pay.supplier_id = s.id
    where s.shop_id = p_shop_id
      and (
        p_status = 'all'
        or (
          p_status = 'active'
          and s.is_active
        )
        or (
          p_status = 'inactive'
          and not s.is_active
        )
      )
      and (
        p_search is null
        or p_search = ''
        or s.name ilike '%' || p_search || '%'
        or coalesce(
          s.contact_person,
          ''
        ) ilike '%' || p_search || '%'
        or coalesce(
          s.mobile,
          ''
        ) ilike '%' || p_search || '%'
        or coalesce(
          s.email,
          ''
        ) ilike '%' || p_search || '%'
      )
  )
  select
    r.id,
    r.shop_id,
    r.name,
    r.contact_person,
    r.mobile,
    r.email,
    r.gst_number,
    r.tax_number,
    r.address,
    r.opening_balance,
    r.credit_days,
    r.notes,
    r.is_active,
    r.created_at,
    r.updated_at,
    r.purchases_total,
    r.payments_total,
    r.balance,
    count(*) over()
  from rows r
  order by
    case
      when p_sort = 'name_asc'
      then lower(r.name)
    end asc,
    case
      when p_sort = 'name_desc'
      then lower(r.name)
    end desc,
    case
      when p_sort = 'outstanding_desc'
      then r.balance
    end desc,
    lower(r.name) asc
  offset greatest(p_offset, 0)
  limit least(
    greatest(p_limit, 1),
    100
  );
end;
$$;

revoke all
on function public.billnivo_supplier_list(
  uuid,
  text,
  text,
  text,
  integer,
  integer
)
from public;

grant execute
on function public.billnivo_supplier_list(
  uuid,
  text,
  text,
  text,
  integer,
  integer
)
to authenticated;


-- ============================================================
-- Supplier dashboard statistics
-- ============================================================

create or replace function public.billnivo_supplier_stats(
  p_shop_id uuid
)
returns table (
  total_suppliers bigint,
  active_suppliers bigint,
  month_purchases numeric,
  month_paid numeric,
  total_payable numeric,
  overdue_count bigint
)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
begin
  if not public.billnivo_has_shop_role(
    p_shop_id,
    array[
      'owner',
      'admin',
      'manager',
      'inventory',
      'accountant'
    ]
  ) then
    raise exception 'permission denied'
      using errcode = '42501';
  end if;

  return query
  select
    (
      select count(*)
      from public.suppliers s
      where s.shop_id = p_shop_id
    )::bigint,

    (
      select count(*)
      from public.suppliers s
      where s.shop_id = p_shop_id
        and s.is_active
    )::bigint,

    coalesce(
      (
        select sum(p.total_amount)
        from public.purchases p
        where p.shop_id = p_shop_id
          and p.status <> 'cancelled'
          and p.purchase_date
            >= date_trunc(
              'month',
              current_date
            )::date
          and p.purchase_date
            < (
              date_trunc(
                'month',
                current_date
              )
              + interval '1 month'
            )::date
      ),
      0
    )::numeric,

    coalesce(
      (
        select sum(sp.amount)
        from public.supplier_payments sp
        where sp.shop_id = p_shop_id
          and sp.payment_date
            >= date_trunc(
              'month',
              now()
            )
          and sp.payment_date
            < (
              date_trunc(
                'month',
                now()
              )
              + interval '1 month'
            )
      ),
      0
    )::numeric,

    coalesce(
      (
        select
          sum(s.opening_balance)
          + coalesce(
              (
                select sum(
                  p.total_amount
                )
                from public.purchases p
                where
                  p.shop_id = p_shop_id
                  and p.status
                    <> 'cancelled'
              ),
              0
            )
          - coalesce(
              (
                select sum(
                  sp.amount
                )
                from public.supplier_payments sp
                where
                  sp.shop_id = p_shop_id
              ),
              0
            )
        from public.suppliers s
        where s.shop_id = p_shop_id
      ),
      0
    )::numeric,

    (
      select count(*)
      from public.purchases p
      where p.shop_id = p_shop_id
        and p.status <> 'cancelled'
        and p.due_amount > 0
        and p.due_date is not null
        and p.due_date < current_date
    )::bigint;
end;
$$;

revoke all
on function public.billnivo_supplier_stats(uuid)
from public;

grant execute
on function public.billnivo_supplier_stats(uuid)
to authenticated;


-- ============================================================
-- Supplier ledger
-- ============================================================

create or replace function public.billnivo_supplier_ledger(
  p_shop_id uuid,
  p_supplier_id uuid
)
returns table (
  entry_date timestamptz,
  entry_type text,
  reference_id uuid,
  reference_number text,
  debit numeric,
  credit numeric,
  running_balance numeric,
  notes text
)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
begin
  if not public.billnivo_has_shop_role(
    p_shop_id,
    array[
      'owner',
      'admin',
      'manager',
      'inventory',
      'accountant'
    ]
  ) then
    raise exception 'permission denied'
      using errcode = '42501';
  end if;

  if not exists (
    select 1
    from public.suppliers s
    where s.id = p_supplier_id
      and s.shop_id = p_shop_id
  ) then
    raise exception 'supplier not found';
  end if;

  return query
  with entries as (
    select
      s.created_at as entry_date,
      'opening_balance'::text
        as entry_type,
      null::uuid as reference_id,
      'Opening Balance'::text
        as reference_number,
      s.opening_balance::numeric
        as debit,
      0::numeric as credit,
      s.notes::text as notes,
      0 as order_group
    from public.suppliers s
    where s.id = p_supplier_id
      and s.shop_id = p_shop_id

    union all

    select
      p.purchase_date::timestamptz,
      'purchase'::text,
      p.id,
      p.purchase_number::text,
      p.total_amount::numeric,
      0::numeric,
      p.notes::text,
      1
    from public.purchases p
    where p.shop_id = p_shop_id
      and p.supplier_id = p_supplier_id
      and p.status <> 'cancelled'

    union all

    select
      sp.payment_date,
      'payment'::text,
      sp.id,
      coalesce(
        sp.reference_number,
        'Supplier Payment'
      )::text,
      0::numeric,
      sp.amount::numeric,
      sp.notes::text,
      2
    from public.supplier_payments sp
    where sp.shop_id = p_shop_id
      and sp.supplier_id = p_supplier_id
  ),
  ordered as (
    select
      e.*,
      row_number() over (
        order by
          e.entry_date,
          e.order_group,
          e.reference_id
      ) as sequence_no
    from entries e
  )
  select
    o.entry_date,
    o.entry_type,
    o.reference_id,
    o.reference_number,
    o.debit,
    o.credit,
    sum(
      o.debit - o.credit
    ) over (
      order by o.sequence_no
      rows unbounded preceding
    )::numeric as running_balance,
    o.notes
  from ordered o
  order by o.sequence_no;
end;
$$;

revoke all
on function public.billnivo_supplier_ledger(
  uuid,
  uuid
)
from public;

grant execute
on function public.billnivo_supplier_ledger(
  uuid,
  uuid
)
to authenticated;


-- ============================================================
-- Purchase list with database-side search/pagination
-- ============================================================

create or replace function public.billnivo_purchase_list(
  p_shop_id uuid,
  p_search text default null,
  p_supplier_id uuid default null,
  p_payment_status text default 'all',
  p_status text default 'all',
  p_sort text default 'newest',
  p_offset integer default 0,
  p_limit integer default 20
)
returns table (
  id uuid,
  purchase_number varchar,
  supplier_invoice_number varchar,
  purchase_date date,
  due_date date,
  supplier_id uuid,
  supplier_name varchar,
  item_count bigint,
  total_amount numeric,
  paid_amount numeric,
  due_amount numeric,
  payment_status varchar,
  status varchar,
  total_count bigint
)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
begin
  if not public.billnivo_has_shop_role(
    p_shop_id,
    array[
      'owner',
      'admin',
      'manager',
      'inventory',
      'accountant'
    ]
  ) then
    raise exception 'permission denied'
      using errcode = '42501';
  end if;

  return query
  with filtered as (
    select
      p.id,
      p.purchase_number,
      p.supplier_invoice_number,
      p.purchase_date,
      p.due_date,
      p.supplier_id,
      s.name as supplier_name,
      (
        select count(*)
        from public.purchase_items pi
        where pi.purchase_id = p.id
          and pi.shop_id = p_shop_id
      )::bigint as item_count,
      p.total_amount,
      p.paid_amount,
      p.due_amount,
      p.payment_status,
      p.status
    from public.purchases p
    join public.suppliers s
      on s.id = p.supplier_id
      and s.shop_id = p.shop_id
    where p.shop_id = p_shop_id

      and (
        p_supplier_id is null
        or p.supplier_id = p_supplier_id
      )

      and (
        p_payment_status = 'all'
        or p.payment_status
          = p_payment_status
      )

      and (
        p_status = 'all'
        or p.status = p_status
      )

      and (
        p_search is null
        or p_search = ''
        or p.purchase_number
          ilike '%' || p_search || '%'
        or coalesce(
          p.supplier_invoice_number,
          ''
        ) ilike '%' || p_search || '%'
        or s.name
          ilike '%' || p_search || '%'
      )
  )
  select
    f.*,
    count(*) over() as total_count
  from filtered f
  order by
    case
      when p_sort = 'oldest'
      then f.purchase_date
    end asc,

    case
      when p_sort = 'amount_desc'
      then f.total_amount
    end desc,

    case
      when p_sort = 'newest'
        or p_sort not in (
          'oldest',
          'amount_desc'
        )
      then f.purchase_date
    end desc,

    f.id desc

  offset greatest(p_offset, 0)

  limit least(
    greatest(p_limit, 1),
    100
  );
end;
$$;

revoke all
on function public.billnivo_purchase_list(
  uuid,
  text,
  uuid,
  text,
  text,
  text,
  integer,
  integer
)
from public;

grant execute
on function public.billnivo_purchase_list(
  uuid,
  text,
  uuid,
  text,
  text,
  text,
  integer,
  integer
)
to authenticated;


-- ============================================================
-- Purchase number generator
-- ============================================================

create or replace function public.billnivo_generate_purchase_number(
  p_shop_id uuid
)
returns text
language plpgsql
volatile
security definer
set search_path = public, pg_temp
as $$
declare
  v_number text;
begin
  loop
    v_number :=
      'PUR-'
      || to_char(
        current_date,
        'YYYYMMDD'
      )
      || '-'
      || upper(
        substr(
          replace(
            gen_random_uuid()::text,
            '-',
            ''
          ),
          1,
          6
        )
      );

    exit when not exists (
      select 1
      from public.purchases p
      where p.shop_id = p_shop_id
        and p.purchase_number
          = v_number
    );
  end loop;

  return v_number;
end;
$$;


-- ============================================================
-- CREATE PURCHASE - atomic transaction
-- ============================================================

create or replace function public.billnivo_create_purchase(
  p_shop_id uuid,
  p_branch_id uuid,
  p_supplier_id uuid,
  p_supplier_invoice_number text,
  p_purchase_date date,
  p_due_date date,
  p_discount_amount numeric,
  p_other_charges numeric,
  p_notes text,
  p_amount_paid numeric,
  p_payment_method text,
  p_payment_reference text,
  p_items jsonb
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_purchase_id uuid;
  v_purchase_number text;

  v_item jsonb;
  v_product public.products%rowtype;

  v_quantity numeric(14,3);
  v_price numeric(14,2);
  v_item_discount numeric(14,2);
  v_tax_rate numeric(6,3);

  v_gross numeric(14,2);
  v_taxable numeric(14,2);
  v_tax numeric(14,2);
  v_line_total numeric(14,2);

  v_subtotal numeric(14,2) := 0;
  v_tax_total numeric(14,2) := 0;
  v_item_discount_total numeric(14,2) := 0;
  v_total numeric(14,2) := 0;
  v_paid numeric(14,2) := 0;
  v_due numeric(14,2) := 0;
  v_payment_status text := 'unpaid';
  v_new_stock numeric(14,3);
begin
  if not public.billnivo_has_shop_role(
    p_shop_id,
    array[
      'owner',
      'admin',
      'manager',
      'inventory'
    ]
  ) then
    raise exception 'permission denied'
      using errcode = '42501';
  end if;

  if p_branch_id is not null
     and not exists (
       select 1
       from public.branches b
       where b.id = p_branch_id
         and b.shop_id = p_shop_id
         and b.is_active
     ) then
    raise exception 'Invalid branch';
  end if;

  if not exists (
    select 1
    from public.suppliers s
    where s.id = p_supplier_id
      and s.shop_id = p_shop_id
      and s.is_active
  ) then
    raise exception 'Invalid supplier';
  end if;

  if p_purchase_date is null then
    raise exception 'Purchase date is required';
  end if;

  if p_due_date is not null
     and p_due_date < p_purchase_date then
    raise exception 'Due date cannot be before purchase date';
  end if;

  if p_items is null
     or jsonb_typeof(p_items) <> 'array'
     or jsonb_array_length(p_items) = 0 then
    raise exception 'At least one purchase item is required';
  end if;

  if coalesce(p_discount_amount, 0) < 0
     or coalesce(p_other_charges, 0) < 0
     or coalesce(p_amount_paid, 0) < 0 then
    raise exception 'Amounts cannot be negative';
  end if;

  if p_supplier_invoice_number is not null
     and btrim(p_supplier_invoice_number) <> ''
     and exists (
       select 1
       from public.purchases p
       where p.shop_id = p_shop_id
         and p.supplier_id = p_supplier_id
         and p.supplier_invoice_number
           = btrim(
             p_supplier_invoice_number
           )
     ) then
    raise exception 'Duplicate supplier invoice';
  end if;

  v_purchase_number :=
    public.billnivo_generate_purchase_number(
      p_shop_id
    );

  insert into public.purchases (
    shop_id,
    branch_id,
    supplier_id,
    purchase_number,
    supplier_invoice_number,
    purchase_date,
    due_date,
    subtotal,
    discount_amount,
    tax_amount,
    other_charges,
    total_amount,
    paid_amount,
    due_amount,
    payment_status,
    status,
    notes,
    created_by
  )
  values (
    p_shop_id,
    p_branch_id,
    p_supplier_id,
    v_purchase_number,
    nullif(
      btrim(
        coalesce(
          p_supplier_invoice_number,
          ''
        )
      ),
      ''
    ),
    p_purchase_date,
    p_due_date,
    0,
    coalesce(
      p_discount_amount,
      0
    ),
    0,
    coalesce(
      p_other_charges,
      0
    ),
    0,
    0,
    0,
    'unpaid',
    'completed',
    p_notes,
    v_user_id
  )
  returning id
  into v_purchase_id;


  for v_item in
    select value
    from jsonb_array_elements(
      p_items
    )
  loop
    v_quantity :=
      (v_item->>'quantity')::numeric;

    v_price :=
      (v_item->>'purchase_price')::numeric;

    v_item_discount :=
      coalesce(
        (
          v_item->>'discount_amount'
        )::numeric,
        0
      );

    v_tax_rate :=
      coalesce(
        (
          v_item->>'tax_rate'
        )::numeric,
        0
      );

    if v_quantity <= 0 then
      raise exception 'Quantity must be greater than zero';
    end if;

    if v_price < 0
       or v_item_discount < 0
       or v_tax_rate < 0
       or v_tax_rate > 100 then
      raise exception 'Invalid purchase item amount';
    end if;

    select *
    into v_product
    from public.products p
    where p.id =
      (v_item->>'product_id')::uuid
      and p.shop_id = p_shop_id
      and p.is_active
    for update;

    if not found then
      raise exception 'Product not found';
    end if;

    v_gross :=
      round(
        v_quantity * v_price,
        2
      );

    if v_item_discount > v_gross then
      raise exception 'Item discount cannot exceed line amount';
    end if;

    v_taxable :=
      v_gross
      - v_item_discount;

    v_tax :=
      round(
        v_taxable
        * v_tax_rate
        / 100,
        2
      );

    v_line_total :=
      round(
        v_taxable + v_tax,
        2
      );

    insert into public.purchase_items (
      shop_id,
      purchase_id,
      product_id,
      quantity,
      purchase_price,
      discount_amount,
      tax_rate,
      tax_amount,
      line_total
    )
    values (
      p_shop_id,
      v_purchase_id,
      v_product.id,
      v_quantity,
      v_price,
      v_item_discount,
      v_tax_rate,
      v_tax,
      v_line_total
    );

    v_subtotal :=
      v_subtotal + v_gross;

    v_item_discount_total :=
      v_item_discount_total
      + v_item_discount;

    v_tax_total :=
      v_tax_total + v_tax;

    if v_product.track_stock then
      v_new_stock :=
        v_product.current_stock
        + v_quantity;

      update public.products
      set
        current_stock =
          v_new_stock,
        purchase_price =
          v_price
      where id = v_product.id;

      insert into public.stock_ledger (
        shop_id,
        branch_id,
        product_id,
        transaction_type,
        reference_type,
        reference_id,
        quantity_in,
        quantity_out,
        balance_after,
        cost_price,
        notes,
        created_by
      )
      values (
        p_shop_id,
        p_branch_id,
        v_product.id,
        'purchase',
        'purchase',
        v_purchase_id,
        v_quantity,
        0,
        v_new_stock,
        v_price,
        'Purchase '
          || v_purchase_number,
        v_user_id
      );
    end if;
  end loop;


  v_total :=
    round(
      v_subtotal
      - v_item_discount_total
      + v_tax_total
      - coalesce(
          p_discount_amount,
          0
        )
      + coalesce(
          p_other_charges,
          0
        ),
      2
    );

  if v_total < 0 then
    raise exception 'Purchase total cannot be negative';
  end if;

  if p_payment_method = 'credit' then
    v_paid := 0;
  else
    if p_payment_method not in (
      'cash',
      'upi',
      'card',
      'bank'
    ) then
      raise exception 'Invalid payment method';
    end if;

    v_paid :=
      round(
        coalesce(
          p_amount_paid,
          0
        ),
        2
      );
  end if;

  if v_paid > v_total then
    raise exception 'Paid amount cannot exceed purchase total';
  end if;

  v_due :=
    v_total - v_paid;

  v_payment_status :=
    case
      when v_due = 0
        then 'paid'
      when v_paid > 0
        then 'partial'
      else 'unpaid'
    end;

  update public.purchases
  set
    subtotal =
      round(v_subtotal, 2),
    discount_amount =
      round(
        coalesce(
          p_discount_amount,
          0
        ),
        2
      ),
    tax_amount =
      round(v_tax_total, 2),
    other_charges =
      round(
        coalesce(
          p_other_charges,
          0
        ),
        2
      ),
    total_amount = v_total,
    paid_amount = v_paid,
    due_amount = v_due,
    payment_status =
      v_payment_status
  where id = v_purchase_id;


  if v_paid > 0 then
    insert into public.supplier_payments (
      shop_id,
      supplier_id,
      purchase_id,
      amount,
      payment_method,
      reference_number,
      payment_date,
      notes,
      created_by
    )
    values (
      p_shop_id,
      p_supplier_id,
      v_purchase_id,
      v_paid,
      p_payment_method,
      p_payment_reference,
      now(),
      'Initial purchase payment',
      v_user_id
    );
  end if;

  return v_purchase_id;
end;
$$;

revoke all
on function public.billnivo_create_purchase(
  uuid,
  uuid,
  uuid,
  text,
  date,
  date,
  numeric,
  numeric,
  text,
  numeric,
  text,
  text,
  jsonb
)
from public;

grant execute
on function public.billnivo_create_purchase(
  uuid,
  uuid,
  uuid,
  text,
  date,
  date,
  numeric,
  numeric,
  text,
  numeric,
  text,
  text,
  jsonb
)
to authenticated;


-- ============================================================
-- UPDATE PURCHASE - atomic item & inventory adjustment
-- ============================================================

create or replace function public.billnivo_update_purchase(
  p_shop_id uuid,
  p_purchase_id uuid,
  p_supplier_id uuid,
  p_supplier_invoice_number text,
  p_purchase_date date,
  p_due_date date,
  p_discount_amount numeric,
  p_other_charges numeric,
  p_notes text,
  p_items jsonb
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_purchase public.purchases%rowtype;
  v_item jsonb;
  v_product public.products%rowtype;

  v_quantity numeric(14,3);
  v_price numeric(14,2);
  v_item_discount numeric(14,2);
  v_tax_rate numeric(6,3);

  v_gross numeric(14,2);
  v_taxable numeric(14,2);
  v_tax numeric(14,2);
  v_line_total numeric(14,2);

  v_subtotal numeric(14,2) := 0;
  v_item_discount_total numeric(14,2) := 0;
  v_tax_total numeric(14,2) := 0;
  v_total numeric(14,2) := 0;
  v_due numeric(14,2) := 0;

  v_delta record;
  v_new_stock numeric(14,3);
begin
  if not public.billnivo_has_shop_role(
    p_shop_id,
    array[
      'owner',
      'admin',
      'manager',
      'inventory'
    ]
  ) then
    raise exception 'permission denied'
      using errcode = '42501';
  end if;

  select *
  into v_purchase
  from public.purchases p
  where p.id = p_purchase_id
    and p.shop_id = p_shop_id
  for update;

  if not found then
    raise exception 'Purchase not found';
  end if;

  if v_purchase.status = 'cancelled' then
    raise exception 'Cancelled purchases cannot be edited';
  end if;

  if not exists (
    select 1
    from public.suppliers s
    where s.id = p_supplier_id
      and s.shop_id = p_shop_id
      and s.is_active
  ) then
    raise exception 'Invalid supplier';
  end if;

  if p_due_date is not null
     and p_due_date < p_purchase_date then
    raise exception 'Due date cannot be before purchase date';
  end if;

  if p_items is null
     or jsonb_typeof(p_items) <> 'array'
     or jsonb_array_length(p_items) = 0 then
    raise exception 'At least one purchase item is required';
  end if;

  if p_supplier_invoice_number is not null
     and btrim(p_supplier_invoice_number) <> ''
     and exists (
       select 1
       from public.purchases p
       where p.shop_id = p_shop_id
         and p.supplier_id = p_supplier_id
         and p.supplier_invoice_number
           = btrim(
             p_supplier_invoice_number
           )
         and p.id <> p_purchase_id
     ) then
    raise exception 'Duplicate supplier invoice';
  end if;


  create temporary table if not exists
    pg_temp.billnivo_new_purchase_items (
      product_id uuid,
      quantity numeric(14,3),
      purchase_price numeric(14,2),
      discount_amount numeric(14,2),
      tax_rate numeric(6,3),
      tax_amount numeric(14,2),
      line_total numeric(14,2)
    )
  on commit drop;

  truncate table
    pg_temp.billnivo_new_purchase_items;


  for v_item in
    select value
    from jsonb_array_elements(
      p_items
    )
  loop
    v_quantity :=
      (v_item->>'quantity')::numeric;

    v_price :=
      (v_item->>'purchase_price')::numeric;

    v_item_discount :=
      coalesce(
        (
          v_item->>'discount_amount'
        )::numeric,
        0
      );

    v_tax_rate :=
      coalesce(
        (
          v_item->>'tax_rate'
        )::numeric,
        0
      );

    if v_quantity <= 0
       or v_price < 0
       or v_item_discount < 0
       or v_tax_rate < 0
       or v_tax_rate > 100 then
      raise exception 'Invalid purchase item';
    end if;

    select *
    into v_product
    from public.products p
    where p.id =
      (v_item->>'product_id')::uuid
      and p.shop_id = p_shop_id
      and p.is_active
    for update;

    if not found then
      raise exception 'Product not found';
    end if;

    v_gross :=
      round(
        v_quantity * v_price,
        2
      );

    if v_item_discount > v_gross then
      raise exception 'Item discount cannot exceed line amount';
    end if;

    v_taxable :=
      v_gross
      - v_item_discount;

    v_tax :=
      round(
        v_taxable
        * v_tax_rate
        / 100,
        2
      );

    v_line_total :=
      round(
        v_taxable + v_tax,
        2
      );

    insert into
      pg_temp.billnivo_new_purchase_items
    values (
      v_product.id,
      v_quantity,
      v_price,
      v_item_discount,
      v_tax_rate,
      v_tax,
      v_line_total
    );

    v_subtotal :=
      v_subtotal + v_gross;

    v_item_discount_total :=
      v_item_discount_total
      + v_item_discount;

    v_tax_total :=
      v_tax_total + v_tax;
  end loop;


  -- Apply only the NET quantity change per product.
  -- This avoids temporarily removing all old stock before re-adding it.
  for v_delta in
    with old_qty as (
      select
        pi.product_id,
        sum(pi.quantity)::numeric
          as quantity
      from public.purchase_items pi
      where pi.purchase_id
        = p_purchase_id
        and pi.shop_id = p_shop_id
      group by pi.product_id
    ),
    new_qty as (
      select
        n.product_id,
        sum(n.quantity)::numeric
          as quantity
      from pg_temp.billnivo_new_purchase_items n
      group by n.product_id
    ),
    all_products as (
      select product_id
      from old_qty

      union

      select product_id
      from new_qty
    )
    select
      a.product_id,
      coalesce(
        n.quantity,
        0
      )
      - coalesce(
          o.quantity,
          0
        ) as delta,
      (
        select max(
          x.purchase_price
        )
        from pg_temp.billnivo_new_purchase_items x
        where x.product_id
          = a.product_id
      ) as new_cost
    from all_products a
    left join old_qty o
      on o.product_id = a.product_id
    left join new_qty n
      on n.product_id = a.product_id
  loop
    select *
    into v_product
    from public.products p
    where p.id =
      v_delta.product_id
      and p.shop_id = p_shop_id
    for update;

    if v_product.track_stock then
      v_new_stock :=
        v_product.current_stock
        + v_delta.delta;

      if v_new_stock < 0 then
        raise exception 'Insufficient stock to edit purchase';
      end if;

      if v_delta.delta <> 0 then
        update public.products
        set
          current_stock =
            v_new_stock,
          purchase_price =
            coalesce(
              v_delta.new_cost,
              purchase_price
            )
        where id = v_product.id;

        insert into public.stock_ledger (
          shop_id,
          branch_id,
          product_id,
          transaction_type,
          reference_type,
          reference_id,
          quantity_in,
          quantity_out,
          balance_after,
          cost_price,
          notes,
          created_by
        )
        values (
          p_shop_id,
          v_purchase.branch_id,
          v_product.id,
          case
            when v_delta.delta > 0
              then 'purchase'
            else 'adjustment_out'
          end,
          'purchase_edit',
          p_purchase_id,
          greatest(
            v_delta.delta,
            0
          ),
          greatest(
            -v_delta.delta,
            0
          ),
          v_new_stock,
          coalesce(
            v_delta.new_cost,
            v_product.purchase_price
          ),
          'Purchase edit '
            || v_purchase.purchase_number,
          auth.uid()
        );
      end if;
    end if;
  end loop;


  delete from public.purchase_items
  where purchase_id = p_purchase_id
    and shop_id = p_shop_id;


  insert into public.purchase_items (
    shop_id,
    purchase_id,
    product_id,
    quantity,
    purchase_price,
    discount_amount,
    tax_rate,
    tax_amount,
    line_total
  )
  select
    p_shop_id,
    p_purchase_id,
    n.product_id,
    n.quantity,
    n.purchase_price,
    n.discount_amount,
    n.tax_rate,
    n.tax_amount,
    n.line_total
  from pg_temp.billnivo_new_purchase_items n;


  v_total :=
    round(
      v_subtotal
      - v_item_discount_total
      + v_tax_total
      - coalesce(
          p_discount_amount,
          0
        )
      + coalesce(
          p_other_charges,
          0
        ),
      2
    );

  if v_total < 0 then
    raise exception 'Purchase total cannot be negative';
  end if;

  if v_purchase.paid_amount > v_total then
    raise exception 'Purchase total cannot be lower than payments already recorded';
  end if;

  v_due :=
    v_total
    - v_purchase.paid_amount;


  update public.purchases
  set
    supplier_id =
      p_supplier_id,
    supplier_invoice_number =
      nullif(
        btrim(
          coalesce(
            p_supplier_invoice_number,
            ''
          )
        ),
        ''
      ),
    purchase_date =
      p_purchase_date,
    due_date =
      p_due_date,
    subtotal =
      round(
        v_subtotal,
        2
      ),
    discount_amount =
      round(
        coalesce(
          p_discount_amount,
          0
        ),
        2
      ),
    tax_amount =
      round(
        v_tax_total,
        2
      ),
    other_charges =
      round(
        coalesce(
          p_other_charges,
          0
        ),
        2
      ),
    total_amount =
      v_total,
    due_amount =
      v_due,
    payment_status =
      case
        when v_due = 0
          then 'paid'
        when paid_amount > 0
          then 'partial'
        else 'unpaid'
      end,
    notes =
      p_notes
  where id = p_purchase_id;
end;
$$;

revoke all
on function public.billnivo_update_purchase(
  uuid,
  uuid,
  uuid,
  text,
  date,
  date,
  numeric,
  numeric,
  text,
  jsonb
)
from public;

grant execute
on function public.billnivo_update_purchase(
  uuid,
  uuid,
  uuid,
  text,
  date,
  date,
  numeric,
  numeric,
  text,
  jsonb
)
to authenticated;


-- ============================================================
-- CANCEL PURCHASE - stock reversal + payable reversal
-- ============================================================

create or replace function public.billnivo_cancel_purchase(
  p_shop_id uuid,
  p_purchase_id uuid
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_purchase public.purchases%rowtype;
  v_item record;
  v_product public.products%rowtype;
  v_new_stock numeric(14,3);
begin
  if not public.billnivo_has_shop_role(
    p_shop_id,
    array[
      'owner',
      'admin',
      'manager'
    ]
  ) then
    raise exception 'permission denied'
      using errcode = '42501';
  end if;

  select *
  into v_purchase
  from public.purchases p
  where p.id = p_purchase_id
    and p.shop_id = p_shop_id
  for update;

  if not found then
    raise exception 'Purchase not found';
  end if;

  if v_purchase.status = 'cancelled' then
    return;
  end if;

  for v_item in
    select
      pi.product_id,
      sum(pi.quantity)::numeric
        as quantity,
      max(pi.purchase_price)::numeric
        as cost_price
    from public.purchase_items pi
    where pi.purchase_id
      = p_purchase_id
      and pi.shop_id = p_shop_id
    group by pi.product_id
  loop
    select *
    into v_product
    from public.products p
    where p.id =
      v_item.product_id
      and p.shop_id = p_shop_id
    for update;

    if v_product.track_stock then
      v_new_stock :=
        v_product.current_stock
        - v_item.quantity;

      if v_new_stock < 0 then
        raise exception 'Insufficient stock to cancel purchase';
      end if;

      update public.products
      set current_stock =
        v_new_stock
      where id = v_product.id;

      insert into public.stock_ledger (
        shop_id,
        branch_id,
        product_id,
        transaction_type,
        reference_type,
        reference_id,
        quantity_in,
        quantity_out,
        balance_after,
        cost_price,
        notes,
        created_by
      )
      values (
        p_shop_id,
        v_purchase.branch_id,
        v_product.id,
        'purchase_return',
        'purchase_cancel',
        p_purchase_id,
        0,
        v_item.quantity,
        v_new_stock,
        v_item.cost_price,
        'Cancelled purchase '
          || v_purchase.purchase_number,
        auth.uid()
      );
    end if;
  end loop;

  update public.purchases
  set
    status = 'cancelled',
    due_amount = 0,
    payment_status =
      case
        when paid_amount > 0
          then 'paid'
        else 'unpaid'
      end
  where id = p_purchase_id;
end;
$$;

revoke all
on function public.billnivo_cancel_purchase(
  uuid,
  uuid
)
from public;

grant execute
on function public.billnivo_cancel_purchase(
  uuid,
  uuid
)
to authenticated;


-- ============================================================
-- RECORD SUPPLIER PAYMENT - atomic payment + purchase balance
-- ============================================================

create or replace function public.billnivo_record_supplier_payment(
  p_shop_id uuid,
  p_purchase_id uuid,
  p_amount numeric,
  p_payment_method text,
  p_reference_number text,
  p_payment_date date,
  p_notes text
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_purchase public.purchases%rowtype;
  v_payment_id uuid;
  v_new_paid numeric(14,2);
  v_new_due numeric(14,2);
begin
  if not public.billnivo_has_shop_role(
    p_shop_id,
    array[
      'owner',
      'admin',
      'manager',
      'accountant'
    ]
  ) then
    raise exception 'permission denied'
      using errcode = '42501';
  end if;

  if p_amount is null
     or p_amount <= 0 then
    raise exception 'Payment amount must be greater than zero';
  end if;

  if p_payment_method not in (
    'cash',
    'upi',
    'card',
    'bank'
  ) then
    raise exception 'Invalid payment method';
  end if;

  select *
  into v_purchase
  from public.purchases p
  where p.id = p_purchase_id
    and p.shop_id = p_shop_id
  for update;

  if not found then
    raise exception 'Purchase not found';
  end if;

  if v_purchase.status = 'cancelled' then
    raise exception 'Cannot record payment against a cancelled purchase';
  end if;

  if p_amount > v_purchase.due_amount then
    raise exception 'Payment greater than balance';
  end if;

  insert into public.supplier_payments (
    shop_id,
    supplier_id,
    purchase_id,
    amount,
    payment_method,
    reference_number,
    payment_date,
    notes,
    created_by
  )
  values (
    p_shop_id,
    v_purchase.supplier_id,
    p_purchase_id,
    round(p_amount, 2),
    p_payment_method,
    nullif(
      btrim(
        coalesce(
          p_reference_number,
          ''
        )
      ),
      ''
    ),
    p_payment_date::timestamptz,
    p_notes,
    auth.uid()
  )
  returning id
  into v_payment_id;

  v_new_paid :=
    round(
      v_purchase.paid_amount
      + p_amount,
      2
    );

  v_new_due :=
    round(
      v_purchase.total_amount
      - v_new_paid,
      2
    );

  update public.purchases
  set
    paid_amount =
      v_new_paid,
    due_amount =
      v_new_due,
    payment_status =
      case
        when v_new_due = 0
          then 'paid'
        when v_new_paid > 0
          then 'partial'
        else 'unpaid'
      end
  where id = p_purchase_id;

  return v_payment_id;
end;
$$;

revoke all
on function public.billnivo_record_supplier_payment(
  uuid,
  uuid,
  numeric,
  text,
  text,
  date,
  text
)
from public;

grant execute
on function public.billnivo_record_supplier_payment(
  uuid,
  uuid,
  numeric,
  text,
  text,
  date,
  text
)
to authenticated;


-- ------------------------------------------------------------
-- Useful search/indexes
-- ------------------------------------------------------------

create index if not exists
  suppliers_shop_name_trgm_idx
on public.suppliers
using gin (
  name gin_trgm_ops
);

create index if not exists
  suppliers_shop_mobile_idx
on public.suppliers(
  shop_id,
  mobile
);

create index if not exists
  purchases_shop_date_idx
on public.purchases(
  shop_id,
  purchase_date desc
);

create index if not exists
  purchases_shop_supplier_idx
on public.purchases(
  shop_id,
  supplier_id
);

create index if not exists
  purchase_items_purchase_idx
on public.purchase_items(
  shop_id,
  purchase_id
);

create index if not exists
  supplier_payments_supplier_idx
on public.supplier_payments(
  shop_id,
  supplier_id,
  payment_date desc
);

create index if not exists
  stock_ledger_reference_idx
on public.stock_ledger(
  shop_id,
  reference_type,
  reference_id
);
```

## 11. Supabase SELECT logic
All reads first resolve the authenticated `shop_users` membership. Supplier and purchase lists use PostgreSQL RPCs for shop-scoped search, filters, sorting and pagination. Detail reads add explicit `shop_id` predicates. Product lookup is server-side and shop-scoped.

## 12. Supabase INSERT logic
Supplier creation validates server-side and inserts only with the resolved shop ID. Purchase creation calls `billnivo_create_purchase`, which inserts the purchase, items, optional supplier payment, updates product stock and writes stock ledger entries in one PostgreSQL transaction.

## 13. Supabase UPDATE logic
Supplier updates are constrained by `shop_id`. Purchase edits call the transactional `billnivo_update_purchase` RPC, which reverses the previous stock effect safely, validates consumed stock, replaces purchase items, recalculates totals and reapplies stock movements atomically.

## 14. DELETE/archive logic
Suppliers with purchase history are archived by setting `is_active=false`; unused suppliers may be deleted. Purchases are never hard-deleted by the UI. `billnivo_cancel_purchase` reverses inventory and updates purchase state while preserving accounting history.

## 15. Search/filter/pagination logic
Search is debounced in client filter controls but executed in PostgreSQL. Supplier search covers name/contact/mobile/email; purchase search covers purchase number, supplier invoice and supplier. Status/supplier/payment filters and sorting are database-side. Pagination uses offset/limit RPC parameters.

## 16. Authentication and shop isolation
`auth.getUser()` resolves the user, then `shop_users` resolves `shop_id`, `branch_id`, role and active state. The browser never sends a trusted tenant ID. Secure RPCs independently verify membership and role.

## 17. RLS policies
Apply the migration if the Supplier/Purchase support migration is not already present. It enables RLS for suppliers, purchases, purchase items, supplier payments, stock ledger and product lookup, and restricts reads/writes by authenticated shop role.

## 18. Run/test
1. Install `decimal.js` and `pdf-lib` if missing.
2. Apply `supabase/migrations/20260811_supplier_purchase_management.sql`.
3. Ensure the two public Supabase environment variables are configured.
4. Start with `npm run dev`.
5. Test `/suppliers`, `/suppliers/add`, `/purchases`, `/purchases/add`.
6. Create a purchase and confirm product `current_stock`, `stock_ledger`, purchase totals and supplier payable all change together.
7. Record a supplier payment and confirm due/payment status updates.
8. Cancel a purchase and confirm stock is reversed safely.

## 19. CRUD testing checklist
- [ ] Unauthenticated users redirect to login.
- [ ] Another shop's suppliers/purchases cannot be read by UUID.
- [ ] Supplier create/edit validates required fields.
- [ ] Supplier search/filter/sort/pagination are database-side.
- [ ] Supplier with history archives instead of destroying history.
- [ ] Purchase requires supplier/date/items.
- [ ] Duplicate supplier invoice is rejected for the same supplier.
- [ ] Product search uses real Supabase products.
- [ ] Quantity, price, discount and GST validation work.
- [ ] Purchase creation updates product stock and stock ledger atomically.
- [ ] Partial/paid/unpaid status is calculated correctly.
- [ ] Supplier payment updates purchase paid/due atomically.
- [ ] Purchase editing safely reverses/reapplies stock.
- [ ] Cancellation preserves history and reverses stock.
- [ ] Purchase PDF downloads.
- [ ] Browser print works.
- [ ] Supplier and purchase CSV exports work.
- [ ] Loading, empty, toast and API error states render.
- [ ] Light/dark and mobile/tablet layouts remain usable.
- [ ] No service-role key is exposed.
- [ ] No mock supplier/purchase/product records are used.

### Schema limitation explicitly preserved
The supplied `suppliers` table has only `is_active`; it does not have a distinct `on_hold` status. This implementation therefore exposes Active/Inactive instead of inventing an unsupported `on_hold` column.
