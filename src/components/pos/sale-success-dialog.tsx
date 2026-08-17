"use client";

import { Check, Download, Mail, MessageCircle, Printer, ShoppingCart, X } from "lucide-react";
import { useState, useTransition } from "react";
import { prepareEmailInvoiceAction, prepareWhatsAppInvoiceAction } from "@/services/pos/mutations";
import type { CompletedSale } from "@/types/pos";
import { formatMoney } from "@/components/pos/pos-utils";

export function SaleSuccessDialog({ sale, onNewSale }: { sale: CompletedSale; onNewSale: () => void }) {
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const whatsapp = () => startTransition(async () => {
    setError(null); setMessage(null);
    const result = await prepareWhatsAppInvoiceAction(sale.invoice_id);
    if (!result.ok || !result.data) { setError(result.error ?? "Unable to prepare WhatsApp invoice."); return; }
    window.open(result.data.url, "_blank", "noopener,noreferrer");
  });

  const email = () => startTransition(async () => {
    setError(null); setMessage(null);
    const result = await prepareEmailInvoiceAction(sale.invoice_id);
    if (!result.ok || !result.data) { setError(result.error ?? "Unable to prepare invoice email."); return; }
    if (result.data.sent) { setMessage("Invoice email sent successfully."); return; }
    if (result.data.url) { setMessage("Email provider is not configured. Opening your email app with the invoice link and PDF link."); window.location.href = result.data.url; }
  });

  return <div className="fixed inset-0 z-[100] grid place-items-center bg-slate-950/60 p-3 backdrop-blur-[2px]"><div className="relative w-full max-w-lg overflow-hidden rounded-2xl border border-slate-200 bg-white p-5 text-center shadow-2xl dark:border-slate-700 dark:bg-[#0b1e2b] sm:p-6"><button type="button" onClick={onNewSale} className="absolute right-3 top-3 grid size-8 place-items-center rounded-md hover:bg-slate-100 dark:hover:bg-slate-800"><X className="size-4" /></button><div className="mx-auto grid size-16 place-items-center rounded-full bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-300"><Check className="size-8" /></div><h2 className="mt-4 text-lg font-bold">Payment Successful</h2><p className="mt-1 text-xs text-slate-400">Invoice {sale.invoice_number} is ready to print, download or send.</p><div className="mt-5 rounded-xl border border-slate-200 text-left dark:border-slate-700"><div className="flex justify-between border-b border-slate-100 p-3 text-[10px] dark:border-slate-800"><span className="text-slate-400">Invoice Number</span><span className="font-semibold">{sale.invoice_number}</span></div><div className="flex justify-between border-b border-slate-100 p-3 text-[10px] dark:border-slate-800"><span className="text-slate-400">Total Amount</span><span className="font-semibold">{formatMoney(sale.grand_total)}</span></div><div className="flex justify-between p-3 text-[10px]"><span className="text-slate-400">Paid At</span><span className="font-semibold">{new Date(sale.created_at).toLocaleString("en-IN")}</span></div></div>{error && <div className="mt-3 rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-600 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">{error}</div>}{message && <div className="mt-3 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300">{message}</div>}<div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3"><a href={`/sales/pos/invoice/${sale.invoice_id}/print`} target="_blank" className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-indigo-200 text-xs font-semibold text-indigo-600 dark:border-indigo-800 dark:text-indigo-300"><Printer className="size-4" /> Print</a><button type="button" disabled={isPending || !sale.customer_mobile} onClick={whatsapp} className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-emerald-200 text-xs font-semibold text-emerald-600 disabled:opacity-40 dark:border-emerald-800 dark:text-emerald-300"><MessageCircle className="size-4" /> WhatsApp</button><button type="button" disabled={isPending} onClick={email} className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-sky-200 text-xs font-semibold text-sky-600 disabled:opacity-40 dark:border-sky-800 dark:text-sky-300"><Mail className="size-4" /> Email</button><a href={`/sales/pos/invoice/${sale.invoice_id}/pdf`} className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-rose-200 text-xs font-semibold text-rose-600 dark:border-rose-800 dark:text-rose-300"><Download className="size-4" /> PDF</a><button type="button" onClick={onNewSale} className="col-span-1 inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-indigo-200 text-xs font-semibold text-indigo-600 dark:border-indigo-800 dark:text-indigo-300 sm:col-span-2"><ShoppingCart className="size-4" /> New Sale</button></div><p className="mt-4 text-[9px] leading-4 text-slate-400">WhatsApp and Email use the same secure modern invoice view and the same A4 PDF design. Email is sent directly when RESEND_API_KEY and INVOICE_EMAIL_FROM are configured; otherwise Billnivo opens a pre-filled email draft.</p></div></div>;
}
