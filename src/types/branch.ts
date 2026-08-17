export type BranchPermissionAction = "view" | "create" | "update" | "delete";

export interface BranchPermissions {
  enabled: boolean;
  canView: boolean;
  canCreate: boolean;
  canUpdate: boolean;
  canDelete: boolean;
}

export interface BranchMembership {
  shopUserId: string;
  shopId: string;
  branchId: string | null;
  role: string;
  permissions: BranchPermissions;
}

export interface BranchAccessContext {
  userId: string;
  memberships: BranchMembership[];
}

export interface BranchShopOption {
  id: string;
  name: string;
}

export interface BranchRecord {
  id: string;
  shopId: string;
  shopName: string;
  name: string;
  code: string;
  mobile: string;
  email: string;
  address: string;
  city: string;
  state: string;
  postalCode: string;
  isMain: boolean;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface BranchFormValues {
  shopId: string;
  name: string;
  code: string;
  mobile: string;
  email: string;
  address: string;
  city: string;
  state: string;
  postalCode: string;
  isMain: boolean;
  isActive: boolean;
}

export interface BranchFilters {
  query?: string;
  shopId?: string;
  status?: "all" | "active" | "inactive";
  branchType?: "all" | "main" | "other";
  sort?: "name_asc" | "name_desc" | "created_desc" | "created_asc";
  page?: number;
  pageSize?: number;
}

export interface BranchListResult {
  rows: BranchRecord[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface BranchStats {
  total: number;
  active: number;
  inactive: number;
  main: number;
}

export interface BranchActionResult<T = undefined> {
  ok: boolean;
  message: string;
  data?: T;
  fieldErrors?: Record<string, string>;
}
