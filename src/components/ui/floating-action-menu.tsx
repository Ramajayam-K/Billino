"use client";

import {
  ReactNode,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { cn } from "@/lib/utils";

interface FloatingActionMenuProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  trigger: ReactNode;
  children: ReactNode;
  width?: number;
  align?: "start" | "end";
  className?: string;
}

export function FloatingActionMenu({
  open,
  onOpenChange,
  trigger,
  children,
  width = 192,
  align = "end",
  className,
}: FloatingActionMenuProps) {
  const anchorRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const [mounted, setMounted] = useState(false);
  const [position, setPosition] = useState({ top: 0, left: 0 });

  useEffect(() => setMounted(true), []);

  useLayoutEffect(() => {
    if (!open) return;

    const update = () => {
      const anchor = anchorRef.current?.getBoundingClientRect();
      if (!anchor) return;

      const menuHeight = menuRef.current?.offsetHeight ?? 220;
      const gap = 6;
      const viewportPadding = 8;
      const shouldOpenAbove =
        anchor.bottom + gap + menuHeight > window.innerHeight - viewportPadding &&
        anchor.top - gap - menuHeight >= viewportPadding;

      const top = shouldOpenAbove
        ? Math.max(viewportPadding, anchor.top - menuHeight - gap)
        : Math.min(window.innerHeight - menuHeight - viewportPadding, anchor.bottom + gap);

      const preferredLeft =
        align === "end" ? anchor.right - width : anchor.left;
      const left = Math.min(
        Math.max(viewportPadding, preferredLeft),
        window.innerWidth - width - viewportPadding,
      );

      setPosition({ top, left });
    };

    update();
    const frame = window.requestAnimationFrame(update);
    window.addEventListener("resize", update);
    window.addEventListener("scroll", update, true);

    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener("resize", update);
      window.removeEventListener("scroll", update, true);
    };
  }, [open, width, align]);

  useEffect(() => {
    if (!open) return;

    const onPointerDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (anchorRef.current?.contains(target) || menuRef.current?.contains(target)) return;
      onOpenChange(false);
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onOpenChange(false);
    };

    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open, onOpenChange]);

  return (
    <>
      <div ref={anchorRef} className="inline-flex">{trigger}</div>

      {mounted && open
        ? createPortal(
            <div
              ref={menuRef}
              role="menu"
              style={{
                position: "fixed",
                top: position.top,
                left: position.left,
                width,
              }}
              className={cn(
                "z-[120] overflow-hidden rounded-xl border border-slate-200 bg-white p-1.5 text-left text-slate-800 shadow-2xl shadow-slate-950/15",
                "dark:border-slate-700 dark:bg-[#0d2030] dark:text-slate-100 dark:shadow-black/40",
                className,
              )}
            >
              {children}
            </div>,
            document.body,
          )
        : null}
    </>
  );
}

export const floatingMenuItemClass =
  "flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-[11px] text-slate-700 transition hover:bg-slate-100 focus-visible:bg-slate-100 focus-visible:outline-none dark:text-slate-200 dark:hover:bg-slate-800 dark:focus-visible:bg-slate-800";

export const floatingMenuDangerClass =
  "flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-[11px] text-rose-600 transition hover:bg-rose-50 focus-visible:bg-rose-50 focus-visible:outline-none dark:text-rose-400 dark:hover:bg-rose-500/10 dark:focus-visible:bg-rose-500/10";
