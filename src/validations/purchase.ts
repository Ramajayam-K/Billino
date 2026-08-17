import Decimal from "decimal.js";
import type {
  PaymentMethod,
  PurchaseFormPayload,
} from "@/types/supplier-purchase";

export interface ValidPurchaseInput {
  supplier_id: string;
  supplier_invoice_number: string | null;
  purchase_date: string;
  due_date: string | null;
  discount_amount: string;
  other_charges: string;
  notes: string | null;
  amount_paid: string;
  payment_method: PaymentMethod;
  payment_reference: string | null;
  items: Array<{
    product_id: string;
    quantity: string;
    purchase_price: string;
    discount_amount: string;
    tax_rate: string;
  }>;
}

function parseNonNegative(
  value: string,
  field: string,
  errors: Record<string, string>,
  scale = 2,
) {
  try {
    const number = new Decimal(value || 0);

    if (number.isNegative()) {
      errors[field] = "Value cannot be negative";
      return "0";
    }

    return number.toDecimalPlaces(scale).toFixed(scale);
  } catch {
    errors[field] = "Enter a valid number";
    return "0";
  }
}

export function validatePurchase(
  payload: PurchaseFormPayload,
): {
  data?: ValidPurchaseInput;
  errors: Record<string, string>;
} {
  const errors: Record<string, string> = {};

  if (!payload.supplier_id) {
    errors.supplier_id = "Supplier is required";
  }

  if (!payload.purchase_date) {
    errors.purchase_date = "Purchase date is required";
  }

  if (
    payload.due_date &&
    payload.purchase_date &&
    payload.due_date < payload.purchase_date
  ) {
    errors.due_date =
      "Due date cannot be before purchase date";
  }

  if (!payload.items.length) {
    errors.items = "Add at least one product";
  }

  const discount = parseNonNegative(
    payload.discount_amount,
    "discount_amount",
    errors,
  );

  const otherCharges = parseNonNegative(
    payload.other_charges,
    "other_charges",
    errors,
  );

  let amountPaid = parseNonNegative(
    payload.amount_paid,
    "amount_paid",
    errors,
  );

  if (payload.payment_method === "credit") {
    amountPaid = "0.00";
  }

  const items = payload.items.map((item, index) => {
    if (!item.product_id) {
      errors[`items.${index}.product_id`] =
        "Product is required";
    }

    let qty = "0.000";

    try {
      const quantity = new Decimal(item.quantity);

      if (quantity.lte(0)) {
        errors[`items.${index}.quantity`] =
          "Quantity must be greater than zero";
      }

      qty = quantity.toDecimalPlaces(3).toFixed(3);
    } catch {
      errors[`items.${index}.quantity`] =
        "Enter a valid quantity";
    }

    const purchasePrice = parseNonNegative(
      item.purchase_price,
      `items.${index}.purchase_price`,
      errors,
    );

    const itemDiscount = parseNonNegative(
      item.discount_amount,
      `items.${index}.discount_amount`,
      errors,
    );

    let taxRate = "0.000";

    try {
      const tax = new Decimal(item.tax_rate || 0);

      if (tax.isNegative() || tax.gt(100)) {
        errors[`items.${index}.tax_rate`] =
          "Tax must be between 0 and 100";
      }

      taxRate = tax.toDecimalPlaces(3).toFixed(3);
    } catch {
      errors[`items.${index}.tax_rate`] =
        "Enter a valid tax rate";
    }

    return {
      product_id: item.product_id,
      quantity: qty,
      purchase_price: purchasePrice,
      discount_amount: itemDiscount,
      tax_rate: taxRate,
    };
  });

  if (Object.keys(errors).length) {
    return { errors };
  }

  return {
    errors,
    data: {
      supplier_id: payload.supplier_id,
      supplier_invoice_number:
        payload.supplier_invoice_number.trim() || null,
      purchase_date: payload.purchase_date,
      due_date: payload.due_date || null,
      discount_amount: discount,
      other_charges: otherCharges,
      notes: payload.notes.trim() || null,
      amount_paid: amountPaid,
      payment_method: payload.payment_method,
      payment_reference:
        payload.payment_reference.trim() || null,
      items,
    },
  };
}

export function parsePurchaseFormData(
  formData: FormData,
): PurchaseFormPayload | null {
  const raw = formData.get("payload");

  if (typeof raw !== "string") {
    return null;
  }

  try {
    return JSON.parse(raw) as PurchaseFormPayload;
  } catch {
    return null;
  }
}
