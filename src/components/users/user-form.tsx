"use client";

import { useCallback, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button, Field, Input, Select, Switch } from "@/components/ui/primitives";
import { PermissionMatrix } from "@/components/users/permission-matrix";
import { useBillnivo } from "@/providers/billnivo-provider";
import { permissionsForRole, USER_ROLES } from "@/validations/user-management";
import type { ActionResult, ManagedUser, UserBranchOption, UserFormInput, UserPermissionValue, UserRole, UserShopOption } from "@/types/user-management";

export function UserForm({ user, shops, branches, action }: { user?: ManagedUser; shops: UserShopOption[]; branches: UserBranchOption[]; action: (input: UserFormInput) => Promise<ActionResult<unknown>> }) {
  const router = useRouter();
  const { addToast } = useBillnivo();
  const [pending, startTransition] = useTransition();
  const [shopId, setShopId] = useState(user?.shopId ?? shops[0]?.id ?? "");
  const [role, setRole] = useState<UserRole>(user?.role ?? "cashier");
  const [permissions, setPermissions] = useState<UserPermissionValue[]>(() => user?.permissions ?? permissionsForRole(role));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState("");
  const [isActive, setIsActive] = useState(user?.isActive ?? true);
  const shopBranches = useMemo(() => branches.filter((b) => b.shopId === shopId), [branches, shopId]);
  const handlePermissionsChange = useCallback((next: UserPermissionValue[]) => setPermissions(next), []);

  const handleRoleChange = (next: UserRole) => {
    setRole(next);
    if (!user) setPermissions(permissionsForRole(next));
  };

  return <form action={(formData) => startTransition(async () => {
    setErrors({}); setMessage("");
    const input: UserFormInput = {
      fullName: String(formData.get("fullName") ?? ""), email: String(formData.get("email") ?? ""), mobile: String(formData.get("mobile") ?? ""),
      shopId: String(formData.get("shopId") ?? ""), branchId: String(formData.get("branchId") ?? "") || null,
      role: String(formData.get("role") ?? "cashier") as UserRole, isActive: formData.get("isActive") === "on",
      initialPassword: String(formData.get("initialPassword") ?? "") || undefined,
      permissions: !user ? permissions : undefined,
    };

    try {
      const result = await action(input);
      if (!result.ok) {
        setErrors(result.fieldErrors ?? {});
        setMessage(result.message || "Something went wrong. Please try again.");
        addToast("Unable to save user", "error", result.message);
        return;
      }
      addToast(result.message, "success");
      router.push(result.data && typeof result.data === "object" && "id" in result.data ? `/users/${String(result.data.id)}` : user ? `/users/${user.id}` : "/users");
      router.refresh();
    } catch {
      const fallback = "Something went wrong while saving the user. Please try again.";
      setMessage(fallback);
      addToast("Unable to save user", "error", fallback);
    }
  })} className="flex min-h-0 flex-1 flex-col">
    <div className="flex-1 space-y-5 overflow-y-auto p-5">
      {message && <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs leading-5 text-rose-700 shadow-sm dark:border-rose-900/70 dark:bg-rose-500/10 dark:text-rose-300">{message}</div>}

      <section><h3 className="mb-3 text-xs font-semibold">User Information</h3><div className="grid gap-3 sm:grid-cols-2">
        <Field label="Full Name" required error={errors.fullName}><Input name="fullName" defaultValue={user?.fullName ?? ""} placeholder="Ravi Kumar"/></Field>
        <Field label="Email" required error={errors.email}><Input name="email" type="email" defaultValue={user?.email ?? ""} placeholder="ravi@example.com"/></Field>
        <Field label="Mobile Number" error={errors.mobile}><Input name="mobile" defaultValue={user?.mobile ?? ""} placeholder="+91 98765 43210"/></Field>
        <Field label="Role" required error={errors.role}><Select name="role" value={role} onChange={(e) => handleRoleChange(e.target.value as UserRole)}>{USER_ROLES.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}</Select></Field>
      </div></section>

      <section><h3 className="mb-3 text-xs font-semibold">Shop & Branch Assignment</h3><div className="grid gap-3 sm:grid-cols-2">
        <Field label="Shop" required error={errors.shopId}><Select name="shopId" value={shopId} onChange={(e) => setShopId(e.target.value)}>{shops.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</Select></Field>
        <Field label="Branch" error={errors.branchId}><Select name="branchId" defaultValue={user?.branchId ?? ""}><option value="">All branches / unassigned</option>{shopBranches.map((b) => <option key={b.id} value={b.id}>{b.name}{b.isMain ? " (Main)" : ""}</option>)}</Select></Field>
      </div></section>

      {!user && <section><h3 className="mb-3 text-xs font-semibold">Authentication</h3><Field label="Initial Password" error={errors.initialPassword} hint="Optional. Leave blank to send a Supabase invitation email."><Input name="initialPassword" type="password" autoComplete="new-password" placeholder="Minimum 8 characters"/></Field><p className="mt-2 text-[10px] text-slate-400">User creation runs only on the trusted server. SUPABASE_SERVICE_ROLE_KEY must never use a NEXT_PUBLIC_ prefix.</p></section>}

      {!user && <section className="rounded-2xl border border-slate-200 bg-slate-50/60 p-4 dark:border-slate-800 dark:bg-slate-900/40"><div className="mb-3"><h3 className="text-xs font-semibold">Permissions</h3><p className="mt-1 text-[10px] text-slate-400">Choose module access and View/Create/Update/Delete actions now. You can change them later from Manage Permissions.</p></div><PermissionMatrix key={role} initial={permissions} role={role} showSave={false} onChange={handlePermissionsChange}/></section>}

      <section className="rounded-xl border border-slate-200 bg-white p-4 transition hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900/30 dark:hover:border-slate-700"><div className="flex items-center justify-between gap-3"><span><span className="block text-xs font-medium text-slate-800 dark:text-slate-100">Active Status</span><span className="text-[10px] text-slate-400">Inactive users cannot access Billnivo.</span></span><Switch name="isActive" checked={isActive} onCheckedChange={setIsActive} label="User active status" /></div></section>
    </div>
    <div className="flex justify-end gap-2 border-t border-slate-200 p-4 dark:border-slate-800"><Button type="button" variant="secondary" disabled={pending} onClick={() => router.back()}>Cancel</Button><Button type="submit" loading={pending}>{user ? "Save Changes" : "Create User"}</Button></div>
  </form>;
}
