export type ShopRole =
  | "owner"
  | "admin"
  | "manager"
  | "cashier"
  | "inventory"
  | "accountant";

export interface CustomerShopContext {
  userId: string;
  shopId: string;
  branchId: string | null;
  role: ShopRole;
}

export type CustomerStatusFilter = "all" | "active" | "inactive" | "with_due";
export type CustomerSort = "name_asc" | "newest" | "outstanding_desc" | "last_purchase_desc";

export interface CustomerFilters {
  query?: string;
  status?: CustomerStatusFilter;
  sort?: CustomerSort;
  page?: number;
  pageSize?: number;
}

export interface CustomerListItem {
  id: string;
  name: string;
  mobile: string | null;
  email: string | null;
  opening_balance: string;
  credit_limit: string;
  is_active: boolean;
  total_purchases: string;
  total_paid: string;
  outstanding: string;
  last_purchase: string | null;
  invoice_count: number;
  total_count: number;
}

export interface CustomerListResult {
  customers: CustomerListItem[];
  count: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface CustomerStats {
  total_customers: number;
  active_customers: number;
  total_receivable: string;
  new_this_month: number;
}

export interface CustomerRecord {
  id: string;
  name: string;
  mobile: string | null;
  email: string | null;
  gst_number: string | null;
  tax_number: string | null;
  address: string | null;
  opening_balance: string;
  credit_limit: string;
  notes: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface CustomerProfile extends CustomerRecord {
  total_purchases: string;
  total_paid: string;
  outstanding: string;
  invoice_count: number;
  last_purchase: string | null;
}

export interface CustomerInvoice {
  id: string;
  invoice_number: string;
  invoice_date: string;
  total_amount: string;
  paid_amount: string;
  due_amount: string;
  payment_status: "paid" | "partial" | "unpaid" | "refunded";
  status: "draft" | "held" | "completed" | "cancelled";
}

export interface CustomerPayment {
  id: string;
  payment_number: string | null;
  payment_method: "cash" | "upi" | "card" | "bank" | "credit" | "wallet";
  amount: string;
  reference_number: string | null;
  status: "pending" | "completed" | "failed" | "refunded";
  notes: string | null;
  payment_date: string;
  invoice: { invoice_number: string } | null;
}

export interface CustomerLedgerEntry {
  entry_date: string;
  transaction: string;
  reference: string | null;
  debit: string;
  credit: string;
  balance: string;
  source_id: string | null;
}

export interface CustomerFormValues {
  name: string;
  mobile: string;
  email: string;
  gst_number: string;
  tax_number: string;
  address: string;
  opening_balance: string;
  credit_limit: string;
  notes: string;
  is_active: boolean;
}

export interface ReceivePaymentValues {
  customerId: string;
  invoiceId: string;
  amount: string;
  paymentDate: string;
  paymentMethod: CustomerPayment["payment_method"];
  referenceNumber: string;
  notes: string;
}

export type CustomerFieldErrors = Partial<Record<keyof CustomerFormValues, string>>;
export type PaymentFieldErrors = Partial<Record<keyof ReceivePaymentValues, string>>;

export type CustomerActionResult =
  | { ok: true; message: string; id?: string }
  | { ok: false; message: string; fieldErrors?: CustomerFieldErrors | PaymentFieldErrors };
