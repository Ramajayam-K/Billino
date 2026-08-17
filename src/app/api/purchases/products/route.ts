import { NextRequest, NextResponse } from "next/server";
import { searchPurchaseProducts } from "@/services/supplier-purchases/queries";

export async function GET(
  request: NextRequest,
) {
  const query =
    request.nextUrl.searchParams.get(
      "q",
    ) ?? "";

  if (query.trim().length < 2) {
    return NextResponse.json({
      products: [],
    });
  }

  try {
    const products =
      await searchPurchaseProducts(
        query,
      );

    return NextResponse.json({
      products,
    });
  } catch (error) {
    console.error(
      "Purchase product search route failed",
      error,
    );

    return NextResponse.json(
      {
        message:
          "Unable to search products.",
        products: [],
      },
      {
        status: 500,
      },
    );
  }
}
