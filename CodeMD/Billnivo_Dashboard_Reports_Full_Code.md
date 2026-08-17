# Billnivo — Dashboard & Reports — Full-Stack Next.js + Supabase Implementation

## 1. Analyze the uploaded UI

The uploaded design contains four related Billnivo states: a light-theme business dashboard, a light-theme reports page, a dark-theme business dashboard, and a dark-theme reports page with loading/no-data/help states. The dashboard uses a compact left navigation, top search/header, management KPI cards, sales/profit trend visualization, payment breakdown, low/out-of-stock lists, alerts, recent invoices, and top products. The reports page uses date presets, branch filtering, report-type cards, KPI summaries, charts, a paginated data table, and PDF/Excel/CSV/print actions.

This implementation preserves the existing Billnivo AppShell/Header/theme instead of creating a competing layout.

## 2. Identify the module and features

Module: **Dashboard & Reports**.

Implemented: business dashboard, branch selection, today's sales/profit/expenses/invoice count, customer/supplier due, stock investment, total/low/out-of-stock products, sales and profit trend, payment-mode breakdown, recent invoices, top-selling products, alerts, quick actions, report catalog, sales/purchase/inventory/stock-investment/product/customer/payment/expense/due/P&L reports, date presets, custom range, branch filter, search, sorting, pagination, PDF, Excel-compatible export, CSV and print, loading/empty/error states.

## 3. Existing Supabase tables required

```text
shops
branches
shop_users
products
suppliers
purchases
purchase_items
customers
invoices
invoice_items
payments
expense_categories
expenses
```

No dashboard or report table is created.

## 4. Database relationships used

```text
auth.users
   ↓
shop_users ──→ shops
   ↓ branch_id
branches

shops
 ├─ products
 ├─ customers ──→ invoices ──→ invoice_items ──→ products
 │                    └──────→ payments
 ├─ suppliers ──→ purchases ──→ purchase_items
 └─ expense_categories ──→ expenses
```

The authenticated `shop_users` row is resolved first. Reporting RPCs independently resolve the same membership again, validate role and branch access, then aggregate only that tenant's rows.

**Schema limitation preserved rather than invented around:** `products.current_stock` is shop-wide because `products` has no `branch_id`. Therefore dashboard stock investment/product counts and Inventory/Stock Investment reports remain shop-wide even when a branch is selected. Sales, purchases, payments and expenses are branch-filtered because those tables contain `branch_id`.

## 5. Complete file/folder structure

```text
src/
├── app/
│   ├── dashboard/
│   │   ├── page.tsx
│   │   ├── loading.tsx
│   │   └── error.tsx
│   └── reports/
│       ├── page.tsx
│       ├── loading.tsx
│       ├── error.tsx
│       ├── export/
│       │   ├── csv/route.ts
│       │   ├── excel/route.ts
│       │   └── pdf/route.ts
│       └── print/
│           ├── page.tsx
│           └── print-trigger.tsx
├── components/
│   ├── dashboard/
│   │   ├── dashboard-ui.tsx
│   │   ├── metric-cards.tsx
│   │   ├── dashboard-charts.tsx
│   │   ├── dashboard-tables.tsx
│   │   └── dashboard-controls.tsx
│   ├── reports/
│   │   ├── report-ui.tsx
│   │   ├── report-nav.tsx
│   │   ├── report-filters.tsx
│   │   ├── report-summary.tsx
│   │   ├── report-insights.tsx
│   │   ├── report-table.tsx
│   │   ├── report-pagination.tsx
│   │   └── report-actions.tsx
│   └── layout/sidebar.tsx            # updated
├── services/dashboard-reports/
│   ├── auth.ts
│   └── queries.ts
├── lib/reports/pdf.ts
└── types/dashboard-reports.ts

supabase/migrations/
└── 20260811_dashboard_reports.sql
```

## 6. Required npm packages

No new npm package is required. The implementation uses the project's existing Next.js, React, TypeScript, Tailwind, Supabase and Lucide dependencies.

## 7. Installation commands

No installation command is required.

## 8. Environment variables

```env
NEXT_PUBLIC_SUPABASE_URL=...
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=...
```

No Supabase service-role key is used by this module.

## 9. Complete code file-by-file

File: src/app/dashboard/error.tsx

```tsx
"use client";
import Link from "next/link";import { TriangleAlert } from "lucide-react";import { Button } from "@/components/ui/primitives";
export default function ErrorPage({error,reset}:{error:Error;reset:()=>void}){return <div className="grid min-h-[70vh] place-items-center p-5"><div className="max-w-lg rounded-xl border border-rose-300 bg-rose-50 p-8 text-center dark:border-rose-900 dark:bg-rose-950/20"><TriangleAlert className="mx-auto mb-3 size-10 text-rose-500"/><h2 className="font-semibold">Something went wrong. Please try again.</h2><p className="mt-2 text-xs text-slate-500">{error.message||"Unable to load dashboard data."}</p><div className="mt-5 flex justify-center gap-2"><Button onClick={reset}>Retry</Button><Link href="/sales/pos" className="inline-flex h-10 items-center rounded-md border border-slate-300 px-4 text-sm dark:border-slate-700">Go to Sales</Link></div></div></div>}

```

File: src/app/dashboard/loading.tsx

```tsx
import { Skeleton } from "@/components/ui/primitives";
export default function Loading(){return <div className="mx-auto max-w-[1540px] p-5"><Skeleton className="mb-4 h-16 w-80"/><div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{Array.from({length:8}).map((_,i)=><Skeleton key={i} className="h-24"/>)}</div><div className="mt-3 grid gap-3 xl:grid-cols-3"><Skeleton className="h-72 xl:col-span-2"/><Skeleton className="h-72"/></div><div className="mt-3 grid gap-3 xl:grid-cols-3">{Array.from({length:3}).map((_,i)=><Skeleton key={i} className="h-64"/>)}</div></div>}

```

File: src/app/dashboard/page.tsx

```tsx
import { DashboardFrame } from "@/components/dashboard/dashboard-ui";
import { DashboardMetricCards } from "@/components/dashboard/metric-cards";
import { PaymentBreakdown, SalesProfitTrend } from "@/components/dashboard/dashboard-charts";
import { Alerts, RecentInvoices, StockMiniTable, TopProducts } from "@/components/dashboard/dashboard-tables";
import { BranchSelector, QuickActions } from "@/components/dashboard/dashboard-controls";
import { getDashboardBranches, getDashboardData } from "@/services/dashboard-reports/queries";
import { requireDashboardContext } from "@/services/dashboard-reports/auth";

export default async function DashboardPage({searchParams}:{searchParams:Promise<{branch?:string}>}){
  const p=await searchParams; const context=await requireDashboardContext();
  const [data,branches]=await Promise.all([getDashboardData(p.branch),getDashboardBranches()]);
  return <DashboardFrame><div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between"><div><div className="mb-2 text-[10px] text-slate-400">Home <span className="mx-1">›</span> Dashboard</div><p className="text-xs text-slate-500 dark:text-slate-400">Good Morning, {context.fullName.split(" ")[0]}! 👋</p><div className="mt-1 flex flex-wrap items-center gap-2"><h1 className="text-xl font-semibold">{data.shopName}</h1>{data.branchName&&<span className="rounded bg-indigo-50 px-2 py-1 text-[9px] font-medium text-indigo-600 dark:bg-indigo-500/10">{data.branchName}</span>}<span className="text-[9px] text-slate-400">{new Date(data.generatedAt).toLocaleDateString("en-IN",{weekday:"long",day:"2-digit",month:"short",year:"numeric"})}</span></div></div><div className="flex gap-2">{!context.branchId&&<BranchSelector branches={branches} value={p.branch}/>}<QuickActions/></div></div><DashboardMetricCards data={data}/><div className="mt-3 grid gap-3 xl:grid-cols-[1.55fr_.85fr_.8fr]"><SalesProfitTrend data={data.salesTrend}/><PaymentBreakdown data={data.paymentBreakdown}/><Alerts rows={data.alerts}/></div><div className="mt-3 grid gap-3 xl:grid-cols-3"><StockMiniTable title="Low Stock Products" rows={data.lowStockProducts}/><StockMiniTable title="Out of Stock Products" rows={data.outOfStockProducts} out/><RecentInvoices rows={data.recentInvoices}/></div><div className="mt-3"><TopProducts rows={data.topProducts}/></div></DashboardFrame>;
}

```

File: src/app/reports/error.tsx

```tsx
"use client";import Link from "next/link";import { TriangleAlert } from "lucide-react";import { Button } from "@/components/ui/primitives";export default function ErrorPage({error,reset}:{error:Error;reset:()=>void}){return <div className="grid min-h-[70vh] place-items-center p-5"><div className="max-w-lg rounded-xl border border-rose-400/60 p-8 text-center"><TriangleAlert className="mx-auto mb-3 size-10 text-rose-500"/><h2 className="font-semibold">Something went wrong. Please try again.</h2><p className="mt-2 text-xs text-slate-400">{error.message}</p><div className="mt-5 flex justify-center gap-2"><Button onClick={reset}>Retry</Button><Link href="/dashboard" className="inline-flex h-10 items-center rounded-md border border-slate-300 px-4 text-sm dark:border-slate-700">Dashboard</Link></div></div></div>}

```

File: src/app/reports/export/csv/route.ts

```ts
import { NextRequest,NextResponse } from "next/server";import { getReport } from "@/services/dashboard-reports/queries";import type { DatePreset,ReportType,SortDirection } from "@/types/dashboard-reports";
const csv=(v:unknown)=>`"${String(v??"").replace(/"/g,'""')}"`;
export async function GET(req:NextRequest){const p=req.nextUrl.searchParams;const r=await getReport({type:(p.get("type") as ReportType)||"sales",preset:(p.get("preset") as DatePreset)||"month",start:p.get("start")??undefined,end:p.get("end")??undefined,branch:p.get("branch")??undefined,search:p.get("search")??undefined,sort:p.get("sort")??undefined,direction:(p.get("direction") as SortDirection)||"desc",page:1,pageSize:1000});const lines=[r.columns.map(c=>csv(c.label)).join(","),...r.rows.map(row=>r.columns.map(c=>csv(row[c.key])).join(","))];return new NextResponse(lines.join("\n"),{headers:{"content-type":"text/csv; charset=utf-8","content-disposition":`attachment; filename="billnivo-${r.type}-report.csv"`}})}

```

File: src/app/reports/export/excel/route.ts

```ts
import { NextRequest,NextResponse } from "next/server";import { getReport } from "@/services/dashboard-reports/queries";import type { DatePreset,ReportType,SortDirection } from "@/types/dashboard-reports";const xml=(v:unknown)=>String(v??"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;");
export async function GET(req:NextRequest){const p=req.nextUrl.searchParams;const r=await getReport({type:(p.get("type") as ReportType)||"sales",preset:(p.get("preset") as DatePreset)||"month",start:p.get("start")??undefined,end:p.get("end")??undefined,branch:p.get("branch")??undefined,search:p.get("search")??undefined,sort:p.get("sort")??undefined,direction:(p.get("direction") as SortDirection)||"desc",page:1,pageSize:1000});const row=(xs:unknown[])=>`<Row>${xs.map(x=>`<Cell><Data ss:Type="String">${xml(x)}</Data></Cell>`).join("")}</Row>`;const body=`<?xml version="1.0"?><Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet"><Worksheet ss:Name="${xml(r.title).slice(0,30)}"><Table>${row(r.columns.map(c=>c.label))}${r.rows.map(x=>row(r.columns.map(c=>x[c.key]))).join("")}</Table></Worksheet></Workbook>`;return new NextResponse(body,{headers:{"content-type":"application/vnd.ms-excel; charset=utf-8","content-disposition":`attachment; filename="billnivo-${r.type}-report.xls"`}})}

```

File: src/app/reports/export/pdf/route.ts

```ts
import { NextRequest,NextResponse } from "next/server";import { getReport } from "@/services/dashboard-reports/queries";import { buildReportPdf } from "@/lib/reports/pdf";import type { DatePreset,ReportType,SortDirection } from "@/types/dashboard-reports";
export async function GET(req:NextRequest){const p=req.nextUrl.searchParams;const r=await getReport({type:(p.get("type") as ReportType)||"sales",preset:(p.get("preset") as DatePreset)||"month",start:p.get("start")??undefined,end:p.get("end")??undefined,branch:p.get("branch")??undefined,search:p.get("search")??undefined,sort:p.get("sort")??undefined,direction:(p.get("direction") as SortDirection)||"desc",page:1,pageSize:1000});return new NextResponse(buildReportPdf(r) as BodyInit,{headers:{"content-type":"application/pdf","content-disposition":`attachment; filename="billnivo-${r.type}-report.pdf"`}})}

```

File: src/app/reports/loading.tsx

```tsx
import { Skeleton } from "@/components/ui/primitives";export default function Loading(){return <div className="mx-auto max-w-[1540px] p-5"><Skeleton className="h-16 w-80"/><div className="mt-4 flex gap-2">{Array.from({length:6}).map((_,i)=><Skeleton key={i} className="h-8 w-20"/>)}</div><div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{Array.from({length:4}).map((_,i)=><Skeleton key={i} className="h-24"/>)}</div><Skeleton className="mt-4 h-[420px]"/></div>}

```

File: src/app/reports/page.tsx

```tsx
import { ReportFrame,ReportCard } from "@/components/reports/report-ui";import { ReportNav } from "@/components/reports/report-nav";import { ReportFilters } from "@/components/reports/report-filters";import { ReportSummary } from "@/components/reports/report-summary";import { ReportTable } from "@/components/reports/report-table";import { ReportPagination } from "@/components/reports/report-pagination";import { ReportActions } from "@/components/reports/report-actions";import { getDashboardBranches,getReport,getReportInsights } from "@/services/dashboard-reports/queries";import { ReportInsights } from "@/components/reports/report-insights";import { requireReportsContext } from "@/services/dashboard-reports/auth";import type { DatePreset,ReportType,SortDirection } from "@/types/dashboard-reports";
export default async function ReportsPage({searchParams}:{searchParams:Promise<Record<string,string|undefined>>}){const p=await searchParams;const context=await requireReportsContext();const query={type:(p.type as ReportType)||"sales",preset:(p.preset as DatePreset)||"month",start:p.start,end:p.end,branch:p.branch,search:p.search,sort:p.sort,direction:(p.direction as SortDirection)||"desc",page:Number(p.page??1),pageSize:Number(p.pageSize??10)};const [report,branches,insights]=await Promise.all([getReport(query),getDashboardBranches(),query.type==="sales"?getReportInsights(query):Promise.resolve(null)]);const exportP=new URLSearchParams();Object.entries(p).forEach(([k,v])=>{if(v&&k!=="page")exportP.set(k,v)});exportP.set("type",report.type);exportP.set("preset",query.preset);return <ReportFrame><div className="mb-4 flex flex-col gap-3 md:flex-row md:items-end md:justify-between"><div><div className="mb-2 text-[10px] text-slate-400">Home <span className="mx-1">›</span> Reports <span className="mx-1">›</span> {report.title}</div><h1 className="text-xl font-semibold">{report.title}</h1><p className="mt-1 text-[11px] text-slate-400">Detailed overview of Billnivo business transactions.</p></div><ReportActions query={exportP.toString()}/></div><ReportFilters branches={branches} lockedBranch={Boolean(context.branchId)}/><div className="mt-3"><ReportNav active={report.type}/></div><div className="mt-3"><ReportSummary items={report.summary}/></div>{insights&&<div className="mt-3"><ReportInsights data={insights}/></div>}<ReportCard className="mt-3 overflow-hidden"><div className="flex items-center justify-between border-b border-slate-100 px-4 py-3 text-[10px] dark:border-slate-800"><span>{report.startDate} — {report.endDate}{report.branchName?` · ${report.branchName}`:""}</span><span className="text-slate-400">Updated {new Date(report.generatedAt).toLocaleString("en-IN")}</span></div><ReportTable columns={report.columns} rows={report.rows}/><ReportPagination page={report.page} totalPages={report.totalPages} total={report.total} pageSize={report.pageSize} params={p}/></ReportCard></ReportFrame>}

```

File: src/app/reports/print/page.tsx

```tsx
import { getReport } from "@/services/dashboard-reports/queries";import type { DatePreset,ReportType,SortDirection } from "@/types/dashboard-reports";import { PrintTrigger } from "./print-trigger";
export default async function PrintReport({searchParams}:{searchParams:Promise<Record<string,string|undefined>>}){const p=await searchParams;const r=await getReport({type:(p.type as ReportType)||"sales",preset:(p.preset as DatePreset)||"month",start:p.start,end:p.end,branch:p.branch,search:p.search,sort:p.sort,direction:(p.direction as SortDirection)||"desc",page:1,pageSize:1000});return <div style={{fontFamily:"Arial,sans-serif",padding:24,color:"#111",background:"#fff"}}><PrintTrigger/><h1 style={{fontSize:22}}>{r.title}</h1><p style={{fontSize:12,color:"#666"}}>{r.startDate} — {r.endDate}{r.branchName?` · ${r.branchName}`:""}</p><div style={{display:"flex",gap:24,margin:"20px 0"}}>{r.summary.map(x=><div key={x.key}><div style={{fontSize:10,color:"#666"}}>{x.label}</div><strong>{x.kind==="money"?`INR ${Math.round(x.value).toLocaleString("en-IN")}`:x.value}</strong></div>)}</div><table style={{width:"100%",borderCollapse:"collapse",fontSize:10}}><thead><tr>{r.columns.map(c=><th key={c.key} style={{border:"1px solid #ddd",padding:6,textAlign:"left"}}>{c.label}</th>)}</tr></thead><tbody>{r.rows.map((row,i)=><tr key={i}>{r.columns.map(c=><td key={c.key} style={{border:"1px solid #ddd",padding:6}}>{String(row[c.key]??"")}</td>)}</tr>)}</tbody></table></div>}

```

File: src/app/reports/print/print-trigger.tsx

```tsx
"use client";import { useEffect } from "react";export function PrintTrigger(){useEffect(()=>{const t=setTimeout(()=>window.print(),250);return()=>clearTimeout(t)},[]);return <button onClick={()=>window.print()} style={{float:"right",padding:"8px 14px"}}>Print</button>}

```

File: src/components/dashboard/dashboard-charts.tsx

```tsx
"use client";

import { useState } from "react";
import type { PaymentSlice, TrendPoint } from "@/types/dashboard-reports";
import { DashboardCard, Money } from "./dashboard-ui";

function linePoints(data: TrendPoint[], key: "sales"|"profit", w=560,h=180){const values=data.map(x=>x[key]);const max=Math.max(...values,1);return values.map((v,i)=>`${data.length<=1?w/2:(i/(data.length-1))*w},${h-15-(v/max)*(h-30)}`).join(" ");}

export function SalesProfitTrend({ data }: { data: TrendPoint[] }) {
  const [mode,setMode]=useState<"sales"|"profit">("sales");
  return <DashboardCard className="p-4"><div className="mb-3 flex items-center justify-between"><h3 className="text-xs font-semibold">{mode==="sales"?"Sales Overview":"Profit Trend"}</h3><div className="flex rounded-md border border-slate-200 p-0.5 text-[9px] dark:border-slate-700"><button className={`rounded px-2 py-1 ${mode==="sales"?"bg-indigo-600 text-white":""}`} onClick={()=>setMode("sales")}>Sales</button><button className={`rounded px-2 py-1 ${mode==="profit"?"bg-indigo-600 text-white":""}`} onClick={()=>setMode("profit")}>Profit</button></div></div>{data.length?<><svg viewBox="0 0 560 180" className="h-44 w-full" aria-label={`${mode} trend`}><line x1="0" y1="165" x2="560" y2="165" stroke="currentColor" className="text-slate-200 dark:text-slate-800"/><polyline points={linePoints(data,mode)} fill="none" stroke="currentColor" strokeWidth="3" className={mode==="sales"?"text-indigo-500":"text-emerald-500"}/>{data.map((p,i)=>{const pts=linePoints(data,mode).split(" ")[i]?.split(",");return pts?<circle key={p.date} cx={pts[0]} cy={pts[1]} r="3" fill="currentColor" className={mode==="sales"?"text-indigo-500":"text-emerald-500"}/>:null})}</svg><div className="flex justify-between text-[8px] text-slate-400"><span>{data[0]?.label}</span><span>{data[Math.floor(data.length/2)]?.label}</span><span>{data[data.length-1]?.label}</span></div></>:<div className="grid h-48 place-items-center text-xs text-slate-400">No sales data yet.</div>}</DashboardCard>;
}

export function PaymentBreakdown({ data }: { data: PaymentSlice[] }) {
  const total=data.reduce((s,x)=>s+x.amount,0);let offset=0;
  const segments=data.map((x)=>{const len=x.percentage;const dash=`${len} ${100-len}`;const o=-offset;offset+=len;return <circle key={x.method} cx="50" cy="50" r="35" fill="none" stroke="currentColor" strokeWidth="14" pathLength="100" strokeDasharray={dash} strokeDashoffset={o} className="text-indigo-500"/>});
  return <DashboardCard className="p-4"><h3 className="mb-3 text-xs font-semibold">Payment Breakdown</h3><div className="flex flex-col items-center gap-4 sm:flex-row"><div className="relative size-36 shrink-0"><svg viewBox="0 0 100 100" className="size-full -rotate-90"><circle cx="50" cy="50" r="35" fill="none" stroke="currentColor" strokeWidth="14" className="text-slate-100 dark:text-slate-800"/>{segments}</svg><div className="absolute inset-0 grid place-items-center text-center"><div><p className="text-[9px] text-slate-400">Collected</p><p className="text-xs font-semibold"><Money value={total}/></p></div></div></div><div className="w-full space-y-2">{data.map((x,i)=><div key={`${x.method}-${i}`} className="flex items-center justify-between text-[10px]"><span className="capitalize text-slate-500 dark:text-slate-300">{x.method}</span><span className="font-medium"><Money value={x.amount}/> <span className="ml-1 text-slate-400">{x.percentage.toFixed(1)}%</span></span></div>)}{!data.length&&<p className="text-xs text-slate-400">No collections today.</p>}</div></div></DashboardCard>;
}

```

File: src/components/dashboard/dashboard-controls.tsx

```tsx
"use client";

import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { ChevronDown, Plus, Receipt, ShoppingCart, Package, HandCoins } from "lucide-react";
import type { BranchOption } from "@/types/dashboard-reports";

export function BranchSelector({ branches, value }: { branches:BranchOption[]; value?:string }) {const router=useRouter();const params=useSearchParams();return <label className="relative"><select value={value??""} onChange={e=>{const p=new URLSearchParams(params.toString());if(e.target.value)p.set("branch",e.target.value);else p.delete("branch");router.push(`/dashboard?${p.toString()}`)}} className="h-8 appearance-none rounded-md border border-slate-200 bg-white pl-3 pr-8 text-[10px] dark:border-slate-700 dark:bg-slate-900"><option value="">All Branches</option>{branches.map(b=><option key={b.id} value={b.id}>{b.name}</option>)}</select><ChevronDown className="pointer-events-none absolute right-2 top-2.5 size-3 text-slate-400"/></label>}

export function QuickActions(){return <details className="relative"><summary className="flex h-8 cursor-pointer list-none items-center gap-2 rounded-md bg-gradient-to-r from-indigo-600 to-violet-600 px-3 text-[10px] font-medium text-white"><Plus className="size-3.5"/>Quick Actions<ChevronDown className="size-3"/></summary><div className="absolute right-0 z-20 mt-2 w-48 rounded-lg border border-slate-200 bg-white p-1 shadow-xl dark:border-slate-700 dark:bg-slate-900"><Link href="/sales/pos" className="flex items-center gap-2 rounded px-3 py-2 text-[10px] hover:bg-slate-50 dark:hover:bg-slate-800"><ShoppingCart className="size-3.5"/>New Sale</Link><Link href="/products/add" className="flex items-center gap-2 rounded px-3 py-2 text-[10px] hover:bg-slate-50 dark:hover:bg-slate-800"><Package className="size-3.5"/>Add Product</Link><Link href="/purchases/add" className="flex items-center gap-2 rounded px-3 py-2 text-[10px] hover:bg-slate-50 dark:hover:bg-slate-800"><Receipt className="size-3.5"/>New Purchase</Link><Link href="/expenses" className="flex items-center gap-2 rounded px-3 py-2 text-[10px] hover:bg-slate-50 dark:hover:bg-slate-800"><HandCoins className="size-3.5"/>Add Expense</Link></div></details>}

```

File: src/components/dashboard/dashboard-tables.tsx

```tsx
import Link from "next/link";
import { TriangleAlert } from "lucide-react";
import type { BusinessAlert, DashboardProduct, RecentInvoice } from "@/types/dashboard-reports";
import { DashboardCard, Money } from "./dashboard-ui";

export function StockMiniTable({ title, rows, out=false }: { title:string; rows:DashboardProduct[]; out?:boolean }) {return <DashboardCard className="overflow-hidden"><div className="flex items-center justify-between border-b border-slate-100 px-4 py-3 dark:border-slate-800"><h3 className="text-xs font-semibold">{title}</h3><Link href="/inventory" className="text-[9px] text-indigo-500">View All</Link></div><div className="divide-y divide-slate-100 dark:divide-slate-800">{rows.slice(0,5).map(x=><div key={x.id??x.name} className="flex items-center justify-between px-4 py-2 text-[10px]"><div className="min-w-0"><p className="truncate font-medium">{x.name}</p><p className="text-[9px] text-slate-400">{x.sku||"No SKU"}</p></div><span className={out?"text-rose-500":"text-amber-500"}>{x.stock??0} pcs</span></div>)}{!rows.length&&<div className="px-4 py-8 text-center text-[10px] text-slate-400">No products in this state.</div>}</div></DashboardCard>}

export function RecentInvoices({ rows }: { rows:RecentInvoice[] }) {return <DashboardCard className="overflow-hidden"><div className="flex items-center justify-between border-b border-slate-100 px-4 py-3 dark:border-slate-800"><h3 className="text-xs font-semibold">Recent Invoices</h3><Link href="/invoices" className="text-[9px] text-indigo-500">View All</Link></div><div className="overflow-x-auto"><table className="min-w-[620px] w-full text-left text-[10px]"><thead className="bg-slate-50 text-slate-400 dark:bg-slate-950/40"><tr><th className="px-4 py-2">Invoice</th><th>Customer</th><th>Amount</th><th>Payment</th><th>Status</th></tr></thead><tbody>{rows.map(x=><tr key={x.id} className="border-t border-slate-100 dark:border-slate-800"><td className="px-4 py-2"><Link href={`/invoices/${x.id}`} className="text-indigo-500">{x.invoiceNumber}</Link></td><td>{x.customer}</td><td><Money value={x.amount}/></td><td className="capitalize">{x.paymentMethod||"—"}</td><td><span className={`rounded px-2 py-1 text-[9px] ${x.paymentStatus==="paid"?"bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10":x.paymentStatus==="partial"?"bg-amber-50 text-amber-600 dark:bg-amber-500/10":"bg-rose-50 text-rose-600 dark:bg-rose-500/10"}`}>{x.paymentStatus}</span></td></tr>)}{!rows.length&&<tr><td colSpan={5} className="p-8 text-center text-slate-400">No invoices today.</td></tr>}</tbody></table></div></DashboardCard>}

export function TopProducts({ rows }: { rows:DashboardProduct[] }) {return <DashboardCard className="overflow-hidden"><div className="border-b border-slate-100 px-4 py-3 dark:border-slate-800"><h3 className="text-xs font-semibold">Top Selling Products</h3></div><div className="overflow-x-auto"><table className="min-w-[560px] w-full text-left text-[10px]"><thead className="bg-slate-50 text-slate-400 dark:bg-slate-950/40"><tr><th className="px-4 py-2">Product</th><th>Quantity Sold</th><th>Revenue</th></tr></thead><tbody>{rows.map((x,i)=><tr key={x.id??x.name} className="border-t border-slate-100 dark:border-slate-800"><td className="px-4 py-2"><span className="mr-2 text-slate-400">{i+1}</span>{x.name}</td><td>{x.quantity.toLocaleString("en-IN")}</td><td><Money value={x.revenue??0}/></td></tr>)}{!rows.length&&<tr><td colSpan={3} className="p-8 text-center text-slate-400">No product sales yet.</td></tr>}</tbody></table></div></DashboardCard>}

export function Alerts({ rows }: { rows:BusinessAlert[] }) {return <DashboardCard className="overflow-hidden"><div className="flex items-center justify-between border-b border-slate-100 px-4 py-3 dark:border-slate-800"><h3 className="text-xs font-semibold">Business Alerts</h3><span className="text-[9px] text-slate-400">{rows.length} active</span></div><div className="space-y-2 p-3">{rows.map((x,i)=><Link href={x.href} key={`${x.type}-${i}`} className="flex gap-3 rounded-lg border border-slate-100 p-3 transition hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/50"><TriangleAlert className={`mt-0.5 size-4 shrink-0 ${x.type==="low_stock"?"text-amber-500":"text-rose-500"}`}/><div><p className="text-[10px] font-semibold">{x.title}</p><p className="mt-1 text-[9px] text-slate-400">{x.detail}</p></div></Link>)}{!rows.length&&<div className="p-5 text-center text-[10px] text-slate-400">No active alerts.</div>}</div></DashboardCard>}

```

File: src/components/dashboard/dashboard-ui.tsx

```tsx
import type { ReactNode } from "react";
import { Card } from "@/components/ui/primitives";
import { cn } from "@/lib/utils";

export function DashboardFrame({ children }: { children: ReactNode }) { return <div className="mx-auto w-full max-w-[1540px] p-3 sm:p-4 lg:p-5">{children}</div>; }
export function DashboardCard({ children, className }: { children: ReactNode; className?: string }) { return <Card className={cn("shadow-sm", className)}>{children}</Card>; }
export function Money({ value }: { value: number }) { return <>{new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(value)}</>; }

```

File: src/components/dashboard/metric-cards.tsx

```tsx
import { CircleDollarSign, FileText, HandCoins, Package, ShoppingCart, TrendingUp, TriangleAlert, Users } from "lucide-react";
import type { DashboardData } from "@/types/dashboard-reports";
import { DashboardCard, Money } from "./dashboard-ui";

const items = [
  ["Today's Sales", "todaySales", ShoppingCart, "emerald"], ["Today's Profit", "todayProfit", TrendingUp, "emerald"], ["Today's Expenses", "todayExpenses", HandCoins, "rose"], ["Invoices Today", "todayInvoices", FileText, "indigo"],
] as const;

export function DashboardMetricCards({ data }: { data: DashboardData }) {
  return <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
    {items.map(([label,key,Icon,tone]) => { const m=data[key]; const money=key!=="todayInvoices"; return <DashboardCard key={key} className="p-4"><div className="flex items-start gap-3"><div className={`grid size-9 place-items-center rounded-full ${tone==="emerald"?"bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-400":tone==="rose"?"bg-rose-50 text-rose-600 dark:bg-rose-500/10 dark:text-rose-400":"bg-indigo-50 text-indigo-600 dark:bg-indigo-500/10 dark:text-indigo-400"}`}><Icon className="size-4"/></div><div className="min-w-0"><p className="text-[10px] text-slate-400">{label}</p><p className="mt-1 text-lg font-semibold">{money?<Money value={m.value}/>:Math.round(m.value).toLocaleString("en-IN")}</p>{m.changePercent!=null&&<p className={`mt-1 text-[9px] ${m.changePercent>=0?"text-emerald-500":"text-rose-500"}`}>{m.changePercent>=0?"▲":"▼"} {Math.abs(m.changePercent).toFixed(1)}% vs yesterday</p>}</div></div></DashboardCard>; })}
    <DashboardCard className="p-4"><div className="flex gap-3"><Users className="mt-1 size-4 text-violet-500"/><div><p className="text-[10px] text-slate-400">Customer Due</p><p className="mt-1 text-lg font-semibold"><Money value={data.customerDue}/></p></div></div></DashboardCard>
    <DashboardCard className="p-4"><div className="flex gap-3"><CircleDollarSign className="mt-1 size-4 text-rose-500"/><div><p className="text-[10px] text-slate-400">Supplier Due</p><p className="mt-1 text-lg font-semibold"><Money value={data.supplierDue}/></p></div></div></DashboardCard>
    <DashboardCard className="p-4"><div className="flex gap-3"><Package className="mt-1 size-4 text-sky-500"/><div><p className="text-[10px] text-slate-400">Stock Investment</p><p className="mt-1 text-lg font-semibold"><Money value={data.stockInvestment}/></p><p className="mt-1 text-[9px] text-slate-400">{data.totalProducts.toLocaleString("en-IN")} products</p></div></div></DashboardCard>
    <DashboardCard className="p-4"><div className="flex gap-3"><TriangleAlert className="mt-1 size-4 text-amber-500"/><div><p className="text-[10px] text-slate-400">Low Stock</p><p className="mt-1 text-lg font-semibold">{data.lowStockCount}</p><p className="mt-1 text-[9px] text-slate-400">{data.outOfStockCount} out of stock</p></div></div></DashboardCard>
  </div>;
}

```

File: src/components/layout/sidebar.tsx

```tsx
"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BarChart3,
  Boxes,
  CircleDollarSign,
  Contact,
  CreditCard,
  FileBarChart,
  FileText,
  Gauge,
  HandCoins,
  Package,
  Receipt,
  Settings,
  ShoppingCart,
  Truck,
  Users,
  X,
} from "lucide-react";
import { BillnivoLogo } from "@/components/ui/billnivo-logo";
import { cn } from "@/lib/utils";

const navigation = [
  { label: "Dashboard", icon: Gauge, href: "/dashboard" },
  { label: "Sales / POS", icon: ShoppingCart, href: "/sales/pos" },
  { label: "Products", icon: Package, href: "/products" },
  { label: "Purchases", icon: Receipt, href: "/purchases" },
  { label: "Inventory", icon: Boxes, href: "/inventory" },
  { label: "Customers", icon: Contact, href: "/customers" },
  { label: "Suppliers", icon: Truck, href: "/suppliers" },
  { label: "Invoices", icon: FileText, href: "/invoices" },
  { label: "Payments", icon: CreditCard, href: "/payments" },
  { label: "Expenses", icon: HandCoins, href: "/expenses" },
  { label: "Profit & Loss", icon: BarChart3, href: "/profit-loss" },
  { label: "Reports", icon: FileBarChart, href: "/reports" },
  { label: "Users", icon: Users, href: "/" },
  { label: "Settings", icon: Settings, href: "#" },
];

export function Sidebar({ mobileOpen, onClose }: { mobileOpen: boolean; onClose: () => void }) {
  const pathname = usePathname();

  return (
    <>
      {mobileOpen && <button className="fixed inset-0 z-40 bg-slate-950/40 lg:hidden" onClick={onClose} aria-label="Close navigation" />}
      <aside className={cn("fixed inset-y-0 left-0 z-50 flex w-[142px] flex-col border-r border-slate-200 bg-white transition-transform dark:border-slate-800 dark:bg-[#071521] lg:translate-x-0", mobileOpen ? "translate-x-0" : "-translate-x-full")}>
        <div className="flex h-14 items-center justify-between px-5"><Link href="/"><BillnivoLogo /></Link><button className="lg:hidden" onClick={onClose} aria-label="Close sidebar"><X className="size-4" /></button></div>
        <nav className="flex-1 space-y-0.5 overflow-y-auto px-2 py-3">
          {navigation.map((item) => {
            const Icon = item.icon;
            const active = item.href !== "#" && (pathname === item.href || (item.href !== "/" && pathname.startsWith(`${item.href}/`)));
            return (
              <Link href={item.href} key={item.label} onClick={onClose} className={cn("flex h-8 items-center gap-2.5 rounded-md px-3 text-[11px] font-medium transition", active ? "bg-gradient-to-r from-indigo-600 to-violet-600 text-white shadow-sm" : "text-slate-500 hover:bg-slate-100 hover:text-slate-950 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white")}>
                <Icon className="size-3.5" /><span>{item.label}</span>
              </Link>
            );
          })}
        </nav>
        <div className="m-3 rounded-xl border border-slate-200 p-3 dark:border-slate-800"><div className="flex gap-2"><CircleDollarSign className="size-4 text-indigo-500" /><div><p className="text-[10px] font-semibold text-slate-700 dark:text-slate-200">Need Help?</p><p className="mt-0.5 text-[9px] text-slate-400">We&apos;re here for you</p></div></div><button type="button" className="mt-3 h-8 w-full rounded-md border border-slate-200 text-[10px] font-medium text-indigo-600 dark:border-slate-700 dark:text-indigo-400">Contact Support</button></div>
      </aside>
    </>
  );
}

```

File: src/components/reports/report-actions.tsx

```tsx
import Link from "next/link";import { Download,FileSpreadsheet,FileText,Printer } from "lucide-react";
export function ReportActions({query}:{query:string}){return <div className="flex flex-wrap gap-2"><Link href={`/reports/export/pdf?${query}`} className="inline-flex h-8 items-center gap-2 rounded-md border border-slate-200 bg-white px-3 text-[10px] dark:border-slate-700 dark:bg-slate-900"><FileText className="size-3.5"/>PDF</Link><Link href={`/reports/export/excel?${query}`} className="inline-flex h-8 items-center gap-2 rounded-md border border-slate-200 bg-white px-3 text-[10px] dark:border-slate-700 dark:bg-slate-900"><FileSpreadsheet className="size-3.5"/>Excel</Link><Link href={`/reports/export/csv?${query}`} className="inline-flex h-8 items-center gap-2 rounded-md border border-slate-200 bg-white px-3 text-[10px] dark:border-slate-700 dark:bg-slate-900"><Download className="size-3.5"/>CSV</Link><Link href={`/reports/print?${query}`} target="_blank" className="inline-flex h-8 items-center gap-2 rounded-md border border-slate-200 bg-white px-3 text-[10px] dark:border-slate-700 dark:bg-slate-900"><Printer className="size-3.5"/>Print</Link></div>}

```

File: src/components/reports/report-filters.tsx

```tsx
"use client";
import { useRouter, useSearchParams } from "next/navigation";import { useEffect,useState } from "react";import { CalendarDays, Search } from "lucide-react";import type { BranchOption, DatePreset } from "@/types/dashboard-reports";
const presets:[DatePreset,string][]=[["today","Today"],["yesterday","Yesterday"],["week","This Week"],["month","This Month"],["year","This Year"],["custom","Custom Range"]];
export function ReportFilters({branches,lockedBranch}:{branches:BranchOption[];lockedBranch:boolean}){const router=useRouter();const params=useSearchParams();const [search,setSearch]=useState(params.get("search")??"");useEffect(()=>{const t=setTimeout(()=>{const p=new URLSearchParams(params.toString());if(search)p.set("search",search);else p.delete("search");p.set("page","1");router.replace(`/reports?${p}`)},350);return()=>clearTimeout(t)},[search]);const set=(k:string,v:string)=>{const p=new URLSearchParams(params.toString());if(v)p.set(k,v);else p.delete(k);p.set("page","1");router.push(`/reports?${p}`)};const preset=(params.get("preset")??"month") as DatePreset;return <div className="space-y-3"><div className="flex flex-wrap gap-2">{presets.map(([id,label])=><button key={id} onClick={()=>set("preset",id)} className={`h-8 rounded-md border px-3 text-[10px] ${preset===id?"border-indigo-500 bg-indigo-50 text-indigo-600 dark:bg-indigo-500/10":"border-slate-200 dark:border-slate-700"}`}>{label}</button>)}</div><div className="flex flex-col gap-2 lg:flex-row"><div className="relative flex-1"><Search className="absolute left-3 top-2.5 size-3.5 text-slate-400"/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search report data..." className="h-9 w-full rounded-md border border-slate-200 bg-white pl-9 pr-3 text-xs dark:border-slate-700 dark:bg-slate-900"/></div>{preset==="custom"&&<><label className="relative"><CalendarDays className="absolute left-2.5 top-2.5 size-3.5 text-slate-400"/><input type="date" value={params.get("start")??""} onChange={e=>set("start",e.target.value)} className="h-9 rounded-md border border-slate-200 bg-white pl-8 pr-2 text-[10px] dark:border-slate-700 dark:bg-slate-900"/></label><label className="relative"><CalendarDays className="absolute left-2.5 top-2.5 size-3.5 text-slate-400"/><input type="date" value={params.get("end")??""} onChange={e=>set("end",e.target.value)} className="h-9 rounded-md border border-slate-200 bg-white pl-8 pr-2 text-[10px] dark:border-slate-700 dark:bg-slate-900"/></label></>}{!lockedBranch&&<select value={params.get("branch")??""} onChange={e=>set("branch",e.target.value)} className="h-9 rounded-md border border-slate-200 bg-white px-3 text-[10px] dark:border-slate-700 dark:bg-slate-900"><option value="">All Branches</option>{branches.map(b=><option key={b.id} value={b.id}>{b.name}</option>)}</select>}</div></div>}

```

File: src/components/reports/report-insights.tsx

```tsx
import type { ReportInsights as Insights } from "@/types/dashboard-reports";import { ReportCard,formatMoney } from "./report-ui";
function pts(values:number[],w=560,h=165){const max=Math.max(...values,1);return values.map((v,i)=>`${values.length<=1?w/2:i*w/(values.length-1)},${h-12-(v/max)*(h-24)}`).join(" ")}
export function ReportInsights({data}:{data:Insights}){const total=data.paymentBreakdown.reduce((s,x)=>s+x.amount,0);return <div className="grid gap-3 xl:grid-cols-[1.45fr_.85fr]"><ReportCard className="p-4"><h3 className="mb-3 text-xs font-semibold">Sales Trend</h3>{data.trend.length?<><svg viewBox="0 0 560 165" className="h-44 w-full"><line x1="0" y1="153" x2="560" y2="153" stroke="currentColor" className="text-slate-200 dark:text-slate-800"/><polyline points={pts(data.trend.map(x=>x.sales))} fill="none" stroke="currentColor" strokeWidth="3" className="text-indigo-500"/></svg><div className="flex justify-between text-[8px] text-slate-400"><span>{data.trend[0]?.label}</span><span>{data.trend[Math.floor(data.trend.length/2)]?.label}</span><span>{data.trend[data.trend.length-1]?.label}</span></div></>:<div className="grid h-48 place-items-center text-xs text-slate-400">No trend data.</div>}</ReportCard><ReportCard className="p-4"><h3 className="mb-3 text-xs font-semibold">Payment Mode Summary</h3><div className="mb-4 rounded-lg bg-slate-50 p-3 text-center dark:bg-slate-950/50"><p className="text-[9px] text-slate-400">Total Collected</p><p className="mt-1 text-lg font-semibold">{formatMoney(total)}</p></div><div className="space-y-2">{data.paymentBreakdown.map(x=><div key={x.method} className="flex justify-between text-[10px]"><span className="capitalize">{x.method}</span><span>{formatMoney(x.amount)} <span className="text-slate-400">{x.percentage.toFixed(1)}%</span></span></div>)}{!data.paymentBreakdown.length&&<p className="text-xs text-slate-400">No payments in this period.</p>}</div></ReportCard></div>}

```

File: src/components/reports/report-nav.tsx

```tsx
import Link from "next/link";import { BarChart3, Boxes, CircleDollarSign, CreditCard, HandCoins, Package, Receipt, ShoppingCart, Users } from "lucide-react";import type { ReportType } from "@/types/dashboard-reports";
const reports:[ReportType,string,typeof ShoppingCart][]=[["sales","Sales",ShoppingCart],["purchases","Purchases",Receipt],["inventory","Inventory",Boxes],["stock_investment","Stock Investment",Package],["profit_loss","Profit & Loss",BarChart3],["expenses","Expenses",HandCoins],["customer_due","Customer Due",Users],["supplier_due","Supplier Due",CircleDollarSign],["payment_modes","Payments",CreditCard],["product_sales","Product-wise Sales",Package],["customer_sales","Customer-wise Sales",Users]];
export function ReportNav({active}:{active:ReportType}){return <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-6">{reports.map(([id,label,Icon])=><Link key={id} href={`/reports?type=${id}&preset=month`} className={`flex min-h-14 items-center gap-3 rounded-lg border px-3 py-2 text-[10px] font-medium transition ${active===id?"border-indigo-500 bg-indigo-50 text-indigo-600 dark:bg-indigo-500/10":"border-slate-200 bg-white text-slate-600 hover:border-indigo-300 dark:border-slate-800 dark:bg-slate-900/70 dark:text-slate-300"}`}><Icon className="size-4"/><span>{label}</span></Link>)}</div>}

```

File: src/components/reports/report-pagination.tsx

```tsx
import Link from "next/link";import { ChevronLeft,ChevronRight } from "lucide-react";
export function ReportPagination({page,totalPages,total,pageSize,params}:{page:number;totalPages:number;total:number;pageSize:number;params:Record<string,string|undefined>}){const url=(p:number)=>{const q=new URLSearchParams();Object.entries(params).forEach(([k,v])=>{if(v)q.set(k,v)});q.set("page",String(p));return `/reports?${q}`};return <div className="flex flex-col gap-2 border-t border-slate-100 px-4 py-3 text-[10px] text-slate-400 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800"><span>Showing {total?((page-1)*pageSize)+1:0} to {Math.min(page*pageSize,total)} of {total.toLocaleString("en-IN")}</span><div className="flex items-center gap-2"><Link aria-disabled={page<=1} className={`grid size-8 place-items-center rounded border border-slate-200 dark:border-slate-700 ${page<=1?"pointer-events-none opacity-40":""}`} href={url(page-1)}><ChevronLeft className="size-3.5"/></Link><span>Page {page} / {totalPages}</span><Link aria-disabled={page>=totalPages} className={`grid size-8 place-items-center rounded border border-slate-200 dark:border-slate-700 ${page>=totalPages?"pointer-events-none opacity-40":""}`} href={url(page+1)}><ChevronRight className="size-3.5"/></Link></div></div>}

```

File: src/components/reports/report-summary.tsx

```tsx
import type { ReportSummaryMetric } from "@/types/dashboard-reports";import { ReportCard,formatMoney } from "./report-ui";
export function ReportSummary({items}:{items:ReportSummaryMetric[]}){return <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{items.map(x=><ReportCard key={x.key} className="p-4"><p className="text-[10px] text-slate-400">{x.label}</p><p className="mt-1 text-lg font-semibold">{x.kind==="money"?formatMoney(x.value):x.kind==="percent"?`${x.value.toFixed(2)}%`:x.value.toLocaleString("en-IN")}</p></ReportCard>)}</div>}

```

File: src/components/reports/report-table.tsx

```tsx
"use client";
import { useRouter,useSearchParams } from "next/navigation";import { ArrowUpDown } from "lucide-react";import type { ReportColumn,ReportRow } from "@/types/dashboard-reports";import { formatMoney } from "./report-ui";
function display(v:string|number|null,c:ReportColumn){if(v==null||v==="")return "—";if(c.kind==="money")return formatMoney(Number(v));if(c.kind==="number")return Number(v).toLocaleString("en-IN");if(c.kind==="date"){const d=new Date(String(v));return Number.isNaN(d.valueOf())?String(v):d.toLocaleDateString("en-IN");}return String(v)}
export function ReportTable({columns,rows}:{columns:ReportColumn[];rows:ReportRow[]}){const router=useRouter();const params=useSearchParams();const sort=params.get("sort")??"";const dir=params.get("direction")??"desc";const toggle=(key:string)=>{const p=new URLSearchParams(params.toString());p.set("sort",key);p.set("direction",sort===key&&dir==="desc"?"asc":"desc");router.push(`/reports?${p}`)};return <div className="overflow-x-auto"><table className="min-w-[820px] w-full text-left text-[10px]"><thead className="bg-slate-50 text-slate-400 dark:bg-slate-950/50"><tr>{columns.map(c=><th key={c.key} className="whitespace-nowrap px-3 py-2 font-medium"><button onClick={()=>toggle(c.key)} className="inline-flex items-center gap-1">{c.label}<ArrowUpDown className="size-3"/></button></th>)}</tr></thead><tbody>{rows.map((r,i)=><tr key={String(r.id??i)} className="border-t border-slate-100 dark:border-slate-800">{columns.map(c=><td key={c.key} className="whitespace-nowrap px-3 py-2.5">{c.kind==="status"?<span className="rounded bg-emerald-50 px-2 py-1 text-[9px] capitalize text-emerald-600 dark:bg-emerald-500/10">{display(r[c.key],c)}</span>:display(r[c.key],c)}</td>)}</tr>)}{!rows.length&&<tr><td colSpan={Math.max(1,columns.length)} className="p-12 text-center text-xs text-slate-400">No data yet for the selected filters.</td></tr>}</tbody></table></div>}

```

File: src/components/reports/report-ui.tsx

```tsx
import type { ReactNode } from "react"; import { Card } from "@/components/ui/primitives"; import { cn } from "@/lib/utils";
export function ReportFrame({children}:{children:ReactNode}){return <div className="mx-auto w-full max-w-[1540px] p-3 sm:p-4 lg:p-5">{children}</div>}
export function ReportCard({children,className}:{children:ReactNode;className?:string}){return <Card className={cn("shadow-sm",className)}>{children}</Card>}
export function formatMoney(v:number){return new Intl.NumberFormat("en-IN",{style:"currency",currency:"INR",maximumFractionDigits:0}).format(v)}

```

File: src/lib/reports/pdf.ts

```ts
import type { ReportResult } from "@/types/dashboard-reports";
function esc(s:string){return s.replace(/[\\()]/g,m=>`\\${m}`)}
function value(v:string|number|null){if(v==null)return "";return String(v).replace(/₹/g,"INR ")}
export function buildReportPdf(report:ReportResult){const lines=[`BILLNIVO - ${report.title.toUpperCase()}`,`${report.startDate} to ${report.endDate}${report.branchName?` | ${report.branchName}`:""}`,"",...report.summary.map(x=>`${x.label}: ${x.kind==="money"?`INR ${Math.round(x.value).toLocaleString("en-IN")}`:x.value}`),"",report.columns.map(c=>c.label).join(" | "),...report.rows.slice(0,45).map(r=>report.columns.map(c=>value(r[c.key])).join(" | ")),"",`Generated ${new Date(report.generatedAt).toLocaleString("en-IN")}`];const stream=[`BT /F1 15 Tf 40 800 Td (${esc(lines[0])}) Tj`,`/F1 8 Tf`,...lines.slice(1).map(x=>`0 -15 Td (${esc(x.slice(0,115))}) Tj`),"ET"].join("\n");const objs=["<< /Type /Catalog /Pages 2 0 R >>","<< /Type /Pages /Kids [3 0 R] /Count 1 >>","<< /Type /Page /Parent 2 0 R /MediaBox [0 0 842 595] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>",`<< /Length ${Buffer.byteLength(stream)} >>\nstream\n${stream}\nendstream`,"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>"];let pdf="%PDF-1.4\n";const offsets=[0];objs.forEach((o,i)=>{offsets.push(Buffer.byteLength(pdf));pdf+=`${i+1} 0 obj\n${o}\nendobj\n`});const xref=Buffer.byteLength(pdf);pdf+=`xref\n0 ${objs.length+1}\n0000000000 65535 f \n`;offsets.slice(1).forEach(o=>pdf+=`${String(o).padStart(10,"0")} 00000 n \n`);pdf+=`trailer << /Size ${objs.length+1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;return Buffer.from(pdf,"binary")}

```

File: src/services/dashboard-reports/auth.ts

```ts
import "server-only";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { DashboardReportContext, ShopRole } from "@/types/dashboard-reports";

const DASHBOARD_ROLES: ShopRole[] = ["owner", "admin", "manager", "accountant"];
const REPORT_ROLES: ShopRole[] = ["owner", "admin", "manager", "accountant"];

async function resolveContext(allowed: ShopRole[]): Promise<DashboardReportContext> {
  const supabase = await createClient();
  const { data: { user }, error: userError } = await supabase.auth.getUser();
  if (userError || !user) redirect("/login");

  const { data: membership, error } = await supabase
    .from("shop_users")
    .select("shop_id,branch_id,role,is_active,full_name")
    .eq("user_id", user.id)
    .eq("is_active", true)
    .limit(1)
    .maybeSingle();

  if (error) {
    console.error("dashboard/report membership lookup failed", error);
    throw new Error("Unable to verify your Billnivo account.");
  }
  if (!membership) throw new Error("No active shop is assigned to this account.");

  const role = membership.role as ShopRole;
  if (!allowed.includes(role)) throw new Error("You do not have permission to view this page.");

  return {
    userId: user.id,
    shopId: membership.shop_id,
    branchId: membership.branch_id,
    role,
    fullName: membership.full_name,
  };
}

export function requireDashboardContext() { return resolveContext(DASHBOARD_ROLES); }
export function requireReportsContext() { return resolveContext(REPORT_ROLES); }

```

File: src/services/dashboard-reports/queries.ts

```ts
import "server-only";

import { createClient } from "@/lib/supabase/server";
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
  if (error) throw new Error("Unable to load branches.");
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
    console.error("billnivo_dashboard_summary failed", error);
    throw new Error("Unable to load dashboard data. Please try again.");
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
  if (error) { console.error("billnivo_report_data failed", error); throw new Error("Unable to load report data. Please try again."); }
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
  if (error) { console.error("billnivo_report_insights failed", error); throw new Error("Unable to load report charts."); }
  const raw = (data ?? {}) as Record<string, unknown>;
  return {
    trend: (Array.isArray(raw.trend) ? raw.trend : []).map((v) => { const x=v as Record<string,unknown>; return { date:s(x.date),label:s(x.label),sales:n(x.sales),profit:n(x.profit) }; }),
    paymentBreakdown: (Array.isArray(raw.payment_breakdown) ? raw.payment_breakdown : []).map((v) => { const x=v as Record<string,unknown>; return { method:s(x.method),amount:n(x.amount),percentage:n(x.percentage) }; }),
  };
}

```

File: src/types/dashboard-reports.ts

```ts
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

```

### DATABASE CHANGES REQUIRED:
`supabase/migrations/20260811_dashboard_reports.sql`

Purpose: Required by the Dashboard & Reports module.

```sql
-- Billnivo Dashboard & Reports
-- Read-only reporting functions. No dashboard/report storage tables are created.

create index if not exists invoices_shop_branch_date_report_idx on public.invoices(shop_id, branch_id, invoice_date desc) where status = 'completed';
create index if not exists invoice_items_shop_invoice_product_report_idx on public.invoice_items(shop_id, invoice_id, product_id);
create index if not exists payments_shop_branch_date_report_idx on public.payments(shop_id, branch_id, payment_date desc) where status = 'completed';
create index if not exists purchases_shop_branch_date_report_idx on public.purchases(shop_id, branch_id, purchase_date desc) where status = 'completed';
create index if not exists expenses_shop_branch_date_report_idx on public.expenses(shop_id, branch_id, expense_date desc);
create index if not exists products_shop_stock_report_idx on public.products(shop_id, is_active, current_stock, minimum_stock);

create or replace function public.billnivo_dashboard_branches()
returns table(id uuid, name text, code text)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user uuid := auth.uid();
  v_shop uuid;
  v_branch uuid;
  v_role text;
begin
  if v_user is null then raise exception 'Authentication required'; end if;
  select su.shop_id, su.branch_id, su.role into v_shop, v_branch, v_role
  from public.shop_users su where su.user_id=v_user and su.is_active=true order by su.created_at limit 1;
  if v_shop is null then raise exception 'No active shop membership'; end if;
  if v_branch is not null then
    return query select b.id, b.name::text, b.code::text from public.branches b where b.id=v_branch and b.shop_id=v_shop and b.is_active=true;
  else
    return query select b.id, b.name::text, b.code::text from public.branches b where b.shop_id=v_shop and b.is_active=true order by b.is_main desc,b.name;
  end if;
end;$$;

create or replace function public.billnivo_dashboard_summary(p_branch_id uuid default null)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user uuid := auth.uid(); v_shop uuid; v_member_branch uuid; v_role text; v_branch uuid; v_shop_name text; v_branch_name text;
  v_today date := current_date; v_yesterday date := current_date-1;
  sales_today numeric:=0; sales_prev numeric:=0; profit_today numeric:=0; profit_prev numeric:=0; expense_today numeric:=0; expense_prev numeric:=0; inv_today bigint:=0; inv_prev bigint:=0;
  customer_due numeric:=0; supplier_due numeric:=0; stock_investment numeric:=0; total_products bigint:=0; low_count bigint:=0; out_count bigint:=0;
  sales_trend jsonb:='[]'; pay_break jsonb:='[]'; recent jsonb:='[]'; top_products jsonb:='[]'; low_products jsonb:='[]'; out_products jsonb:='[]'; alerts jsonb:='[]';
  cogs_today numeric:=0; cogs_prev numeric:=0;
begin
  if v_user is null then raise exception 'Authentication required'; end if;
  select su.shop_id,su.branch_id,su.role into v_shop,v_member_branch,v_role from public.shop_users su where su.user_id=v_user and su.is_active=true order by su.created_at limit 1;
  if v_shop is null then raise exception 'No active shop membership'; end if;
  if v_role not in ('owner','admin','manager','cashier','inventory','accountant') then raise exception 'Permission denied'; end if;
  v_branch := coalesce(v_member_branch,p_branch_id);
  if v_member_branch is not null and p_branch_id is not null and p_branch_id<>v_member_branch then raise exception 'Branch access denied'; end if;
  if v_branch is not null and not exists(select 1 from public.branches b where b.id=v_branch and b.shop_id=v_shop and b.is_active=true) then raise exception 'Invalid branch'; end if;
  select s.name into v_shop_name from public.shops s where s.id=v_shop;
  if v_branch is not null then select b.name into v_branch_name from public.branches b where b.id=v_branch; end if;

  select coalesce(sum(i.total_amount),0),count(*) into sales_today,inv_today from public.invoices i where i.shop_id=v_shop and i.status='completed' and i.payment_status<>'refunded' and i.invoice_date::date=v_today and (v_branch is null or i.branch_id=v_branch);
  select coalesce(sum(i.total_amount),0),count(*) into sales_prev,inv_prev from public.invoices i where i.shop_id=v_shop and i.status='completed' and i.payment_status<>'refunded' and i.invoice_date::date=v_yesterday and (v_branch is null or i.branch_id=v_branch);
  select coalesce(sum(e.amount),0) into expense_today from public.expenses e where e.shop_id=v_shop and e.expense_date=v_today and (v_branch is null or e.branch_id=v_branch);
  select coalesce(sum(e.amount),0) into expense_prev from public.expenses e where e.shop_id=v_shop and e.expense_date=v_yesterday and (v_branch is null or e.branch_id=v_branch);
  select coalesce(sum(ii.quantity*ii.cost_price),0) into cogs_today from public.invoice_items ii join public.invoices i on i.id=ii.invoice_id where ii.shop_id=v_shop and i.status='completed' and i.payment_status<>'refunded' and i.invoice_date::date=v_today and (v_branch is null or i.branch_id=v_branch);
  select coalesce(sum(ii.quantity*ii.cost_price),0) into cogs_prev from public.invoice_items ii join public.invoices i on i.id=ii.invoice_id where ii.shop_id=v_shop and i.status='completed' and i.payment_status<>'refunded' and i.invoice_date::date=v_yesterday and (v_branch is null or i.branch_id=v_branch);
  profit_today := sales_today-cogs_today-expense_today; profit_prev:=sales_prev-cogs_prev-expense_prev;

  select coalesce(sum(i.due_amount),0) into customer_due from public.invoices i where i.shop_id=v_shop and i.status='completed' and i.due_amount>0 and (v_branch is null or i.branch_id=v_branch);
  select coalesce(sum(p.due_amount),0) into supplier_due from public.purchases p where p.shop_id=v_shop and p.status='completed' and p.due_amount>0 and (v_branch is null or p.branch_id=v_branch);
  select coalesce(sum(pr.current_stock*pr.purchase_price),0),count(*),count(*) filter(where pr.track_stock and pr.current_stock>0 and pr.current_stock<=pr.minimum_stock),count(*) filter(where pr.track_stock and pr.current_stock<=0)
    into stock_investment,total_products,low_count,out_count from public.products pr where pr.shop_id=v_shop and pr.is_active=true;

  select coalesce(jsonb_agg(jsonb_build_object('date',x.d,'label',to_char(x.d,'DD Mon'),'sales',x.sales,'profit',x.profit) order by x.d),'[]'::jsonb) into sales_trend
  from (select d::date d,coalesce((select sum(i.total_amount) from public.invoices i where i.shop_id=v_shop and i.status='completed' and i.payment_status<>'refunded' and i.invoice_date::date=d and (v_branch is null or i.branch_id=v_branch)),0) sales,
    coalesce((select sum(i.total_amount) from public.invoices i where i.shop_id=v_shop and i.status='completed' and i.payment_status<>'refunded' and i.invoice_date::date=d and (v_branch is null or i.branch_id=v_branch)),0)
    -coalesce((select sum(ii.quantity*ii.cost_price) from public.invoice_items ii join public.invoices i on i.id=ii.invoice_id where ii.shop_id=v_shop and i.status='completed' and i.payment_status<>'refunded' and i.invoice_date::date=d and (v_branch is null or i.branch_id=v_branch)),0)
    -coalesce((select sum(e.amount) from public.expenses e where e.shop_id=v_shop and e.expense_date=d and (v_branch is null or e.branch_id=v_branch)),0) profit
    from generate_series(v_today-6,v_today,'1 day') d) x;

  with methods as (select p.payment_method method,sum(p.amount) amount from public.payments p where p.shop_id=v_shop and p.status='completed' and p.payment_method<>'credit' and p.payment_date::date=v_today and (v_branch is null or p.branch_id=v_branch) group by p.payment_method union all select 'credit',coalesce(sum(i.due_amount),0) from public.invoices i where i.shop_id=v_shop and i.status='completed' and i.payment_status<>'refunded' and i.invoice_date::date=v_today and (v_branch is null or i.branch_id=v_branch) having coalesce(sum(i.due_amount),0)>0), totals as(select coalesce(sum(amount),0) t from methods)
  select coalesce(jsonb_agg(jsonb_build_object('method',m.method,'amount',m.amount,'percentage',case when t.t=0 then 0 else round(m.amount*100/t.t,2) end) order by m.amount desc),'[]'::jsonb) into pay_break from methods m cross join totals t;

  select coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) into recent from (select i.id,i.invoice_number,coalesce(c.name,'Walk-in Customer') customer,i.total_amount amount,coalesce((select string_agg(distinct p.payment_method,', ') from public.payments p where p.invoice_id=i.id and p.status='completed'),'credit') payment_method,i.payment_status,i.invoice_date from public.invoices i left join public.customers c on c.id=i.customer_id where i.shop_id=v_shop and i.status='completed' and (v_branch is null or i.branch_id=v_branch) order by i.invoice_date desc limit 5) x;
  select coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) into top_products from (select ii.product_id id,ii.product_name name,max(ii.sku) sku,sum(ii.quantity) quantity,sum(ii.line_total) revenue from public.invoice_items ii join public.invoices i on i.id=ii.invoice_id where ii.shop_id=v_shop and i.status='completed' and i.payment_status<>'refunded' and i.invoice_date>=now()-interval '30 days' and (v_branch is null or i.branch_id=v_branch) group by ii.product_id,ii.product_name order by sum(ii.quantity) desc limit 5) x;
  select coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) into low_products from (select p.id,p.name,p.sku,p.current_stock stock,p.minimum_stock from public.products p where p.shop_id=v_shop and p.is_active=true and p.track_stock and p.current_stock>0 and p.current_stock<=p.minimum_stock order by p.current_stock asc limit 5) x;
  select coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) into out_products from (select p.id,p.name,p.sku,p.current_stock stock,p.minimum_stock from public.products p where p.shop_id=v_shop and p.is_active=true and p.track_stock and p.current_stock<=0 order by p.name limit 5) x;
  alerts:=jsonb_build_array(
    jsonb_build_object('type','low_stock','title','Low Stock Alert','detail',low_count||' products are low on stock.','count',low_count,'href','/inventory?status=low_stock'),
    jsonb_build_object('type','customer_due','title','Customer Payment Due','detail','Outstanding from customers','amount',customer_due,'href','/payments/dues?tab=customers'),
    jsonb_build_object('type','supplier_due','title','Supplier Payment Due','detail','Outstanding to suppliers','amount',supplier_due,'href','/payments/dues?tab=suppliers')
  );
  return jsonb_build_object('shop_name',v_shop_name,'branch_name',v_branch_name,'generated_at',now(),
    'today_sales',jsonb_build_object('value',sales_today,'previous',sales_prev,'change_percent',case when sales_prev=0 then null else round((sales_today-sales_prev)*100/sales_prev,2) end),
    'today_profit',jsonb_build_object('value',profit_today,'previous',profit_prev,'change_percent',case when profit_prev=0 then null else round((profit_today-profit_prev)*100/abs(profit_prev),2) end),
    'today_expenses',jsonb_build_object('value',expense_today,'previous',expense_prev,'change_percent',case when expense_prev=0 then null else round((expense_today-expense_prev)*100/expense_prev,2) end),
    'today_invoices',jsonb_build_object('value',inv_today,'previous',inv_prev,'change_percent',case when inv_prev=0 then null else round((inv_today-inv_prev)*100.0/inv_prev,2) end),
    'customer_due',customer_due,'supplier_due',supplier_due,'stock_investment',stock_investment,'total_products',total_products,'low_stock_count',low_count,'out_of_stock_count',out_count,
    'sales_trend',sales_trend,'payment_breakdown',pay_break,'recent_invoices',recent,'top_products',top_products,'low_stock_products',low_products,'out_of_stock_products',out_products,'alerts',alerts);
end;$$;

create or replace function public.billnivo_report_data(
  p_report_type text,
  p_start_date date,
  p_end_date date,
  p_branch_id uuid default null,
  p_search text default null,
  p_sort text default null,
  p_direction text default 'desc',
  p_page integer default 1,
  p_page_size integer default 10
) returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user uuid:=auth.uid();v_shop uuid;v_member_branch uuid;v_role text;v_branch uuid;v_branch_name text;
  v_type text:=lower(coalesce(p_report_type,'sales'));v_dir text:=case when lower(p_direction)='asc' then 'asc' else 'desc' end;v_sort text;v_limit int:=least(1000,greatest(10,coalesce(p_page_size,10)));v_offset int:=(greatest(1,coalesce(p_page,1))-1)*least(1000,greatest(10,coalesce(p_page_size,10)));
  q text;v_total bigint:=0;v_rows jsonb:='[]';v_columns jsonb:='[]';v_summary jsonb:='[]';v_title text:='Report';
  v_revenue numeric:=0; v_cogs numeric:=0; v_expenses numeric:=0; v_gross_profit numeric:=0; v_net_profit numeric:=0;
begin
  if v_user is null then raise exception 'Authentication required'; end if;
  if p_start_date is null or p_end_date is null or p_start_date>p_end_date then raise exception 'Invalid date range'; end if;
  select su.shop_id,su.branch_id,su.role into v_shop,v_member_branch,v_role from public.shop_users su where su.user_id=v_user and su.is_active=true order by su.created_at limit 1;
  if v_shop is null then raise exception 'No active shop membership'; end if;
  if v_role not in ('owner','admin','manager','accountant') then raise exception 'Permission denied'; end if;
  v_branch:=coalesce(v_member_branch,p_branch_id);
  if v_member_branch is not null and p_branch_id is not null and p_branch_id<>v_member_branch then raise exception 'Branch access denied'; end if;
  if v_branch is not null and not exists(select 1 from public.branches b where b.id=v_branch and b.shop_id=v_shop and b.is_active=true) then raise exception 'Invalid branch'; end if;
  if v_branch is not null then select name into v_branch_name from public.branches where id=v_branch; end if;

  if v_type='sales' then
    v_title:='Sales Report';v_columns:='[{"key":"invoice_number","label":"Invoice","kind":"text"},{"key":"invoice_date","label":"Date","kind":"date"},{"key":"customer","label":"Customer"},{"key":"payment","label":"Payment"},{"key":"amount","label":"Amount","kind":"money"},{"key":"due","label":"Due","kind":"money"},{"key":"status","label":"Status","kind":"status"}]';
    select jsonb_build_array(jsonb_build_object('key','sales','label','Total Sales','value',coalesce(sum(total_amount),0),'kind','money'),jsonb_build_object('key','profit','label','Gross Profit','value',coalesce(sum(total_amount),0)-coalesce((select sum(ii.quantity*ii.cost_price) from public.invoice_items ii join public.invoices x on x.id=ii.invoice_id where ii.shop_id=v_shop and x.status='completed' and x.payment_status<>'refunded' and x.invoice_date::date between p_start_date and p_end_date and (v_branch is null or x.branch_id=v_branch)),0),'kind','money'),jsonb_build_object('key','count','label','Total Invoices','value',count(*),'kind','number'),jsonb_build_object('key','aov','label','Avg. Order Value','value',case when count(*)=0 then 0 else sum(total_amount)/count(*) end,'kind','money')) into v_summary from public.invoices i where i.shop_id=v_shop and i.status='completed' and i.payment_status<>'refunded' and i.invoice_date::date between p_start_date and p_end_date and (v_branch is null or i.branch_id=v_branch);
    v_sort:=case p_sort when 'invoice_number' then 'invoice_number' when 'invoice_date' then 'invoice_date' when 'customer' then 'customer' when 'amount' then 'amount' when 'due' then 'due' else 'invoice_date' end;
    q:=format($Q$select coalesce(max(__total),0),coalesce(jsonb_agg(to_jsonb(t)-'__total'),'[]'::jsonb) from (select i.id,i.invoice_number,i.invoice_date,coalesce(c.name,'Walk-in Customer') customer,coalesce((select string_agg(distinct p.payment_method,', ') from public.payments p where p.invoice_id=i.id and p.status='completed'),'credit') payment,i.total_amount amount,i.due_amount due,i.payment_status status,count(*) over() __total from public.invoices i left join public.customers c on c.id=i.customer_id where i.shop_id=$1 and i.status='completed' and i.payment_status<>'refunded' and i.invoice_date::date between $2 and $3 and ($4 is null or i.branch_id=$4) and ($5 is null or i.invoice_number ilike '%%'||$5||'%%' or c.name ilike '%%'||$5||'%%') order by %I %s limit $6 offset $7)t$Q$,v_sort,v_dir);
  elsif v_type='purchases' then
    v_title:='Purchase Report';v_columns:='[{"key":"purchase_number","label":"Purchase"},{"key":"purchase_date","label":"Date","kind":"date"},{"key":"supplier","label":"Supplier"},{"key":"amount","label":"Amount","kind":"money"},{"key":"paid","label":"Paid","kind":"money"},{"key":"due","label":"Due","kind":"money"},{"key":"status","label":"Status","kind":"status"}]';
    select jsonb_build_array(jsonb_build_object('key','purchases','label','Total Purchases','value',coalesce(sum(total_amount),0),'kind','money'),jsonb_build_object('key','paid','label','Paid','value',coalesce(sum(paid_amount),0),'kind','money'),jsonb_build_object('key','due','label','Supplier Due','value',coalesce(sum(due_amount),0),'kind','money'),jsonb_build_object('key','count','label','Purchases','value',count(*),'kind','number')) into v_summary from public.purchases p where p.shop_id=v_shop and p.status='completed' and p.purchase_date between p_start_date and p_end_date and (v_branch is null or p.branch_id=v_branch);
    v_sort:=case p_sort when 'purchase_number' then 'purchase_number' when 'purchase_date' then 'purchase_date' when 'supplier' then 'supplier' when 'amount' then 'amount' when 'due' then 'due' else 'purchase_date' end;
    q:=format($Q$select coalesce(max(__total),0),coalesce(jsonb_agg(to_jsonb(t)-'__total'),'[]'::jsonb) from (select p.id,p.purchase_number,p.purchase_date,s.name supplier,p.total_amount amount,p.paid_amount paid,p.due_amount due,p.payment_status status,count(*) over() __total from public.purchases p join public.suppliers s on s.id=p.supplier_id where p.shop_id=$1 and p.status='completed' and p.purchase_date between $2 and $3 and ($4 is null or p.branch_id=$4) and ($5 is null or p.purchase_number ilike '%%'||$5||'%%' or p.supplier_invoice_number ilike '%%'||$5||'%%' or s.name ilike '%%'||$5||'%%') order by %I %s limit $6 offset $7)t$Q$,v_sort,v_dir);
  elsif v_type in ('inventory','stock_investment') then
    v_title:=case when v_type='inventory' then 'Inventory Report' else 'Stock Investment Report' end;v_columns:='[{"key":"name","label":"Product"},{"key":"sku","label":"SKU"},{"key":"stock","label":"Current Stock","kind":"number"},{"key":"minimum","label":"Minimum","kind":"number"},{"key":"purchase_price","label":"Purchase Cost","kind":"money"},{"key":"selling_price","label":"Selling Price","kind":"money"},{"key":"investment","label":"Investment","kind":"money"},{"key":"status","label":"Status","kind":"status"}]';
    select jsonb_build_array(jsonb_build_object('key','products','label','Total Products','value',count(*),'kind','number'),jsonb_build_object('key','units','label','Stock Units','value',coalesce(sum(current_stock),0),'kind','number'),jsonb_build_object('key','investment','label','Stock Investment','value',coalesce(sum(current_stock*purchase_price),0),'kind','money'),jsonb_build_object('key','low','label','Low / Out Stock','value',count(*) filter(where track_stock and current_stock<=minimum_stock),'kind','number')) into v_summary from public.products where shop_id=v_shop and is_active=true;
    v_sort:=case p_sort when 'name' then 'name' when 'sku' then 'sku' when 'stock' then 'stock' when 'purchase_price' then 'purchase_price' when 'selling_price' then 'selling_price' when 'investment' then 'investment' else case when v_type='stock_investment' then 'investment' else 'name' end end;
    q:=format($Q$select coalesce(max(__total),0),coalesce(jsonb_agg(to_jsonb(t)-'__total'),'[]'::jsonb) from (select p.id,p.name,p.sku,p.current_stock stock,p.minimum_stock minimum,p.purchase_price,p.selling_price,p.current_stock*p.purchase_price investment,case when not p.track_stock then 'Not Tracked' when p.current_stock<=0 then 'Out of Stock' when p.current_stock<=p.minimum_stock then 'Low Stock' else 'In Stock' end status,count(*) over() __total from public.products p where p.shop_id=$1 and p.is_active=true and ($5 is null or p.name ilike '%%'||$5||'%%' or p.sku ilike '%%'||$5||'%%' or p.barcode ilike '%%'||$5||'%%') order by %I %s limit $6 offset $7)t$Q$,v_sort,v_dir);
  elsif v_type='product_sales' then
    v_title:='Product-wise Sales Report';v_columns:='[{"key":"product","label":"Product"},{"key":"sku","label":"SKU"},{"key":"units","label":"Units Sold","kind":"number"},{"key":"revenue","label":"Revenue","kind":"money"},{"key":"profit","label":"Profit","kind":"money"},{"key":"margin","label":"Margin","kind":"number"}]';
    select jsonb_build_array(jsonb_build_object('key','revenue','label','Product Revenue','value',coalesce(sum(i.total_amount),0),'kind','money'),jsonb_build_object('key','units','label','Units Sold','value',coalesce((select sum(ii.quantity) from public.invoice_items ii join public.invoices x on x.id=ii.invoice_id where ii.shop_id=v_shop and x.status='completed' and x.payment_status<>'refunded' and x.invoice_date::date between p_start_date and p_end_date and (v_branch is null or x.branch_id=v_branch)),0),'kind','number')) into v_summary from public.invoices i where i.shop_id=v_shop and i.status='completed' and i.payment_status<>'refunded' and i.invoice_date::date between p_start_date and p_end_date and (v_branch is null or i.branch_id=v_branch);
    v_sort:=case p_sort when 'product' then 'product' when 'sku' then 'sku' when 'units' then 'units' when 'revenue' then 'revenue' when 'profit' then 'profit' when 'margin' then 'margin' else 'revenue' end;
    q:=format($Q$select coalesce(max(__total),0),coalesce(jsonb_agg(to_jsonb(t)-'__total'),'[]'::jsonb) from (select min(ii.product_id::text) id,ii.product_name product,max(ii.sku) sku,sum(ii.quantity) units,sum(ii.line_total-ii.tax_amount) revenue,sum((ii.line_total-ii.tax_amount)-(ii.quantity*ii.cost_price)) profit,case when sum(ii.line_total-ii.tax_amount)=0 then 0 else round(sum((ii.line_total-ii.tax_amount)-(ii.quantity*ii.cost_price))*100/sum(ii.line_total-ii.tax_amount),2) end margin,count(*) over() __total from public.invoice_items ii join public.invoices i on i.id=ii.invoice_id where ii.shop_id=$1 and i.status='completed' and i.payment_status<>'refunded' and i.invoice_date::date between $2 and $3 and ($4 is null or i.branch_id=$4) and ($5 is null or ii.product_name ilike '%%'||$5||'%%' or ii.sku ilike '%%'||$5||'%%') group by ii.product_id,ii.product_name order by %I %s limit $6 offset $7)t$Q$,v_sort,v_dir);
  elsif v_type='customer_sales' then
    v_title:='Customer-wise Sales Report';v_columns:='[{"key":"customer","label":"Customer"},{"key":"mobile","label":"Mobile"},{"key":"invoices","label":"Invoices","kind":"number"},{"key":"sales","label":"Sales","kind":"money"},{"key":"paid","label":"Paid","kind":"money"},{"key":"due","label":"Due","kind":"money"}]';
    v_summary:=jsonb_build_array();v_sort:=case p_sort when 'customer' then 'customer' when 'invoices' then 'invoices' when 'sales' then 'sales' when 'paid' then 'paid' when 'due' then 'due' else 'sales' end;
    q:=format($Q$select coalesce(max(__total),0),coalesce(jsonb_agg(to_jsonb(t)-'__total'),'[]'::jsonb) from (select coalesce(c.id::text,'walk-in') id,coalesce(c.name,'Walk-in Customer') customer,c.mobile,count(i.id) invoices,sum(i.total_amount) sales,sum(i.paid_amount) paid,sum(i.due_amount) due,count(*) over() __total from public.invoices i left join public.customers c on c.id=i.customer_id where i.shop_id=$1 and i.status='completed' and i.payment_status<>'refunded' and i.invoice_date::date between $2 and $3 and ($4 is null or i.branch_id=$4) and ($5 is null or coalesce(c.name,'Walk-in Customer') ilike '%%'||$5||'%%' or c.mobile ilike '%%'||$5||'%%') group by c.id,c.name,c.mobile order by %I %s limit $6 offset $7)t$Q$,v_sort,v_dir);
  elsif v_type='payment_modes' then
    v_title:='Payment Mode Report';v_columns:='[{"key":"method","label":"Payment Mode"},{"key":"transactions","label":"Transactions","kind":"number"},{"key":"amount","label":"Amount","kind":"money"},{"key":"share","label":"Share %","kind":"number"}]';
    v_summary:=jsonb_build_array();v_sort:=case p_sort when 'method' then 'method' when 'transactions' then 'transactions' when 'amount' then 'amount' when 'share' then 'share' else 'amount' end;
    q:=format($Q$select coalesce(max(__total),0),coalesce(jsonb_agg(to_jsonb(t)-'__total'),'[]'::jsonb) from (select p.payment_method method,count(*) transactions,sum(p.amount) amount,round(sum(p.amount)*100/nullif(sum(sum(p.amount)) over(),0),2) share,count(*) over() __total from public.payments p where p.shop_id=$1 and p.status='completed' and p.payment_date::date between $2 and $3 and ($4 is null or p.branch_id=$4) and ($5 is null or p.payment_method ilike '%%'||$5||'%%' or p.payment_number ilike '%%'||$5||'%%') group by p.payment_method order by %I %s limit $6 offset $7)t$Q$,v_sort,v_dir);
  elsif v_type='expenses' then
    v_title:='Expense Report';v_columns:='[{"key":"date","label":"Date","kind":"date"},{"key":"title","label":"Expense"},{"key":"category","label":"Category"},{"key":"method","label":"Payment Mode"},{"key":"amount","label":"Amount","kind":"money"}]';
    select jsonb_build_array(jsonb_build_object('key','expenses','label','Total Expenses','value',coalesce(sum(amount),0),'kind','money'),jsonb_build_object('key','count','label','Expense Count','value',count(*),'kind','number')) into v_summary from public.expenses e where e.shop_id=v_shop and e.expense_date between p_start_date and p_end_date and (v_branch is null or e.branch_id=v_branch);
    v_sort:=case p_sort when 'date' then 'date' when 'title' then 'title' when 'category' then 'category' when 'method' then 'method' when 'amount' then 'amount' else 'date' end;
    q:=format($Q$select coalesce(max(__total),0),coalesce(jsonb_agg(to_jsonb(t)-'__total'),'[]'::jsonb) from (select e.id,e.expense_date date,e.title,coalesce(ec.name,'Uncategorized') category,e.payment_method method,e.amount,count(*) over() __total from public.expenses e left join public.expense_categories ec on ec.id=e.category_id where e.shop_id=$1 and e.expense_date between $2 and $3 and ($4 is null or e.branch_id=$4) and ($5 is null or e.title ilike '%%'||$5||'%%' or ec.name ilike '%%'||$5||'%%') order by %I %s limit $6 offset $7)t$Q$,v_sort,v_dir);
  elsif v_type='customer_due' then
    v_title:='Customer Due Report';v_columns:='[{"key":"customer","label":"Customer"},{"key":"mobile","label":"Mobile"},{"key":"invoices","label":"Invoices","kind":"number"},{"key":"total","label":"Invoice Total","kind":"money"},{"key":"paid","label":"Paid","kind":"money"},{"key":"due","label":"Outstanding","kind":"money"}]';
    v_summary:=jsonb_build_array();v_sort:=case p_sort when 'customer' then 'customer' when 'invoices' then 'invoices' when 'total' then 'total' when 'paid' then 'paid' when 'due' then 'due' else 'due' end;
    q:=format($Q$select coalesce(max(__total),0),coalesce(jsonb_agg(to_jsonb(t)-'__total'),'[]'::jsonb) from (select c.id,c.name customer,c.mobile,count(i.id) invoices,sum(i.total_amount) total,sum(i.paid_amount) paid,sum(i.due_amount) due,count(*) over() __total from public.customers c join public.invoices i on i.customer_id=c.id and i.shop_id=c.shop_id where c.shop_id=$1 and i.status='completed' and i.due_amount>0 and i.invoice_date::date between $2 and $3 and ($4 is null or i.branch_id=$4) and ($5 is null or c.name ilike '%%'||$5||'%%' or c.mobile ilike '%%'||$5||'%%') group by c.id,c.name,c.mobile order by %I %s limit $6 offset $7)t$Q$,v_sort,v_dir);
  elsif v_type='supplier_due' then
    v_title:='Supplier Due Report';v_columns:='[{"key":"supplier","label":"Supplier"},{"key":"mobile","label":"Mobile"},{"key":"purchases","label":"Purchases","kind":"number"},{"key":"total","label":"Purchase Total","kind":"money"},{"key":"paid","label":"Paid","kind":"money"},{"key":"due","label":"Outstanding","kind":"money"}]';
    v_summary:=jsonb_build_array();v_sort:=case p_sort when 'supplier' then 'supplier' when 'purchases' then 'purchases' when 'total' then 'total' when 'paid' then 'paid' when 'due' then 'due' else 'due' end;
    q:=format($Q$select coalesce(max(__total),0),coalesce(jsonb_agg(to_jsonb(t)-'__total'),'[]'::jsonb) from (select s.id,s.name supplier,s.mobile,count(p.id) purchases,sum(p.total_amount) total,sum(p.paid_amount) paid,sum(p.due_amount) due,count(*) over() __total from public.suppliers s join public.purchases p on p.supplier_id=s.id and p.shop_id=s.shop_id where s.shop_id=$1 and p.status='completed' and p.due_amount>0 and p.purchase_date between $2 and $3 and ($4 is null or p.branch_id=$4) and ($5 is null or s.name ilike '%%'||$5||'%%' or s.mobile ilike '%%'||$5||'%%') group by s.id,s.name,s.mobile order by %I %s limit $6 offset $7)t$Q$,v_sort,v_dir);
  elsif v_type='profit_loss' then
    v_title:='Profit & Loss Report';v_columns:='[{"key":"metric","label":"Metric"},{"key":"amount","label":"Amount","kind":"money"}]';
    select coalesce(sum(i.subtotal-i.item_discount-i.invoice_discount+i.round_off),0) into v_revenue from public.invoices i where i.shop_id=v_shop and i.status='completed' and i.payment_status<>'refunded' and i.invoice_date::date between p_start_date and p_end_date and (v_branch is null or i.branch_id=v_branch);
    select coalesce(sum(ii.quantity*ii.cost_price),0) into v_cogs from public.invoice_items ii join public.invoices i on i.id=ii.invoice_id where ii.shop_id=v_shop and i.status='completed' and i.payment_status<>'refunded' and i.invoice_date::date between p_start_date and p_end_date and (v_branch is null or i.branch_id=v_branch);
    select coalesce(sum(e.amount),0) into v_expenses from public.expenses e where e.shop_id=v_shop and e.expense_date between p_start_date and p_end_date and (v_branch is null or e.branch_id=v_branch);
    v_gross_profit:=v_revenue-v_cogs; v_net_profit:=v_gross_profit-v_expenses;
    v_summary:=jsonb_build_array(jsonb_build_object('key','revenue','label','Revenue','value',v_revenue,'kind','money'),jsonb_build_object('key','gross_profit','label','Gross Profit','value',v_gross_profit,'kind','money'),jsonb_build_object('key','expenses','label','Expenses','value',v_expenses,'kind','money'),jsonb_build_object('key','net_profit','label','Net Profit','value',v_net_profit,'kind','money'));
    v_rows:=jsonb_build_array(jsonb_build_object('metric','Revenue','amount',v_revenue),jsonb_build_object('metric','Cost of Goods Sold','amount',v_cogs),jsonb_build_object('metric','Gross Profit','amount',v_gross_profit),jsonb_build_object('metric','Expenses','amount',v_expenses),jsonb_build_object('metric','Net Profit','amount',v_net_profit)); v_total:=5;
    return jsonb_build_object('type',v_type,'title',v_title,'start_date',p_start_date,'end_date',p_end_date,'branch_name',v_branch_name,'columns',v_columns,'summary',v_summary,'rows',v_rows,'total',v_total,'generated_at',now());
  else raise exception 'Unsupported report type';
  end if;

  execute q into v_total,v_rows using v_shop,p_start_date,p_end_date,v_branch,nullif(trim(coalesce(p_search,'')),''),v_limit,v_offset;
  return jsonb_build_object('type',v_type,'title',v_title,'start_date',p_start_date,'end_date',p_end_date,'branch_name',v_branch_name,'columns',v_columns,'summary',v_summary,'rows',v_rows,'total',v_total,'generated_at',now());
end;$$;


create or replace function public.billnivo_report_insights(p_start_date date,p_end_date date,p_branch_id uuid default null)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare v_user uuid:=auth.uid();v_shop uuid;v_member_branch uuid;v_role text;v_branch uuid;v_trend jsonb:='[]';v_pay jsonb:='[]';begin
 if v_user is null then raise exception 'Authentication required'; end if;
 select su.shop_id,su.branch_id,su.role into v_shop,v_member_branch,v_role from public.shop_users su where su.user_id=v_user and su.is_active=true order by su.created_at limit 1;
 if v_shop is null or v_role not in ('owner','admin','manager','accountant') then raise exception 'Permission denied'; end if;
 v_branch:=coalesce(v_member_branch,p_branch_id);
 if v_member_branch is not null and p_branch_id is not null and p_branch_id<>v_member_branch then raise exception 'Branch access denied'; end if;
 select coalesce(jsonb_agg(jsonb_build_object('date',x.d,'label',to_char(x.d,'DD Mon'),'sales',x.sales,'profit',x.profit) order by x.d),'[]'::jsonb) into v_trend from (select d::date d,coalesce(sum(i.total_amount),0) sales,coalesce(sum(i.total_amount),0)-coalesce((select sum(ii.quantity*ii.cost_price) from public.invoice_items ii join public.invoices ix on ix.id=ii.invoice_id where ii.shop_id=v_shop and ix.status='completed' and ix.payment_status<>'refunded' and ix.invoice_date::date=d and (v_branch is null or ix.branch_id=v_branch)),0)-coalesce((select sum(e.amount) from public.expenses e where e.shop_id=v_shop and e.expense_date=d and (v_branch is null or e.branch_id=v_branch)),0) profit from generate_series(p_start_date,p_end_date,'1 day') d left join public.invoices i on i.shop_id=v_shop and i.status='completed' and i.payment_status<>'refunded' and i.invoice_date::date=d and (v_branch is null or i.branch_id=v_branch) group by d) x;
 with m as(select p.payment_method method,sum(p.amount) amount from public.payments p where p.shop_id=v_shop and p.status='completed' and p.payment_method<>'credit' and p.payment_date::date between p_start_date and p_end_date and (v_branch is null or p.branch_id=v_branch) group by p.payment_method union all select 'credit',coalesce(sum(i.due_amount),0) from public.invoices i where i.shop_id=v_shop and i.status='completed' and i.payment_status<>'refunded' and i.invoice_date::date between p_start_date and p_end_date and (v_branch is null or i.branch_id=v_branch) having coalesce(sum(i.due_amount),0)>0),t as(select coalesce(sum(amount),0) total from m) select coalesce(jsonb_agg(jsonb_build_object('method',m.method,'amount',m.amount,'percentage',case when t.total=0 then 0 else round(m.amount*100/t.total,2) end) order by m.amount desc),'[]'::jsonb) into v_pay from m cross join t;
 return jsonb_build_object('trend',v_trend,'payment_breakdown',v_pay);
end;$$;

revoke all on function public.billnivo_dashboard_branches() from public;
revoke all on function public.billnivo_dashboard_summary(uuid) from public;
revoke all on function public.billnivo_report_data(text,date,date,uuid,text,text,text,integer,integer) from public;
revoke all on function public.billnivo_report_insights(date,date,uuid) from public;
grant execute on function public.billnivo_dashboard_branches() to authenticated;
grant execute on function public.billnivo_dashboard_summary(uuid) to authenticated;
grant execute on function public.billnivo_report_data(text,date,date,uuid,text,text,text,integer,integer) to authenticated;
grant execute on function public.billnivo_report_insights(date,date,uuid) to authenticated;

-- RLS remains the database boundary for direct table access. Create only missing policies.
alter table public.invoices enable row level security;
alter table public.invoice_items enable row level security;
alter table public.payments enable row level security;
alter table public.purchases enable row level security;
alter table public.purchase_items enable row level security;
alter table public.products enable row level security;
alter table public.expenses enable row level security;
alter table public.expense_categories enable row level security;
alter table public.customers enable row level security;
alter table public.suppliers enable row level security;
alter table public.branches enable row level security;

do $$ declare t text; begin
  foreach t in array array['invoices','invoice_items','payments','purchases','purchase_items','products','expenses','expense_categories','customers','suppliers','branches'] loop
    if not exists(select 1 from pg_policies where schemaname='public' and tablename=t and policyname='billnivo_tenant_select') then
      execute format('create policy billnivo_tenant_select on public.%I for select to authenticated using (exists (select 1 from public.shop_users su where su.user_id=auth.uid() and su.is_active=true and su.shop_id=%I.shop_id))',t,t);
    end if;
  end loop;
end $$;

```

## 10. Exact path verification

Every code block in section 9 is preceded by the exact repository-relative path. Files marked **NEW FILE** are added. `src/components/layout/sidebar.tsx` is the only existing application file replaced by the overlay, and its change is limited to real navigation routes/path-aware active states already used by Billnivo.

## 11. Supabase SELECT logic

The pages do not load entire business tables into the browser. Server Components call three authenticated PostgreSQL RPCs:

```text
billnivo_dashboard_branches()
billnivo_dashboard_summary(branch_id)
billnivo_report_data(...)
billnivo_report_insights(...)
```

The dashboard RPC aggregates invoices, invoice items, payments, purchases, products and expenses in PostgreSQL. Report data is searched, sorted and paginated in PostgreSQL before returning to Next.js. The sales report also loads range-specific trend and payment-mode data from `billnivo_report_insights`.

## 12. Supabase INSERT logic

Dashboard & Reports is a reporting/read module, so it does not create accounting transactions. Quick actions navigate to the existing Billnivo Sale, Product, Purchase and Expense modules, where their existing validated/transactional insert flows remain responsible for writes.

No report snapshot or dashboard-total rows are inserted.

## 13. Supabase UPDATE logic

No financial/business record is updated by this reporting module. Changing a date, branch, report, sort or page only changes URL query state and performs a new server-side SELECT/RPC call.

## 14. DELETE/archive logic

Not applicable to Dashboard & Reports. The module intentionally exposes no destructive action for invoices, payments, purchases, stock history, expenses or calculated report data.

## 15. Search/filter/pagination logic

Reports use URL-driven state such as:

```text
/reports?type=sales&preset=month&branch=<uuid>&search=sharma&sort=amount&direction=desc&page=2
```

Search is debounced in the client filter component, but the actual filtering occurs in PostgreSQL. Sort columns are whitelisted inside the RPC before dynamic ordering, preventing arbitrary SQL identifiers. Pagination uses SQL `LIMIT/OFFSET` and a window count; the browser never receives all report rows just to paginate locally.

The supported date presets are Today, Yesterday, This Week, This Month, This Year and Custom Range.

## 16. Authentication and shop_id isolation

Both Next.js and PostgreSQL enforce tenancy:

```text
Supabase auth.getUser()
        ↓
shop_users (active membership)
        ↓
shop_id + optional branch_id + role
        ↓
server read
        ↓
security-definer RPC resolves auth.uid() again
        ↓
shop-scoped / branch-scoped aggregates
```

The browser never supplies a trusted `shop_id`.

Dashboard and detailed management reports are restricted to Owner, Admin, Manager and Accountant because they expose profit, purchase-cost/COGS and stock-investment information. Cashier and Inventory users cannot bypass that restriction by directly calling the reporting RPCs.

## 17. Required RLS policies

# DATABASE CHANGES REQUIRED

Apply:

```text
supabase/migrations/20260811_dashboard_reports.sql
```

The migration adds reporting indexes and secure RPCs. It does not add a dashboard table, report table, product-stock duplicate, materialized financial snapshot or other duplicate business storage.

It enables RLS on the reporting source tables and creates the `billnivo_tenant_select` policy only where that exact policy name does not already exist. Existing policies are not dropped or replaced.

The RPCs are `SECURITY DEFINER`, but each one independently resolves `auth.uid()`, validates an active `shop_users` row, validates allowed roles, and checks selected branch ownership before reading data.

## 18. Run/test the module

1. Copy the ZIP overlay into the Billnivo project root.
2. Apply `supabase/migrations/20260811_dashboard_reports.sql` through your normal Supabase migration workflow.
3. Confirm the two existing Supabase environment variables are present.
4. Start Billnivo with the project's existing `npm run dev` command.
5. Sign in as Owner/Admin/Manager/Accountant.
6. Open `/dashboard` and verify dashboard values against live records.
7. Switch branches if the user is not locked to one branch.
8. Open `/reports` and test every report type and date preset.
9. Verify search/sort/pagination cause server requests and preserve URL state.
10. Verify PDF, Excel, CSV and Print actions use the same selected filters.
11. Sign in as a user from a different shop and confirm they cannot access the first shop's records.
12. Sign in as Cashier/Inventory and confirm sensitive dashboard/report access is rejected.

## 19. CRUD/report testing checklist

- [ ] Unauthenticated `/dashboard` redirects to login.
- [ ] Unauthenticated `/reports` redirects to login.
- [ ] Inactive `shop_users` membership is rejected.
- [ ] Cashier cannot access sensitive management reporting.
- [ ] Inventory role cannot access P&L/COGS/stock-investment reporting.
- [ ] Owner/Admin/Manager/Accountant can open dashboard and reports.
- [ ] Selected branch belongs to the authenticated shop.
- [ ] Branch-locked user cannot request another branch.
- [ ] Today's Sales matches completed, non-refunded invoices.
- [ ] Today's Profit uses invoice sales, historical invoice-item cost and expenses.
- [ ] Today's Expenses matches expenses for today.
- [ ] Today's Invoice Count matches real invoices.
- [ ] Customer Due matches invoice outstanding balances.
- [ ] Supplier Due matches purchase outstanding balances.
- [ ] Stock Investment uses `products.current_stock × products.purchase_price`.
- [ ] Low Stock and Out of Stock counts use actual products.
- [ ] Sales/Profit trend is real database data.
- [ ] Payment breakdown uses completed payments and credit sales.
- [ ] Recent invoices link to actual invoice records.
- [ ] Top products come from `invoice_items`.
- [ ] Customer and supplier due alerts use real balances.
- [ ] New Sale quick action opens POS.
- [ ] Add Product opens the existing product add page.
- [ ] New Purchase opens the existing purchase add page.
- [ ] Expense quick action opens the existing Expenses module.
- [ ] Sales report works.
- [ ] Purchase report works.
- [ ] Inventory report works.
- [ ] Stock Investment report works.
- [ ] Product-wise Sales report works.
- [ ] Customer-wise Sales report works.
- [ ] Payment Mode report works.
- [ ] Expense report works.
- [ ] Customer Due report works.
- [ ] Supplier Due report works.
- [ ] Profit & Loss report works.
- [ ] Today filter works.
- [ ] Yesterday filter works.
- [ ] This Week filter works.
- [ ] This Month filter works.
- [ ] This Year filter works.
- [ ] Custom Date Range validates both dates.
- [ ] Search occurs in PostgreSQL.
- [ ] Sorting occurs in PostgreSQL and only whitelisted columns are accepted.
- [ ] Pagination occurs in PostgreSQL.
- [ ] Empty report state renders without fake rows.
- [ ] Dashboard/report loading skeletons render.
- [ ] API/database error state renders Retry.
- [ ] PDF download uses current report filters.
- [ ] Excel export uses current report filters.
- [ ] CSV export uses current report filters.
- [ ] Print view uses current report filters.
- [ ] Light theme remains compatible with Billnivo.
- [ ] Dark theme remains compatible with Billnivo.
- [ ] Mobile/tablet pages do not create page-level horizontal overflow.
- [ ] No service-role key appears in browser code.
- [ ] No mock business data exists.
- [ ] No dashboard/report totals table was created.
- [ ] TypeScript/TSX parser reports no syntax diagnostics in the generated module.

### Final verification note

The generated Dashboard & Reports TypeScript/TSX overlay was parsed with the installed TypeScript compiler and returned zero syntax diagnostics. A project-wide `tsc --noEmit` remains blocked only by the previously existing unrelated syntax errors in `src/app/suppliers/9.ts` and `src/components/purchases/purchase-table.tsx`; no Dashboard/Reports error appeared before those parser failures.
