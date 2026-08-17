import { redirect } from "next/navigation";
import { AuthThemeToggle } from "@/components/auth/auth-theme-toggle";
import { ResetPasswordForm } from "@/components/auth/reset-password-form";
import { BillnivoLogo } from "@/components/ui/billnivo-logo";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Reset Password — Billnivo" };

export default async function ResetPasswordPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login?authError=callback");

  return (
    <div className="min-h-screen bg-[#f7f8fc] p-4 dark:bg-[#061521] sm:p-6">
      <div className="mx-auto flex max-w-5xl items-center justify-between"><BillnivoLogo /><AuthThemeToggle /></div>
      <div className="mx-auto mt-12 w-full max-w-md rounded-2xl border border-slate-200 bg-white p-7 shadow-xl dark:border-slate-700 dark:bg-[#102333]">
        <h1 className="text-2xl font-bold text-slate-950 dark:text-white">Set a new password</h1>
        <p className="mt-2 text-xs leading-5 text-slate-500 dark:text-slate-400">Choose a strong password for your Billnivo account.</p>
        <ResetPasswordForm />
      </div>
    </div>
  );
}
