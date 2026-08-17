import Link from "next/link";
import {
  ArrowLeft,
  CalendarDays,
  Package,
  Tag,
} from "lucide-react";
import {
  notFound,
} from "next/navigation";
import {
  BrandActions,
} from "@/components/brands/brand-actions";
import {
  BrandCard,
  BrandLogo,
  BrandStatusBadge,
} from "@/components/brands/brand-ui";
import {
  getBrandById,
  getBrandPagePermissions,
} from "@/services/brands/queries";

function dateTime(
  value: string | null,
) {
  if (!value) return "—";

  return new Intl.DateTimeFormat(
    "en-IN",
    {
      dateStyle: "medium",
      timeStyle: "short",
    },
  ).format(
    new Date(value),
  );
}

export default async function BrandDetailsPage({
  params,
}: {
  params: Promise<{
    id: string;
  }>;
}) {
  const { id } = await params;

  const [
    brand,
    permissions,
  ] = await Promise.all([
    getBrandById(id),
    getBrandPagePermissions(),
  ]);

  if (!brand) {
    notFound();
  }

  return (
    <div className="p-4 sm:p-5">
      <div className="mx-auto max-w-6xl space-y-4">
        <Link
          href="/brands"
          className="inline-flex items-center gap-2 text-[11px] font-medium text-slate-500 hover:text-indigo-600"
        >
          <ArrowLeft className="size-3.5" />
          Back to Brands
        </Link>

        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="flex min-w-0 items-center gap-4">
            <BrandLogo
              name={brand.name}
              url={brand.logo_url}
              size="lg"
            />

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="truncate text-xl font-bold">
                  {brand.name}
                </h1>

                <BrandStatusBadge
                  active={
                    brand.is_active
                  }
                />
              </div>

              <p className="mt-1 text-[11px] text-slate-400">
                Brand details and product usage
              </p>
            </div>
          </div>

          <BrandActions
            brand={brand}
            permissions={
              permissions
            }
            compact
          />
        </div>

        <BrandCard className="overflow-hidden">
          <div className="grid gap-px bg-slate-200 sm:grid-cols-2 lg:grid-cols-4 dark:bg-slate-800">
            <DetailItem
              icon={Tag}
              label="Brand Code"
              value={
                brand.code || "—"
              }
            />

            <DetailItem
              icon={Package}
              label="Products"
              value={`${brand.product_count.toLocaleString("en-IN")} Products`}
              href={`/products?brand=${brand.id}`}
            />

            <DetailItem
              icon={CalendarDays}
              label="Created"
              value={dateTime(
                brand.created_at,
              )}
            />

            <DetailItem
              icon={CalendarDays}
              label="Updated"
              value={dateTime(
                brand.updated_at,
              )}
            />
          </div>
        </BrandCard>

        <BrandCard className="p-5">
          <h2 className="text-sm font-semibold">
            Description
          </h2>

          <p className="mt-3 whitespace-pre-wrap text-xs leading-6 text-slate-500 dark:text-slate-400">
            {brand.description ||
              "No description has been added for this brand."}
          </p>
        </BrandCard>

        <div className="grid gap-3 sm:grid-cols-2">
          <BrandCard className="p-5">
            <p className="text-[10px] uppercase tracking-wide text-slate-400">
              Product Usage
            </p>

            <p className="mt-2 text-2xl font-bold">
              {brand.product_count.toLocaleString(
                "en-IN",
              )}
            </p>

            <p className="mt-1 text-[10px] text-slate-400">
              Products currently assigned to this brand.
            </p>

            <Link
              href={`/products?brand=${brand.id}`}
              className="mt-4 inline-flex h-9 items-center rounded-lg border border-slate-200 px-3 text-xs font-semibold text-indigo-600 hover:bg-indigo-50 dark:border-slate-700 dark:text-violet-300 dark:hover:bg-indigo-500/10"
            >
              View Products
            </Link>
          </BrandCard>

          <BrandCard className="p-5">
            <p className="text-[10px] uppercase tracking-wide text-slate-400">
              Record Status
            </p>

            <div className="mt-3">
              <BrandStatusBadge
                active={
                  brand.is_active
                }
              />
            </div>

            <p className="mt-3 text-[10px] leading-5 text-slate-400">
              Inactive brands are retained for historical product records but are hidden from new product selection.
            </p>
          </BrandCard>
        </div>
      </div>
    </div>
  );
}

function DetailItem({
  icon: Icon,
  label,
  value,
  href,
}: {
  icon: typeof Tag;
  label: string;
  value: string;
  href?: string;
}) {
  const content = (
    <div className="h-full bg-white p-4 dark:bg-[#0b1d2b]">
      <div className="flex items-center gap-2 text-slate-400">
        <Icon className="size-3.5" />
        <span className="text-[9px] uppercase tracking-wide">
          {label}
        </span>
      </div>

      <p className="mt-2 text-[11px] font-semibold">
        {value}
      </p>
    </div>
  );

  return href ? (
    <Link
      href={href}
      className="block hover:text-indigo-600"
    >
      {content}
    </Link>
  ) : (
    content
  );
}
