import {
  BarChart3,
  Boxes,
  FileText,
  IndianRupee,
  PackageSearch,
  TrendingUp,
} from "lucide-react";
import { BillnivoLogo } from "@/components/ui/billnivo-logo";

const featureCards = [
  {
    icon: FileText,
    title: "Billing",
    description: "Create invoices, track payments",
  },
  {
    icon: PackageSearch,
    title: "Inventory",
    description: "Track stock, manage products",
  },
  {
    icon: BarChart3,
    title: "Reports",
    description: "Insights and reports for your business",
  },
];

export function AuthBrandPanel() {
  return (
    <section className="relative hidden overflow-hidden rounded-l-[28px] border-r border-slate-200 bg-white px-10 py-9 lg:flex lg:min-h-[650px] lg:flex-col dark:border-slate-800 dark:bg-[#081a29]">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_25%_45%,rgba(99,102,241,0.08),transparent_28%),radial-gradient(circle_at_70%_60%,rgba(59,130,246,0.06),transparent_24%)] dark:bg-[radial-gradient(circle_at_25%_45%,rgba(99,102,241,0.15),transparent_30%),radial-gradient(circle_at_70%_60%,rgba(56,189,248,0.07),transparent_26%)]" />

      <div className="relative z-10">
        <BillnivoLogo />
      </div>

      <div className="relative z-10 mt-14 max-w-[440px]">
        <h1 className="text-[31px] font-bold leading-[1.18] tracking-tight text-slate-950 dark:text-white">
          Billing made simple.
          <br />
          Business made <span className="text-indigo-600 dark:text-violet-400">smarter.</span>
        </h1>
        <p className="mt-4 max-w-[390px] text-[14px] leading-6 text-slate-500 dark:text-slate-400">
          Manage billing, inventory, customers, purchases and business reports from one place.
        </p>
      </div>

      <div className="relative z-10 mt-8 grid max-w-[490px] grid-cols-2 gap-3">
        <div className="col-span-2 rounded-2xl border border-indigo-100 bg-white/90 p-4 shadow-[0_18px_50px_-30px_rgba(79,70,229,.55)] dark:border-indigo-500/20 dark:bg-slate-900/70">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Sales Overview</p>
              <p className="mt-2 text-[10px] text-slate-400">Total Sales</p>
              <p className="mt-0.5 text-xl font-bold text-slate-950 dark:text-white">₹31,42,850</p>
              <p className="mt-1 text-[10px] font-medium text-emerald-500">↑ 16.7% vs last month</p>
            </div>
            <div className="rounded-xl bg-indigo-50 p-2 text-indigo-600 dark:bg-indigo-500/10 dark:text-indigo-300">
              <TrendingUp className="size-5" />
            </div>
          </div>
          <svg viewBox="0 0 320 88" className="mt-3 h-20 w-full" aria-hidden="true">
            <defs>
              <linearGradient id="loginChart" x1="0" x2="0" y1="0" y2="1">
                <stop offset="0" stopColor="currentColor" stopOpacity="0.2" />
                <stop offset="1" stopColor="currentColor" stopOpacity="0" />
              </linearGradient>
            </defs>
            <path d="M5 70 C30 55, 36 44, 57 53 S91 27, 112 39 S144 23, 166 34 S198 10, 216 31 S249 17, 267 26 S294 14, 315 20 L315 88 L5 88Z" fill="url(#loginChart)" className="text-indigo-500" />
            <path d="M5 70 C30 55, 36 44, 57 53 S91 27, 112 39 S144 23, 166 34 S198 10, 216 31 S249 17, 267 26 S294 14, 315 20" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" className="text-indigo-500" />
          </svg>
        </div>

        <div className="rounded-2xl border border-amber-100 bg-amber-50/70 p-4 dark:border-amber-400/15 dark:bg-amber-500/5">
          <div className="flex items-center gap-2 text-amber-600 dark:text-amber-400"><Boxes className="size-4" /><span className="text-[10px] font-semibold">Inventory</span></div>
          <p className="mt-3 text-lg font-bold text-slate-900 dark:text-white">1,082</p>
          <p className="text-[9px] text-slate-400">Low stock items</p>
        </div>

        <div className="rounded-2xl border border-sky-100 bg-sky-50/70 p-4 dark:border-sky-400/15 dark:bg-sky-500/5">
          <div className="flex items-center gap-2 text-sky-600 dark:text-sky-400"><IndianRupee className="size-4" /><span className="text-[10px] font-semibold">Stock Value</span></div>
          <p className="mt-3 text-lg font-bold text-slate-900 dark:text-white">₹8,45,000</p>
          <p className="text-[9px] text-slate-400">Total value</p>
        </div>
      </div>

      <div className="relative z-10 mt-auto grid grid-cols-3 gap-3 pt-8">
        {featureCards.map(({ icon: Icon, title, description }) => (
          <div key={title} className="rounded-xl border border-slate-200 bg-white/80 p-3 dark:border-slate-700 dark:bg-slate-900/50">
            <Icon className="size-4 text-indigo-600 dark:text-violet-400" />
            <p className="mt-2 text-[10px] font-semibold text-slate-900 dark:text-white">{title}</p>
            <p className="mt-1 text-[9px] leading-4 text-slate-400">{description}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
