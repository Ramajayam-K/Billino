import { Building2, CircleCheckBig, CircleOff, ShieldAlert } from "lucide-react";
import { Card } from "@/components/ui/primitives";
import { cn } from "@/lib/utils";
import type { ShopStats, ShopStatus } from "@/types/shop";

export function ShopStatusBadge({ status }: { status: ShopStatus }) {
  const styles = {
    active: "bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-400",
    inactive: "bg-amber-50 text-amber-600 dark:bg-amber-500/10 dark:text-amber-400",
    suspended: "bg-rose-50 text-rose-600 dark:bg-rose-500/10 dark:text-rose-400",
  };
  return <span className={cn("inline-flex rounded px-2 py-1 text-[10px] font-medium capitalize", styles[status])}>{status}</span>;
}

export function ShopStatsCards({ stats }: { stats: ShopStats }) {
  const total = Math.max(stats.total, 1);
  const cards = [
    { label: "Total Shops", value: stats.total, note: "All registered shops", icon: Building2 },
    { label: "Active Shops", value: stats.active, note: `${((stats.active / total) * 100).toFixed(1)}% of total`, icon: CircleCheckBig },
    { label: "Inactive Shops", value: stats.inactive, note: `${((stats.inactive / total) * 100).toFixed(1)}% of total`, icon: CircleOff },
    { label: "Suspended Shops", value: stats.suspended, note: `${((stats.suspended / total) * 100).toFixed(1)}% of total`, icon: ShieldAlert },
  ];

  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {cards.map((item) => {
        const Icon = item.icon;
        return (
          <Card key={item.label} className="flex items-center gap-3 p-4 shadow-sm">
            <div className="grid size-9 place-items-center rounded-lg bg-indigo-50 text-indigo-600 dark:bg-indigo-500/10 dark:text-indigo-400"><Icon className="size-4" /></div>
            <div><p className="text-[10px] text-slate-400">{item.label}</p><p className="mt-0.5 text-lg font-semibold tracking-tight">{item.value.toLocaleString("en-IN")}</p><p className="text-[9px] text-slate-400">{item.note}</p></div>
          </Card>
        );
      })}
    </div>
  );
}
