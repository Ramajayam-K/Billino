import {
  BarChart3,
  Bell,
  Boxes,
  Building2,
  Contact,
  CreditCard,
  FileBarChart,
  FileText,
  Gauge,
  GitBranch,
  HandCoins,
  Package,
  Receipt,
  Ruler,
  ShoppingCart,
  Tags,
  Truck,
  Users,
  type LucideIcon,
} from "lucide-react";
import type { AuthIdentity } from "@/types/auth";

export interface AppNavigationItem {
  label: string;
  shortLabel: string;
  icon: LucideIcon;
  href: string;
  permissionKey: string;
  fallbackPermissionKey?: string;
}

export const APP_NAVIGATION: AppNavigationItem[] = [
  { label: "Dashboard", shortLabel: "Dashboard", icon: Gauge, href: "/dashboard", permissionKey: "dashboard" },
  { label: "Sales / POS", shortLabel: "POS", icon: ShoppingCart, href: "/sales/pos", permissionKey: "pos" },
  { label: "Products", shortLabel: "Products", icon: Package, href: "/products", permissionKey: "products" },
  { label: "Purchases", shortLabel: "Purchases", icon: Receipt, href: "/purchases", permissionKey: "purchases" },
  { label: "Inventory", shortLabel: "Inventory", icon: Boxes, href: "/inventory", permissionKey: "stock" },
  { label: "Units", shortLabel: "Units", icon: Ruler, href: "/units", permissionKey: "units", fallbackPermissionKey: "products" },
  { label: "Brands", shortLabel: "Brands", icon: Tags, href: "/brands", permissionKey: "brands", fallbackPermissionKey: "products" },
  { label: "Customers", shortLabel: "Customers", icon: Contact, href: "/customers", permissionKey: "customers" },
  { label: "Suppliers", shortLabel: "Suppliers", icon: Truck, href: "/suppliers", permissionKey: "suppliers" },
  { label: "Invoices", shortLabel: "Invoices", icon: FileText, href: "/invoices", permissionKey: "invoices" },
  { label: "Payments", shortLabel: "Payments", icon: CreditCard, href: "/payments", permissionKey: "payments" },
  { label: "Expenses", shortLabel: "Expenses", icon: HandCoins, href: "/expenses", permissionKey: "expenses" },
  { label: "Profit & Loss", shortLabel: "P&L", icon: BarChart3, href: "/profit-loss", permissionKey: "profit" },
  { label: "Reports", shortLabel: "Reports", icon: FileBarChart, href: "/reports", permissionKey: "reports" },
  { label: "Notifications", shortLabel: "Alerts", icon: Bell, href: "/notifications", permissionKey: "notifications" },
  { label: "Shops", shortLabel: "Shops", icon: Building2, href: "/shops", permissionKey: "shops" },
  { label: "Users", shortLabel: "Users", icon: Users, href: "/users", permissionKey: "users" },
  { label: "Branches", shortLabel: "Branches", icon: GitBranch, href: "/branches", permissionKey: "branches" },
];

export function hasViewPermission(
  identity: {
    role?: string | null;
    permissions?: Array<{
      permissionKey: string;
      enabled: boolean;
      canView: boolean;
      canCreate?: boolean;
      canUpdate?: boolean;
      canDelete?: boolean;
    }> | null;
  } | null | undefined,
  key: string,
): boolean {
  if (!identity) {
    return false;
  }

  // Owner/Admin have full module visibility.
  if (
    identity.role === "owner" ||
    identity.role === "admin"
  ) {
    return true;
  }

  // Important:
  // Existing/older sessions may not yet contain `permissions`.
  const permissions = Array.isArray(identity.permissions)
    ? identity.permissions
    : [];

  const permission = permissions.find(
    (item) => item.permissionKey === key,
  );

  if (!permission) {
    return false;
  }

  return Boolean(
    permission.enabled &&
    permission.canView,
  );
}

export function visibleNavigation(
  identity: Parameters<typeof hasViewPermission>[0],
) {
  if (!identity) {
    return [];
  }

  return APP_NAVIGATION.filter((item) =>
    hasViewPermission(identity, item.permissionKey) ||
    Boolean(item.fallbackPermissionKey && hasViewPermission(identity, item.fallbackPermissionKey)),
  );
}
