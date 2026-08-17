export default function NotificationLoading() {
  return (
    <div className="p-4 sm:p-5">
      <div className="mx-auto max-w-[1440px] animate-pulse space-y-4">
        <div>
          <div className="h-6 w-40 rounded bg-slate-200 dark:bg-slate-800" />
          <div className="mt-2 h-3 w-72 max-w-[70vw] rounded bg-slate-100 dark:bg-slate-800/70" />
        </div>

        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, index) => (
            <div
              key={index}
              className="h-24 rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#0b1d2b]"
            />
          ))}
        </div>

        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#0b1d2b]">
          {Array.from({ length: 7 }).map((_, index) => (
            <div
              key={index}
              className="flex h-20 items-center gap-3 border-b border-slate-100 px-4 last:border-0 dark:border-slate-800"
            >
              <div className="size-10 rounded-xl bg-slate-100 dark:bg-slate-800" />
              <div className="flex-1">
                <div className="h-3 w-1/3 rounded bg-slate-100 dark:bg-slate-800" />
                <div className="mt-2 h-2.5 w-2/3 rounded bg-slate-100 dark:bg-slate-800" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
