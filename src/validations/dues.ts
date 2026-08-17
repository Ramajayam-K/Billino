import type { DuePaymentMethod, ReceiveCustomerPaymentValues, ReminderValues, SupplierPaymentValues } from "@/types/dues";

type ValidationResult<T> = { data?: T; errors?: Record<string, string> };
const paymentMethods: DuePaymentMethod[] = ["cash", "upi", "card", "bank"];

function money(value: string) {
  const cleaned = value.replace(/,/g, "").trim();
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) return null;
  const n = Number(cleaned);
  if (!Number.isFinite(n) || n <= 0) return null;
  return cleaned;
}

function text(value: string | undefined, max: number) {
  const v = (value ?? "").trim();
  return v ? v.slice(0, max) : undefined;
}

export function validateCustomerPayment(input: ReceiveCustomerPaymentValues): ValidationResult<ReceiveCustomerPaymentValues> {
  const errors: Record<string, string> = {};
  const amount = money(input.amount);
  if (!input.customerId) errors.customerId = "Select a customer.";
  if (!input.invoiceId) errors.invoiceId = "Select an outstanding invoice.";
  if (!amount) errors.amount = "Enter a valid payment amount greater than zero.";
  if (!paymentMethods.includes(input.method)) errors.method = "Select a valid payment mode.";
  if (!/^[0-9a-f-]{36}$/i.test(input.requestKey)) errors.requestKey = "Invalid payment request.";
  if (Object.keys(errors).length) return { errors };
  return { data: { ...input, amount: amount!, reference: text(input.reference, 150), notes: text(input.notes, 500) } };
}

export function validateSupplierPayment(input: SupplierPaymentValues): ValidationResult<SupplierPaymentValues> {
  const errors: Record<string, string> = {};
  const amount = money(input.amount);
  if (!input.supplierId) errors.supplierId = "Select a supplier.";
  if (!input.purchaseId) errors.purchaseId = "Select an outstanding purchase.";
  if (!amount) errors.amount = "Enter a valid payment amount greater than zero.";
  if (!paymentMethods.includes(input.method)) errors.method = "Select a valid payment mode.";
  if (Object.keys(errors).length) return { errors };
  return { data: { ...input, amount: amount!, reference: text(input.reference, 100), notes: text(input.notes, 500) } };
}

export function validateReminder(input: ReminderValues): ValidationResult<ReminderValues> {
  const errors: Record<string, string> = {};
  const digits = input.mobile.replace(/\D/g, "");
  if (!input.customerId) errors.customerId = "Customer is required.";
  if (!input.invoiceId) errors.invoiceId = "Select an outstanding invoice.";
  if (digits.length < 10 || digits.length > 15) errors.mobile = "Enter a valid WhatsApp mobile number.";
  const message = input.message.trim();
  if (!message) errors.message = "Reminder message is required.";
  if (message.length > 1000) errors.message = "Reminder message must be 1000 characters or fewer.";
  if (Object.keys(errors).length) return { errors };
  return { data: { ...input, mobile: `+${digits}`, message } };
}
