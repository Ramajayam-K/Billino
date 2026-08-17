import { notFound } from "next/navigation";
import { UnitForm } from "@/components/units/unit-form";
import { updateUnitAction } from "@/services/units/mutations";
import { getUnitById } from "@/services/units/queries";
import { requireUnitPermission } from "@/services/units/auth";

export default async function EditUnitPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireUnitPermission("update");

  const { id } = await params;
  const unit = await getUnitById(id);

  if (!unit) notFound();

  return (
    <UnitForm
      mode="edit"
      unit={unit}
      action={updateUnitAction.bind(null, id)}
    />
  );
}
