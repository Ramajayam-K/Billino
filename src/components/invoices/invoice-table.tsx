"use client";

import { MessageCircle, X } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { money } from "@/lib/money";
import type { InvoiceListItem } from "@/types/invoice-delivery";
import {
  EmptyInvoices,
  InvoicePaymentBadge,
  InvoiceStatusBadge,
} from "@/components/invoices/invoice-ui";
import { InvoiceRowActions } from "@/components/invoices/invoice-row-actions";

export function InvoiceTable({ invoices }: { invoices: InvoiceListItem[] }) {
  const [mobileDetail, setMobileDetail] = useState<InvoiceListItem | null>(null);

  if (!invoices.length) return <EmptyInvoices />;

  return (
    <>
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full min-w-[1120px] text-left">
          <thead className="border-y border-slate-200 bg-slate-50/80 text-[10px] uppercase tracking-wide text-slate-400 dark:border-slate-800 dark:bg-slate-950/40">
            <tr>
              {["Invoice", "Date", "Customer", "Total", "Paid", "Due", "Payment", "Status", "Delivery", "Actions"].map((heading, index) => (
                <th key={heading} className={`px-4 py-3 font-semibold ${index >= 3 && index <= 5 ? "text-right" : ""} ${heading === "Actions" ? "text-right" : ""}`}>
                  {heading}
                </th>
              ))}
            </tr>
          </thead>

          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {invoices.map((invoice) => (
              <tr key={invoice.id} className="text-xs transition-colors hover:bg-slate-50/70 dark:hover:bg-slate-800/35">
                <td className="px-4 py-3">
                  <Link href={`/invoices/${invoice.id}`} className="font-semibold text-slate-800 hover:text-indigo-600 dark:text-slate-100 dark:hover:text-violet-300">{invoice.invoice_number}</Link>
                  <div className="mt-0.5 text-[10px] text-slate-400">{invoice.item_count} item{invoice.item_count === 1 ? "" : "s"}</div>
                </td>
                <td className="whitespace-nowrap px-4 py-3 text-slate-500 dark:text-slate-300">{formatInvoiceDate(invoice.invoice_date)}</td>
                <td className="px-4 py-3"><div className="font-medium">{invoice.customer_name ?? "Walk-in Customer"}</div><div className="text-[10px] text-slate-400">{invoice.customer_mobile ?? "No mobile"}</div></td>
                <td className="px-4 py-3 text-right font-semibold">{money(invoice.total_amount)}</td>
                <td className="px-4 py-3 text-right font-medium text-emerald-600 dark:text-emerald-400">{money(invoice.paid_amount)}</td>
                <td className="px-4 py-3 text-right font-medium text-rose-500">{money(invoice.due_amount)}</td>
                <td className="px-4 py-3"><InvoicePaymentBadge status={invoice.payment_status} /></td>
                <td className="px-4 py-3"><InvoiceStatusBadge status={invoice.status} /></td>
                <td className="px-4 py-3"><div className="flex items-center gap-1 text-[10px] text-slate-400"><MessageCircle className="size-3" />{invoice.delivery_count}{invoice.last_delivery_status ? ` · ${invoice.last_delivery_status}` : ""}</div></td>
                <td className="px-4 py-3"><InvoiceRowActions invoiceId={invoice.id} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="divide-y divide-slate-200 md:hidden dark:divide-slate-800">
        {invoices.map((invoice) => (
          <button
            key={invoice.id}
            type="button"
            onClick={() => setMobileDetail(invoice)}
            className="block w-full px-3 py-3 text-left transition hover:bg-slate-50 dark:hover:bg-slate-800/40"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="truncate text-[11px] font-semibold text-slate-900 dark:text-white">{invoice.invoice_number}</p>
                <p className="mt-1 truncate text-[10px] text-slate-500 dark:text-slate-400">{invoice.customer_name ?? "Walk-in Customer"}</p>
                <p className="mt-1 text-[9px] text-slate-400">{formatInvoiceDate(invoice.invoice_date)}</p>
              </div>
              <div className="shrink-0 text-right">
                <p className="text-[11px] font-semibold">{money(invoice.total_amount)}</p>
                <div className="mt-1"><InvoicePaymentBadge status={invoice.payment_status} /></div>
              </div>
            </div>
            <div className="mt-2 flex items-center justify-between gap-2">
              <InvoiceStatusBadge status={invoice.status} />
              <span className="text-[9px] font-medium text-indigo-600 dark:text-violet-300">Tap for full details</span>
            </div>
          </button>
        ))}
      </div>

      {mobileDetail ? (
        <div className="fixed inset-0 z-[130] md:hidden">
          <button type="button" className="absolute inset-0 bg-slate-950/55 backdrop-blur-[2px]" onClick={() => setMobileDetail(null)} aria-label="Close invoice details" />
          <section className="absolute inset-x-0 bottom-0 max-h-[82vh] overflow-y-auto rounded-t-2xl border border-slate-200 bg-white p-4 text-slate-900 shadow-2xl dark:border-slate-700 dark:bg-[#0d2030] dark:text-slate-100">
            <div className="mx-auto mb-3 h-1.5 w-12 rounded-full bg-slate-200 dark:bg-slate-700" />
            <div className="flex items-start gap-3">
              <div className="min-w-0 flex-1"><h2 className="truncate text-sm font-bold">{mobileDetail.invoice_number}</h2><p className="mt-1 text-[10px] text-slate-500 dark:text-slate-400">{formatInvoiceDate(mobileDetail.invoice_date)}</p></div>
              <button type="button" onClick={() => setMobileDetail(null)} className="grid size-8 place-items-center rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"><X className="size-4" /></button>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-2 text-[10px]">
              <Detail label="Customer" value={mobileDetail.customer_name ?? "Walk-in Customer"} />
              <Detail label="Mobile" value={mobileDetail.customer_mobile ?? "—"} />
              <Detail label="Total" value={money(mobileDetail.total_amount)} />
              <Detail label="Paid" value={money(mobileDetail.paid_amount)} />
              <Detail label="Due" value={money(mobileDetail.due_amount)} />
              <Detail label="Items" value={String(mobileDetail.item_count)} />
              <Detail label="Payment" value={mobileDetail.payment_status} />
              <Detail label="Status" value={mobileDetail.status} />
              <Detail label="Delivery" value={`${mobileDetail.delivery_count}${mobileDetail.last_delivery_status ? ` · ${mobileDetail.last_delivery_status}` : ""}`} className="col-span-2" />
            </div>

            <div className="mt-4 flex items-center justify-between gap-2 border-t border-slate-200 pt-4 dark:border-slate-800">
              <Link href={`/invoices/${mobileDetail.id}`} className="inline-flex h-10 flex-1 items-center justify-center rounded-lg bg-gradient-to-r from-indigo-600 to-violet-600 px-4 text-[10px] font-semibold text-white">View invoice</Link>
              <InvoiceRowActions invoiceId={mobileDetail.id} />
            </div>
          </section>
        </div>
      ) : null}
    </>
  );
}

function formatInvoiceDate(value: string) {
  return new Date(value).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" });
}

function Detail({ label, value, className = "" }: { label: string; value: string; className?: string }) {
  return (
    <div className={`rounded-lg border border-slate-200 bg-slate-50 p-2.5 dark:border-slate-700 dark:bg-slate-950/50 ${className}`}>
      <p className="text-[8px] uppercase tracking-wide text-slate-400">{label}</p>
      <p className="mt-1 break-words font-semibold capitalize text-slate-800 dark:text-slate-100">{value}</p>
    </div>
  );
}
