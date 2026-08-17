"use client";

import { AlertTriangle, LoaderCircle, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/primitives";
import { useBillnivo } from "@/providers/billnivo-provider";
import { setShopStatusAction } from "@/services/shops/mutations";
import type { ShopStatus } from "@/types/shop";

const copy = {
  active: { title: "Activate Shop?", text: "Are you sure you want to activate this shop?", button: "Activate" },
  inactive: { title: "Deactivate Shop?", text: "Are you sure you want to deactivate this shop?", button: "Deactivate" },
  suspended: { title: "Suspend Shop?", text: "Are you sure you want to suspend this shop?", button: "Suspend" },
};

export function ShopStatusDialog({ shopId, status, onClose }: { shopId: string; status: ShopStatus; onClose: () => void }) {
  const router = useRouter();
  const { addToast } = useBillnivo();
  const [pending, setPending] = useState(false);
  const item = copy[status];

  async function confirm() {
    setPending(true);
    const result = await setShopStatusAction(shopId, status);
    setPending(false);
    if (!result.ok) { addToast(result.message || "Something went wrong. Please try again.", "error"); return; }
    addToast(result.message, "success");
    onClose();
    router.refresh();
  }

  return (
    <div className="fixed inset-0 z-[90] grid place-items-center bg-slate-950/55 p-4" onMouseDown={(event) => { if (event.target === event.currentTarget && !pending) onClose(); }}>
      <div className="w-full max-w-[360px] rounded-xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-700 dark:bg-[#0b1c29]">
        <div className="flex items-start gap-3"><div className="grid size-9 place-items-center rounded-full bg-amber-50 text-amber-600 dark:bg-amber-500/10"><AlertTriangle className="size-4" /></div><div className="min-w-0 flex-1"><h3 className="text-sm font-semibold">{item.title}</h3><p className="mt-2 text-xs leading-5 text-slate-500 dark:text-slate-400">{item.text}</p></div><button type="button" disabled={pending} onClick={onClose} aria-label="Close"><X className="size-4 text-slate-400" /></button></div>
        <div className="mt-5 flex justify-end gap-2"><Button type="button" variant="secondary" onClick={onClose} disabled={pending}>Cancel</Button><Button type="button" variant={status === "active" ? "primary" : "danger"} onClick={confirm} disabled={pending}>{pending && <LoaderCircle className="size-4 animate-spin" />}{item.button}</Button></div>
      </div>
    </div>
  );
}
