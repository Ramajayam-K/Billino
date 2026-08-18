import type {
  PermissionKey,
  PermissionValue,
  ShopRole,
  StaffFormInput,
} from "@/types/shop-users";

export const ROLE_OPTIONS: Array<{ value: ShopRole; label: string }> = [
  { value: "owner", label: "Owner" },
  { value: "admin", label: "Admin" },
  { value: "manager", label: "Manager" },
  { value: "cashier", label: "Cashier" },
  { value: "inventory", label: "Inventory Staff" },
  { value: "accountant", label: "Accountant" },
];

export const PERMISSION_OPTIONS: Array<{ key: PermissionKey; label: string }> = [
  { key: "dashboard", label: "Dashboard" },
  { key: "counters", label: "Counters" },
  { key: "purchases", label: "Purchases" },
  { key: "stock", label: "Stock" },
  { key: "pos", label: "POS" },
  { key: "customers", label: "Customers" },
  { key: "expenses", label: "Expenses" },
  { key: "profit", label: "Profit" },
  { key: "reports", label: "Reports" },
  { key: "settings", label: "Settings" },
  { key: "shops", label: "Shops" },
  { key: "users", label: "Users" },
  { key: "branches", label: "Branches" },
];

const roleDefaults: Record<ShopRole, PermissionKey[]> = {
  owner: PERMISSION_OPTIONS.map((item) => item.key),
  admin: PERMISSION_OPTIONS.map((item) => item.key),
  manager: [
    "dashboard",
    "counters",
    "purchases",
    "stock",
    "pos",
    "customers",
    "expenses",
    "reports",
  ],
  cashier: ["dashboard", "counters", "pos", "customers"],
  inventory: ["dashboard", "purchases", "stock"],
  accountant: ["dashboard", "purchases", "expenses", "profit", "reports"],
};

export function permissionsForRole(role: ShopRole): PermissionValue[] {
  const enabled = new Set(roleDefaults[role]);
  return PERMISSION_OPTIONS.map(({ key }) => { const on = enabled.has(key); return { key, enabled: on, canView: on, canCreate: on, canUpdate: on, canDelete: on }; });
}

export function normalizePermissions(values: PermissionValue[]): PermissionValue[] {
  const current = new Map(values.map((item) => [item.key, item]));
  return PERMISSION_OPTIONS.map(({ key }) => { const value = current.get(key); const enabled = Boolean(value?.enabled); return { key, enabled, canView: enabled && Boolean(value?.canView ?? enabled), canCreate: enabled && Boolean(value?.canCreate ?? enabled), canUpdate: enabled && Boolean(value?.canUpdate ?? enabled), canDelete: enabled && Boolean(value?.canDelete ?? enabled) }; });
}

export function validateStaffInput(input: StaffFormInput, creating: boolean) {
  const errors: Record<string, string> = {};
  const email = input.email.trim().toLowerCase();
  const mobile = input.mobile.trim();

  if (!input.fullName.trim()) errors.fullName = "Full name is required.";
  if (!mobile) errors.mobile = "Mobile number is required.";
  if (mobile && !/^\+?[0-9][0-9\s-]{7,18}$/.test(mobile)) {
    errors.mobile = "Enter a valid mobile number.";
  }
  if (!email) errors.email = "Email is required.";
  else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    errors.email = "Enter a valid email address.";
  }
  if (!ROLE_OPTIONS.some((item) => item.value === input.role)) errors.role = "Select a valid role.";
  if (!input.branchId) errors.branchId = "Branch is required.";
  if (creating && input.accessType === "password") {
    if (!input.password || input.password.length < 8) {
      errors.password = "Initial password must contain at least 8 characters.";
    }
  }

  return errors;
}

export function validateShopFields(input: Record<string, string>) {
  const errors: Record<string, string> = {};
  if (!input.name?.trim()) errors.name = "Shop name is required.";
  if (!input.ownerName?.trim()) errors.ownerName = "Owner name is required.";
  if (!input.mobile?.trim()) errors.mobile = "Mobile number is required.";
  if (!input.email?.trim()) errors.email = "Email is required.";
  else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.email)) errors.email = "Enter a valid email address.";
  if (!input.address?.trim()) errors.address = "Address is required.";
  if (!input.city?.trim()) errors.city = "City is required.";
  if (!input.state?.trim()) errors.state = "State is required.";
  if (!input.country?.trim()) errors.country = "Country is required.";
  if (!input.currency?.trim()) errors.currency = "Currency is required.";
  if (!input.financialYearStart?.trim()) errors.financialYearStart = "Financial year start is required.";
  if (!input.invoicePrefix?.trim()) errors.invoicePrefix = "Invoice prefix is required.";
  return errors;
}
