"use client";

import { Building2, Upload, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { FormEvent, useMemo, useRef, useState, useTransition } from "react";
import { Button, Field, Input, Select, Textarea } from "@/components/ui/primitives";
import { useBillnivo } from "@/providers/billnivo-provider";
import { createShopAction, updateShopAction } from "@/services/shops/mutations";
import type { ShopFormValues, ShopRecord } from "@/types/shop";
import { BUSINESS_TYPE_OPTIONS, CURRENCY_OPTIONS, emptyShopValues, SHOP_STATUS_OPTIONS, TIMEZONE_OPTIONS } from "@/validations/shop";

function fromShop(shop?: ShopRecord | null): ShopFormValues {
  if (!shop) return emptyShopValues();
  return {
    name: shop.name,
    ownerName: shop.ownerName,
    businessType: shop.businessType,
    mobile: shop.mobile,
    email: shop.email,
    gstNumber: shop.gstNumber,
    taxNumber: shop.taxNumber,
    address: shop.address,
    city: shop.city,
    state: shop.state,
    country: shop.country,
    postalCode: shop.postalCode,
    currency: shop.currency,
    financialYearStart: shop.financialYearStart,
    invoicePrefix: shop.invoicePrefix,
    timezone: shop.timezone,
    status: shop.status,
    existingLogoUrl: shop.logoUrl,
  };
}

export function ShopForm({ shop }: { shop?: ShopRecord | null }) {
  const router = useRouter();
  const { addToast } = useBillnivo();
  const initial = useMemo(() => fromShop(shop), [shop]);
  const [values, setValues] = useState(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState("");
  const [preview, setPreview] = useState<string | null>(shop?.logoUrl ?? null);
  const [logo, setLogo] = useState<File | null>(null);
  const [pending, startTransition] = useTransition();
  const fileRef = useRef<HTMLInputElement>(null);

  const set = (key: keyof ShopFormValues, value: string) => {
    setValues((current) => ({ ...current, [key]: value }));
    setErrors((current) => ({ ...current, [key]: "" }));
  };

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError("");
    startTransition(async () => {
      const result = shop ? await updateShopAction(shop.id, values, logo) : await createShopAction(values, logo);
      if (!result.ok) {
        setFormError(result.message || "Something went wrong. Please try again.");
        setErrors(result.fieldErrors ?? {});
        addToast(result.message || "Something went wrong. Please try again.", "error");
        return;
      }
      addToast(result.message, "success");
      const id = shop?.id ?? result.data?.id;
      router.push(id ? `/shops/${id}` : "/shops");
      router.refresh();
    });
  }

  return (
    <div className="fixed inset-0 z-[70] bg-slate-950/35 backdrop-blur-[1px]" onMouseDown={(event) => { if (event.target === event.currentTarget && !pending) router.push("/shops"); }}>
      <aside className="ml-auto flex h-full w-full max-w-[760px] flex-col border-l border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-[#0b1c29]">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800"><div><h1 className="text-sm font-semibold">{shop ? "Edit Shop" : "Add Shop"}</h1><p className="mt-0.5 text-[10px] text-slate-400">{shop ? "Update business, contact and billing settings." : "Create a new Billnivo shop profile."}</p></div><button type="button" onClick={() => router.push(shop ? `/shops/${shop.id}` : "/shops")} disabled={pending} className="grid size-8 place-items-center rounded-md hover:bg-slate-100 dark:hover:bg-slate-800" aria-label="Close"><X className="size-4" /></button></div>
        <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
          <div className="flex-1 overflow-y-auto p-5">
            {formError && <div className="mb-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">{formError}</div>}
            <section><h2 className="text-[11px] font-semibold">Business Information</h2><div className="mt-3 grid gap-4 sm:grid-cols-2 xl:grid-cols-3"><Field label="Shop Name" required error={errors.name}><Input value={values.name} onChange={(e) => set("name", e.target.value)} placeholder="Enter shop name" /></Field><Field label="Owner Name"><Input value={values.ownerName} onChange={(e) => set("ownerName", e.target.value)} placeholder="Enter owner name" /></Field><Field label="Business Type"><Select value={values.businessType} onChange={(e) => set("businessType", e.target.value)}><option value="">Select business type</option>{BUSINESS_TYPE_OPTIONS.map((item) => <option key={item}>{item}</option>)}</Select></Field></div></section>
            <section className="mt-5 border-t border-slate-100 pt-5 dark:border-slate-800"><h2 className="text-[11px] font-semibold">Shop Logo</h2><div className="mt-3 flex items-center gap-4"><button type="button" onClick={() => fileRef.current?.click()} className="grid size-24 place-items-center overflow-hidden rounded-xl border border-dashed border-slate-300 bg-slate-50 text-slate-400 dark:border-slate-700 dark:bg-slate-950/40">{preview ? <img src={preview} alt="Shop logo preview" className="size-full object-cover" /> : <div className="text-center"><Building2 className="mx-auto size-6" /><span className="mt-1 block text-[9px]">Upload logo</span></div>}</button><div><Button type="button" variant="secondary" size="sm" onClick={() => fileRef.current?.click()}><Upload className="size-3.5" />Upload logo</Button><p className="mt-2 text-[9px] text-slate-400">PNG, JPG, WebP or SVG. Up to 2 MB.</p>{errors.logo && <p className="mt-1 text-[10px] text-rose-500">{errors.logo}</p>}</div><input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" className="hidden" onChange={(e) => { const file = e.target.files?.[0] ?? null; setLogo(file); if (file) setPreview(URL.createObjectURL(file)); }} /></div></section>
            <section className="mt-5 border-t border-slate-100 pt-5 dark:border-slate-800"><h2 className="text-[11px] font-semibold">Contact Information</h2><div className="mt-3 grid gap-4 sm:grid-cols-2"><Field label="Mobile" error={errors.mobile}><Input value={values.mobile} onChange={(e) => set("mobile", e.target.value)} placeholder="+91 98765 43210" /></Field><Field label="Email" error={errors.email}><Input type="email" value={values.email} onChange={(e) => set("email", e.target.value)} placeholder="example@domain.com" /></Field></div></section>
            <section className="mt-5 border-t border-slate-100 pt-5 dark:border-slate-800"><h2 className="text-[11px] font-semibold">Tax Information</h2><div className="mt-3 grid gap-4 sm:grid-cols-2"><Field label="GST Number" error={errors.gstNumber}><Input value={values.gstNumber} onChange={(e) => set("gstNumber", e.target.value)} placeholder="27ABCDE1234F1Z5" /></Field><Field label="Tax Number"><Input value={values.taxNumber} onChange={(e) => set("taxNumber", e.target.value)} placeholder="Enter tax number" /></Field></div></section>
            <section className="mt-5 border-t border-slate-100 pt-5 dark:border-slate-800"><h2 className="text-[11px] font-semibold">Address</h2><div className="mt-3 grid gap-4 sm:grid-cols-2"><Field label="Address" className="sm:col-span-2"><Textarea value={values.address} onChange={(e) => set("address", e.target.value)} placeholder="Enter full address" className="min-h-20" /></Field><Field label="City"><Input value={values.city} onChange={(e) => set("city", e.target.value)} /></Field><Field label="State"><Input value={values.state} onChange={(e) => set("state", e.target.value)} /></Field><Field label="Country" required error={errors.country}><Input value={values.country} onChange={(e) => set("country", e.target.value)} /></Field><Field label="Postal Code" error={errors.postalCode}><Input value={values.postalCode} onChange={(e) => set("postalCode", e.target.value)} /></Field></div></section>
            <section className="mt-5 border-t border-slate-100 pt-5 dark:border-slate-800"><h2 className="text-[11px] font-semibold">Billing Settings</h2><div className="mt-3 grid gap-4 sm:grid-cols-2 xl:grid-cols-4"><Field label="Currency" required><Select value={values.currency} onChange={(e) => set("currency", e.target.value)}>{CURRENCY_OPTIONS.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}</Select></Field><Field label="Financial Year Start"><Select value={values.financialYearStart} onChange={(e) => set("financialYearStart", e.target.value)}>{["January","April","July","October"].map((month) => <option key={month}>{month}</option>)}</Select></Field><Field label="Invoice Prefix" required error={errors.invoicePrefix}><Input value={values.invoicePrefix} onChange={(e) => set("invoicePrefix", e.target.value)} /></Field><Field label="Timezone" required error={errors.timezone}><Select value={values.timezone} onChange={(e) => set("timezone", e.target.value)}>{TIMEZONE_OPTIONS.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}</Select></Field></div></section>
            <section className="mt-5 border-t border-slate-100 pt-5 dark:border-slate-800"><h2 className="text-[11px] font-semibold">Status</h2><div className="mt-3 flex flex-wrap gap-5">{SHOP_STATUS_OPTIONS.map((item) => <label key={item.value} className="flex items-center gap-2 text-xs"><input type="radio" name="status" value={item.value} checked={values.status === item.value} onChange={() => set("status", item.value)} className="accent-indigo-600" />{item.label}</label>)}</div>{errors.status && <p className="mt-1 text-[10px] text-rose-500">{errors.status}</p>}</section>
          </div>
          <div className="grid grid-cols-2 gap-2 border-t border-slate-200 p-4 dark:border-slate-800"><Button type="button" variant="secondary" onClick={() => router.push(shop ? `/shops/${shop.id}` : "/shops")} disabled={pending}>Cancel</Button><Button type="submit" loading={pending}>{shop ? "Save Changes" : "Create Shop"}</Button></div>
        </form>
      </aside>
    </div>
  );
}
