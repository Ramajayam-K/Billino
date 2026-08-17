import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { requireShopContext } from "@/services/products/auth";

function csvCell(value: unknown) {
  const text =
    value === null || value === undefined ? "" : String(value);

  return `"${text.replaceAll('"', '""')}"`;
}

export async function GET() {
  try {
    const { shopId } = await requireShopContext();
    const supabase = await createClient();

    const { data, error } = await supabase
      .from("products")
      .select(
        `
        name,
        sku,
        barcode,
        description,
        purchase_price,
        selling_price,
        mrp,
        tax_rate,
        opening_stock,
        current_stock,
        minimum_stock,
        track_stock,
        is_active,
        category:categories(name),
        brand:brands(name),
        unit:units(name)
      `,
      )
      .eq("shop_id", shopId)
      .order("name");

    if (error) {
      return NextResponse.json(
        {
          error: "Unable to export products",
        },
        {
          status: 500,
        },
      );
    }

    const headers = [
      "name",
      "sku",
      "barcode",
      "category",
      "brand",
      "unit",
      "description",
      "purchase_price",
      "selling_price",
      "mrp",
      "tax_rate",
      "opening_stock",
      "current_stock",
      "minimum_stock",
      "track_stock",
      "is_active",
    ];

    const rows = (data ?? []).map((product) => {
      const category = Array.isArray(product.category)
        ? product.category[0]?.name
        : product.category?.name;

      const brand = Array.isArray(product.brand)
        ? product.brand[0]?.name
        : product.brand?.name;

      const unit = Array.isArray(product.unit)
        ? product.unit[0]?.name
        : product.unit?.name;

      return [
        product.name,
        product.sku,
        product.barcode,
        category,
        brand,
        unit,
        product.description,
        product.purchase_price,
        product.selling_price,
        product.mrp,
        product.tax_rate,
        product.opening_stock,
        product.current_stock,
        product.minimum_stock,
        product.track_stock,
        product.is_active,
      ]
        .map(csvCell)
        .join(",");
    });

    const csv = [
      headers.map(csvCell).join(","),
      ...rows,
    ].join("\r\n");

    return new NextResponse(csv, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition":
          'attachment; filename="billnivo-products.csv"',
      },
    });
  } catch {
    return NextResponse.json(
      {
        error: "Unable to export products",
      },
      {
        status: 500,
      },
    );
  }
}
