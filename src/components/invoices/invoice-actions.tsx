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
