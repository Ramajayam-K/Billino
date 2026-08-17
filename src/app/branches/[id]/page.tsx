import { CalendarDays, MapPin, ReceiptIndianRupee, UsersRound } from "lucide-react";
import { notFound } from "next/navigation";
import { BranchDetailActions } from "@/components/branches/branch-detail-actions";
import { BranchStatusBadge, BranchTypeBadge, DetailRow } from "@/components/branches/branch-ui";
import { getBranchAccessContext } from "@/services/branches/auth";
import { getBranchActivityStats, getBranchById } from "@/services/branches/queries";

const money = (value: number) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(value);

export default async function BranchDetailsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [branch, access, stats] = await Promise.all([getBranchById(id), getBranchAccessContext(), getBranchActivityStats(id)]);
  if (!branch) notFound();
  const shopMemberships = access.memberships.filter((m) => m.shopId === branch.shopId);
  const canUpdate = shopMemberships.some((m) => m.permissions.canUpdate);
  const canDelete = shopMemberships.some((m) => m.permissions.canDelete);
  return <div className="p-4 sm:p-6"><div className="mx-auto max-w-6xl"><div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"><div><div className="flex flex-wrap items-center gap-2"><h1 className="text-xl font-semibold">{branch.name}</h1><BranchStatusBadge active={branch.isActive} /><BranchTypeBadge main={branch.isMain} /></div><p className="mt-1 text-[10px] text-slate-400">Branch details and information</p></div><BranchDetailActions branch={branch} canUpdate={canUpdate} canDelete={canDelete} /></div>
  <div className="mt-5 grid gap-4 lg:grid-cols-[220px_1fr]"><div className="grid min-h-[210px] place-items-center rounded-xl border border-slate-200 bg-gradient-to-br from-indigo-50 to-violet-50 text-indigo-600 dark:border-slate-800 dark:from-indigo-500/10 dark:to-violet-500/10"><MapPin className="size-20" /></div><div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-[#0b1c29]"><div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3"><DetailRow label="Shop Name">{branch.shopName}</DetailRow><DetailRow label="Branch Code">{branch.code}</DetailRow><DetailRow label="Mobile Number">{branch.mobile}</DetailRow><DetailRow label="Email Address">{branch.email}</DetailRow><DetailRow label="Address">{branch.address}</DetailRow><DetailRow label="City">{branch.city}</DetailRow><DetailRow label="State">{branch.state}</DetailRow><DetailRow label="Postal Code">{branch.postalCode}</DetailRow><DetailRow label="Created Date">{new Date(branch.createdAt).toLocaleString("en-IN")}</DetailRow><DetailRow label="Updated Date">{new Date(branch.updatedAt).toLocaleString("en-IN")}</DetailRow></div></div></div>
  <div className="mt-4 grid gap-3 sm:grid-cols-3"><div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#0b1c29]"><UsersRound className="size-4 text-indigo-500" /><p className="mt-3 text-[9px] text-slate-400">Total Users</p><p className="mt-1 text-lg font-semibold">{stats?.totalUsers ?? 0}</p></div><div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#0b1c29]"><CalendarDays className="size-4 text-emerald-500" /><p className="mt-3 text-[9px] text-slate-400">Total Invoices</p><p className="mt-1 text-lg font-semibold">{stats?.totalInvoices ?? 0}</p></div><div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#0b1c29]"><ReceiptIndianRupee className="size-4 text-violet-500" /><p className="mt-3 text-[9px] text-slate-400">Total Sales</p><p className="mt-1 text-lg font-semibold">{money(stats?.totalSales ?? 0)}</p></div></div></div></div>;
}
