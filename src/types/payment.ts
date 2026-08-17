export type ShopRole = "owner" | "admin" | "manager" | "cashier" | "inventory" | "accountant";
export type PaymentMethod = "cash" | "upi" | "card" | "bank" | "credit" | "wallet";
export type PaymentDisplayStatus = "paid" | "partial" | "pending" | "failed" | "refunded";

export interface PaymentShopContext { userId: string; shopId: string; branchId: string | null; role: ShopRole }
export interface PaymentFilters { query?: string; status?: PaymentDisplayStatus | "all"; method?: PaymentMethod | "all"; dateFrom?: string; dateTo?: string; cashierId?: string; page?: number; pageSize?: number }
export interface PaymentListItem {
  id: string; payment_number: string | null; payment_date: string; payment_method: PaymentMethod; amount: string;
  reference_number: string | null; status: string; notes: string | null; invoice_id: string | null; invoice_number: string | null;
  invoice_payment_status: string | null; customer_id: string | null; customer_name: string | null; cashier_name: string | null;
  display_status: PaymentDisplayStatus; total_count: number;
}
export interface PaymentListResult { payments: PaymentListItem[]; count: number; page: number; pageSize: number; totalPages: number }
export interface PaymentStats { total_received: string; cash_total: string; upi_total: string; card_total: string; bank_total: string; credit_outstanding: string; payment_count: number }
export interface PaymentCustomer { id: string; name: string; mobile: string | null; email: string | null; outstanding: string }
export interface OutstandingInvoice { id: string; invoice_number: string; invoice_date: string; total_amount: string; paid_amount: string; due_amount: string; payment_status: string }
export interface PaymentSplit { method: PaymentMethod; amount: string; referenceNumber?: string }
export interface ReceivePaymentValues { customerId: string; invoiceId: string; paymentDate: string; payments: PaymentSplit[]; notes?: string; requestKey: string }
export interface PaymentActionResult { ok: boolean; message: string; id?: string; receiptNumber?: string; fieldErrors?: Record<string, string> }
export interface PaymentReceipt {
  receipt_number: string; payment_date: string; customer_id: string | null; customer_name: string | null; customer_mobile: string | null;
  invoice_id: string | null; invoice_number: string | null; invoice_total: string | null; invoice_paid_amount: string | null;
  invoice_due_amount: string | null; received_by: string | null; total_received: string;
  lines: Array<{ id: string; payment_method: PaymentMethod; amount: string; reference_number: string | null; status: string }>;
}
