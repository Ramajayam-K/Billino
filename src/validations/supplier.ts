import Decimal from "decimal.js";
import type { SupplierFormValues } from "@/types/supplier-purchase";

export interface ValidSupplierInput {
  name: string;
  contact_person: string | null;
  mobile: string | null;
  email: string | null;
  gst_number: string | null;
  tax_number: string | null;
  address: string | null;
  opening_balance: string;
  credit_days: number;
  notes: string | null;
  is_active: boolean;
}

function optional(value: string) {
  const cleaned = value.trim();
  return cleaned ? cleaned : null;
}

export function validateSupplier(
  values: SupplierFormValues,
): {
  data?: ValidSupplierInput;
  errors: Record<string, string>;
} {
  const errors: Record<string, string> = {};

  if (!values.name.trim()) {
    errors.name = "Supplier name is required";
  }

  if (
    values.email.trim() &&
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email.trim())
  ) {
    errors.email = "Enter a valid email address";
  }

  if (
    values.mobile.trim() &&
    values.mobile.replace(/\D/g, "").length < 8
  ) {
    errors.mobile = "Enter a valid mobile number";
  }

  let openingBalance = new Decimal(0);

  try {
    openingBalance = new Decimal(values.opening_balance || 0);

    if (openingBalance.isNegative()) {
      errors.opening_balance =
        "Opening balance cannot be negative";
    }
  } catch {
    errors.opening_balance =
      "Enter a valid opening balance";
  }

  const creditDays = Number(values.credit_days || 0);

  if (
    !Number.isInteger(creditDays) ||
    creditDays < 0 ||
    creditDays > 3650
  ) {
    errors.credit_days = "Enter valid credit days";
  }

  if (Object.keys(errors).length) {
    return { errors };
  }

  return {
    errors,
    data: {
      name: values.name.trim(),
      contact_person: optional(values.contact_person),
      mobile: optional(values.mobile),
      email: optional(values.email),
      gst_number: optional(values.gst_number),
      tax_number: optional(values.tax_number),
      address: optional(values.address),
      opening_balance: openingBalance
        .toDecimalPlaces(2)
        .toFixed(2),
      credit_days: creditDays,
      notes: optional(values.notes),
      is_active: values.is_active,
    },
  };
}
