"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuthIdentity } from "@/components/auth/auth-provider";
import { visibleNavigation } from "@/lib/app-navigation";
import { cn } from "@/lib/utils";

export function MobileBottomNav() {
  const pathname = usePathname();
  const identity = useAuthIdentity();
  const items = visibleNavigation(identity);

  if (!identity || !items.length) return null;

  return (
    <nav
      aria-label="Mobile module navigation"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 pb-[max(env(safe-area-inset-bottom),4px)] shadow-[0_-8px_30px_rgba(15,23,42,0.08)] backdrop-blur lg:hidden dark:border-slate-800 dark:bg-[#071521]/95"
    >
      <div className="flex h-14 items-stretch gap-1 overflow-x-auto overscroll-x-contain px-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {items.map((item) => {
          const Icon = item.icon;
          const active = pathname === item.href || pathname.startsWith(`${item.href}/`);

          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "flex min-w-[68px] shrink-0 flex-col items-center justify-center gap-1 rounded-lg px-2 text-[9px] font-medium transition-colors",
                active
                  ? "bg-indigo-50 text-indigo-600 dark:bg-indigo-500/10 dark:text-violet-300"
                  : "text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800",
              )}
            >
              <Icon className="size-4" />
              <span className="max-w-[64px] truncate">{item.shortLabel}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
