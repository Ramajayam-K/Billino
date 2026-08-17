"use client";

import {
  Check,
  ChevronDown,
  LoaderCircle,
  Store,
} from "lucide-react";
import {
  useEffect,
  useRef,
  useState,
  useTransition,
} from "react";
import { useRouter } from "next/navigation";
import { useAuthIdentity } from "@/components/auth/auth-provider";
import { createClient } from "@/lib/supabase/client";
import { useBillnivo } from "@/providers/billnivo-provider";
import { setHeaderBranchAction } from "@/services/auth/branch-actions";

interface HeaderBranch {
  id: string;
  name: string;
  code: string | null;
  isMain: boolean;
}

export function HeaderBranchSelector() {
  const identity = useAuthIdentity();
  const router = useRouter();
  const { addToast } = useBillnivo();

  const ref = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [branches, setBranches] = useState<HeaderBranch[]>([]);
  const [loading, setLoading] = useState(false);
  const [pending, startTransition] = useTransition();

  const canSwitch =
    identity?.role === "owner" ||
    identity?.role === "admin";

  useEffect(() => {
    if (!canSwitch || !identity?.shopId) return;

    let cancelled = false;

    const load = async () => {
      setLoading(true);

      const supabase = createClient();

      const { data, error } = await supabase
        .from("branches")
        .select("id,name,code,is_main")
        .eq("shop_id", identity.shopId)
        .eq("is_active", true)
        .order("is_main", { ascending: false })
        .order("name");

      if (!cancelled) {
        if (error) {
          setBranches([]);
        } else {
          setBranches(
            (data ?? []).map((branch) => ({
              id: branch.id,
              name: branch.name,
              code: branch.code ?? null,
              isMain: Boolean(branch.is_main),
            })),
          );
        }

        setLoading(false);
      }
    };

    void load();

    return () => {
      cancelled = true;
    };
  }, [canSwitch, identity?.shopId]);

  useEffect(() => {
    const close = (event: MouseEvent) => {
      if (
        ref.current &&
        !ref.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    };

    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };

    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", escape);

    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", escape);
    };
  }, []);

  function choose(branchId: string | null) {
    if (pending) return;

    startTransition(async () => {
      const result = await setHeaderBranchAction(branchId);

      addToast(
        result.message,
        result.ok ? "success" : "error",
      );

      if (result.ok) {
        setOpen(false);
        router.refresh();
      }
    });
  }

  const label =
    identity?.branchName ||
    "All Branches";

  if (!canSwitch) {
    return (
      <div className="hidden h-9 max-w-52 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-[10px] text-slate-600 md:flex dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300">
        <Store className="size-3.5 shrink-0" />
        <span className="truncate">{label}</span>
      </div>
    );
  }

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        disabled={pending}
        className="flex h-9 max-w-[190px] items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-[10px] font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-900"
        aria-expanded={open}
        aria-label="Change working branch"
      >
        {pending ? (
          <LoaderCircle className="size-3.5 shrink-0 animate-spin" />
        ) : (
          <Store className="size-3.5 shrink-0" />
        )}

        <span className="truncate">{label}</span>

        <ChevronDown
          className={`size-3 shrink-0 transition ${
            open ? "rotate-180" : ""
          }`}
        />
      </button>

      {open && (
        <>
          <button
            type="button"
            className="fixed inset-0 z-40 bg-transparent md:hidden"
            onClick={() => setOpen(false)}
            aria-label="Close branch selector"
          />

          <div className="fixed left-3 right-3 top-[4.1rem] z-50 overflow-hidden rounded-2xl border border-slate-200 bg-white text-slate-900 shadow-2xl md:absolute md:left-auto md:right-0 md:top-[calc(100%+8px)] md:w-80 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100">
            <div className="border-b border-slate-100 px-4 py-3 dark:border-slate-800">
              <p className="text-xs font-semibold">Change Branch</p>
              <p className="mt-1 text-[9px] text-slate-400">
                Choose the branch you want to work with.
              </p>
            </div>

            <div className="max-h-72 overflow-y-auto p-2">
              <button
                type="button"
                disabled={pending}
                onClick={() => choose(null)}
                className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left hover:bg-slate-50 disabled:opacity-50 dark:hover:bg-slate-900"
              >
                <div className="grid size-9 place-items-center rounded-lg bg-indigo-50 text-indigo-600 dark:bg-indigo-500/10 dark:text-violet-300">
                  <Store className="size-4" />
                </div>

                <div className="min-w-0 flex-1">
                  <p className="text-[10px] font-semibold">
                    All Branches
                  </p>
                  <p className="mt-0.5 text-[9px] text-slate-400">
                    Work across the entire shop
                  </p>
                </div>

                {!identity?.branchId && (
                  <Check className="size-4 text-indigo-600 dark:text-violet-300" />
                )}
              </button>

              {loading ? (
                <div className="grid place-items-center py-8 text-slate-400">
                  <LoaderCircle className="size-5 animate-spin" />
                </div>
              ) : (
                branches.map((branch) => (
                  <button
                    type="button"
                    key={branch.id}
                    disabled={pending}
                    onClick={() => choose(branch.id)}
                    className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left hover:bg-slate-50 disabled:opacity-50 dark:hover:bg-slate-900"
                  >
                    <div className="grid size-9 place-items-center rounded-lg bg-slate-100 text-slate-600 dark:bg-slate-900 dark:text-slate-300">
                      <Store className="size-4" />
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p className="truncate text-[10px] font-semibold">
                          {branch.name}
                        </p>

                        {branch.isMain && (
                          <span className="rounded bg-indigo-50 px-1.5 py-0.5 text-[8px] font-semibold text-indigo-600 dark:bg-indigo-500/10 dark:text-violet-300">
                            Main
                          </span>
                        )}
                      </div>

                      {branch.code && (
                        <p className="mt-0.5 text-[9px] text-slate-400">
                          {branch.code}
                        </p>
                      )}
                    </div>

                    {identity?.branchId === branch.id && (
                      <Check className="size-4 text-indigo-600 dark:text-violet-300" />
                    )}
                  </button>
                ))
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
