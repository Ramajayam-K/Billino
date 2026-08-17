export default function PurchasesLoading() {
  return (
    <div className="min-h-screen bg-slate-50 p-5 dark:bg-[#071521]">
      <div className="mx-auto max-w-[1450px]">
        <div className="h-16 animate-pulse rounded-xl bg-slate-100 dark:bg-slate-800" />

        <div className="mt-4 space-y-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#0b1d2b]">
          {Array.from({
            length: 7,
          }).map((_, index) => (
            <div
              key={index}
              className="h-11 animate-pulse rounded-lg bg-slate-100 dark:bg-slate-800"
            />
          ))}
        </div>
      </div>
    </div>
  );
}
