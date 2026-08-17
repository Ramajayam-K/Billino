import { ArrowLeft, Building2, CalendarDays, MapPin, Pencil, UsersRound } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ShopStatusBadge } from "@/components/shops/shop-ui";
import { Card } from "@/components/ui/primitives";
import { assertShopScope, requireShopPermission } from "@/services/shops/auth";
import { getShopById } from "@/services/shops/queries";

function value(input: string | null | undefined) { return input?.trim() || "—"; }

export default async function ShopDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const context = await requireShopPermission("view");
  assertShopScope(context, id);
  const shop = await getShopById(id);
  if (!shop) notFound();

  return (
    <div className="p-4 md:p-5 xl:p-6"><div className="mx-auto max-w-[1200px] space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"><div><Link href="/shops" className="inline-flex items-center gap-1 text-[10px] text-slate-400 hover:text-indigo-600"><ArrowLeft className="size-3" />Back to Shops</Link><div className="mt-2 flex items-center gap-2"><h1 className="text-xl font-semibold">{shop.name}</h1><ShopStatusBadge status={shop.status} /></div><p className="mt-1 text-[11px] text-slate-400">{shop.businessType || "Business profile"}</p></div><div className="flex flex-wrap gap-2">{context.permissions.canUpdate && <Link href={`/shops/${shop.id}/edit`} className="inline-flex h-9 items-center gap-2 rounded-md bg-gradient-to-r from-indigo-600 to-violet-600 px-4 text-xs font-medium text-white"><Pencil className="size-3.5" />Edit Shop</Link>}<Link href={`/branches?shop_id=${shop.id}`} className="inline-flex h-9 items-center gap-2 rounded-md border border-slate-200 bg-white px-4 text-xs font-medium dark:border-slate-700 dark:bg-slate-900"><Building2 className="size-3.5" />Manage Branches</Link><Link href={`/settings/shop-users?shop_id=${shop.id}`} className="inline-flex h-9 items-center gap-2 rounded-md border border-slate-200 bg-white px-4 text-xs font-medium dark:border-slate-700 dark:bg-slate-900"><UsersRound className="size-3.5" />Manage Users</Link></div></div>
      <Card className="p-5"><div className="grid gap-5 lg:grid-cols-[110px_1fr]"><div className="grid size-24 place-items-center overflow-hidden rounded-2xl bg-indigo-50 text-indigo-600 dark:bg-indigo-500/10">{shop.logoUrl ? <img src={shop.logoUrl} alt={`${shop.name} logo`} className="size-full object-cover" /> : <Building2 className="size-10" />}</div><div className="grid gap-x-6 gap-y-4 sm:grid-cols-2 lg:grid-cols-4">{[["Owner Name",shop.ownerName],["Business Type",shop.businessType],["Mobile Number",shop.mobile],["Email Address",shop.email],["GST Number",shop.gstNumber],["Tax Number",shop.taxNumber],["Currency",shop.currency],["Invoice Prefix",shop.invoicePrefix]].map(([label,val]) => <div key={label}><p className="text-[9px] text-slate-400">{label}</p><p className="mt-1 text-[11px] font-medium">{value(val)}</p></div>)}</div></div></Card>
      <div className="grid gap-4 lg:grid-cols-2"><Card className="p-5"><h2 className="flex items-center gap-2 text-xs font-semibold"><MapPin className="size-4 text-indigo-500" />Address Information</h2><dl className="mt-4 grid grid-cols-[100px_1fr] gap-x-4 gap-y-2 text-[11px]"><dt className="text-slate-400">Address</dt><dd>{value(shop.address)}</dd><dt className="text-slate-400">City</dt><dd>{value(shop.city)}</dd><dt className="text-slate-400">State</dt><dd>{value(shop.state)}</dd><dt className="text-slate-400">Country</dt><dd>{value(shop.country)}</dd><dt className="text-slate-400">Postal Code</dt><dd>{value(shop.postalCode)}</dd></dl></Card><Card className="p-5"><h2 className="flex items-center gap-2 text-xs font-semibold"><CalendarDays className="size-4 text-indigo-500" />Billing Settings</h2><dl className="mt-4 grid grid-cols-[130px_1fr] gap-x-4 gap-y-2 text-[11px]"><dt className="text-slate-400">Currency</dt><dd>{value(shop.currency)}</dd><dt className="text-slate-400">Financial Year Start</dt><dd>{value(shop.financialYearStart)}</dd><dt className="text-slate-400">Invoice Prefix</dt><dd>{value(shop.invoicePrefix)}</dd><dt className="text-slate-400">Timezone</dt><dd>{value(shop.timezone)}</dd></dl></Card></div>
      <Card className="grid gap-4 p-5 sm:grid-cols-2"><div><p className="text-[9px] text-slate-400">Created On</p><p className="mt-1 text-[11px] font-medium">{new Date(shop.createdAt).toLocaleString("en-IN")}</p></div><div><p className="text-[9px] text-slate-400">Last Updated</p><p className="mt-1 text-[11px] font-medium">{new Date(shop.updatedAt).toLocaleString("en-IN")}</p></div></Card>
    </div></div>
  );
}
