import "server-only";

import { createClient } from "@/lib/supabase/server";
import { requireCustomerContext } from "@/services/customers/auth";
import type {
  CustomerFilters,
  CustomerInvoice,
  CustomerLedgerEntry,
  CustomerListItem,
  CustomerListResult,
  CustomerPayment,
  CustomerProfile,
  CustomerRecord,
  CustomerStats,
} from "@/types/customer";

function cleanSearch(value?: string) {
  return (value ?? "").replace(/[%,]/g, " ").trim();
}

export async function getCustomerList(filters: CustomerFilters): Promise<CustomerListResult> {
  const { shopId } = await requireCustomerContext("read");
  const supabase = await createClient();
  const page = Math.max(1, filters.page ?? 1);
  const pageSize = Math.min(100, Math.max(10, filters.pageSize ?? 20));

  const { data, error } = await supabase.rpc("billnivo_customer_list", {
    p_shop_id: shopId,
    p_search: cleanSearch(filters.query) || null,
    p_status: filters.status ?? "all",
    p_sort: filters.sort ?? "name_asc",
    p_offset: (page - 1) * pageSize,
    p_limit: pageSize,
  });

  if (error) {
    console.error("Customer list failed", error);
    throw new Error("Unable to load customers.");
  }

  const customers = (data ?? []) as CustomerListItem[];
  const count = Number(customers[0]?.total_count ?? 0);
  return { customers, count, page, pageSize, totalPages: Math.max(1, Math.ceil(count / pageSize)) };
}

export async function getCustomerStats(): Promise<CustomerStats> {
  const { shopId } = await requireCustomerContext("read");
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("billnivo_customer_stats", { p_shop_id: shopId }).single();
  if (error || !data) {
    console.error("Customer stats failed", error);
    throw new Error("Unable to load customer statistics.");
  }
  return data as CustomerStats;
}

export async function getCustomer(customerId: string): Promise<CustomerRecord | null> {
  const { shopId } = await requireCustomerContext("read");
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("customers")
    .select("id,name,mobile,email,gst_number,tax_number,address,opening_balance,credit_limit,notes,is_active,created_at,updated_at")
    .eq("shop_id", shopId)
    .eq("id", customerId)
    .maybeSingle();
  if (error) {
    console.error("Customer read failed", error);
    throw new Error("Unable to load customer.");
  }
  return data as CustomerRecord | null;
}

export async function getCustomerProfile(customerId: string): Promise<CustomerProfile | null> {
  const { shopId } = await requireCustomerContext("read");
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("billnivo_customer_profile", {
    p_shop_id: shopId,
    p_customer_id: customerId,
  }).maybeSingle();
  if (error) {
    console.error("Customer profile failed", error);
    throw new Error("Unable to load customer profile.");
  }
  return data as CustomerProfile | null;
}

export async function getCustomerInvoices(customerId: string): Promise<CustomerInvoice[]> {
  const { shopId } = await requireCustomerContext("read");
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("invoices")
    .select("id,invoice_number,invoice_date,total_amount,paid_amount,due_amount,payment_status,status")
    .eq("shop_id", shopId)
    .eq("customer_id", customerId)
    .order("invoice_date", { ascending: false })
    .limit(100);
  if (error) {
    console.error("Customer invoices failed", error);
    throw new Error("Unable to load customer invoices.");
  }
  return (data ?? []) as CustomerInvoice[];
}

export async function getCustomerPayments(customerId: string): Promise<CustomerPayment[]> {
  const { shopId } = await requireCustomerContext("read");
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("payments")
    .select("id,payment_number,payment_method,amount,reference_number,status,notes,payment_date,invoice:invoices(invoice_number)")
    .eq("shop_id", shopId)
    .eq("customer_id", customerId)
    .order("payment_date", { ascending: false })
    .limit(100);
  if (error) {
    console.error("Customer payments failed", error);
    throw new Error("Unable to load customer payments.");
  }

  return (data ?? []).map((row) => ({
    ...row,
    invoice: Array.isArray(row.invoice) ? row.invoice[0] ?? null : row.invoice,
  })) as CustomerPayment[];
}

export async function getCustomerLedger(customerId: string): Promise<CustomerLedgerEntry[]> {
  const { shopId } = await requireCustomerContext("read");
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("billnivo_customer_ledger", {
    p_shop_id: shopId,
    p_customer_id: customerId,
  });
  if (error) {
    console.error("Customer ledger failed", error);
    throw new Error("Unable to load customer ledger.");
  }
  return (data ?? []) as CustomerLedgerEntry[];
}

export async function getCustomerExportRows(filters: CustomerFilters): Promise<CustomerListItem[]> {
  const { shopId } = await requireCustomerContext("read");
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("billnivo_customer_list", {
    p_shop_id: shopId,
    p_search: cleanSearch(filters.query) || null,
    p_status: filters.status ?? "all",
    p_sort: filters.sort ?? "name_asc",
    p_offset: 0,
    p_limit: 5000,
  });
  if (error) {
    console.error("Customer export failed", error);
    throw new Error("Unable to export customers.");
  }
  return (data ?? []) as CustomerListItem[];
}
