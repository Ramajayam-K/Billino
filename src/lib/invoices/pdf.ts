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
