"use client";
import { useEffect, useMemo, useState, useTransition } from "react";
import { X } from "lucide-react";
import { Button, Field, Input, Select, Textarea } from "@/components/ui/primitives";
import { formatDate, formatMoney } from "@/components/dues/dues-ui";
import { useBillnivo } from "@/providers/billnivo-provider";
import { loadCustomerDueInvoicesAction, receiveCustomerDuePaymentAction } from "@/services/dues/mutations";
import type { DueInvoice, DuePaymentMethod } from "@/types/dues";

type Customer = { id:string; name:string; mobile:string|null; email:string|null };
export function ReceiveCustomerPaymentDrawer({ customerId, onClose }: { customerId:string|null; onClose:()=>void }) {
  const { addToast } = useBillnivo(); const [pending,startTransition]=useTransition();
  const [customer,setCustomer]=useState<Customer|null>(null); const [invoices,setInvoices]=useState<DueInvoice[]>([]); const [invoiceId,setInvoiceId]=useState(""); const [amount,setAmount]=useState(""); const [method,setMethod]=useState<DuePaymentMethod>("cash"); const [reference,setReference]=useState(""); const [notes,setNotes]=useState(""); const [requestKey,setRequestKey]=useState(()=>crypto.randomUUID());
  useEffect(()=>{ if(!customerId)return; startTransition(async()=>{const r=await loadCustomerDueInvoicesAction(customerId); if(!r.ok){addToast("Unable to load customer dues","error",r.message);return;} setCustomer(r.customer as Customer); setInvoices(r.invoices as DueInvoice[]); setInvoiceId(r.invoices[0]?.id??""); setAmount(r.invoices[0]?.due_amount??"");}); },[customerId,addToast]);
  const invoice=invoices.find(x=>x.id===invoiceId); const remaining=useMemo(()=>Math.max(0,Number(invoice?.due_amount??0)-(Number(amount)||0)),[invoice,amount]);
  useEffect(()=>{if(invoice)setAmount(invoice.due_amount)},[invoiceId]);
  if(!customerId)return null;
  function submit(){ if(!customer)return; startTransition(async()=>{const r=await receiveCustomerDuePaymentAction({customerId:customer.id,invoiceId,amount,method,reference,notes,requestKey}); if(!r.ok)return addToast("Payment failed","error",r.message); addToast("Payment recorded successfully","success"); setRequestKey(crypto.randomUUID()); onClose();}); }
  return <div className="fixed inset-0 z-[90] flex justify-end bg-slate-950/40"><div className="h-full w-full max-w-md overflow-y-auto border-l border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-800 dark:bg-[#0b1b28]"><div className="mb-5 flex items-center justify-between"><h2 className="text-lg font-semibold">Receive Payment</h2><button onClick={onClose}><X className="size-5"/></button></div><div className="space-y-4">
    <div className="grid grid-cols-2 gap-3"><div className="rounded-xl border border-slate-200 p-3 dark:border-slate-700"><p className="text-[10px] text-slate-400">Customer</p><p className="mt-1 text-sm font-semibold">{customer?.name??"Loading..."}</p><p className="text-[10px] text-slate-400">{customer?.mobile??""}</p></div><div className="rounded-xl border border-slate-200 p-3 dark:border-slate-700"><p className="text-[10px] text-slate-400">Outstanding</p><p className="mt-1 text-sm font-semibold text-rose-500">{formatMoney(invoice?.due_amount)}</p></div></div>
    <Field label="Outstanding Invoice" required><Select value={invoiceId} onChange={e=>setInvoiceId(e.target.value)}><option value="">Select invoice</option>{invoices.map(i=><option key={i.id} value={i.id}>{i.invoice_number} · {formatMoney(i.due_amount)} · {formatDate(i.due_date)}</option>)}</Select></Field>
    <Field label="Amount Received" required><Input inputMode="decimal" value={amount} onChange={e=>setAmount(e.target.value)} placeholder="0.00"/></Field>
    <Field label="Payment Mode" required><div className="grid grid-cols-4 gap-2">{(["cash","upi","card","bank"] as DuePaymentMethod[]).map(m=><button type="button" key={m} onClick={()=>setMethod(m)} className={`h-9 rounded-md border text-xs capitalize ${method===m?"border-indigo-500 bg-indigo-50 text-indigo-600 dark:bg-indigo-500/10":"border-slate-200 dark:border-slate-700"}`}>{m}</button>)}</div></Field>
    <Field label="Reference (Optional)"><Input value={reference} onChange={e=>setReference(e.target.value)} placeholder="Payment reference"/></Field>
    <Field label="Notes (Optional)"><Textarea maxLength={500} value={notes} onChange={e=>setNotes(e.target.value)} placeholder="Payment notes"/></Field>
    <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-900"><div className="flex items-center justify-between"><span className="text-xs text-slate-400">New Balance</span><span className="font-semibold text-emerald-500">{formatMoney(remaining)}</span></div></div>
    <div className="flex gap-2 pt-2"><Button variant="secondary" className="flex-1" onClick={onClose}>Cancel</Button><Button className="flex-1" loading={pending} onClick={submit}>Receive Payment</Button></div>
  </div></div></div>;
}
