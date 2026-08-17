import {
  BrandForm,
} from "@/components/brands/brand-form";
import {
  createBrandAction,
} from "@/services/brands/mutations";
import {
  requireBrandPermission,
} from "@/services/brands/auth";

export default async function AddBrandPage() {
  await requireBrandPermission(
    "create",
  );

  return (
    <BrandForm
      mode="add"
      action={
        createBrandAction
      }
    />
  );
}
