import Link from "next/link";
import { notFound } from "next/navigation";
import { PermissionsEditor } from "@/components/users/permissions-editor";
import { RoleBadge, UserAvatar } from "@/components/users/user-ui";
import { Card } from "@/components/ui/primitives";
import { getUserAccessContext } from "@/services/users/auth";
import { getManagedUser } from "@/services/users/queries";
import { USER_ROLES } from "@/validations/user-management";

export default async function UserPermissionsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params; const [user, access] = await Promise.all([getManagedUser(id), getUserAccessContext()]); if (!user) notFound();
  const membership = access.memberships.find((m) => m.shopId === user.shopId); if (!membership?.permissions.canUpdate) throw new Error("You do not have permission to update user permissions.");
  return <div className="space-y-4 p-4 sm:p-6"><div className="flex items-start justify-between gap-3"><div><h1 className="text-xl font-semibold">User Permissions</h1><p className="mt-1 text-xs text-slate-400">Control which Billnivo modules and actions this user can access.</p></div><Link href="/users" className="text-xs font-medium text-indigo-600">← Back to Users</Link></div>
  <Card className="p-4"><div className="flex flex-wrap items-center gap-4"><UserAvatar user={user}/><div className="min-w-[180px]"><p className="text-sm font-semibold">{user.fullName}</p><p className="text-[10px] text-slate-400">{user.email}</p></div><div><p className="text-[9px] text-slate-400">Role</p><RoleBadge role={user.role}/></div><div><p className="text-[9px] text-slate-400">Shop</p><p className="text-xs">{user.shopName}</p></div><div><p className="text-[9px] text-slate-400">Branch</p><p className="text-xs">{user.branchName}</p></div></div></Card>
  <div className="grid gap-2 sm:grid-cols-3 lg:grid-cols-6">{USER_ROLES.map((role) => <div key={role.value} className={role.value === user.role ? "rounded-xl border border-indigo-500 bg-indigo-50 p-3 dark:bg-indigo-500/10" : "rounded-xl border border-slate-200 p-3 dark:border-slate-800"}><p className="text-xs font-semibold">{role.label}</p><p className="mt-1 text-[9px] text-slate-400">{role.description}</p></div>)}</div>
  <Card className="p-4"><PermissionsEditor user={user}/></Card></div>;
}
