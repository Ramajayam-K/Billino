import { NextRequest } from "next/server";
import { createInvoicePdf } from "@/lib/invoices/pdf";
import { getInvoiceDetail } from "@/services/invoices/queries";
import { isPrintFormat } from "@/validations/invoice-delivery";

export async function GET(request: NextRequest,{params}:{params:Promise<{id:string}>}){const {id}=await params;const invoice=await getInvoiceDetail(id);if(!invoice)return new Response("Invoice not found",{status:404});const raw=request.nextUrl.searchParams.get("format");const format=isPrintFormat(raw)?raw:"a4";try{const pdf=await createInvoicePdf(invoice,format);return new Response(new Uint8Array(pdf),{headers:{"Content-Type":"application/pdf","Content-Disposition":`attachment; filename="${invoice.invoice_number}-${format}.pdf"`,"Cache-Control":"private, no-store"}})}catch(error){console.error("Invoice PDF generation failed",error);return new Response("Unable to generate PDF",{status:500})}}
