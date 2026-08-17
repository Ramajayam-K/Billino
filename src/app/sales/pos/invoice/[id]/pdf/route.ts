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
