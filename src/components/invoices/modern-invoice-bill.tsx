import type { ReactNode } from "react";
import { Building2, MapPin, ReceiptText, UserRound } from "lucide-react";
import type { InvoiceDocumentData } from "@/types/invoice-document";
import { money, quantity } from "@/lib/money";

function InfoBox({ title, icon, children }: { title: string; icon?: ReactNode; children: ReactNode }) {
  return <section className="rounded-xl border border-indigo-100 bg-white p-4 dark:border-indigo-500/20 dark:bg-[#0b1d2b]">
    <div className="mb-3 flex items-center gap-2 text-[10px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">{icon}{title}</div>
    {children}
  </section>;
}

export function ModernInvoiceBill({ invoice, compact = false }: { invoice: InvoiceDocumentData; compact?: boolean }) {
  const address = [invoice.shop.address, invoice.shop.city, invoice.shop.state, invoice.shop.country, invoice.shop.postal_code].filter(Boolean).join(", ");
  const discount = Number(invoice.item_discount) + Number(invoice.invoice_discount);
  const dueLabel = Number(invoice.due_amount) > 0 ? "Due" : "Paid";

  return <article className="overflow-hidden rounded-2xl border border-slate-200 bg-white text-slate-900 shadow-sm dark:border-slate-800 dark:bg-[#071925] dark:text-slate-100 print:rounded-none print:border-0 print:bg-white print:text-black print:shadow-none">
    <div className="h-1.5 bg-gradient-to-r from-indigo-600 via-violet-600 to-fuchsia-500 print:bg-black" />
    <div className={compact ? "p-4 sm:p-6" : "p-5 sm:p-8"}>
      <header className="grid gap-6 md:grid-cols-[1fr_300px] md:items-start">
        <div>
          <div className="flex items-center gap-3">
            <div className="grid size-11 place-items-center rounded-xl bg-indigo-600 text-white print:border print:border-black print:bg-white print:text-black"><ReceiptText className="size-6" /></div>
            <div><div className="text-2xl font-black tracking-tight">Billnivo</div><div className="text-[9px] text-slate-400">Smart Billing, Better Business.</div></div>
          </div>
          <div className="mt-5 text-sm font-bold">{invoice.shop.name}</div>
          <div className="mt-1 max-w-xl text-[10px] leading-5 text-slate-500 dark:text-slate-400 print:text-slate-700">{address || "Address not provided"}<br/>{invoice.shop.mobile || ""}{invoice.shop.email ? <><br/>{invoice.shop.email}</> : null}{invoice.shop.gst_number ? <><br/>GSTIN: {invoice.shop.gst_number}</> : null}</div>
        </div>
        <div>
          <div className="text-right text-3xl font-black tracking-wide text-indigo-600 dark:text-violet-300 print:text-black">INVOICE</div>
          <div className="mt-3 overflow-hidden rounded-xl border border-indigo-200 dark:border-indigo-500/30 print:border-black">
            <dl className="grid grid-cols-[95px_1fr] gap-y-0 text-[10px]">
              <dt className="border-b border-indigo-100 px-3 py-2 text-slate-500 dark:border-indigo-500/20">Invoice No</dt><dd className="border-b border-indigo-100 px-3 py-2 font-bold text-indigo-600 dark:border-indigo-500/20 dark:text-violet-300 print:text-black">{invoice.invoice_number}</dd>
              <dt className="border-b border-indigo-100 px-3 py-2 text-slate-500 dark:border-indigo-500/20">Invoice Date</dt><dd className="border-b border-indigo-100 px-3 py-2 font-semibold dark:border-indigo-500/20">{new Date(invoice.invoice_date).toLocaleDateString("en-IN")}</dd>
              <dt className="px-3 py-2 text-slate-500">Payment</dt><dd className="px-3 py-2 font-semibold">{dueLabel}</dd>
            </dl>
            <div className="bg-gradient-to-r from-indigo-600 to-violet-600 px-4 py-3 text-right text-white print:border-t print:border-black print:bg-white print:text-black"><div className="text-[9px] uppercase">Total Amount</div><div className="text-xl font-black">{money(invoice.total_amount)}</div></div>
          </div>
        </div>
      </header>

      <div className="mt-6 grid gap-3 md:grid-cols-3">
        <InfoBox title="Bill To" icon={<UserRound className="size-3.5 text-indigo-500"/>}><div className="text-sm font-bold">{invoice.customer?.name ?? "Walk-in Customer"}</div><div className="mt-1 text-[10px] leading-5 text-slate-500 dark:text-slate-400 print:text-slate-700">{invoice.customer?.address || "Address not provided"}{invoice.customer?.mobile ? <><br/>{invoice.customer.mobile}</> : null}{invoice.customer?.email ? <><br/>{invoice.customer.email}</> : null}{invoice.customer?.gst_number ? <><br/>GSTIN: {invoice.customer.gst_number}</> : null}</div></InfoBox>
        <InfoBox title="Ship To" icon={<MapPin className="size-3.5 text-indigo-500"/>}><div className="text-sm font-bold">{invoice.customer?.name ?? "Walk-in Customer"}</div><div className="mt-1 text-[10px] leading-5 text-slate-500 dark:text-slate-400 print:text-slate-700">{invoice.customer?.address || "Same as billing address"}</div></InfoBox>
        <InfoBox title="Other Details" icon={<Building2 className="size-3.5 text-indigo-500"/>}><dl className="grid grid-cols-[90px_1fr] gap-y-2 text-[10px]"><dt className="text-slate-400">Salesperson</dt><dd className="font-medium">{invoice.cashier?.full_name ?? "—"}</dd><dt className="text-slate-400">Branch</dt><dd className="font-medium">{invoice.branch?.name ?? "Main Branch"}</dd><dt className="text-slate-400">Payment</dt><dd className="font-medium capitalize">{invoice.payment_status}</dd></dl></InfoBox>
      </div>

      <div className="mt-4 overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800 print:overflow-visible print:border-black">
        <table className="w-full min-w-[760px] border-collapse text-left print:min-w-0">
          <thead className="bg-gradient-to-r from-indigo-600 to-violet-600 text-[9px] uppercase text-white print:bg-black"><tr><th className="px-3 py-3">#</th><th className="px-3 py-3">Item & Description</th><th className="px-3 py-3 text-center">Qty</th><th className="px-3 py-3 text-right">Unit Price</th><th className="px-3 py-3 text-right">Discount</th><th className="px-3 py-3 text-right">Tax</th><th className="px-3 py-3 text-right">Amount</th></tr></thead>
          <tbody className="divide-y divide-slate-100 text-[10px] dark:divide-slate-800 print:divide-slate-300">{invoice.items.map((item,index)=><tr key={item.id}><td className="px-3 py-3">{index+1}</td><td className="px-3 py-3"><div className="font-bold">{item.product_name}</div><div className="mt-0.5 text-[9px] text-slate-400">{item.sku || ""}</div></td><td className="px-3 py-3 text-center">{quantity(item.quantity)}</td><td className="px-3 py-3 text-right">{money(item.selling_price)}</td><td className="px-3 py-3 text-right">{money(item.discount_amount)}</td><td className="px-3 py-3 text-right">{item.tax_rate}%</td><td className="px-3 py-3 text-right font-bold">{money(item.line_total)}</td></tr>)}</tbody>
        </table>
      </div>

      <div className="mt-4 grid gap-3 lg:grid-cols-[1fr_1fr_300px]">
        <InfoBox title="Amount in Words"><p className="text-[10px] leading-5 text-slate-500 dark:text-slate-400 print:text-slate-700">Total payable amount: {money(invoice.total_amount)}</p><div className="mt-4 text-[10px] font-bold text-indigo-600 dark:text-violet-300 print:text-black">Thank you for your business!</div></InfoBox>
        <InfoBox title="Terms & Conditions"><ol className="list-decimal space-y-1 pl-4 text-[9px] leading-4 text-slate-500 dark:text-slate-400 print:text-slate-700"><li>Goods once sold will not be taken back unless permitted by shop policy.</li><li>Payment and tax details are based on the recorded invoice.</li><li>Please retain this invoice for your records.</li></ol></InfoBox>
        <section className="rounded-xl border border-indigo-100 bg-slate-50 p-4 dark:border-indigo-500/20 dark:bg-slate-950/40 print:border-black print:bg-white"><div className="space-y-2 text-[10px]"><div className="flex justify-between"><span>Sub Total</span><strong>{money(invoice.subtotal)}</strong></div><div className="flex justify-between"><span>Discount</span><strong>- {money(discount)}</strong></div><div className="flex justify-between"><span>Tax</span><strong>{money(invoice.tax_amount)}</strong></div><div className="flex justify-between"><span>Round Off</span><strong>{money(invoice.round_off)}</strong></div><div className="mt-3 flex justify-between border-t border-slate-300 pt-3 text-sm font-black"><span>Total Amount</span><span className="text-indigo-600 dark:text-violet-300 print:text-black">{money(invoice.total_amount)}</span></div><div className="flex justify-between text-emerald-600 print:text-black"><span>Paid</span><strong>{money(invoice.paid_amount)}</strong></div>{Number(invoice.due_amount)>0&&<div className="flex justify-between text-rose-500 print:text-black"><span>Due</span><strong>{money(invoice.due_amount)}</strong></div>}</div></section>
      </div>

      <footer className="mt-6 grid gap-4 border-t border-slate-200 pt-5 text-[9px] text-slate-500 dark:border-slate-800 dark:text-slate-400 md:grid-cols-3 print:border-slate-400 print:text-slate-700"><div><strong className="block text-slate-800 dark:text-white print:text-black">Contact</strong>{invoice.shop.mobile || "—"}<br/>{invoice.shop.email || "—"}</div><div className="text-center"><strong className="block text-slate-800 dark:text-white print:text-black">Payment Summary</strong>{invoice.payments.length ? invoice.payments.map(p=>`${p.payment_method.toUpperCase()} ${money(p.amount)}`).join(" · ") : "No payment records"}</div><div className="text-right"><strong className="block text-slate-800 dark:text-white print:text-black">Authorised Signature</strong>{invoice.shop.owner_name || invoice.cashier?.full_name || invoice.shop.name}</div></footer>
    </div>
  </article>;
}
