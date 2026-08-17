import type { ExpensePaymentMethod } from "@/types/expense";

const PAYMENT_METHODS = new Set<ExpensePaymentMethod>(["cash", "upi", "card", "bank", "wallet", "other"]);
const ALLOWED_RECEIPT_TYPES = new Set(["application/pdf", "image/jpeg", "image/png"]);
export const MAX_EXPENSE_RECEIPT_BYTES = 5 * 1024 * 1024;

export interface ParsedExpenseInput {
  title: string;
  categoryId: string;
  amount: string;
  expenseDate: string;
  paymentMethod: ExpensePaymentMethod;
  referenceNumber: string | null;
  notes: string | null;
}

export function validateExpenseFormData(formData: FormData): {
  value?: ParsedExpenseInput;
  fieldErrors: Record<string, string>;
} {
  const fieldErrors: Record<string, string> = {};
  const title = String(formData.get("title") ?? "").trim();
  const categoryId = String(formData.get("categoryId") ?? "").trim();
  const amount = String(formData.get("amount") ?? "").trim();
  const expenseDate = String(formData.get("expenseDate") ?? "").trim();
  const paymentMethod = String(formData.get("paymentMethod") ?? "").trim() as ExpensePaymentMethod;
  const referenceNumber = String(formData.get("referenceNumber") ?? "").trim() || null;
  const notes = String(formData.get("notes") ?? "").trim() || null;

  if (!title) fieldErrors.title = "Expense title is required.";
  if (title.length > 200) fieldErrors.title = "Expense title must be 200 characters or fewer.";
  if (!categoryId) fieldErrors.categoryId = "Expense category is required.";
  if (!/^[0-9a-f-]{36}$/i.test(categoryId)) fieldErrors.categoryId = "Select a valid expense category.";

  const amountNumber = Number(amount);
  if (!amount || !Number.isFinite(amountNumber) || amountNumber <= 0) fieldErrors.amount = "Amount must be greater than zero.";
  if (amountNumber > 999999999999.99) fieldErrors.amount = "Amount is too large.";

  if (!/^\d{4}-\d{2}-\d{2}$/.test(expenseDate)) fieldErrors.expenseDate = "A valid expense date is required.";
  if (!PAYMENT_METHODS.has(paymentMethod)) fieldErrors.paymentMethod = "Select a valid payment method.";
  if (referenceNumber && referenceNumber.length > 150) fieldErrors.referenceNumber = "Reference must be 150 characters or fewer.";
  if (notes && notes.length > 2000) fieldErrors.notes = "Notes must be 2,000 characters or fewer.";

  return Object.keys(fieldErrors).length
    ? { fieldErrors }
    : { value: { title, categoryId, amount, expenseDate, paymentMethod, referenceNumber, notes }, fieldErrors };
}

export function validateReceipt(file: File | null): string | null {
  if (!file || file.size === 0) return null;
  if (!ALLOWED_RECEIPT_TYPES.has(file.type)) return "Receipt must be a PDF, JPG, or PNG file.";
  if (file.size > MAX_EXPENSE_RECEIPT_BYTES) return "Receipt must be 5 MB or smaller.";
  return null;
}

export function validateCategoryName(raw: string) {
  const name = raw.trim();
  if (!name) return { error: "Category name is required." };
  if (name.length > 100) return { error: "Category name must be 100 characters or fewer." };
  return { name };
}
