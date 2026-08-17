import { notFound } from "next/navigation";
import { SupplierForm } from "@/components/suppliers/supplier-form";
import { updateSupplierAction } from "@/services/supplier-purchases/mutations";
import { getSupplierById } from "@/services/supplier-purchases/queries";
import { requireShopContext } from "@/services/supplier-purchases/auth";

interface PageProps { params: Promise<{ id: string }> }

export default async function EditSupplierPage({ params }: PageProps) {
  await requireShopContext("supplier_manage");
  const { id } = await params;
  const supplier = await getSupplierById(id);
  if (!supplier) notFound();

  async function action(formData: FormData) {
    "use server";
    return updateSupplierAction(id, formData);
  }

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/30 backdrop-blur-[1px]">
      <aside className="ml-auto h-full w-full max-w-[620px] overflow-hidden">
        <SupplierForm supplier={supplier} action={action} />
      </aside>
    </div>
  );
}
