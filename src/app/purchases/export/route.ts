import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { requireShopContext } from "@/services/supplier-purchases/auth";

function csvCell(value: unknown) { const s = String(value ?? ""); return `"${s.replaceAll('"','""')}"`; }

export async function GET(request: NextRequest) {
  const context = await requireShopContext("read");
  const supabase = await createClient();
  const s = request.nextUrl.searchParams;
  const { data, error } = await supabase.rpc("billnivo_purchase_list", {
    p_shop_id: context.shopId,
    p_search: s.get('query')?.trim() || null,
    p_supplier_id: s.get('supplier') || null,
    p_payment_status: s.get('paymentStatus') || 'all',
    p_status: s.get('status') || 'all',
    p_sort: s.get('sort') || 'newest',
    p_offset: 0,
    p_limit: 5000,
  });
  if (error) return NextResponse.json({ message: "Unable to export purchases." }, { status: 500 });
  const rows = [
    ['Purchase Number','Supplier Invoice','Date','Due Date','Supplier','Items','Total','Paid','Due','Payment Status','Status'],
    ...(data ?? []).map((r: Record<string, unknown>) => [r.purchase_number,r.supplier_invoice_number,r.purchase_date,r.due_date,r.supplier_name,r.item_count,r.total_amount,r.paid_amount,r.due_amount,r.payment_status,r.status])
  ];
  const csv = rows.map(row => row.map(csvCell).join(',')).join('\n');
  return new NextResponse(csv, { headers: { 'Content-Type':'text/csv; charset=utf-8', 'Content-Disposition':'attachment; filename="billnivo-purchases.csv"' } });
}
