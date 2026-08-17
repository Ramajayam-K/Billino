"use client";

import { ArrowLeft, LoaderCircle } from "lucide-react";
import { useRouter } from "next/navigation";
import { FormEvent, useState, useTransition } from "react";
import { Switch } from "@/components/ui/primitives";
import { useBillnivo } from "@/providers/billnivo-provider";
import {
  createBranchAction,
  updateBranchAction,
} from "@/services/branches/mutations";
import type {
  BranchFormValues,
  BranchRecord,
  BranchShopOption,
} from "@/types/branch";

const empty: BranchFormValues = {
  shopId: "",
  name: "",
  code: "",
  mobile: "",
  email: "",
  address: "",
  city: "",
  state: "",
  postalCode: "",
  isMain: false,
  isActive: true,
};

function Input({
  label,
  name,
  value,
  onChange,
  error,
  required,
  type = "text",
  placeholder,
}: {
  label: string;
  name: keyof BranchFormValues;
  value: string;
  onChange: (name: keyof BranchFormValues, value: string) => void;
  error?: string;
  required?: boolean;
  type?: string;
  placeholder?: string;
}) {
  return (
    <label className="block min-w-0">
      <span className="mb-1.5 block text-[10px] font-semibold text-slate-600 dark:text-slate-300">
        {label}
        {required && <span className="text-rose-500"> *</span>}
      </span>

      <input
        type={type}
        value={value}
        onChange={(event) => onChange(name, event.target.value)}
        placeholder={placeholder}
        className={`h-10 w-full rounded-md border bg-white px-3 text-[10px] text-slate-800 outline-none transition placeholder:text-slate-400 hover:border-slate-300 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/10 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500 dark:hover:border-slate-600 ${
          error
            ? "border-rose-400 dark:border-rose-500"
            : "border-slate-200 dark:border-slate-700"
        }`}
      />

      {error && (
        <span className="mt-1 block text-[9px] text-rose-500">{error}</span>
      )}
    </label>
  );
}

export function BranchForm({
  shops,
  branch,
}: {
  shops: BranchShopOption[];
  branch?: BranchRecord;
}) {
  const router = useRouter();
  const { addToast } = useBillnivo();
  const [pending, startTransition] = useTransition();
  const [errors, setErrors] = useState<Record<string, string>>({});

  const [values, setValues] = useState<BranchFormValues>(
    branch
      ? {
          shopId: branch.shopId,
          name: branch.name,
          code: branch.code,
          mobile: branch.mobile,
          email: branch.email,
          address: branch.address,
          city: branch.city,
          state: branch.state,
          postalCode: branch.postalCode,
          isMain: branch.isMain,
          isActive: branch.isActive,
        }
      : {
          ...empty,
          shopId: shops[0]?.id ?? "",
        },
  );

  const set = (name: keyof BranchFormValues, value: string | boolean) => {
    setValues((current) => ({ ...current, [name]: value }));
  };

  function submit(event: FormEvent) {
    event.preventDefault();

    startTransition(async () => {
      setErrors({});

      const result = branch
        ? await updateBranchAction(branch.id, values)
        : await createBranchAction(values);

      if (!result.ok) {
        setErrors(result.fieldErrors ?? {});
        addToast(
          result.message || "Something went wrong. Please try again.",
          "error",
        );
        return;
      }

      addToast(result.message, "success");

      router.push(
        branch
          ? `/branches/${branch.id}`
          : `/branches/${result.data?.id ?? ""}`,
      );
      router.refresh();
    });
  }

  return (
    <form
      onSubmit={submit}
      className="min-h-[calc(100vh-3.5rem)] bg-slate-50 p-4 dark:bg-[#081722] sm:p-6"
    >
      <div className="mx-auto max-w-5xl overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-[#0b1c29]">
        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-4 dark:border-slate-800 sm:px-5">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => router.back()}
              className="grid size-8 shrink-0 place-items-center rounded-md border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300 dark:hover:bg-slate-800"
              aria-label="Back"
            >
              <ArrowLeft className="size-3.5" />
            </button>

            <div className="min-w-0">
              <h1 className="truncate text-lg font-semibold text-slate-900 dark:text-white">
                {branch ? "Edit Branch" : "Add Branch"}
              </h1>
              <p className="text-[10px] text-slate-400">
                Manage branch information and access settings.
              </p>
            </div>
          </div>
        </div>

        <div className="space-y-5 p-4 sm:p-5">
          <section>
            <h2 className="mb-3 text-[11px] font-semibold text-slate-800 dark:text-slate-100">
              Shop & Branch Information
            </h2>

            <div className="grid gap-4 md:grid-cols-3">
              <label className="min-w-0">
                <span className="mb-1.5 block text-[10px] font-semibold text-slate-600 dark:text-slate-300">
                  Shop <span className="text-rose-500">*</span>
                </span>

                <select
                  value={values.shopId}
                  onChange={(event) => set("shopId", event.target.value)}
                  className={`h-10 w-full rounded-md border bg-white px-3 text-[10px] text-slate-800 outline-none transition hover:border-slate-300 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/10 dark:bg-slate-950 dark:text-slate-100 dark:hover:border-slate-600 ${
                    errors.shopId
                      ? "border-rose-400 dark:border-rose-500"
                      : "border-slate-200 dark:border-slate-700"
                  }`}
                >
                  {shops.map((shop) => (
                    <option key={shop.id} value={shop.id}>
                      {shop.name}
                    </option>
                  ))}
                </select>

                {errors.shopId && (
                  <span className="mt-1 block text-[9px] text-rose-500">
                    {errors.shopId}
                  </span>
                )}
              </label>

              <Input
                label="Branch Name"
                name="name"
                value={values.name}
                onChange={set}
                error={errors.name}
                required
                placeholder="Chennai Main Branch"
              />

              <Input
                label="Branch Code"
                name="code"
                value={values.code}
                onChange={set}
                error={errors.code}
                placeholder="CHN-01"
              />
            </div>
          </section>

          <section className="border-t border-slate-200 pt-5 dark:border-slate-800">
            <h2 className="mb-3 text-[11px] font-semibold text-slate-800 dark:text-slate-100">
              Contact Information
            </h2>

            <div className="grid gap-4 md:grid-cols-2">
              <Input
                label="Mobile Number"
                name="mobile"
                value={values.mobile}
                onChange={set}
                error={errors.mobile}
                placeholder="+91 98765 41230"
              />

              <Input
                label="Email"
                name="email"
                value={values.email}
                onChange={set}
                error={errors.email}
                type="email"
                placeholder="chennai@example.com"
              />
            </div>
          </section>

          <section className="border-t border-slate-200 pt-5 dark:border-slate-800">
            <h2 className="mb-3 text-[11px] font-semibold text-slate-800 dark:text-slate-100">
              Address
            </h2>

            <div className="grid gap-4 md:grid-cols-3">
              <div className="md:col-span-3">
                <Input
                  label="Address"
                  name="address"
                  value={values.address}
                  onChange={set}
                  error={errors.address}
                  placeholder="123, Velachery Main Road"
                />
              </div>

              <Input
                label="City"
                name="city"
                value={values.city}
                onChange={set}
                error={errors.city}
                placeholder="Chennai"
              />

              <Input
                label="State"
                name="state"
                value={values.state}
                onChange={set}
                error={errors.state}
                placeholder="Tamil Nadu"
              />

              <Input
                label="Postal Code"
                name="postalCode"
                value={values.postalCode}
                onChange={set}
                error={errors.postalCode}
                placeholder="600042"
              />
            </div>
          </section>

          <section className="border-t border-slate-200 pt-5 dark:border-slate-800">
            <h2 className="mb-3 text-[11px] font-semibold text-slate-800 dark:text-slate-100">
              Branch Settings
            </h2>

            <div className="grid gap-3 md:grid-cols-2">
              <div className="flex items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-4 transition hover:border-slate-300 dark:border-slate-700 dark:bg-slate-900/30 dark:hover:border-slate-600">
                <div>
                  <p className="text-[10px] font-semibold text-slate-800 dark:text-slate-100">
                    Set as Main Branch
                  </p>
                  <p className="mt-0.5 text-[9px] leading-4 text-slate-400">
                    {branch?.isMain
                      ? "This is already the main branch. Set another branch as main to change it."
                      : "This branch will be set as the main branch."}
                  </p>
                </div>

                <Switch
                  size="sm"
                  checked={values.isMain}
                  disabled={Boolean(branch?.isMain)}
                  onCheckedChange={(checked) => set("isMain", checked)}
                  label="Set as main branch"
                />
              </div>

              <div className="flex items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-4 transition hover:border-slate-300 dark:border-slate-700 dark:bg-slate-900/30 dark:hover:border-slate-600">
                <div>
                  <p className="text-[10px] font-semibold text-slate-800 dark:text-slate-100">
                    Active Status
                  </p>
                  <p className="mt-0.5 text-[9px] leading-4 text-slate-400">
                    Branch will be active and visible in the system.
                  </p>
                </div>

                <Switch
                  size="sm"
                  checked={values.isActive}
                  onCheckedChange={(checked) => set("isActive", checked)}
                  label="Branch active status"
                />
              </div>
            </div>
          </section>
        </div>

        <div className="flex flex-col-reverse gap-2 border-t border-slate-200 px-4 py-4 dark:border-slate-800 sm:flex-row sm:justify-end sm:px-5">
          <button
            type="button"
            onClick={() => router.back()}
            className="h-10 rounded-md border border-slate-200 bg-white px-5 text-[10px] font-medium text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-800 sm:h-9"
          >
            Cancel
          </button>

          <button
            disabled={pending}
            className="inline-flex h-10 items-center justify-center gap-2 rounded-md bg-gradient-to-r from-indigo-600 to-violet-600 px-5 text-[10px] font-semibold text-white transition hover:from-indigo-700 hover:to-violet-700 disabled:opacity-60 dark:hover:from-indigo-500 dark:hover:to-violet-500 sm:h-9"
          >
            {pending && <LoaderCircle className="size-3 animate-spin" />}
            {pending ? "Saving..." : branch ? "Update Branch" : "Add Branch"}
          </button>
        </div>
      </div>
    </form>
  );
}
