import {
  notFound,
} from "next/navigation";
import {
  BrandForm,
} from "@/components/brands/brand-form";
import {
  updateBrandAction,
} from "@/services/brands/mutations";
import {
  getBrandById,
} from "@/services/brands/queries";
import {
  requireBrandPermission,
} from "@/services/brands/auth";

export default async function EditBrandPage({
  params,
}: {
  params: Promise<{
    id: string;
  }>;
}) {
  await requireBrandPermission(
    "update",
  );

  const { id } = await params;

  const brand =
    await getBrandById(id);

  if (!brand) {
    notFound();
  }

  return (
    <BrandForm
      mode="edit"
      brand={brand}
      action={
        updateBrandAction.bind(
          null,
          id,
        )
      }
    />
  );
}
