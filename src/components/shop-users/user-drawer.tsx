"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import { Eye, KeyRound, Mail, UserRound, X } from "lucide-react";
import { Button, Field, Input, Select } from "@/components/ui/primitives";
import { PermissionGrid } from "@/components/shop-users/permission-grid";
import {
  createStaffAction,
  sendPasswordResetAction,
  updateStaffAction,
  changeMyPasswordAction,
} from "@/services/shop-users/mutations";
import {
  permissionsForRole,
  ROLE_OPTIONS,
} from "@/validations/shop-users";
import { useBillnivo } from "@/providers/billnivo-provider";
import type {
  AccessType,
  BranchOption,
  ShopRole,
  StaffFormInput,
  StaffUser,
  UserStatus,
} from "@/types/shop-users";

export type UserDrawerMode = "add" | "view" | "edit";

function emptyForm(branches: BranchOption[]): StaffFormInput {
  return {
    fullName: "",
    mobile: "",
    email: "",
    role: "cashier",
    branchId: branches[0]?.id ?? null,
    status: "active",
    accessType: "password",
    password: "",
    permissions: permissionsForRole("cashier"),
  };
}

function fromUser(user: StaffUser): StaffFormInput {
  return {
    id: user.id,
    fullName: user.fullName,
    mobile: user.mobile,
    email: user.email,
    role: user.role,
    branchId: user.branchId,
    status: user.status,
    accessType: user.accessType,
    permissions: user.permissions,
  };
}

export function UserDrawer({
  open,
  mode,
  user,
  branches,
  currentUserId,
  onClose,
  onSaved,
}: {
  open: boolean;
  mode: UserDrawerMode;
  user: StaffUser | null;
  branches: BranchOption[];
  currentUserId: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { addToast } = useBillnivo();
  const [values, setValues] = useState<StaffFormInput>(() => emptyForm(branches));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [newPassword, setNewPassword] = useState("");
  const isView = mode === "view";
  const title = mode === "add" ? "Add User" : mode === "edit" ? "Edit User" : "User Details";

  useEffect(() => {
    if (!open) return;
    setValues(user ? fromUser(user) : emptyForm(branches));
    setErrors({});
    setNewPassword("");
  }, [open, user, branches]);

  const branchName = useMemo(
    () => branches.find((branch) => branch.id === values.branchId)?.name ?? "Not assigned",
    [branches, values.branchId],
  );

  if (!open) return null;

  const setField = <K extends keyof StaffFormInput>(key: K, value: StaffFormInput[K]) => {
    setValues((current) => ({ ...current, [key]: value }));
    setErrors((current) => ({ ...current, [key]: "" }));
  };

  const setRole = (role: ShopRole) => {
    setValues((current) => ({ ...current, role, permissions: permissionsForRole(role) }));
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (isView) return;
    setBusy(true);
    setErrors({});
    const result = mode === "add"
      ? await createStaffAction(values)
      : await updateStaffAction({ ...values, id: user!.id, userId: user!.userId });
    setBusy(false);
    if (!result.ok) {
      setErrors(result.fieldErrors ?? {});
      addToast(result.message, "error");
      return;
    }
    addToast(result.message, "success");
    onSaved();
    onClose();
  };

  const resetPassword = async () => {
    if (!user) return;
    setBusy(true);
    const result = await sendPasswordResetAction(user.email);
    setBusy(false);
    addToast(result.message, result.ok ? "success" : "error");
  };

  const changePassword = async () => {
    if (!user || user.userId !== currentUserId) return;
    setBusy(true);
    const result = await changeMyPasswordAction(newPassword);
    setBusy(false);
    addToast(result.message, result.ok ? "success" : "error");
    if (result.ok) setNewPassword("");
  };

  return (
    <>
      <button type="button" aria-label="Close user panel" className="fixed inset-0 z-[70] bg-slate-950/35 backdrop-blur-[1px]" onClick={onClose} />
      <aside className="fixed inset-y-0 right-0 z-[80] w-full max-w-[420px] overflow-y-auto border-l border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-[#0b1d2a]">
        <form onSubmit={submit} className="flex min-h-full flex-col">
          <div className="flex items-start justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800">
            <div>
              <h2 className="text-base font-semibold">{title}</h2>
              <p className="mt-1 text-[10px] text-slate-400">{mode === "add" ? "Create a new user and set permissions." : isView ? "View staff account, branch and permissions." : "Update account, branch, role and permissions."}</p>
            </div>
            <button type="button" onClick={onClose} className="text-slate-400 hover:text-slate-700 dark:hover:text-white"><X className="size-4" /></button>
          </div>

          <fieldset disabled={busy || isView} className="flex-1 space-y-5 p-5 disabled:opacity-80">
            {isView && user && (
              <div className="flex items-center gap-3 rounded-xl border border-slate-200 p-3 dark:border-slate-700">
                <div className="grid size-10 place-items-center rounded-full bg-indigo-50 text-indigo-600 dark:bg-indigo-500/10 dark:text-indigo-300"><UserRound className="size-5" /></div>
                <div className="min-w-0"><p className="truncate text-sm font-semibold">{user.fullName}</p><p className="truncate text-[10px] text-slate-400">{user.email} · {branchName}</p></div>
              </div>
            )}

            <section>
              <h3 className="mb-3 text-[11px] font-semibold text-slate-700 dark:text-slate-200">User Details</h3>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Full Name" required error={errors.fullName} className="sm:col-span-2"><Input value={values.fullName} onChange={(e) => setField("fullName", e.target.value)} /></Field>
                <Field label="Mobile" required error={errors.mobile}><Input value={values.mobile} onChange={(e) => setField("mobile", e.target.value)} /></Field>
                <Field label="Email" required error={errors.email}><Input type="email" value={values.email} onChange={(e) => setField("email", e.target.value)} /></Field>
                <Field label="Role" required error={errors.role}><Select value={values.role} onChange={(e) => setRole(e.target.value as ShopRole)}>{ROLE_OPTIONS.map((role) => <option key={role.value} value={role.value}>{role.label}</option>)}</Select></Field>
                <Field label="Branch" required error={errors.branchId}><Select value={values.branchId ?? ""} onChange={(e) => setField("branchId", e.target.value || null)}><option value="">Select branch</option>{branches.map((branch) => <option key={branch.id} value={branch.id}>{branch.name}{branch.isMain ? " (Main)" : ""}</option>)}</Select></Field>
              </div>
            </section>

            {mode === "add" && (
              <section>
                <h3 className="mb-3 text-[11px] font-semibold text-slate-700 dark:text-slate-200">Access Type</h3>
                <div className="grid gap-2 sm:grid-cols-2">
                  {(["password", "invitation"] as AccessType[]).map((type) => (
                    <button key={type} type="button" onClick={() => setField("accessType", type)} className={`rounded-lg border p-3 text-left ${values.accessType === type ? "border-indigo-500 bg-indigo-50/60 dark:bg-indigo-500/10" : "border-slate-200 dark:border-slate-700"}`}>
                      <div className="flex items-center gap-2 text-[11px] font-medium">{type === "password" ? <KeyRound className="size-4" /> : <Mail className="size-4" />}{type === "password" ? "Set Password" : "Send Invitation"}</div>
                      <p className="mt-1 text-[9px] leading-4 text-slate-400">{type === "password" ? "Create the Auth account with an initial password." : "Supabase sends an invitation email."}</p>
                    </button>
                  ))}
                </div>
                {values.accessType === "password" && <Field label="Initial Password" required error={errors.password} className="mt-3"><Input type="password" value={values.password ?? ""} onChange={(e) => setField("password", e.target.value)} autoComplete="new-password" /></Field>}
              </section>
            )}

            <Field label="Status"><Select value={values.status} onChange={(e) => setField("status", e.target.value as UserStatus)}><option value="active">Active</option><option value="inactive">Inactive</option></Select></Field>
            <PermissionGrid value={values.permissions} onChange={(permissions) => setField("permissions", permissions)} disabled={isView} />

            {isView && user && (
              <section className="rounded-xl border border-slate-200 p-3 dark:border-slate-700">
                <p className="text-[10px] uppercase tracking-wide text-slate-400">Last Login</p>
                <p className="mt-1 text-xs font-medium">{user.lastLoginAt ? new Date(user.lastLoginAt).toLocaleString("en-IN") : "Never"}</p>
              </section>
            )}

            {isView && user?.userId === currentUserId && (
              <section className="rounded-xl border border-slate-200 p-3 dark:border-slate-700">
                <h3 className="text-[11px] font-semibold">Change My Password</h3>
                <div className="mt-2 flex gap-2"><Input type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} placeholder="New password (8+ characters)" /><Button type="button" size="sm" loading={busy} onClick={changePassword}>Change</Button></div>
              </section>
            )}
          </fieldset>

          <div className="flex gap-2 border-t border-slate-200 p-4 dark:border-slate-800">
            {isView && user ? (
              <><Button type="button" variant="secondary" className="flex-1" onClick={onClose}>Close</Button><Button type="button" variant="secondary" className="flex-1" loading={busy} onClick={resetPassword}><KeyRound className="size-3.5" />Reset Password</Button></>
            ) : (
              <><Button type="button" variant="secondary" className="flex-1" onClick={onClose}>Cancel</Button><Button type="submit" className="flex-1" loading={busy}>{mode === "add" ? "Create User" : "Update User"}</Button></>
            )}
          </div>
        </form>
      </aside>
    </>
  );
}
