import { NextRequest } from "next/server";
import { getInventoryExportRows } from "@/services/inventory/queries";
import type { InventorySort, InventoryStockStatus } from "@/types/inventory";

function csvCell(value: unknown) {
  const text = String(value ?? "");
  return `"${text.replaceAll('"', '""')}"`;
}

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const rows = await getInventoryExportRows({
    query: params.get("query") ?? undefined,
    categoryId: params.get("category") ?? undefined,
    supplierId: params.get("supplier") ?? undefined,
    status: (params.get("status") as InventoryStockStatus | null) ?? "all",
    sort: (params.get("sort") as InventorySort | null) ?? "name_asc",
  });

  const header = ["Product", "SKU", "Barcode", "Category", "Current Stock", "Minimum Stock", "Purchase Price", "Selling Price", "Stock Investment", "Potential Sales Value"];
  const body = rows.map((row) => [row.name, row.sku, row.barcode, row.category_name, row.current_stock, row.minimum_stock, row.purchase_price, row.selling_price, row.stock_investment, row.potential_sales_value].map(csvCell).join(","));
  const csv = [header.map(csvCell).join(","), ...body].join("\r\n");

  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="billnivo-inventory-${new Date().toISOString().slice(0, 10)}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
