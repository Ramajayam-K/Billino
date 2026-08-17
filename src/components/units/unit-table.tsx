import Link from "next/link";
import { Box } from "lucide-react";
import { UnitActions } from "@/components/units/unit-actions";
import {
  UnitIcon,
  UnitStatusBadge,
} from "@/components/units/unit-ui";
import type { UnitPermissions, UnitRecord } from "@/types/unit";

function dateLabel(value: string) {
  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(new Date(value));
}

export function UnitTable({
  units,
  permissions,
}: {
  units: UnitRecord[];
  permissions: UnitPermissions;
}) {
  if (!units.length) {
    return (
      <div className="grid min-h-72 place-items-center p-6 text-center">
        <div>
          <div className="mx-auto grid size-16 place-items-center rounded-2xl bg-indigo-50 text-indigo-600 dark:bg-indigo-500/10 dark:text-violet-300">
            <Box className="size-7" />
          </div>

          <h3 className="mt-4 text-sm font-semibold">No units found</h3>
          <p className="mt-1 max-w-xs text-[11px] leading-5 text-slate-400">
            Create measurement units to use with your products.
          </p>

          {permissions.canCreate && (
            <Link
              href="/units/add"
              className="mt-4 inline-flex h-9 items-center rounded-lg bg-gradient-to-r from-indigo-600 to-violet-600 px-4 text-xs font-semibold text-white"
            >
              + Add Unit
            </Link>
          )}
        </div>
      </div>
    );
  }

  return (
    <>
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full min-w-[820px]">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50/70 text-left dark:border-slate-800 dark:bg-slate-900/30">
              {["Unit Name", "Symbol", "Description", "Products", "Status", "Created Date", "Actions"].map(
                (label) => (
                  <th
                    key={label}
                    className="px-4 py-3 text-[10px] font-semibold text-slate-500"
                  >
                    {label}
                  </th>
                ),
              )}
            </tr>
          </thead>

          <tbody>
            {units.map((unit) => (
              <tr
                key={unit.id}
                className="border-b border-slate-100 transition last:border-0 hover:bg-slate-50/60 dark:border-slate-800/80 dark:hover:bg-slate-900/30"
              >
                <td className="px-4 py-3">
                  <Link
                    href={`/units/${unit.id}`}
                    className="flex items-center gap-3"
                  >
                    <UnitIcon shortName={unit.short_name} />
                    <span className="text-[11px] font-semibold">{unit.name}</span>
                  </Link>
                </td>

                <td className="px-4 py-3 text-[10px] font-medium text-slate-500">
                  {unit.short_name}
                </td>

                <td className="max-w-60 px-4 py-3">
                  <p className="line-clamp-2 text-[10px] leading-4 text-slate-500">
                    {unit.description || "No description"}
                  </p>
                </td>

                <td className="px-4 py-3">
                  <Link
                    href={`/products?unit=${unit.id}`}
                    className="text-[10px] font-semibold text-indigo-600 hover:underline dark:text-violet-300"
                  >
                    {unit.product_count} Products
                  </Link>
                </td>

                <td className="px-4 py-3">
                  <UnitStatusBadge active={unit.is_active} />
                </td>

                <td className="px-4 py-3 text-[10px] text-slate-500">
                  {dateLabel(unit.created_at)}
                </td>

                <td className="px-4 py-3">
                  <UnitActions unit={unit} permissions={permissions} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="grid gap-3 p-3 md:hidden">
        {units.map((unit) => (
          <article
            key={unit.id}
            className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm dark:border-slate-800 dark:bg-[#0b1d2b]"
          >
            <div className="flex items-start gap-3">
              <UnitIcon shortName={unit.short_name} />

              <div className="min-w-0 flex-1">
                <Link
                  href={`/units/${unit.id}`}
                  className="block truncate text-xs font-semibold"
                >
                  {unit.name}
                </Link>

                <p className="mt-0.5 text-[9px] text-slate-400">
                  {unit.short_name} · {unit.product_count} Products
                </p>

                <div className="mt-2">
                  <UnitStatusBadge active={unit.is_active} />
                </div>
              </div>

              <UnitActions unit={unit} permissions={permissions} />
            </div>

            {unit.description && (
              <p className="mt-3 line-clamp-2 border-t border-slate-100 pt-3 text-[10px] leading-4 text-slate-500 dark:border-slate-800">
                {unit.description}
              </p>
            )}
          </article>
        ))}
      </div>
    </>
  );
}
