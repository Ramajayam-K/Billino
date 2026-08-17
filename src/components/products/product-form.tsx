"use client";

import {
  BadgeIndianRupee,
  Boxes,
  ImagePlus,
  Package,
  Save,
  X,
} from "lucide-react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import {
  ChangeEvent,
  FormEvent,
  useMemo,
  useRef,
  useState,
} from "react";
import { Switch } from "@/components/ui/primitives";
import type {
  ActionResult,
  ProductDetail,
  ProductFormOptions,
  ProductFormValues,
} from "@/types/product";
import {
  ProductButton,
  ProductField,
  ProductInput,
  ProductSelect,
  ProductTextarea,
  ProductToast,
  useProductToast,
} from "@/components/products/product-ui";

interface ProductFormProps {
  mode: "add" | "edit";
  options: ProductFormOptions;
  product?: ProductDetail;
  action: (formData: FormData) => Promise<ActionResult>;
}

function initialValues(product?: ProductDetail): ProductFormValues {
  return {
    name: product?.name ?? "",
    sku: product?.sku ?? "",
    barcode: product?.barcode ?? "",
    category_id: product?.category_id ?? "",
    brand_id: product?.brand_id ?? "",
    unit_id: product?.unit_id ?? "",
    supplier_id: product?.supplier?.id ?? "",
    description: product?.description ?? "",
    purchase_price: String(product?.purchase_price ?? "0"),
    selling_price: String(product?.selling_price ?? "0"),
    mrp: product?.mrp === null || product?.mrp === undefined
      ? ""
      : String(product.mrp),
    tax_rate: String(product?.tax_rate ?? "0"),
    opening_stock: String(product?.opening_stock ?? "0"),
    minimum_stock: String(product?.minimum_stock ?? "0"),
    track_stock: product?.track_stock ?? true,
    is_active: product?.is_active ?? true,
    batch_number: product?.batch_number ?? "",
    expiry_date: product?.expiry_date ?? "",
    serial_tracking: product?.serial_tracking ?? false,
  };
}

export function ProductForm({
  mode,
  options,
  product,
  action,
}: ProductFormProps) {
  const router = useRouter();
  const [values, setValues] = useState(() => initialValues(product));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [image, setImage] = useState<File | null>(null);
  const [preview, setPreview] = useState(product?.image_url ?? "");
  const imageRef = useRef<HTMLInputElement>(null);
  const notification = useProductToast();

  const purchasePrice = Number(values.purchase_price || 0);
  const sellingPrice = Number(values.selling_price || 0);
  const openingStock = Number(values.opening_stock || 0);

  const profit = sellingPrice - purchasePrice;
  const margin =
    sellingPrice > 0 ? (profit / sellingPrice) * 100 : 0;

  const stockInvestment = purchasePrice * openingStock;

  const currency = useMemo(
    () =>
      new Intl.NumberFormat("en-IN", {
        style: "currency",
        currency: "INR",
        maximumFractionDigits: 2,
      }),
    [],
  );

  function setField<K extends keyof ProductFormValues>(
    key: K,
    value: ProductFormValues[K],
  ) {
    setValues((current) => ({
      ...current,
      [key]: value,
    }));

    setErrors((current) => ({
      ...current,
      [key]: "",
    }));
  }

  function pickImage(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];

    if (!file) return;

    if (file.size > 2 * 1024 * 1024) {
      notification.error("Product image must be 2 MB or smaller");
      return;
    }

    setImage(file);

    const url = URL.createObjectURL(file);
    setPreview(url);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (submitting) return;

    const formData = new FormData();

    Object.entries(values).forEach(([key, value]) => {
      if (typeof value === "boolean") {
        if (value) {
          formData.set(key, "on");
        } else if (key === "is_active") {
          formData.set(key, "false");
        }
      } else {
        formData.set(key, value);
      }
    });

    if (image) {
      formData.set("image", image);
    }

    setSubmitting(true);
    setErrors({});

    try {
      const result = await action(formData);
      if (!result.ok) {
        setErrors(result.fieldErrors ?? {});
        notification.error(result.message || "Something went wrong. Please try again.");
        return;
      }
      notification.success(result.message);
      router.push("/products");
      router.refresh();
    } catch (error) {
      console.error("Product submit failed", error);
      notification.error("Something went wrong. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <>
      <form
        onSubmit={submit}
        className="mx-auto flex w-full max-w-6xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-[#0b1d2b]"
      >
        <div className="flex items-start justify-between border-b border-slate-200 px-4 py-3 dark:border-slate-800">
          <div>
            <h1 className="text-sm font-semibold">
              {mode === "add" ? "Add Product" : "Edit Product"}
            </h1>

            {mode === "edit" && (
              <p className="mt-0.5 text-[10px] text-slate-400">
                Update product, pricing and inventory details.
              </p>
            )}
          </div>

          <button
            type="button"
            onClick={() => router.back()}
            className="grid size-7 place-items-center rounded-md hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="size-4" />
          </button>
        </div>

        <div className="grid lg:grid-cols-2">
          <div className="border-b border-slate-200 p-4 dark:border-slate-800 lg:border-b-0 lg:border-r">
            <SectionTitle number="1" title="Basic Information" />

            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <ProductField
                  label="Product Name"
                  required
                  error={errors.name}
                >
                  <ProductInput
                    value={values.name}
                    onChange={(event) =>
                      setField("name", event.target.value)
                    }
                    placeholder="Enter product name"
                  />
                </ProductField>
              </div>

              <ProductField label="SKU" error={errors.sku}>
                <ProductInput
                  value={values.sku}
                  onChange={(event) =>
                    setField("sku", event.target.value)
                  }
                  placeholder="Enter SKU"
                />
              </ProductField>

              <ProductField label="Barcode" error={errors.barcode}>
                <ProductInput
                  value={values.barcode}
                  onChange={(event) =>
                    setField("barcode", event.target.value)
                  }
                  placeholder="Scan or enter barcode"
                />
              </ProductField>

              <ProductField label="Category">
                <ProductSelect
                  value={values.category_id}
                  onChange={(event) =>
                    setField("category_id", event.target.value)
                  }
                >
                  <option value="">Select category</option>
                  {options.categories.map((category) => (
                    <option key={category.id} value={category.id}>
                      {category.name}
                    </option>
                  ))}
                </ProductSelect>
              </ProductField>

              <ProductField label="Brand">
                <ProductSelect
                  value={values.brand_id}
                  onChange={(event) =>
                    setField("brand_id", event.target.value)
                  }
                >
                  <option value="">Select brand</option>
                  {options.brands.map((brand) => (
                    <option key={brand.id} value={brand.id}>
                      {brand.name}
                    </option>
                  ))}
                </ProductSelect>
              </ProductField>

              <ProductField label="Unit">
                <ProductSelect
                  value={values.unit_id}
                  onChange={(event) =>
                    setField("unit_id", event.target.value)
                  }
                >
                  <option value="">Select unit</option>
                  {options.units.map((unit) => (
                    <option key={unit.id} value={unit.id}>
                      {unit.name}
                    </option>
                  ))}
                </ProductSelect>
              </ProductField>

              <div />

              <div className="sm:col-span-2">
                <ProductField label="Product Image">
                  <button
                    type="button"
                    onClick={() => imageRef.current?.click()}
                    className="flex min-h-28 w-full items-center justify-center rounded-lg border border-dashed border-slate-300 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-950/30"
                  >
                    {preview ? (
                      <div className="flex items-center gap-4">
                        <div className="relative size-20 overflow-hidden rounded-lg bg-white">
                          <Image
                            src={preview}
                            alt="Product preview"
                            fill
                            sizes="80px"
                            className="object-cover"
                            unoptimized
                          />
                        </div>

                        <div className="text-left">
                          <p className="text-xs font-medium">
                            Change image
                          </p>
                          <p className="mt-1 text-[10px] text-slate-400">
                            PNG, JPG up to 2MB
                          </p>
                        </div>
                      </div>
                    ) : (
                      <div className="text-center">
                        <ImagePlus className="mx-auto size-6 text-indigo-500" />
                        <p className="mt-2 text-xs font-medium">
                          Click to upload
                        </p>
                        <p className="mt-1 text-[10px] text-slate-400">
                          PNG, JPG up to 2MB
                        </p>
                      </div>
                    )}
                  </button>

                  <input
                    ref={imageRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={pickImage}
                    className="hidden"
                  />
                </ProductField>
              </div>

              <div className="sm:col-span-2">
                <ProductField label="Description">
                  <ProductTextarea
                    value={values.description}
                    onChange={(event) =>
                      setField("description", event.target.value)
                    }
                    placeholder="Enter product description..."
                  />
                </ProductField>
              </div>
            </div>
          </div>

          <div className="p-4">
            <SectionTitle number="2" title="Pricing" />

            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <ProductField
                label="Purchase Price"
                required
                error={errors.purchase_price}
              >
                <ProductInput
                  type="number"
                  min="0"
                  step="0.01"
                  value={values.purchase_price}
                  onChange={(event) =>
                    setField("purchase_price", event.target.value)
                  }
                />
              </ProductField>

              <ProductField
                label="Selling Price"
                required
                error={errors.selling_price}
              >
                <ProductInput
                  type="number"
                  min="0"
                  step="0.01"
                  value={values.selling_price}
                  onChange={(event) =>
                    setField("selling_price", event.target.value)
                  }
                />
              </ProductField>

              <ProductField label="MRP" error={errors.mrp}>
                <ProductInput
                  type="number"
                  min="0"
                  step="0.01"
                  value={values.mrp}
                  onChange={(event) =>
                    setField("mrp", event.target.value)
                  }
                />
              </ProductField>

              <ProductField label="Tax / GST" error={errors.tax_rate}>
                <ProductInput
                  type="number"
                  min="0"
                  max="100"
                  step="0.01"
                  value={values.tax_rate}
                  onChange={(event) =>
                    setField("tax_rate", event.target.value)
                  }
                />
              </ProductField>
            </div>

            <div className="mt-4 grid grid-cols-2 rounded-lg border border-slate-200 p-3 dark:border-slate-700">
              <div>
                <p className="text-[10px] text-slate-400">Profit per unit</p>
                <p
                  className={`mt-1 text-lg font-semibold ${
                    profit >= 0 ? "text-emerald-500" : "text-red-500"
                  }`}
                >
                  {currency.format(profit)}
                </p>
              </div>

              <div>
                <p className="text-[10px] text-slate-400">Margin</p>
                <p
                  className={`mt-1 text-lg font-semibold ${
                    margin >= 0 ? "text-emerald-500" : "text-red-500"
                  }`}
                >
                  {margin.toFixed(2)}%
                </p>
              </div>
            </div>

            <div className="my-5 border-t border-slate-200 dark:border-slate-800" />

            <SectionTitle number="3" title="Inventory" />

            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <ProductField
                label="Opening Stock"
                required
                error={errors.opening_stock}
              >
                <ProductInput
                  type="number"
                  min="0"
                  step="0.001"
                  value={values.opening_stock}
                  disabled={mode === "edit"}
                  onChange={(event) =>
                    setField("opening_stock", event.target.value)
                  }
                />
              </ProductField>

              <ProductField
                label="Minimum Stock / Reorder Level"
                error={errors.minimum_stock}
              >
                <ProductInput
                  type="number"
                  min="0"
                  step="0.001"
                  value={values.minimum_stock}
                  onChange={(event) =>
                    setField("minimum_stock", event.target.value)
                  }
                />
              </ProductField>
            </div>

            <div className="mt-3 flex items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white p-3 transition hover:border-slate-300 dark:border-slate-700 dark:bg-slate-900/30 dark:hover:border-slate-600">
              <div>
                <p className="text-xs font-medium text-slate-800 dark:text-slate-100">Track inventory</p>
                <p className="mt-0.5 text-[10px] text-slate-400">Keep stock quantity and low-stock status updated.</p>
              </div>
              <Switch checked={values.track_stock} onCheckedChange={(checked) => setField("track_stock", checked)} label="Track product inventory" />
            </div>

            <div className="mt-4 rounded-lg border border-slate-200 p-3 dark:border-slate-700">
              <p className="text-[10px] text-slate-400">
                Stock Investment
              </p>

              <p className="mt-1 text-base font-semibold text-emerald-500">
                {currency.format(stockInvestment)}
              </p>

              <p className="mt-1 text-[9px] text-slate-400">
                Purchase Price × Opening Stock
              </p>
            </div>
          </div>
        </div>

        <div className="border-t border-slate-200 p-4 dark:border-slate-800">
          <SectionTitle number="4" title="Optional Details" />

          <div className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-4">
            <ProductField label="Supplier">
              <ProductSelect
                value={values.supplier_id}
                onChange={(event) => setField("supplier_id", event.target.value)}
              >
                <option value="">Select supplier</option>
                {options.suppliers.map((supplier) => (
                  <option key={supplier.id} value={supplier.id}>
                    {supplier.name}
                  </option>
                ))}
              </ProductSelect>
            </ProductField>

            <ProductField label="Batch" error={errors.batch_number}>
              <ProductInput
                value={values.batch_number}
                onChange={(event) => setField("batch_number", event.target.value)}
                placeholder="Enter batch no."
              />
            </ProductField>

            <ProductField label="Expiry Date" error={errors.expiry_date}>
              <ProductInput
                type="date"
                value={values.expiry_date}
                onChange={(event) => setField("expiry_date", event.target.value)}
              />
            </ProductField>

            <div className="flex flex-col justify-end gap-2 pb-2">
              <div className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-3 py-2.5 dark:border-slate-700 dark:bg-slate-900/30">
                <span className="text-xs text-slate-700 dark:text-slate-200">Serial tracking</span>
                <Switch size="sm" checked={values.serial_tracking} onCheckedChange={(checked) => setField("serial_tracking", checked)} label="Product serial tracking" />
              </div>
              <div className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-3 py-2.5 dark:border-slate-700 dark:bg-slate-900/30">
                <span className="text-xs text-slate-700 dark:text-slate-200">Product is active</span>
                <Switch size="sm" checked={values.is_active} onCheckedChange={(checked) => setField("is_active", checked)} label="Product active status" />
              </div>
            </div>
          </div>
        </div>

        <div className="flex flex-col-reverse gap-2 border-t border-slate-200 p-4 dark:border-slate-800 sm:flex-row sm:justify-end">
          <ProductButton
            type="button"
            variant="secondary"
            onClick={() => router.back()}
            disabled={submitting}
          >
            Cancel
          </ProductButton>

          <ProductButton type="submit" loading={submitting}>
            <Save className="size-3.5" />
            {mode === "add" ? "Save Product" : "Save Changes"}
          </ProductButton>
        </div>
      </form>

      {notification.toast && (
        <ProductToast
          {...notification.toast}
          onClose={notification.clear}
        />
      )}
    </>
  );
}

function SectionTitle({
  number,
  title,
}: {
  number: string;
  title: string;
}) {
  return (
    <div className="flex items-center gap-2">
      <span className="grid size-5 place-items-center rounded bg-indigo-600 text-[10px] font-bold text-white">
        {number}
      </span>

      <h2 className="text-xs font-semibold">{title}</h2>
    </div>
  );
}
