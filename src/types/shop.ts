export type ShopStatus = "active" | "inactive" | "suspended";
export type ShopPermissionAction = "view" | "create" | "update" | "delete";

export interface ShopPermissions {
  enabled: boolean;
  canView: boolean;
  canCreate: boolean;
  canUpdate: boolean;
  canDelete: boolean;
}

export interface ShopAccessContext {
  userId: string;
  shopUserId: string;
  shopId: string;
  role: string;
  permissions: ShopPermissions;
  scopeAllShops: boolean;
}

export interface ShopRecord {
  id: string;
  name: string;
  ownerName: string;
  businessType: string;
  mobile: string;
  email: string;
  gstNumber: string;
  taxNumber: string;
  address: string;
  city: string;
  state: string;
  country: string;
  postalCode: string;
  currency: string;
  financialYearStart: string;
  invoicePrefix: string;
  logoUrl: string | null;
  status: ShopStatus;
  timezone: string;
  createdAt: string;
  updatedAt: string;
}

export interface ShopListResult {
  rows: ShopRecord[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface ShopStats {
  total: number;
  active: number;
  inactive: number;
  suspended: number;
}

export interface ShopFilters {
  query?: string;
  businessType?: string;
  status?: ShopStatus | "all";
  city?: string;
  sort?: "created_desc" | "created_asc" | "name_asc" | "name_desc" | "city_asc";
  page?: number;
  pageSize?: number;
}

export interface ShopFilterOptions {
  businessTypes: string[];
  cities: string[];
}

export interface ShopFormValues {
  name: string;
  ownerName: string;
  businessType: string;
  mobile: string;
  email: string;
  gstNumber: string;
  taxNumber: string;
  address: string;
  city: string;
  state: string;
  country: string;
  postalCode: string;
  currency: string;
  financialYearStart: string;
  invoicePrefix: string;
  timezone: string;
  status: ShopStatus;
  existingLogoUrl?: string | null;
}

export interface ShopActionResult<T = undefined> {
  ok: boolean;
  message: string;
  data?: T;
  fieldErrors?: Record<string, string>;
}
