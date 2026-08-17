export type UserRole =
  | "Owner"
  | "Admin"
  | "Manager"
  | "Cashier"
  | "Inventory Staff"
  | "Accountant";

export type UserStatus = "Active" | "Inactive";

export type PermissionKey =
  | "Dashboard"
  | "Purchases"
  | "POS"
  | "Expenses"
  | "Reports"
  | "Counters"
  | "Stock"
  | "Customers"
  | "Profit"
  | "Settings";

export type AccessType = "password" | "invitation";

export interface Permission {
  key: PermissionKey;
  enabled: boolean;
}

export interface BillnivoUser {
  id: string;
  fullName: string;
  mobile: string;
  email: string;
  role: UserRole;
  branch: string;
  status: UserStatus;
  lastLogin: string;
  accessType: AccessType;
  permissions: Permission[];
}

export interface ShopProfile {
  shopName: string;
  ownerName: string;
  businessType: string;
  mobile: string;
  email: string;
  gstNumber: string;
  address: string;
  city: string;
  state: string;
  country: string;
  postalCode: string;
  currency: string;
  financialYear: string;
  invoicePrefix: string;
  timezone: string;
  logoUrl?: string;
}

export interface UserFormValues {
  fullName: string;
  mobile: string;
  email: string;
  role: UserRole;
  branch: string;
  status: UserStatus;
  accessType: AccessType;
  permissions: Permission[];
}