import { ModernInvoiceBill } from "@/components/invoices/modern-invoice-bill";
import type { InvoiceDetail } from "@/types/invoice-delivery";

export function InvoicePreview({ invoice }: { invoice: InvoiceDetail }) {
  return <ModernInvoiceBill invoice={invoice} />;
}
