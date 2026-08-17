export type DueRole = "owner" | "admin" | "manager" | "cashier" | "inventory" | "accountant";
export type DueTab = "customers" | "suppliers";
export type DueStatus = "all" | "overdue" | "due_soon" | "partial" | "due" | "paid";
export type DuePaymentMethod = "cash" | "upi" | "card" | "bank";

export interface DueShopContext {
  userId: string;
  shopId: string;
  branchId: string | null;
  role: DueRole;
}

export interface DueFilters {
  query?: string;
  status?: DueStatus;
  dateFrom?: string;
  dateTo?: string;
  page?: number;
  pageSize?: number;
}

export interface DueStats {
  customer_due: string;
  overdue_customer_due: string;
  customer_overdue_count: number;
  supplier_payable: string;
  overdue_supplier_payable: string;
  supplier_overdue_count: number;
}

export interface CustomerDueRow {
  customer_id: string;
  customer_name: string;
  mobile: string | null;
  total_due: string;
  overdue_amount: string;
  oldest_due: string | null;
  last_payment: string | null;
  status: Exclude<DueStatus, "all">;
  total_count: number;
}

export interface SupplierDueRow {
  supplier_id: string;
  supplier_name: string;
  mobile: string | null;
  total_payable: string;
  overdue_amount: string;
  oldest_due: string | null;
  last_payment: string | null;
  status: Exclude<DueStatus, "all">;
  total_count: number;
}

export interface DueListResult<T> {
  rows: T[];
  count: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface DueInvoice {
  id: string;
  invoice_number: string;
  invoice_date: string;
  due_date: string | null;
  total_amount: string;
  paid_amount: string;
  due_amount: string;
  payment_status: string;
}

export interface DuePurchase {
  id: string;
  purchase_number: string;
  purchase_date: string;
  due_date: string | null;
  total_amount: string;
  paid_amount: string;
  due_amount: string;
  payment_status: string;
}

export interface DueLedgerRow {
  occurred_at: string;
  transaction_type: string;
  reference: string | null;
  debit: string;
  credit: string;
  balance: string;
  notes: string | null;
}

export interface ReminderRow {
  id: string;
  created_at: string;
  delivery_type: "whatsapp" | "sms";
  recipient: string | null;
  message: string | null;
  status: string;
  invoice_id: string;
  invoice_number: string;
  error_message: string | null;
}

export interface CustomerDueDetail {
  id: string;
  name: string;
  mobile: string | null;
  email: string | null;
  opening_balance: string;
  credit_limit: string;
  total_due: string;
  overdue_amount: string;
  last_payment: string | null;
}

export interface SupplierDueDetail {
  id: string;
  name: string;
  mobile: string | null;
  email: string | null;
  opening_balance: string;
  total_payable: string;
  overdue_amount: string;
  last_payment: string | null;
}

export interface ReceiveCustomerPaymentValues {
  customerId: string;
  invoiceId: string;
  amount: string;
  method: DuePaymentMethod;
  reference?: string;
  notes?: string;
  requestKey: string;
}

export interface SupplierPaymentValues {
  supplierId: string;
  purchaseId: string;
  amount: string;
  method: DuePaymentMethod;
  reference?: string;
  notes?: string;
}

export interface ReminderValues {
  customerId: string;
  invoiceId: string;
  mobile: string;
  message: string;
}

export interface DueActionResult {
  ok: boolean;
  message: string;
  id?: string;
  receiptNumber?: string;
  fieldErrors?: Record<string, string>;
}
