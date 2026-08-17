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
