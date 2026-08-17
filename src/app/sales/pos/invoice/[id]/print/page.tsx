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
