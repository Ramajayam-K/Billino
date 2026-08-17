import {
  AlertTriangle,
  Boxes,
  IndianRupee,
  PackageCheck,
  PackageX,
  TrendingUp,
} from "lucide-react";
import { Card } from "@/components/ui/primitives";
import { formatMoney, formatNumber } from "@/lib/format";
import type { InventoryStats } from "@/types/inventory";

const items = [
  { key: "total_products", label: "Total Products", note: "Active products", icon: PackageCheck },
  { key: "total_stock_units", label: "Total Stock Units", note: "Across all products", icon: Boxes },
  { key: "stock_investment", label: "Stock Investment", note: "At purchase cost", icon: IndianRupee },
  { key: "potential_sales_value", label: "Potential Sales Value", note: "At selling price", icon: TrendingUp },
  { key: "low_stock_count", label: "Low Stock", note: "Needs attention", icon: AlertTriangle },
  { key: "out_of_stock_count", label: "Out of Stock", note: "Currently unavailable", icon: PackageX },
] as const;

export function InventoryStatsCards({ stats }: { stats: InventoryStats }) {
  return (
    <div className="grid grid-cols-2 gap-2.5 md:grid-cols-3 xl:grid-cols-6">
      {items.map((item) => {
        const Icon = item.icon;
        const value = stats[item.key];
        const formatted = item.key.includes("investment") || item.key.includes("value")
          ? formatMoney(value)
          : formatNumber(value, 0);
        return (
          <Card key={item.key} className="p-3.5 shadow-sm">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[9px] font-medium text-slate-400">{item.label}</p>
                <p className="mt-1 truncate text-base font-semibold tracking-tight text-slate-900 dark:text-white">{formatted}</p>
                <p className="mt-1 text-[9px] text-slate-400">{item.note}</p>
              </div>
              <div className="grid size-8 shrink-0 place-items-center rounded-lg bg-indigo-50 text-indigo-600 dark:bg-indigo-500/10 dark:text-indigo-300">
                <Icon className="size-4" />
              </div>
            </div>
          </Card>
        );
      })}
    </div>
  );
}
