import { NextRequest } from "next/server";
import { createInvoicePdf } from "@/lib/invoices/pdf";
import { getSharedInvoice } from "@/services/invoices/queries";
import { isPrintFormat } from "@/validations/invoice-delivery";

export async function GET(request:NextRequest,{params}:{params:Promise<{id:string}>}){const {id}=await params;const token=request.nextUrl.searchParams.get("token");if(!token)return new Response("Missing token",{status:401});const shared=await getSharedInvoice(id,token);if(!shared)return new Response("Invalid or expired invoice link",{status:404});const raw=request.nextUrl.searchParams.get("format");const format=isPrintFormat(raw)?raw:"a4";try{const pdf=await createInvoicePdf(shared.invoice,format);return new Response(new Uint8Array(pdf),{headers:{"Content-Type":"application/pdf","Content-Disposition":`inline; filename="${shared.invoice.invoice_number}.pdf"`,"Cache-Control":"private, no-store"}})}catch(error){console.error("Shared invoice PDF failed",error);return new Response("Unable to generate PDF",{status:500})}}
