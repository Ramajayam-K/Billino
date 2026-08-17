# Billnivo — Modern Invoice Print / PDF / WhatsApp / Email / POS Fix

## FILES TO CREATE / UPDATE

- NEW FILE: `src/types/invoice-document.ts`
- NEW FILE: `src/components/invoices/modern-invoice-bill.tsx`
- UPDATE FILE: `src/components/invoices/invoice-preview.tsx`
- UPDATE FILE: `src/lib/invoices/pdf.ts`
- UPDATE FILE: `src/app/invoices/[id]/print/page.tsx`
- UPDATE FILE: `src/app/invoices/[id]/pdf/route.ts`
- UPDATE FILE: `src/app/invoice-share/[id]/page.tsx`
- UPDATE FILE: `src/app/invoice-share/[id]/pdf/route.ts`
- UPDATE FILE: `src/services/invoices/mutations.ts`
- UPDATE FILE: `src/components/invoices/invoice-actions.tsx`
- UPDATE FILE: `src/app/sales/pos/invoice/[id]/print/page.tsx`
- UPDATE FILE: `src/app/sales/pos/invoice/[id]/pdf/route.ts`
- UPDATE FILE: `src/services/pos/mutations.ts`
- UPDATE FILE: `src/components/pos/sale-success-dialog.tsx`
- NEW FILE: `supabase/migrations/20260817_invoice_delivery_channel_ui_fix.sql`

## What this patch fixes

1. Uses the uploaded modern invoice design as the common invoice document style for:
   - Invoice detail preview
   - Print view
   - Download PDF
   - Secure shared invoice used by WhatsApp
   - Secure shared invoice used by Email
   - POS payment-success Print/PDF/WhatsApp/Email actions
2. Adds the missing **Email** action after a successful POS payment.
3. WhatsApp now shares the secure modern invoice page and the same modern PDF.
4. Email now supports real provider delivery when `RESEND_API_KEY` + `INVOICE_EMAIL_FROM` are configured. If they are not configured, it safely opens a pre-filled email draft instead of pretending the email was sent.
5. Adds a secure Supabase RPC for preparing Invoice/WhatsApp/Email delivery records so old role-only RLS does not cause `Unable to prepare invoice email.`
6. Keeps shop isolation and allows delivery only for Owner/Admin or users with Invoice view access / POS create access.

## Required environment for direct Email delivery

Optional. Without these values Billnivo opens the user's mail application with a prepared message.

```env
RESEND_API_KEY=your_resend_api_key
INVOICE_EMAIL_FROM=Billing <billing@yourverifieddomain.com>
NEXT_PUBLIC_APP_URL=http://localhost:3000
```

`NEXT_PUBLIC_APP_URL` is required for secure Invoice share/PDF links. In production set it to the real application URL.

## Database change

Run this migration before testing Email/WhatsApp from the updated POS or Invoice module:

```text
supabase/migrations/20260817_invoice_delivery_channel_ui_fix.sql
```


==================================================
NEW FILE: src/types/invoice-document.ts
==================================================

File: src/types/invoice-document.ts

```ts
export interface InvoiceDocumentData {
  id: string;
  invoice_number: string;
  invoice_date: string;
  subtotal: string | number;
  item_discount: string | number;
  invoice_discount: string | number;
  tax_amount: string | number;
  round_off: string | number;
  total_amount: string | number;
  paid_amount: string | number;
  due_amount: string | number;
  payment_status: string;
  notes?: string | null;
  shop: {
    name: string;
    owner_name?: string | null;
    mobile: string | null;
    email: string | null;
    gst_number: string | null;
    address: string | null;
    city: string | null;
    state: string | null;
    country?: string | null;
    postal_code: string | null;
  };
  branch?: { name: string } | null;
  customer: {
    name: string;
    mobile: string | null;
    email: string | null;
    gst_number: string | null;
    address: string | null;
  } | null;
  cashier?: { full_name: string } | null;
  items: Array<{
    id: string;
    product_name: string;
    sku: string | null;
    quantity: string | number;
    selling_price: string | number;
    discount_amount: string | number;
    tax_rate: string | number;
    tax_amount: string | number;
    line_total: string | number;
  }>;
  payments: Array<{
    id: string;
    payment_method: string;
    amount: string | number;
    reference_number: string | null;
  }>;
}
```

==================================================
NEW FILE: src/components/invoices/modern-invoice-bill.tsx
==================================================

File: src/components/invoices/modern-invoice-bill.tsx

```tsx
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
```

==================================================
UPDATE FILE: src/components/invoices/invoice-preview.tsx
==================================================

File: src/components/invoices/invoice-preview.tsx

```tsx
import { ModernInvoiceBill } from "@/components/invoices/modern-invoice-bill";
import type { InvoiceDetail } from "@/types/invoice-delivery";

export function InvoicePreview({ invoice }: { invoice: InvoiceDetail }) {
  return <ModernInvoiceBill invoice={invoice} />;
}
```

==================================================
UPDATE FILE: src/lib/invoices/pdf.ts
==================================================

File: src/lib/invoices/pdf.ts

```ts
import "server-only";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import type { PrintFormat } from "@/types/invoice-delivery";
import type { InvoiceDocumentData } from "@/types/invoice-document";

const pageSize: Record<PrintFormat, [number, number]> = {
  a4: [595.28, 841.89],
  a5: [419.53, 595.28],
  "80mm": [226.77, 700],
  "58mm": [164.41, 700],
};

const violet = rgb(0.31, 0.18, 0.95);
const violet2 = rgb(0.49, 0.13, 0.95);
const ink = rgb(0.06, 0.08, 0.16);
const muted = rgb(0.38, 0.43, 0.52);
const line = rgb(0.86, 0.88, 0.93);
const white = rgb(1, 1, 1);

function num(value: unknown) {
  const n = Number(value ?? 0);
  return Number.isFinite(n) ? n : 0;
}

function amount(value: unknown) {
  return `INR ${num(value).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function text(value: unknown) {
  return String(value ?? "").replace(/[^\x20-\x7E]/g, " ");
}

function clip(value: unknown, max = 36) {
  const s = text(value);
  return s.length > max ? `${s.slice(0, Math.max(1, max - 3))}...` : s;
}

export async function createInvoicePdf(invoice: InvoiceDocumentData, format: PrintFormat = "a4") {
  const [width, height] = pageSize[format];
  const thermal = format === "80mm" || format === "58mm";
  const pdf = await PDFDocument.create();
  let page = pdf.addPage([width, height]);
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const margin = thermal ? 12 : 28;
  const usable = width - margin * 2;
  let y = height - margin;

  const draw = (value: string, x: number, yy: number, size = 8, font = regular, color = ink) => {
    page.drawText(text(value), { x, y: yy, size, font, color, maxWidth: Math.max(10, width - x - margin) });
  };
  const right = (value: string, xRight: number, yy: number, size = 8, font = regular, color = ink) => {
    const w = font.widthOfTextAtSize(text(value), size);
    draw(value, xRight - w, yy, size, font, color);
  };
  const box = (x: number, yy: number, w: number, h: number, fill = white, border = line) => {
    page.drawRectangle({ x, y: yy, width: w, height: h, color: fill, borderColor: border, borderWidth: 0.7 });
  };
  const newPage = () => {
    page = pdf.addPage([width, height]);
    y = height - margin;
  };

  if (thermal) {
    draw(invoice.shop.name, margin, y, 12, bold); y -= 18;
    draw(clip(invoice.shop.address, 38), margin, y, 7); y -= 11;
    if (invoice.shop.gst_number) { draw(`GSTIN: ${invoice.shop.gst_number}`, margin, y, 7); y -= 11; }
    draw("INVOICE", margin, y - 4, 11, bold); y -= 22;
    draw(`No: ${invoice.invoice_number}`, margin, y, 7, bold); y -= 11;
    draw(`Date: ${new Date(invoice.invoice_date).toLocaleDateString("en-IN")}`, margin, y, 7); y -= 11;
    draw(`Customer: ${invoice.customer?.name ?? "Walk-in Customer"}`, margin, y, 7); y -= 16;
    page.drawLine({ start: { x: margin, y }, end: { x: width - margin, y }, thickness: 0.7, color: line }); y -= 12;
    for (const [index, item] of invoice.items.entries()) {
      if (y < 90) newPage();
      draw(`${index + 1}. ${clip(item.product_name, format === "58mm" ? 23 : 34)}`, margin, y, 7, bold); y -= 10;
      draw(`${item.quantity} x ${amount(item.selling_price)}`, margin, y, 6); right(amount(item.line_total), width - margin, y, 6, bold); y -= 13;
    }
    page.drawLine({ start: { x: margin, y }, end: { x: width - margin, y }, thickness: 0.7, color: line }); y -= 15;
    right(`TOTAL ${amount(invoice.total_amount)}`, width - margin, y, 9, bold); y -= 14;
    right(`Paid ${amount(invoice.paid_amount)}`, width - margin, y, 7); y -= 11;
    right(`Due ${amount(invoice.due_amount)}`, width - margin, y, 7); y -= 18;
    draw("Thank you for your business!", margin, y, 7, bold);
    return Buffer.from(await pdf.save());
  }

  page.drawRectangle({ x: 0, y: height - 7, width, height: 7, color: violet });
  draw("B", margin, y - 20, 21, bold, violet);
  draw("Billnivo", margin + 26, y - 18, 18, bold, ink);
  draw("Smart Billing, Better Business.", margin + 26, y - 30, 6.5, regular, muted);
  draw(invoice.shop.name, margin, y - 48, 9.5, bold);
  draw(clip([invoice.shop.address, invoice.shop.city, invoice.shop.state, invoice.shop.postal_code].filter(Boolean).join(", "), 65), margin, y - 62, 7, regular, muted);
  if (invoice.shop.email) draw(invoice.shop.email, margin, y - 73, 7, regular, muted);
  if (invoice.shop.gst_number) draw(`GSTIN: ${invoice.shop.gst_number}`, margin, y - 84, 7, regular, muted);

  right("INVOICE", width - margin, y - 18, 24, bold, violet);
  const metaW = 205;
  const metaX = width - margin - metaW;
  box(metaX, y - 104, metaW, 72, white, rgb(0.72, 0.68, 1));
  draw("Invoice No", metaX + 10, y - 48, 7, regular, muted); right(invoice.invoice_number, metaX + metaW - 10, y - 48, 7, bold, violet);
  draw("Invoice Date", metaX + 10, y - 64, 7, regular, muted); right(new Date(invoice.invoice_date).toLocaleDateString("en-IN"), metaX + metaW - 10, y - 64, 7, bold);
  page.drawRectangle({ x: metaX, y: y - 104, width: metaW, height: 27, color: violet2 });
  draw("TOTAL AMOUNT", metaX + 10, y - 91, 6.5, regular, white); right(amount(invoice.total_amount), metaX + metaW - 10, y - 96, 14, bold, white);
  y -= 128;

  const gap = 9;
  const third = (usable - gap * 2) / 3;
  box(margin, y - 82, third, 82); box(margin + third + gap, y - 82, third, 82); box(margin + (third + gap) * 2, y - 82, third, 82);
  draw("BILL TO", margin + 10, y - 15, 7, bold, muted); draw(clip(invoice.customer?.name ?? "Walk-in Customer", 24), margin + 10, y - 30, 8, bold); draw(clip(invoice.customer?.address || "Address not provided", 27), margin + 10, y - 44, 6.5, regular, muted); if (invoice.customer?.mobile) draw(invoice.customer.mobile, margin + 10, y - 57, 6.5, regular, muted); if (invoice.customer?.gst_number) draw(`GSTIN: ${clip(invoice.customer.gst_number, 20)}`, margin + 10, y - 69, 6.5, regular, muted);
  const sx = margin + third + gap; draw("SHIP TO", sx + 10, y - 15, 7, bold, muted); draw(clip(invoice.customer?.name ?? "Walk-in Customer", 24), sx + 10, y - 30, 8, bold); draw(clip(invoice.customer?.address || "Same as billing address", 27), sx + 10, y - 44, 6.5, regular, muted);
  const ox = margin + (third + gap) * 2; draw("OTHER DETAILS", ox + 10, y - 15, 7, bold, muted); draw(`Salesperson: ${clip(invoice.cashier?.full_name ?? "-", 16)}`, ox + 10, y - 31, 6.5); draw(`Branch: ${clip(invoice.branch?.name ?? "Main Branch", 18)}`, ox + 10, y - 44, 6.5); draw(`Payment: ${invoice.payment_status}`, ox + 10, y - 57, 6.5);
  y -= 96;

  const cols = [22, usable * 0.34, 48, 66, 58, 45, 72];
  const headers = ["#", "ITEM & DESCRIPTION", "QTY", "UNIT PRICE", "DISCOUNT", "TAX", "AMOUNT"];
  page.drawRectangle({ x: margin, y: y - 22, width: usable, height: 22, color: violet });
  let x = margin;
  headers.forEach((h, i) => { draw(h, x + 4, y - 14, 6.5, bold, white); x += cols[i]; });
  y -= 22;
  for (const [index, item] of invoice.items.entries()) {
    if (y < 190) { newPage(); y -= 10; }
    const rowH = 28;
    page.drawRectangle({ x: margin, y: y - rowH, width: usable, height: rowH, borderColor: line, borderWidth: 0.5 });
    let cx = margin;
    const vals = [String(index + 1), clip(item.product_name, 29), String(item.quantity), amount(item.selling_price), amount(item.discount_amount), `${item.tax_rate}%`, amount(item.line_total)];
    vals.forEach((v, i) => { if (i === 1) draw(v, cx + 4, y - 12, 6.5, i === 1 ? bold : regular); else if (i >= 3) right(v, cx + cols[i] - 4, y - 12, 6.2, i === 6 ? bold : regular); else draw(v, cx + 4, y - 12, 6.2); cx += cols[i]; });
    if (item.sku) draw(clip(item.sku, 28), margin + cols[0] + 4, y - 22, 5.5, regular, muted);
    y -= rowH;
  }

  y -= 12;
  const leftW = usable - 205 - gap;
  box(margin, y - 112, leftW, 112); box(margin + leftW + gap, y - 112, 205, 112);
  draw("AMOUNT IN WORDS", margin + 10, y - 16, 7, bold, violet); draw(`Total payable amount: ${amount(invoice.total_amount)}`, margin + 10, y - 32, 6.5, regular, muted);
  draw("TERMS & CONDITIONS", margin + 10, y - 54, 7, bold, violet); draw("1. Goods once sold are subject to shop policy.", margin + 10, y - 69, 6.2, regular, muted); draw("2. Please retain this invoice for your records.", margin + 10, y - 82, 6.2, regular, muted);
  const tx = margin + leftW + gap + 10; let ty = y - 17;
  [["Sub Total", invoice.subtotal], ["Discount", -(num(invoice.item_discount) + num(invoice.invoice_discount))], ["Tax", invoice.tax_amount], ["Round Off", invoice.round_off]].forEach(([label, value]) => { draw(String(label), tx, ty, 6.5, regular, muted); right(amount(value), width - margin - 10, ty, 6.5, bold); ty -= 15; });
  page.drawLine({ start: { x: tx, y: ty + 4 }, end: { x: width - margin - 10, y: ty + 4 }, thickness: 0.7, color: line });
  draw("TOTAL AMOUNT", tx, ty - 8, 7, bold); right(amount(invoice.total_amount), width - margin - 10, ty - 9, 10, bold, violet);
  y -= 130;
  draw("Thank you for your business!", margin, y, 8, bold, violet); right("Authorised Signature", width - margin, y, 7, bold); y -= 14; draw(invoice.shop.mobile || "", margin, y, 6.5, regular, muted); right(invoice.shop.owner_name || invoice.cashier?.full_name || invoice.shop.name, width - margin, y, 6.5, regular, muted);

  return Buffer.from(await pdf.save());
}
```

==================================================
UPDATE FILE: src/app/invoices/[id]/print/page.tsx
==================================================

File: src/app/invoices/[id]/print/page.tsx

```tsx
import { notFound } from "next/navigation";
import { ModernInvoiceBill } from "@/components/invoices/modern-invoice-bill";
import { PrintTrigger } from "@/components/invoices/print-trigger";
import { getInvoiceDetail } from "@/services/invoices/queries";
import { isPrintFormat } from "@/validations/invoice-delivery";

export default async function InvoicePrintPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ format?: string; preview?: string }> }) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const invoice = await getInvoiceDetail(id);
  if (!invoice) notFound();
  const format = isPrintFormat(query.format) ? query.format : "a4";
  const width = format === "a4" ? "210mm" : format === "a5" ? "148mm" : format === "80mm" ? "80mm" : "58mm";
  return <>
    <PrintTrigger autoPrint={query.preview !== "1"} />
    <main className="min-h-screen bg-slate-100 p-3 print:bg-white print:p-0"><div className="mx-auto" style={{ width, maxWidth: "100%" }}><ModernInvoiceBill invoice={invoice} compact={format === "80mm" || format === "58mm"} /></div></main>
    <style>{`@media print { @page { size: ${format === "a4" ? "A4" : format === "a5" ? "A5" : format === "80mm" ? "80mm auto" : "58mm auto"}; margin: 0; } html,body{background:white!important;} }`}</style>
  </>;
}
```

==================================================
UPDATE FILE: src/app/invoices/[id]/pdf/route.ts
==================================================

File: src/app/invoices/[id]/pdf/route.ts

```ts
import { NextRequest } from "next/server";
import { createInvoicePdf } from "@/lib/invoices/pdf";
import { getInvoiceDetail } from "@/services/invoices/queries";
import { isPrintFormat } from "@/validations/invoice-delivery";

export async function GET(request: NextRequest,{params}:{params:Promise<{id:string}>}){const {id}=await params;const invoice=await getInvoiceDetail(id);if(!invoice)return new Response("Invoice not found",{status:404});const raw=request.nextUrl.searchParams.get("format");const format=isPrintFormat(raw)?raw:"a4";try{const pdf=await createInvoicePdf(invoice,format);return new Response(new Uint8Array(pdf),{headers:{"Content-Type":"application/pdf","Content-Disposition":`attachment; filename="${invoice.invoice_number}-${format}.pdf"`,"Cache-Control":"private, no-store"}})}catch(error){console.error("Invoice PDF generation failed",error);return new Response("Unable to generate PDF",{status:500})}}
```

==================================================
UPDATE FILE: src/app/invoice-share/[id]/page.tsx
==================================================

File: src/app/invoice-share/[id]/page.tsx

```tsx
import { Download, ShieldCheck } from "lucide-react";
import { notFound } from "next/navigation";
import { ModernInvoiceBill } from "@/components/invoices/modern-invoice-bill";
import { getSharedInvoice } from "@/services/invoices/queries";

export default async function SharedInvoicePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ token?: string }> }) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  if (!query.token) notFound();
  const shared = await getSharedInvoice(id, query.token);
  if (!shared) notFound();
  return <main className="min-h-screen bg-slate-100 p-3 dark:bg-[#06131f] sm:p-6">
    <div className="mx-auto max-w-5xl">
      <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <span className="inline-flex items-center gap-2 text-xs font-semibold text-emerald-700 dark:text-emerald-300"><ShieldCheck className="size-4"/> Secure shared invoice</span>
        <a href={`/invoice-share/${id}/pdf?token=${encodeURIComponent(query.token)}&format=a4`} className="inline-flex h-9 items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-indigo-600 to-violet-600 px-4 text-xs font-semibold text-white"><Download className="size-4"/>Download PDF</a>
      </div>
      <ModernInvoiceBill invoice={shared.invoice} />
      <p className="mt-3 text-center text-[10px] text-slate-400">Secure link expires {new Date(shared.expiresAt).toLocaleString("en-IN")}.</p>
    </div>
  </main>;
}
```

==================================================
UPDATE FILE: src/app/invoice-share/[id]/pdf/route.ts
==================================================

File: src/app/invoice-share/[id]/pdf/route.ts

```ts
import { NextRequest } from "next/server";
import { createInvoicePdf } from "@/lib/invoices/pdf";
import { getSharedInvoice } from "@/services/invoices/queries";
import { isPrintFormat } from "@/validations/invoice-delivery";

export async function GET(request:NextRequest,{params}:{params:Promise<{id:string}>}){const {id}=await params;const token=request.nextUrl.searchParams.get("token");if(!token)return new Response("Missing token",{status:401});const shared=await getSharedInvoice(id,token);if(!shared)return new Response("Invalid or expired invoice link",{status:404});const raw=request.nextUrl.searchParams.get("format");const format=isPrintFormat(raw)?raw:"a4";try{const pdf=await createInvoicePdf(shared.invoice,format);return new Response(new Uint8Array(pdf),{headers:{"Content-Type":"application/pdf","Content-Disposition":`inline; filename="${shared.invoice.invoice_number}.pdf"`,"Cache-Control":"private, no-store"}})}catch(error){console.error("Shared invoice PDF failed",error);return new Response("Unable to generate PDF",{status:500})}}
```

==================================================
UPDATE FILE: src/services/invoices/mutations.ts
==================================================

File: src/services/invoices/mutations.ts

```ts
"use server";

import crypto from "node:crypto";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { buildAbsoluteUrl, createShareToken, hashShareToken } from "@/lib/invoices/share-token";
import { requireInvoiceContext } from "@/services/invoices/auth";
import { validateWhatsAppInvoice } from "@/validations/invoice-delivery";
import type { InvoiceActionResult, WhatsAppInvoiceInput } from "@/types/invoice-delivery";

function friendly(error: unknown, fallback: string) {
  const message = error instanceof Error ? error.message : String(error ?? "");
  const lower = message.toLowerCase();
  if (lower.includes("permission") || lower.includes("row-level security")) return "You do not have permission to perform this action.";
  if (lower.includes("invoice not found")) return "Invoice could not be found.";
  if (lower.includes("mobile")) return "Enter a valid WhatsApp mobile number.";
  return fallback;
}

async function ensureInvoiceOwned(invoiceId: string) {
  const context = await requireInvoiceContext("deliver");
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("invoices")
    .select("id,invoice_number,customer_id,customers(email,name)")
    .eq("shop_id", context.shopId)
    .eq("id", invoiceId)
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new Error("Invoice not found.");
  return { context, supabase, invoice: data };
}

export async function createInvoiceShareAction(invoiceId: string): Promise<InvoiceActionResult> {
  try {
    const { context, supabase } = await ensureInvoiceOwned(invoiceId);
    const token = createShareToken();
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
    const { data, error } = await supabase.from("invoice_deliveries").insert({
      shop_id: context.shopId,
      invoice_id: invoiceId,
      delivery_type: "pdf",
      recipient: null,
      message: "Secure invoice share link generated",
      status: "sent",
      provider_message_id: `share_${crypto.randomUUID()}`,
      sent_at: new Date().toISOString(),
      share_token_hash: hashShareToken(token),
      share_expires_at: expiresAt,
      document_included: false,
      link_included: true,
    }).select("id").single();
    if (error) throw error;
    revalidatePath(`/invoices/${invoiceId}`);
    return { ok: true, message: "Secure invoice link created.", url: buildAbsoluteUrl(`/invoice-share/${invoiceId}?token=${encodeURIComponent(token)}`), deliveryId: data.id };
  } catch (error) {
    console.error("Create invoice share failed", error);
    return { ok: false, message: friendly(error, "Unable to create invoice link.") };
  }
}

export async function prepareInvoiceEmailAction(invoiceId: string): Promise<InvoiceActionResult> {
  try {
    const { supabase, invoice } = await ensureInvoiceOwned(invoiceId);
    const customer = Array.isArray(invoice.customers) ? invoice.customers[0] : invoice.customers;
    const email = (customer as { email?: string | null; name?: string | null } | null)?.email?.trim();
    const customerName = (customer as { name?: string | null } | null)?.name ?? "Customer";
    if (!email) return { ok: false, message: "This customer does not have an email address." };

    const token = createShareToken();
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
    const shareUrl = buildAbsoluteUrl(`/invoice-share/${invoice.id}?token=${encodeURIComponent(token)}`);
    const pdfUrl = buildAbsoluteUrl(`/invoice-share/${invoice.id}/pdf?token=${encodeURIComponent(token)}&format=a4`);
    const subject = `Invoice ${invoice.invoice_number}`;
    const plainBody = `Hello ${customerName},\n\nYour Billnivo invoice ${invoice.invoice_number} is ready.\n\nView invoice: ${shareUrl}\nDownload PDF: ${pdfUrl}\n\nThis secure link expires in 7 days.`;

    const { data: deliveryId, error } = await supabase.rpc("billnivo_prepare_invoice_delivery", {
      p_invoice_id: invoice.id,
      p_delivery_type: "email",
      p_recipient: email,
      p_message: plainBody,
      p_share_token_hash: hashShareToken(token),
      p_share_expires_at: expiresAt,
      p_document_included: true,
      p_link_included: true,
    });
    if (error) throw error;

    const apiKey = process.env.RESEND_API_KEY;
    const from = process.env.INVOICE_EMAIL_FROM;
    if (apiKey && from) {
      const response = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          from,
          to: [email],
          subject,
          html: `<div style="font-family:Arial,sans-serif;max-width:620px;margin:auto"><h2>${subject}</h2><p>Hello ${customerName},</p><p>Your invoice is ready.</p><p><a href="${shareUrl}" style="display:inline-block;padding:12px 18px;background:#5b35f5;color:#fff;text-decoration:none;border-radius:8px">View Invoice</a></p><p><a href="${pdfUrl}">Download PDF</a></p><p>This secure link expires in 7 days.</p></div>`,
        }),
        cache: "no-store",
      });
      if (response.ok) {
        await supabase.from("invoice_deliveries").update({ status: "sent", sent_at: new Date().toISOString() }).eq("id", String(deliveryId));
        revalidatePath(`/invoices/${invoice.id}`); revalidatePath("/invoices");
        return { ok: true, message: "Invoice sent successfully by email.", deliveryId: String(deliveryId), recipient: email };
      }
      console.error("Invoice email provider failed", await response.text());
    }

    const mailto = `mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(plainBody)}`;
    revalidatePath(`/invoices/${invoice.id}`); revalidatePath("/invoices");
    return { ok: true, message: "Email draft prepared.", url: mailto, deliveryId: String(deliveryId), recipient: email };
  } catch (error) {
    console.error("Prepare invoice email failed", error);
    return { ok: false, message: friendly(error, "Unable to prepare invoice email.") };
  }
}

export async function recordInvoiceDeliveryAction(invoiceId: string, type: "print" | "pdf"): Promise<InvoiceActionResult> {
  try {
    const { context, supabase } = await ensureInvoiceOwned(invoiceId);
    const { error } = await supabase.from("invoice_deliveries").insert({ shop_id: context.shopId, invoice_id: invoiceId, delivery_type: type, recipient: null, message: type === "print" ? "Print dialog opened" : "Invoice PDF generated", status: "sent", sent_at: new Date().toISOString(), document_included: type === "pdf", link_included: false });
    if (error) throw error;
    revalidatePath(`/invoices/${invoiceId}`);
    return { ok: true, message: type === "print" ? "Print dialog opened." : "PDF generated successfully." };
  } catch (error) {
    return { ok: false, message: friendly(error, "Unable to record invoice action.") };
  }
}

async function graphSend(to: string, payload: Record<string, unknown>) {
  const accessToken = process.env.WHATSAPP_ACCESS_TOKEN;
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID;
  const version = process.env.WHATSAPP_GRAPH_API_VERSION;
  if (!accessToken || !phoneNumberId || !version) throw new Error("WhatsApp Business API is not configured on the server.");
  const response = await fetch(`https://graph.facebook.com/${version}/${phoneNumberId}/messages`, { method: "POST", headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" }, body: JSON.stringify({ messaging_product: "whatsapp", recipient_type: "individual", to: to.replace(/^\+/, ""), ...payload }), cache: "no-store" });
  const result = (await response.json()) as { messages?: Array<{ id?: string }>; error?: { message?: string } };
  if (!response.ok) throw new Error(result.error?.message || "WhatsApp provider rejected the request.");
  return result.messages?.[0]?.id ?? null;
}

export async function sendInvoiceWhatsAppAction(input: WhatsAppInvoiceInput): Promise<InvoiceActionResult> {
  let deliveryId: string | null = null;
  try {
    const parsed = validateWhatsAppInvoice(input);
    if (!parsed.data) return { ok: false, message: "Please correct the highlighted fields.", fieldErrors: parsed.errors };
    const { context, supabase, invoice } = await ensureInvoiceOwned(parsed.data.invoiceId);
    const token = createShareToken(); const tokenHash = hashShareToken(token); const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
    const shareUrl = buildAbsoluteUrl(`/invoice-share/${invoice.id}?token=${encodeURIComponent(token)}`);
    const pdfUrl = buildAbsoluteUrl(`/invoice-share/${invoice.id}/pdf?token=${encodeURIComponent(token)}&format=a4`);
    const { data: delivery, error: insertError } = await supabase.from("invoice_deliveries").insert({ shop_id: context.shopId, invoice_id: invoice.id, delivery_type: "whatsapp", recipient: parsed.data.mobile, message: parsed.data.message, status: "processing", share_token_hash: tokenHash, share_expires_at: expiresAt, document_included: parsed.data.attachPdf, link_included: parsed.data.sendLink }).select("id").single();
    if (insertError) throw insertError; deliveryId = delivery.id;
    const body = parsed.data.sendLink ? `${parsed.data.message}\n\nInvoice: ${shareUrl}` : parsed.data.message;
    const providerMessageId = parsed.data.attachPdf ? await graphSend(parsed.data.mobile, { type: "document", document: { link: pdfUrl, filename: `${invoice.invoice_number}.pdf`, caption: body.slice(0, 1024) } }) : await graphSend(parsed.data.mobile, { type: "text", text: { preview_url: true, body } });
    const { error: updateError } = await supabase.from("invoice_deliveries").update({ status: "sent", provider_message_id: providerMessageId, sent_at: new Date().toISOString(), error_message: null }).eq("shop_id", context.shopId).eq("id", delivery.id);
    if (updateError) throw updateError;
    revalidatePath(`/invoices/${invoice.id}`); revalidatePath("/invoices");
    return { ok: true, message: "Invoice sent successfully via WhatsApp.", url: shareUrl, deliveryId: delivery.id };
  } catch (error) {
    console.error("WhatsApp invoice send failed", error);
    if (deliveryId) {
      try {
        const { context } = await requireInvoiceContext("deliver"); const supabase = await createClient();
        await supabase.from("invoice_deliveries").update({ status: "failed", error_message: error instanceof Error ? error.message.slice(0, 500) : "Unknown provider error" }).eq("shop_id", context.shopId).eq("id", deliveryId);
      } catch (secondary) { console.error("Unable to mark WhatsApp delivery failed", secondary); }
    }
    return { ok: false, message: friendly(error, "Unable to send invoice via WhatsApp. Please try again.") };
  }
}
```

==================================================
UPDATE FILE: src/components/invoices/invoice-actions.tsx
==================================================

File: src/components/invoices/invoice-actions.tsx

```tsx
"use client";

import { useState } from "react";
import { Copy, Download, Mail, MessageCircle, Printer, Share2 } from "lucide-react";
import { Button } from "@/components/ui/primitives";
import { PrintDialog } from "@/components/invoices/print-dialog";
import { WhatsAppDialog } from "@/components/invoices/whatsapp-dialog";
import { createInvoiceShareAction, prepareInvoiceEmailAction, recordInvoiceDeliveryAction } from "@/services/invoices/mutations";
import type { InvoiceDetail } from "@/types/invoice-delivery";
import { useBillnivo } from "@/providers/billnivo-provider";

export function InvoiceActions({ invoice }: { invoice: InvoiceDetail }) {
  const [printOpen, setPrintOpen] = useState(false);
  const [whatsAppOpen, setWhatsAppOpen] = useState(false);
  const [busy, setBusy] = useState<"pdf" | "link" | "email" | null>(null);
  const { addToast } = useBillnivo();

  async function downloadPdf() {
    setBusy("pdf");
    try {
      const result = await recordInvoiceDeliveryAction(invoice.id, "pdf");
      if (!result.ok) { addToast(result.message, "error"); return; }
      window.location.href = `/invoices/${invoice.id}/pdf?format=a4`;
      addToast("PDF ready", "success", "Your invoice PDF download has started.");
    } finally { setBusy(null); }
  }

  async function copyLink() {
    setBusy("link");
    try {
      const result = await createInvoiceShareAction(invoice.id);
      if (!result.ok || !result.url) { addToast(result.message, "error"); return; }
      await navigator.clipboard.writeText(result.url);
      addToast("Invoice link copied", "success", "A secure 7-day invoice link was copied to your clipboard.");
    } finally { setBusy(null); }
  }

  async function emailInvoice() {
    setBusy("email");
    try {
      const result = await prepareInvoiceEmailAction(invoice.id);
      if (!result.ok) { addToast(result.message, "error"); return; }
      if (result.url) {
        addToast("Email draft ready", "success", `Opening your email app for ${result.recipient ?? "the customer"}.`);
        window.location.href = result.url;
      } else {
        addToast("Invoice emailed", "success", result.message);
      }
    } finally { setBusy(null); }
  }

  return (
    <>
      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" size="sm" onClick={() => setPrintOpen(true)}><Printer className="size-3.5" />Print</Button>
        <Button variant="secondary" size="sm" loading={busy === "pdf"} onClick={downloadPdf}><Download className="size-3.5" />Download PDF</Button>
        <Button variant="secondary" size="sm" onClick={() => setWhatsAppOpen(true)} className="text-emerald-600 dark:text-emerald-400"><MessageCircle className="size-3.5" />WhatsApp</Button>
        <Button variant="secondary" size="sm" loading={busy === "email"} onClick={emailInvoice} className="text-sky-600 dark:text-sky-400"><Mail className="size-3.5" />Email</Button>
        <Button variant="secondary" size="sm" loading={busy === "link"} onClick={copyLink}><Copy className="size-3.5" />Copy Link</Button>
        <Button variant="ghost" size="sm" onClick={() => navigator.share?.({ title: `Invoice ${invoice.invoice_number}`, text: `Invoice ${invoice.invoice_number}` }).catch(() => undefined)}><Share2 className="size-3.5" /><span className="hidden sm:inline">Share</span></Button>
      </div>

      <PrintDialog invoiceId={invoice.id} open={printOpen} onClose={() => setPrintOpen(false)} />
      <WhatsAppDialog invoice={invoice} open={whatsAppOpen} onClose={() => setWhatsAppOpen(false)} />
    </>
  );
}
```

==================================================
UPDATE FILE: src/app/sales/pos/invoice/[id]/print/page.tsx
==================================================

File: src/app/sales/pos/invoice/[id]/print/page.tsx

```tsx
import { notFound } from "next/navigation";
import { ModernInvoiceBill } from "@/components/invoices/modern-invoice-bill";
import { PrintButton } from "@/components/pos/print-button";
import { getInvoiceDetail } from "@/services/pos/queries";

export default async function PosInvoicePrintPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const invoice = await getInvoiceDetail(id);
  if (!invoice) notFound();
  return <main className="min-h-screen bg-slate-100 p-3 print:bg-white print:p-0">
    <div className="mx-auto mb-3 flex max-w-[1000px] justify-end gap-2 print:hidden"><a href={`/sales/pos/invoice/${id}/pdf`} className="inline-flex h-9 items-center rounded-lg border border-slate-300 bg-white px-4 text-xs font-semibold">Download PDF</a><PrintButton /></div>
    <div className="mx-auto max-w-[1000px]"><ModernInvoiceBill invoice={invoice}/></div>
  </main>;
}
```

==================================================
UPDATE FILE: src/app/sales/pos/invoice/[id]/pdf/route.ts
==================================================

File: src/app/sales/pos/invoice/[id]/pdf/route.ts

```ts
import { NextResponse } from "next/server";
import { createInvoicePdf } from "@/lib/invoices/pdf";
import { getInvoiceDetail } from "@/services/pos/queries";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const invoice = await getInvoiceDetail(id);
  if (!invoice) return NextResponse.json({ error: "Invoice not found." }, { status: 404 });
  const pdf = await createInvoicePdf(invoice, "a4");
  const safeName = invoice.invoice_number.replace(/[^a-zA-Z0-9_-]/g, "-");
  return new NextResponse(new Uint8Array(pdf), { status: 200, headers: { "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="${safeName}.pdf"`, "Cache-Control": "private, no-store" } });
}
```

==================================================
UPDATE FILE: src/services/pos/mutations.ts
==================================================

File: src/services/pos/mutations.ts

```ts
"use server";

import { revalidatePath } from "next/cache";
import { buildAbsoluteUrl, createShareToken, hashShareToken } from "@/lib/invoices/share-token";
import { createClient } from "@/lib/supabase/server";
import { requirePosContext } from "@/services/pos/auth";
import { validateHoldBillPayload, validateQuickCustomer, validateSalePayload } from "@/validations/pos";
import type {
  ActionResult,
  CompletedSale,
  HoldBillPayload,
  PosCustomer,
  PosSalePayload,
} from "@/types/pos";

function friendlyDbError(message?: string) {
  const text = (message ?? "").toLowerCase();
  if (text.includes("insufficient stock")) return "Insufficient stock for one or more products.";
  if (text.includes("walk-in") && text.includes("credit")) return "Credit sales require a selected customer.";
  if (text.includes("payment") && text.includes("incomplete")) return "Payment is incomplete. Collect the remaining amount or add it as credit.";
  if (text.includes("price override")) return "You do not have permission to change the selling price.";
  if (text.includes("duplicate mobile")) return "This mobile number is already used by another customer.";
  if (text.includes("duplicate email")) return "This email address is already used by another customer.";
  if (text.includes("permission") || text.includes("not allowed")) return "You do not have permission to perform this action.";
  if (text.includes("held bill")) return "This held bill is no longer available.";
  return "Unable to complete the request. Please try again.";
}

export async function searchProductsAction(input: { query?: string; categoryId?: string | null; page?: number }) {
  const { searchPosProducts } = await import("@/services/pos/queries");
  try {
    return { ok: true, data: await searchPosProducts(input) };
  } catch (error) {
    console.error("POS product search action failed", error);
    return { ok: false, error: "Unable to search products." };
  }
}

export async function searchCustomersAction(query: string) {
  const { searchPosCustomers } = await import("@/services/pos/queries");
  try {
    return { ok: true, data: await searchPosCustomers(query) };
  } catch (error) {
    console.error("POS customer search action failed", error);
    return { ok: false, error: "Unable to search customers." };
  }
}

export async function quickAddCustomerAction(input: { name: string; mobile?: string; email?: string }): Promise<ActionResult<PosCustomer>> {
  await requirePosContext("sale");
  const parsed = validateQuickCustomer(input);
  if (!parsed.success) return { ok: false, error: "Please correct the highlighted fields.", fieldErrors: parsed.errors };

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("billnivo_pos_quick_add_customer", {
    p_name: parsed.data.name,
    p_mobile: parsed.data.mobile,
    p_email: parsed.data.email,
  });

  if (error) {
    console.error("Quick add customer failed", error);
    return { ok: false, error: friendlyDbError(error.message) };
  }

  return { ok: true, data: data as PosCustomer };
}

export async function holdBillAction(input: HoldBillPayload): Promise<ActionResult<{ invoiceId: string; invoiceNumber: string }>> {
  await requirePosContext("hold");
  const parsed = validateHoldBillPayload(input);
  if (!parsed.success) return { ok: false, error: "Please correct the bill before holding it.", fieldErrors: parsed.errors };

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("billnivo_hold_bill", {
    p_customer_id: parsed.data.customerId,
    p_items: parsed.data.items.map((item) => ({
      product_id: item.productId,
      quantity: item.quantity,
      unit_price: item.unitPrice,
      discount_percent: item.discountPercent,
    })),
    p_invoice_discount: parsed.data.invoiceDiscount,
    p_notes: parsed.data.notes ?? null,
    p_existing_invoice_id: parsed.data.heldInvoiceId,
  });

  if (error) {
    console.error("Hold bill failed", error);
    return { ok: false, error: friendlyDbError(error.message) };
  }

  revalidatePath("/sales/pos");
  return {
    ok: true,
    data: {
      invoiceId: String((data as { invoice_id: string }).invoice_id),
      invoiceNumber: String((data as { invoice_number: string }).invoice_number),
    },
  };
}

export async function completeSaleAction(input: PosSalePayload): Promise<ActionResult<CompletedSale>> {
  await requirePosContext("sale");
  const parsed = validateSalePayload(input);
  if (!parsed.success) return { ok: false, error: "Please correct the bill before completing the sale.", fieldErrors: parsed.errors };

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("billnivo_complete_sale", {
    p_customer_id: parsed.data.customerId,
    p_items: parsed.data.items.map((item) => ({
      product_id: item.productId,
      quantity: item.quantity,
      unit_price: item.unitPrice,
      discount_percent: item.discountPercent,
    })),
    p_invoice_discount: parsed.data.invoiceDiscount,
    p_payments: parsed.data.payments.map((payment) => ({
      method: payment.method,
      amount: payment.amount,
      reference_number: payment.referenceNumber ?? null,
    })),
    p_notes: parsed.data.notes ?? null,
    p_held_invoice_id: parsed.data.heldInvoiceId,
  });

  if (error) {
    console.error("Complete sale failed", error);
    return { ok: false, error: friendlyDbError(error.message) };
  }

  revalidatePath("/sales/pos");
  revalidatePath("/inventory");
  revalidatePath("/customers");
  return { ok: true, data: data as CompletedSale };
}

export async function getHeldBillsAction() {
  const { getHeldBills } = await import("@/services/pos/queries");
  try {
    return { ok: true, data: await getHeldBills() };
  } catch (error) {
    console.error("Held bills action failed", error);
    return { ok: false, error: "Unable to load held bills." };
  }
}

export async function getHeldBillAction(invoiceId: string) {
  const { getHeldBillDetail } = await import("@/services/pos/queries");
  try {
    const data = await getHeldBillDetail(invoiceId);
    return data ? { ok: true, data } : { ok: false, error: "Held bill not found." };
  } catch (error) {
    console.error("Held bill detail action failed", error);
    return { ok: false, error: "Unable to resume held bill." };
  }
}

export async function cancelHeldBillAction(invoiceId: string): Promise<ActionResult> {
  await requirePosContext("hold");
  const supabase = await createClient();
  const { error } = await supabase.rpc("billnivo_cancel_held_bill", { p_invoice_id: invoiceId });
  if (error) {
    console.error("Cancel held bill failed", error);
    return { ok: false, error: friendlyDbError(error.message) };
  }
  revalidatePath("/sales/pos");
  return { ok: true };
}

export async function getRecentBillsAction() {
  const { getRecentBills } = await import("@/services/pos/queries");
  try {
    return { ok: true, data: await getRecentBills() };
  } catch (error) {
    console.error("Recent bills action failed", error);
    return { ok: false, error: "Unable to load recent bills." };
  }
}

async function preparePosInvoiceShare(invoiceId: string, deliveryType: "whatsapp" | "email", recipient: string, message: string) {
  const context = await requirePosContext("read");
  const supabase = await createClient();
  const token = createShareToken();
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
  const shareUrl = buildAbsoluteUrl(`/invoice-share/${invoiceId}?token=${encodeURIComponent(token)}`);
  const pdfUrl = buildAbsoluteUrl(`/invoice-share/${invoiceId}/pdf?token=${encodeURIComponent(token)}&format=a4`);
  const { data, error } = await supabase.rpc("billnivo_prepare_invoice_delivery", {
    p_invoice_id: invoiceId,
    p_delivery_type: deliveryType,
    p_recipient: recipient,
    p_message: message,
    p_share_token_hash: hashShareToken(token),
    p_share_expires_at: expiresAt,
    p_document_included: true,
    p_link_included: true,
  });
  if (error) {
    console.error("Prepare POS invoice delivery failed", error);
    return { ok: false as const, error: "Unable to prepare invoice delivery." };
  }
  return { ok: true as const, data: { shareUrl, pdfUrl, deliveryId: String(data), shopId: context.shopId } };
}

export async function prepareWhatsAppInvoiceAction(invoiceId: string): Promise<ActionResult<{ url: string }>> {
  await requirePosContext("read");
  const { getInvoiceDetail } = await import("@/services/pos/queries");
  const invoice = await getInvoiceDetail(invoiceId);
  if (!invoice) return { ok: false, error: "Invoice not found." };
  if (!invoice.customer?.mobile) return { ok: false, error: "This customer does not have a mobile number." };
  const normalized = invoice.customer.mobile.replace(/\D/g, "");
  if (normalized.length < 7) return { ok: false, error: "Customer mobile number is invalid." };
  const baseMessage = `Thank you for shopping with ${invoice.shop.name}. Your invoice ${invoice.invoice_number} for INR ${Number(invoice.total_amount).toFixed(2)} is ready.`;
  const prepared = await preparePosInvoiceShare(invoiceId, "whatsapp", invoice.customer.mobile, baseMessage);
  if (!prepared.ok) return prepared;
  const message = `${baseMessage}\n\nView invoice: ${prepared.data.shareUrl}\nDownload PDF: ${prepared.data.pdfUrl}`;
  return { ok: true, data: { url: `https://wa.me/${normalized}?text=${encodeURIComponent(message)}` } };
}

export async function prepareEmailInvoiceAction(invoiceId: string): Promise<ActionResult<{ url?: string; sent?: boolean }>> {
  await requirePosContext("read");
  const { getInvoiceDetail } = await import("@/services/pos/queries");
  const invoice = await getInvoiceDetail(invoiceId);
  if (!invoice) return { ok: false, error: "Invoice not found." };
  const email = invoice.customer?.email?.trim();
  if (!email) return { ok: false, error: "This customer does not have an email address." };

  const subject = `Invoice ${invoice.invoice_number} from ${invoice.shop.name}`;
  const baseMessage = `Hello ${invoice.customer?.name ?? "Customer"},\n\nYour invoice ${invoice.invoice_number} for INR ${Number(invoice.total_amount).toFixed(2)} is ready.`;
  const prepared = await preparePosInvoiceShare(invoiceId, "email", email, baseMessage);
  if (!prepared.ok) return prepared;
  const body = `${baseMessage}\n\nView invoice: ${prepared.data.shareUrl}\nDownload PDF: ${prepared.data.pdfUrl}\n\nThank you for your business.`;

  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.INVOICE_EMAIL_FROM;
  if (apiKey && from) {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from,
        to: [email],
        subject,
        html: `<div style="font-family:Arial,sans-serif;max-width:620px;margin:auto"><h2>${subject}</h2><p>Your Billnivo invoice is ready.</p><p><a href="${prepared.data.shareUrl}" style="display:inline-block;padding:12px 18px;background:#5b35f5;color:white;text-decoration:none;border-radius:8px">View Invoice</a></p><p><a href="${prepared.data.pdfUrl}">Download PDF</a></p><p>Thank you for your business.</p></div>`,
      }),
      cache: "no-store",
    });
    if (response.ok) return { ok: true, data: { sent: true } };
    console.error("POS invoice email provider failed", await response.text());
  }

  const mailto = `mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  return { ok: true, data: { url: mailto, sent: false } };
}
```

==================================================
UPDATE FILE: src/components/pos/sale-success-dialog.tsx
==================================================

File: src/components/pos/sale-success-dialog.tsx

```tsx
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
```

==================================================
NEW FILE: supabase/migrations/20260817_invoice_delivery_channel_ui_fix.sql
==================================================

File: supabase/migrations/20260817_invoice_delivery_channel_ui_fix.sql

```sql
-- Billnivo invoice delivery preparation helper.
-- Allows authenticated shop users with Invoice view access OR POS create access
-- to prepare a secure invoice share for Email/WhatsApp/PDF delivery.

create or replace function public.billnivo_prepare_invoice_delivery(
  p_invoice_id uuid,
  p_delivery_type text,
  p_recipient text,
  p_message text,
  p_share_token_hash text,
  p_share_expires_at timestamptz,
  p_document_included boolean default true,
  p_link_included boolean default true
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user public.shop_users%rowtype;
  v_invoice public.invoices%rowtype;
  v_allowed boolean := false;
  v_delivery_id uuid;
begin
  select * into v_user
  from public.shop_users su
  where su.user_id = auth.uid()
    and su.is_active = true
    and su.deleted_at is null
  order by su.created_at
  limit 1;

  if v_user.id is null then
    raise exception 'Authentication required';
  end if;

  select * into v_invoice
  from public.invoices i
  where i.id = p_invoice_id
    and i.shop_id = v_user.shop_id;

  if v_invoice.id is null then
    raise exception 'Invoice not found';
  end if;

  if v_user.role in ('owner','admin') then
    v_allowed := true;
  else
    select exists(
      select 1 from public.shop_user_permissions p
      where p.shop_user_id = v_user.id
        and p.enabled = true
        and (
          (p.permission_key = 'invoices' and p.can_view = true)
          or
          (p.permission_key = 'pos' and p.can_create = true)
        )
    ) into v_allowed;
  end if;

  if not v_allowed then
    raise exception 'Permission denied';
  end if;

  if p_delivery_type not in ('email','whatsapp','pdf','print') then
    raise exception 'Invalid delivery type';
  end if;

  insert into public.invoice_deliveries (
    shop_id,
    invoice_id,
    delivery_type,
    recipient,
    message,
    status,
    share_token_hash,
    share_expires_at,
    document_included,
    link_included,
    created_at
  ) values (
    v_user.shop_id,
    p_invoice_id,
    p_delivery_type,
    nullif(btrim(coalesce(p_recipient,'')),''),
    nullif(btrim(coalesce(p_message,'')),''),
    'pending',
    p_share_token_hash,
    p_share_expires_at,
    coalesce(p_document_included, true),
    coalesce(p_link_included, true),
    now()
  ) returning id into v_delivery_id;

  return v_delivery_id;
end;
$$;

revoke all on function public.billnivo_prepare_invoice_delivery(uuid,text,text,text,text,timestamptz,boolean,boolean) from public;
grant execute on function public.billnivo_prepare_invoice_delivery(uuid,text,text,text,text,timestamptz,boolean,boolean) to authenticated;

notify pgrst, 'reload schema';
```

# Apply and test

1. Run the SQL migration.
2. Generate/update all files from this MD.
3. Restart Next.js.
4. Test Invoice detail:
   - Print
   - Download PDF
   - WhatsApp
   - Email
5. Complete a POS sale and verify the success popup now contains:
   - Print
   - WhatsApp
   - Email
   - PDF
   - New Sale
6. Verify the WhatsApp secure link and Email secure link open the same modern invoice design.

```powershell
npm run build
npm run dev
```

## Notes about the uploaded UI

The uploaded design includes fields such as bank information, HSN/SAC, dedicated ship-to address, UPI QR and due date. The current uploaded Billnivo schema/types do not consistently expose all of those fields in the Invoice query. This patch does **not invent database columns**. It reproduces the visual structure with the real fields currently available. If you later add bank/UPI/HSN/due-date fields, the same component can display them without changing the delivery architecture.
