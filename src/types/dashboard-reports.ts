export type ShopRole = "owner" | "admin" | "manager" | "cashier" | "inventory" | "accountant";

export type DashboardReportContext = {
  userId: string;
  shopId: string;
  branchId: string | null;
  role: ShopRole;
  fullName: string;
};

export type BranchOption = { id: string; name: string; code?: string | null };

export type DashboardMetric = {
  value: number;
  previous?: number;
  changePercent?: number | null;
};

export type TrendPoint = { date: string; label: string; sales: number; profit: number };
export type PaymentSlice = { method: string; amount: number; percentage: number };
export type RecentInvoice = { id: string; invoiceNumber: string; customer: string; amount: number; paymentMethod: string; paymentStatus: string; invoiceDate: string };
export type DashboardProduct = { id: string | null; name: string; sku: string | null; quantity: number; revenue?: number; stock?: number; minimumStock?: number };
export type BusinessAlert = { type: "low_stock" | "customer_due" | "supplier_due"; title: string; detail: string; amount?: number; count?: number; href: string };

export type DashboardData = {
  shopName: string;
  branchName: string | null;
  generatedAt: string;
  todaySales: DashboardMetric;
  todayProfit: DashboardMetric;
  todayExpenses: DashboardMetric;
  todayInvoices: DashboardMetric;
  customerDue: number;
  supplierDue: number;
  stockInvestment: number;
  totalProducts: number;
  lowStockCount: number;
  outOfStockCount: number;
  salesTrend: TrendPoint[];
  paymentBreakdown: PaymentSlice[];
  recentInvoices: RecentInvoice[];
  topProducts: DashboardProduct[];
  lowStockProducts: DashboardProduct[];
  outOfStockProducts: DashboardProduct[];
  alerts: BusinessAlert[];
};

export type DatePreset = "today" | "yesterday" | "week" | "month" | "year" | "custom";
export type ReportType = "sales" | "purchases" | "inventory" | "stock_investment" | "product_sales" | "customer_sales" | "payment_modes" | "expenses" | "customer_due" | "supplier_due" | "profit_loss";
export type SortDirection = "asc" | "desc";

export type ReportQuery = {
  type?: ReportType;
  preset?: DatePreset;
  start?: string;
  end?: string;
  branch?: string;
  search?: string;
  sort?: string;
  direction?: SortDirection;
  page?: number;
  pageSize?: number;
};

export type ReportColumn = { key: string; label: string; kind?: "text" | "money" | "number" | "date" | "status" };
export type ReportSummaryMetric = { key: string; label: string; value: number; kind?: "money" | "number" | "percent" };
export type ReportRow = Record<string, string | number | null>;

export type ReportResult = {
  type: ReportType;
  title: string;
  startDate: string;
  endDate: string;
  branchId: string | null;
  branchName: string | null;
  columns: ReportColumn[];
  summary: ReportSummaryMetric[];
  rows: ReportRow[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  generatedAt: string;
};

export type ReportInsights = { trend: TrendPoint[]; paymentBreakdown: PaymentSlice[] };
