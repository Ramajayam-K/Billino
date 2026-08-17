import type { PrintFormat, WhatsAppInvoiceInput } from "@/types/invoice-delivery";

export function normalizeWhatsAppMobile(value: string) {
  const raw = value.trim().replace(/[\s()-]/g, "");
  if (!raw) return null;
  if (raw.startsWith("+")) {
    const digits = raw.slice(1);
    return /^\d{10,15}$/.test(digits) ? `+${digits}` : null;
  }
  if (/^\d{10}$/.test(raw)) return `+91${raw}`;
  if (/^\d{11,15}$/.test(raw)) return `+${raw}`;
  return null;
}

export function validateWhatsAppInvoice(input: WhatsAppInvoiceInput) {
  const errors: Record<string, string> = {};
  const invoiceId = input.invoiceId?.trim();
  const mobile = normalizeWhatsAppMobile(input.mobile ?? "");
  const message = (input.message ?? "").trim();

  if (!invoiceId) errors.invoiceId = "Invoice is required.";
  if (!mobile) errors.mobile = "Enter a valid mobile number with country code.";
  if (!message) errors.message = "Message is required.";
  if (message.length > 1000) errors.message = "Message must be 1000 characters or less.";
  if (!input.sendLink && !input.attachPdf) errors.delivery = "Select invoice link or PDF attachment.";

  if (Object.keys(errors).length) return { data: null, errors };
  return {
    data: {
      invoiceId,
      mobile: mobile!,
      message,
      sendLink: Boolean(input.sendLink),
      attachPdf: Boolean(input.attachPdf),
    },
    errors: {},
  };
}

export function isPrintFormat(value: string | null | undefined): value is PrintFormat {
  return value === "a4" || value === "a5" || value === "80mm" || value === "58mm";
}
