import { NextRequest } from "next/server";
import { getCustomerExportRows } from "@/services/customers/queries";
import type { CustomerSort, CustomerStatusFilter } from "@/types/customer";

function csvCell(value: unknown) {
  const text = String(value ?? "");
  return `"${text.replaceAll('"', '""')}"`;
}

export async function GET(request: NextRequest) {
  const search = request.nextUrl.searchParams;
  const customers = await getCustomerExportRows({
    query: search.get("query") ?? undefined,
    status: (search.get("status") ?? "all") as CustomerStatusFilter,
    sort: (search.get("sort") ?? "name_asc") as CustomerSort,
  });

  const rows = [
    ["Customer", "Mobile", "Email", "Total Purchases", "Total Paid", "Outstanding", "Last Purchase", "Status"],
    ...customers.map((customer) => [customer.name, customer.mobile, customer.email, customer.total_purchases, customer.total_paid, customer.outstanding, customer.last_purchase, customer.is_active ? "Active" : "Inactive"]),
  ];

  const body = rows.map((row) => row.map(csvCell).join(",")).join("\r\n");
  return new Response(body, {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="billnivo-customers-${new Date().toISOString().slice(0, 10)}.csv"`,
    },
  });
}
