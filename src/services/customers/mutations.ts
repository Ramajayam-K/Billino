"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireCustomerContext } from "@/services/customers/auth";
import { validateCustomer, validateReceivePayment } from "@/validations/customer";
import type { CustomerActionResult, CustomerFormValues, ReceivePaymentValues } from "@/types/customer";

function friendlyError(error: { code?: string; message?: string } | null, fallback: string) {
  const message = error?.message?.toLowerCase() ?? "";
  if (error?.code === "42501" || message.includes("permission denied")) return "You do not have permission to perform this action.";
  if (error?.code === "23505" && message.includes("mobile")) return "This mobile number is already used by another customer.";
  if (error?.code === "23505" && message.includes("email")) return "This email address is already used by another customer.";
  if (message.includes("payment exceeds outstanding")) return "Payment cannot exceed the customer's outstanding balance.";
  if (message.includes("invoice payment exceeds due")) return "Payment cannot exceed the selected invoice due amount.";
  if (message.includes("invoice not found")) return "The selected invoice could not be found.";
  if (message.includes("inactive customer")) return "Payments cannot be recorded for an inactive customer.";
  return fallback;
}

async function duplicateCheck(shopId: string, id: string | null, mobile: string | null, email: string | null) {
  const supabase = await createClient();
  if (mobile) {
    let query = supabase.from("customers").select("id").eq("shop_id", shopId).eq("mobile", mobile).limit(1);
    if (id) query = query.neq("id", id);
    const { data, error } = await query;
    if (error) throw error;
    if (data?.length) return { field: "mobile" as const, message: "This mobile number already exists." };
  }
  if (email) {
    let query = supabase.from("customers").select("id").eq("shop_id", shopId).ilike("email", email).limit(1);
    if (id) query = query.neq("id", id);
    const { data, error } = await query;
    if (error) throw error;
    if (data?.length) return { field: "email" as const, message: "This email address already exists." };
  }
  return null;
}

export async function createCustomerAction(values: CustomerFormValues): Promise<CustomerActionResult> {
  try {
    const context = await requireCustomerContext("write");
    const parsed = validateCustomer(values);
    if (!parsed.data) return { ok: false, message: "Please correct the highlighted fields.", fieldErrors: parsed.errors };

    const duplicate = await duplicateCheck(context.shopId, null, parsed.data.mobile, parsed.data.email);
    if (duplicate) return { ok: false, message: duplicate.message, fieldErrors: { [duplicate.field]: duplicate.message } };

    const supabase = await createClient();
    const { data, error } = await supabase
      .from("customers")
      .insert({ shop_id: context.shopId, ...parsed.data })
      .select("id")
      .single();

    if (error || !data) {
      console.error("Create customer failed", error);
      return { ok: false, message: friendlyError(error, "Unable to save customer. Please try again.") };
    }

    revalidatePath("/customers");
    return { ok: true, id: data.id, message: "Customer added successfully" };
  } catch (error) {
    console.error("Create customer action failed", error);
    return { ok: false, message: error instanceof Error ? error.message : "Unable to save customer." };
  }
}

export async function updateCustomerAction(id: string, values: CustomerFormValues): Promise<CustomerActionResult> {
  try {
    const context = await requireCustomerContext("write");
    const parsed = validateCustomer(values);
    if (!parsed.data) return { ok: false, message: "Please correct the highlighted fields.", fieldErrors: parsed.errors };

    const duplicate = await duplicateCheck(context.shopId, id, parsed.data.mobile, parsed.data.email);
    if (duplicate) return { ok: false, message: duplicate.message, fieldErrors: { [duplicate.field]: duplicate.message } };

    const supabase = await createClient();
    const { error } = await supabase.from("customers").update(parsed.data).eq("shop_id", context.shopId).eq("id", id);
    if (error) {
      console.error("Update customer failed", error);
      return { ok: false, message: friendlyError(error, "Unable to update customer. Please try again.") };
    }

    revalidatePath("/customers");
    revalidatePath(`/customers/${id}`);
    return { ok: true, id, message: "Customer updated successfully" };
  } catch (error) {
    console.error("Update customer action failed", error);
    return { ok: false, message: error instanceof Error ? error.message : "Unable to update customer." };
  }
}

export async function archiveCustomerAction(id: string): Promise<CustomerActionResult> {
  try {
    const context = await requireCustomerContext("archive");
    const supabase = await createClient();
    const { error } = await supabase.from("customers").update({ is_active: false }).eq("shop_id", context.shopId).eq("id", id);
    if (error) throw error;
    revalidatePath("/customers");
    revalidatePath(`/customers/${id}`);
    return { ok: true, id, message: "Customer archived successfully" };
  } catch (error) {
    console.error("Archive customer failed", error);
    return { ok: false, message: error instanceof Error ? error.message : "Unable to archive customer." };
  }
}

export async function restoreCustomerAction(id: string): Promise<CustomerActionResult> {
  try {
    const context = await requireCustomerContext("archive");
    const supabase = await createClient();
    const { error } = await supabase.from("customers").update({ is_active: true }).eq("shop_id", context.shopId).eq("id", id);
    if (error) throw error;
    revalidatePath("/customers");
    revalidatePath(`/customers/${id}`);
    return { ok: true, id, message: "Customer restored successfully" };
  } catch (error) {
    console.error("Restore customer failed", error);
    return { ok: false, message: error instanceof Error ? error.message : "Unable to restore customer." };
  }
}

export async function receiveCustomerPaymentAction(values: ReceivePaymentValues): Promise<CustomerActionResult> {
  try {
    const context = await requireCustomerContext("payment");
    const parsed = validateReceivePayment(values);
    if (!parsed.data) return { ok: false, message: "Please correct the highlighted fields.", fieldErrors: parsed.errors };

    const supabase = await createClient();
    const { data, error } = await supabase.rpc("billnivo_receive_customer_payment", {
      p_shop_id: context.shopId,
      p_customer_id: parsed.data.customerId,
      p_invoice_id: parsed.data.invoiceId,
      p_amount: parsed.data.amount,
      p_payment_date: parsed.data.paymentDate,
      p_payment_method: parsed.data.paymentMethod,
      p_reference_number: parsed.data.referenceNumber,
      p_notes: parsed.data.notes,
    });

    if (error) {
      console.error("Receive customer payment failed", { code: error.code, message: error.message });
      return { ok: false, message: friendlyError(error, "Unable to record payment. Please try again.") };
    }

    const payment = Array.isArray(data) ? data[0] : data;
    revalidatePath("/customers");
    revalidatePath(`/customers/${parsed.data.customerId}`);
    return { ok: true, id: payment?.payment_id, message: "Payment received successfully" };
  } catch (error) {
    console.error("Receive payment action failed", error);
    return { ok: false, message: error instanceof Error ? error.message : "Unable to record payment." };
  }
}
