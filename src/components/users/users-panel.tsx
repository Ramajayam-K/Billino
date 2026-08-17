"use client";

import Link from "next/link";
import {
  ChevronLeft,
  ChevronRight,
  Download,
  Filter,
  MoreVertical,
  PackageOpen,
  Plus,
  Search,
  ShieldCheck,
  UserRoundCheck,
  Users,
  WalletCards,
  X,
} from "lucide-react";
import {
  useMemo,
  useState,
} from "react";
import {
  Button,
  Card,
  Select,
  Skeleton,
  StatusBadge,
} from "@/components/ui/primitives";
import { UserForm } from "@/components/users/user-form";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { useBillnivo } from "@/providers/billnivo-provider";
import {
  BillnivoUser,
  UserFormValues,
} from "@/types";
import { cn, initials } from "@/lib/utils";

const pageSize = 5;

export function UsersPanel() {
  const {
    users,
    loading,
    addUser,
    deleteUser,
    toggleUserStatus,
    resetPassword,
    addToast,
  } = useBillnivo();

  const [query, setQuery] = useState("");
  const [role, setRole] = useState("All");
  const [page, setPage] = useState(1);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [adding, setAdding] = useState(false);
  const [menuId, setMenuId] = useState<string | null>(
    null
  );
  const [deleteTarget, setDeleteTarget] =
    useState<BillnivoUser | null>(null);
  const [deleting, setDeleting] = useState(false);

  const filtered = useMemo(() => {
    const normalized = query.trim().toLowerCase();

    return users.filter((user) => {
      const queryMatches =
        !normalized ||
        user.fullName.toLowerCase().includes(normalized) ||
        user.email.toLowerCase().includes(normalized) ||
        user.mobile.toLowerCase().includes(normalized);

      const roleMatches =
        role === "All" || user.role === role;

      return queryMatches && roleMatches;
    });
  }, [users, query, role]);

  const totalPages = Math.max(
    1,
    Math.ceil(filtered.length / pageSize)
  );

  const safePage = Math.min(page, totalPages);

  const visible = filtered.slice(
    (safePage - 1) * pageSize,
    safePage * pageSize
  );

  const totalUsers = users.length;
  const activeUsers = users.filter(
    (user) => user.status === "Active"
  ).length;
  const cashiers = users.filter(
    (user) => user.role === "Cashier"
  ).length;
  const managers = users.filter(
    (user) =>
      user.role === "Manager" ||
      user.role === "Admin" ||
      user.role === "Owner"
  ).length;

  const handleAdd = async (
    values: UserFormValues
  ) => {
    setAdding(true);

    try {
      await addUser(values);
      setDrawerOpen(false);
    } finally {
      setAdding(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) {
      return;
    }

    try {
      setDeleting(true);
      await deleteUser(deleteTarget.id);
      setDeleteTarget(null);
      setMenuId(null);
    } catch (error) {
      addToast(
        error instanceof Error
          ? error.message
          : "Unable to delete user.",
        "error"
      );
    } finally {
      setDeleting(false);
    }
  };

  const handleToggle = async (id: string) => {
    try {
      await toggleUserStatus(id);
      setMenuId(null);
    } catch {
      addToast(
        "Unable to update user status.",
        "error"
      );
    }
  };

  const handleReset = async (id: string) => {
    try {
      await resetPassword(id);
      setMenuId(null);
    } catch {
      addToast(
        "Unable to reset password.",
        "error"
      );
    }
  };

  const stats = [
    {
      label: "Total Users",
      value: totalUsers,
      hint: "All time",
      icon: Users,
      iconClass:
        "bg-violet-50 text-violet-600 dark:bg-violet-500/10 dark:text-violet-400",
    },
    {
      label: "Active Users",
      value: activeUsers,
      hint: "Currently active",
      icon: UserRoundCheck,
      iconClass:
        "bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-400",
    },
    {
      label: "Cashiers",
      value: cashiers,
      hint: "Can access POS",
      icon: WalletCards,
      iconClass:
        "bg-blue-50 text-blue-600 dark:bg-blue-500/10 dark:text-blue-400",
    },
    {
      label: "Managers",
      value: managers,
      hint: "Have full access",
      icon: ShieldCheck,
      iconClass:
        "bg-orange-50 text-orange-600 dark:bg-orange-500/10 dark:text-orange-400",
    },
  ];

  return (
    <>
      <section className="min-w-0 bg-white dark:bg-[#081722]">
        <div className="p-4 md:p-5">
          <div className="mb-5 flex items-start justify-between gap-4">
            <div>
              <div className="mb-2 flex items-center gap-2 text-[10px] text-slate-400">
                <span>Settings</span>
                <span>›</span>
                <span>Shop &amp; Users</span>
                <span>›</span>
                <span className="text-slate-600 dark:text-slate-300">
                  Users &amp; Staff
                </span>
              </div>

              <h2 className="text-xl font-semibold tracking-tight">
                Users &amp; Staff
              </h2>

              <p className="mt-1 text-[11px] text-slate-400">
                Manage users, roles and permissions across
                your business.
              </p>
            </div>

            <Button
              size="sm"
              onClick={() => setDrawerOpen(true)}
            >
              <Plus className="size-3.5" />
              Add User
            </Button>
          </div>

          <div className="mb-5 grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
            {stats.map((stat) => {
              const Icon = stat.icon;

              return (
                <Card
                  key={stat.label}
                  className="flex min-h-20 items-center gap-3 p-3"
                >
                  <div
                    className={cn(
                      "grid size-9 shrink-0 place-items-center rounded-full",
                      stat.iconClass
                    )}
                  >
                    <Icon className="size-4" />
                  </div>

                  <div>
                    <p className="text-[10px] text-slate-500">
                      {stat.label}
                    </p>
                    <p className="text-xl font-semibold">
                      {stat.value}
                    </p>
                    <p className="text-[9px] text-slate-400">
                      {stat.hint}
                    </p>
                  </div>
                </Card>
              );
            })}
          </div>

          <div className="overflow-visible rounded-xl border border-slate-200 dark:border-slate-800">
            <div className="flex flex-col gap-2 border-b border-slate-200 p-3 sm:flex-row sm:items-center dark:border-slate-800">
              <div className="relative flex-1 sm:max-w-[230px]">
                <Search className="absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  value={query}
                  onChange={(event) => {
                    setQuery(event.target.value);
                    setPage(1);
                  }}
                  placeholder="Search users..."
                  className="h-8 w-full rounded-md border border-slate-200 bg-white pl-8 pr-3 text-[10px] outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950/60"
                />
              </div>

              <div className="flex items-center gap-2">
                <div className="relative">
                  <Filter className="pointer-events-none absolute left-2.5 top-1/2 z-10 size-3 -translate-y-1/2 text-slate-400" />
                  <Select
                    value={role}
                    onChange={(event) => {
                      setRole(event.target.value);
                      setPage(1);
                    }}
                    className="h-8 min-w-[112px] pl-7 text-[10px]"
                  >
                    <option>All</option>
                    <option>Owner</option>
                    <option>Admin</option>
                    <option>Manager</option>
                    <option>Cashier</option>
                    <option>Inventory Staff</option>
                    <option>Accountant</option>
                  </Select>
                </div>
              </div>

              <div className="ml-auto flex items-center gap-1">
                <button className="flex h-8 items-center gap-1 rounded-md border border-slate-200 px-2.5 text-[10px] dark:border-slate-700">
                  <Download className="size-3" />
                  Export
                </button>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[700px] border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-left dark:border-slate-800">
                    {[
                      "Employee",
                      "Email / Mobile",
                      "Role",
                      "Branch",
                      "Status",
                      "Last Login",
                      "Actions",
                    ].map((heading) => (
                      <th
                        key={heading}
                        className="px-3 py-2 text-[9px] font-semibold text-slate-500"
                      >
                        {heading}
                      </th>
                    ))}
                  </tr>
                </thead>

                <tbody>
                  {loading ? (
                    Array.from({ length: 5 }).map(
                      (_, index) => (
                        <tr
                          key={index}
                          className="border-b border-slate-100 dark:border-slate-800"
                        >
                          {Array.from({
                            length: 7,
                          }).map((__, cell) => (
                            <td
                              key={cell}
                              className="px-3 py-3"
                            >
                              <Skeleton className="h-4 w-full" />
                            </td>
                          ))}
                        </tr>
                      )
                    )
                  ) : visible.length === 0 ? (
                    <tr>
                      <td
                        colSpan={7}
                        className="px-5 py-14"
                      >
                        <div className="mx-auto max-w-sm text-center">
                          <div className="mx-auto grid size-12 place-items-center rounded-full bg-slate-100 dark:bg-slate-800">
                            <PackageOpen className="size-5 text-slate-400" />
                          </div>
                          <h3 className="mt-3 text-sm font-semibold">
                            No users found
                          </h3>
                          <p className="mt-1 text-xs leading-5 text-slate-400">
                            {query || role !== "All"
                              ? "Try changing your search or role filter."
                              : "Add your first team member to start managing access."}
                          </p>
                          {!query &&
                            role === "All" && (
                              <Button
                                size="sm"
                                className="mt-4"
                                onClick={() =>
                                  setDrawerOpen(true)
                                }
                              >
                                <Plus className="size-3" />
                                Add User
                              </Button>
                            )}
                        </div>
                      </td>
                    </tr>
                  ) : (
                    visible.map((user) => (
                      <tr
                        key={user.id}
                        className="border-b border-slate-100 text-[10px] last:border-b-0 hover:bg-slate-50/60 dark:border-slate-800 dark:hover:bg-slate-800/30"
                      >
                        <td className="px-3 py-2.5">
                          <div className="flex items-center gap-2">
                            <div className="grid size-7 shrink-0 place-items-center rounded-full bg-gradient-to-br from-amber-100 to-orange-200 text-[9px] font-bold text-slate-700 dark:from-slate-700 dark:to-slate-600 dark:text-white">
                              {initials(user.fullName)}
                            </div>
                            <span className="font-medium text-slate-700 dark:text-slate-200">
                              {user.fullName}
                            </span>
                          </div>
                        </td>

                        <td className="px-3 py-2.5">
                          <div className="leading-4">
                            <p className="text-slate-600 dark:text-slate-300">
                              {user.email}
                            </p>
                            <p className="text-[9px] text-slate-400">
                              {user.mobile}
                            </p>
                          </div>
                        </td>

                        <td className="px-3 py-2.5">
                          <span className="rounded bg-indigo-50 px-1.5 py-1 text-[9px] font-medium text-indigo-600 dark:bg-indigo-500/10 dark:text-indigo-300">
                            {user.role}
                          </span>
                        </td>

                        <td className="px-3 py-2.5 text-slate-500">
                          {user.branch}
                        </td>

                        <td className="px-3 py-2.5">
                          <StatusBadge
                            status={user.status}
                          />
                        </td>

                        <td className="px-3 py-2.5 whitespace-nowrap text-slate-500">
                          {user.lastLogin}
                        </td>

                        <td className="relative px-3 py-2.5">
                          <button
                            type="button"
                            onClick={() =>
                              setMenuId(
                                menuId === user.id
                                  ? null
                                  : user.id
                              )
                            }
                            className="grid size-7 place-items-center rounded-md border border-slate-200 hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
                            aria-label={`Actions for ${user.fullName}`}
                          >
                            <MoreVertical className="size-3" />
                          </button>

                          {menuId === user.id && (
                            <div className="absolute right-8 top-8 z-20 w-40 rounded-lg border border-slate-200 bg-white p-1 shadow-xl dark:border-slate-700 dark:bg-slate-900">
                              <Link
                                href={`/users/${user.id}`}
                                className="block rounded px-2 py-2 text-[10px] hover:bg-slate-100 dark:hover:bg-slate-800"
                              >
                                View user
                              </Link>

                              <Link
                                href={`/users/${user.id}/edit`}
                                className="block rounded px-2 py-2 text-[10px] hover:bg-slate-100 dark:hover:bg-slate-800"
                              >
                                Edit user
                              </Link>

                              <button
                                type="button"
                                onClick={() =>
                                  handleToggle(user.id)
                                }
                                className="block w-full rounded px-2 py-2 text-left text-[10px] hover:bg-slate-100 dark:hover:bg-slate-800"
                              >
                                {user.status === "Active"
                                  ? "Deactivate user"
                                  : "Activate user"}
                              </button>

                              <button
                                type="button"
                                onClick={() =>
                                  handleReset(user.id)
                                }
                                className="block w-full rounded px-2 py-2 text-left text-[10px] hover:bg-slate-100 dark:hover:bg-slate-800"
                              >
                                Reset password
                              </button>

                              <button
                                type="button"
                                onClick={() =>
                                  setDeleteTarget(user)
                                }
                                disabled={
                                  user.role === "Owner"
                                }
                                className="block w-full rounded px-2 py-2 text-left text-[10px] text-rose-600 hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-40 dark:hover:bg-rose-500/10"
                              >
                                Delete user
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {!loading && filtered.length > 0 && (
              <div className="flex items-center justify-between gap-3 border-t border-slate-200 px-3 py-2.5 dark:border-slate-800">
                <p className="text-[9px] text-slate-400">
                  Showing{" "}
                  {(safePage - 1) * pageSize + 1} to{" "}
                  {Math.min(
                    safePage * pageSize,
                    filtered.length
                  )}{" "}
                  of {filtered.length} users
                </p>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={safePage === 1}
                    onClick={() =>
                      setPage((value) =>
                        Math.max(1, value - 1)
                      )
                    }
                    className="grid size-7 place-items-center rounded border border-slate-200 disabled:opacity-30 dark:border-slate-700"
                  >
                    <ChevronLeft className="size-3" />
                  </button>

                  {Array.from({
                    length: totalPages,
                  }).map((_, index) => {
                    const pageNumber = index + 1;

                    return (
                      <button
                        key={pageNumber}
                        type="button"
                        onClick={() =>
                          setPage(pageNumber)
                        }
                        className={cn(
                          "grid size-7 place-items-center rounded text-[10px]",
                          safePage === pageNumber
                            ? "bg-indigo-600 text-white"
                            : "hover:bg-slate-100 dark:hover:bg-slate-800"
                        )}
                      >
                        {pageNumber}
                      </button>
                    );
                  })}

                  <button
                    type="button"
                    disabled={safePage === totalPages}
                    onClick={() =>
                      setPage((value) =>
                        Math.min(
                          totalPages,
                          value + 1
                        )
                      )
                    }
                    className="grid size-7 place-items-center rounded border border-slate-200 disabled:opacity-30 dark:border-slate-700"
                  >
                    <ChevronRight className="size-3" />
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      {drawerOpen && (
        <>
          <button
            type="button"
            className="fixed inset-0 z-50 bg-slate-950/20 backdrop-blur-[1px]"
            onClick={() => setDrawerOpen(false)}
            aria-label="Close add user"
          />

          <aside className="fixed inset-y-0 right-0 z-[60] flex w-full max-w-[360px] flex-col border-l border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-[#081722]">
            <div className="flex h-16 shrink-0 items-start justify-between border-b border-slate-200 px-4 py-3 dark:border-slate-800">
              <div>
                <h2 className="text-sm font-semibold">
                  Add User
                </h2>
                <p className="mt-0.5 text-[10px] text-slate-400">
                  Create a new user and set permissions.
                </p>
              </div>

              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="grid size-7 place-items-center rounded-md hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="size-4" />
              </button>
            </div>

            <UserForm
              submitLabel="Create User"
              submitting={adding}
              onSubmit={handleAdd}
              onCancel={() => setDrawerOpen(false)}
            />
          </aside>
        </>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete User?"
        description={
          deleteTarget
            ? `Are you sure you want to delete "${deleteTarget.fullName}"? This action cannot be undone.`
            : ""
        }
        loading={deleting}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
      />
    </>
  );
}