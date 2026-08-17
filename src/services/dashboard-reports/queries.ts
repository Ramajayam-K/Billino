import "server-only";

import { createClient } from "@/lib/supabase/server";
import { logSupabaseError, makeDataError } from "@/lib/supabase-error";
import { requireDashboardContext, requireReportsContext } from "@/services/dashboard-reports/auth";
import type { BranchOption, DashboardData, DatePreset, ReportInsights, ReportQuery, ReportResult, ReportType } from "@/types/dashboard-reports";

function n(value: unknown) { const x = Number(value ?? 0); return Number.isFinite(x) ? x : 0; }
function s(value: unknown) { return value == null ? "" : String(value); }
function iso(d: Date) { return d.toISOString().slice(0, 10); }

export function resolveReportRange(query: ReportQuery) {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const preset: DatePreset = query.preset ?? "month";
  let start = new Date(today); let end = new Date(today);
  if (preset === "yesterday") { start.setDate(start.getDate() - 1); end = new Date(start); }
  if (preset === "week") { const day = (today.getDay() + 6) % 7; start.setDate(today.getDate() - day); }
  if (preset === "month") { start = new Date(today.getFullYear(), today.getMonth(), 1); end = new Date(today.getFullYear(), today.getMonth() + 1, 0); }
  if (preset === "year") { start = new Date(today.getFullYear(), 0, 1); end = new Date(today.getFullYear(), 11, 31); }
  if (preset === "custom") {
    if (!query.start || !query.end) throw new Error("Select both start and end dates.");
    start = new Date(`${query.start}T00:00:00`); end = new Date(`${query.end}T00:00:00`);
    if (Number.isNaN(start.valueOf()) || Number.isNaN(end.valueOf()) || start > end) throw new Error("Invalid custom date range.");
  }
  return { preset, startDate: iso(start), endDate: iso(end) };
}

export async function getDashboardBranches(): Promise<BranchOption[]> {
  const context = await requireDashboardContext();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("billnivo_dashboard_branches");
  if (error) { logSupabaseError("billnivo_dashboard_branches failed", error); throw makeDataError("Unable to load branches.", error); }
  const rows = (Array.isArray(data) ? data : []).map((x) => {
    const r = x as Record<string, unknown>;
    return { id: s(r.id), name: s(r.name), code: r.code == null ? null : s(r.code) };
  }).filter((x) => x.id && x.name);
  return context.branchId ? rows.filter((x) => x.id === context.branchId) : rows;
}

export async function getDashboardData(branch?: string): Promise<DashboardData> {
  const context = await requireDashboardContext();
  const supabase = await createClient();
  const branchId = context.branchId ?? branch ?? null;
  const { data, error } = await supabase.rpc("billnivo_dashboard_summary", { p_branch_id: branchId });
  if (error) {
    logSupabaseError("billnivo_dashboard_summary failed", error);
    throw makeDataError("Unable to load dashboard data. Please try again.", error);
  }
  const raw = (data ?? {}) as Record<string, unknown>;
  const metric = (key: string) => {
    const x = (raw[key] ?? {}) as Record<string, unknown>;
    return { value: n(x.value), previous: n(x.previous), changePercent: x.change_percent == null ? null : n(x.change_percent) };
  };
  const product = (v: unknown) => { const x = v as Record<string, unknown>; return { id: x.id == null ? null : s(x.id), name: s(x.name), sku: x.sku == null ? null : s(x.sku), quantity: n(x.quantity), revenue: n(x.revenue), stock: n(x.stock), minimumStock: n(x.minimum_stock) }; };
  return {
    shopName: s(raw.shop_name || "Billnivo"), branchName: raw.branch_name == null ? null : s(raw.branch_name), generatedAt: s(raw.generated_at || new Date().toISOString()),
    todaySales: metric("today_sales"), todayProfit: metric("today_profit"), todayExpenses: metric("today_expenses"), todayInvoices: metric("today_invoices"),
    customerDue: n(raw.customer_due), supplierDue: n(raw.supplier_due), stockInvestment: n(raw.stock_investment), totalProducts: n(raw.total_products), lowStockCount: n(raw.low_stock_count), outOfStockCount: n(raw.out_of_stock_count),
    salesTrend: (Array.isArray(raw.sales_trend) ? raw.sales_trend : []).map((v) => { const x = v as Record<string, unknown>; return { date: s(x.date), label: s(x.label), sales: n(x.sales), profit: n(x.profit) }; }),
    paymentBreakdown: (Array.isArray(raw.payment_breakdown) ? raw.payment_breakdown : []).map((v) => { const x = v as Record<string, unknown>; return { method: s(x.method), amount: n(x.amount), percentage: n(x.percentage) }; }),
    recentInvoices: (Array.isArray(raw.recent_invoices) ? raw.recent_invoices : []).map((v) => { const x = v as Record<string, unknown>; return { id: s(x.id), invoiceNumber: s(x.invoice_number), customer: s(x.customer), amount: n(x.amount), paymentMethod: s(x.payment_method), paymentStatus: s(x.payment_status), invoiceDate: s(x.invoice_date) }; }),
    topProducts: (Array.isArray(raw.top_products) ? raw.top_products : []).map(product), lowStockProducts: (Array.isArray(raw.low_stock_products) ? raw.low_stock_products : []).map(product), outOfStockProducts: (Array.isArray(raw.out_of_stock_products) ? raw.out_of_stock_products : []).map(product),
    alerts: (Array.isArray(raw.alerts) ? raw.alerts : []).map((v) => { const x = v as Record<string, unknown>; return { type: s(x.type) as "low_stock" | "customer_due" | "supplier_due", title: s(x.title), detail: s(x.detail), amount: n(x.amount), count: n(x.count), href: s(x.href) }; }),
  };
}

const REPORT_TYPES: ReportType[] = ["sales","purchases","inventory","stock_investment","product_sales","customer_sales","payment_modes","expenses","customer_due","supplier_due","profit_loss"];
export async function getReport(query: ReportQuery): Promise<ReportResult> {
  const context = await requireReportsContext();
  const range = resolveReportRange(query);
  const type = REPORT_TYPES.includes(query.type as ReportType) ? query.type as ReportType : "sales";
  const branchId = context.branchId ?? query.branch ?? null;
  const page = Math.max(1, Math.floor(query.page ?? 1));
  const pageSize = Math.min(1000, Math.max(10, Math.floor(query.pageSize ?? 10)));
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("billnivo_report_data", {
    p_report_type: type,
    p_start_date: range.startDate,
    p_end_date: range.endDate,
    p_branch_id: branchId,
    p_search: query.search?.trim() || null,
    p_sort: query.sort || null,
    p_direction: query.direction ?? "desc",
    p_page: page,
    p_page_size: pageSize,
  });
  if (error) { logSupabaseError("billnivo_report_data failed", error); throw makeDataError("Unable to load report data. Please try again.", error); }
  const raw = (data ?? {}) as Record<string, unknown>;
  const total = n(raw.total);
  return {
    type, title: s(raw.title || "Report"), startDate: s(raw.start_date || range.startDate), endDate: s(raw.end_date || range.endDate), branchId, branchName: raw.branch_name == null ? null : s(raw.branch_name),
    columns: Array.isArray(raw.columns) ? raw.columns as ReportResult["columns"] : [], summary: Array.isArray(raw.summary) ? raw.summary as ReportResult["summary"] : [], rows: Array.isArray(raw.rows) ? raw.rows as ReportResult["rows"] : [], total, page, pageSize, totalPages: Math.max(1, Math.ceil(total / pageSize)), generatedAt: s(raw.generated_at || new Date().toISOString()),
  };
}

export async function getReportInsights(query: ReportQuery): Promise<ReportInsights> {
  const context = await requireReportsContext();
  const range = resolveReportRange(query);
  const branchId = context.branchId ?? query.branch ?? null;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("billnivo_report_insights", { p_start_date: range.startDate, p_end_date: range.endDate, p_branch_id: branchId });
  if (error) { logSupabaseError("billnivo_report_insights failed", error); throw makeDataError("Unable to load report charts.", error); }
  const raw = (data ?? {}) as Record<string, unknown>;
  return {
    trend: (Array.isArray(raw.trend) ? raw.trend : []).map((v) => { const x=v as Record<string,unknown>; return { date:s(x.date),label:s(x.label),sales:n(x.sales),profit:n(x.profit) }; }),
    paymentBreakdown: (Array.isArray(raw.payment_breakdown) ? raw.payment_breakdown : []).map((v) => { const x=v as Record<string,unknown>; return { method:s(x.method),amount:n(x.amount),percentage:n(x.percentage) }; }),
  };
}
