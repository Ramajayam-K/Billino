import Link from "next/link";
import {
  Package,
} from "lucide-react";
import {
  BrandActions,
} from "@/components/brands/brand-actions";
import {
  BrandLogo,
  BrandStatusBadge,
} from "@/components/brands/brand-ui";
import type {
  BrandListItem,
  BrandPermissions,
} from "@/types/brand";

function dateLabel(
  value: string,
) {
  return new Intl.DateTimeFormat(
    "en-IN",
    {
      day: "2-digit",
      month: "short",
      year: "numeric",
    },
  ).format(
    new Date(value),
  );
}

export function BrandTable({
  brands,
  permissions,
}: {
  brands: BrandListItem[];
  permissions: BrandPermissions;
}) {
  if (!brands.length) {
    return (
      <div className="grid min-h-72 place-items-center p-6 text-center">
        <div>
          <div className="mx-auto grid size-16 place-items-center rounded-2xl bg-indigo-50 text-indigo-600 dark:bg-indigo-500/10 dark:text-violet-300">
            <Package className="size-7" />
          </div>

          <h3 className="mt-4 text-sm font-semibold">
            No brands found
          </h3>

          <p className="mt-1 max-w-xs text-[11px] leading-5 text-slate-400">
            Create your first brand to organize products or change your search filters.
          </p>

          {permissions.canCreate && (
            <Link
              href="/brands/add"
              className="mt-4 inline-flex h-9 items-center rounded-lg bg-gradient-to-r from-indigo-600 to-violet-600 px-4 text-xs font-semibold text-white"
            >
              + Add Brand
            </Link>
          )}
        </div>
      </div>
    );
  }

  return (
    <>
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full min-w-[880px] border-collapse">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50/70 text-left dark:border-slate-800 dark:bg-slate-900/30">
              {[
                "Brand",
                "Brand Code",
                "Description",
                "Products",
                "Status",
                "Created Date",
                "Actions",
              ].map((label) => (
                <th
                  key={label}
                  className="px-4 py-3 text-[10px] font-semibold text-slate-500"
                >
                  {label}
                </th>
              ))}
            </tr>
          </thead>

          <tbody>
            {brands.map((brand) => (
              <tr
                key={brand.id}
                className="border-b border-slate-100 transition last:border-0 hover:bg-slate-50/60 dark:border-slate-800/80 dark:hover:bg-slate-900/30"
              >
                <td className="px-4 py-3">
                  <Link
                    href={`/brands/${brand.id}`}
                    className="flex items-center gap-3"
                  >
                    <BrandLogo
                      name={brand.name}
                      url={brand.logo_url}
                      size="sm"
                    />

                    <span className="text-[11px] font-semibold text-slate-800 dark:text-slate-100">
                      {brand.name}
                    </span>
                  </Link>
                </td>

                <td className="px-4 py-3 text-[10px] text-slate-500">
                  {brand.code || "—"}
                </td>

                <td className="max-w-60 px-4 py-3">
                  <p className="line-clamp-2 text-[10px] leading-4 text-slate-500">
                    {brand.description ||
                      "No description"}
                  </p>
                </td>

                <td className="px-4 py-3">
                  <Link
                    href={`/products?brand=${brand.id}`}
                    className="text-[10px] font-semibold text-indigo-600 hover:underline dark:text-violet-300"
                  >
                    {brand.product_count} Products
                  </Link>
                </td>

                <td className="px-4 py-3">
                  <BrandStatusBadge
                    active={
                      brand.is_active
                    }
                  />
                </td>

                <td className="px-4 py-3 text-[10px] text-slate-500">
                  {dateLabel(
                    brand.created_at,
                  )}
                </td>

                <td className="px-4 py-3">
                  <BrandActions
                    brand={brand}
                    permissions={
                      permissions
                    }
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="grid gap-3 p-3 md:hidden">
        {brands.map((brand) => (
          <article
            key={brand.id}
            className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm dark:border-slate-800 dark:bg-[#0b1d2b]"
          >
            <div className="flex items-start gap-3">
              <Link
                href={`/brands/${brand.id}`}
              >
                <BrandLogo
                  name={brand.name}
                  url={brand.logo_url}
                  size="md"
                />
              </Link>

              <div className="min-w-0 flex-1">
                <Link
                  href={`/brands/${brand.id}`}
                  className="block truncate text-xs font-semibold"
                >
                  {brand.name}
                </Link>

                <p className="mt-0.5 text-[9px] text-slate-400">
                  {brand.code || "No code"}
                </p>

                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <span className="text-[10px] font-semibold text-indigo-600 dark:text-violet-300">
                    {brand.product_count} Products
                  </span>

                  <BrandStatusBadge
                    active={
                      brand.is_active
                    }
                  />
                </div>
              </div>

              <BrandActions
                brand={brand}
                permissions={
                  permissions
                }
              />
            </div>

            {brand.description && (
              <p className="mt-3 line-clamp-2 border-t border-slate-100 pt-3 text-[10px] leading-4 text-slate-500 dark:border-slate-800">
                {brand.description}
              </p>
            )}
          </article>
        ))}
      </div>
    </>
  );
}
