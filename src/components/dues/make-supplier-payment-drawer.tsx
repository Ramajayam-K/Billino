"use client";
import { useEffect, useMemo, useState, useTransition } from "react";
import { X } from "lucide-react";
import { Button, Field, Input, Select, Textarea } from "@/components/ui/primitives";
import { formatDate, formatMoney } from "@/components/dues/dues-ui";
import { useBillnivo } from "@/providers/billnivo-provider";
import { loadSupplierDuePurchasesAction, makeSupplierDuePaymentAction } from "@/services/dues/mutations";
import type { DuePaymentMethod, DuePurchase } from "@/types/dues";

type Supplier={id:string;name:string;mobile:string|null;email:string|null};
export function MakeSupplierPaymentDrawer({ supplierId, onClose }: { supplierId:string|null; onClose:()=>void }) {
 const {addToast}=useBillnivo(); const [pending,startTransition]=useTransition(); const [supplier,setSupplier]=useState<Supplier|null>(null); const [purchases,setPurchases]=useState<DuePurchase[]>([]); const [purchaseId,setPurchaseId]=useState(""); const [amount,setAmount]=useState(""); const [method,setMethod]=useState<DuePaymentMethod>("bank"); const [reference,setReference]=useState(""); const [notes,setNotes]=useState("");
 useEffect(()=>{if(!supplierId)return;startTransition(async()=>{const r=await loadSupplierDuePurchasesAction(supplierId);if(!r.ok){addToast("Unable to load supplier payables","error",r.message);return;}setSupplier(r.supplier as Supplier);setPurchases(r.purchases as DuePurchase[]);setPurchaseId(r.purchases[0]?.id??"");setAmount(r.purchases[0]?.due_amount??"");});},[supplierId,addToast]);
 const purchase=purchases.find(x=>x.id===purchaseId); const remaining=useMemo(()=>Math.max(0,Number(purchase?.due_amount??0)-(Number(amount)||0)),[purchase,amount]); useEffect(()=>{if(purchase)setAmount(purchase.due_amount)},[purchaseId]); if(!supplierId)return null;
 function submit(){if(!supplier)return;startTransition(async()=>{const r=await makeSupplierDuePaymentAction({supplierId:supplier.id,purchaseId,amount,method,reference,notes});if(!r.ok)return addToast("Payment failed","error",r.message);addToast("Supplier payment recorded successfully","success");onClose();});}
 return <div className="fixed inset-0 z-[90] flex justify-end bg-slate-950/40"><div className="h-full w-full max-w-md overflow-y-auto border-l border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-800 dark:bg-[#0b1b28]"><div className="mb-5 flex items-center justify-between"><h2 className="text-lg font-semibold">Make Supplier Payment</h2><button onClick={onClose}><X className="size-5"/></button></div><div className="space-y-4">
 <div className="rounded-xl border border-slate-200 p-3 dark:border-slate-700"><p className="text-[10px] text-slate-400">Supplier</p><p className="mt-1 text-sm font-semibold">{supplier?.name??"Loading..."}</p><p className="text-[10px] text-slate-400">{supplier?.mobile??""}</p></div>
 <Field label="Outstanding Purchase" required><Select value={purchaseId} onChange={e=>setPurchaseId(e.target.value)}><option value="">Select purchase</option>{purchases.map(p=><option key={p.id} value={p.id}>{p.purchase_number} · {formatMoney(p.due_amount)} · {formatDate(p.due_date)}</option>)}</Select></Field>
 <Field label="Payment Amount" required><Input inputMode="decimal" value={amount} onChange={e=>setAmount(e.target.value)}/></Field>
 <Field label="Payment Mode" required><Select value={method} onChange={e=>setMethod(e.target.value as DuePaymentMethod)}><option value="cash">Cash</option><option value="upi">UPI</option><option value="card">Card</option><option value="bank">Bank Transfer</option></Select></Field>
 <Field label="Reference (Optional)"><Input value={reference} onChange={e=>setReference(e.target.value)}/></Field><Field label="Notes (Optional)"><Textarea value={notes} onChange={e=>setNotes(e.target.value)}/></Field>
 <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-900"><div className="flex justify-between"><span className="text-xs text-slate-400">New Balance</span><span className="font-semibold text-emerald-500">{formatMoney(remaining)}</span></div></div>
 <div className="flex gap-2"><Button variant="secondary" className="flex-1" onClick={onClose}>Cancel</Button><Button className="flex-1" loading={pending} onClick={submit}>Confirm Payment</Button></div>
 </div></div></div>;
}
