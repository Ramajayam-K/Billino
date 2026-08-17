import Link from "next/link";
import { ShieldCheck, UserRoundCheck, UsersRound, WalletCards } from "lucide-react";
import { UserFilters } from "@/components/users/user-filters";
import { UserTable } from "@/components/users/user-table";
import { StatCard } from "@/components/users/user-ui";
import { getUserAccessContext } from "@/services/users/auth";
import { getUserManagementOptions, getUsers, getUserStats } from "@/services/users/queries";
import type { UserFilters as Filters, UserModulePermissions, UserRole } from "@/types/user-management";

interface Props { searchParams: Promise<Record<string, string | string[] | undefined>>; }
const first = (value: string | string[] | undefined) => Array.isArray(value) ? value[0] : value;

export default async function UsersPage({ searchParams }: Props) {
  const access = await getUserAccessContext();
  const visible = access.memberships.filter((m) => m.permissions.canView);
  if (!visible.length) throw new Error("You do not have permission to view User Management.");
  const permissions: UserModulePermissions = {
    enabled: true,
    canView: true,
    canCreate: access.memberships.some((m) => m.permissions.canCreate),
    canUpdate: access.memberships.some((m) => m.permissions.canUpdate),
    canDelete: access.memberships.some((m) => m.permissions.canDelete),
  };
  const p = await searchParams;
  const filters: Filters = {
    query: first(p.q), shopId: first(p.shop), branchId: first(p.branch), role: (first(p.role) as UserRole | undefined) ?? "all",
    status: (first(p.status) as "active" | "inactive" | undefined) ?? "all", page: Number(first(p.page) ?? 1), pageSize: 10,
  };
  const [result, stats, options] = await Promise.all([getUsers(filters), getUserStats(), getUserManagementOptions()]);
  return <div className="space-y-4 p-4 sm:p-6"><div className="flex flex-wrap items-start justify-between gap-3"><div><h1 className="text-xl font-semibold">Users &amp; Staff</h1><p className="mt-1 text-xs text-slate-400">Manage employees, roles, branch access and permissions.</p></div>{permissions.canCreate && <Link href="/users/add" className="inline-flex h-9 items-center rounded-md bg-gradient-to-r from-indigo-600 to-violet-600 px-4 text-xs font-medium text-white">+ Add User</Link>}</div>
  <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5"><StatCard title="Total Users" value={stats.total} note="All time" icon={<UsersRound className="size-4"/>}/><StatCard title="Active Users" value={stats.active} note="Currently active" icon={<UserRoundCheck className="size-4"/>}/><StatCard title="Admins / Owners" value={stats.adminsOwners} note="Full access" icon={<ShieldCheck className="size-4"/>}/><StatCard title="Managers" value={stats.managers} note="Team leads" icon={<UsersRound className="size-4"/>}/><StatCard title="Cashiers" value={stats.cashiers} note="POS operators" icon={<WalletCards className="size-4"/>}/></div>
  <UserFilters shops={options.shops} branches={options.branches}/><UserTable result={result} permissions={permissions}/></div>;
}
