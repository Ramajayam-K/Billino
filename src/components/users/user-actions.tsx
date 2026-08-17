"use client";

import Link from "next/link";
import { KeyRound, MoreVertical, Pencil, ShieldCheck, UserCheck, UserX } from "lucide-react";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/primitives";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { useBillnivo } from "@/providers/billnivo-provider";
import { sendUserPasswordResetAction, setUserStatusAction } from "@/services/users/mutations";
import type { ManagedUser, UserModulePermissions } from "@/types/user-management";

export function UserActions({ user, permissions }: { user: ManagedUser; permissions: UserModulePermissions }) {
  const { addToast } = useBillnivo(); const [open, setOpen] = useState(false); const [confirm, setConfirm] = useState(false); const [pending, startTransition] = useTransition();
  const runStatus = () => startTransition(async () => { const result = await setUserStatusAction(user.id, user.shopId, !user.isActive); if (result.ok) { addToast(result.message, "success"); setConfirm(false); location.reload(); } else addToast("Unable to update user", "error", result.message); });
  const reset = () => startTransition(async () => { const result = await sendUserPasswordResetAction(user.id, user.shopId); addToast(result.ok ? result.message : "Unable to reset password", result.ok ? "success" : "error", result.ok ? undefined : result.message); setOpen(false); });
  return <div className="relative"><button type="button" onClick={() => setOpen((v) => !v)} className="grid size-8 place-items-center rounded-md border border-slate-200 text-slate-500 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"><MoreVertical className="size-4"/></button>{open && <div className="absolute right-0 top-9 z-30 w-48 rounded-lg border border-slate-200 bg-white p-1 shadow-xl dark:border-slate-700 dark:bg-slate-900">
    <Link href={`/users/${user.id}`} className="flex items-center gap-2 rounded-md px-3 py-2 text-xs hover:bg-slate-100 dark:hover:bg-slate-800">View</Link>
    {permissions.canUpdate && <><Link href={`/users/${user.id}/edit`} className="flex items-center gap-2 rounded-md px-3 py-2 text-xs hover:bg-slate-100 dark:hover:bg-slate-800"><Pencil className="size-3.5"/>Edit</Link><Link href={`/users/${user.id}/permissions`} className="flex items-center gap-2 rounded-md px-3 py-2 text-xs hover:bg-slate-100 dark:hover:bg-slate-800"><ShieldCheck className="size-3.5"/>Manage Permissions</Link><button type="button" disabled={pending} onClick={reset} className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-xs hover:bg-slate-100 disabled:opacity-50 dark:hover:bg-slate-800"><KeyRound className="size-3.5"/>Reset Password</button></>}
    {permissions.canDelete && <button type="button" onClick={() => { setOpen(false); setConfirm(true); }} className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-xs text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10">{user.isActive ? <UserX className="size-3.5"/> : <UserCheck className="size-3.5"/>}{user.isActive ? "Deactivate" : "Activate"}</button>}
  </div>}
  <ConfirmDialog open={confirm} title={user.isActive ? "Deactivate User?" : "Activate User?"} description={user.isActive ? "This user will no longer be able to access Billnivo." : "This user will be able to access Billnivo again."} confirmLabel={user.isActive ? "Deactivate" : "Activate"} loading={pending} onClose={() => setConfirm(false)} onConfirm={runStatus}/></div>;
}

export function PasswordResetButton({ user }: { user: ManagedUser }) {
  const { addToast } = useBillnivo(); const [pending, startTransition] = useTransition();
  return <Button variant="secondary" loading={pending} onClick={() => startTransition(async () => { const result = await sendUserPasswordResetAction(user.id, user.shopId); addToast(result.ok ? result.message : "Unable to reset password", result.ok ? "success" : "error", result.ok ? undefined : result.message); })}><KeyRound className="size-4"/>Reset Password</Button>;
}
