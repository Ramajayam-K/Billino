import {
  ArrowLeft,
  Compass,
  Home,
  SearchX,
} from "lucide-react";
import Link from "next/link";

export default function NotFound() {
  return (
    <div className="relative flex min-h-[calc(100vh-3.5rem)] items-center justify-center overflow-hidden bg-[#f8fafc] px-5 py-12 dark:bg-[#081722]">
      <div className="pointer-events-none absolute left-1/2 top-1/2 size-[520px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-indigo-500/[0.06] blur-3xl dark:bg-indigo-500/[0.08]" />

      <section className="relative w-full max-w-xl overflow-hidden rounded-3xl border border-slate-200 bg-white p-7 text-center shadow-[0_30px_90px_-50px_rgba(15,23,42,.45)] sm:p-10 dark:border-slate-800 dark:bg-[#0d2030]">
        <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-indigo-500 via-violet-500 to-fuchsia-500" />

        <div className="mx-auto grid size-20 place-items-center rounded-3xl border border-indigo-100 bg-indigo-50 text-indigo-600 shadow-sm dark:border-indigo-500/20 dark:bg-indigo-500/10 dark:text-violet-300">
          <SearchX className="size-9" />
        </div>

        <p className="mt-6 text-xs font-bold uppercase tracking-[0.28em] text-indigo-600 dark:text-violet-300">Error 404</p>
        <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl dark:text-white">We couldn&apos;t find that page</h1>
        <p className="mx-auto mt-3 max-w-md text-sm leading-6 text-slate-500 dark:text-slate-400">
          The page may have moved, the link may be outdated, or you may not have access to this location. Your Billnivo data is safe.
        </p>

        <div className="mt-7 flex flex-col justify-center gap-3 sm:flex-row">
          <Link href="/dashboard" className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-5 text-sm font-semibold text-white shadow-lg shadow-indigo-500/20 transition hover:brightness-105">
            <Home className="size-4" />Go to Dashboard
          </Link>
          <Link href="/" className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800">
            <ArrowLeft className="size-4" />Go Home
          </Link>
        </div>

        <div className="mt-8 flex items-center justify-center gap-2 rounded-xl border border-slate-100 bg-slate-50 px-4 py-3 text-[11px] text-slate-500 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-400">
          <Compass className="size-4 text-indigo-500" />Use the sidebar to continue to another Billnivo module.
        </div>
      </section>
    </div>
  );
}
