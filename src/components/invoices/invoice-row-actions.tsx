"use client";

import { Copy, Download, Eye, Mail, MoreHorizontal, Printer } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { useBillnivo } from "@/providers/billnivo-provider";
import {
  FloatingActionMenu,
  floatingMenuItemClass,
} from "@/components/ui/floating-action-menu";
import {
  createInvoiceShareAction,
  prepareInvoiceEmailAction,
  recordInvoiceDeliveryAction,
} from "@/services/invoices/mutations";

export function InvoiceRowActions({ invoiceId }: { invoiceId: string }) {
  const { addToast } = useBillnivo();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);

  async function download() {
    setBusy("pdf");
    try {
      const result = await recordInvoiceDeliveryAction(invoiceId, "pdf");
      if (!result.ok) {
        addToast(result.message, "error");
        return;
      }
      window.location.href = `/invoices/${invoiceId}/pdf?format=a4`;
    } finally {
      setBusy(null);
      setOpen(false);
    }
  }

  async function copyLink() {
    setBusy("link");
    try {
      const result = await createInvoiceShareAction(invoiceId);
      if (!result.ok || !result.url) {
        addToast(result.message, "error");
        return;
      }
      await navigator.clipboard.writeText(result.url);
      addToast("Invoice link copied", "success", "A secure 7-day invoice link was copied.");
    } finally {
      setBusy(null);
      setOpen(false);
    }
  }

  async function email() {
    setBusy("email");
    try {
      const result = await prepareInvoiceEmailAction(invoiceId);
      if (!result.ok || !result.url) {
        addToast(result.message, "error");
        return;
      }
      addToast(
        "Email draft ready",
        "success",
        `Opening your email application for ${result.recipient ?? "the customer"}.`,
      );
      window.location.href = result.url;
    } finally {
      setBusy(null);
      setOpen(false);
    }
  }

  return (
    <div className="flex justify-end gap-1">
      <Link
        href={`/invoices/${invoiceId}`}
        title="View invoice"
        className="inline-flex size-8 items-center justify-center rounded-md border border-slate-200 text-slate-500 hover:bg-slate-50 hover:text-indigo-600 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-violet-300"
      >
        <Eye className="size-3.5" />
      </Link>

      <FloatingActionMenu
        open={open}
        onOpenChange={setOpen}
        width={200}
        trigger={
          <button
            type="button"
            onClick={() => setOpen((value) => !value)}
            className="inline-flex size-8 items-center justify-center rounded-md border border-slate-200 text-slate-500 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            aria-label="Invoice actions"
            aria-expanded={open}
          >
            <MoreHorizontal className="size-3.5" />
          </button>
        }
      >
        <Link href={`/invoices/${invoiceId}`} onClick={() => setOpen(false)} className={floatingMenuItemClass}>
          <Eye className="size-3.5" />View invoice
        </Link>
        <Link href={`/invoices/${invoiceId}/print`} target="_blank" onClick={() => setOpen(false)} className={floatingMenuItemClass}>
          <Printer className="size-3.5" />Print
        </Link>
        <button disabled={Boolean(busy)} onClick={() => void download()} className={floatingMenuItemClass}>
          <Download className="size-3.5" />Download PDF
        </button>
        <button disabled={Boolean(busy)} onClick={() => void email()} className={floatingMenuItemClass}>
          <Mail className="size-3.5" />Email invoice
        </button>
        <button disabled={Boolean(busy)} onClick={() => void copyLink()} className={floatingMenuItemClass}>
          <Copy className="size-3.5" />Copy secure link
        </button>
      </FloatingActionMenu>
    </div>
  );
}
