import type {
  HoldBillPayload,
  PosPaymentMethod,
  PosSalePayload,
} from "@/types/pos";

const paymentMethods: PosPaymentMethod[] = [
  "cash",
  "upi",
  "card",
  "bank",
  "credit",
];

function decimalString(value: unknown, fallback = "0") {
  const text = String(value ?? "").trim();
  return /^\d+(?:\.\d{1,3})?$/.test(text) ? text : fallback;
}

function moneyString(value: unknown, fallback = "0") {
  const text = String(value ?? "").trim();
  return /^\d+(?:\.\d{1,2})?$/.test(text) ? text : fallback;
}

export function validateSalePayload(input: PosSalePayload) {
  const errors: Record<string, string> = {};

  if (!Array.isArray(input.items) || input.items.length === 0) {
    errors.items = "Add at least one product to the bill.";
  }

  const items = (input.items ?? []).map((item, index) => {
    const quantity = decimalString(item.quantity, "");
    const unitPrice = moneyString(item.unitPrice, "");
    const discountPercent = moneyString(item.discountPercent, "0");

    if (!item.productId) errors[`items.${index}.productId`] = "Product is required.";
    if (!quantity || Number(quantity) <= 0) errors[`items.${index}.quantity`] = "Quantity must be greater than zero.";
    if (!unitPrice || Number(unitPrice) < 0) errors[`items.${index}.unitPrice`] = "Price must be zero or greater.";
    if (Number(discountPercent) < 0 || Number(discountPercent) > 100) errors[`items.${index}.discountPercent`] = "Discount must be between 0 and 100.";

    return {
      productId: item.productId,
      quantity,
      unitPrice,
      discountPercent,
    };
  });

  const invoiceDiscount = moneyString(input.invoiceDiscount, "0");
  if (Number(invoiceDiscount) < 0) errors.invoiceDiscount = "Invoice discount cannot be negative.";

  if (!Array.isArray(input.payments) || input.payments.length === 0) {
    errors.payments = "Choose at least one payment method.";
  }

  const payments = (input.payments ?? []).map((payment, index) => {
    const amount = moneyString(payment.amount, "");
    if (!paymentMethods.includes(payment.method)) errors[`payments.${index}.method`] = "Invalid payment method.";
    if (!amount || Number(amount) <= 0) errors[`payments.${index}.amount`] = "Payment amount must be greater than zero.";
    return {
      method: payment.method,
      amount,
      referenceNumber: payment.referenceNumber?.trim() || undefined,
    };
  });

  return {
    success: Object.keys(errors).length === 0,
    errors,
    data: {
      customerId: input.customerId || null,
      items,
      invoiceDiscount,
      payments,
      notes: input.notes?.trim() || undefined,
      heldInvoiceId: input.heldInvoiceId || null,
    } satisfies PosSalePayload,
  };
}

export function validateHoldBillPayload(input: HoldBillPayload) {
  const errors: Record<string, string> = {};

  if (!Array.isArray(input.items) || input.items.length === 0) {
    errors.items = "Add at least one product before holding the bill.";
  }

  const items = (input.items ?? []).map((item, index) => {
    const quantity = decimalString(item.quantity, "");
    const unitPrice = moneyString(item.unitPrice, "");
    const discountPercent = moneyString(item.discountPercent, "0");

    if (!item.productId) errors[`items.${index}.productId`] = "Product is required.";
    if (!quantity || Number(quantity) <= 0) errors[`items.${index}.quantity`] = "Quantity must be greater than zero.";
    if (!unitPrice || Number(unitPrice) < 0) errors[`items.${index}.unitPrice`] = "Price must be zero or greater.";
    if (Number(discountPercent) < 0 || Number(discountPercent) > 100) errors[`items.${index}.discountPercent`] = "Discount must be between 0 and 100.";

    return {
      productId: item.productId,
      quantity,
      unitPrice,
      discountPercent,
    };
  });

  const invoiceDiscount = moneyString(input.invoiceDiscount, "0");

  return {
    success: Object.keys(errors).length === 0,
    errors,
    data: {
      customerId: input.customerId || null,
      items,
      invoiceDiscount,
      notes: input.notes?.trim() || undefined,
      heldInvoiceId: input.heldInvoiceId || null,
    } satisfies HoldBillPayload,
  };
}

export function validateQuickCustomer(input: {
  name: string;
  mobile?: string;
  email?: string;
}) {
  const errors: Record<string, string> = {};
  const name = input.name.trim();
  const mobile = input.mobile?.trim() || "";
  const email = input.email?.trim().toLowerCase() || "";

  if (name.length < 2) errors.name = "Customer name is required.";
  if (mobile && !/^[+\d][\d\s()-]{6,29}$/.test(mobile)) errors.mobile = "Enter a valid mobile number.";
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errors.email = "Enter a valid email address.";

  return {
    success: Object.keys(errors).length === 0,
    errors,
    data: { name, mobile: mobile || null, email: email || null },
  };
}
