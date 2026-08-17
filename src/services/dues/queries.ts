import "server-only";
import { createClient } from "@/lib/supabase/server";
import { requireDueContext } from "@/services/dues/auth";
import type { CustomerDueDetail, CustomerDueRow, DueFilters, DueInvoice, DueLedgerRow, DueListResult, DuePurchase, DueStats, ReminderRow, SupplierDueDetail, SupplierDueRow } from "@/types/dues";

function clean(value?: string) { return (value ?? "").replace(/[%,]/g, " ").trim(); }
function pageShape(page?: number, pageSize?: number) {
  const p = Math.max(1, page ?? 1);
  const size = Math.min(100, Math.max(10, pageSize ?? 20));
  return { page: p, pageSize: size, offset: (p - 1) * size };
}

export async function getDueStats(): Promise<DueStats> {
  const { shopId } = await requireDueContext("read");
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("billnivo_due_stats", { p_shop_id: shopId }).single();
  if (error || !data) { console.error("Due stats failed", error); throw new Error("Unable to load receivables and payables summary."); }
  return data as DueStats;
}

export async function getCustomerDueList(filters: DueFilters): Promise<DueListResult<CustomerDueRow>> {
  const { shopId } = await requireDueContext("read");
  const supabase = await createClient();
  const { page, pageSize, offset } = pageShape(filters.page, filters.pageSize);
  const { data, error } = await supabase.rpc("billnivo_customer_due_list", {
    p_shop_id: shopId,
    p_search: clean(filters.query) || null,
    p_status: filters.status ?? "all",
    p_date_from: filters.dateFrom || null,
    p_date_to: filters.dateTo || null,
    p_offset: offset,
    p_limit: pageSize,
  });
  if (error) { console.error("Customer due list failed", error); throw new Error("Unable to load customer receivables."); }
  const rows = (data ?? []) as CustomerDueRow[];
  const count = Number(rows[0]?.total_count ?? 0);
  return { rows, count, page, pageSize, totalPages: Math.max(1, Math.ceil(count / pageSize)) };
}

export async function getSupplierDueList(filters: DueFilters): Promise<DueListResult<SupplierDueRow>> {
  const { shopId } = await requireDueContext("read");
  const supabase = await createClient();
  const { page, pageSize, offset } = pageShape(filters.page, filters.pageSize);
  const { data, error } = await supabase.rpc("billnivo_supplier_due_list", {
    p_shop_id: shopId,
    p_search: clean(filters.query) || null,
    p_status: filters.status ?? "all",
    p_date_from: filters.dateFrom || null,
    p_date_to: filters.dateTo || null,
    p_offset: offset,
    p_limit: pageSize,
  });
  if (error) { console.error("Supplier due list failed", error); throw new Error("Unable to load supplier payables."); }
  const rows = (data ?? []) as SupplierDueRow[];
  const count = Number(rows[0]?.total_count ?? 0);
  return { rows, count, page, pageSize, totalPages: Math.max(1, Math.ceil(count / pageSize)) };
}

export async function getCustomerDueDetail(customerId: string): Promise<CustomerDueDetail | null> {
  const { shopId } = await requireDueContext("read");
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("billnivo_customer_due_detail", { p_shop_id: shopId, p_customer_id: customerId }).maybeSingle();
  if (error) { console.error("Customer due detail failed", error); throw new Error("Unable to load customer due details."); }
  return data as CustomerDueDetail | null;
}

export async function getSupplierDueDetail(supplierId: string): Promise<SupplierDueDetail | null> {
  const { shopId } = await requireDueContext("read");
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("billnivo_supplier_due_detail", { p_shop_id: shopId, p_supplier_id: supplierId }).maybeSingle();
  if (error) { console.error("Supplier due detail failed", error); throw new Error("Unable to load supplier due details."); }
  return data as SupplierDueDetail | null;
}

export async function getCustomerLedger(customerId: string): Promise<DueLedgerRow[]> {
  const { shopId } = await requireDueContext("read");
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("billnivo_customer_due_ledger", { p_shop_id: shopId, p_customer_id: customerId });
  if (error) { console.error("Customer due ledger failed", error); throw new Error("Unable to load customer ledger."); }
  return (data ?? []) as DueLedgerRow[];
}

export async function getSupplierLedger(supplierId: string): Promise<DueLedgerRow[]> {
  const { shopId } = await requireDueContext("read");
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("billnivo_supplier_due_ledger", { p_shop_id: shopId, p_supplier_id: supplierId });
  if (error) { console.error("Supplier due ledger failed", error); throw new Error("Unable to load supplier ledger."); }
  return (data ?? []) as DueLedgerRow[];
}

export async function getOutstandingCustomerInvoices(customerId: string): Promise<DueInvoice[]> {
  const { shopId } = await requireDueContext("read");
  const supabase = await createClient();
  const { data, error } = await supabase.from("invoices")
    .select("id,invoice_number,invoice_date,due_date,total_amount,paid_amount,due_amount,payment_status")
    .eq("shop_id", shopId).eq("customer_id", customerId).eq("status", "completed").gt("due_amount", 0)
    .order("due_date", { ascending: true, nullsFirst: false }).order("invoice_date", { ascending: true }).limit(200);
  if (error) { console.error("Outstanding customer invoices failed", error); throw new Error("Unable to load outstanding invoices."); }
  return (data ?? []) as DueInvoice[];
}

export async function getOutstandingSupplierPurchases(supplierId: string): Promise<DuePurchase[]> {
  const { shopId } = await requireDueContext("read");
  const supabase = await createClient();
  const { data, error } = await supabase.from("purchases")
    .select("id,purchase_number,purchase_date,due_date,total_amount,paid_amount,due_amount,payment_status")
    .eq("shop_id", shopId).eq("supplier_id", supplierId).neq("status", "cancelled").gt("due_amount", 0)
    .order("due_date", { ascending: true, nullsFirst: false }).order("purchase_date", { ascending: true }).limit(200);
  if (error) { console.error("Outstanding supplier purchases failed", error); throw new Error("Unable to load outstanding purchases."); }
  return (data ?? []) as DuePurchase[];
}

export async function getCustomerReminderHistory(customerId: string): Promise<ReminderRow[]> {
  const { shopId } = await requireDueContext("read");
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("billnivo_customer_reminder_history", { p_shop_id: shopId, p_customer_id: customerId });
  if (error) { console.error("Reminder history failed", error); throw new Error("Unable to load reminder history."); }
  return (data ?? []) as ReminderRow[];
}
