import { ArrowLeft, Barcode } from "lucide-react";
import Link from "next/link";
import { CategoriesManager } from "@/components/products/categories-manager";
import { ProductButton } from "@/components/products/product-ui";
import { getCategories } from "@/services/products/queries";

export default async function CategoriesPage() {
  const categories = await getCategories();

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
              Product Categories
            </h1>

            <p className="mt-1 text-[11px] text-slate-400">
              Manage product categories and barcode tools.
            </p>
          </div>

          <Link href="/products/barcodes">
            <ProductButton variant="secondary">
              <Barcode className="size-3.5" />
              Print Barcodes
            </ProductButton>
          </Link>
        </div>

        <CategoriesManager categories={categories} />
      </div>
    </div>
  );
}
