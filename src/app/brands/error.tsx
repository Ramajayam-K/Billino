"use client";

import {
  CircleAlert,
  RotateCcw,
} from "lucide-react";

export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & {
    digest?: string;
  };
  reset: () => void;
}) {
  const permission =
    error.message
      .toLowerCase()
      .includes("permission");

  return (
    <div className="grid min-h-[calc(100vh-3.5rem)] place-items-center p-5">
      <section className="relative w-full max-w-lg overflow-hidden rounded-2xl border border-slate-200 bg-white p-7 text-center shadow-xl shadow-slate-900/5 dark:border-slate-800 dark:bg-[#0d2030]">
        <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-indigo-500 via-violet-500 to-fuchsia-500" />

        <div className="mx-auto grid size-14 place-items-center rounded-2xl bg-rose-50 text-rose-600 dark:bg-rose-500/10 dark:text-rose-300">
          <CircleAlert className="size-6" />
        </div>

        <h1 className="mt-5 text-lg font-bold">
          {permission
            ? "Brand Management access unavailable"
            : "Unable to load Brand Management"}
        </h1>

        <p className="mx-auto mt-2 max-w-md text-xs leading-6 text-slate-500 dark:text-slate-400">
          {permission
            ? "Your account does not currently have permission to view this module. Contact your shop Owner or Admin if you need access."
            : "We could not load your brands right now. Your data is safe. Please retry in a moment."}
        </p>

        {!permission && (
          <button
            type="button"
            onClick={reset}
            className="mt-5 inline-flex h-10 items-center gap-2 rounded-lg bg-gradient-to-r from-indigo-600 to-violet-600 px-4 text-xs font-semibold text-white"
          >
            <RotateCcw className="size-4" />
            Retry
          </button>
        )}
      </section>
    </div>
  );
}
