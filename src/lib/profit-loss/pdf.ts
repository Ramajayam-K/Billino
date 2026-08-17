import type { ProfitLossReport } from "@/types/profit-loss";

function esc(text: string) { return text.replace(/[\\()]/g, (m) => `\\${m}`); }
function money(value: number) { return `INR ${Math.round(value).toLocaleString("en-IN")}`; }

export function buildProfitLossPdf(report: ProfitLossReport, shopName: string) {
  const lines = [
    "BILLNIVO - PROFIT & LOSS", shopName, `${report.startDate} to ${report.endDate}`, "",
    `Revenue: ${money(report.summary.revenue)}`, `COGS: ${money(report.summary.cogs)}`,
    `Gross Profit: ${money(report.summary.grossProfit)}`, `Gross Margin: ${report.summary.grossMargin.toFixed(2)}%`,
    `Expenses: ${money(report.summary.expenses)}`, `Net Profit: ${money(report.summary.netProfit)}`,
    `Net Margin: ${report.summary.netMargin.toFixed(2)}%`, "", "Top Profitable Products",
    ...report.topProducts.slice(0, 10).map((p, i) => `${i + 1}. ${p.product} | Revenue ${money(p.revenue)} | Profit ${money(p.profit)} | ${p.margin.toFixed(1)}%`),
    "", "Expense Breakdown", ...report.expenseBreakdown.slice(0, 10).map((e) => `${e.category}: ${money(e.amount)} (${e.percentage.toFixed(1)}%)`),
    "", `Generated ${new Date(report.generatedAt).toLocaleString("en-IN")}`,
  ];
  const stream = [`BT /F1 16 Tf 50 790 Td (${esc(lines[0])}) Tj`, "/F1 10 Tf"].concat(lines.slice(1).map((line) => `0 -18 Td (${esc(line)}) Tj`)).concat(["ET"]).join("\n");
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>", "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>",
    `<< /Length ${Buffer.byteLength(stream)} >>\nstream\n${stream}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];
  let pdf = "%PDF-1.4\n"; const offsets = [0];
  objects.forEach((obj, i) => { offsets.push(Buffer.byteLength(pdf)); pdf += `${i + 1} 0 obj\n${obj}\nendobj\n`; });
  const xref = Buffer.byteLength(pdf); pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  offsets.slice(1).forEach((o) => { pdf += `${String(o).padStart(10, "0")} 00000 n \n`; });
  pdf += `trailer << /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return Buffer.from(pdf, "binary");
}
