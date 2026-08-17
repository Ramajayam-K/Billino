export interface BillnivoShortcut {
  id: string;
  label: string;
  keys: string[];
  href?: string;
  action?: "search" | "create" | "edit" | "delete" | "submit" | "help";
}

export const BILLNIVO_SHORTCUTS: BillnivoShortcut[] = [
  { id: "search", label: "Global search", keys: ["Ctrl", "K"], action: "search" },
  { id: "create", label: "Create / Add current module", keys: ["Ctrl", "Shift", "A"], action: "create" },
  { id: "edit", label: "Edit / Update current record", keys: ["Ctrl", "Shift", "E"], action: "edit" },
  { id: "delete", label: "Delete current/selected record", keys: ["Ctrl", "Shift", "Delete"], action: "delete" },
  { id: "submit", label: "Submit / Save current form", keys: ["Ctrl", "Enter"], action: "submit" },
  { id: "help", label: "Open keyboard shortcuts", keys: ["Ctrl", "Shift", "/"], action: "help" },

  { id: "dashboard", label: "Dashboard", keys: ["Alt", "1"], href: "/dashboard" },
  { id: "pos", label: "Sales / POS", keys: ["Alt", "2"], href: "/sales/pos" },
  { id: "products", label: "Products", keys: ["Alt", "3"], href: "/products" },
  { id: "purchases", label: "Purchases", keys: ["Alt", "4"], href: "/purchases" },
  { id: "inventory", label: "Inventory", keys: ["Alt", "5"], href: "/inventory" },
  { id: "customers", label: "Customers", keys: ["Alt", "6"], href: "/customers" },
  { id: "suppliers", label: "Suppliers", keys: ["Alt", "7"], href: "/suppliers" },
  { id: "invoices", label: "Invoices", keys: ["Alt", "8"], href: "/invoices" },
  { id: "payments", label: "Payments", keys: ["Alt", "9"], href: "/payments" },

  { id: "expenses", label: "Expenses", keys: ["Alt", "Shift", "1"], href: "/expenses" },
  { id: "profit", label: "Profit & Loss", keys: ["Alt", "Shift", "2"], href: "/profit-loss" },
  { id: "reports", label: "Reports", keys: ["Alt", "Shift", "3"], href: "/reports" },
  { id: "notifications", label: "Notifications", keys: ["Alt", "Shift", "4"], href: "/notifications" },
  { id: "shops", label: "Shops", keys: ["Alt", "Shift", "5"], href: "/shops" },
  { id: "users", label: "Users", keys: ["Alt", "Shift", "6"], href: "/users" },
  { id: "branches", label: "Branches", keys: ["Alt", "Shift", "7"], href: "/branches" },
  { id: "units", label: "Units", keys: ["Alt", "Shift", "8"], href: "/units" },
  { id: "brands", label: "Brands", keys: ["Alt", "Shift", "9"], href: "/brands" },
];

export function shortcutText(keys: string[]) {
  return keys.join(" + ");
}
