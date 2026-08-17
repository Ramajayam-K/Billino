import "server-only";

import type { InvoiceDetail } from "@/types/pos";

function ascii(value: unknown) {
  return String(value ?? "")
    .normalize("NFKD")
    .replace(/[^\x20-\x7E]/g, "?")
    .replace(/\\/g, "\\\\")
    .replace(/\(/g, "\\(")
    .replace(/\)/g, "\\)");
}

function money(value: unknown) {
  const number = Number(value ?? 0);
  return `INR ${Number.isFinite(number) ? number.toFixed(2) : "0.00"}`;
}

export function createInvoicePdf(invoice: InvoiceDetail) {
  const lines: Array<{ text: string; size?: number; x?: number }> = [];
  lines.push({ text: invoice.shop.name, size: 18 });
  lines.push({ text: "TAX INVOICE", size: 14 });
  lines.push({ text: `Invoice: ${invoice.invoice_number}` });
  lines.push({ text: `Date: ${new Date(invoice.invoice_date).toLocaleString("en-IN")}` });
  lines.push({ text: `Customer: ${invoice.customer?.name ?? "Walk-in Customer"}` });
  if (invoice.customer?.mobile) lines.push({ text: `Mobile: ${invoice.customer.mobile}` });
  lines.push({ text: "" });
  lines.push({ text: "Items", size: 12 });
  invoice.items.forEach((item, index) => {
    lines.push({ text: `${index + 1}. ${item.product_name} | Qty ${item.quantity} | Rate ${money(item.selling_price)} | Total ${money(item.line_total)}` });
  });
  lines.push({ text: "" });
  lines.push({ text: `Subtotal: ${money(invoice.subtotal)}` });
  lines.push({ text: `Item Discount: ${money(invoice.item_discount)}` });
  lines.push({ text: `Invoice Discount: ${money(invoice.invoice_discount)}` });
  lines.push({ text: `Tax: ${money(invoice.tax_amount)}` });
  lines.push({ text: `Round Off: ${money(invoice.round_off)}` });
  lines.push({ text: `Grand Total: ${money(invoice.total_amount)}`, size: 13 });
  lines.push({ text: `Paid: ${money(invoice.paid_amount)} | Due: ${money(invoice.due_amount)}` });
  if (invoice.payments.length) {
    lines.push({ text: "" });
    lines.push({ text: "Payments", size: 12 });
    invoice.payments.forEach((payment) => lines.push({ text: `${payment.payment_method.toUpperCase()} - ${money(payment.amount)}${payment.reference_number ? ` - Ref ${payment.reference_number}` : ""}` }));
  }
  lines.push({ text: "" });
  lines.push({ text: "Thank you for shopping with us." });

  const contentParts: string[] = ["BT", "/F1 10 Tf", "50 790 Td"];
  let currentY = 790;
  for (const line of lines) {
    const size = line.size ?? 10;
    if (currentY < 60) break;
    contentParts.push(`/F1 ${size} Tf`);
    contentParts.push(`1 0 0 1 ${line.x ?? 50} ${currentY} Tm`);
    contentParts.push(`(${ascii(line.text)}) Tj`);
    currentY -= size + 7;
  }
  contentParts.push("ET");
  const stream = contentParts.join("\n");

  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>",
    `<< /Length ${Buffer.byteLength(stream, "utf8")} >>\nstream\n${stream}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];

  let body = "%PDF-1.4\n";
  const offsets = [0];
  objects.forEach((object, index) => {
    offsets.push(Buffer.byteLength(body, "utf8"));
    body += `${index + 1} 0 obj\n${object}\nendobj\n`;
  });
  const xrefOffset = Buffer.byteLength(body, "utf8");
  body += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let index = 1; index < offsets.length; index += 1) {
    body += `${String(offsets[index]).padStart(10, "0")} 00000 n \n`;
  }
  body += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;
  return Buffer.from(body, "utf8");
}
