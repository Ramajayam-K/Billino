import { UnitForm } from "@/components/units/unit-form";
import { createUnitAction } from "@/services/units/mutations";
import { requireUnitPermission } from "@/services/units/auth";

export default async function AddUnitPage() {
  await requireUnitPermission("create");

  return <UnitForm mode="add" action={createUnitAction} />;
}
