export type AuthRole =
  | "owner"
  | "admin"
  | "manager"
  | "cashier"
  | "inventory"
  | "accountant";

export interface AuthPermission {
  permissionKey: string;
  enabled: boolean;
  canView: boolean;
  canCreate: boolean;
  canUpdate: boolean;
  canDelete: boolean;
}

export interface AuthIdentity {
  userId: string;
  shopUserId: string;
  email: string;
  fullName: string;
  role: AuthRole;
  shopId: string;
  shopName: string;
  branchId: string | null;
  branchName: string | null;
  permissions?: AuthPermission[];
}
