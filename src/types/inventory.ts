export type InventoryRole =
  | "owner"
  | "admin"
  | "manager"
  | "cashier"
  | "inventory"
  | "accountant";

export type Numeric = string | number;

export type InventoryStockStatus =
  | "all"
  | "in_stock"
  | "low_stock"
  | "out_of_stock";

export type InventorySort =
  | "name_asc"
  | "name_desc"
  | "stock_asc"
  | "stock_desc"
  | "investment_desc"
  | "updated_desc";

export interface InventoryShopContext {
  userId: string;
  shopId: string;
  branchId: string | null;
  role: InventoryRole;
}

export interface InventoryFilters {
  query?: string;
  categoryId?: string;
  supplierId?: string;
  status?: InventoryStockStatus;
  sort?: InventorySort;
  page?: number;
  pageSize?: number;
}

export interface InventoryListItem {
  id: string;
  name: string;
  sku: string | null;
  barcode: string | null;
  image_url: string | null;
  category_id: string | null;
  category_name: string | null;
  unit_name: string | null;
  current_stock: Numeric;
  minimum_stock: Numeric;
  purchase_price: Numeric;
  selling_price: Numeric;
  stock_investment: Numeric;
  potential_sales_value: Numeric;
  track_stock: boolean;
  is_active: boolean;
  updated_at: string;
  total_count: number;
}

export interface InventoryListResult {
  products: InventoryListItem[];
  count: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface InventoryStats {
  total_products: number;
  total_stock_units: Numeric;
  stock_investment: Numeric;
  potential_sales_value: Numeric;
  low_stock_count: number;
  out_of_stock_count: number;
}

export interface InventoryLookupOption {
  id: string;
  name: string;
}

export interface InventoryFilterOptions {
  categories: InventoryLookupOption[];
  suppliers: InventoryLookupOption[];
}

export type StockTransactionType =
  | "opening"
  | "purchase"
  | "sale"
  | "sales_return"
  | "purchase_return"
  | "adjustment_in"
  | "adjustment_out"
  | "damaged"
  | "lost"
  | "expired"
  | "transfer_in"
  | "transfer_out";

export interface StockLedgerEntry {
  id: string;
  product_id: string;
  product_name: string;
  sku: string | null;
  transaction_type: StockTransactionType;
  reference_type: string | null;
  reference_id: string | null;
  reference_number: string | null;
  quantity_in: Numeric;
  quantity_out: Numeric;
  balance_after: Numeric;
  cost_price: Numeric | null;
  notes: string | null;
  created_by: string | null;
  created_by_name: string | null;
  created_at: string;
  total_count: number;
}

export interface StockLedgerFilters {
  query?: string;
  transactionType?: "all" | StockTransactionType;
  productId?: string;
  page?: number;
  pageSize?: number;
}

export interface StockLedgerResult {
  entries: StockLedgerEntry[];
  count: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface InventoryProductDetail {
  id: string;
  name: string;
  sku: string | null;
  barcode: string | null;
  image_url: string | null;
  category_name: string | null;
  brand_name: string | null;
  unit_name: string | null;
  current_stock: Numeric;
  opening_stock: Numeric;
  minimum_stock: Numeric;
  purchase_price: Numeric;
  selling_price: Numeric;
  track_stock: boolean;
  is_active: boolean;
  stock_investment: Numeric;
  potential_sales_value: Numeric;
}

export type AdjustmentDirection = "increase" | "decrease";
export type AdjustmentReason =
  | "correction"
  | "damaged"
  | "lost"
  | "expired"
  | "return"
  | "other";

export interface StockAdjustmentInput {
  productId: string;
  direction: AdjustmentDirection;
  quantity: string;
  reason: AdjustmentReason;
  notes: string;
}

export interface InventoryActionResult {
  ok: boolean;
  message: string;
  newStock?: Numeric;
  ledgerId?: string;
  fieldErrors?: Record<string, string>;
}

export interface ProductAdjustmentSearchItem {
  id: string;
  name: string;
  sku: string | null;
  barcode: string | null;
  current_stock: Numeric;
  minimum_stock: Numeric;
  unit_name: string | null;
}
