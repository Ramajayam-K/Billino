"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireInventoryContext } from "@/services/inventory/auth";
import { searchAdjustmentProducts } from "@/services/inventory/queries";
import { validateStockAdjustment } from "@/validations/inventory";
import type {
  InventoryActionResult,
  StockAdjustmentInput,
} from "@/types/inventory";

function friendlyError(message?: string) {
  const value = (message ?? "").toLowerCase();

  if (value.includes("insufficient stock")) {
    return "Adjustment quantity cannot exceed available stock.";
  }
  if (value.includes("permission denied")) {
    return "You do not have permission to adjust stock.";
  }
  if (value.includes("product not found")) {
    return "Product could not be found in your shop.";
  }
  if (value.includes("inactive product")) {
    return "Stock cannot be adjusted for an inactive product.";
  }

  return "Unable to adjust stock. Please try again.";
}

export async function adjustStockAction(
  input: StockAdjustmentInput,
): Promise<InventoryActionResult> {
  const parsed = validateStockAdjustment(input);

  if (!parsed.data) {
    return {
      ok: false,
      message: "Please correct the highlighted fields.",
      fieldErrors: parsed.errors,
    };
  }

  const { shopId, branchId } = await requireInventoryContext("adjust");
  const supabase = await createClient();

  const { data, error } = await supabase.rpc("billnivo_adjust_stock", {
    p_shop_id: shopId,
    p_branch_id: branchId,
    p_product_id: parsed.data.productId,
    p_direction: parsed.data.direction,
    p_quantity: parsed.data.quantity,
    p_reason: parsed.data.reason,
    p_notes: parsed.data.notes,
  });

  if (error) {
    console.error("Stock adjustment failed", {
      code: error.code,
      message: error.message,
    });
    return { ok: false, message: friendlyError(error.message) };
  }

  const result = Array.isArray(data) ? data[0] : data;

  revalidatePath("/inventory");
  revalidatePath("/inventory/ledger");
  revalidatePath(`/inventory/${parsed.data.productId}`);

  return {
    ok: true,
    message: "Stock adjusted successfully.",
    newStock: result?.new_stock,
    ledgerId: result?.ledger_id,
  };
}

export async function searchAdjustmentProductsAction(query: string) {
  try {
    const products = await searchAdjustmentProducts(query);
    return { ok: true as const, products };
  } catch (error) {
    console.error("Search adjustment products action failed", error);
    return {
      ok: false as const,
      products: [],
      message: "Unable to search products.",
    };
  }
}
