"use client";

import { CalendarDays, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { Button, Field, Input, Select, Textarea } from "@/components/ui/primitives";
import { formatMoney } from "@/components/customers/customer-ui";
import { useBillnivo } from "@/providers/billnivo-provider";
import { receiveCustomerPaymentAction } from "@/services/customers/mutations";
import type { CustomerInvoice, ReceivePaymentValues } from "@/types/customer";

export function ReceivePaymentDrawer({ open, customerId, outstanding, invoices }: { open: boolean; customerId: string; outstanding: string; invoices: CustomerInvoice[] }) {
  const router = useRouter();
  const { addToast } = useBillnivo();
  const dueInvoices = useMemo(() => invoices.filter((invoice) => invoice.status !== "cancelled" && Number(invoice.due_amount) > 0), [invoices]);
  const [values, setValues] = useState<ReceivePaymentValues>({ customerId, invoiceId: "", amount: "", paymentDate: new Date().toISOString().slice(0, 10), paymentMethod: "upi", referenceNumber: "", notes: "" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState("");
  const [pending, startTransition] = useTransition();
  if (!open) return null;

  const close = () => router.push(`/customers/${customerId}`);
  const set = (key: keyof ReceivePaymentValues, value: string) => { setValues((current) => ({ ...current, [key]: value })); setErrors((current) => ({ ...current, [key]: "" })); };

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError("");
    startTransition(async () => {
      const result = await receiveCustomerPaymentAction(values);
      if (!result.ok) { setFormError(result.message); setErrors((result.fieldErrors ?? {}) as Record<string, string>); return; }
      addToast(result.message, "success");
      close();
      router.refresh();
    });
  }

  return (
    <div className="fixed inset-0 z-[75] bg-slate-950/35 backdrop-blur-[1px]">
      <aside className="ml-auto flex h-full w-full max-w-[430px] flex-col border-l border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-[#0b1c29]">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800"><div><h2 className="text-sm font-semibold">Receive Payment</h2><p className="mt-0.5 text-[10px] text-slate-400">Outstanding {formatMoney(outstanding)}</p></div><button onClick={close} className="grid size-8 place-items-center rounded-md hover:bg-slate-100 dark:hover:bg-slate-800"><X className="size-4" /></button></div>
        <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
          <div className="flex-1 space-y-4 overflow-y-auto p-5">
            {formError && <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">{formError}</div>}
            <Field label="Apply to Invoice" hint="Leave as customer balance payment to reduce the oldest outstanding balance."><Select value={values.invoiceId} onChange={(e) => { set("invoiceId", e.target.value); const invoice = dueInvoices.find((item) => item.id === e.target.value); if (invoice) set("amount", invoice.due_amount); }}><option value="">Customer balance / unallocated</option>{dueInvoices.map((invoice) => <option key={invoice.id} value={invoice.id}>{invoice.invoice_number} — due {formatMoney(invoice.due_amount)}</option>)}</Select></Field>
            <Field label="Amount (₹)" required error={errors.amount}><Input inputMode="decimal" value={values.amount} onChange={(e) => set("amount", e.target.value)} placeholder="0.00" /></Field>
            <Field label="Payment Date" required error={errors.paymentDate}><div className="relative"><Input type="date" value={values.paymentDate} onChange={(e) => set("paymentDate", e.target.value)} /><CalendarDays className="pointer-events-none absolute right-3 top-1/2 size-3.5 -translate-y-1/2 text-slate-400" /></div></Field>
            <Field label="Payment Method" required error={errors.paymentMethod}><Select value={values.paymentMethod} onChange={(e) => set("paymentMethod", e.target.value)}><option value="cash">Cash</option><option value="upi">UPI</option><option value="card">Card</option><option value="bank">Bank</option><option value="wallet">Wallet</option><option value="credit">Credit Adjustment</option></Select></Field>
            <Field label="Reference / UTR No." error={errors.referenceNumber}><Input value={values.referenceNumber} onChange={(e) => set("referenceNumber", e.target.value)} placeholder="Optional reference" /></Field>
            <Field label="Notes" error={errors.notes}><Textarea value={values.notes} onChange={(e) => set("notes", e.target.value)} placeholder="Payment notes" /></Field>
          </div>
          <div className="grid grid-cols-2 gap-2 border-t border-slate-200 p-4 dark:border-slate-800"><Button type="button" variant="secondary" onClick={close} disabled={pending}>Cancel</Button><Button type="submit" loading={pending}>Record Payment</Button></div>
        </form>
      </aside>
    </div>
  );
}
