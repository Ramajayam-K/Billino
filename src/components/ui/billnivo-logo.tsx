import { cn } from "@/lib/utils";

export function BillnivoLogo({
  compact = false,
  className,
}: {
  compact?: boolean;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex items-center gap-2",
        className
      )}
    >
      <div className="grid size-8 shrink-0 place-items-center rounded-lg bg-gradient-to-br from-indigo-500 to-violet-600 shadow-sm">
        <div className="flex size-5 -rotate-12 items-center justify-center rounded-[5px] border-2 border-white">
          <span className="rotate-12 text-[11px] font-black leading-none text-white">
            B
          </span>
        </div>
      </div>

      {!compact && (
        <span className="text-xl font-bold tracking-tight text-slate-950 dark:text-white">
          Billnivo
        </span>
      )}
    </div>
  );
}