export type ShopRole =
  | "owner"
  | "admin"
  | "manager"
  | "cashier"
  | "inventory"
  | "accountant";

export interface PosShopContext {
  userId: string;
  shopId: string;
  branchId: string | null;
  role: ShopRole;
}

export interface PosCategory {
  id: string;
  name: string;
}

export interface PosProduct {
  id: string;
  name: string;
  sku: string | null;
  barcode: string | null;
  image_url: string | null;
  selling_price: string | number;
  tax_rate: string | number;
  current_stock: string | number;
  minimum_stock: string | number;
  track_stock: boolean;
  unit_name: string | null;
  category_id: string | null;
  category_name: string | null;
}

export interface PosCustomer {
  id: string;
  name: string;
  mobile: string | null;
  email: string | null;
  credit_limit?: string | number | null;
  outstanding?: string | number | null;
}

export interface PosCartItem {
  productId: string;
  name: string;
  sku: string | null;
  barcode: string | null;
  imageUrl: string | null;
  unitName: string | null;
  stock: string;
  quantity: string;
  unitPrice: string;
  defaultPrice: string;
  taxRate: string;
  discountPercent: string;
}

export type PosPaymentMethod = "cash" | "upi" | "card" | "bank" | "credit";

export interface PosPaymentInput {
  method: PosPaymentMethod;
  amount: string;
  referenceNumber?: string;
}

export interface PosSalePayload {
  customerId: string | null;
  items: Array<{
    productId: string;
    quantity: string;
    unitPrice: string;
    discountPercent: string;
  }>;
  invoiceDiscount: string;
  payments: PosPaymentInput[];
  notes?: string;
  heldInvoiceId?: string | null;
}

export interface HoldBillPayload {
  customerId: string | null;
  items: Array<{
    productId: string;
    quantity: string;
    unitPrice: string;
    discountPercent: string;
  }>;
  invoiceDiscount: string;
  notes?: string;
  heldInvoiceId?: string | null;
}

export interface CompletedSale {
  invoice_id: string;
  invoice_number: string;
  grand_total: string | number;
  paid_amount: string | number;
  due_amount: string | number;
  amount_tendered: string | number;
  change_return: string | number;
  payment_status: string;
  customer_name: string | null;
  customer_mobile: string | null;
  created_at: string;
}

export interface HeldBillSummary {
  id: string;
  invoice_number: string;
  invoice_date: string;
  total_amount: string | number;
  customer_id: string | null;
  customer_name: string | null;
  item_count: number;
}

export interface RecentBillSummary {
  id: string;
  invoice_number: string;
  invoice_date: string;
  total_amount: string | number;
  paid_amount: string | number;
  due_amount: string | number;
  payment_status: string;
  customer_name: string | null;
}

export interface HeldBillDetail {
  invoice: {
    id: string;
    invoice_number: string;
    customer_id: string | null;
    invoice_discount: string | number;
    notes: string | null;
  };
  customer: PosCustomer | null;
  items: PosCartItem[];
}

export interface InvoiceDetail {
  id: string;
  invoice_number: string;
  invoice_date: string;
  subtotal: string | number;
  item_discount: string | number;
  invoice_discount: string | number;
  tax_amount: string | number;
  round_off: string | number;
  total_amount: string | number;
  paid_amount: string | number;
  due_amount: string | number;
  payment_status: string;
  notes: string | null;
  customer: {
    id: string;
    name: string;
    mobile: string | null;
    email: string | null;
    address: string | null;
    gst_number: string | null;
    tax_number: string | null;
  } | null;
  shop: {
    name: string;
    mobile: string | null;
    email: string | null;
    address: string | null;
    city: string | null;
    state: string | null;
    postal_code: string | null;
    gst_number: string | null;
    tax_number: string | null;
    currency: string | null;
  };
  items: Array<{
    id: string;
    product_name: string;
    sku: string | null;
    quantity: string | number;
    selling_price: string | number;
    discount_amount: string | number;
    tax_rate: string | number;
    tax_amount: string | number;
    line_total: string | number;
  }>;
  payments: Array<{
    id: string;
    payment_method: string;
    amount: string | number;
    reference_number: string | null;
    payment_date: string;
  }>;
}

export interface PosInitialData {
  categories: PosCategory[];
  products: PosProduct[];
  initialCustomer: PosCustomer | null;
  cashierName: string;
  role: ShopRole;
}

export interface ActionResult<T = undefined> {
  ok: boolean;
  data?: T;
  error?: string;
  fieldErrors?: Record<string, string>;
}
