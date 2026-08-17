"use client";

import { Building2, CreditCard, IndianRupee, Landmark, Plus, Trash2, WalletCards, X } from "lucide-react";
import { useMemo, useState, useTransition } from "react";
import { calculateCart, formatMoney, minorToMoney, toMinor } from "@/components/pos/pos-utils";
import { completeSaleAction } from "@/services/pos/mutations";
import type { CompletedSale, PosCartItem, PosCustomer, PosPaymentInput, PosPaymentMethod } from "@/types/pos";
import { cn } from "@/lib/utils";

const methods: Array<{ id: PosPaymentMethod; label: string; icon: typeof IndianRupee }> = [
  { id: "cash", label: "Cash", icon: IndianRupee },
  { id: "upi", label: "UPI", icon: WalletCards },
  { id: "card", label: "Card", icon: CreditCard },
  { id: "bank", label: "Bank", icon: Landmark },
  { id: "credit", label: "Credit", icon: Building2 },
];

export function PaymentDialog({
  customer,
  items,
  invoiceDiscount,
  notes,
  heldInvoiceId,
  onClose,
  onSuccess,
}: {
  customer: PosCustomer | null;
  items: PosCartItem[];
  invoiceDiscount: string;
  notes: string;
  heldInvoiceId: string | null;
  onClose: () => void;
  onSuccess: (sale: CompletedSale) => void;
}) {
  const totals = calculateCart(items, invoiceDiscount);
  const [split, setSplit] = useState(false);
  const [payments, setPayments] = useState<PosPaymentInput[]>([{ method: "cash", amount: minorToMoney(totals.grandTotal) }]);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const tenderedMinor = useMemo(() => payments.filter((item) => item.method !== "credit").reduce((sum, item) => sum + toMinor(item.amount), 0), [payments]);
  const creditMinor = useMemo(() => payments.filter((item) => item.method === "credit").reduce((sum, item) => sum + toMinor(item.amount), 0), [payments]);
  const allocatedMinor = tenderedMinor + creditMinor;
  const balanceMinor = Math.max(0, tenderedMinor - totals.grandTotal);
  const incompleteMinor = Math.max(0, totals.grandTotal - allocatedMinor);

  const chooseSingle = (method: PosPaymentMethod) => {
    setSplit(false);
    setPayments([{ method, amount: minorToMoney(totals.grandTotal) }]);
  };

  const updatePayment = (index: number, patch: Partial<PosPaymentInput>) => setPayments((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, ...patch } : item));

  const submit = () => {
    setError(null);
    if (incompleteMinor > 0) {
      setError(`Payment is incomplete by ${formatMoney(minorToMoney(incompleteMinor))}.`);
      return;
    }
    if (payments.some((payment) => payment.method === "credit") && !customer) {
      setError("Credit sales require a selected customer.");
      return;
    }

    startTransition(async () => {
      const result = await completeSaleAction({
        customerId: customer?.id ?? null,
        items: items.map((item) => ({ productId: item.productId, quantity: item.quantity, unitPrice: item.unitPrice, discountPercent: item.discountPercent })),
        invoiceDiscount,
        payments,
        notes,
        heldInvoiceId,
      });
      if (!result.ok || !result.data) {
        setError(result.error ?? "Payment failed. Please try again.");
        return;
      }
      onSuccess(result.data);
    });
  };

  return (
    <div className="fixed inset-0 z-[90] grid place-items-center bg-slate-950/50 p-4" role="dialog" aria-modal="true">
      <div className="w-full max-w-xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-[#0b1e2b]">
        <div className="flex h-12 items-center justify-between border-b border-slate-200 px-4 dark:border-slate-800"><h2 className="text-sm font-semibold">Collect Payment</h2><button type="button" onClick={onClose} disabled={isPending} className="grid size-8 place-items-center rounded-md hover:bg-slate-100 disabled:opacity-50 dark:hover:bg-slate-800"><X className="size-4" /></button></div>
        <div className="p-4">
          <div className="grid grid-cols-3 gap-2">
            <div className="rounded-xl border border-slate-200 p-3 dark:border-slate-700"><p className="text-[9px] text-slate-400">Total Amount</p><p className="mt-1 text-sm font-bold">{formatMoney(minorToMoney(totals.grandTotal))}</p></div>
            <div className="rounded-xl border border-slate-200 p-3 dark:border-slate-700"><p className="text-[9px] text-slate-400">Amount Received</p><p className="mt-1 text-sm font-bold text-emerald-600">{formatMoney(minorToMoney(tenderedMinor))}</p></div>
            <div className="rounded-xl border border-slate-200 p-3 dark:border-slate-700"><p className="text-[9px] text-slate-400">Balance to Return</p><p className="mt-1 text-sm font-bold text-emerald-600">{formatMoney(minorToMoney(balanceMinor))}</p></div>
          </div>

          <p className="mt-4 text-[10px] font-semibold text-slate-600 dark:text-slate-300">Payment Method</p>
          <div className="mt-2 grid grid-cols-5 gap-2">
            {methods.map((method) => { const Icon = method.icon; const active = !split && payments[0]?.method === method.id; return <button key={method.id} type="button" onClick={() => chooseSingle(method.id)} className={cn("flex h-10 items-center justify-center gap-1.5 rounded-lg border text-[10px] font-medium", active ? "border-indigo-500 bg-indigo-50 text-indigo-600 dark:bg-indigo-500/10 dark:text-indigo-300" : "border-slate-200 dark:border-slate-700")}><Icon className="size-3.5" />{method.label}</button>; })}
          </div>

          <div className="mt-4 flex items-center justify-between"><span className="text-[10px] font-semibold">Split Payment</span><button type="button" onClick={() => { setSplit((value) => !value); if (!split && payments.length === 1) setPayments([{ ...payments[0], amount: minorToMoney(Math.floor(totals.grandTotal / 2)) }, { method: "upi", amount: minorToMoney(totals.grandTotal - Math.floor(totals.grandTotal / 2)) }]); }} className={cn("relative h-6 w-11 rounded-full transition", split ? "bg-indigo-600" : "bg-slate-300 dark:bg-slate-700")}><span className={cn("absolute top-1 size-4 rounded-full bg-white transition", split ? "left-6" : "left-1")} /></button></div>

          {split && (
            <div className="mt-3 space-y-2">
              {payments.map((payment, index) => (
                <div key={`${payment.method}-${index}`} className="grid grid-cols-[1fr_1fr_auto] gap-2 rounded-lg border border-slate-200 p-2 dark:border-slate-700">
                  <select value={payment.method} onChange={(event) => updatePayment(index, { method: event.target.value as PosPaymentMethod })} className="h-9 rounded-md border border-slate-200 bg-white px-2 text-xs text-slate-700 outline-none transition hover:border-slate-300 focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:border-slate-600"><option value="cash">Cash</option><option value="upi">UPI</option><option value="card">Card</option><option value="bank">Bank</option><option value="credit">Credit</option></select>
                  <div className="relative"><span className="absolute left-2 top-1/2 -translate-y-1/2 text-xs text-slate-400">₹</span><input value={payment.amount} onChange={(event) => updatePayment(index, { amount: event.target.value.replace(/[^\d.]/g, "") })} className="h-9 w-full rounded-md border border-slate-200 bg-transparent pl-6 pr-2 text-xs outline-none dark:border-slate-700" /></div>
                  <button type="button" disabled={payments.length === 1} onClick={() => setPayments((current) => current.filter((_, itemIndex) => itemIndex !== index))} className="grid size-9 place-items-center rounded-md text-rose-500 disabled:opacity-30"><Trash2 className="size-4" /></button>
                </div>
              ))}
              <button type="button" onClick={() => setPayments((current) => [...current, { method: "cash", amount: "0.00" }])} className="inline-flex h-8 items-center gap-1.5 rounded-md border border-indigo-200 px-3 text-[10px] font-medium text-indigo-600 dark:border-indigo-800 dark:text-indigo-300"><Plus className="size-3" /> Add Another Payment</button>
            </div>
          )}

          {!split && (
            <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2"><div><label className="mb-1 block text-[9px] text-slate-400">Amount</label><input value={payments[0]?.amount ?? ""} onChange={(event) => updatePayment(0, { amount: event.target.value.replace(/[^\d.]/g, "") })} className="h-9 w-full rounded-md border border-slate-200 bg-transparent px-3 text-xs outline-none dark:border-slate-700" /></div>{payments[0]?.method !== "cash" && payments[0]?.method !== "credit" && <div><label className="mb-1 block text-[9px] text-slate-400">Reference / UTR</label><input value={payments[0]?.referenceNumber ?? ""} onChange={(event) => updatePayment(0, { referenceNumber: event.target.value })} className="h-9 w-full rounded-md border border-slate-200 bg-transparent px-3 text-xs outline-none dark:border-slate-700" /></div>}</div>
          )}

          {creditMinor > 0 && customer && <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-[10px] text-amber-700 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300">{formatMoney(minorToMoney(creditMinor))} will remain outstanding for {customer.name}.</div>}
          {error && <div className="mt-3 rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-600 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">{error}</div>}

          <div className="mt-5 flex gap-2"><button type="button" onClick={onClose} disabled={isPending} className="h-10 flex-1 rounded-lg border border-slate-200 text-xs font-medium dark:border-slate-700">Cancel</button><button type="button" onClick={submit} disabled={isPending} className="h-10 flex-[1.4] rounded-lg bg-gradient-to-r from-indigo-600 to-violet-600 text-xs font-semibold text-white disabled:opacity-50">{isPending ? "Processing Sale..." : "Complete Sale"}</button></div>
        </div>
      </div>
    </div>
  );
}
