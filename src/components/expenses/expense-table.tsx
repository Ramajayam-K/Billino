"use client";

import Link from "next/link";
import { MoreVertical, Paperclip, ReceiptText } from "lucide-react";
import { useState } from "react";
import { ExpenseFormDrawer } from "@/components/expenses/expense-form-drawer";
import { Money, paymentMethodLabel } from "@/components/expenses/expense-ui";
import type { ExpenseCategory, ExpenseListItem } from "@/types/expense";

function fmtDate(date:string){return new Intl.DateTimeFormat("en-IN",{day:"2-digit",month:"short",year:"numeric"}).format(new Date(`${date}T00:00:00`))}
export function ExpenseTable({expenses,categories}:{expenses:ExpenseListItem[];categories:ExpenseCategory[]}){
 const [editing,setEditing]=useState<ExpenseListItem|null>(null);
 if(!expenses.length)return <div className="grid min-h-64 place-items-center p-8 text-center"><div><div className="mx-auto grid size-12 place-items-center rounded-full bg-indigo-50 text-indigo-600 dark:bg-indigo-500/10"><ReceiptText className="size-5"/></div><h3 className="mt-3 text-sm font-semibold">No expenses found</h3><p className="mt-1 text-xs text-slate-400">Add an expense or change the current filters.</p></div></div>;
 return <><div className="overflow-x-auto"><table className="w-full min-w-[900px] text-left text-[11px]"><thead className="bg-slate-50 text-[10px] uppercase tracking-wide text-slate-400 dark:bg-slate-950/40"><tr><th className="px-3 py-2.5">Date</th><th className="px-3 py-2.5">Expense</th><th className="px-3 py-2.5">Category</th><th className="px-3 py-2.5">Payment Mode</th><th className="px-3 py-2.5 text-right">Amount</th><th className="px-3 py-2.5">Created By</th><th className="px-3 py-2.5">Attachment</th><th className="px-3 py-2.5 text-right">Actions</th></tr></thead><tbody>{expenses.map(e=><tr key={e.id} className="border-t border-slate-100 hover:bg-slate-50/70 dark:border-slate-800 dark:hover:bg-slate-800/40"><td className="px-3 py-2.5 whitespace-nowrap">{fmtDate(e.expense_date)}</td><td className="px-3 py-2.5 font-medium"><Link href={`/expenses/${e.id}`} className="hover:text-indigo-600">{e.title}</Link></td><td className="px-3 py-2.5">{e.category_name??"Uncategorized"}</td><td className="px-3 py-2.5">{paymentMethodLabel(e.payment_method)}</td><td className="px-3 py-2.5 text-right font-medium"><Money value={e.amount}/></td><td className="px-3 py-2.5">{e.created_by_name??"—"}</td><td className="px-3 py-2.5">{e.receipt_url?<Link href={`/expenses/${e.id}/receipt`} target="_blank" className="inline-flex items-center gap-1 text-indigo-600"><Paperclip className="size-3"/>View</Link>:"—"}</td><td className="px-3 py-2.5 text-right"><button onClick={()=>setEditing(e)} className="grid size-7 place-items-center rounded border border-slate-200 dark:border-slate-700" aria-label={`Edit ${e.title}`}><MoreVertical className="size-3"/></button></td></tr>)}</tbody></table></div><ExpenseFormDrawer open={Boolean(editing)} onClose={()=>setEditing(null)} categories={categories} expense={editing}/></>
}
