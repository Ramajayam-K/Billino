export interface InvoiceDocumentData {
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
  notes?: string | null;
  shop: {
    name: string;
    owner_name?: string | null;
    mobile: string | null;
    email: string | null;
    gst_number: string | null;
    address: string | null;
    city: string | null;
    state: string | null;
    country?: string | null;
    postal_code: string | null;
  };
  branch?: { name: string } | null;
  customer: {
    name: string;
    mobile: string | null;
    email: string | null;
    gst_number: string | null;
    address: string | null;
  } | null;
  cashier?: { full_name: string } | null;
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
  }>;
}
