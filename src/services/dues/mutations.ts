"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireDueContext } from "@/services/dues/auth";
import { validateCustomerPayment, validateReminder, validateSupplierPayment } from "@/validations/dues";
import type { DueActionResult, ReceiveCustomerPaymentValues, ReminderValues, SupplierPaymentValues } from "@/types/dues";

function friendly(error: unknown, fallback: string) {
  const message = error instanceof Error ? error.message : String(error ?? "");
  const lower = message.toLowerCase();
  if (lower.includes("permission") || lower.includes("row-level security")) return "You do not have permission to perform this action.";
  if (lower.includes("exceeds") || lower.includes("greater than balance")) return "Payment cannot exceed the outstanding balance.";
  if (lower.includes("no outstanding")) return "This invoice has no outstanding balance.";
  if (lower.includes("cancelled purchase")) return "A payment cannot be recorded against a cancelled purchase.";
  if (lower.includes("invoice not found")) return "The selected invoice could not be found.";
  if (lower.includes("purchase not found")) return "The selected purchase could not be found.";
  if (lower.includes("mobile")) return "Enter a valid WhatsApp mobile number.";
  return fallback;
}

export async function receiveCustomerDuePaymentAction(values: ReceiveCustomerPaymentValues): Promise<DueActionResult> {
  try {
    const context = await requireDueContext("customer_payment");
    const parsed = validateCustomerPayment(values);
    if (!parsed.data) return { ok: false, message: "Please correct the highlighted fields.", fieldErrors: parsed.errors };
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("billnivo_receive_payment", {
      p_shop_id: context.shopId,
      p_customer_id: parsed.data.customerId,
      p_invoice_id: parsed.data.invoiceId,
      p_payment_date: new Date().toISOString(),
      p_payment_lines: [{ method: parsed.data.method, amount: parsed.data.amount, reference_number: parsed.data.reference || null }],
      p_notes: parsed.data.notes || null,
      p_idempotency_key: parsed.data.requestKey,
    });
    if (error) { console.error("Receive due payment failed", error); return { ok: false, message: friendly(error, "Payment could not be completed. Please try again.") }; }
    const row = Array.isArray(data) ? data[0] : data;
    revalidatePath("/payments"); revalidatePath("/payments/dues"); revalidatePath(`/payments/dues/customers/${parsed.data.customerId}`); revalidatePath(`/customers/${parsed.data.customerId}`);
    return { ok: true, id: row?.payment_id, receiptNumber: row?.receipt_number, message: "Payment recorded successfully." };
  } catch (error) {
    console.error("Receive customer due payment action failed", error);
    return { ok: false, message: friendly(error, "Payment could not be completed.") };
  }
}

export async function makeSupplierDuePaymentAction(values: SupplierPaymentValues): Promise<DueActionResult> {
  try {
    const context = await requireDueContext("supplier_payment");
    const parsed = validateSupplierPayment(values);
    if (!parsed.data) return { ok: false, message: "Please correct the highlighted fields.", fieldErrors: parsed.errors };
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("billnivo_record_supplier_payment", {
      p_shop_id: context.shopId,
      p_purchase_id: parsed.data.purchaseId,
      p_amount: parsed.data.amount,
      p_payment_method: parsed.data.method,
      p_reference_number: parsed.data.reference || null,
      p_payment_date: new Date().toISOString().slice(0, 10),
      p_notes: parsed.data.notes || null,
    });
    if (error) { console.error("Supplier due payment failed", error); return { ok: false, message: friendly(error, "Supplier payment could not be completed. Please try again.") }; }
    revalidatePath("/payments/dues"); revalidatePath(`/payments/dues/suppliers/${parsed.data.supplierId}`); revalidatePath(`/purchases/${parsed.data.purchaseId}`);
    return { ok: true, id: String(data ?? ""), message: "Supplier payment recorded successfully." };
  } catch (error) {
    console.error("Supplier due payment action failed", error);
    return { ok: false, message: friendly(error, "Supplier payment could not be completed.") };
  }
}

async function graphSend(to: string, body: string) {
  const accessToken = process.env.WHATSAPP_ACCESS_TOKEN;
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID;
  const version = process.env.WHATSAPP_GRAPH_API_VERSION;
  if (!accessToken || !phoneNumberId || !version) throw new Error("WhatsApp Business API is not configured on the server.");
  const response = await fetch(`https://graph.facebook.com/${version}/${phoneNumberId}/messages`, {
    method: "POST",
    headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
    body: JSON.stringify({ messaging_product: "whatsapp", recipient_type: "individual", to: to.replace(/^\+/, ""), type: "text", text: { preview_url: false, body } }),
    cache: "no-store",
  });
  const result = (await response.json()) as { messages?: Array<{ id?: string }>; error?: { message?: string } };
  if (!response.ok) throw new Error(result.error?.message || "WhatsApp provider rejected the request.");
  return result.messages?.[0]?.id ?? null;
}

export async function sendDueReminderAction(values: ReminderValues): Promise<DueActionResult> {
  let deliveryId: string | null = null;
  try {
    const context = await requireDueContext("reminder");
    const parsed = validateReminder(values);
    if (!parsed.data) return { ok: false, message: "Please correct the highlighted fields.", fieldErrors: parsed.errors };
    const supabase = await createClient();
    const { data: invoice, error: invoiceError } = await supabase.from("invoices")
      .select("id,invoice_number,customer_id,due_amount,status")
      .eq("shop_id", context.shopId).eq("id", parsed.data.invoiceId).eq("customer_id", parsed.data.customerId).maybeSingle();
    if (invoiceError) throw invoiceError;
    if (!invoice) throw new Error("Invoice not found.");
    if (invoice.status !== "completed" || Number(invoice.due_amount) <= 0) throw new Error("Invoice has no outstanding balance.");

    const { data: delivery, error: insertError } = await supabase.from("invoice_deliveries").insert({
      shop_id: context.shopId,
      invoice_id: invoice.id,
      delivery_type: "whatsapp",
      purpose: "payment_reminder",
      recipient: parsed.data.mobile,
      message: parsed.data.message,
      status: "processing",
    }).select("id").single();
    if (insertError) throw insertError;
    deliveryId = delivery.id;

    const providerMessageId = await graphSend(parsed.data.mobile, parsed.data.message);
    const { error: updateError } = await supabase.from("invoice_deliveries").update({
      status: "sent", provider_message_id: providerMessageId, sent_at: new Date().toISOString(), error_message: null,
    }).eq("shop_id", context.shopId).eq("id", delivery.id);
    if (updateError) throw updateError;
    revalidatePath("/payments/dues"); revalidatePath(`/payments/dues/customers/${parsed.data.customerId}`);
    return { ok: true, id: delivery.id, message: "Reminder sent successfully." };
  } catch (error) {
    console.error("Due reminder send failed", error);
    if (deliveryId) {
      try {
        const context = await requireDueContext("reminder");
        const supabase = await createClient();
        await supabase.from("invoice_deliveries").update({ status: "failed", error_message: error instanceof Error ? error.message.slice(0, 500) : "Unknown provider error" }).eq("shop_id", context.shopId).eq("id", deliveryId);
      } catch (secondary) { console.error("Unable to mark reminder failed", secondary); }
    }
    return { ok: false, message: friendly(error, "Unable to send reminder. Please try again.") };
  }
}

export async function loadCustomerDueInvoicesAction(customerId: string) {
  try {
    const context = await requireDueContext("read");
    const supabase = await createClient();
    const [{ data: customer, error: customerError }, { data: invoices, error: invoiceError }] = await Promise.all([
      supabase.from("customers").select("id,name,mobile,email").eq("shop_id", context.shopId).eq("id", customerId).maybeSingle(),
      supabase.from("invoices").select("id,invoice_number,invoice_date,due_date,total_amount,paid_amount,due_amount,payment_status").eq("shop_id", context.shopId).eq("customer_id", customerId).eq("status", "completed").gt("due_amount", 0).order("due_date", { ascending: true, nullsFirst: false }).limit(100),
    ]);
    if (customerError) throw customerError; if (invoiceError) throw invoiceError;
    if (!customer) return { ok: false as const, customer: null, invoices: [], message: "Customer not found." };
    return { ok: true as const, customer, invoices: invoices ?? [] };
  } catch (error) { console.error("Load customer due invoices failed", error); return { ok: false as const, customer: null, invoices: [], message: "Unable to load customer dues." }; }
}

export async function loadSupplierDuePurchasesAction(supplierId: string) {
  try {
    const context = await requireDueContext("read");
    const supabase = await createClient();
    const [{ data: supplier, error: supplierError }, { data: purchases, error: purchaseError }] = await Promise.all([
      supabase.from("suppliers").select("id,name,mobile,email").eq("shop_id", context.shopId).eq("id", supplierId).maybeSingle(),
      supabase.from("purchases").select("id,purchase_number,purchase_date,due_date,total_amount,paid_amount,due_amount,payment_status").eq("shop_id", context.shopId).eq("supplier_id", supplierId).neq("status", "cancelled").gt("due_amount", 0).order("due_date", { ascending: true, nullsFirst: false }).limit(100),
    ]);
    if (supplierError) throw supplierError; if (purchaseError) throw purchaseError;
    if (!supplier) return { ok: false as const, supplier: null, purchases: [], message: "Supplier not found." };
    return { ok: true as const, supplier, purchases: purchases ?? [] };
  } catch (error) { console.error("Load supplier due purchases failed", error); return { ok: false as const, supplier: null, purchases: [], message: "Unable to load supplier payables." }; }
}
