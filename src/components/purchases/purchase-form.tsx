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
