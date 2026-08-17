import type { TrendPoint } from "@/types/profit-loss";
import { PLCard } from "./profit-loss-ui";

function points(values: number[], width = 520, height = 170) {
  const max = Math.max(...values.map(Math.abs), 1);
  const min = Math.min(...values, 0);
  const range = Math.max(max - min, 1);
  return values.map((value, i) => {
    const x = values.length <= 1 ? width / 2 : (i / (values.length - 1)) * width;
    const y = height - ((value - min) / range) * (height - 20) - 10;
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  }).join(" ");
}

export function TrendChart({ title, data, field }: { title: string; data: TrendPoint[]; field: "revenue" | "grossProfit" | "netProfit" }) {
  const values = data.map((p) => p[field]);
  return <PLCard className="p-4"><div className="mb-3 flex items-center justify-between"><h3 className="text-xs font-semibold">{title}</h3><span className="text-[9px] text-slate-400">{data.length} periods</span></div>{data.length === 0 ? <div className="grid h-44 place-items-center text-xs text-slate-400">No trend data</div> : <><svg viewBox="0 0 520 170" className="h-44 w-full" role="img" aria-label={title}><line x1="0" y1="160" x2="520" y2="160" stroke="currentColor" className="text-slate-200 dark:text-slate-800"/><polyline fill="none" stroke="currentColor" strokeWidth="3" className="text-indigo-500" points={points(values)} /></svg><div className="flex justify-between text-[8px] text-slate-400"><span>{data[0]?.label}</span><span>{data[Math.floor(data.length / 2)]?.label}</span><span>{data[data.length - 1]?.label}</span></div></>}</PLCard>;
}
