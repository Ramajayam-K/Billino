import type { ProductFormValues } from "@/types/product";

export interface ParsedProductInput {
  name: string;
  sku: string | null;
  barcode: string | null;
  category_id: string | null;
  brand_id: string | null;
  unit_id: string | null;
  supplier_id: string | null;
  description: string | null;
  purchase_price: number;
  selling_price: number;
  mrp: number | null;
  tax_rate: number;
  opening_stock: number;
  minimum_stock: number;
  track_stock: boolean;
  is_active: boolean;
  batch_number: string | null;
  expiry_date: string | null;
  serial_tracking: boolean;
}

function optionalId(value: string) {
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function optionalText(value: string) {
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function toNumber(value: string, fallback = 0) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export function validateProduct(values: ProductFormValues): {
  data?: ParsedProductInput;
  errors: Record<string, string>;
} {
  const errors: Record<string, string> = {};

  const name = values.name.trim();
  const purchasePrice = toNumber(values.purchase_price);
  const sellingPrice = toNumber(values.selling_price);
  const mrp = values.mrp.trim() === "" ? null : toNumber(values.mrp);
  const taxRate = toNumber(values.tax_rate);
  const openingStock = toNumber(values.opening_stock);
  const minimumStock = toNumber(values.minimum_stock);

  if (!name) errors.name = "Product name is required";
  if (purchasePrice < 0) errors.purchase_price = "Purchase price cannot be negative";
  if (sellingPrice <= 0) errors.selling_price = "Selling price must be greater than zero";
  if (mrp !== null && mrp < 0) errors.mrp = "MRP cannot be negative";
  if (mrp !== null && mrp > 0 && mrp < sellingPrice) errors.mrp = "MRP cannot be lower than selling price";
  if (taxRate < 0 || taxRate > 100) errors.tax_rate = "Tax / GST must be between 0 and 100";
  if (openingStock < 0) errors.opening_stock = "Opening stock cannot be negative";
  if (minimumStock < 0) errors.minimum_stock = "Minimum stock cannot be negative";
  if (values.expiry_date && Number.isNaN(Date.parse(values.expiry_date))) {
    errors.expiry_date = "Enter a valid expiry date";
  }

  if (Object.keys(errors).length > 0) return { errors };

  return {
    errors,
    data: {
      name,
      sku: optionalText(values.sku),
      barcode: optionalText(values.barcode),
      category_id: optionalId(values.category_id),
      brand_id: optionalId(values.brand_id),
      unit_id: optionalId(values.unit_id),
      supplier_id: optionalId(values.supplier_id),
      description: optionalText(values.description),
      purchase_price: purchasePrice,
      selling_price: sellingPrice,
      mrp,
      tax_rate: taxRate,
      opening_stock: openingStock,
      minimum_stock: minimumStock,
      track_stock: values.track_stock,
      is_active: values.is_active,
      batch_number: optionalText(values.batch_number),
      expiry_date: optionalText(values.expiry_date),
      serial_tracking: values.serial_tracking,
    },
  };
}

export function productFormDataToValues(formData: FormData): ProductFormValues {
  return {
    name: String(formData.get("name") ?? ""),
    sku: String(formData.get("sku") ?? ""),
    barcode: String(formData.get("barcode") ?? ""),
    category_id: String(formData.get("category_id") ?? ""),
    brand_id: String(formData.get("brand_id") ?? ""),
    unit_id: String(formData.get("unit_id") ?? ""),
    supplier_id: String(formData.get("supplier_id") ?? ""),
    description: String(formData.get("description") ?? ""),
    purchase_price: String(formData.get("purchase_price") ?? "0"),
    selling_price: String(formData.get("selling_price") ?? "0"),
    mrp: String(formData.get("mrp") ?? ""),
    tax_rate: String(formData.get("tax_rate") ?? "0"),
    opening_stock: String(formData.get("opening_stock") ?? "0"),
    minimum_stock: String(formData.get("minimum_stock") ?? "0"),
    track_stock: formData.get("track_stock") === "on",
    is_active: formData.get("is_active") !== "false",
    batch_number: String(formData.get("batch_number") ?? ""),
    expiry_date: String(formData.get("expiry_date") ?? ""),
    serial_tracking: formData.get("serial_tracking") === "on",
  };
}
