"use client";

import { Clock3, Eye, FileText, PauseCircle, Play, ReceiptText, Trash2, X } from "lucide-react";
import { useEffect, useState, useTransition } from "react";
import { cancelHeldBillAction, getHeldBillAction, getHeldBillsAction, getRecentBillsAction } from "@/services/pos/mutations";
import type { HeldBillDetail, HeldBillSummary, RecentBillSummary } from "@/types/pos";
import { formatMoney } from "@/components/pos/pos-utils";
import { useConfirm } from "@/components/ui/confirm-provider";

function Shell({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return <div className="fixed inset-0 z-[85] grid place-items-center bg-slate-950/45 p-4"><div className="w-full max-w-2xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-[#0b1e2b]"><div className="flex h-12 items-center justify-between border-b border-slate-200 px-4 dark:border-slate-800"><h2 className="text-sm font-semibold">{title}</h2><button type="button" onClick={onClose} className="grid size-8 place-items-center rounded-md hover:bg-slate-100 dark:hover:bg-slate-800"><X className="size-4" /></button></div>{children}</div></div>;
}

export function HeldBillsDialog({ onClose, onResume }: { onClose: () => void; onResume: (bill: HeldBillDetail) => void }) {
  const [items, setItems] = useState<HeldBillSummary[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const confirm = useConfirm();

  const load = () => startTransition(async () => {
    const result = await getHeldBillsAction();
    if (!result.ok || !result.data) { setError(result.error ?? "Unable to load held bills."); return; }
    setError(null); setItems(result.data);
  });

  useEffect(() => { load(); }, []);

  const resume = (id: string) => startTransition(async () => {
    const result = await getHeldBillAction(id);
    if (!result.ok || !result.data) { setError(result.error ?? "Unable to resume held bill."); return; }
    onResume(result.data); onClose();
  });

  const cancel = (id: string) => startTransition(async () => {
    const accepted = await confirm({ title: "Cancel Held Bill?", description: "Cancel this held bill? Its stock has not been changed.", confirmLabel: "Cancel Bill", tone: "danger" });
    if (!accepted) return;
    const result = await cancelHeldBillAction(id);
    if (!result.ok) { setError(result.error ?? "Unable to cancel held bill."); return; }
    setItems((current) => current.filter((item) => item.id !== id));
  });

  return <Shell title="Held Bills" onClose={onClose}><div className="max-h-[70vh] overflow-y-auto p-4">{error && <div className="mb-3 rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-600 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">{error}</div>}{isPending && items.length === 0 ? <p className="py-10 text-center text-xs text-slate-400">Loading held bills...</p> : items.length === 0 ? <div className="py-12 text-center"><PauseCircle className="mx-auto size-8 text-slate-300" /><p className="mt-3 text-sm font-semibold">No held bills</p><p className="mt-1 text-xs text-slate-400">Bills you hold will appear here.</p></div> : <div className="space-y-2">{items.map((item) => <div key={item.id} className="flex flex-col gap-3 rounded-xl border border-slate-200 p-3 dark:border-slate-700 sm:flex-row sm:items-center"><div className="min-w-0 flex-1"><p className="text-xs font-semibold">{item.invoice_number}</p><p className="mt-1 text-[10px] text-slate-400">{item.customer_name ?? "Walk-in Customer"} · {item.item_count} items · {new Date(item.invoice_date).toLocaleString("en-IN")}</p></div><p className="text-xs font-bold">{formatMoney(item.total_amount)}</p><div className="flex gap-2"><button type="button" onClick={() => resume(item.id)} className="inline-flex h-8 items-center gap-1 rounded-md bg-indigo-600 px-3 text-[10px] font-semibold text-white"><Play className="size-3" /> Resume</button><button type="button" onClick={() => cancel(item.id)} className="grid size-8 place-items-center rounded-md border border-rose-200 text-rose-500 dark:border-rose-500/30"><Trash2 className="size-3.5" /></button></div></div>)}</div>}</div></Shell>;
}

export function RecentBillsDialog({ onClose }: { onClose: () => void }) {
  const [items, setItems] = useState<RecentBillSummary[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  useEffect(() => { startTransition(async () => { const result = await getRecentBillsAction(); if (!result.ok || !result.data) setError(result.error ?? "Unable to load recent bills."); else setItems(result.data); }); }, []);

  return <Shell title="Recent Bills" onClose={onClose}><div className="max-h-[70vh] overflow-y-auto p-4">{error && <div className="mb-3 rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-600 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">{error}</div>}{isPending ? <p className="py-10 text-center text-xs text-slate-400">Loading recent bills...</p> : items.length === 0 ? <div className="py-12 text-center"><ReceiptText className="mx-auto size-8 text-slate-300" /><p className="mt-3 text-sm font-semibold">No completed bills yet</p></div> : <div className="space-y-2">{items.map((item) => <div key={item.id} className="flex flex-col gap-3 rounded-xl border border-slate-200 p-3 dark:border-slate-700 sm:flex-row sm:items-center"><div className="min-w-0 flex-1"><p className="text-xs font-semibold">{item.invoice_number}</p><p className="mt-1 text-[10px] text-slate-400">{item.customer_name ?? "Walk-in Customer"} · {new Date(item.invoice_date).toLocaleString("en-IN")}</p></div><div className="text-right"><p className="text-xs font-bold">{formatMoney(item.total_amount)}</p><p className="text-[9px] capitalize text-slate-400">{item.payment_status}</p></div><a href={`/sales/pos/invoice/${item.id}/print`} target="_blank" className="inline-flex h-8 items-center justify-center gap-1 rounded-md border border-slate-200 px-3 text-[10px] font-medium dark:border-slate-700"><Eye className="size-3" /> View</a></div>)}</div>}</div></Shell>;
}
