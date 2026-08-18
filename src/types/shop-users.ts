export type ShopRole =
  | "owner"
  | "admin"
  | "manager"
  | "cashier"
  | "inventory"
  | "accountant";

export type UserStatus = "active" | "inactive";
export type AccessType = "password" | "invitation";

export type PermissionAction = "view" | "create" | "update" | "delete";

export type PermissionKey =
  | "dashboard"
  | "counters"
  | "purchases"
  | "stock"
  | "pos"
  | "customers"
  | "expenses"
  | "profit"
  | "reports"
  | "settings"
  | "shops"
  | "users"
  | "branches";

export interface PermissionValue {
  key: PermissionKey;
  enabled: boolean;
  canView: boolean;
  canCreate: boolean;
  canUpdate: boolean;
  canDelete: boolean;
}

export interface ShopContext {
  userId: string;
  shopUserId: string;
  shopId: string;
  branchId: string | null;
  role: ShopRole;
}

export interface ShopProfileRecord {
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
  timezone: string;
  logoUrl: string | null;
  status: "active" | "inactive" | "suspended";
}

export interface BranchOption {
  id: string;
  name: string;
  code: string | null;
  isMain: boolean;
}

export interface StaffUser {
  id: string;
  userId: string;
  fullName: string;
  mobile: string;
  email: string;
  role: ShopRole;
  branchId: string | null;
  branchName: string;
  status: UserStatus;
  lastLoginAt: string | null;
  accessType: AccessType;
  permissions: PermissionValue[];
}

export interface StaffStats {
  totalUsers: number;
  activeUsers: number;
  cashiers: number;
  managers: number;
}

export interface StaffListResult {
  rows: StaffUser[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface StaffFilters {
  query?: string;
  role?: ShopRole | "all";
  status?: UserStatus | "all";
  page?: number;
  pageSize?: number;
}

export interface StaffFormInput {
  id?: string;
  fullName: string;
  mobile: string;
  email: string;
  role: ShopRole;
  branchId: string | null;
  status: UserStatus;
  accessType: AccessType;
  password?: string;
  permissions: PermissionValue[];
}

export interface ActionResult<T = undefined> {
  ok: boolean;
  message: string;
  data?: T;
  fieldErrors?: Record<string, string>;
}
