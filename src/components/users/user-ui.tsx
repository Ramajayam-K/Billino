"use client";

import type { ReactNode } from "react";
import { cn, initials } from "@/lib/utils";
import type { ManagedUser, UserRole } from "@/types/user-management";

export function RoleBadge({ role }: { role: UserRole }) {
  const label = role === "inventory" ? "Inventory Staff" : role.charAt(0).toUpperCase() + role.slice(1);
  return <span className={cn("inline-flex rounded px-2 py-1 text-[10px] font-medium", role === "owner" || role === "admin" ? "bg-indigo-50 text-indigo-600 dark:bg-indigo-500/10 dark:text-indigo-300" : role === "manager" ? "bg-violet-50 text-violet-600 dark:bg-violet-500/10 dark:text-violet-300" : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300")}>{label}</span>;
}

export function UserAvatar({ user, size = "md" }: { user: Pick<ManagedUser, "fullName">; size?: "sm" | "md" | "lg" }) {
  return <div className={cn("grid shrink-0 place-items-center rounded-full bg-gradient-to-br from-indigo-100 to-violet-200 font-semibold text-indigo-700 dark:from-indigo-500/20 dark:to-violet-500/20 dark:text-indigo-200", size === "sm" ? "size-8 text-[10px]" : size === "lg" ? "size-20 text-xl" : "size-10 text-xs")}>{initials(user.fullName)}</div>;
}

export function UserEmpty({ canCreate }: { canCreate: boolean }) {
  return <div className="grid min-h-[340px] place-items-center rounded-xl border border-dashed border-slate-200 p-8 text-center dark:border-slate-700"><div><div className="mx-auto grid size-16 place-items-center rounded-2xl bg-indigo-50 text-3xl dark:bg-indigo-500/10">👥</div><h3 className="mt-4 text-sm font-semibold">No users found</h3><p className="mt-1 text-xs text-slate-400">Add employees and control their access to Billnivo.</p>{canCreate && <a href="/users/add" className="mt-4 inline-flex h-9 items-center rounded-md bg-gradient-to-r from-indigo-600 to-violet-600 px-4 text-xs font-medium text-white">+ Add User</a>}</div></div>;
}

export function StatCard({ title, value, note, icon }: { title: string; value: number; note: string; icon: ReactNode }) {
  return <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900/70"><div className="flex items-start justify-between"><div><p className="text-[10px] text-slate-500">{title}</p><p className="mt-1 text-xl font-semibold">{value}</p><p className="mt-1 text-[9px] text-slate-400">{note}</p></div><div className="grid size-9 place-items-center rounded-lg bg-indigo-50 text-indigo-600 dark:bg-indigo-500/10 dark:text-indigo-300">{icon}</div></div></div>;
}
