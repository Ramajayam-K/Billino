import { BranchForm } from "@/components/branches/branch-form";
import { requireAnyBranchPermission } from "@/services/branches/auth";
import { getBranchCreateShopOptions } from "@/services/branches/queries";

export default async function AddBranchPage() {
  await requireAnyBranchPermission("create");
  const shops = await getBranchCreateShopOptions();
  return <BranchForm shops={shops} />;
}
