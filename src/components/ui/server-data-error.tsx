import { AlertTriangle, DatabaseZap, RefreshCw, ShieldAlert } from "lucide-react";
import Link from "next/link";

export function ServerDataError({
  title,
  description,
  technicalCode,
  retryHref,
  kind = "data",
}: {
  title: string;
  description: string;
  technicalCode?: string;
  retryHref: string;
  kind?: "data" | "permission" | "database";
}) {
  const Icon = kind === "permission" ? ShieldAlert : kind === "database" ? DatabaseZap : AlertTriangle;

  return (
    <div className="grid min-h-[52vh] place-items-center p-4 sm:p-6">
      <div className="w-full max-w-lg overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-[0_18px_55px_-30px_rgba(15,23,42,.45)] dark:border-slate-800 dark:bg-[#0b1d2b]">
        <div className="h-1 bg-gradient-to-r from-indigo-500 via-violet-500 to-fuchsia-500" />
        <div className="p-6 text-center sm:p-8">
          <div className="mx-auto grid size-14 place-items-center rounded-2xl bg-amber-50 text-amber-600 ring-1 ring-amber-100 dark:bg-amber-500/10 dark:text-amber-300 dark:ring-amber-500/20">
            <Icon className="size-6" />
          </div>
          <h2 className="mt-5 text-lg font-semibold tracking-tight text-slate-900 dark:text-white">{title}</h2>
          <p className="mx-auto mt-2 max-w-md text-xs leading-5 text-slate-500 dark:text-slate-400">{description}</p>
          {technicalCode ? <p className="mt-3 text-[10px] font-medium text-slate-400">Reference: {technicalCode}</p> : null}
          <div className="mt-6 flex flex-wrap justify-center gap-2">
            <Link href={retryHref} className="inline-flex h-9 items-center gap-2 rounded-lg bg-gradient-to-r from-indigo-600 to-violet-600 px-4 text-xs font-semibold text-white shadow-sm hover:opacity-95">
              <RefreshCw className="size-3.5" /> Retry
            </Link>
            <Link href="/" className="inline-flex h-9 items-center rounded-lg border border-slate-200 px-4 text-xs font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800">
              Go to Home
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
