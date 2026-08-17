import Link from "next/link";
import { ArrowLeft, CalendarDays, Package, Ruler } from "lucide-react";
import { notFound } from "next/navigation";
import { UnitActions } from "@/components/units/unit-actions";
import {
  UnitCard,
  UnitIcon,
  UnitStatusBadge,
} from "@/components/units/unit-ui";
import {
  getUnitById,
  getUnitPagePermissions,
} from "@/services/units/queries";

function dateTime(value: string | null) {
  if (!value) return "—";

  return new Intl.DateTimeFormat("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

export default async function UnitDetailsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  const [unit, permissions] = await Promise.all([
    getUnitById(id),
    getUnitPagePermissions(),
  ]);

  if (!unit) notFound();

  return (
    <div className="p-4 sm:p-5">
      <div className="mx-auto max-w-6xl space-y-4">
        <Link
          href="/units"
          className="inline-flex items-center gap-2 text-[11px] font-medium text-slate-500 hover:text-indigo-600"
        >
          <ArrowLeft className="size-3.5" />
          Back to Units
        </Link>

        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="flex items-center gap-4">
            <UnitIcon shortName={unit.short_name} large />

            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl font-bold">
                  {unit.name} ({unit.short_name})
                </h1>
                <UnitStatusBadge active={unit.is_active} />
              </div>

              <p className="mt-1 text-[11px] text-slate-400">
                Unit details and product usage information.
              </p>
            </div>
          </div>

          <UnitActions unit={unit} permissions={permissions} compact />
        </div>

        <UnitCard className="overflow-hidden">
          <div className="grid gap-px bg-slate-200 sm:grid-cols-2 lg:grid-cols-4 dark:bg-slate-800">
            <Detail icon={Ruler} label="Unit Symbol" value={unit.short_name} />
            <Detail
              icon={Package}
              label="Products"
              value={`${unit.product_count.toLocaleString("en-IN")} Products`}
              href={`/products?unit=${unit.id}`}
            />
            <Detail icon={CalendarDays} label="Created" value={dateTime(unit.created_at)} />
            <Detail icon={CalendarDays} label="Updated" value={dateTime(unit.updated_at)} />
          </div>
        </UnitCard>

        <UnitCard className="p-5">
          <h2 className="text-sm font-semibold">Description</h2>
          <p className="mt-3 whitespace-pre-wrap text-xs leading-6 text-slate-500 dark:text-slate-400">
            {unit.description || "No description has been added for this unit."}
          </p>
        </UnitCard>
      </div>
    </div>
  );
}

function Detail({
  icon: Icon,
  label,
  value,
  href,
}: {
  icon: typeof Ruler;
  label: string;
  value: string;
  href?: string;
}) {
  const content = (
    <div className="h-full bg-white p-4 dark:bg-[#0b1d2b]">
      <div className="flex items-center gap-2 text-slate-400">
        <Icon className="size-3.5" />
        <span className="text-[9px] uppercase tracking-wide">{label}</span>
      </div>
      <p className="mt-2 text-[11px] font-semibold">{value}</p>
    </div>
  );

  return href ? <Link href={href}>{content}</Link> : content;
}
