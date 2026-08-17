import { Skeleton } from "@/components/ui/primitives";

export default function InventoryLoading() {
  return (
    <div className="min-h-[calc(100vh-3.5rem)] bg-slate-50 p-3 dark:bg-[#071521] sm:p-4 md:p-5">
      <div className="mx-auto max-w-[1500px] space-y-4">
        <div className="flex items-end justify-between gap-4"><div><Skeleton className="h-3 w-24" /><Skeleton className="mt-3 h-6 w-36" /><Skeleton className="mt-2 h-3 w-64" /></div><Skeleton className="h-8 w-72" /></div>
        <div className="grid grid-cols-2 gap-2.5 md:grid-cols-3 xl:grid-cols-6">{Array.from({ length: 6 }).map((_, index) => <Skeleton key={index} className="h-24 rounded-xl" />)}</div>
        <div className="rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900/70"><Skeleton className="h-9 w-full" /><div className="mt-4 space-y-2">{Array.from({ length: 8 }).map((_, index) => <Skeleton key={index} className="h-11 w-full" />)}</div></div>
      </div>
    </div>
  );
}
