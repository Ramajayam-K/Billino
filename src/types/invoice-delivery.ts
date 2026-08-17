export type InvoicePaymentStatus = "paid" | "partial" | "unpaid" | "refunded";
export type InvoiceStatus = "draft" | "held" | "completed" | "cancelled";
export type InvoiceDeliveryStatus = "pending" | "processing" | "sent" | "delivered" | "failed";
export type InvoiceDeliveryType = "whatsapp" | "sms" | "email" | "print" | "pdf";
export type PrintFormat = "a4" | "a5" | "80mm" | "58mm";

export type ShopRole = "owner" | "admin" | "manager" | "cashier" | "inventory" | "accountant";

export interface InvoiceShopContext {
  userId: string;
  shopId: string;
  branchId: string | null;
  role: ShopRole;
}

export interface InvoiceListFilters {
  query?: string;
  paymentStatus?: InvoicePaymentStatus | "all";
  status?: InvoiceStatus | "all";
  dateFrom?: string;
  dateTo?: string;
  page?: number;
  pageSize?: number;
}

export interface InvoiceListItem {
  id: string;
  invoice_number: string;
  invoice_date: string;
  customer_id: string | null;
  customer_name: string | null;
  customer_mobile: string | null;
  total_amount: string;
  paid_amount: string;
  due_amount: string;
  payment_status: InvoicePaymentStatus;
  status: InvoiceStatus;
  item_count: number;
  delivery_count: number;
  last_delivery_status: InvoiceDeliveryStatus | null;
  total_count: number;
}

export interface InvoiceListResult {
  invoices: InvoiceListItem[];
  count: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface InvoiceItemDetail { id: string; product_id: string | null; product_name: string; sku: string | null; quantity: string; cost_price: string; selling_price: string; discount_amount: string; tax_rate: string; tax_amount: string; line_total: string; }
export interface InvoicePaymentDetail { id: string; payment_number: string | null; payment_method: "cash" | "upi" | "card" | "bank" | "credit" | "wallet"; amount: string; reference_number: string | null; status: "pending" | "completed" | "failed" | "refunded"; payment_date: string; }
export interface InvoiceDeliveryDetail { id: string; delivery_type: InvoiceDeliveryType; recipient: string | null; message: string | null; status: InvoiceDeliveryStatus; provider_message_id: string | null; error_message: string | null; sent_at: string | null; created_at: string; document_included?: boolean; link_included?: boolean; }

export interface InvoiceDetail {
  id: string; shop_id: string; branch_id: string | null; customer_id: string | null; invoice_number: string; invoice_date: string; subtotal: string; item_discount: string; invoice_discount: string; tax_amount: string; round_off: string; total_amount: string; paid_amount: string; due_amount: string; payment_status: InvoicePaymentStatus; status: InvoiceStatus; notes: string | null; created_by: string | null; created_at: string; updated_at: string;
  shop: { name: string; owner_name: string | null; mobile: string | null; email: string | null; gst_number: string | null; tax_number: string | null; address: string | null; city: string | null; state: string | null; country: string | null; postal_code: string | null; currency: string | null; logo_url: string | null; };
  branch: { name: string; code: string | null; mobile: string | null; email: string | null; address: string | null; city: string | null; state: string | null; postal_code: string | null; } | null;
  customer: { name: string; mobile: string | null; email: string | null; gst_number: string | null; tax_number: string | null; address: string | null; } | null;
  cashier: { full_name: string } | null;
  items: InvoiceItemDetail[];
  payments: InvoicePaymentDetail[];
  deliveries: InvoiceDeliveryDetail[];
}

export interface SharedInvoicePayload { invoice: InvoiceDetail; expiresAt: string; }
export interface WhatsAppInvoiceInput { invoiceId: string; mobile: string; message: string; sendLink: boolean; attachPdf: boolean; }

export type InvoiceActionResult =
  | { ok: true; message: string; url?: string; deliveryId?: string; recipient?: string }
  | { ok: false; message: string; fieldErrors?: Record<string, string> };
