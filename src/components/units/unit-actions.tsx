"use client";

import {
  Archive,
  Eye,
  MoreVertical,
  Pencil,
  Power,
  PowerOff,
  Trash2,
  X,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { InlineMessage, UnitButton } from "@/components/units/unit-ui";
import {
  deleteUnitAction,
  setUnitActiveAction,
} from "@/services/units/mutations";
import type { UnitPermissions, UnitRecord } from "@/types/unit";

type Mode = "activate" | "deactivate" | "delete" | null;

export function UnitActions({
  unit,
  permissions,
  compact = false,
}: {
  unit: UnitRecord;
  permissions: UnitPermissions;
  compact?: boolean;
}) {
  const router = useRouter();
  const ref = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<Mode>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{
    tone: "success" | "error";
    title: string;
  } | null>(null);

  useEffect(() => {
    const close = (event: MouseEvent) => {
      if (ref.current && !ref.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };

    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  async function confirm() {
    if (!mode) return;

    setBusy(true);

    try {
      const result =
        mode === "delete"
          ? await deleteUnitAction(unit.id)
          : await setUnitActiveAction(unit.id, mode === "activate");

      setMessage({
        tone: result.ok ? "success" : "error",
        title: result.message,
      });

      if (result.ok) {
        setMode(null);
        setOpen(false);
        router.refresh();
      }
    } finally {
      setBusy(false);
    }
  }

  const buttons = compact ? (
    <div className="flex flex-wrap gap-2">
      {permissions.canUpdate && (
        <Link
          href={`/units/${unit.id}/edit`}
          className="inline-flex h-9 items-center gap-2 rounded-lg bg-gradient-to-r from-indigo-600 to-violet-600 px-3 text-xs font-semibold text-white"
        >
          <Pencil className="size-3.5" />
          Edit Unit
        </Link>
      )}

      <Link
        href={`/products?unit=${unit.id}`}
        className="inline-flex h-9 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
      >
        <Eye className="size-3.5" />
        View Products
      </Link>

      {permissions.canUpdate && (
        <UnitButton
          variant={unit.is_active ? "danger" : "secondary"}
          onClick={() => setMode(unit.is_active ? "deactivate" : "activate")}
        >
          {unit.is_active ? <PowerOff className="size-3.5" /> : <Power className="size-3.5" />}
          {unit.is_active ? "Deactivate Unit" : "Activate Unit"}
        </UnitButton>
      )}
    </div>
  ) : (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        className="grid size-8 place-items-center rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
      >
        <MoreVertical className="size-4" />
      </button>

      {open && (
        <div className="absolute right-0 top-9 z-30 w-44 overflow-hidden rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl dark:border-slate-700 dark:bg-[#0d2030]">
          <Link
            href={`/units/${unit.id}`}
            className="flex items-center gap-2 rounded-lg px-3 py-2 text-[11px] hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <Eye className="size-3.5" />
            View
          </Link>

          {permissions.canUpdate && (
            <Link
              href={`/units/${unit.id}/edit`}
              className="flex items-center gap-2 rounded-lg px-3 py-2 text-[11px] hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <Pencil className="size-3.5" />
              Edit
            </Link>
          )}

          {permissions.canUpdate && (
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                setMode(unit.is_active ? "deactivate" : "activate");
              }}
              className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-[11px] hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              {unit.is_active ? <PowerOff className="size-3.5" /> : <Power className="size-3.5" />}
              {unit.is_active ? "Deactivate" : "Activate"}
            </button>
          )}

          {permissions.canDelete && (
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                setMode("delete");
              }}
              className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-[11px] text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-500/10"
            >
              <Archive className="size-3.5" />
              Delete / Archive
            </button>
          )}
        </div>
      )}
    </div>
  );

  return (
    <>
      {buttons}

      {mode && (
        <>
          <button
            type="button"
            onClick={() => !busy && setMode(null)}
            className="fixed inset-0 z-[70] bg-slate-950/40 backdrop-blur-[1px]"
          />

          <div className="fixed left-1/2 top-1/2 z-[75] w-[min(420px,calc(100vw-2rem))] -translate-x-1/2 -translate-y-1/2 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-700 dark:bg-[#0d2030]">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="text-sm font-semibold">
                  {mode === "delete"
                    ? "Delete Unit?"
                    : mode === "deactivate"
                      ? "Deactivate Unit?"
                      : "Activate Unit?"}
                </h2>

                <p className="mt-2 text-xs leading-5 text-slate-500 dark:text-slate-400">
                  {mode === "delete"
                    ? unit.product_count > 0
                      ? `This unit is currently used by ${unit.product_count} product${unit.product_count === 1 ? "" : "s"}. It will be archived instead of deleted to protect existing records.`
                      : "Are you sure you want to delete this unit? This action cannot be undone."
                    : mode === "deactivate"
                      ? "This unit will no longer be available for new product selection."
                      : "This unit will become active and available in Product Management."}
                </p>
              </div>

              <button
                type="button"
                disabled={busy}
                onClick={() => setMode(null)}
                className="grid size-8 place-items-center rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="size-4" />
              </button>
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <UnitButton
                variant="secondary"
                disabled={busy}
                onClick={() => setMode(null)}
              >
                Cancel
              </UnitButton>

              <UnitButton
                variant={mode === "activate" ? "primary" : "danger"}
                loading={busy}
                onClick={() => void confirm()}
              >
                {mode === "delete"
                  ? unit.product_count > 0
                    ? "Archive Unit"
                    : "Delete Unit"
                  : mode === "deactivate"
                    ? "Deactivate"
                    : "Activate"}
              </UnitButton>
            </div>
          </div>
        </>
      )}

      {message && (
        <div className="fixed bottom-5 right-5 z-[90] w-[min(360px,calc(100vw-2rem))]">
          <InlineMessage
            tone={message.tone}
            title={message.title}
            onClose={() => setMessage(null)}
          />
        </div>
      )}
    </>
  );
}
