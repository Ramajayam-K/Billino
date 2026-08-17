import { SupplierForm } from "@/components/suppliers/supplier-form";
import { createSupplierAction } from "@/services/supplier-purchases/mutations";
import { requireShopContext } from "@/services/supplier-purchases/auth";

export default async function AddSupplierPage() {
  await requireShopContext("supplier_manage");

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/30 backdrop-blur-[1px]">
      <aside className="ml-auto h-full w-full max-w-[620px] overflow-hidden">
        <SupplierForm action={createSupplierAction} />
      </aside>
    </div>
  );
}
