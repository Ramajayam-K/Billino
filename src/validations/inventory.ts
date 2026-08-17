import type {
  AdjustmentDirection,
  AdjustmentReason,
  StockAdjustmentInput,
} from "@/types/inventory";

const directions: AdjustmentDirection[] = ["increase", "decrease"];
const reasons: AdjustmentReason[] = [
  "correction",
  "damaged",
  "lost",
  "expired",
  "return",
  "other",
];

export function validateStockAdjustment(input: StockAdjustmentInput) {
  const errors: Record<string, string> = {};
  const productId = input.productId.trim();
  const direction = input.direction;
  const reason = input.reason;
  const notes = input.notes.trim();
  const quantity = Number(input.quantity);

  if (!productId) {
    errors.productId = "Select a product.";
  }

  if (!directions.includes(direction)) {
    errors.direction = "Choose increase or decrease.";
  }

  if (!Number.isFinite(quantity) || quantity <= 0) {
    errors.quantity = "Quantity must be greater than zero.";
  }

  if (!reasons.includes(reason)) {
    errors.reason = "Choose a valid adjustment reason.";
  }

  if (notes.length > 500) {
    errors.notes = "Notes cannot exceed 500 characters.";
  }

  if (Object.keys(errors).length) {
    return { errors };
  }

  return {
    errors,
    data: {
      productId,
      direction,
      quantity,
      reason,
      notes: notes || null,
    },
  };
}
