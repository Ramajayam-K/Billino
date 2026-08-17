import { NextRequest, NextResponse } from "next/server";
import { getProfitLossReport } from "@/services/profit-loss/queries";
import type { ProfitLossQuery } from "@/types/profit-loss";

function xml(value: string) { return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); }
function cell(value: string | number, type: "String" | "Number" = typeof value === "number" ? "Number" : "String") { return `<Cell><Data ss:Type="${type}">${xml(String(value))}</Data></Cell>`; }

export async function GET(request: NextRequest) {
  const sp = request.nextUrl.searchParams;
  const query: ProfitLossQuery = { preset: (sp.get("preset") as ProfitLossQuery["preset"]) ?? "month", start: sp.get("start") ?? undefined, end: sp.get("end") ?? undefined, branch: sp.get("branch") ?? undefined };
  const report = await getProfitLossReport(query);
  const summaryRows = [["Metric","Amount"],["Revenue",report.summary.revenue],["COGS",report.summary.cogs],["Gross Profit",report.summary.grossProfit],["Gross Margin %",report.summary.grossMargin],["Expenses",report.summary.expenses],["Net Profit",report.summary.netProfit],["Net Margin %",report.summary.netMargin]];
  const productRows = [["Product","SKU","Units Sold","Revenue","COGS","Profit","Margin %"], ...report.topProducts.map((p) => [p.product,p.sku ?? "",p.unitsSold,p.revenue,p.cogs,p.profit,p.margin])];
  const expenseRows = [["Category","Amount","Percentage"], ...report.expenseBreakdown.map((e) => [e.category,e.amount,e.percentage])];
  const sheet = (name: string, rows: (string | number)[][]) => `<Worksheet ss:Name="${name}"><Table>${rows.map((r) => `<Row>${r.map((v) => cell(v)).join("")}</Row>`).join("")}</Table></Worksheet>`;
  const body = `<?xml version="1.0"?><Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">${sheet("Summary",summaryRows)}${sheet("Top Products",productRows)}${sheet("Expenses",expenseRows)}</Workbook>`;
  return new NextResponse(body, { headers: { "Content-Type": "application/vnd.ms-excel; charset=utf-8", "Content-Disposition": `attachment; filename="profit-loss-${report.startDate}-to-${report.endDate}.xls"`, "Cache-Control": "private, no-store" } });
}
