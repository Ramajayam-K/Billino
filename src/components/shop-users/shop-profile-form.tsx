"use client";

import { FormEvent, useRef, useState } from "react";
import { Camera, Save, Upload } from "lucide-react";
import { Button, Field, Input, Select } from "@/components/ui/primitives";
import { BillnivoLogo } from "@/components/ui/billnivo-logo";
import { updateShopAction } from "@/services/shop-users/mutations";
import { useBillnivo } from "@/providers/billnivo-provider";
import type { ShopProfileRecord } from "@/types/shop-users";

export function ShopProfileForm({ shop, canEdit }: { shop: ShopProfileRecord; canEdit: boolean }) {
  const { addToast } = useBillnivo();
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [preview, setPreview] = useState<string | null>(shop.logoUrl);
  const fileRef = useRef<HTMLInputElement>(null);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!canEdit) return;
    setSaving(true);
    setErrors({});
    const formData = new FormData(event.currentTarget);
    const result = await updateShopAction(formData);
    setSaving(false);
    if (!result.ok) {
      setErrors(result.fieldErrors ?? {});
      addToast(result.message, "error");
      return;
    }
    if (result.data?.logoUrl) setPreview(result.data.logoUrl);
    addToast(result.message, "success");
  };

  const fiscalLabel = shop.financialYearStart
    ? (() => {
        const start = new Date(`${shop.financialYearStart}T00:00:00`);
        if (Number.isNaN(start.getTime())) return shop.financialYearStart;
        const end = new Date(start);
        end.setFullYear(end.getFullYear() + 1);
        end.setDate(end.getDate() - 1);
        return `${start.toLocaleDateString("en-IN", { month: "short", year: "numeric" })} - ${end.toLocaleDateString("en-IN", { month: "short", year: "numeric" })}`;
      })()
    : "Not configured";

  return (
    <section className="min-w-0 border-b border-slate-200 bg-white dark:border-slate-800 dark:bg-[#081722] xl:border-b-0 xl:border-r">
      <form onSubmit={submit} className="p-4 md:p-5">
        <div className="mb-5 flex items-start justify-between gap-4">
          <div>
            <div className="mb-2 flex items-center gap-2 text-[10px] text-slate-400"><span>Settings</span><span>›</span><span>Shop &amp; Users</span><span>›</span><span className="text-slate-600 dark:text-slate-300">Shop Profile</span></div>
            <h1 className="text-xl font-semibold tracking-tight">Shop Profile</h1>
            <p className="mt-1 text-[11px] text-slate-400">Manage your shop details and business information.</p>
          </div>
          {canEdit && <Button type="submit" size="sm" loading={saving}><Save className="size-3.5" />Save Changes</Button>}
        </div>

        <div className="rounded-xl border border-slate-200 p-4 dark:border-slate-800">
          <div className="grid gap-4 lg:grid-cols-[120px_1fr]">
            <div>
              <p className="mb-2 text-[11px] font-medium text-slate-600 dark:text-slate-300">Shop Logo</p>
              <button type="button" disabled={!canEdit} onClick={() => fileRef.current?.click()} className="relative flex h-[142px] w-full flex-col items-center justify-center rounded-lg border border-dashed border-slate-300 bg-slate-50 text-center dark:border-slate-700 dark:bg-slate-950/40 disabled:cursor-default">
                {preview ? <img src={preview} alt="Shop logo" className="size-16 rounded-xl object-cover" /> : <div className="grid size-16 place-items-center rounded-xl bg-indigo-50 dark:bg-indigo-500/10"><BillnivoLogo /></div>}
                {canEdit && <span className="absolute right-2 top-2 grid size-6 place-items-center rounded-full bg-slate-900 text-white dark:bg-slate-700"><Camera className="size-3" /></span>}
                <span className="mt-3 flex items-center gap-1 text-[10px] font-medium text-slate-600 dark:text-slate-300"><Upload className="size-3" />Click to upload</span>
                <span className="mt-1 text-[8px] text-slate-400">PNG, JPG, WebP or SVG. Max 2MB</span>
              </button>
              <input ref={fileRef} name="logo" type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" className="hidden" onChange={(event) => { const file = event.target.files?.[0]; if (file) setPreview(URL.createObjectURL(file)); }} />
              <input type="hidden" name="existingLogoUrl" defaultValue={shop.logoUrl ?? ""} />
              {errors.logo && <p className="mt-1 text-[10px] text-rose-500">{errors.logo}</p>}
            </div>

            <fieldset disabled={!canEdit || saving} className="grid gap-x-3 gap-y-4 sm:grid-cols-2 xl:grid-cols-3 disabled:opacity-75">
              <Field label="Shop Name" required error={errors.name}><Input name="name" defaultValue={shop.name} /></Field>
              <Field label="Owner Name" required error={errors.ownerName}><Input name="ownerName" defaultValue={shop.ownerName} /></Field>
              <Field label="Business Type"><Select name="businessType" defaultValue={shop.businessType}><option value="">Select type</option><option>Retail</option><option>Wholesale</option><option>Service</option><option>Restaurant</option><option>Manufacturing</option><option>Other</option></Select></Field>
              <Field label="Mobile" required error={errors.mobile}><Input name="mobile" defaultValue={shop.mobile} /></Field>
              <Field label="Email" required error={errors.email}><Input name="email" type="email" defaultValue={shop.email} /></Field>
              <Field label="GST / Tax Number"><Input name="gstNumber" defaultValue={shop.gstNumber || shop.taxNumber} /></Field>
              <Field label="Address" required error={errors.address} className="sm:col-span-2"><Input name="address" defaultValue={shop.address} /></Field>
              <Field label="City" required error={errors.city}><Input name="city" defaultValue={shop.city} /></Field>
              <Field label="State" required error={errors.state}><Input name="state" defaultValue={shop.state} /></Field>
              <Field label="Country" required error={errors.country}><Input name="country" defaultValue={shop.country} /></Field>
              <Field label="PIN / Postal Code"><Input name="postalCode" defaultValue={shop.postalCode} /></Field>
              <Field label="Currency" required error={errors.currency}><Select name="currency" defaultValue={shop.currency}><option value="INR">INR - Indian Rupee (₹)</option><option value="USD">USD - US Dollar ($)</option><option value="EUR">EUR - Euro (€)</option><option value="GBP">GBP - Pound Sterling (£)</option></Select></Field>
              <Field label="Financial Year" required error={errors.financialYearStart} hint={fiscalLabel}><Input name="financialYearStart" type="date" defaultValue={shop.financialYearStart} /></Field>
              <Field label="Invoice Prefix" required error={errors.invoicePrefix}><Input name="invoicePrefix" defaultValue={shop.invoicePrefix} /></Field>
              <Field label="Timezone" className="sm:col-span-2 xl:col-span-3"><Select name="timezone" defaultValue={shop.timezone}><option value="Asia/Kolkata">(GMT+05:30) India Standard Time (Asia/Kolkata)</option><option value="Asia/Dubai">(GMT+04:00) Gulf Standard Time (Asia/Dubai)</option><option value="UTC">UTC</option></Select></Field>
              <input type="hidden" name="taxNumber" value={shop.taxNumber} />
            </fieldset>
          </div>
        </div>
      </form>
    </section>
  );
}
