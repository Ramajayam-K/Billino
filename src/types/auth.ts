export type AuthRole =
  | "owner"
  | "admin"
  | "manager"
  | "cashier"
  | "inventory"
  | "accountant";

export interface AuthIdentity {
  userId: string;
  email: string;
  fullName: string;
  role: string;
  shopId: string;
  shopName: string;
  branchId: string | null;
  branchName: string | null;

  permissions?: Array<{
    permissionKey: string;
    enabled: boolean;
    canView: boolean;
    canCreate: boolean;
    canUpdate: boolean;
    canDelete: boolean;
  }>;
}