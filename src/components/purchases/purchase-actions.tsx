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
