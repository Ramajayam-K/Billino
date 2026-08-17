import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { BarcodePrinter } from "@/components/products/barcode-printer";
import { getBarcodeProducts } from "@/services/products/queries";

interface BarcodesPageProps {
  searchParams: Promise<{ ids?: string }>;
}

export default async function BarcodesPage({ searchParams }: BarcodesPageProps) {
  const params = await searchParams;
  const ids = params.ids
    ?.split(",")
    .map((id) => id.trim())
    .filter(Boolean);
  const products = await getBarcodeProducts(ids);

  return (
    <div className="min-h-[calc(100vh-3.5rem)] bg-slate-50 p-4 dark:bg-[#071521] md:p-5">
      <div className="mx-auto max-w-7xl">
        <div className="mb-5">
          <Link href="/products" className="inline-flex items-center gap-1.5 text-xs text-slate-500 hover:text-indigo-600">
            <ArrowLeft className="size-3.5" />
            Back to Products
          </Link>
          <h1 className="mt-3 text-xl font-semibold">Print Barcodes</h1>
          <p className="mt-1 text-[11px] text-slate-400">Select products and print barcode labels.</p>
        </div>
        <BarcodePrinter products={products.map((product) => ({
          ...product,
          selling_price: Number(product.selling_price),
        }))} />
      </div>
    </div>
  );
}
