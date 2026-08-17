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
