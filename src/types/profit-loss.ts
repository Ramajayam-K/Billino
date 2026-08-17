export type ShopRole =
  | "owner"
  | "admin"
  | "manager"
  | "cashier"
  | "inventory"
  | "accountant";

export interface ProfitLossContext {
  userId: string;
  shopId: string;
  branchId: string | null;
  role: ShopRole;
}

export interface ProfitLossQuery {
  preset?: "today" | "week" | "month" | "year" | "custom";
  start?: string;
  end?: string;
  branch?: string;
}

export interface ProfitLossSummary {
  revenue: number;
  cogs: number;
  grossProfit: number;
  grossMargin: number;
  expenses: number;
  netProfit: number;
  netMargin: number;
  invoiceCount: number;
  unitsSold: number;
}

export interface ProfitLossComparison {
  revenue: number | null;
  grossProfit: number | null;
  expenses: number | null;
  netProfit: number | null;
}

export interface TrendPoint {
  label: string;
  date: string;
  revenue: number;
  grossProfit: number;
  expenses: number;
  netProfit: number;
}

export interface ExpenseBreakdownItem {
  categoryId: string | null;
  category: string;
  amount: number;
  percentage: number;
}

export interface ProductProfitItem {
  productId: string | null;
  product: string;
  sku: string | null;
  unitsSold: number;
  revenue: number;
  cogs: number;
  profit: number;
  margin: number;
}

export interface ProfitLossReport {
  shopName: string;
  startDate: string;
  endDate: string;
  branchId: string | null;
  summary: ProfitLossSummary;
  previousPeriod: ProfitLossSummary;
  comparison: ProfitLossComparison;
  trend: TrendPoint[];
  expenseBreakdown: ExpenseBreakdownItem[];
  topProducts: ProductProfitItem[];
  lowProfitProducts: ProductProfitItem[];
  generatedAt: string;
}

export interface BranchOption {
  id: string;
  name: string;
}
