"use client";

import { MoreVertical, Pencil, UserRoundSearch } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import type { CustomerListItem } from "@/types/customer";
import { CustomerStatusBadge, Money } from "@/components/customers/customer-ui";
import { FloatingActionMenu, floatingMenuItemClass } from "@/components/ui/floating-action-menu";

export function CustomerTable({ customers }: { customers: CustomerListItem[] }) {
  const [open, setOpen] = useState<string | null>(null);

  if (!customers.length) return <div className="p-10 text-center text-xs text-slate-400">No customers found.</div>;

  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[900px] text-left text-[11px]">
        <thead className="bg-slate-50 text-[10px] uppercase tracking-wide text-slate-400 dark:bg-slate-950/40">
          <tr>{["Customer","Mobile","Email","Total Purchases","Receivable","Status","Actions"].map((h)=><th key={h} className="px-3 py-2.5 font-medium">{h}</th>)}</tr>
        </thead>
        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
          {customers.map((customer)=>(
            <tr key={customer.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
              <td className="px-3 py-2.5"><Link href={`/customers/${customer.id}`} className="font-medium hover:text-indigo-600">{customer.name}</Link></td>
              <td className="px-3 py-2.5">{customer.mobile || "—"}</td>
              <td className="px-3 py-2.5">{customer.email || "—"}</td>
              <td className="px-3 py-2.5"><Money value={customer.total_purchases}/></td>
              <td className="px-3 py-2.5"><Money value={customer.outstanding}/></td>
              <td className="px-3 py-2.5"><CustomerStatusBadge active={customer.is_active}/></td>
              <td className="px-3 py-2.5 text-right">
                <FloatingActionMenu
                  open={open === customer.id}
                  onOpenChange={(next) => setOpen(next ? customer.id : null)}
                  width={160}
                  trigger={<button type="button" onClick={() => setOpen(open === customer.id ? null : customer.id)} className="grid size-7 place-items-center rounded-md border border-slate-200 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:border-slate-700 dark:hover:bg-slate-800"><MoreVertical className="size-3.5" /></button>}
                >
                  <Link href={`/customers/${customer.id}`} onClick={()=>setOpen(null)} className={floatingMenuItemClass}><UserRoundSearch className="size-3.5" />View profile</Link>
                  <Link href={`/customers?edit=${customer.id}`} onClick={()=>setOpen(null)} className={floatingMenuItemClass}><Pencil className="size-3.5" />Edit customer</Link>
                </FloatingActionMenu>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
