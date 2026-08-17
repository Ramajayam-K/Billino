import type {
  CustomerFieldErrors,
  CustomerFormValues,
  PaymentFieldErrors,
  ReceivePaymentValues,
} from "@/types/customer";

function optional(value: string) {
  const cleaned = value.trim();
  return cleaned.length ? cleaned : null;
}

function money(value: string) {
  const cleaned = value.trim();
  if (!/^\d+(?:\.\d{1,2})?$/.test(cleaned || "0")) return null;
  return cleaned || "0";
}

export function validateCustomer(values: CustomerFormValues) {
  const errors: CustomerFieldErrors = {};
  const name = values.name.trim();

  if (!name) errors.name = "Customer name is required.";
  else if (name.length > 200) errors.name = "Customer name is too long.";

  const mobile = optional(values.mobile);
  if (mobile && !/^[+\d][\d\s()-]{6,29}$/.test(mobile)) {
    errors.mobile = "Enter a valid mobile number.";
  }

  const email = optional(values.email)?.toLowerCase() ?? null;
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    errors.email = "Enter a valid email address.";
  }

  const openingBalance = money(values.opening_balance);
  if (openingBalance === null) errors.opening_balance = "Enter a valid amount with up to 2 decimals.";

  const creditLimit = money(values.credit_limit);
  if (creditLimit === null) errors.credit_limit = "Enter a valid amount with up to 2 decimals.";

  if (values.notes.length > 4000) errors.notes = "Notes are too long.";

  if (Object.keys(errors).length) return { errors };

  return {
    data: {
      name,
      mobile,
      email,
      gst_number: optional(values.gst_number),
      tax_number: optional(values.tax_number),
      address: optional(values.address),
      opening_balance: openingBalance!,
      credit_limit: creditLimit!,
      notes: optional(values.notes),
      is_active: values.is_active,
    },
    errors: {},
  };
}

export function validateReceivePayment(values: ReceivePaymentValues) {
  const errors: PaymentFieldErrors = {};
  if (!values.customerId) errors.customerId = "Customer is required.";

  const amount = money(values.amount);
  if (amount === null || Number(amount) <= 0) errors.amount = "Amount must be greater than zero.";

  if (!/^\d{4}-\d{2}-\d{2}$/.test(values.paymentDate)) {
    errors.paymentDate = "Select a valid payment date.";
  }

  const allowed = ["cash", "upi", "card", "bank", "credit", "wallet"];
  if (!allowed.includes(values.paymentMethod)) errors.paymentMethod = "Select a valid payment method.";

  if (values.referenceNumber.length > 150) errors.referenceNumber = "Reference number is too long.";
  if (values.notes.length > 4000) errors.notes = "Notes are too long.";

  if (Object.keys(errors).length) return { errors };

  return {
    data: {
      customerId: values.customerId,
      invoiceId: values.invoiceId || null,
      amount: amount!,
      paymentDate: values.paymentDate,
      paymentMethod: values.paymentMethod,
      referenceNumber: optional(values.referenceNumber),
      notes: optional(values.notes),
    },
    errors: {},
  };
}
