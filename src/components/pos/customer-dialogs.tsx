"use client";

import { Search, UserPlus, Users, X } from "lucide-react";
import { useEffect, useState, useTransition } from "react";
import { Field, Input } from "@/components/ui/primitives";
import { quickAddCustomerAction, searchCustomersAction } from "@/services/pos/mutations";
import type { PosCustomer } from "@/types/pos";
import { formatMoney } from "@/components/pos/pos-utils";

function DialogShell({ title, children, onClose }: { title: string; children: React.ReactNode; onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-[80] grid place-items-center bg-slate-950/45 p-4" role="dialog" aria-modal="true">
      <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-[#0b1e2b]">
        <div className="flex h-12 items-center justify-between border-b border-slate-200 px-4 dark:border-slate-800"><h2 className="text-sm font-semibold">{title}</h2><button type="button" onClick={onClose} className="grid size-8 place-items-center rounded-md hover:bg-slate-100 dark:hover:bg-slate-800"><X className="size-4" /></button></div>
        {children}
      </div>
    </div>
  );
}

export function CustomerSelectDialog({ onClose, onSelect, onQuickAdd }: { onClose: () => void; onSelect: (customer: PosCustomer | null) => void; onQuickAdd: () => void }) {
  const [query, setQuery] = useState("");
  const [items, setItems] = useState<PosCustomer[]>([]);
  const [isPending, startTransition] = useTransition();

  useEffect(() => {
    const timer = window.setTimeout(() => {
      startTransition(async () => {
        const result = await searchCustomersAction(query);
        if (result.ok && result.data) setItems(result.data);
      });
    }, 250);
    return () => window.clearTimeout(timer);
  }, [query]);

  return (
    <DialogShell title="Select Customer" onClose={onClose}>
      <div className="p-4">
        <div className="relative"><Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" /><Input autoFocus value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Name / Mobile / Email" className="pl-9" /></div>
        <button type="button" onClick={() => { onSelect(null); onClose(); }} className="mt-3 flex w-full items-center gap-3 rounded-xl border border-slate-200 p-3 text-left hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"><span className="grid size-9 place-items-center rounded-full bg-indigo-50 text-indigo-600 dark:bg-indigo-500/10"><Users className="size-4" /></span><div><p className="text-xs font-semibold">Walk-in Customer</p><p className="text-[10px] text-slate-400">No customer account selected</p></div></button>
        <div className="mt-3 max-h-72 space-y-2 overflow-y-auto">
          {isPending && <p className="py-4 text-center text-xs text-slate-400">Searching customers...</p>}
          {!isPending && items.map((customer) => (
            <button type="button" key={customer.id} onClick={() => { onSelect(customer); onClose(); }} className="flex w-full items-center justify-between rounded-xl border border-slate-200 p-3 text-left hover:border-indigo-300 dark:border-slate-700 dark:hover:border-indigo-700">
              <div><p className="text-xs font-semibold">{customer.name}</p><p className="mt-0.5 text-[10px] text-slate-400">{customer.mobile || customer.email || "No contact details"}</p></div>
              <div className="text-right"><p className="text-[9px] text-slate-400">Outstanding</p><p className="text-[10px] font-semibold text-rose-500">{formatMoney(customer.outstanding ?? 0)}</p></div>
            </button>
          ))}
        </div>
        <button type="button" onClick={onQuickAdd} className="mt-4 inline-flex h-9 w-full items-center justify-center gap-2 rounded-lg border border-indigo-200 text-xs font-semibold text-indigo-600 hover:bg-indigo-50 dark:border-indigo-800 dark:text-indigo-300 dark:hover:bg-indigo-500/10"><UserPlus className="size-4" /> Quick Add Customer</button>
      </div>
    </DialogShell>
  );
}

export function QuickAddCustomerDialog({ onClose, onCreated }: { onClose: () => void; onCreated: (customer: PosCustomer) => void }) {
  const [values, setValues] = useState({ name: "", mobile: "", email: "" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const submit = () => {
    setServerError(null);
    startTransition(async () => {
      const result = await quickAddCustomerAction(values);
      if (!result.ok || !result.data) {
        setErrors(result.fieldErrors ?? {});
        setServerError(result.error ?? "Unable to add customer.");
        return;
      }
      onCreated(result.data);
      onClose();
    });
  };

  return (
    <DialogShell title="Quick Add Customer" onClose={onClose}>
      <div className="space-y-4 p-4">
        <Field label="Name" required error={errors.name}><Input autoFocus value={values.name} onChange={(event) => setValues((current) => ({ ...current, name: event.target.value }))} placeholder="Customer name" /></Field>
        <Field label="Mobile" error={errors.mobile}><Input value={values.mobile} onChange={(event) => setValues((current) => ({ ...current, mobile: event.target.value }))} placeholder="+91 98765 43210" /></Field>
        <Field label="Email" error={errors.email}><Input type="email" value={values.email} onChange={(event) => setValues((current) => ({ ...current, email: event.target.value }))} placeholder="customer@example.com" /></Field>
        {serverError && <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-600 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">{serverError}</div>}
        <div className="flex justify-end gap-2 border-t border-slate-200 pt-4 dark:border-slate-800"><button type="button" onClick={onClose} className="h-9 rounded-lg border border-slate-200 px-4 text-xs font-medium dark:border-slate-700">Cancel</button><button type="button" disabled={isPending} onClick={submit} className="h-9 rounded-lg bg-gradient-to-r from-indigo-600 to-violet-600 px-4 text-xs font-semibold text-white disabled:opacity-50">{isPending ? "Saving..." : "Add Customer"}</button></div>
      </div>
    </DialogShell>
  );
}
