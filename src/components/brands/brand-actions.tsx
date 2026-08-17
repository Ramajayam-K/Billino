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
import {
  useEffect,
  useRef,
  useState,
} from "react";
import { useRouter } from "next/navigation";
import {
  BrandButton,
  InlineMessage,
} from "@/components/brands/brand-ui";
import {
  deleteBrandAction,
  setBrandActiveAction,
} from "@/services/brands/mutations";
import type {
  BrandListItem,
  BrandPermissions,
} from "@/types/brand";

type ConfirmMode =
  | "activate"
  | "deactivate"
  | "delete"
  | null;

export function BrandActions({
  brand,
  permissions,
  compact = false,
}: {
  brand: BrandListItem;
  permissions: BrandPermissions;
  compact?: boolean;
}) {
  const router = useRouter();

  const [open, setOpen] =
    useState(false);

  const [mode, setMode] =
    useState<ConfirmMode>(null);

  const [busy, setBusy] =
    useState(false);

  const [message, setMessage] =
    useState<{
      tone: "success" | "error";
      title: string;
    } | null>(null);

  const ref =
    useRef<HTMLDivElement>(null);

  useEffect(() => {
    const close = (
      event: MouseEvent,
    ) => {
      if (
        ref.current &&
        !ref.current.contains(
          event.target as Node,
        )
      ) {
        setOpen(false);
      }
    };

    document.addEventListener(
      "mousedown",
      close,
    );

    return () =>
      document.removeEventListener(
        "mousedown",
        close,
      );
  }, []);

  async function confirm() {
    if (!mode) return;

    setBusy(true);

    try {
      const result =
        mode === "delete"
          ? await deleteBrandAction(
              brand.id,
            )
          : await setBrandActiveAction(
              brand.id,
              mode === "activate",
            );

      setMessage({
        tone: result.ok
          ? "success"
          : "error",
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

  if (compact) {
    return (
      <>
        <div className="flex flex-wrap gap-2">
          {permissions.canUpdate && (
            <Link
              href={`/brands/${brand.id}/edit`}
              className="inline-flex h-9 items-center gap-2 rounded-lg bg-gradient-to-r from-indigo-600 to-violet-600 px-3 text-xs font-semibold text-white"
            >
              <Pencil className="size-3.5" />
              Edit Brand
            </Link>
          )}

          {permissions.canUpdate && (
            <BrandButton
              variant="secondary"
              onClick={() =>
                setMode(
                  brand.is_active
                    ? "deactivate"
                    : "activate",
                )
              }
            >
              {brand.is_active ? (
                <PowerOff className="size-3.5" />
              ) : (
                <Power className="size-3.5" />
              )}
              {brand.is_active
                ? "Deactivate"
                : "Activate"}
            </BrandButton>
          )}

          {permissions.canDelete && (
            <BrandButton
              variant="danger"
              onClick={() =>
                setMode("delete")
              }
            >
              <Trash2 className="size-3.5" />
              Delete / Archive
            </BrandButton>
          )}
        </div>

        <ConfirmationDialog
          brand={brand}
          mode={mode}
          busy={busy}
          onClose={() =>
            !busy && setMode(null)
          }
          onConfirm={() =>
            void confirm()
          }
        />

        {message && (
          <div className="fixed bottom-5 right-5 z-[90] w-[min(360px,calc(100vw-2rem))]">
            <InlineMessage
              tone={message.tone}
              title={message.title}
              onClose={() =>
                setMessage(null)
              }
            />
          </div>
        )}
      </>
    );
  }

  return (
    <>
      <div
        ref={ref}
        className="relative"
      >
        <button
          type="button"
          onClick={() =>
            setOpen(
              (value) => !value,
            )
          }
          className="grid size-8 place-items-center rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
          aria-label="Brand actions"
        >
          <MoreVertical className="size-4" />
        </button>

        {open && (
          <div className="absolute right-0 top-9 z-30 w-44 overflow-hidden rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl dark:border-slate-700 dark:bg-[#0d2030]">
            <Link
              href={`/brands/${brand.id}`}
              className="flex items-center gap-2 rounded-lg px-3 py-2 text-[11px] hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <Eye className="size-3.5" />
              View
            </Link>

            {permissions.canUpdate && (
              <Link
                href={`/brands/${brand.id}/edit`}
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
                  setMode(
                    brand.is_active
                      ? "deactivate"
                      : "activate",
                  );
                }}
                className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-[11px] hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                {brand.is_active ? (
                  <PowerOff className="size-3.5" />
                ) : (
                  <Power className="size-3.5" />
                )}
                {brand.is_active
                  ? "Deactivate"
                  : "Activate"}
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

      <ConfirmationDialog
        brand={brand}
        mode={mode}
        busy={busy}
        onClose={() =>
          !busy && setMode(null)
        }
        onConfirm={() =>
          void confirm()
        }
      />

      {message && (
        <div className="fixed bottom-5 right-5 z-[90] w-[min(360px,calc(100vw-2rem))]">
          <InlineMessage
            tone={message.tone}
            title={message.title}
            onClose={() =>
              setMessage(null)
            }
          />
        </div>
      )}
    </>
  );
}

function ConfirmationDialog({
  brand,
  mode,
  busy,
  onClose,
  onConfirm,
}: {
  brand: BrandListItem;
  mode: ConfirmMode;
  busy: boolean;
  onClose: () => void;
  onConfirm: () => void;
}) {
  if (!mode) return null;

  const title =
    mode === "delete"
      ? "Delete Brand?"
      : mode === "deactivate"
        ? "Deactivate Brand?"
        : "Activate Brand?";

  const description =
    mode === "delete"
      ? brand.product_count > 0
        ? `This brand is currently used by ${brand.product_count} product${brand.product_count === 1 ? "" : "s"}. It will be archived instead of deleted to protect existing product records.`
        : "Are you sure you want to delete this brand? This action cannot be undone."
      : mode === "deactivate"
        ? "This brand will no longer be available for new product selection."
        : "This brand will become active and available in Product Management.";

  return (
    <>
      <button
        type="button"
        onClick={onClose}
        className="fixed inset-0 z-[70] bg-slate-950/40 backdrop-blur-[1px]"
        aria-label="Close confirmation"
      />

      <div className="fixed left-1/2 top-1/2 z-[75] w-[min(420px,calc(100vw-2rem))] -translate-x-1/2 -translate-y-1/2 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-700 dark:bg-[#0d2030]">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-sm font-semibold">
              {title}
            </h2>

            <p className="mt-2 text-xs leading-5 text-slate-500 dark:text-slate-400">
              {description}
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            className="grid size-8 shrink-0 place-items-center rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="size-4" />
          </button>
        </div>

        <div className="mt-5 flex justify-end gap-2">
          <BrandButton
            type="button"
            variant="secondary"
            disabled={busy}
            onClick={onClose}
          >
            Cancel
          </BrandButton>

          <BrandButton
            type="button"
            variant={
              mode === "activate"
                ? "primary"
                : "danger"
            }
            loading={busy}
            onClick={onConfirm}
          >
            {mode === "delete"
              ? brand.product_count > 0
                ? "Archive Brand"
                : "Delete Brand"
              : mode === "deactivate"
                ? "Deactivate"
                : "Activate"}
          </BrandButton>
        </div>
      </div>
    </>
  );
}
