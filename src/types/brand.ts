export type BrandPermissionAction =
  | "view"
  | "create"
  | "update"
  | "delete";

export interface BrandPermissions {
  enabled: boolean;
  canView: boolean;
  canCreate: boolean;
  canUpdate: boolean;
  canDelete: boolean;
}

export interface BrandAccessContext {
  userId: string;
  shopUserId: string;
  shopId: string;
  role: string;
  permissions: BrandPermissions;
}

export type BrandStatusFilter =
  | "all"
  | "active"
  | "inactive";

export type BrandSort =
  | "newest"
  | "oldest"
  | "name_asc"
  | "name_desc"
  | "products_desc"
  | "products_asc";

export interface BrandFilters {
  query?: string;
  status?: BrandStatusFilter;
  sort?: BrandSort;
  page?: number;
  pageSize?: number;
}

export interface BrandListItem {
  id: string;
  shop_id: string;
  name: string;
  code: string | null;
  logo_url: string | null;
  description: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string | null;
  product_count: number;
}

export interface BrandListResult {
  brands: BrandListItem[];
  count: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface BrandStats {
  totalBrands: number;
  activeBrands: number;
  inactiveBrands: number;
  productsWithBrands: number;
}

export interface BrandFormValues {
  name: string;
  code: string;
  description: string;
  isActive: boolean;
}

export interface BrandActionResult {
  ok: boolean;
  message: string;
  id?: string;
  fieldErrors?: Record<string, string>;
}
