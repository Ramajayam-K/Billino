import {
  ArrowLeft,
  BadgeIndianRupee,
  Barcode,
  Boxes,
  CalendarDays,
  Package,
  Pencil,
  Tags,
  Truck,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ProductButton,
  ProductCard,
  StockBadge,
} from "@/components/products/product-ui";
import { getProductById } from "@/services/products/queries";

interface ProductPageProps {
  params: Promise<{
    id: string;
  }>;
}

function money(value: number) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(value);
}

function date(value: string) {
  return new Intl.DateTimeFormat("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

export default async function ProductPage({
  params,
}: ProductPageProps) {
  const { id } = await params;
  const product = await getProductById(id);

  if (!product) {
    notFound();
  }

  const purchasePrice = Number(product.purchase_price);
  const sellingPrice = Number(product.selling_price);
  const currentStock = Number(product.current_stock);
  const profit = sellingPrice - purchasePrice;
  const margin =
    sellingPrice > 0 ? (profit / sellingPrice) * 100 : 0;
  const investment = currentStock * purchasePrice;

  return (
    <div className="min-h-[calc(100vh-3.5rem)] bg-slate-50 p-4 dark:bg-[#071521] md:p-5">
      <div className="mx-auto max-w-6xl">
        <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
          <div>
            <Link
              href="/products"
              className="mb-3 inline-flex items-center gap-1.5 text-xs text-slate-500 hover:text-indigo-600"
            >
              <ArrowLeft className="size-3.5" />
              Back to Products
            </Link>

            <h1 className="text-xl font-semibold">
              Product Details
            </h1>

            <p className="mt-1 text-[11px] text-slate-400">
              Pricing, inventory and product information.
            </p>
          </div>

          <Link href={`/products/${id}/edit`}>
            <ProductButton>
              <Pencil className="size-3.5" />
              Edit Product
            </ProductButton>
          </Link>
        </div>

        <div className="grid gap-4 lg:grid-cols-[1fr_360px]">
          <ProductCard className="p-5">
            <div className="flex flex-col gap-5 sm:flex-row">
              <div className="relative grid size-32 shrink-0 place-items-center overflow-hidden rounded-xl bg-slate-100 dark:bg-slate-800">
                {product.image_url ? (
                  <Image
                    src={product.image_url}
                    alt={product.name}
                    fill
                    sizes="128px"
                    className="object-cover"
                    unoptimized
                  />
                ) : (
                  <Package className="size-10 text-slate-400" />
                )}
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-2xl font-semibold">
                    {product.name}
                  </h2>

                  {!product.is_active && (
                    <span className="rounded bg-slate-100 px-2 py-1 text-[10px] text-slate-500 dark:bg-slate-800">
                      Inactive
                    </span>
                  )}
                </div>

                <div className="mt-3">
                  <StockBadge
                    stock={currentStock}
                    minimum={Number(product.minimum_stock)}
                    trackStock={product.track_stock}
                  />
                </div>

                <div className="mt-6 grid gap-4 sm:grid-cols-2">
                  <Info
                    icon={Package}
                    label="SKU"
                    value={product.sku || "—"}
                  />
                  <Info
                    icon={Barcode}
                    label="Barcode"
                    value={product.barcode || "—"}
                  />
                  <Info
                    icon={Tags}
                    label="Category"
                    value={product.category?.name || "—"}
                  />
                  <Info
                    icon={Tags}
                    label="Brand"
                    value={product.brand?.name || "—"}
                  />
                  <Info
                    icon={Boxes}
                    label="Unit"
                    value={product.unit?.name || "—"}
                  />
                  <Info
                    icon={Truck}
                    label="Supplier"
                    value={product.supplier?.name || "—"}
                  />
                </div>
              </div>
            </div>

            <div className="mt-6 border-t border-slate-200 pt-5 dark:border-slate-800">
              <h3 className="text-xs font-semibold">Description</h3>
              <p className="mt-2 whitespace-pre-wrap text-xs leading-6 text-slate-500 dark:text-slate-400">
                {product.description || "No description provided."}
              </p>
            </div>
          </ProductCard>

          <div className="space-y-4">
            <ProductCard className="p-4">
              <h3 className="text-xs font-semibold">Pricing</h3>

              <div className="mt-4 space-y-3">
                <Metric
                  label="Purchase Price"
                  value={money(purchasePrice)}
                />
                <Metric
                  label="Selling Price"
                  value={money(sellingPrice)}
                />
                <Metric
                  label="MRP"
                  value={
                    product.mrp === null
                      ? "—"
                      : money(Number(product.mrp))
                  }
                />
                <Metric
                  label="Tax / GST"
                  value={`${Number(product.tax_rate).toFixed(2)}%`}
                />
                <Metric
                  label="Profit Per Unit"
                  value={money(profit)}
                  positive={profit >= 0}
                />
                <Metric
                  label="Margin"
                  value={`${margin.toFixed(2)}%`}
                  positive={margin >= 0}
                />
              </div>
            </ProductCard>

            <ProductCard className="p-4">
              <h3 className="text-xs font-semibold">Inventory</h3>

              <div className="mt-4 space-y-3">
                <Metric
                  label="Opening Stock"
                  value={String(product.opening_stock)}
                />
                <Metric
                  label="Current Stock"
                  value={String(product.current_stock)}
                />
                <Metric
                  label="Minimum / Reorder Level"
                  value={String(product.minimum_stock)}
                />
                <Metric
                  label="Stock Investment"
                  value={money(investment)}
                />
              </div>
            </ProductCard>
          </div>

          <ProductCard className="p-5 lg:col-span-2">
            <div className="grid gap-5 sm:grid-cols-2">
              <Info
                icon={CalendarDays}
                label="Created"
                value={date(product.created_at)}
              />
              <Info
                icon={CalendarDays}
                label="Last Updated"
                value={date(product.updated_at)}
              />
            </div>
          </ProductCard>
        </div>
      </div>
    </div>
  );
}

function Info({
  icon: Icon,
  label,
  value,
}: {
  icon: typeof Package;
  label: string;
  value: string;
}) {
  return (
    <div className="flex gap-2.5">
      <div className="grid size-8 shrink-0 place-items-center rounded-lg bg-slate-100 text-slate-500 dark:bg-slate-800">
        <Icon className="size-4" />
      </div>

      <div>
        <p className="text-[9px] uppercase tracking-wide text-slate-400">
          {label}
        </p>
        <p className="mt-0.5 text-xs font-medium">{value}</p>
      </div>
    </div>
  );
}

function Metric({
  label,
  value,
  positive,
}: {
  label: string;
  value: string;
  positive?: boolean;
}) {
  return (
    <div className="flex items-center justify-between gap-4 border-b border-slate-100 pb-2 text-xs last:border-none last:pb-0 dark:border-slate-800">
      <span className="text-slate-500">{label}</span>

      <strong
        className={
          positive === undefined
            ? ""
            : positive
              ? "text-emerald-500"
              : "text-red-500"
        }
      >
        {value}
      </strong>
    </div>
  );
}
