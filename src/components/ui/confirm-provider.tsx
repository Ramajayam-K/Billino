"use client";

import {
  createContext,
  ReactNode,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
} from "react";
import { AlertTriangle, Info, ShieldAlert, X } from "lucide-react";
import { Button } from "@/components/ui/primitives";

export type ConfirmTone = "danger" | "warning" | "info";

export interface ConfirmOptions {
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: ConfirmTone;
}

type ConfirmFn = (options: ConfirmOptions) => Promise<boolean>;

const ConfirmContext = createContext<ConfirmFn | null>(null);

export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [options, setOptions] = useState<ConfirmOptions | null>(null);
  const resolver = useRef<((value: boolean) => void) | null>(null);

  const confirm = useCallback<ConfirmFn>((next) => {
    resolver.current?.(false);
    setOptions(next);
    return new Promise<boolean>((resolve) => {
      resolver.current = resolve;
    });
  }, []);

  const close = useCallback((value: boolean) => {
    resolver.current?.(value);
    resolver.current = null;
    setOptions(null);
  }, []);

  const value = useMemo(() => confirm, [confirm]);

  return (
    <ConfirmContext.Provider value={value}>
      {children}
      {options ? <ConfirmOverlay options={options} onClose={close} /> : null}
    </ConfirmContext.Provider>
  );
}

export function useConfirm() {
  const context = useContext(ConfirmContext);
  if (!context) throw new Error("useConfirm must be used inside ConfirmProvider.");
  return context;
}

function ConfirmOverlay({
  options,
  onClose,
}: {
  options: ConfirmOptions;
  onClose: (value: boolean) => void;
}) {
  const tone = options.tone ?? "warning";
  const Icon = tone === "danger" ? ShieldAlert : tone === "info" ? Info : AlertTriangle;
  const iconClass =
    tone === "danger"
      ? "bg-rose-50 text-rose-600 dark:bg-rose-500/10 dark:text-rose-300"
      : tone === "info"
        ? "bg-sky-50 text-sky-600 dark:bg-sky-500/10 dark:text-sky-300"
        : "bg-amber-50 text-amber-600 dark:bg-amber-500/10 dark:text-amber-300";

  return (
    <div className="fixed inset-0 z-[150] grid place-items-end bg-slate-950/55 p-2 backdrop-blur-[2px] sm:place-items-center sm:p-4">
      <section className="w-full rounded-2xl border border-slate-200 bg-white text-slate-900 shadow-2xl sm:max-w-md dark:border-slate-700 dark:bg-[#0d2030] dark:text-slate-100">
        <div className="flex items-start gap-3 p-4 sm:p-5">
          <div className={`grid size-10 shrink-0 place-items-center rounded-full ${iconClass}`}>
            <Icon className="size-5" />
          </div>

          <div className="min-w-0 flex-1">
            <h2 className="text-sm font-semibold text-slate-950 dark:text-white">{options.title}</h2>
            <p className="mt-1 text-[11px] leading-5 text-slate-500 dark:text-slate-400">{options.description}</p>
          </div>

          <button
            type="button"
            onClick={() => onClose(false)}
            className="grid size-8 shrink-0 place-items-center rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
            aria-label="Close confirmation"
          >
            <X className="size-4" />
          </button>
        </div>

        <div className="flex flex-col-reverse gap-2 border-t border-slate-200 p-3 min-[430px]:flex-row min-[430px]:justify-end dark:border-slate-800 sm:p-4">
          <Button type="button" variant="secondary" onClick={() => onClose(false)}>
            {options.cancelLabel ?? "Cancel"}
          </Button>
          <Button type="button" variant={tone === "danger" ? "danger" : "primary"} onClick={() => onClose(true)}>
            {options.confirmLabel ?? "Confirm"}
          </Button>
        </div>
      </section>
    </div>
  );
}
