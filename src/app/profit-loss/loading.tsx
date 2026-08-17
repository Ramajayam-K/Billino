import { Skeleton } from "@/components/ui/primitives";

export default function Loading() {
  return <div className="min-h-[calc(100vh-3.5rem)] bg-slate-50 p-5 dark:bg-[#071521]"><div className="mx-auto max-w-[1500px] space-y-4"><div className="flex justify-between"><div><Skeleton className="h-5 w-36"/><Skeleton className="mt-2 h-3 w-72"/></div><Skeleton className="h-8 w-28"/></div><Skeleton className="h-12 w-full"/><div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-6">{Array.from({length:6}).map((_,i)=><Skeleton key={i} className="h-24"/>)}</div><div className="grid gap-3 xl:grid-cols-2"><Skeleton className="h-64"/><Skeleton className="h-64"/></div><div className="grid gap-3 xl:grid-cols-2"><Skeleton className="h-56"/><Skeleton className="h-56"/></div><Skeleton className="h-72"/></div></div>;
}
