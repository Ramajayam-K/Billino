"use server";

import crypto from "node:crypto";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { buildAbsoluteUrl, createShareToken, hashShareToken } from "@/lib/invoices/share-token";
import { requireInvoiceContext } from "@/services/invoices/auth";
import { validateWhatsAppInvoice } from "@/validations/invoice-delivery";
import type { InvoiceActionResult, WhatsAppInvoiceInput } from "@/types/invoice-delivery";

function friendly(error: unknown, fallback: string) {
  const message = error instanceof Error ? error.message : String(error ?? "");
  const lower = message.toLowerCase();
  if (lower.includes("permission") || lower.includes("row-level security")) return "You do not have permission to perform this action.";
  if (lower.includes("invoice not found")) return "Invoice could not be found.";
  if (lower.includes("mobile")) return "Enter a valid WhatsApp mobile number.";
  return fallback;
}

async function ensureInvoiceOwned(invoiceId: string) {
  const context = await requireInvoiceContext("deliver");
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("invoices")
    .select("id,invoice_number,customer_id,customers(email,name)")
    .eq("shop_id", context.shopId)
    .eq("id", invoiceId)
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new Error("Invoice not found.");
  return { context, supabase, invoice: data };
}

export async function createInvoiceShareAction(invoiceId: string): Promise<InvoiceActionResult> {
  try {
    const { context, supabase } = await ensureInvoiceOwned(invoiceId);
    const token = createShareToken();
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
    const { data, error } = await supabase.from("invoice_deliveries").insert({
      shop_id: context.shopId,
      invoice_id: invoiceId,
      delivery_type: "pdf",
      recipient: null,
      message: "Secure invoice share link generated",
      status: "sent",
      provider_message_id: `share_${crypto.randomUUID()}`,
      sent_at: new Date().toISOString(),
      share_token_hash: hashShareToken(token),
      share_expires_at: expiresAt,
      document_included: false,
      link_included: true,
    }).select("id").single();
    if (error) throw error;
    revalidatePath(`/invoices/${invoiceId}`);
    return { ok: true, message: "Secure invoice link created.", url: buildAbsoluteUrl(`/invoice-share/${invoiceId}?token=${encodeURIComponent(token)}`), deliveryId: data.id };
  } catch (error) {
    console.error("Create invoice share failed", error);
    return { ok: false, message: friendly(error, "Unable to create invoice link.") };
  }
}

export async function prepareInvoiceEmailAction(invoiceId: string): Promise<InvoiceActionResult> {
  try {
    const { supabase, invoice } = await ensureInvoiceOwned(invoiceId);
    const customer = Array.isArray(invoice.customers) ? invoice.customers[0] : invoice.customers;
    const email = (customer as { email?: string | null; name?: string | null } | null)?.email?.trim();
    const customerName = (customer as { name?: string | null } | null)?.name ?? "Customer";
    if (!email) return { ok: false, message: "This customer does not have an email address." };

    const token = createShareToken();
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
    const shareUrl = buildAbsoluteUrl(`/invoice-share/${invoice.id}?token=${encodeURIComponent(token)}`);
    const pdfUrl = buildAbsoluteUrl(`/invoice-share/${invoice.id}/pdf?token=${encodeURIComponent(token)}&format=a4`);
    const subject = `Invoice ${invoice.invoice_number}`;
    const plainBody = `Hello ${customerName},\n\nYour Billnivo invoice ${invoice.invoice_number} is ready.\n\nView invoice: ${shareUrl}\nDownload PDF: ${pdfUrl}\n\nThis secure link expires in 7 days.`;

    const { data: deliveryId, error } = await supabase.rpc("billnivo_prepare_invoice_delivery", {
      p_invoice_id: invoice.id,
      p_delivery_type: "email",
      p_recipient: email,
      p_message: plainBody,
      p_share_token_hash: hashShareToken(token),
      p_share_expires_at: expiresAt,
      p_document_included: true,
      p_link_included: true,
    });
    if (error) throw error;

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
          html: `<div style="font-family:Arial,sans-serif;max-width:620px;margin:auto"><h2>${subject}</h2><p>Hello ${customerName},</p><p>Your invoice is ready.</p><p><a href="${shareUrl}" style="display:inline-block;padding:12px 18px;background:#5b35f5;color:#fff;text-decoration:none;border-radius:8px">View Invoice</a></p><p><a href="${pdfUrl}">Download PDF</a></p><p>This secure link expires in 7 days.</p></div>`,
        }),
        cache: "no-store",
      });
      if (response.ok) {
        await supabase.from("invoice_deliveries").update({ status: "sent", sent_at: new Date().toISOString() }).eq("id", String(deliveryId));
        revalidatePath(`/invoices/${invoice.id}`); revalidatePath("/invoices");
        return { ok: true, message: "Invoice sent successfully by email.", deliveryId: String(deliveryId), recipient: email };
      }
      console.error("Invoice email provider failed", await response.text());
    }

    const mailto = `mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(plainBody)}`;
    revalidatePath(`/invoices/${invoice.id}`); revalidatePath("/invoices");
    return { ok: true, message: "Email draft prepared.", url: mailto, deliveryId: String(deliveryId), recipient: email };
  } catch (error) {
    console.error("Prepare invoice email failed", error);
    return { ok: false, message: friendly(error, "Unable to prepare invoice email.") };
  }
}

export async function recordInvoiceDeliveryAction(invoiceId: string, type: "print" | "pdf"): Promise<InvoiceActionResult> {
  try {
    const { context, supabase } = await ensureInvoiceOwned(invoiceId);
    const { error } = await supabase.from("invoice_deliveries").insert({ shop_id: context.shopId, invoice_id: invoiceId, delivery_type: type, recipient: null, message: type === "print" ? "Print dialog opened" : "Invoice PDF generated", status: "sent", sent_at: new Date().toISOString(), document_included: type === "pdf", link_included: false });
    if (error) throw error;
    revalidatePath(`/invoices/${invoiceId}`);
    return { ok: true, message: type === "print" ? "Print dialog opened." : "PDF generated successfully." };
  } catch (error) {
    return { ok: false, message: friendly(error, "Unable to record invoice action.") };
  }
}

async function graphSend(to: string, payload: Record<string, unknown>) {
  const accessToken = process.env.WHATSAPP_ACCESS_TOKEN;
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID;
  const version = process.env.WHATSAPP_GRAPH_API_VERSION;
  if (!accessToken || !phoneNumberId || !version) throw new Error("WhatsApp Business API is not configured on the server.");
  const response = await fetch(`https://graph.facebook.com/${version}/${phoneNumberId}/messages`, { method: "POST", headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" }, body: JSON.stringify({ messaging_product: "whatsapp", recipient_type: "individual", to: to.replace(/^\+/, ""), ...payload }), cache: "no-store" });
  const result = (await response.json()) as { messages?: Array<{ id?: string }>; error?: { message?: string } };
  if (!response.ok) throw new Error(result.error?.message || "WhatsApp provider rejected the request.");
  return result.messages?.[0]?.id ?? null;
}

export async function sendInvoiceWhatsAppAction(input: WhatsAppInvoiceInput): Promise<InvoiceActionResult> {
  let deliveryId: string | null = null;
  try {
    const parsed = validateWhatsAppInvoice(input);
    if (!parsed.data) return { ok: false, message: "Please correct the highlighted fields.", fieldErrors: parsed.errors };
    const { context, supabase, invoice } = await ensureInvoiceOwned(parsed.data.invoiceId);
    const token = createShareToken(); const tokenHash = hashShareToken(token); const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
    const shareUrl = buildAbsoluteUrl(`/invoice-share/${invoice.id}?token=${encodeURIComponent(token)}`);
    const pdfUrl = buildAbsoluteUrl(`/invoice-share/${invoice.id}/pdf?token=${encodeURIComponent(token)}&format=a4`);
    const { data: delivery, error: insertError } = await supabase.from("invoice_deliveries").insert({ shop_id: context.shopId, invoice_id: invoice.id, delivery_type: "whatsapp", recipient: parsed.data.mobile, message: parsed.data.message, status: "processing", share_token_hash: tokenHash, share_expires_at: expiresAt, document_included: parsed.data.attachPdf, link_included: parsed.data.sendLink }).select("id").single();
    if (insertError) throw insertError; deliveryId = delivery.id;
    const body = parsed.data.sendLink ? `${parsed.data.message}\n\nInvoice: ${shareUrl}` : parsed.data.message;
    const providerMessageId = parsed.data.attachPdf ? await graphSend(parsed.data.mobile, { type: "document", document: { link: pdfUrl, filename: `${invoice.invoice_number}.pdf`, caption: body.slice(0, 1024) } }) : await graphSend(parsed.data.mobile, { type: "text", text: { preview_url: true, body } });
    const { error: updateError } = await supabase.from("invoice_deliveries").update({ status: "sent", provider_message_id: providerMessageId, sent_at: new Date().toISOString(), error_message: null }).eq("shop_id", context.shopId).eq("id", delivery.id);
    if (updateError) throw updateError;
    revalidatePath(`/invoices/${invoice.id}`); revalidatePath("/invoices");
    return { ok: true, message: "Invoice sent successfully via WhatsApp.", url: shareUrl, deliveryId: delivery.id };
  } catch (error) {
    console.error("WhatsApp invoice send failed", error);
    if (deliveryId) {
      try {
        const { context } = await requireInvoiceContext("deliver"); const supabase = await createClient();
        await supabase.from("invoice_deliveries").update({ status: "failed", error_message: error instanceof Error ? error.message.slice(0, 500) : "Unknown provider error" }).eq("shop_id", context.shopId).eq("id", deliveryId);
      } catch (secondary) { console.error("Unable to mark WhatsApp delivery failed", secondary); }
    }
    return { ok: false, message: friendly(error, "Unable to send invoice via WhatsApp. Please try again.") };
  }
}
