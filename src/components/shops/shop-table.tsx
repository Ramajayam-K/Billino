"use client";

import { Building2, MoreVertical, Pencil, Power, ShieldAlert } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { ShopStatusBadge } from "@/components/shops/shop-ui";
import { ShopStatusDialog } from "@/components/shops/shop-status-dialog";
import type { ShopPermissions, ShopRecord, ShopStatus } from "@/types/shop";

export function ShopTable({ shops, permissions }: { shops: ShopRecord[]; permissions: ShopPermissions }) {
  const [menuId, setMenuId] = useState<string | null>(null);
  const [statusAction, setStatusAction] = useState<{ id: string; status: ShopStatus } | null>(null);

  if (!shops.length) {
    return (
      <div className="grid min-h-[330px] place-items-center p-8 text-center">
        <div><div className="mx-auto grid size-16 place-items-center rounded-2xl bg-indigo-50 text-indigo-600 dark:bg-indigo-500/10"><Building2 className="size-8" /></div><h3 className="mt-4 text-sm font-semibold">No shops found</h3><p className="mt-1 text-xs text-slate-400">Create your first shop or adjust the current filters.</p>{permissions.canCreate && <Link href="/shops/add" className="mt-4 inline-flex h-9 items-center rounded-md bg-gradient-to-r from-indigo-600 to-violet-600 px-4 text-xs font-medium text-white">+ Add Shop</Link>}</div>
      </div>
    );
  }

  return (
    <>
      <div className="overflow-x-auto">
        <table className="min-w-[1180px] w-full border-collapse text-left">
          <thead><tr className="border-b border-slate-200 bg-slate-50/70 text-[9px] uppercase tracking-wide text-slate-400 dark:border-slate-800 dark:bg-slate-950/30"><th className="px-4 py-3">Shop</th><th className="px-3 py-3">Owner</th><th className="px-3 py-3">Business Type</th><th className="px-3 py-3">Contact</th><th className="px-3 py-3">GST / Tax</th><th className="px-3 py-3">Location</th><th className="px-3 py-3">Currency</th><th className="px-3 py-3">Invoice Prefix</th><th className="px-3 py-3">Status</th><th className="px-3 py-3 text-right">Actions</th></tr></thead>
          <tbody>
            {shops.map((shop) => (
              <tr key={shop.id} className="border-b border-slate-100 text-[10px] text-slate-600 last:border-b-0 hover:bg-slate-50/60 dark:border-slate-800 dark:text-slate-300 dark:hover:bg-slate-800/30">
                <td className="px-4 py-3"><Link href={`/shops/${shop.id}`} className="flex items-center gap-2.5"><div className="grid size-8 shrink-0 place-items-center overflow-hidden rounded-lg bg-indigo-50 text-indigo-600 dark:bg-indigo-500/10">{shop.logoUrl ? <img src={shop.logoUrl} alt="" className="size-full object-cover" /> : <Building2 className="size-4" />}</div><span className="font-semibold text-slate-800 hover:text-indigo-600 dark:text-slate-100">{shop.name}</span></Link></td>
                <td className="px-3 py-3">{shop.ownerName || "—"}</td>
                <td className="px-3 py-3">{shop.businessType || "—"}</td>
                <td className="px-3 py-3"><div>{shop.mobile || "—"}</div><div className="mt-0.5 max-w-[150px] truncate text-[9px] text-slate-400">{shop.email || "—"}</div></td>
                <td className="px-3 py-3">{shop.gstNumber || shop.taxNumber || "—"}</td>
                <td className="px-3 py-3">{[shop.city, shop.state].filter(Boolean).join(", ") || "—"}</td>
                <td className="px-3 py-3">{shop.currency}</td>
                <td className="px-3 py-3">{shop.invoicePrefix}</td>
                <td className="px-3 py-3"><ShopStatusBadge status={shop.status} /></td>
                <td className="relative px-3 py-3 text-right">
                  <button type="button" onClick={() => setMenuId(menuId === shop.id ? null : shop.id)} className="grid size-8 place-items-center rounded-md border border-slate-200 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800" aria-label={`Actions for ${shop.name}`}><MoreVertical className="size-3.5" /></button>
                  {menuId === shop.id && <div className="absolute right-3 top-11 z-20 w-40 rounded-lg border border-slate-200 bg-white p-1.5 text-left shadow-xl dark:border-slate-700 dark:bg-slate-900"><Link href={`/shops/${shop.id}`} className="block rounded-md px-2.5 py-2 text-[10px] hover:bg-slate-100 dark:hover:bg-slate-800">View</Link>{permissions.canUpdate && <Link href={`/shops/${shop.id}/edit`} className="flex items-center gap-2 rounded-md px-2.5 py-2 text-[10px] hover:bg-slate-100 dark:hover:bg-slate-800"><Pencil className="size-3" />Edit</Link>}{permissions.canUpdate && shop.status !== "active" && <button type="button" onClick={() => { setStatusAction({ id: shop.id, status: "active" }); setMenuId(null); }} className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-[10px] hover:bg-slate-100 dark:hover:bg-slate-800"><Power className="size-3" />Activate</button>}{permissions.canUpdate && shop.status !== "inactive" && <button type="button" onClick={() => { setStatusAction({ id: shop.id, status: "inactive" }); setMenuId(null); }} className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-[10px] text-amber-600 hover:bg-amber-50 dark:hover:bg-amber-500/10"><Power className="size-3" />Deactivate</button>}{permissions.canDelete && shop.status !== "suspended" && <button type="button" onClick={() => { setStatusAction({ id: shop.id, status: "suspended" }); setMenuId(null); }} className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-[10px] text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10"><ShieldAlert className="size-3" />Suspend</button>}</div>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {statusAction && <ShopStatusDialog shopId={statusAction.id} status={statusAction.status} onClose={() => setStatusAction(null)} />}
    </>
  );
}
