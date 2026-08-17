import { NextRequest, NextResponse } from "next/server";
import { getProfitLossReport } from "@/services/profit-loss/queries";
import type { ProfitLossQuery } from "@/types/profit-loss";

function esc(value: string) { return value.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;"); }
function money(value: number) { return new Intl.NumberFormat("en-IN",{style:"currency",currency:"INR",maximumFractionDigits:0}).format(value); }

export async function GET(request: NextRequest) {
  const sp=request.nextUrl.searchParams;
  const report=await getProfitLossReport({preset:(sp.get("preset") as ProfitLossQuery["preset"])??"month",start:sp.get("start")??undefined,end:sp.get("end")??undefined,branch:sp.get("branch")??undefined});
  const rows=[["Revenue",report.summary.revenue],["Cost of Goods Sold",report.summary.cogs],["Gross Profit",report.summary.grossProfit],["Expenses",report.summary.expenses],["Net Profit",report.summary.netProfit]] as const;
  const products=report.topProducts.map((p)=>`<tr><td>${esc(p.product)}</td><td>${p.unitsSold}</td><td>${money(p.revenue)}</td><td>${money(p.profit)}</td><td>${p.margin.toFixed(1)}%</td></tr>`).join("");
  const html=`<!doctype html><html><head><meta charset="utf-8"><title>Profit & Loss</title><style>body{font-family:Arial,sans-serif;padding:32px;color:#111}table{width:100%;border-collapse:collapse;margin-top:20px}th,td{padding:9px;border-bottom:1px solid #ddd;text-align:left}.num{text-align:right}@media print{button{display:none}}</style></head><body><header><h1>${esc(report.shopName)} — Profit & Loss</h1><p>${report.startDate} to ${report.endDate}</p></header><button onclick="window.print()">Print</button><table>${rows.map(([l,v])=>`<tr><td>${l}</td><td class="num"><strong>${money(v)}</strong></td></tr>`).join("")}</table><h2>Top Profitable Products</h2><table><thead><tr><th>Product</th><th>Units</th><th>Revenue</th><th>Profit</th><th>Margin</th></tr></thead><tbody>${products}</tbody></table><script>window.addEventListener('load',()=>window.print())</script></body></html>`;
  return new NextResponse(html,{headers:{"Content-Type":"text/html; charset=utf-8","Cache-Control":"private, no-store"}});
}
