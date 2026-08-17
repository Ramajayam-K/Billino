"use server";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requirePaymentContext } from "@/services/payments/auth";
import { validateReceivePayment } from "@/validations/payment";
import type { PaymentActionResult, ReceivePaymentValues } from "@/types/payment";

function friendly(error: { code?: string; message?: string } | null, fallback: string) {
  const m = error?.message?.toLowerCase() ?? "";
  if (error?.code === "42501" || m.includes("permission")) return "You do not have permission to perform this action.";
  if (m.includes("invoice not found")) return "The selected invoice could not be found.";
  if (m.includes("invoice has no outstanding")) return "This invoice has no outstanding balance.";
  if (m.includes("payment exceeds")) return "Payment cannot exceed the selected invoice outstanding amount.";
  if (m.includes("duplicate payment request")) return "This payment was already processed. Refresh before trying again.";
  if (m.includes("customer mismatch")) return "The selected invoice does not belong to this customer.";
  return fallback;
}

export async function receivePaymentAction(values: ReceivePaymentValues): Promise<PaymentActionResult> {
  try {
    const context = await requirePaymentContext("receive");
    const parsed = validateReceivePayment(values);
    if (!parsed.data) return { ok: false, message: "Please correct the highlighted fields.", fieldErrors: parsed.errors };
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("billnivo_receive_payment", {
      p_shop_id: context.shopId,
      p_customer_id: parsed.data.customerId,
      p_invoice_id: parsed.data.invoiceId,
      p_payment_date: parsed.data.paymentDate,
      p_payment_lines: parsed.data.payments.map((line) => ({ method: line.method, amount: line.amount, reference_number: line.referenceNumber?.trim() || null })),
      p_notes: parsed.data.notes,
      p_idempotency_key: parsed.data.requestKey,
    });
    if (error) { console.error("Receive payment failed", { code: error.code, message: error.message }); return { ok: false, message: friendly(error, "Payment could not be completed. Please try again.") }; }
    const row = Array.isArray(data) ? data[0] : data;
    revalidatePath("/payments"); revalidatePath(`/customers/${parsed.data.customerId}`);
    return { ok: true, id: row?.payment_id, receiptNumber: row?.receipt_number, message: "Payment recorded successfully" };
  } catch (error) {
    console.error("Receive payment action failed", error);
    return { ok: false, message: error instanceof Error ? error.message : "Payment could not be completed." };
  }
}

export async function searchPaymentCustomersAction(query: string) {
  try {
    const context = await requirePaymentContext("read");
    const supabase = await createClient();
    const term = query.replace(/[%,]/g, " ").trim();
    if (term.length < 2) return { ok: true as const, customers: [] };
    const { data, error } = await supabase.rpc("billnivo_payment_customer_search", { p_shop_id: context.shopId, p_search: term, p_limit: 15 });
    if (error) throw error;
    return { ok: true as const, customers: data ?? [] };
  } catch (error) { console.error("Payment customer search action failed", error); return { ok: false as const, customers: [], message: "Unable to search customers." }; }
}

export async function loadOutstandingInvoicesAction(customerId: string) {
  try {
    const context = await requirePaymentContext("read");
    const supabase = await createClient();
    const { data, error } = await supabase.from("invoices").select("id,invoice_number,invoice_date,total_amount,paid_amount,due_amount,payment_status").eq("shop_id", context.shopId).eq("customer_id", customerId).eq("status", "completed").gt("due_amount", 0).order("invoice_date", { ascending: true }).limit(100);
    if (error) throw error;
    return { ok: true as const, invoices: data ?? [] };
  } catch (error) { console.error("Outstanding invoice action failed", error); return { ok: false as const, invoices: [], message: "Unable to load outstanding invoices." }; }
}
