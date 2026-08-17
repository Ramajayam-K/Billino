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
