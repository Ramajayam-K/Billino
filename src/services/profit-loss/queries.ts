import "server-only";

import { createClient } from "@/lib/supabase/server";
import { logSupabaseError, makeDataError } from "@/lib/supabase-error";
import { requireProfitLossContext } from "@/services/profit-loss/auth";
import type { BranchOption, ProfitLossQuery, ProfitLossReport } from "@/types/profit-loss";

function isoDate(date: Date) {
  return date.toISOString().slice(0, 10);
}

export function resolveDateRange(query: ProfitLossQuery) {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const preset = query.preset ?? "month";
  let start = new Date(today);
  let end = new Date(today);

  if (preset === "week") {
    const day = (today.getDay() + 6) % 7;
    start.setDate(today.getDate() - day);
  } else if (preset === "month") {
    start = new Date(today.getFullYear(), today.getMonth(), 1);
    end = new Date(today.getFullYear(), today.getMonth() + 1, 0);
  } else if (preset === "year") {
    start = new Date(today.getFullYear(), 0, 1);
    end = new Date(today.getFullYear(), 11, 31);
  } else if (preset === "custom") {
    if (!query.start || !query.end) throw new Error("Select both start and end dates.");
    start = new Date(`${query.start}T00:00:00`);
    end = new Date(`${query.end}T00:00:00`);
    if (Number.isNaN(start.valueOf()) || Number.isNaN(end.valueOf())) {
      throw new Error("Invalid custom date range.");
    }
    if (start > end) throw new Error("Start date cannot be after end date.");
  }

  return { preset, startDate: isoDate(start), endDate: isoDate(end) };
}

function num(value: unknown) {
  const parsed = Number(value ?? 0);
  return Number.isFinite(parsed) ? parsed : 0;
}

function normalizeReport(raw: Record<string, unknown>): ProfitLossReport {
  const summary = (raw.summary ?? {}) as Record<string, unknown>;
  const previous = (raw.previousPeriod ?? raw.previous_period ?? {}) as Record<string, unknown>;
  const comparison = (raw.comparison ?? {}) as Record<string, unknown>;
  const normalizeSummary = (x: Record<string, unknown>) => ({
    revenue: num(x.revenue), cogs: num(x.cogs), grossProfit: num(x.grossProfit ?? x.gross_profit),
    grossMargin: num(x.grossMargin ?? x.gross_margin), expenses: num(x.expenses),
    netProfit: num(x.netProfit ?? x.net_profit), netMargin: num(x.netMargin ?? x.net_margin),
    invoiceCount: num(x.invoiceCount ?? x.invoice_count), unitsSold: num(x.unitsSold ?? x.units_sold),
  });
  return {
    shopName: String(raw.shopName ?? raw.shop_name ?? "Billnivo"),
    startDate: String(raw.startDate ?? raw.start_date ?? ""),
    endDate: String(raw.endDate ?? raw.end_date ?? ""),
    branchId: (raw.branchId ?? raw.branch_id ?? null) as string | null,
    summary: normalizeSummary(summary),
    previousPeriod: normalizeSummary(previous),
    comparison: {
      revenue: comparison.revenue == null ? null : num(comparison.revenue),
      grossProfit: comparison.grossProfit == null && comparison.gross_profit == null ? null : num(comparison.grossProfit ?? comparison.gross_profit),
      expenses: comparison.expenses == null ? null : num(comparison.expenses),
      netProfit: comparison.netProfit == null && comparison.net_profit == null ? null : num(comparison.netProfit ?? comparison.net_profit),
    },
    trend: Array.isArray(raw.trend) ? raw.trend.map((v) => {
      const x = v as Record<string, unknown>;
      return { label: String(x.label ?? ""), date: String(x.date ?? ""), revenue: num(x.revenue), grossProfit: num(x.grossProfit ?? x.gross_profit), expenses: num(x.expenses), netProfit: num(x.netProfit ?? x.net_profit) };
    }) : [],
    expenseBreakdown: Array.isArray(raw.expenseBreakdown ?? raw.expense_breakdown) ? ((raw.expenseBreakdown ?? raw.expense_breakdown) as unknown[]).map((v) => {
      const x = v as Record<string, unknown>;
      return { categoryId: (x.categoryId ?? x.category_id ?? null) as string | null, category: String(x.category ?? "Uncategorized"), amount: num(x.amount), percentage: num(x.percentage) };
    }) : [],
    topProducts: normalizeProducts(raw.topProducts ?? raw.top_products),
    lowProfitProducts: normalizeProducts(raw.lowProfitProducts ?? raw.low_profit_products),
    generatedAt: String(raw.generatedAt ?? raw.generated_at ?? new Date().toISOString()),
  };
}

function normalizeProducts(value: unknown) {
  if (!Array.isArray(value)) return [];
  return value.map((v) => {
    const x = v as Record<string, unknown>;
    return { productId: (x.productId ?? x.product_id ?? null) as string | null, product: String(x.product ?? "Unknown product"), sku: (x.sku ?? null) as string | null, unitsSold: num(x.unitsSold ?? x.units_sold), revenue: num(x.revenue), cogs: num(x.cogs), profit: num(x.profit), margin: num(x.margin) };
  });
}

export async function getProfitLossReport(query: ProfitLossQuery): Promise<ProfitLossReport> {
  const context = await requireProfitLossContext();
  const range = resolveDateRange(query);
  const supabase = await createClient();

  const branchId = context.branchId ?? query.branch ?? null;
  const { data, error } = await supabase.rpc("billnivo_profit_loss_report", {
    p_start_date: range.startDate,
    p_end_date: range.endDate,
    p_branch_id: branchId,
  });
  if (error) {
    logSupabaseError("billnivo_profit_loss_report failed", error);
    throw makeDataError("Unable to calculate Profit & Loss. Please try again.", error);
  }
  return normalizeReport((data ?? {}) as Record<string, unknown>);
}

export async function getProfitLossBranches(): Promise<BranchOption[]> {
  const context = await requireProfitLossContext();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("billnivo_profit_loss_branches");
  if (error) {
    logSupabaseError("profit-loss branches failed", error);
    throw makeDataError("Unable to load branches.", error);
  }
  const branches = Array.isArray(data) ? data : [];
  const normalized = branches.map((row) => {
    const value = row as Record<string, unknown>;
    return { id: String(value.id ?? ""), name: String(value.name ?? "") };
  }).filter((row) => row.id && row.name);
  return context.branchId ? normalized.filter((row) => row.id === context.branchId) : normalized;
}
