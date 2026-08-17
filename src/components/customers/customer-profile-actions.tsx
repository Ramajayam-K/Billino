"use client";

import { Archive, FilePlus2, MessageCircle, Pencil, RotateCcw, WalletCards } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/primitives";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { useBillnivo } from "@/providers/billnivo-provider";
import { archiveCustomerAction, restoreCustomerAction } from "@/services/customers/mutations";

export function CustomerProfileActions({ customerId, customerName, mobile, active }: { customerId: string; customerName: string; mobile: string | null; active: boolean }) {
  const router = useRouter();
  const { addToast } = useBillnivo();
  const [confirm, setConfirm] = useState(false);
  const [pending, startTransition] = useTransition();
  const whatsapp = mobile ? `https://wa.me/${mobile.replace(/\D/g, "")}` : null;

  function archiveOrRestore() {
    startTransition(async () => {
      const result = active ? await archiveCustomerAction(customerId) : await restoreCustomerAction(customerId);
      if (!result.ok) { addToast(result.message, "error"); return; }
      addToast(result.message, "success");
      setConfirm(false);
      router.refresh();
    });
  }

  return (
    <>
      <div className="flex flex-wrap gap-2">
        <a href={`/sales/pos?customerId=${customerId}`} className="inline-flex h-8 items-center gap-1.5 rounded-md bg-gradient-to-r from-indigo-600 to-violet-600 px-3 text-[10px] font-medium text-white"><FilePlus2 className="size-3.5" />New Invoice</a>
        <a href={`/customers/${customerId}?receive=1`} className="inline-flex h-8 items-center gap-1.5 rounded-md bg-emerald-600 px-3 text-[10px] font-medium text-white hover:bg-emerald-700"><WalletCards className="size-3.5" />Receive Payment</a>
        {whatsapp ? <a href={whatsapp} target="_blank" rel="noreferrer" className="inline-flex h-8 items-center gap-1.5 rounded-md bg-green-600 px-3 text-[10px] font-medium text-white hover:bg-green-700"><MessageCircle className="size-3.5" />WhatsApp</a> : <Button size="sm" variant="secondary" disabled><MessageCircle className="size-3.5" />WhatsApp</Button>}
        <a href={`/customers/${customerId}?edit=1`} className="inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 text-[10px] font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"><Pencil className="size-3.5" />Edit Customer</a>
        <Button size="sm" variant={active ? "danger" : "secondary"} onClick={() => active ? setConfirm(true) : archiveOrRestore()} loading={!active && pending}>{active ? <Archive className="size-3.5" /> : <RotateCcw className="size-3.5" />}{active ? "Archive" : "Restore"}</Button>
      </div>
      <ConfirmDialog open={confirm} title="Archive this customer?" description={`Existing invoices and payment history for ${customerName} will be preserved. The customer will no longer appear as active.`} confirmLabel="Archive Customer" loading={pending} onClose={() => setConfirm(false)} onConfirm={archiveOrRestore} />
    </>
  );
}
