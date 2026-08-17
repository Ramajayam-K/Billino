import type { BranchFormValues } from "@/types/branch";

export function validateBranchInput(values: BranchFormValues) {
  const errors: Record<string, string> = {};
  if (!values.shopId.trim()) errors.shopId = "Shop is required.";
  if (!values.name.trim()) errors.name = "Branch name is required.";
  if (values.code.trim().length > 30) errors.code = "Branch code must be 30 characters or fewer.";
  if (values.mobile.trim() && !/^\+?[0-9][0-9\s-]{7,18}$/.test(values.mobile.trim())) {
    errors.mobile = "Enter a valid mobile number.";
  }
  if (values.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email.trim())) {
    errors.email = "Enter a valid email address.";
  }
  if (values.postalCode.trim() && !/^[A-Za-z0-9 -]{3,12}$/.test(values.postalCode.trim())) {
    errors.postalCode = "Enter a valid postal code.";
  }
  return errors;
}
