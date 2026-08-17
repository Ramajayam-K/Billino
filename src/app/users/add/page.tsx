import { UserForm } from "@/components/users/user-form";
import { createUserAction } from "@/services/users/mutations";
import { requireAnyUserPermission } from "@/services/users/auth";
import { getUserManagementOptions } from "@/services/users/queries";

export default async function AddUserPage() {
  await requireAnyUserPermission("create");
  const options = await getUserManagementOptions();
  return <div className="fixed inset-0 z-50 bg-slate-950/30 backdrop-blur-[1px]"><aside className="ml-auto flex h-full w-full max-w-[650px] flex-col border-l border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-[#081824]"><div className="border-b border-slate-200 px-5 py-4 dark:border-slate-800"><h1 className="text-base font-semibold">Add User</h1><p className="mt-1 text-[10px] text-slate-400">Create a Supabase Auth account and assign Billnivo access.</p></div><UserForm shops={options.shops} branches={options.branches} action={createUserAction}/></aside></div>;
}
