export default function ProfileLoading() {
  return (
    <div className="p-4 sm:p-5">
      <div className="mx-auto max-w-[1280px] animate-pulse space-y-4">
        <div>
          <div className="h-6 w-36 rounded bg-slate-200 dark:bg-slate-800" />
          <div className="mt-2 h-3 w-80 max-w-[75vw] rounded bg-slate-100 dark:bg-slate-800/70" />
        </div>

        <div className="h-32 rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#0b1d2b]" />

        <div className="grid gap-4 xl:grid-cols-3">
          {Array.from({ length: 3 }).map((_, index) => (
            <div
              key={index}
              className="h-72 rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#0b1d2b]"
            />
          ))}
        </div>

        <div className="grid gap-4 xl:grid-cols-[1.55fr_1fr]">
          <div className="h-72 rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#0b1d2b]" />
          <div className="h-72 rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#0b1d2b]" />
        </div>
      </div>
    </div>
  );
}
