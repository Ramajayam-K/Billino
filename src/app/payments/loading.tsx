import { Skeleton } from "@/components/ui/primitives";
export default function Loading(){return <div className="p-5"><div className="mx-auto max-w-[1500px] space-y-4"><Skeleton className="h-12 w-64"/><div className="grid grid-cols-2 gap-2 lg:grid-cols-6">{Array.from({length:6}).map((_,i)=><Skeleton key={i} className="h-20"/>)}</div><Skeleton className="h-[520px]"/></div></div>}
