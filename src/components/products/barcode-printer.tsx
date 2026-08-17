"use client";

import Barcode from "react-barcode";
import { Printer } from "lucide-react";
import { useMemo, useState } from "react";
import {
  ProductButton,
  ProductSelect,
} from "@/components/products/product-ui";

interface BarcodeProduct {
  id: string;
  name: string;
  sku: string | null;
  barcode: string | null;
  selling_price: number;
}

function money(value: number) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(value);
}

export function BarcodePrinter({
  products,
}: {
  products: BarcodeProduct[];
}) {
  const [selectedIds, setSelectedIds] = useState<string[]>(
    products.map((product) => product.id),
  );
  const [labelsPerProduct, setLabelsPerProduct] = useState(1);
  const [showName, setShowName] = useState(true);
  const [showPrice, setShowPrice] = useState(true);
  const [showSku, setShowSku] = useState(true);

  const selectedProducts = useMemo(
    () =>
      products.filter((product) =>
        selectedIds.includes(product.id),
      ),
    [products, selectedIds],
  );

  const labels = selectedProducts.flatMap((product) =>
    Array.from({ length: labelsPerProduct }, (_, index) => ({
      ...product,
      labelKey: `${product.id}-${index}`,
    })),
  );

  function toggleProduct(id: string) {
    setSelectedIds((current) =>
      current.includes(id)
        ? current.filter((value) => value !== id)
        : [...current, id],
    );
  }

  return (
    <div className="grid gap-4 xl:grid-cols-[320px_1fr]">
      <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#0b1d2b] print:hidden">
        <h2 className="text-sm font-semibold">Print Settings</h2>

        <div className="mt-4">
          <p className="mb-2 text-[10px] font-medium text-slate-500">
            Select Products
          </p>

          <div className="max-h-52 space-y-1 overflow-y-auto rounded-lg border border-slate-200 p-2 dark:border-slate-700">
            {products.map((product) => (
              <label
                key={product.id}
                className="flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-xs hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <input
                  type="checkbox"
                  checked={selectedIds.includes(product.id)}
                  onChange={() => toggleProduct(product.id)}
                  className="accent-indigo-600"
                />

                <span className="truncate">{product.name}</span>
              </label>
            ))}
          </div>
        </div>

        <label className="mt-4 block">
          <span className="mb-1.5 block text-[10px] font-medium text-slate-500">
            Number of Labels
          </span>

          <ProductSelect
            value={labelsPerProduct}
            onChange={(event) =>
              setLabelsPerProduct(Number(event.target.value))
            }
          >
            <option value="1">1 label per product</option>
            <option value="2">2 labels per product</option>
            <option value="3">3 labels per product</option>
            <option value="5">5 labels per product</option>
            <option value="10">10 labels per product</option>
          </ProductSelect>
        </label>

        <div className="mt-4 space-y-3">
          <Toggle
            label="Show Product Name"
            checked={showName}
            onChange={setShowName}
          />
          <Toggle
            label="Show Price"
            checked={showPrice}
            onChange={setShowPrice}
          />
          <Toggle
            label="Show SKU"
            checked={showSku}
            onChange={setShowSku}
          />
        </div>

        <div className="mt-5 rounded-lg border border-slate-200 p-3 text-xs dark:border-slate-700">
          <span className="text-slate-400">Total Labels</span>
          <strong className="float-right">{labels.length}</strong>
        </div>

        <ProductButton
          className="mt-4 w-full"
          onClick={() => window.print()}
          disabled={!labels.length}
        >
          <Printer className="size-4" />
          Print
        </ProductButton>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#0b1d2b] print:border-0 print:bg-white print:p-0">
        <h2 className="mb-4 text-sm font-semibold print:hidden">
          Preview ({labels.length} Labels)
        </h2>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 print:grid-cols-3 print:gap-2">
          {labels.map((product) => (
            <div
              key={product.labelKey}
              className="break-inside-avoid rounded-lg border border-slate-200 bg-white p-3 text-center text-slate-950"
            >
              {showName && (
                <p className="truncate text-[10px] font-bold">
                  {product.name}
                </p>
              )}

              {showSku && (
                <p className="mt-0.5 text-[8px]">
                  SKU: {product.sku || "—"}
                </p>
              )}

              <div className="mt-2 overflow-hidden">
                <Barcode
                  value={
                    product.barcode ||
                    product.sku ||
                    product.id.replaceAll("-", "").slice(0, 12)
                  }
                  height={35}
                  width={1.2}
                  fontSize={8}
                  margin={0}
                  displayValue={false}
                />
              </div>

              {showPrice && (
                <p className="mt-2 text-xs font-bold">
                  {money(Number(product.selling_price))}
                </p>
              )}
            </div>
          ))}
        </div>

        {!labels.length && (
          <div className="grid min-h-60 place-items-center text-xs text-slate-400">
            Select at least one product to preview labels.
          </div>
        )}
      </div>
    </div>
  );
}

function Toggle({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <label className="flex cursor-pointer items-center justify-between text-xs">
      <span>{label}</span>

      <input
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        className="accent-indigo-600"
      />
    </label>
  );
}
