import { Skeleton } from "@/components/ui/primitives";

export default function InventoryProductLoading() {
  return <div className="min-h-[calc(100vh-3.5rem)] bg-slate-50 p-4 dark:bg-[#071521]"><div className="mx-auto max-w-[1450px] space-y-4"><Skeleton className="h-16 w-full" /><Skeleton className="h-32 w-full rounded-xl" /><Skeleton className="h-96 w-full rounded-xl" /></div></div>;
}
