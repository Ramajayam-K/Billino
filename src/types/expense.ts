export type ExpenseShopRole = "owner" | "admin" | "manager" | "cashier" | "inventory" | "accountant";
export type ExpensePaymentMethod = "cash" | "upi" | "card" | "bank" | "wallet" | "other";
export type ExpensePeriod = "today" | "month" | "custom";

export interface ExpenseShopContext {
  userId: string;
  shopId: string;
  branchId: string | null;
  role: ExpenseShopRole;
}

export interface ExpenseCategory {
  id: string;
  name: string;
  is_active: boolean;
}

export interface ExpenseListFilters {
  query?: string;
  categoryId?: string;
  paymentMethod?: ExpensePaymentMethod | "all";
  dateFrom?: string;
  dateTo?: string;
  period?: ExpensePeriod;
  page?: number;
  pageSize?: number;
}

export interface ExpenseListItem {
  id: string;
  title: string;
  amount: string;
  expense_date: string;
  payment_method: string | null;
  reference_number: string | null;
  notes: string | null;
  receipt_url: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
  category_id: string | null;
  category_name: string | null;
  created_by_name: string | null;
}

export interface ExpenseListResult {
  expenses: ExpenseListItem[];
  count: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface ExpenseBreakdownItem {
  category_id: string | null;
  category_name: string;
  amount: string;
  percentage: number;
}

export interface ExpenseStats {
  today_total: string;
  today_count: number;
  month_total: string;
  month_count: number;
  period_total: string;
  period_count: number;
  largest_category_name: string | null;
  largest_category_amount: string;
  largest_category_percentage: number;
  breakdown: ExpenseBreakdownItem[];
}

export interface ExpenseDetail extends ExpenseListItem {
  branch_id: string | null;
  shop_id: string;
  activity: ExpenseActivity[];
}

export interface ExpenseActivity {
  id: string;
  action: "created" | "updated" | "deleted" | "receipt_uploaded";
  actor_name: string | null;
  created_at: string;
  metadata: Record<string, unknown>;
}

export interface ExpenseActionResult {
  ok: boolean;
  message: string;
  id?: string;
  fieldErrors?: Record<string, string>;
}
