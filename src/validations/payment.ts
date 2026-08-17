import type { ReceivePaymentValues } from "@/types/payment";

const methods = new Set(["cash", "upi", "card", "bank", "credit", "wallet"]);
export function validateReceivePayment(values: ReceivePaymentValues) {
  const errors: Record<string, string> = {};
  if (!values.customerId) errors.customerId = "Select a customer.";
  if (!/^[0-9a-f-]{36}$/i.test(values.requestKey ?? "")) errors.requestKey = "Invalid payment request.";
  if (!values.invoiceId) errors.invoiceId = "Select an outstanding invoice.";
  if (!values.paymentDate || Number.isNaN(Date.parse(values.paymentDate))) errors.paymentDate = "Enter a valid payment date.";
  if (!Array.isArray(values.payments) || values.payments.length === 0) errors.payments = "Add at least one payment.";
  let total = 0;
  values.payments?.forEach((line, index) => {
    if (!methods.has(line.method)) errors[`payments.${index}.method`] = "Select a valid payment method.";
    const amount = Number(line.amount);
    if (!Number.isFinite(amount) || amount <= 0) errors[`payments.${index}.amount`] = "Amount must be greater than zero.";
    total += Number.isFinite(amount) ? amount : 0;
  });
  if (total <= 0) errors.payments = "Payment amount must be greater than zero.";
  if ((values.notes ?? "").length > 500) errors.notes = "Notes must be 500 characters or fewer.";
  return Object.keys(errors).length ? { errors } : { data: { ...values, notes: values.notes?.trim() || null } };
}
