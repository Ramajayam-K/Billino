"use client";

import { Save, X } from "lucide-react";
import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { Switch } from "@/components/ui/primitives";
import {
  InlineMessage,
  UnitButton,
  UnitField,
  UnitInput,
  UnitTextarea,
} from "@/components/units/unit-ui";
import type { UnitActionResult, UnitRecord } from "@/types/unit";

export function UnitForm({
  mode,
  unit,
  action,
}: {
  mode: "add" | "edit";
  unit?: UnitRecord;
  action: (formData: FormData) => Promise<UnitActionResult>;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [isActive, setIsActive] = useState(unit ? unit.is_active : true);
  const [message, setMessage] = useState<{
    tone: "success" | "error";
    title: string;
  } | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;

    setBusy(true);
    setErrors({});
    setMessage(null);

    try {
      const result = await action(new FormData(event.currentTarget));

      if (!result.ok) {
        setErrors(result.fieldErrors ?? {});
        setMessage({
          tone: "error",
          title: result.message || "Unable to save unit. Please try again.",
        });
        return;
      }

      setMessage({ tone: "success", title: result.message });
      router.push(result.id ? `/units/${result.id}` : "/units");
      router.refresh();
    } catch {
      setMessage({
        tone: "error",
        title: "Something went wrong. Please try again.",
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto w-full max-w-5xl p-4 sm:p-5">
      {message && (
        <div className="mb-4">
          <InlineMessage
            tone={message.tone}
            title={message.title}
            onClose={() => setMessage(null)}
          />
        </div>
      )}

      <form
        onSubmit={submit}
        className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-[#0b1d2b]"
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-4 sm:px-5 dark:border-slate-800">
          <div>
            <h1 className="text-base font-semibold">
              {mode === "add" ? "Add Unit" : "Edit Unit"}
            </h1>
            <p className="mt-1 text-[11px] text-slate-400">
              {mode === "add"
                ? "Create a measurement or selling unit for products."
                : "Update unit information and availability."}
            </p>
          </div>

          <button
            type="button"
            onClick={() => router.back()}
            className="grid size-9 place-items-center rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="size-4" />
          </button>
        </div>

        <div className="space-y-5 p-4 sm:p-6">
          <div className="grid gap-4 sm:grid-cols-2">
            <UnitField label="Unit Name" required error={errors.name}>
              <UnitInput
                name="name"
                defaultValue={unit?.name ?? ""}
                placeholder="e.g. Kilogram"
                autoFocus
              />
            </UnitField>

            <UnitField
              label="Unit Symbol / Short Name"
              required
              error={errors.short_name}
              hint="Example: KG, PCS, LTR"
            >
              <UnitInput
                name="short_name"
                defaultValue={unit?.short_name ?? ""}
                placeholder="KG"
              />
            </UnitField>
          </div>

          <UnitField label="Description" error={errors.description}>
            <UnitTextarea
              name="description"
              defaultValue={unit?.description ?? ""}
              maxLength={500}
              placeholder="Describe how this unit is used..."
            />
          </UnitField>

          <div className="flex items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-4 transition hover:border-slate-300 dark:border-slate-700 dark:bg-slate-900/30 dark:hover:border-slate-600">
            <div>
              <p className="text-xs font-semibold text-slate-800 dark:text-slate-100">Active Status</p>
              <p className="mt-1 text-[10px] text-slate-400">
                Unit will be active and visible in Product Management.
              </p>
            </div>

            <Switch
              name="is_active"
              checked={isActive}
              onCheckedChange={setIsActive}
              label="Unit active status"
            />
          </div>
        </div>

        <div className="flex flex-col-reverse gap-2 border-t border-slate-200 p-4 sm:flex-row sm:justify-end dark:border-slate-800">
          <UnitButton
            type="button"
            variant="secondary"
            disabled={busy}
            onClick={() => router.back()}
            className="w-full sm:w-auto"
          >
            Cancel
          </UnitButton>

          <UnitButton
            type="submit"
            loading={busy}
            className="w-full min-w-36 sm:w-auto"
          >
            <Save className="size-3.5" />
            {busy
              ? "Saving..."
              : mode === "add"
                ? "Save Unit"
                : "Save Changes"}
          </UnitButton>
        </div>
      </form>
    </div>
  );
}
