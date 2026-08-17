import "server-only";
import { createClient } from "@/lib/supabase/server";
import { requireInvoiceContext } from "@/services/invoices/auth";
import type {
  InvoiceDetail,
  InvoiceListFilters,
  InvoiceListItem,
  InvoiceListResult,
  SharedInvoicePayload,
} from "@/types/invoice-delivery";

function clean(value?: string) {
  return (value ?? "").replace(/[%,]/g, " ").trim();
}

export async function getInvoiceList(filters: InvoiceListFilters): Promise<InvoiceListResult> {
  const { shopId } = await requireInvoiceContext("read");
  const supabase = await createClient();
  const page = Math.max(1, Number(filters.page ?? 1));
  const pageSize = Math.min(100, Math.max(10, Number(filters.pageSize ?? 20)));

  const { data, error } = await supabase.rpc("billnivo_invoice_delivery_list", {
    p_shop_id: shopId,
    p_search: clean(filters.query) || null,
    p_payment_status: filters.paymentStatus ?? "all",
    p_status: filters.status ?? "all",
    p_date_from: filters.dateFrom || null,
    p_date_to: filters.dateTo || null,
    p_offset: (page - 1) * pageSize,
    p_limit: pageSize,
  });

  if (error) {
    console.error("Invoice list load failed", error);
    throw new Error("Unable to load invoices.");
  }

  const invoices = (data ?? []) as InvoiceListItem[];
  const count = Number(invoices[0]?.total_count ?? 0);
  return {
    invoices,
    count,
    page,
    pageSize,
    totalPages: Math.max(1, Math.ceil(count / pageSize)),
  };
}

export async function getInvoiceDetail(invoiceId: string): Promise<InvoiceDetail | null> {
  const { shopId } = await requireInvoiceContext("read");
  const supabase = await createClient();

  const { data: invoice, error } = await supabase
    .from("invoices")
    .select(`
      id,shop_id,branch_id,customer_id,invoice_number,invoice_date,subtotal,item_discount,invoice_discount,
      tax_amount,round_off,total_amount,paid_amount,due_amount,payment_status,status,notes,created_by,created_at,updated_at,
      customer:customers(name,mobile,email,gst_number,tax_number,address),
      branch:branches(name,code,mobile,email,address,city,state,postal_code),
      items:invoice_items(id,product_id,product_name,sku,quantity,cost_price,selling_price,discount_amount,tax_rate,tax_amount,line_total),
      payments(id,payment_number,payment_method,amount,reference_number,status,payment_date),
      deliveries:invoice_deliveries(id,delivery_type,recipient,message,status,provider_message_id,error_message,sent_at,created_at,document_included,link_included)
    `)
    .eq("shop_id", shopId)
    .eq("id", invoiceId)
    .maybeSingle();

  if (error) {
    console.error("Invoice detail load failed", error);
    throw new Error("Unable to load invoice details.");
  }
  if (!invoice) return null;

  const [{ data: shop, error: shopError }, { data: cashier, error: cashierError }] = await Promise.all([
    supabase
      .from("shops")
      .select("name,owner_name,mobile,email,gst_number,tax_number,address,city,state,country,postal_code,currency,logo_url")
      .eq("id", shopId)
      .single(),
    invoice.created_by
      ? supabase
          .from("shop_users")
          .select("full_name")
          .eq("shop_id", shopId)
          .eq("user_id", invoice.created_by)
          .maybeSingle()
      : Promise.resolve({ data: null, error: null }),
  ]);

  if (shopError || !shop) {
    console.error("Invoice shop load failed", shopError);
    throw new Error("Unable to load shop details.");
  }
  if (cashierError) console.error("Invoice cashier lookup failed", cashierError);

  const normalized = {
    ...invoice,
    shop,
    cashier: cashier ?? null,
    items: [...(invoice.items ?? [])].sort((a, b) => a.product_name.localeCompare(b.product_name)),
    payments: [...(invoice.payments ?? [])].sort((a, b) => new Date(a.payment_date).getTime() - new Date(b.payment_date).getTime()),
    deliveries: [...(invoice.deliveries ?? [])].sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()),
  };

  return normalized as unknown as InvoiceDetail;
}

export async function getSharedInvoice(invoiceId: string, token: string): Promise<SharedInvoicePayload | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("billnivo_public_shared_invoice", {
    p_invoice_id: invoiceId,
    p_token: token,
  });
  if (error) {
    console.error("Shared invoice lookup failed", error);
    return null;
  }
  const row = Array.isArray(data) ? data[0] : data;
  if (!row?.invoice) return null;
  return row as SharedInvoicePayload;
}
