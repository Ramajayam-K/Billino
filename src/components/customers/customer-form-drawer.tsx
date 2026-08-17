"use client";

import { X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { Button, Field, Input, Select, Textarea } from "@/components/ui/primitives";
import { useBillnivo } from "@/providers/billnivo-provider";
import { createCustomerAction, updateCustomerAction } from "@/services/customers/mutations";
import type { CustomerFormValues, CustomerRecord } from "@/types/customer";

const emptyValues: CustomerFormValues = {
  name: "",
  mobile: "",
  email: "",
  gst_number: "",
  tax_number: "",
  address: "",
  opening_balance: "0.00",
  credit_limit: "0.00",
  notes: "",
  is_active: true,
};

function fromCustomer(customer?: CustomerRecord | null): CustomerFormValues {
  if (!customer) return emptyValues;
  return {
    name: customer.name,
    mobile: customer.mobile ?? "",
    email: customer.email ?? "",
    gst_number: customer.gst_number ?? "",
    tax_number: customer.tax_number ?? "",
    address: customer.address ?? "",
    opening_balance: String(customer.opening_balance ?? "0.00"),
    credit_limit: String(customer.credit_limit ?? "0.00"),
    notes: customer.notes ?? "",
    is_active: customer.is_active,
  };
}

export function CustomerFormDrawer({ open, customer, closeHref = "/customers" }: { open: boolean; customer?: CustomerRecord | null; closeHref?: string }) {
  const router = useRouter();
  const { addToast } = useBillnivo();
  const initial = useMemo(() => fromCustomer(customer), [customer]);
  const [values, setValues] = useState<CustomerFormValues>(initial);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState("");
  const [pending, startTransition] = useTransition();

  if (!open) return null;

  const set = (key: keyof CustomerFormValues, value: string | boolean) => {
    setValues((current) => ({ ...current, [key]: value }));
    setFieldErrors((current) => ({ ...current, [key]: "" }));
  };

  function close() { router.push(closeHref); }

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError("");
    startTransition(async () => {
      const result = customer ? await updateCustomerAction(customer.id, values) : await createCustomerAction(values);
      if (!result.ok) {
        setFormError(result.message);
        setFieldErrors((result.fieldErrors ?? {}) as Record<string, string>);
        return;
      }
      addToast(result.message, "success");
      router.push(customer ? `/customers/${customer.id}` : "/customers");
      router.refresh();
    });
  }

  return (
    <div className="fixed inset-0 z-[70] bg-slate-950/35 backdrop-blur-[1px]" onMouseDown={(event) => { if (event.target === event.currentTarget && !pending) close(); }}>
      <aside className="ml-auto flex h-full w-full max-w-[500px] flex-col border-l border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-[#0b1c29]">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800"><div><h2 className="text-sm font-semibold">{customer ? "Edit Customer" : "Add Customer"}</h2><p className="mt-0.5 text-[10px] text-slate-400">Manage contact, tax and credit details.</p></div><button type="button" onClick={close} disabled={pending} className="grid size-8 place-items-center rounded-md hover:bg-slate-100 dark:hover:bg-slate-800" aria-label="Close"><X className="size-4" /></button></div>
        <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
          <div className="flex-1 space-y-4 overflow-y-auto p-5">
            {formError && <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">{formError}</div>}
            <Field label="Name" required error={fieldErrors.name}><Input value={values.name} onChange={(e) => set("name", e.target.value)} placeholder="Customer or business name" /></Field>
            <div className="grid gap-4 sm:grid-cols-2"><Field label="Mobile" error={fieldErrors.mobile}><Input value={values.mobile} onChange={(e) => set("mobile", e.target.value)} placeholder="+91 98765 43210" /></Field><Field label="Email" error={fieldErrors.email}><Input type="email" value={values.email} onChange={(e) => set("email", e.target.value)} placeholder="customer@example.com" /></Field></div>
            <div className="grid gap-4 sm:grid-cols-2"><Field label="GST Number" error={fieldErrors.gst_number}><Input value={values.gst_number} onChange={(e) => set("gst_number", e.target.value)} placeholder="27ABCDE1234F1Z5" /></Field><Field label="Tax Number" error={fieldErrors.tax_number}><Input value={values.tax_number} onChange={(e) => set("tax_number", e.target.value)} placeholder="Optional" /></Field></div>
            <Field label="Address" error={fieldErrors.address}><Textarea value={values.address} onChange={(e) => set("address", e.target.value)} placeholder="Billing address" className="min-h-24" /></Field>
            <div className="grid gap-4 sm:grid-cols-2"><Field label="Opening Balance (₹)" error={fieldErrors.opening_balance} hint="Existing amount owed before Billnivo."><Input inputMode="decimal" value={values.opening_balance} onChange={(e) => set("opening_balance", e.target.value)} /></Field><Field label="Credit Limit (₹)" error={fieldErrors.credit_limit}><Input inputMode="decimal" value={values.credit_limit} onChange={(e) => set("credit_limit", e.target.value)} /></Field></div>
            <Field label="Status"><Select value={values.is_active ? "active" : "inactive"} onChange={(e) => set("is_active", e.target.value === "active")}><option value="active">Active</option><option value="inactive">Inactive</option></Select></Field>
            <Field label="Notes" error={fieldErrors.notes}><Textarea value={values.notes} onChange={(e) => set("notes", e.target.value)} placeholder="Preferences, delivery instructions, internal notes..." className="min-h-24" /></Field>
          </div>
          <div className="grid grid-cols-2 gap-2 border-t border-slate-200 p-4 dark:border-slate-800"><Button type="button" variant="secondary" onClick={close} disabled={pending}>Cancel</Button><Button type="submit" loading={pending}>{customer ? "Update Customer" : "Save Customer"}</Button></div>
        </form>
      </aside>
    </div>
  );
}
