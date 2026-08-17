import { Skeleton } from "@/components/ui/primitives";

export default function PosLoading() {
  return <div className="min-h-[calc(100vh-3.5rem)] bg-slate-50 p-4 dark:bg-[#071521]"><div className="mx-auto max-w-[1700px]"><div className="mb-4 flex justify-between"><Skeleton className="h-8 w-40" /><Skeleton className="h-9 w-64" /></div><div className="grid gap-3 xl:grid-cols-[330px_minmax(0,1fr)_260px]"><div className="space-y-3"><Skeleton className="h-10 w-full" /><Skeleton className="h-8 w-full" /><Skeleton className="h-[520px] w-full" /></div><Skeleton className="h-[620px] w-full" /><Skeleton className="h-80 w-full" /></div></div></div>;
}
