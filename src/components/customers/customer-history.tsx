import Link from "next/link";
import { FileText, WalletCards } from "lucide-react";
import { CustomerStatusBadge, formatDate, formatMoney } from "@/components/customers/customer-ui";
import type { CustomerInvoice, CustomerLedgerEntry, CustomerPayment } from "@/types/customer";

export function CustomerInvoicesTable({ invoices }: { invoices: CustomerInvoice[] }) {
  if (!invoices.length) return <HistoryEmpty icon={<FileText className="size-5" />} title="No invoices found" text="Invoices created for this customer will appear here." />;
  return (
    <div className="overflow-x-auto"><table className="w-full min-w-[700px] text-left text-[11px]"><thead><tr className="border-b border-slate-200 bg-slate-50/70 text-[10px] uppercase text-slate-400 dark:border-slate-800 dark:bg-slate-950/30"><th className="px-4 py-3 font-medium">Date</th><th className="px-3 py-3 font-medium">Invoice</th><th className="px-3 py-3 font-medium">Total</th><th className="px-3 py-3 font-medium">Paid</th><th className="px-3 py-3 font-medium">Outstanding</th><th className="px-3 py-3 font-medium">Payment</th></tr></thead><tbody>{invoices.map((invoice) => <tr key={invoice.id} className="border-b border-slate-100 dark:border-slate-800/80"><td className="px-4 py-3 text-slate-500">{formatDate(invoice.invoice_date)}</td><td className="px-3 py-3 font-medium">{invoice.invoice_number}</td><td className="px-3 py-3">{formatMoney(invoice.total_amount)}</td><td className="px-3 py-3 text-emerald-600">{formatMoney(invoice.paid_amount)}</td><td className="px-3 py-3 text-rose-600">{formatMoney(invoice.due_amount)}</td><td className="px-3 py-3 capitalize">{invoice.payment_status}</td></tr>)}</tbody></table></div>
  );
}

export function CustomerPaymentsTable({ payments }: { payments: CustomerPayment[] }) {
  if (!payments.length) return <HistoryEmpty icon={<WalletCards className="size-5" />} title="No payments found" text="Customer payments will appear here after they are recorded." />;
  return (
    <div className="overflow-x-auto"><table className="w-full min-w-[760px] text-left text-[11px]"><thead><tr className="border-b border-slate-200 bg-slate-50/70 text-[10px] uppercase text-slate-400 dark:border-slate-800 dark:bg-slate-950/30"><th className="px-4 py-3 font-medium">Date</th><th className="px-3 py-3 font-medium">Payment</th><th className="px-3 py-3 font-medium">Invoice</th><th className="px-3 py-3 font-medium">Method</th><th className="px-3 py-3 font-medium">Reference</th><th className="px-3 py-3 font-medium">Amount</th><th className="px-3 py-3 font-medium">Status</th></tr></thead><tbody>{payments.map((payment) => <tr key={payment.id} className="border-b border-slate-100 dark:border-slate-800/80"><td className="px-4 py-3 text-slate-500">{formatDate(payment.payment_date)}</td><td className="px-3 py-3 font-medium">{payment.payment_number || "Payment"}</td><td className="px-3 py-3">{payment.invoice?.invoice_number ?? "—"}</td><td className="px-3 py-3 capitalize">{payment.payment_method}</td><td className="px-3 py-3 text-slate-500">{payment.reference_number || "—"}</td><td className="px-3 py-3 font-medium text-emerald-600">{formatMoney(payment.amount)}</td><td className="px-3 py-3 capitalize">{payment.status}</td></tr>)}</tbody></table></div>
  );
}

export function CustomerLedgerTable({ entries }: { entries: CustomerLedgerEntry[] }) {
  if (!entries.length) return <HistoryEmpty icon={<FileText className="size-5" />} title="No ledger activity" text="Opening balance, invoices and payments will appear here." />;
  return (
    <div className="overflow-x-auto"><table className="w-full min-w-[720px] text-left text-[11px]"><thead><tr className="border-b border-slate-200 bg-slate-50/70 text-[10px] uppercase text-slate-400 dark:border-slate-800 dark:bg-slate-950/30"><th className="px-4 py-3 font-medium">Date</th><th className="px-3 py-3 font-medium">Transaction</th><th className="px-3 py-3 font-medium">Reference</th><th className="px-3 py-3 text-right font-medium">Debit (₹)</th><th className="px-3 py-3 text-right font-medium">Credit (₹)</th><th className="px-4 py-3 text-right font-medium">Balance (₹)</th></tr></thead><tbody>{entries.map((entry, index) => <tr key={`${entry.source_id ?? "opening"}-${index}`} className="border-b border-slate-100 dark:border-slate-800/80"><td className="px-4 py-3 text-slate-500">{formatDate(entry.entry_date)}</td><td className="px-3 py-3 font-medium">{entry.transaction}</td><td className="px-3 py-3 text-slate-500">{entry.reference || "—"}</td><td className="px-3 py-3 text-right">{Number(entry.debit) ? formatMoney(entry.debit) : "—"}</td><td className="px-3 py-3 text-right text-emerald-600">{Number(entry.credit) ? formatMoney(entry.credit) : "—"}</td><td className="px-4 py-3 text-right font-semibold">{formatMoney(entry.balance)}</td></tr>)}</tbody></table></div>
  );
}

function HistoryEmpty({ icon, title, text }: { icon: React.ReactNode; title: string; text: string }) {
  return <div className="grid min-h-56 place-items-center p-8 text-center"><div><div className="mx-auto grid size-10 place-items-center rounded-full bg-slate-100 text-slate-400 dark:bg-slate-800">{icon}</div><h3 className="mt-3 text-sm font-semibold">{title}</h3><p className="mt-1 text-xs text-slate-500">{text}</p></div></div>;
}
