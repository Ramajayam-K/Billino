export default function Loading() {
  return (
    <div className="p-4 sm:p-5">
      <div className="mx-auto max-w-[1440px] animate-pulse space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <div className="h-6 w-44 rounded bg-slate-200 dark:bg-slate-800" />
            <div className="mt-2 h-3 w-72 max-w-[70vw] rounded bg-slate-100 dark:bg-slate-800/70" />
          </div>

          <div className="h-9 w-28 rounded-lg bg-slate-200 dark:bg-slate-800" />
        </div>

        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({
            length: 4,
          }).map((_, index) => (
            <div
              key={index}
              className="h-24 rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#0b1d2b]"
            />
          ))}
        </div>

        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#0b1d2b]">
          <div className="h-16 border-b border-slate-200 dark:border-slate-800" />

          {Array.from({
            length: 7,
          }).map((_, index) => (
            <div
              key={index}
              className="flex h-16 items-center gap-4 border-b border-slate-100 px-4 last:border-0 dark:border-slate-800"
            >
              <div className="size-9 rounded-lg bg-slate-100 dark:bg-slate-800" />
              <div className="h-3 w-32 rounded bg-slate-100 dark:bg-slate-800" />
              <div className="ml-auto h-3 w-20 rounded bg-slate-100 dark:bg-slate-800" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
