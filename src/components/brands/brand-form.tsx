"use client";

import {
  ImagePlus,
  Save,
  X,
} from "lucide-react";
import {
  FormEvent,
  useRef,
  useState,
} from "react";
import {
  useRouter,
} from "next/navigation";
import { Switch } from "@/components/ui/primitives";
import {
  BrandButton,
  BrandField,
  BrandInput,
  BrandLogo,
  BrandTextarea,
  InlineMessage,
} from "@/components/brands/brand-ui";
import type {
  BrandActionResult,
  BrandListItem,
} from "@/types/brand";

export function BrandForm({
  mode,
  brand,
  action,
}: {
  mode: "add" | "edit";
  brand?: BrandListItem;
  action: (
    formData: FormData,
  ) => Promise<BrandActionResult>;
}) {
  const router = useRouter();

  const fileRef =
    useRef<HTMLInputElement>(null);

  const [busy, setBusy] =
    useState(false);

  const [errors, setErrors] =
    useState<
      Record<string, string>
    >({});

  const [isActive, setIsActive] =
    useState(brand ? brand.is_active : true);

  const [preview, setPreview] =
    useState(
      brand?.logo_url ?? "",
    );

  const [selectedFile, setSelectedFile] =
    useState<File | null>(null);

  const [message, setMessage] =
    useState<{
      tone:
        | "success"
        | "error";
      title: string;
    } | null>(null);

  function pickLogo(
    file: File | undefined,
  ) {
    if (!file) return;

    if (
      file.size >
      2 * 1024 * 1024
    ) {
      setMessage({
        tone: "error",
        title:
          "Brand logo must be 2 MB or smaller.",
      });

      return;
    }

    const allowed = [
      "image/jpeg",
      "image/png",
      "image/webp",
      "image/svg+xml",
    ];

    if (
      !allowed.includes(
        file.type,
      )
    ) {
      setMessage({
        tone: "error",
        title:
          "Brand logo must be PNG, JPG, WEBP or SVG.",
      });

      return;
    }

    setSelectedFile(file);

    if (
      file.type ===
      "image/svg+xml"
    ) {
      setPreview(
        URL.createObjectURL(
          file,
        ),
      );

      return;
    }

    setPreview(
      URL.createObjectURL(file),
    );
  }

  async function submit(
    event: FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault();

    if (busy) return;

    setBusy(true);
    setErrors({});
    setMessage(null);

    try {
      const formData =
        new FormData(
          event.currentTarget,
        );

      formData.set(
        "_mode",
        mode,
      );

      if (selectedFile) {
        formData.set(
          "logo",
          selectedFile,
        );
      }

      const result =
        await action(formData);

      if (!result.ok) {
        setErrors(
          result.fieldErrors ?? {},
        );

        setMessage({
          tone: "error",
          title:
            result.message ||
            "Unable to save brand. Please try again.",
        });

        return;
      }

      setMessage({
        tone: "success",
        title:
          result.message,
      });

      router.push(
        result.id
          ? `/brands/${result.id}`
          : "/brands",
      );

      router.refresh();
    } catch {
      setMessage({
        tone: "error",
        title:
          "Something went wrong. Please try again.",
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
            onClose={() =>
              setMessage(null)
            }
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
              {mode === "add"
                ? "Add Brand"
                : "Edit Brand"}
            </h1>

            <p className="mt-1 text-[11px] text-slate-400">
              {mode === "add"
                ? "Create a product brand for your current shop."
                : "Update brand information and availability."}
            </p>
          </div>

          <button
            type="button"
            onClick={() =>
              router.back()
            }
            className="grid size-9 place-items-center rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
            aria-label="Close"
          >
            <X className="size-4" />
          </button>
        </div>

        <div className="grid gap-0 lg:grid-cols-[1fr_320px]">
          <div className="space-y-5 p-4 sm:p-5 lg:border-r lg:border-slate-200 dark:lg:border-slate-800">
            <div className="grid gap-4 sm:grid-cols-2">
              <BrandField
                label="Brand Name"
                required
                error={
                  errors.name
                }
              >
                <BrandInput
                  name="name"
                  defaultValue={
                    brand?.name ?? ""
                  }
                  placeholder="e.g. Samsung"
                  autoFocus
                />
              </BrandField>

              <BrandField
                label="Brand Code"
                error={
                  errors.code
                }
                hint="Optional. Example: SAMSUNG"
              >
                <BrandInput
                  name="code"
                  defaultValue={
                    brand?.code ?? ""
                  }
                  placeholder="SAMSUNG"
                />
              </BrandField>
            </div>

            <BrandField
              label="Description"
              error={
                errors.description
              }
            >
              <BrandTextarea
                name="description"
                defaultValue={
                  brand?.description ??
                  ""
                }
                maxLength={500}
                placeholder="Describe this brand..."
              />
            </BrandField>

            <div className="flex items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-4 transition hover:border-slate-300 dark:border-slate-700 dark:bg-slate-900/30 dark:hover:border-slate-600">
              <div>
                <p className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                  Active Status
                </p>

                <p className="mt-1 text-[10px] text-slate-400">
                  Brand will be visible in Product Management.
                </p>
              </div>

              <Switch
                name="is_active"
                checked={isActive}
                onCheckedChange={setIsActive}
                label="Brand active status"
              />
            </div>
          </div>

          <div className="border-t border-slate-200 p-4 sm:p-5 lg:border-t-0 dark:border-slate-800">
            <BrandField
              label="Brand Logo"
              hint="PNG, JPG, WEBP or SVG. Maximum 2 MB."
            >
              <button
                type="button"
                onClick={() =>
                  fileRef.current?.click()
                }
                className="flex min-h-64 w-full flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-5 text-center transition hover:border-indigo-400 hover:bg-indigo-50/30 dark:border-slate-700 dark:bg-slate-950/30 dark:hover:bg-indigo-500/5"
              >
                {preview ? (
                  <>
                    <BrandLogo
                      name={
                        brand?.name ||
                        "Brand"
                      }
                      url={preview}
                      size="lg"
                    />

                    <p className="mt-4 text-xs font-semibold text-indigo-600 dark:text-violet-300">
                      Change Logo
                    </p>
                  </>
                ) : (
                  <>
                    <div className="grid size-14 place-items-center rounded-2xl bg-indigo-50 text-indigo-600 dark:bg-indigo-500/10 dark:text-violet-300">
                      <ImagePlus className="size-6" />
                    </div>

                    <p className="mt-4 text-xs font-semibold">
                      Upload Brand Logo
                    </p>

                    <p className="mt-1 text-[10px] text-slate-400">
                      Click to choose a file
                    </p>
                  </>
                )}
              </button>

              <input
                ref={fileRef}
                type="file"
                name="logo"
                accept="image/png,image/jpeg,image/webp,image/svg+xml"
                className="hidden"
                onChange={(event) =>
                  pickLogo(
                    event.target
                      .files?.[0],
                  )
                }
              />
            </BrandField>
          </div>
        </div>

        <div className="flex flex-col-reverse gap-2 border-t border-slate-200 p-4 sm:flex-row sm:justify-end dark:border-slate-800">
          <BrandButton
            type="button"
            variant="secondary"
            disabled={busy}
            onClick={() =>
              router.back()
            }
            className="w-full sm:w-auto"
          >
            Cancel
          </BrandButton>

          <BrandButton
            type="submit"
            loading={busy}
            className="w-full min-w-36 sm:w-auto"
          >
            <Save className="size-3.5" />
            {busy
              ? mode === "add"
                ? "Saving..."
                : "Updating..."
              : mode === "add"
                ? "Save Brand"
                : "Save Changes"}
          </BrandButton>
        </div>
      </form>
    </div>
  );
}
