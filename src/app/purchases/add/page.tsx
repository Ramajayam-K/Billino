import {
  PurchaseForm,
} from "@/components/purchases/purchase-form";
import {
  createPurchaseAction,
} from "@/services/supplier-purchases/mutations";
import {
  getActiveSuppliers,
} from "@/services/supplier-purchases/queries";
import {
  requireShopContext,
} from "@/services/supplier-purchases/auth";

export default async function AddPurchasePage() {
  await requireShopContext(
    "purchase_write",
  );

  const suppliers =
    await getActiveSuppliers();

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/30 backdrop-blur-[1px]">
      <aside className="ml-auto h-full w-full max-w-[760px] overflow-hidden border-l border-slate-200 shadow-2xl dark:border-slate-800">
        <PurchaseForm
          mode="add"
          suppliers={suppliers}
          action={
            createPurchaseAction
          }
        />
      </aside>
    </div>
  );
}
