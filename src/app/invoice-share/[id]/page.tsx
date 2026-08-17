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
