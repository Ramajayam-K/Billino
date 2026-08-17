import { ProductForm } from "@/components/products/product-form";
import { createProductAction } from "@/services/products/mutations";
import { getProductFormOptions } from "@/services/products/queries";

export default async function AddProductPage() {
  const options = await getProductFormOptions();

  return (
    <div className="min-h-[calc(100vh-3.5rem)] bg-slate-50 p-3 dark:bg-[#071521] sm:p-4 md:p-5">
      <ProductForm
        mode="add"
        options={options}
        action={createProductAction}
      />
    </div>
  );
}
