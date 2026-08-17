import "server-only";
import { createClient } from "@/lib/supabase/server";
import { requirePaymentContext } from "@/services/payments/auth";
import type { PaymentCustomer, PaymentFilters, PaymentListItem, PaymentListResult, PaymentReceipt, PaymentStats, OutstandingInvoice } from "@/types/payment";

function clean(value?: string) { return (value ?? "").replace(/[%,]/g, " ").trim(); }

export async function getPaymentList(filters: PaymentFilters): Promise<PaymentListResult> {
  const { shopId } = await requirePaymentContext("read");
  const supabase = await createClient();
  const page = Math.max(1, filters.page ?? 1);
  const pageSize = Math.min(100, Math.max(10, filters.pageSize ?? 20));
  const { data, error } = await supabase.rpc("billnivo_payment_list", {
    p_shop_id: shopId,
    p_search: clean(filters.query) || null,
    p_status: filters.status ?? "all",
    p_method: filters.method ?? "all",
    p_date_from: filters.dateFrom || null,
    p_date_to: filters.dateTo || null,
    p_cashier_id: filters.cashierId || null,
    p_offset: (page - 1) * pageSize,
    p_limit: pageSize,
  });
  if (error) { console.error("Payment list failed", error); throw new Error("Unable to load payments."); }
  const payments = (data ?? []) as PaymentListItem[];
  const count = Number(payments[0]?.total_count ?? 0);
  return { payments, count, page, pageSize, totalPages: Math.max(1, Math.ceil(count / pageSize)) };
}

export async function getPaymentStats(): Promise<PaymentStats> {
  const { shopId } = await requirePaymentContext("read");
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("billnivo_payment_stats", { p_shop_id: shopId }).single();
  if (error || !data) { console.error("Payment stats failed", error); throw new Error("Unable to load payment statistics."); }
  return data as PaymentStats;
}

export async function searchPaymentCustomers(query: string): Promise<PaymentCustomer[]> {
  const { shopId } = await requirePaymentContext("read");
  const supabase = await createClient();
  const term = clean(query);
  if (!term) return [];
  const { data, error } = await supabase.rpc("billnivo_payment_customer_search", { p_shop_id: shopId, p_search: term, p_limit: 15 });
  if (error) { console.error("Customer payment search failed", error); throw new Error("Unable to search customers."); }
  return (data ?? []) as PaymentCustomer[];
}

export async function getOutstandingInvoices(customerId: string): Promise<OutstandingInvoice[]> {
  const { shopId } = await requirePaymentContext("read");
  const supabase = await createClient();
  const { data, error } = await supabase.from("invoices").select("id,invoice_number,invoice_date,total_amount,paid_amount,due_amount,payment_status").eq("shop_id", shopId).eq("customer_id", customerId).eq("status", "completed").gt("due_amount", 0).order("invoice_date", { ascending: true }).limit(100);
  if (error) { console.error("Outstanding invoice load failed", error); throw new Error("Unable to load outstanding invoices."); }
  return (data ?? []) as OutstandingInvoice[];
}

export async function getPaymentReceipt(receiptNumber: string): Promise<PaymentReceipt | null> {
  const { shopId } = await requirePaymentContext("read");
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("billnivo_payment_receipt", { p_shop_id: shopId, p_receipt_number: receiptNumber }).maybeSingle();
  if (error) { console.error("Payment receipt failed", error); throw new Error("Unable to load payment receipt."); }
  return data as PaymentReceipt | null;
}

export async function getPaymentCashiers() {
  const { shopId } = await requirePaymentContext("read");
  const supabase = await createClient();
  const { data, error } = await supabase.from("shop_users").select("user_id,full_name").eq("shop_id", shopId).eq("is_active", true).order("full_name");
  if (error) throw new Error("Unable to load cashiers.");
  return data ?? [];
}
