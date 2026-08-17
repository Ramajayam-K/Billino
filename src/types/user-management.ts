export type UserRole =
  | "owner"
  | "admin"
  | "manager"
  | "cashier"
  | "inventory"
  | "accountant";

export type UserStatus =
  | "active"
  | "inactive";

export type UserPermissionAction =
  | "view"
  | "create"
  | "update"
  | "delete";

export type UserPermissionKey =
  | "dashboard"
  | "counters"
  | "purchases"
  | "stock"
  | "pos"
  | "customers"
  | "expenses"
  | "profit"
  | "reports"
  | "shops"
  | "users"
  | "branches"
  | "products"
  | "brands"
  | "units"
  | "suppliers"
  | "invoices"
  | "payments"
  | "notifications";

export interface UserPermissionValue {
  key: UserPermissionKey;
  enabled: boolean;
  canView: boolean;
  canCreate: boolean;
  canUpdate: boolean;
  canDelete: boolean;
}

export interface UserModulePermissions {
  enabled: boolean;
  canView: boolean;
  canCreate: boolean;
  canUpdate: boolean;
  canDelete: boolean;
}

export interface UserMembershipAccess {
  shopUserId: string;
  shopId: string;
  branchId: string | null;
  role: UserRole;
  permissions: UserModulePermissions;
}

export interface UserAccessContext {
  userId: string;
  memberships: UserMembershipAccess[];
}

export interface UserShopOption {
  id: string;
  name: string;
}

export interface UserBranchOption {
  id: string;
  shopId: string;
  name: string;
  code: string | null;
  isMain: boolean;
}

export interface ManagedUser {
  id: string;
  userId: string;
  shopId: string;
  shopName: string;
  branchId: string | null;
  branchName: string;
  fullName: string;
  email: string;
  mobile: string;
  role: UserRole;
  isActive: boolean;
  lastLoginAt: string | null;
  createdAt: string;
  updatedAt: string;
  permissions: UserPermissionValue[];
}

export interface UserStats {
  total: number;
  active: number;
  adminsOwners: number;
  managers: number;
  cashiers: number;
}

export interface UserFilters {
  query?: string;
  shopId?: string;
  branchId?: string;
  role?: UserRole | "all";
  status?: UserStatus | "all";
  page?: number;
  pageSize?: number;
  sort?:
    | "name_asc"
    | "name_desc"
    | "created_desc"
    | "last_login_desc";
}

export interface UserListResult {
  rows: ManagedUser[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface UserFormInput {
  fullName: string;
  email: string;
  mobile: string;
  shopId: string;
  branchId: string | null;
  role: UserRole;
  isActive: boolean;
  initialPassword?: string;
  permissions?: UserPermissionValue[];
}

export interface ActionResult<T = undefined> {
  ok: boolean;
  message: string;
  data?: T;
  fieldErrors?: Record<string, string>;
}
