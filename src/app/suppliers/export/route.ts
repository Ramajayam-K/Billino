import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { requireShopContext } from "@/services/supplier-purchases/auth";

function csvCell(value: unknown) { const s = String(value ?? ""); return `"${s.replaceAll('"','""')}"`; }

export async function GET(request: NextRequest) {
  const context = await requireShopContext("read");
  const supabase = await createClient();
  const q = request.nextUrl.searchParams.get("query")?.trim() || null;
  const status = request.nextUrl.searchParams.get("status") || "all";
  const sort = request.nextUrl.searchParams.get("sort") || "name_asc";
  const { data, error } = await supabase.rpc("billnivo_supplier_list", { p_shop_id: context.shopId, p_search: q, p_status: status, p_sort: sort, p_offset: 0, p_limit: 5000 });
  if (error) return NextResponse.json({ message: "Unable to export suppliers." }, { status: 500 });
  const rows = [
    ['Supplier','Contact Person','Mobile','Email','GST/Tax','Total Purchases','Paid','Outstanding','Status'],
    ...(data ?? []).map((r: Record<string, unknown>) => [r.name,r.contact_person,r.mobile,r.email,r.gst_number ?? r.tax_number,r.total_purchases,r.paid_amount,r.outstanding_amount,r.is_active ? 'Active':'Inactive'])
  ];
  const csv = rows.map(row => row.map(csvCell).join(',')).join('\n');
  return new NextResponse(csv, { headers: { 'Content-Type':'text/csv; charset=utf-8', 'Content-Disposition':'attachment; filename="billnivo-suppliers.csv"' } });
}
