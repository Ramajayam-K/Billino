import { Suspense } from "react";
import { redirect } from "next/navigation";
import { AuthBrandPanel } from "@/components/auth/auth-brand-panel";
import { LoginForm } from "@/components/auth/login-form";
import { AuthThemeToggle } from "@/components/auth/auth-theme-toggle";
import { BillnivoLogo } from "@/components/ui/billnivo-logo";
import { getOptionalAuthIdentity } from "@/services/auth/user-context";

export const metadata = {
  title: "Login — Billnivo",
  description: "Sign in securely to Billnivo.",
};

export default async function LoginPage() {
  const identity = await getOptionalAuthIdentity();
  if (identity) redirect("/");

  return (
    <div className="min-h-screen bg-[#f7f8fc] px-4 py-5 text-slate-900 dark:bg-[#061521] dark:text-white sm:px-6 lg:flex lg:items-center lg:justify-center lg:py-8">
      <div className="mx-auto w-full max-w-[1260px] overflow-hidden rounded-[28px] border border-slate-200 bg-white shadow-[0_28px_100px_-45px_rgba(15,23,42,.35)] dark:border-slate-700 dark:bg-[#081a29]">
        <div className="grid lg:grid-cols-[1.05fr_.95fr]">
          <AuthBrandPanel />
          <section className="relative flex min-h-[650px] flex-col bg-white px-4 py-5 sm:px-8 lg:px-12 dark:bg-[#081a29]">
            <div className="flex items-center justify-between lg:justify-end">
              <BillnivoLogo className="lg:hidden" />
              <AuthThemeToggle />
            </div>
            <div className="mx-auto w-full max-w-[430px] pt-7 lg:hidden">
              <div className="grid grid-cols-3 gap-2 rounded-2xl border border-slate-200 bg-slate-50 p-2 dark:border-slate-700 dark:bg-slate-900/50">
                <div className="rounded-xl bg-white p-2.5 shadow-sm dark:bg-slate-900"><p className="text-[9px] text-slate-400">Sales</p><p className="mt-1 text-xs font-bold text-slate-900 dark:text-white">₹31.4L</p></div>
                <div className="rounded-xl bg-white p-2.5 shadow-sm dark:bg-slate-900"><p className="text-[9px] text-slate-400">Inventory</p><p className="mt-1 text-xs font-bold text-slate-900 dark:text-white">1,082</p></div>
                <div className="rounded-xl bg-white p-2.5 shadow-sm dark:bg-slate-900"><p className="text-[9px] text-slate-400">Stock</p><p className="mt-1 text-xs font-bold text-slate-900 dark:text-white">₹8.45L</p></div>
              </div>
            </div>
            <div className="mx-auto flex w-full flex-1 items-center justify-center py-6 sm:py-10">
              <Suspense fallback={<div className="h-[520px] w-full max-w-[430px] animate-pulse rounded-2xl border border-slate-200 bg-white/70 dark:border-slate-700 dark:bg-slate-900/50" />}><LoginForm /></Suspense>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
