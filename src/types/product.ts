export type StockFilter = "all" | "in_stock" | "low_stock" | "out_of_stock";
export type ActiveFilter = "all" | "active" | "inactive";

export type ProductSort =
  | "newest"
  | "oldest"
  | "name_asc"
  | "name_desc"
  | "price_asc"
  | "price_desc"
  | "stock_asc"
  | "stock_desc";

export interface LookupOption {
  id: string;
  name: string;
}

export interface ProductRecord {
  id: string;
  shop_id: string;
  category_id: string | null;
  brand_id: string | null;
  unit_id: string | null;
  name: string;
  sku: string | null;
  barcode: string | null;
  description: string | null;
  image_url: string | null;
  purchase_price: number;
  selling_price: number;
  mrp: number | null;
  tax_rate: number;
  opening_stock: number;
  current_stock: number;
  minimum_stock: number;
  track_stock: boolean;
  is_active: boolean;
  batch_number: string | null;
  expiry_date: string | null;
  serial_tracking: boolean;
  created_at: string;
  updated_at: string;
}

export interface ProductListItem extends ProductRecord {
  category: LookupOption | null;
  brand: LookupOption | null;
  unit: LookupOption | null;
}

export interface ProductDetail extends ProductListItem {
  supplier: LookupOption | null;
}

export interface ProductFormValues {
  name: string;
  sku: string;
  barcode: string;
  category_id: string;
  brand_id: string;
  unit_id: string;
  supplier_id: string;
  description: string;
  purchase_price: string;
  selling_price: string;
  mrp: string;
  tax_rate: string;
  opening_stock: string;
  minimum_stock: string;
  track_stock: boolean;
  is_active: boolean;
  batch_number: string;
  expiry_date: string;
  serial_tracking: boolean;
}

export interface ProductFormOptions {
  categories: LookupOption[];
  brands: LookupOption[];
  units: LookupOption[];
  suppliers: LookupOption[];
}

export interface ProductFilters {
  query?: string;
  category?: string;
  brand?: string;
  stock?: StockFilter;
  active?: ActiveFilter;
  sort?: ProductSort;
  page?: number;
  pageSize?: number;
}

export interface ProductListResult {
  products: ProductListItem[];
  count: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface ProductStats {
  totalProducts: number;
  inventoryValue: number;
  lowStock: number;
  outOfStock: number;
}

export interface ActionResult {
  ok: boolean;
  message: string;
  fieldErrors?: Record<string, string>;
  id?: string;
}

export interface CategoryRecord {
  id: string;
  shop_id: string;
  name: string;
  description: string | null;
  is_active: boolean;
  created_at?: string;
  product_count?: number;
}
