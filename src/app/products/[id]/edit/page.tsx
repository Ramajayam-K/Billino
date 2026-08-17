import { notFound } from "next/navigation";
import { ProductForm } from "@/components/products/product-form";
import { updateProductAction } from "@/services/products/mutations";
import {
  getProductById,
  getProductFormOptions,
} from "@/services/products/queries";

interface EditProductPageProps {
  params: Promise<{
    id: string;
  }>;
}

export default async function EditProductPage({
  params,
}: EditProductPageProps) {
  const { id } = await params;

  const [product, options] = await Promise.all([
    getProductById(id),
    getProductFormOptions(),
  ]);

  if (!product) {
    notFound();
  }

  async function action(formData: FormData) {
    "use server";
    return updateProductAction(id, formData);
  }

  return (
    <div className="min-h-[calc(100vh-3.5rem)] bg-slate-50 p-3 dark:bg-[#071521] sm:p-4 md:p-5">
      <ProductForm
        mode="edit"
        product={product}
        options={options}
        action={action}
      />
    </div>
  );
}
