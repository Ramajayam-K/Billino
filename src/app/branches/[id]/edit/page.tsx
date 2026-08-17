import { notFound } from "next/navigation";
import { BranchForm } from "@/components/branches/branch-form";
import { requireAnyBranchPermission } from "@/services/branches/auth";
import { getBranchById, getBranchCreateShopOptions } from "@/services/branches/queries";

export default async function EditBranchPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAnyBranchPermission("update");
  const { id } = await params;
  const [branch, shops] = await Promise.all([getBranchById(id), getBranchCreateShopOptions()]);
  if (!branch) notFound();
  if (!shops.some((shop) => shop.id === branch.shopId)) shops.push({ id: branch.shopId, name: branch.shopName });
  return <BranchForm shops={shops} branch={branch} />;
}
