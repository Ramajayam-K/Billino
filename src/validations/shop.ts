import type { ShopFormValues, ShopStatus } from "@/types/shop";

export const SHOP_STATUS_OPTIONS: Array<{ value: ShopStatus; label: string }> = [
  { value: "active", label: "Active" },
  { value: "inactive", label: "Inactive" },
  { value: "suspended", label: "Suspended" },
];

export const BUSINESS_TYPE_OPTIONS = [
  "Retail",
  "Wholesale",
  "Grocery",
  "Apparel",
  "Electronics",
  "Restaurant",
  "Service",
  "Manufacturing",
  "Other",
];

export const CURRENCY_OPTIONS = [
  { value: "INR", label: "INR - Indian Rupee" },
  { value: "USD", label: "USD - US Dollar" },
  { value: "EUR", label: "EUR - Euro" },
  { value: "GBP", label: "GBP - Pound Sterling" },
];

export const TIMEZONE_OPTIONS = [
  { value: "Asia/Kolkata", label: "Asia/Kolkata (UTC +05:30)" },
  { value: "Asia/Dubai", label: "Asia/Dubai (UTC +04:00)" },
  { value: "UTC", label: "UTC" },
];

export function emptyShopValues(): ShopFormValues {
  return {
    name: "",
    ownerName: "",
    businessType: "",
    mobile: "",
    email: "",
    gstNumber: "",
    taxNumber: "",
    address: "",
    city: "",
    state: "",
    country: "India",
    postalCode: "",
    currency: "INR",
    financialYearStart: "April",
    invoicePrefix: "INV",
    timezone: "Asia/Kolkata",
    status: "active",
    existingLogoUrl: null,
  };
}

export function validateShopInput(input: ShopFormValues) {
  const errors: Record<string, string> = {};
  const email = input.email.trim();
  const mobile = input.mobile.trim();
  const gst = input.gstNumber.trim().toUpperCase();
  const postal = input.postalCode.trim();

  if (!input.name.trim()) errors.name = "Shop name is required.";
  if (input.name.trim().length > 140) errors.name = "Shop name must be 140 characters or fewer.";

  if (mobile && !/^\+?[0-9][0-9\s-]{7,18}$/.test(mobile)) {
    errors.mobile = "Enter a valid mobile number.";
  }

  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    errors.email = "Enter a valid email address.";
  }

  if (gst && !/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][A-Z0-9]Z[A-Z0-9]$/.test(gst)) {
    errors.gstNumber = "Enter a valid 15-character GST number.";
  }

  if (postal && !/^[0-9A-Za-z -]{3,12}$/.test(postal)) {
    errors.postalCode = "Enter a valid postal code.";
  }

  if (!input.country.trim()) errors.country = "Country is required.";
  if (!input.currency.trim()) errors.currency = "Currency is required.";
  if (!input.invoicePrefix.trim()) errors.invoicePrefix = "Invoice prefix is required.";
  if (!input.timezone.trim()) errors.timezone = "Timezone is required.";
  if (!SHOP_STATUS_OPTIONS.some((option) => option.value === input.status)) {
    errors.status = "Select a valid status.";
  }

  return errors;
}
