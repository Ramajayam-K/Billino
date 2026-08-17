"use server";

import { revalidatePath } from "next/cache";
import { buildAbsoluteUrl, createShareToken, hashShareToken } from "@/lib/invoices/share-token";
import { createClient } from "@/lib/supabase/server";
import { requirePosContext } from "@/services/pos/auth";
import { validateHoldBillPayload, validateQuickCustomer, validateSalePayload } from "@/validations/pos";
import type {
  ActionResult,
  CompletedSale,
  HoldBillPayload,
  PosCustomer,
  PosSalePayload,
} from "@/types/pos";

function friendlyDbError(message?: string) {
  const text = (message ?? "").toLowerCase();
  if (text.includes("insufficient stock")) return "Insufficient stock for one or more products.";
  if (text.includes("walk-in") && text.includes("credit")) return "Credit sales require a selected customer.";
  if (text.includes("payment") && text.includes("incomplete")) return "Payment is incomplete. Collect the remaining amount or add it as credit.";
  if (text.includes("price override")) return "You do not have permission to change the selling price.";
  if (text.includes("duplicate mobile")) return "This mobile number is already used by another customer.";
  if (text.includes("duplicate email")) return "This email address is already used by another customer.";
  if (text.includes("permission") || text.includes("not allowed")) return "You do not have permission to perform this action.";
  if (text.includes("held bill")) return "This held bill is no longer available.";
  return "Unable to complete the request. Please try again.";
}

export async function searchProductsAction(input: { query?: string; categoryId?: string | null; page?: number }) {
  const { searchPosProducts } = await import("@/services/pos/queries");
  try {
    return { ok: true, data: await searchPosProducts(input) };
  } catch (error) {
    console.error("POS product search action failed", error);
    return { ok: false, error: "Unable to search products." };
  }
}

export async function searchCustomersAction(query: string) {
  const { searchPosCustomers } = await import("@/services/pos/queries");
  try {
    return { ok: true, data: await searchPosCustomers(query) };
  } catch (error) {
    console.error("POS customer search action failed", error);
    return { ok: false, error: "Unable to search customers." };
  }
}

export async function quickAddCustomerAction(input: { name: string; mobile?: string; email?: string }): Promise<ActionResult<PosCustomer>> {
  await requirePosContext("sale");
  const parsed = validateQuickCustomer(input);
  if (!parsed.success) return { ok: false, error: "Please correct the highlighted fields.", fieldErrors: parsed.errors };

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("billnivo_pos_quick_add_customer", {
    p_name: parsed.data.name,
    p_mobile: parsed.data.mobile,
    p_email: parsed.data.email,
  });

  if (error) {
    console.error("Quick add customer failed", error);
    return { ok: false, error: friendlyDbError(error.message) };
  }

  return { ok: true, data: data as PosCustomer };
}

export async function holdBillAction(input: HoldBillPayload): Promise<ActionResult<{ invoiceId: string; invoiceNumber: string }>> {
  await requirePosContext("hold");
  const parsed = validateHoldBillPayload(input);
  if (!parsed.success) return { ok: false, error: "Please correct the bill before holding it.", fieldErrors: parsed.errors };

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("billnivo_hold_bill", {
    p_customer_id: parsed.data.customerId,
    p_items: parsed.data.items.map((item) => ({
      product_id: item.productId,
      quantity: item.quantity,
      unit_price: item.unitPrice,
      discount_percent: item.discountPercent,
    })),
    p_invoice_discount: parsed.data.invoiceDiscount,
    p_notes: parsed.data.notes ?? null,
    p_existing_invoice_id: parsed.data.heldInvoiceId,
  });

  if (error) {
    console.error("Hold bill failed", error);
    return { ok: false, error: friendlyDbError(error.message) };
  }

  revalidatePath("/sales/pos");
  return {
    ok: true,
    data: {
      invoiceId: String((data as { invoice_id: string }).invoice_id),
      invoiceNumber: String((data as { invoice_number: string }).invoice_number),
    },
  };
}

export async function completeSaleAction(input: PosSalePayload): Promise<ActionResult<CompletedSale>> {
  await requirePosContext("sale");
  const parsed = validateSalePayload(input);
  if (!parsed.success) return { ok: false, error: "Please correct the bill before completing the sale.", fieldErrors: parsed.errors };

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("billnivo_complete_sale", {
    p_customer_id: parsed.data.customerId,
    p_items: parsed.data.items.map((item) => ({
      product_id: item.productId,
      quantity: item.quantity,
      unit_price: item.unitPrice,
      discount_percent: item.discountPercent,
    })),
    p_invoice_discount: parsed.data.invoiceDiscount,
    p_payments: parsed.data.payments.map((payment) => ({
      method: payment.method,
      amount: payment.amount,
      reference_number: payment.referenceNumber ?? null,
    })),
    p_notes: parsed.data.notes ?? null,
    p_held_invoice_id: parsed.data.heldInvoiceId,
  });

  if (error) {
    console.error("Complete sale failed", error);
    return { ok: false, error: friendlyDbError(error.message) };
  }

  revalidatePath("/sales/pos");
  revalidatePath("/inventory");
  revalidatePath("/customers");
  return { ok: true, data: data as CompletedSale };
}

export async function getHeldBillsAction() {
  const { getHeldBills } = await import("@/services/pos/queries");
  try {
    return { ok: true, data: await getHeldBills() };
  } catch (error) {
    console.error("Held bills action failed", error);
    return { ok: false, error: "Unable to load held bills." };
  }
}

export async function getHeldBillAction(invoiceId: string) {
  const { getHeldBillDetail } = await import("@/services/pos/queries");
  try {
    const data = await getHeldBillDetail(invoiceId);
    return data ? { ok: true, data } : { ok: false, error: "Held bill not found." };
  } catch (error) {
    console.error("Held bill detail action failed", error);
    return { ok: false, error: "Unable to resume held bill." };
  }
}

export async function cancelHeldBillAction(invoiceId: string): Promise<ActionResult> {
  await requirePosContext("hold");
  const supabase = await createClient();
  const { error } = await supabase.rpc("billnivo_cancel_held_bill", { p_invoice_id: invoiceId });
  if (error) {
    console.error("Cancel held bill failed", error);
    return { ok: false, error: friendlyDbError(error.message) };
  }
  revalidatePath("/sales/pos");
  return { ok: true };
}

export async function getRecentBillsAction() {
  const { getRecentBills } = await import("@/services/pos/queries");
  try {
    return { ok: true, data: await getRecentBills() };
  } catch (error) {
    console.error("Recent bills action failed", error);
    return { ok: false, error: "Unable to load recent bills." };
  }
}

async function preparePosInvoiceShare(invoiceId: string, deliveryType: "whatsapp" | "email", recipient: string, message: string) {
  const context = await requirePosContext("read");
  const supabase = await createClient();
  const token = createShareToken();
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
  const shareUrl = buildAbsoluteUrl(`/invoice-share/${invoiceId}?token=${encodeURIComponent(token)}`);
  const pdfUrl = buildAbsoluteUrl(`/invoice-share/${invoiceId}/pdf?token=${encodeURIComponent(token)}&format=a4`);
  const { data, error } = await supabase.rpc("billnivo_prepare_invoice_delivery", {
    p_invoice_id: invoiceId,
    p_delivery_type: deliveryType,
    p_recipient: recipient,
    p_message: message,
    p_share_token_hash: hashShareToken(token),
    p_share_expires_at: expiresAt,
    p_document_included: true,
    p_link_included: true,
  });
  if (error) {
    console.error("Prepare POS invoice delivery failed", error);
    return { ok: false as const, error: "Unable to prepare invoice delivery." };
  }
  return { ok: true as const, data: { shareUrl, pdfUrl, deliveryId: String(data), shopId: context.shopId } };
}

export async function prepareWhatsAppInvoiceAction(invoiceId: string): Promise<ActionResult<{ url: string }>> {
  await requirePosContext("read");
  const { getInvoiceDetail } = await import("@/services/pos/queries");
  const invoice = await getInvoiceDetail(invoiceId);
  if (!invoice) return { ok: false, error: "Invoice not found." };
  if (!invoice.customer?.mobile) return { ok: false, error: "This customer does not have a mobile number." };
  const normalized = invoice.customer.mobile.replace(/\D/g, "");
  if (normalized.length < 7) return { ok: false, error: "Customer mobile number is invalid." };
  const baseMessage = `Thank you for shopping with ${invoice.shop.name}. Your invoice ${invoice.invoice_number} for INR ${Number(invoice.total_amount).toFixed(2)} is ready.`;
  const prepared = await preparePosInvoiceShare(invoiceId, "whatsapp", invoice.customer.mobile, baseMessage);
  if (!prepared.ok) return prepared;
  const message = `${baseMessage}\n\nView invoice: ${prepared.data.shareUrl}\nDownload PDF: ${prepared.data.pdfUrl}`;
  return { ok: true, data: { url: `https://wa.me/${normalized}?text=${encodeURIComponent(message)}` } };
}

export async function prepareEmailInvoiceAction(invoiceId: string): Promise<ActionResult<{ url?: string; sent?: boolean }>> {
  await requirePosContext("read");
  const { getInvoiceDetail } = await import("@/services/pos/queries");
  const invoice = await getInvoiceDetail(invoiceId);
  if (!invoice) return { ok: false, error: "Invoice not found." };
  const email = invoice.customer?.email?.trim();
  if (!email) return { ok: false, error: "This customer does not have an email address." };

  const subject = `Invoice ${invoice.invoice_number} from ${invoice.shop.name}`;
  const baseMessage = `Hello ${invoice.customer?.name ?? "Customer"},\n\nYour invoice ${invoice.invoice_number} for INR ${Number(invoice.total_amount).toFixed(2)} is ready.`;
  const prepared = await preparePosInvoiceShare(invoiceId, "email", email, baseMessage);
  if (!prepared.ok) return prepared;
  const body = `${baseMessage}\n\nView invoice: ${prepared.data.shareUrl}\nDownload PDF: ${prepared.data.pdfUrl}\n\nThank you for your business.`;

  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.INVOICE_EMAIL_FROM;
  if (apiKey && from) {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from,
        to: [email],
        subject,
        html: `<div style="font-family:Arial,sans-serif;max-width:620px;margin:auto"><h2>${subject}</h2><p>Your Billnivo invoice is ready.</p><p><a href="${prepared.data.shareUrl}" style="display:inline-block;padding:12px 18px;background:#5b35f5;color:white;text-decoration:none;border-radius:8px">View Invoice</a></p><p><a href="${prepared.data.pdfUrl}">Download PDF</a></p><p>Thank you for your business.</p></div>`,
      }),
      cache: "no-store",
    });
    if (response.ok) return { ok: true, data: { sent: true } };
    console.error("POS invoice email provider failed", await response.text());
  }

  const mailto = `mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  return { ok: true, data: { url: mailto, sent: false } };
}
