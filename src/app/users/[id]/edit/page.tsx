import { notFound } from "next/navigation";
import { UserForm } from "@/components/users/user-form";
import { requireAnyUserPermission } from "@/services/users/auth";
import { getManagedUser, getUserManagementOptions } from "@/services/users/queries";
import { updateUserAction } from "@/services/users/mutations";

export default async function EditUserPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAnyUserPermission("update"); const { id } = await params;
  const [user, options] = await Promise.all([getManagedUser(id), getUserManagementOptions()]); if (!user) notFound();
  return <div className="fixed inset-0 z-50 bg-slate-950/30 backdrop-blur-[1px]"><aside className="ml-auto flex h-full w-full max-w-[650px] flex-col border-l border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-[#081824]"><div className="border-b border-slate-200 px-5 py-4 dark:border-slate-800"><h1 className="text-base font-semibold">Edit User</h1><p className="mt-1 text-[10px] text-slate-400">Update user identity, role, shop and branch assignment.</p></div><UserForm user={user} shops={options.shops} branches={options.branches} action={(input) => updateUserAction(id, input)}/></aside></div>;
}
