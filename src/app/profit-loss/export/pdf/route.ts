import { NextRequest, NextResponse } from "next/server";
import { buildProfitLossPdf } from "@/lib/profit-loss/pdf";
import { getProfitLossReport } from "@/services/profit-loss/queries";
import type { ProfitLossQuery } from "@/types/profit-loss";

export async function GET(request: NextRequest) {
  const sp = request.nextUrl.searchParams;
  const query: ProfitLossQuery = { preset: (sp.get("preset") as ProfitLossQuery["preset"]) ?? "month", start: sp.get("start") ?? undefined, end: sp.get("end") ?? undefined, branch: sp.get("branch") ?? undefined };
  const report = await getProfitLossReport(query);
  const pdf = buildProfitLossPdf(report, report.shopName);
  return new NextResponse(pdf, { headers: { "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="profit-loss-${report.startDate}-to-${report.endDate}.pdf"`, "Cache-Control": "private, no-store" } });
}
