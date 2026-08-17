export type ShopRole =
  | "owner"
  | "admin"
  | "manager"
  | "cashier"
  | "inventory"
  | "accountant";

export type PaymentMethod =
  | "cash"
  | "upi"
  | "card"
  | "bank"
  | "credit";

export type PurchasePaymentStatus =
  | "paid"
  | "partial"
  | "unpaid";

export type PurchaseStatus =
  | "draft"
  | "completed"
  | "cancelled";

export type Numeric = string | number;

export interface ShopContext {
  userId: string;
  shopId: string;
  branchId: string | null;
  role: ShopRole;
}

export interface Supplier {
  id: string;
  shop_id: string;
  name: string;
  contact_person: string | null;
  mobile: string | null;
  email: string | null;
  gst_number: string | null;
  tax_number: string | null;
  address: string | null;
  opening_balance: Numeric;
  credit_days: number;
  notes: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface SupplierSummary extends Supplier {
  total_purchases: Numeric;
  total_paid: Numeric;
  outstanding: Numeric;
  total_count: number;
}

export interface SupplierStats {
  total_suppliers: number;
  active_suppliers: number;
  month_purchases: Numeric;
  month_paid: Numeric;
  total_payable: Numeric;
  overdue_count: number;
}

export interface SupplierLedgerEntry {
  entry_date: string;
  entry_type:
    | "opening_balance"
    | "purchase"
    | "payment";
  reference_id: string | null;
  reference_number: string | null;
  debit: Numeric;
  credit: Numeric;
  running_balance: Numeric;
  notes: string | null;
}

export interface SupplierFormValues {
  name: string;
  contact_person: string;
  mobile: string;
  email: string;
  gst_number: string;
  tax_number: string;
  address: string;
  opening_balance: string;
  credit_days: string;
  notes: string;
  is_active: boolean;
}

export interface ProductSearchResult {
  id: string;
  name: string;
  sku: string | null;
  barcode: string | null;
  purchase_price: Numeric;
  tax_rate: Numeric;
  current_stock: Numeric;
  unit_name: string | null;
}

export interface PurchaseListItem {
  id: string;
  purchase_number: string;
  supplier_invoice_number: string | null;
  purchase_date: string;
  due_date: string | null;
  supplier_id: string;
  supplier_name: string;
  item_count: number;
  total_amount: Numeric;
  paid_amount: Numeric;
  due_amount: Numeric;
  payment_status: PurchasePaymentStatus;
  status: PurchaseStatus;
  total_count: number;
}

export interface PurchaseItem {
  id: string;
  product_id: string;
  product_name: string;
  sku: string | null;
  unit_name: string | null;
  quantity: Numeric;
  purchase_price: Numeric;
  discount_amount: Numeric;
  tax_rate: Numeric;
  tax_amount: Numeric;
  line_total: Numeric;
}

export interface SupplierPayment {
  id: string;
  amount: Numeric;
  payment_method: string;
  reference_number: string | null;
  payment_date: string;
  notes: string | null;
}

export interface PurchaseDetail {
  id: string;
  shop_id: string;
  branch_id: string | null;
  supplier_id: string;
  purchase_number: string;
  supplier_invoice_number: string | null;
  purchase_date: string;
  due_date: string | null;
  subtotal: Numeric;
  discount_amount: Numeric;
  tax_amount: Numeric;
  other_charges: Numeric;
  total_amount: Numeric;
  paid_amount: Numeric;
  due_amount: Numeric;
  payment_status: PurchasePaymentStatus;
  status: PurchaseStatus;
  notes: string | null;
  created_at: string;
  updated_at: string;
  supplier: {
    id: string;
    name: string;
    mobile: string | null;
    email: string | null;
    address: string | null;
  };
  items: PurchaseItem[];
  payments: SupplierPayment[];
}

export interface PurchaseDraftItem {
  key: string;
  product_id: string;
  product_name: string;
  sku: string;
  unit_name: string;
  quantity: string;
  purchase_price: string;
  discount_amount: string;
  tax_rate: string;
}

export interface PurchaseFormPayload {
  supplier_id: string;
  supplier_invoice_number: string;
  purchase_date: string;
  due_date: string;
  discount_amount: string;
  other_charges: string;
  notes: string;
  amount_paid: string;
  payment_method: PaymentMethod;
  payment_reference: string;
  items: Array<{
    product_id: string;
    quantity: string;
    purchase_price: string;
    discount_amount: string;
    tax_rate: string;
  }>;
}

export interface ActionResult {
  ok: boolean;
  message: string;
  id?: string;
  fieldErrors?: Record<string, string>;
}
