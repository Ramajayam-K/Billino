"use client";

import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ChevronLeft, ChevronRight, Eye, Filter, MoreVertical, Pencil, Plus, Search, ShieldCheck, Trash2, UserRoundCheck, Users, WalletCards } from "lucide-react";
import { Button, Card, Select } from "@/components/ui/primitives";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { UserDrawer, type UserDrawerMode } from "@/components/shop-users/user-drawer";
import { archiveStaffAction, setStaffStatusAction } from "@/services/shop-users/mutations";
import { ROLE_OPTIONS } from "@/validations/shop-users";
import { useBillnivo } from "@/providers/billnivo-provider";
import type { BranchOption, ShopRole, StaffListResult, StaffStats, StaffUser } from "@/types/shop-users";

const roleLabel = (role: ShopRole) => ROLE_OPTIONS.find((item) => item.value === role)?.label ?? role;

export function UsersPanel({ list, stats, branches, canManage, currentUserId }: { list: StaffListResult; stats: StaffStats; branches: BranchOption[]; canManage: boolean; currentUserId: string }) {
  const router = useRouter();
  const params = useSearchParams();
  const { addToast } = useBillnivo();
  const [search, setSearch] = useState(params.get("q") ?? "");
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerMode, setDrawerMode] = useState<UserDrawerMode>("add");
  const [selected, setSelected] = useState<StaffUser | null>(null);
  const [menuId, setMenuId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<StaffUser | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const push = (updates: Record<string, string | null>) => {
    const next = new URLSearchParams(params.toString());
    Object.entries(updates).forEach(([key, value]) => value ? next.set(key, value) : next.delete(key));
    if (!("page" in updates)) next.set("page", "1");
    router.push(`/settings/shop-users?${next.toString()}`);
  };

  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (search !== (params.get("q") ?? "")) push({ q: search || null });
    }, 350);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search]);

  const openDrawer = (mode: UserDrawerMode, user: StaffUser | null = null) => {
    setDrawerMode(mode);
    setSelected(user);
    setDrawerOpen(true);
    setMenuId(null);
  };

  const toggle = async (user: StaffUser) => {
    setBusyId(user.id);
    const result = await setStaffStatusAction(user.id, user.status !== "active");
    setBusyId(null);
    addToast(result.message, result.ok ? "success" : "error");
    if (result.ok) router.refresh();
  };

  const remove = async () => {
    if (!deleteTarget) return;
    setBusyId(deleteTarget.id);
    const result = await archiveStaffAction(deleteTarget.id);
    setBusyId(null);
    addToast(result.message, result.ok ? "success" : "error");
    if (result.ok) {
      setDeleteTarget(null);
      router.refresh();
    }
  };

  const cards = [
    { label: "Total Users", value: stats.totalUsers, caption: "All time", icon: Users, tone: "text-violet-600 bg-violet-50 dark:bg-violet-500/10" },
    { label: "Active Users", value: stats.activeUsers, caption: "Currently active", icon: UserRoundCheck, tone: "text-emerald-600 bg-emerald-50 dark:bg-emerald-500/10" },
    { label: "Cashiers", value: stats.cashiers, caption: "Can access POS", icon: WalletCards, tone: "text-sky-600 bg-sky-50 dark:bg-sky-500/10" },
    { label: "Managers", value: stats.managers, caption: "Have full access", icon: ShieldCheck, tone: "text-orange-600 bg-orange-50 dark:bg-orange-500/10" },
  ];

  return (
    <section className="min-w-0 bg-white dark:bg-[#081722]">
      <div className="p-4 md:p-5">
        <div className="mb-5 flex items-start justify-between gap-4">
          <div>
            <div className="mb-2 flex items-center gap-2 text-[10px] text-slate-400"><span>Settings</span><span>›</span><span>Shop &amp; Users</span><span>›</span><span className="text-slate-600 dark:text-slate-300">Users &amp; Staff</span></div>
            <h1 className="text-xl font-semibold tracking-tight">Users &amp; Staff</h1>
            <p className="mt-1 text-[11px] text-slate-400">Manage users, roles and permissions across your business.</p>
          </div>
          {canManage && <Button size="sm" onClick={() => openDrawer("add")}><Plus className="size-3.5" />Add User</Button>}
        </div>

        <div className="mb-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {cards.map((item) => <Card key={item.label} className="p-4"><div className="flex items-center gap-3"><div className={`grid size-9 place-items-center rounded-full ${item.tone}`}><item.icon className="size-4" /></div><div><p className="text-[10px] text-slate-500">{item.label}</p><p className="mt-0.5 text-xl font-semibold">{item.value}</p><p className="text-[9px] text-slate-400">{item.caption}</p></div></div></Card>)}
        </div>

        <Card className="overflow-visible">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 p-3 dark:border-slate-800">
            <div className="flex flex-1 flex-wrap gap-2">
              <label className="relative min-w-[190px] flex-1"><Search className="absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-slate-400" /><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search users..." className="h-8 w-full rounded-md border border-slate-200 bg-transparent pl-8 pr-3 text-[11px] outline-none focus:border-indigo-500 dark:border-slate-700" /></label>
              <Select className="h-8 w-[135px] text-[11px]" value={params.get("role") ?? "all"} onChange={(e) => push({ role: e.target.value === "all" ? null : e.target.value })}><option value="all">All roles</option>{ROLE_OPTIONS.map((role) => <option key={role.value} value={role.value}>{role.label}</option>)}</Select>
              <Select className="h-8 w-[120px] text-[11px]" value={params.get("status") ?? "all"} onChange={(e) => push({ status: e.target.value === "all" ? null : e.target.value })}><option value="all">All status</option><option value="active">Active</option><option value="inactive">Inactive</option></Select>
            </div>
            <Button variant="secondary" size="sm" onClick={() => push({ q: null, role: null, status: null, page: "1" })}><Filter className="size-3.5" />Clear</Button>
          </div>

          {list.rows.length === 0 ? (
            <div className="grid min-h-[300px] place-items-center p-8 text-center"><div><div className="mx-auto grid size-14 place-items-center rounded-full bg-slate-100 text-slate-400 dark:bg-slate-800"><Users className="size-6" /></div><h3 className="mt-4 text-sm font-semibold">No users found</h3><p className="mt-1 text-xs text-slate-400">Change the search filters or add your first staff member.</p>{canManage && <Button className="mt-4" size="sm" onClick={() => openDrawer("add")}><Plus className="size-3.5" />Add User</Button>}</div></div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] text-left text-[10px]">
                <thead className="border-b border-slate-200 bg-slate-50 text-slate-500 dark:border-slate-800 dark:bg-slate-950/30"><tr><th className="px-3 py-2 font-medium">Employee</th><th className="px-3 py-2 font-medium">Email / Mobile</th><th className="px-3 py-2 font-medium">Role</th><th className="px-3 py-2 font-medium">Branch</th><th className="px-3 py-2 font-medium">Status</th><th className="px-3 py-2 font-medium">Last Login</th><th className="px-3 py-2 text-right font-medium">Actions</th></tr></thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {list.rows.map((user) => (
                    <tr key={user.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="px-3 py-2"><div className="flex items-center gap-2"><div className="grid size-7 place-items-center rounded-full bg-indigo-50 font-semibold text-indigo-600 dark:bg-indigo-500/10">{user.fullName.split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase()}</div><div><p className="font-medium text-slate-700 dark:text-slate-200">{user.fullName}</p><p className="text-[9px] text-slate-400">{user.mobile}</p></div></div></td>
                      <td className="px-3 py-2 text-slate-500"><p>{user.email}</p><p>{user.mobile}</p></td>
                      <td className="px-3 py-2"><span className="rounded bg-indigo-50 px-2 py-1 text-[9px] font-medium text-indigo-600 dark:bg-indigo-500/10 dark:text-indigo-300">{roleLabel(user.role)}</span></td>
                      <td className="px-3 py-2 text-slate-500">{user.branchName}</td>
                      <td className="px-3 py-2"><span className={`rounded px-2 py-1 text-[9px] font-medium ${user.status === "active" ? "bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-400" : "bg-rose-50 text-rose-600 dark:bg-rose-500/10 dark:text-rose-400"}`}>{user.status === "active" ? "Active" : "Inactive"}</span></td>
                      <td className="px-3 py-2 text-slate-500">{user.lastLoginAt ? new Date(user.lastLoginAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" }) : "Never"}</td>
                      <td className="relative px-3 py-2 text-right"><button type="button" disabled={busyId === user.id} onClick={() => setMenuId(menuId === user.id ? null : user.id)} className="rounded border border-slate-200 p-1.5 text-slate-500 dark:border-slate-700"><MoreVertical className="size-3.5" /></button>{menuId === user.id && <div className="absolute right-3 top-9 z-30 w-40 rounded-lg border border-slate-200 bg-white p-1 shadow-xl dark:border-slate-700 dark:bg-slate-900"><button className="flex w-full items-center gap-2 rounded px-2 py-2 text-left hover:bg-slate-100 dark:hover:bg-slate-800" onClick={() => openDrawer("view", user)}><Eye className="size-3.5" />View User</button>{canManage && <><button className="flex w-full items-center gap-2 rounded px-2 py-2 text-left hover:bg-slate-100 dark:hover:bg-slate-800" onClick={() => openDrawer("edit", user)}><Pencil className="size-3.5" />Edit User</button><button className="flex w-full items-center gap-2 rounded px-2 py-2 text-left hover:bg-slate-100 dark:hover:bg-slate-800" disabled={user.role === "owner"} onClick={() => toggle(user)}>{user.status === "active" ? "Deactivate" : "Activate"}</button><button className="flex w-full items-center gap-2 rounded px-2 py-2 text-left text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10" disabled={user.role === "owner"} onClick={() => { setDeleteTarget(user); setMenuId(null); }}><Trash2 className="size-3.5" />Delete User</button></>}</div>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div className="flex items-center justify-between border-t border-slate-200 px-3 py-2 text-[10px] text-slate-400 dark:border-slate-800"><span>Showing {list.total === 0 ? 0 : (list.page - 1) * list.pageSize + 1} to {Math.min(list.page * list.pageSize, list.total)} of {list.total} users</span><div className="flex items-center gap-1"><button disabled={list.page <= 1} onClick={() => push({ page: String(Math.max(1, list.page - 1)) })} className="grid size-7 place-items-center rounded border border-slate-200 disabled:opacity-40 dark:border-slate-700"><ChevronLeft className="size-3.5" /></button><span className="grid size-7 place-items-center rounded bg-indigo-600 text-white">{list.page}</span><span>/ {list.totalPages}</span><button disabled={list.page >= list.totalPages} onClick={() => push({ page: String(Math.min(list.totalPages, list.page + 1)) })} className="grid size-7 place-items-center rounded border border-slate-200 disabled:opacity-40 dark:border-slate-700"><ChevronRight className="size-3.5" /></button></div></div>
        </Card>
      </div>

      <UserDrawer open={drawerOpen} mode={drawerMode} user={selected} branches={branches} currentUserId={currentUserId} onClose={() => setDrawerOpen(false)} onSaved={() => router.refresh()} />
      <ConfirmDialog open={Boolean(deleteTarget)} title="Delete this user?" description={deleteTarget ? `You are about to remove ${deleteTarget.fullName} from this shop. Their historical transactions will be preserved.` : ""} confirmLabel="Delete User" loading={Boolean(deleteTarget && busyId === deleteTarget.id)} onClose={() => setDeleteTarget(null)} onConfirm={remove} />
    </section>
  );
}
