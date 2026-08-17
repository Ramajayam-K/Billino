import Link from "next/link";
import { UserActions } from "@/components/users/user-actions";
import { RoleBadge, UserAvatar, UserEmpty } from "@/components/users/user-ui";
import { UserPagination } from "@/components/users/user-pagination";
import type { UserListResult, UserModulePermissions } from "@/types/user-management";

function when(value: string | null) { if (!value) return "Never"; return new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value)); }

export function UserTable({ result, permissions }: { result: UserListResult; permissions: UserModulePermissions }) {
  if (!result.rows.length) return <UserEmpty canCreate={permissions.canCreate}/>;
  return <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900/70"><div className="overflow-x-auto"><table className="min-w-[980px] w-full text-left text-[10px]"><thead className="bg-slate-50 text-slate-500 dark:bg-slate-900"><tr>{["User","Contact","Shop","Branch","Role","Status","Last Login","Actions"].map((h) => <th key={h} className="px-4 py-3 font-medium">{h}</th>)}</tr></thead><tbody>{result.rows.map((user) => <tr key={user.id} className="border-t border-slate-100 dark:border-slate-800"><td className="px-4 py-3"><Link href={`/users/${user.id}`} className="flex items-center gap-2"><UserAvatar user={user} size="sm"/><span className="font-medium text-slate-800 dark:text-slate-100">{user.fullName}</span></Link></td><td className="px-4 py-3"><div>{user.email}</div><div className="text-slate-400">{user.mobile || "—"}</div></td><td className="px-4 py-3">{user.shopName}</td><td className="px-4 py-3">{user.branchName}</td><td className="px-4 py-3"><RoleBadge role={user.role}/></td><td className="px-4 py-3"><span className={user.isActive ? "rounded bg-emerald-50 px-2 py-1 text-emerald-600 dark:bg-emerald-500/10" : "rounded bg-rose-50 px-2 py-1 text-rose-600 dark:bg-rose-500/10"}>{user.isActive ? "Active" : "Inactive"}</span></td><td className="px-4 py-3 text-slate-500">{when(user.lastLoginAt)}</td><td className="px-4 py-3"><UserActions user={user} permissions={permissions}/></td></tr>)}</tbody></table></div><UserPagination page={result.page} totalPages={result.totalPages} total={result.total} pageSize={result.pageSize}/></div>;
}
