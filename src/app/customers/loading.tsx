import { Skeleton } from "@/components/ui/primitives";

export default function Loading() {
  return <div className="mx-auto w-full max-w-[1540px] px-4 py-5 sm:px-6 lg:px-7"><Skeleton className="h-12 w-52" /><div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-[88px] rounded-xl" />)}</div><Skeleton className="mt-4 h-[520px] rounded-xl" /></div>;
}
