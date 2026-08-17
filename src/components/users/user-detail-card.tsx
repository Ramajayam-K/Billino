"use client";

import Link from "next/link";
import {
  ArrowLeft,
  Building2,
  KeyRound,
  Mail,
  Pencil,
  Phone,
  ShieldCheck,
  UserRound,
} from "lucide-react";
import {
  Button,
  Card,
  StatusBadge,
} from "@/components/ui/primitives";
import { BillnivoUser } from "@/types";
import { initials } from "@/lib/utils";
import { useBillnivo } from "@/providers/billnivo-provider";
import { useState } from "react";

export function UserDetailCard({
  user,
}: {
  user: BillnivoUser;
}) {
  const {
    resetPassword,
    toggleUserStatus,
    addToast,
  } = useBillnivo();

  const [busy, setBusy] = useState(false);

  const reset = async () => {
    try {
      setBusy(true);
      await resetPassword(user.id);
    } catch {
      addToast(
        "Unable to reset password.",
        "error"
      );
    } finally {
      setBusy(false);
    }
  };

  const toggle = async () => {
    try {
      setBusy(true);
      await toggleUserStatus(user.id);
    } catch {
      addToast(
        "Unable to update user status.",
        "error"
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto w-full max-w-5xl p-4 md:p-6">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link
            href="/"
            className="mb-3 inline-flex items-center gap-1.5 text-xs text-slate-500 hover:text-indigo-600"
          >
            <ArrowLeft className="size-3.5" />
            Back to Users &amp; Staff
          </Link>

          <h1 className="text-2xl font-semibold">
            User Details
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            View account, access and permission details.
          </p>
        </div>

        <div className="flex gap-2">
          <Link href={`/users/${user.id}/edit`}>
            <Button variant="secondary">
              <Pencil className="size-4" />
              Edit User
            </Button>
          </Link>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1fr_340px]">
        <Card className="p-5">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-start">
            <div className="grid size-16 place-items-center rounded-full bg-gradient-to-br from-indigo-100 to-violet-200 text-xl font-bold text-indigo-700 dark:from-indigo-500/20 dark:to-violet-500/20 dark:text-indigo-300">
              {initials(user.fullName)}
            </div>

            <div className="flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-xl font-semibold">
                  {user.fullName}
                </h2>
                <StatusBadge status={user.status} />
              </div>

              <p className="mt-1 text-sm text-slate-500">
                {user.role}
              </p>

              <div className="mt-6 grid gap-4 sm:grid-cols-2">
                <Info
                  icon={Mail}
                  label="Email"
                  value={user.email}
                />
                <Info
                  icon={Phone}
                  label="Mobile"
                  value={user.mobile}
                />
                <Info
                  icon={Building2}
                  label="Branch"
                  value={user.branch}
                />
                <Info
                  icon={UserRound}
                  label="Last Login"
                  value={user.lastLogin}
                />
                <Info
                  icon={KeyRound}
                  label="Access Type"
                  value={
                    user.accessType === "password"
                      ? "Password"
                      : "Email invitation"
                  }
                />
                <Info
                  icon={ShieldCheck}
                  label="Role"
                  value={user.role}
                />
              </div>
            </div>
          </div>
        </Card>

        <Card className="p-5">
          <h2 className="font-semibold">
            Account Actions
          </h2>

          <div className="mt-4 space-y-2">
            <Button
              variant="secondary"
              className="w-full justify-start"
              loading={busy}
              onClick={reset}
            >
              <KeyRound className="size-4" />
              Reset / Change Password
            </Button>

            <Button
              variant="secondary"
              className="w-full justify-start"
              disabled={busy || user.role === "Owner"}
              onClick={toggle}
            >
              <UserRound className="size-4" />
              {user.status === "Active"
                ? "Deactivate User"
                : "Activate User"}
            </Button>
          </div>
        </Card>

        <Card className="p-5 lg:col-span-2">
          <h2 className="font-semibold">
            Permissions
          </h2>
          <p className="mt-1 text-xs text-slate-400">
            Effective permissions assigned to this user.
          </p>

          <div className="mt-4 grid gap-2 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5">
            {user.permissions.map((permission) => (
              <div
                key={permission.key}
                className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2.5 dark:border-slate-700"
              >
                <span className="text-xs">
                  {permission.key}
                </span>
                <span
                  className={
                    permission.enabled
                      ? "text-xs font-medium text-emerald-500"
                      : "text-xs text-slate-400"
                  }
                >
                  {permission.enabled
                    ? "Allowed"
                    : "Denied"}
                </span>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}

function Info({
  icon: Icon,
  label,
  value,
}: {
  icon: typeof Mail;
  label: string;
  value: string;
}) {
  return (
    <div className="flex items-start gap-2.5">
      <div className="mt-0.5 grid size-8 place-items-center rounded-lg bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-300">
        <Icon className="size-4" />
      </div>

      <div>
        <p className="text-[10px] uppercase tracking-wide text-slate-400">
          {label}
        </p>
        <p className="mt-0.5 text-sm font-medium text-slate-700 dark:text-slate-200">
          {value}
        </p>
      </div>
    </div>
  );
}