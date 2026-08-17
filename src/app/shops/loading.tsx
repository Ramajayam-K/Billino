import { Skeleton } from "@/components/ui/primitives";

export default function Loading() {
  return <div className="p-5"><div className="mx-auto max-w-[1500px] space-y-4"><div className="flex justify-between"><div><Skeleton className="h-6 w-44" /><Skeleton className="mt-2 h-3 w-64" /></div><Skeleton className="h-9 w-28" /></div><div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="h-24" />)}</div><Skeleton className="h-14" /><Skeleton className="h-[420px]" /></div></div>;
}
