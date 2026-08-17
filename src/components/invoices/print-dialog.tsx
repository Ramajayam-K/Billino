"use client";

import { useState } from "react";
import { ExternalLink, Printer, X } from "lucide-react";
import { Button } from "@/components/ui/primitives";
import { recordInvoiceDeliveryAction } from "@/services/invoices/mutations";
import type { PrintFormat } from "@/types/invoice-delivery";
import { cn } from "@/lib/utils";
import { useBillnivo } from "@/providers/billnivo-provider";

const formats: Array<{ id: PrintFormat; label: string; meta: string }> = [
  { id: "a4", label: "A4", meta: "210 × 297 mm" },
  { id: "a5", label: "A5", meta: "148 × 210 mm" },
  { id: "80mm", label: "80mm Thermal", meta: "80 mm receipt" },
  { id: "58mm", label: "58mm Thermal", meta: "58 mm receipt" },
];

export function PrintDialog({ invoiceId, open, onClose }: { invoiceId:string; open:boolean; onClose:()=>void }) {
  const [format,setFormat]=useState<PrintFormat>("a4");
  const [processing,setProcessing]=useState(false);
  const { addToast }=useBillnivo();
  if(!open)return null;

  async function printInvoice(){
    setProcessing(true);
    const result=await recordInvoiceDeliveryAction(invoiceId,"print");
    if(!result.ok){addToast("Print preparation failed","error",result.message);setProcessing(false);return;}
    const win=window.open(`/invoices/${invoiceId}/print?format=${format}`,"_blank"); if(win) win.opener=null;
    if(!win){addToast("Unable to open print preview","error","Allow pop-ups for Billnivo and try again.");setProcessing(false);return;}
    addToast("Print preview opened","success","Use the browser print dialog to send the invoice to your printer.");
    setProcessing(false);onClose();
  }

  return <div className="fixed inset-0 z-[90] flex items-center justify-center bg-slate-950/45 p-3"><div className="max-h-[92vh] w-full max-w-3xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-[#0b1d2a]"><div className="flex items-center justify-between border-b border-slate-200 px-4 py-3 dark:border-slate-700"><div><h2 className="text-sm font-semibold">Print Invoice</h2><p className="text-[10px] text-slate-400">Select a print format and preview it before printing.</p></div><button onClick={onClose} className="rounded p-1 hover:bg-slate-100 dark:hover:bg-slate-800"><X className="size-4"/></button></div><div className="grid min-h-0 gap-0 md:grid-cols-[220px_1fr]"><div className="border-b border-slate-200 p-4 dark:border-slate-700 md:border-b-0 md:border-r"><p className="mb-2 text-[10px] font-semibold uppercase tracking-wide text-slate-400">Print format</p><div className="space-y-2">{formats.map(item=><button key={item.id} onClick={()=>setFormat(item.id)} className={cn("w-full rounded-lg border p-3 text-left transition",format===item.id?"border-indigo-500 bg-indigo-50 ring-2 ring-indigo-500/10 dark:bg-indigo-500/10":"border-slate-200 hover:border-slate-300 dark:border-slate-700")}><div className="text-xs font-semibold">{item.label}</div><div className="mt-0.5 text-[10px] text-slate-400">{item.meta}</div></button>)}</div></div><div className="p-4"><div className="mb-2 flex items-center justify-between"><span className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Preview</span><a target="_blank" rel="noreferrer" href={`/invoices/${invoiceId}/print?format=${format}`} className="inline-flex items-center gap-1 text-[10px] text-indigo-600"><ExternalLink className="size-3"/>Open full preview</a></div><div className="h-[380px] overflow-hidden rounded-xl border border-slate-200 bg-slate-100 dark:border-slate-700 dark:bg-slate-950"><iframe title="Invoice print preview" src={`/invoices/${invoiceId}/print?format=${format}&preview=1`} className="h-full w-full bg-white"/></div></div></div><div className="flex justify-end gap-2 border-t border-slate-200 p-3 dark:border-slate-700"><Button variant="secondary" onClick={onClose}>Cancel</Button><Button onClick={printInvoice} loading={processing}><Printer className="size-4"/>Print</Button></div></div></div>;
}
