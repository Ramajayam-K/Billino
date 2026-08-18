"use client";

import { Crown, Pencil, Power, UserRoundCog } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { BranchConfirmDialog } from "@/components/branches/branch-status-dialog";
import type { BranchRecord } from "@/types/branch";

export function BranchDetailActions({ branch, canUpdate, canDelete }: { branch: BranchRecord; canUpdate: boolean; canDelete: boolean }) {
  const [mode, setMode] = useState<"main" | "activate" | "deactivate" | null>(null);

  return <>
    <div className="flex flex-wrap gap-2">
      {canUpdate && <Link href={`/branches/${branch.id}/edit`} className="inline-flex h-9 items-center gap-2 rounded-md bg-gradient-to-r from-indigo-600 to-violet-600 px-4 text-[10px] font-semibold text-white"><Pencil className="size-3"/>Edit Branch</Link>}
      <Link href={`/settings/shop-users?branchId=${branch.id}`} className="inline-flex h-9 items-center gap-2 rounded-md border border-slate-200 px-4 text-[10px] font-medium dark:border-slate-700"><UserRoundCog className="size-3"/>Manage Users</Link>
      {canUpdate && !branch.isMain && <button type="button" onClick={() => setMode("main")} className="inline-flex h-9 items-center gap-2 rounded-md border border-slate-200 px-4 text-[10px] font-medium dark:border-slate-700"><Crown className="size-3"/>Set as Main Branch</button>}
      {(canUpdate || canDelete) && !branch.isMain && <button type="button" onClick={() => setMode(branch.isActive ? "deactivate" : "activate")} className="inline-flex h-9 items-center gap-2 rounded-md border border-rose-200 px-4 text-[10px] font-medium text-rose-600 dark:border-rose-900 dark:text-rose-400"><Power className="size-3"/>{branch.isActive ? "Deactivate" : "Activate"}</button>}
    </div>
    {mode && <BranchConfirmDialog branchId={branch.id} mode={mode} onClose={() => setMode(null)} />}
  </>;
}
