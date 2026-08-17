"use client";

import {
  Save,
  X,
} from "lucide-react";
import {
  useRouter,
} from "next/navigation";
import {
  FormEvent,
  useState,
} from "react";
import type {
  ActionResult,
  Supplier,
} from "@/types/supplier-purchase";
import {
  ModuleButton,
  ModuleField,
  ModuleInput,
  ModuleSelect,
  ModuleTextarea,
  ModuleToast,
  useModuleToast,
} from "@/components/supplier-purchases/module-ui";

export function SupplierForm({
  supplier,
  action,
}: {
  supplier?: Supplier;
  action: (
    formData: FormData,
  ) => Promise<ActionResult>;
}) {
  const router = useRouter();

  const [errors, setErrors] =
    useState<Record<string, string>>({});
  const [loading, setLoading] =
    useState(false);
  const notification =
    useModuleToast();

  async function submit(
    event: FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault();

    if (loading) {
      return;
    }

    const form =
      event.currentTarget;
    const formData =
      new FormData(form);

    setLoading(true);
    setErrors({});

    const result =
      await action(formData);

    setLoading(false);

    if (!result.ok) {
      setErrors(
        result.fieldErrors ?? {},
      );
      notification.error(
        result.message,
      );
      return;
    }

    notification.success(
      result.message,
    );

    router.push("/suppliers");
    router.refresh();
  }

  return (
    <>
      <form
        onSubmit={submit}
        className="flex h-full w-full flex-col overflow-hidden border-l border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-[#102331]"
      >
        <div className="flex items-start justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800">
          <div>
            <h1 className="text-sm font-semibold">
              {supplier
                ? "Edit Supplier"
                : "Add Supplier"}
            </h1>

            <p className="mt-1 text-[10px] text-slate-400">
              Manage supplier contact,
              payment terms and opening
              balance.
            </p>
          </div>

          <button
            type="button"
            onClick={() =>
              router.back()
            }
            className="grid size-8 place-items-center rounded-md hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="size-4" />
          </button>
        </div>

        <div className="grid flex-1 gap-4 overflow-y-auto p-5 sm:grid-cols-2">
          <ModuleField
            label="Supplier Name"
            required
            error={errors.name}
          >
            <ModuleInput
              name="name"
              defaultValue={
                supplier?.name ?? ""
              }
              placeholder="Supplier name"
            />
          </ModuleField>

          <ModuleField
            label="Contact Person"
            error={
              errors.contact_person
            }
          >
            <ModuleInput
              name="contact_person"
              defaultValue={
                supplier?.contact_person ??
                ""
              }
              placeholder="Contact person"
            />
          </ModuleField>

          <ModuleField
            label="Mobile"
            required
            error={errors.mobile}
          >
            <ModuleInput
              name="mobile"
              defaultValue={
                supplier?.mobile ?? ""
              }
              placeholder="Enter mobile number"
            />
          </ModuleField>

          <ModuleField
            label="Email"
            error={errors.email}
          >
            <ModuleInput
              name="email"
              type="email"
              defaultValue={
                supplier?.email ?? ""
              }
              placeholder="supplier@example.com"
            />
          </ModuleField>

          <ModuleField
            label="GST / Tax Number"
          >
            <ModuleInput
              name="gst_number"
              defaultValue={
                supplier?.gst_number ??
                ""
              }
              placeholder="GST number"
            />
          </ModuleField>

          <ModuleField
            label="Tax Number"
          >
            <ModuleInput
              name="tax_number"
              defaultValue={
                supplier?.tax_number ??
                ""
              }
              placeholder="Optional tax ID"
            />
          </ModuleField>

          <div className="sm:col-span-2">
            <ModuleField label="Address">
              <ModuleTextarea
                name="address"
                defaultValue={
                  supplier?.address ?? ""
                }
                placeholder="Supplier address"
              />
            </ModuleField>
          </div>

          <ModuleField
            label="Opening Balance (₹)"
            error={
              errors.opening_balance
            }
          >
            <ModuleInput
              name="opening_balance"
              type="number"
              min="0"
              step="0.01"
              defaultValue={String(
                supplier?.opening_balance ??
                  "0.00",
              )}
            />
          </ModuleField>

          <ModuleField
            label="Credit Days"
            error={errors.credit_days}
          >
            <ModuleInput
              name="credit_days"
              type="number"
              min="0"
              step="1"
              defaultValue={String(
                supplier?.credit_days ??
                  0,
              )}
            />
          </ModuleField>

          <div className="sm:col-span-2">
            <ModuleField label="Notes">
              <ModuleTextarea
                name="notes"
                defaultValue={
                  supplier?.notes ?? ""
                }
                placeholder="Supplier notes"
              />
            </ModuleField>
          </div>

          <ModuleField label="Status">
            <ModuleSelect
              name="is_active"
              defaultValue={
                supplier?.is_active ===
                false
                  ? "false"
                  : "true"
              }
            >
              <option value="true">
                Active
              </option>
              <option value="false">
                Inactive
              </option>
            </ModuleSelect>
          </ModuleField>
        </div>

        <div className="flex justify-end gap-2 border-t border-slate-200 p-4 dark:border-slate-800">
          <ModuleButton
            type="button"
            variant="secondary"
            disabled={loading}
            onClick={() =>
              router.back()
            }
          >
            Cancel
          </ModuleButton>

          <ModuleButton
            type="submit"
            loading={loading}
          >
            <Save className="size-3.5" />
            {supplier
              ? "Save Changes"
              : "Save Supplier"}
          </ModuleButton>
        </div>
      </form>

      {notification.toast && (
        <ModuleToast
          {...notification.toast}
          onClose={
            notification.clear
          }
        />
      )}
    </>
  );
}
