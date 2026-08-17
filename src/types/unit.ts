export type UnitPermissionAction = "view" | "create" | "update" | "delete";

export interface UnitPermissions {
  enabled: boolean;
  canView: boolean;
  canCreate: boolean;
  canUpdate: boolean;
  canDelete: boolean;
}

export interface UnitAccessContext {
  userId: string;
  shopUserId: string;
  shopId: string;
  role: string;
  permissions: UnitPermissions;
}

export type UnitStatusFilter = "all" | "active" | "inactive";

export type UnitSort =
  | "newest"
  | "oldest"
  | "name_asc"
  | "name_desc"
  | "products_desc"
  | "products_asc";

export interface UnitFilters {
  query?: string;
  status?: UnitStatusFilter;
  sort?: UnitSort;
  page?: number;
  pageSize?: number;
}

export interface UnitRecord {
  id: string;
  shop_id: string;
  name: string;
  short_name: string;
  description: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string | null;
  product_count: number;
}

export interface UnitListResult {
  units: UnitRecord[];
  count: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface UnitStats {
  totalUnits: number;
  activeUnits: number;
  inactiveUnits: number;
  productsUsingUnits: number;
}

export interface UnitFormValues {
  name: string;
  shortName: string;
  description: string;
  isActive: boolean;
}

export interface UnitActionResult {
  ok: boolean;
  message: string;
  id?: string;
  fieldErrors?: Record<string, string>;
}
