"use client";

import { Crown, EllipsisVertical, Eye, Pencil, Power, Trash2, UserRoundCog } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { BranchConfirmDialog } from "@/components/branches/branch-status-dialog";
import { BranchStatusBadge, BranchTypeBadge } from "@/components/branches/branch-ui";
import { FloatingActionMenu, floatingMenuDangerClass, floatingMenuItemClass } from "@/components/ui/floating-action-menu";
import { deleteBranchAction } from "@/services/branches/mutations";
import { useBillnivo } from "@/providers/billnivo-provider";
import { useConfirm } from "@/components/ui/confirm-provider";
import type { BranchRecord } from "@/types/branch";

export function BranchTable({ rows, permissionsByShop }: { rows: BranchRecord[]; permissionsByShop: Record<string, { canUpdate: boolean; canDelete: boolean }> }) {
  const router = useRouter();
  const { addToast } = useBillnivo();
  const confirm = useConfirm();
  const [menu, setMenu] = useState<string | null>(null);
  const [dialog, setDialog] = useState<{ id: string; mode: "activate" | "deactivate" | "main" } | null>(null);
  const [pending, startTransition] = useTransition();

  const remove = (branch: BranchRecord) => {
    void confirm({ title: "Delete Branch?", description: `Delete ${branch.name}? This cannot be undone.`, confirmLabel: "Delete", tone: "danger" }).then((accepted) => {
      if (!accepted) return;
      startTransition(async () => {
        const result = await deleteBranchAction(branch.id);
        addToast(result.message, result.ok ? "success" : "error");
        if (result.ok) router.refresh();
        setMenu(null);
      });
    });
  };

  if (!rows.length) return <div className="grid min-h-[310px] place-items-center p-8 text-center"><div><div className="mx-auto grid size-16 place-items-center rounded-2xl bg-indigo-50 text-indigo-600 dark:bg-indigo-500/10"><Crown className="size-7" /></div><h3 className="mt-4 text-sm font-semibold">No branches found</h3><p className="mt-1 text-[10px] text-slate-400">Add your first branch to start managing business locations.</p><Link href="/branches/add" className="mt-4 inline-flex h-9 items-center rounded-md bg-gradient-to-r from-indigo-600 to-violet-600 px-4 text-[10px] font-semibold text-white">+ Add Branch</Link></div></div>;

  const actions = (branch: BranchRecord) => {
    const permission = permissionsByShop[branch.shopId] ?? { canUpdate: false, canDelete: false };
    return <FloatingActionMenu open={menu === branch.id} onOpenChange={(open) => setMenu(open ? branch.id : null)} width={184} trigger={<button type="button" onClick={() => setMenu(menu === branch.id ? null : branch.id)} className="grid size-8 place-items-center rounded border border-slate-200 dark:border-slate-700" aria-label={`Actions for ${branch.name}`}><EllipsisVertical className="size-3.5" /></button>}>
      <Link href={`/branches/${branch.id}`} onClick={() => setMenu(null)} className={floatingMenuItemClass}><Eye className="size-3.5" />View</Link>
      {permission.canUpdate && <Link href={`/branches/${branch.id}/edit`} onClick={() => setMenu(null)} className={floatingMenuItemClass}><Pencil className="size-3.5" />Edit</Link>}
      <Link href={`/settings/shop-users?branchId=${branch.id}`} onClick={() => setMenu(null)} className={floatingMenuItemClass}><UserRoundCog className="size-3.5" />Manage Users</Link>
      {permission.canUpdate && !branch.isMain && <button onClick={() => { setDialog({ id: branch.id, mode: "main" }); setMenu(null); }} className={floatingMenuItemClass}><Crown className="size-3.5" />Set as Main</button>}
      {(permission.canUpdate || permission.canDelete) && !branch.isMain && <button onClick={() => { setDialog({ id: branch.id, mode: branch.isActive ? "deactivate" : "activate" }); setMenu(null); }} className={floatingMenuItemClass}><Power className="size-3.5" />{branch.isActive ? "Deactivate" : "Activate"}</button>}
      {permission.canDelete && !branch.isMain && <button disabled={pending} onClick={() => remove(branch)} className={floatingMenuDangerClass}><Trash2 className="size-3.5" />Delete</button>}
    </FloatingActionMenu>;
  };

  return <><div className="hidden overflow-x-auto md:block"><table className="w-full min-w-[980px] text-left"><thead className="border-y border-slate-200 bg-slate-50 text-[9px] uppercase tracking-wide text-slate-400 dark:border-slate-800 dark:bg-[#0d2130]"><tr><th className="px-4 py-3">Branch</th><th>Code</th><th>Shop</th><th>Contact</th><th>Location</th><th>Branch Type</th><th>Status</th><th className="pr-4 text-right">Actions</th></tr></thead><tbody>{rows.map((branch) => <tr key={branch.id} className="border-b border-slate-100 text-[10px] last:border-0 dark:border-slate-800"><td className="px-4 py-3"><Link href={`/branches/${branch.id}`} className="font-semibold text-slate-700 hover:text-indigo-600 dark:text-slate-200">{branch.name}</Link></td><td>{branch.code || "—"}</td><td>{branch.shopName}</td><td>{branch.mobile || "—"}</td><td>{[branch.city, branch.state].filter(Boolean).join(", ") || "—"}</td><td><BranchTypeBadge main={branch.isMain} /></td><td><BranchStatusBadge active={branch.isActive} /></td><td className="pr-4 text-right">{actions(branch)}</td></tr>)}</tbody></table></div>
  <div className="space-y-2 p-3 md:hidden">{rows.map((branch) => <div key={branch.id} className="rounded-lg border border-slate-200 p-3 dark:border-slate-700"><div className="flex items-start justify-between gap-3"><Link href={`/branches/${branch.id}`} className="min-w-0"><p className="truncate text-[11px] font-semibold">{branch.name}</p><p className="mt-1 text-[9px] text-slate-400">{branch.code || "No code"} • {branch.shopName}</p></Link><div className="flex items-center gap-2"><BranchStatusBadge active={branch.isActive} />{actions(branch)}</div></div><p className="mt-2 text-[9px] text-slate-500">{[branch.city, branch.state].filter(Boolean).join(", ") || "No location"}</p></div>)}</div>{dialog && <BranchConfirmDialog branchId={dialog.id} mode={dialog.mode} onClose={() => setDialog(null)} />}</>;
}
