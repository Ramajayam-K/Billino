"use client";
import { useEffect, useState, useTransition } from "react";
import { MessageCircle, X } from "lucide-react";
import { Button, Field, Input, Select, Textarea } from "@/components/ui/primitives";
import { formatMoney } from "@/components/dues/dues-ui";
import { useBillnivo } from "@/providers/billnivo-provider";
import { loadCustomerDueInvoicesAction, sendDueReminderAction } from "@/services/dues/mutations";
import type { DueInvoice } from "@/types/dues";

type Customer={id:string;name:string;mobile:string|null;email:string|null};
export function ReminderDrawer({ customerId, onClose }: { customerId:string|null; onClose:()=>void }) {
 const {addToast}=useBillnivo(); const [pending,startTransition]=useTransition(); const [customer,setCustomer]=useState<Customer|null>(null); const [invoices,setInvoices]=useState<DueInvoice[]>([]); const [invoiceId,setInvoiceId]=useState(""); const [mobile,setMobile]=useState(""); const [message,setMessage]=useState("");
 useEffect(()=>{if(!customerId)return;startTransition(async()=>{const r=await loadCustomerDueInvoicesAction(customerId);if(!r.ok){addToast("Unable to load reminder details","error",r.message);return;}const c=r.customer as Customer;const inv=(r.invoices??[]) as DueInvoice[];setCustomer(c);setInvoices(inv);setMobile(c.mobile??"");setInvoiceId(inv[0]?.id??"");});},[customerId,addToast]);
 useEffect(()=>{const inv=invoices.find(i=>i.id===invoiceId);if(customer&&inv)setMessage(`Hello ${customer.name},\n\nThis is a reminder that ${formatMoney(inv.due_amount)} is due on invoice ${inv.invoice_number}. Please make payment at your earliest convenience.\n\n— Billnivo`);},[customer,invoiceId,invoices]);
 if(!customerId)return null;
 function submit(){if(!customer)return;startTransition(async()=>{const r=await sendDueReminderAction({customerId:customer.id,invoiceId,mobile,message});if(!r.ok)return addToast("Reminder failed","error",r.message);addToast("Reminder sent successfully","success");onClose();});}
 return <div className="fixed inset-0 z-[95] flex justify-end bg-slate-950/40"><div className="h-full w-full max-w-sm overflow-y-auto border-l border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-800 dark:bg-[#0b1b28]"><div className="mb-5 flex items-center justify-between"><h2 className="text-lg font-semibold">Send Reminder</h2><button onClick={onClose}><X className="size-5"/></button></div><div className="space-y-4"><Field label="Recipient"><Input value={customer?.name??"Loading..."} disabled/></Field><Field label="Outstanding Invoice" required><Select value={invoiceId} onChange={e=>setInvoiceId(e.target.value)}><option value="">Select invoice</option>{invoices.map(i=><option key={i.id} value={i.id}>{i.invoice_number} · {formatMoney(i.due_amount)}</option>)}</Select></Field><Field label="Channel"><div className="flex h-9 items-center gap-2 rounded-md border border-emerald-500 bg-emerald-50 px-3 text-xs text-emerald-700 dark:bg-emerald-500/10"><MessageCircle className="size-4"/>WhatsApp</div></Field><Field label="WhatsApp Mobile" required><Input value={mobile} onChange={e=>setMobile(e.target.value)} placeholder="+919876543210"/></Field><Field label="Message Preview" required><Textarea className="min-h-40" maxLength={1000} value={message} onChange={e=>setMessage(e.target.value)}/></Field><div className="flex gap-2"><Button variant="secondary" className="flex-1" onClick={onClose}>Cancel</Button><Button className="flex-1" loading={pending} onClick={submit}>Send Reminder</Button></div></div></div></div>;
}
