import {
  notFound,
} from "next/navigation";
import {
  PurchaseForm,
} from "@/components/purchases/purchase-form";
import {
  updatePurchaseAction,
} from "@/services/supplier-purchases/mutations";
import {
  getActiveSuppliers,
  getPurchaseById,
} from "@/services/supplier-purchases/queries";
import {
  requireShopContext,
} from "@/services/supplier-purchases/auth";

interface EditPurchasePageProps {
  params: Promise<{
    id: string;
  }>;
}

export default async function EditPurchasePage({
  params,
}: EditPurchasePageProps) {
  await requireShopContext(
    "purchase_write",
  );

  const { id } = await params;

  const [purchase, suppliers] =
    await Promise.all([
      getPurchaseById(id),
      getActiveSuppliers(),
    ]);

  if (
    !purchase ||
    purchase.status === "cancelled"
  ) {
    notFound();
  }

  async function action(
    formData: FormData,
  ) {
    "use server";

    return updatePurchaseAction(
      id,
      formData,
    );
  }

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/30 backdrop-blur-[1px]">
      <aside className="ml-auto h-full w-full max-w-[760px] overflow-hidden border-l border-slate-200 shadow-2xl dark:border-slate-800">
        <PurchaseForm
          mode="edit"
          suppliers={suppliers}
          purchase={purchase}
          action={action}
        />
      </aside>
    </div>
  );
}
