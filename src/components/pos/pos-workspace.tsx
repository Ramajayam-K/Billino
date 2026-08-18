"use client";

import { AlertTriangle, Clock3, PauseCircle, ReceiptText, UserRound } from "lucide-react";
import { useEffect, useMemo, useState, useTransition } from "react";
import { BillSummary } from "@/components/pos/bill-summary";
import { CartPanel } from "@/components/pos/cart-panel";
import { CustomerSelectDialog, QuickAddCustomerDialog } from "@/components/pos/customer-dialogs";
import { HeldBillsDialog, RecentBillsDialog } from "@/components/pos/bill-dialogs";
import { PaymentDialog } from "@/components/pos/payment-dialog";
import { ProductBrowser } from "@/components/pos/product-browser";
import { SaleSuccessDialog } from "@/components/pos/sale-success-dialog";
import { formatMoney } from "@/components/pos/pos-utils";
import { holdBillAction } from "@/services/pos/mutations";
import type { CompletedSale, HeldBillDetail, PosCartItem, PosInitialData, PosProduct } from "@/types/pos";
import { useBillnivo } from "@/providers/billnivo-provider";
import { useConfirm } from "@/components/ui/confirm-provider";

export function PosWorkspace({ data }: { data: PosInitialData }) {
  const { addToast } = useBillnivo();
  const confirm = useConfirm();
  const [items, setItems] = useState<PosCartItem[]>([]);
  const [customer, setCustomer] = useState(data.initialCustomer);
  const [invoiceDiscount, setInvoiceDiscount] = useState("0");
  const [notes, setNotes] = useState("");
  const [heldInvoiceId, setHeldInvoiceId] = useState<string | null>(null);
  const [paymentOpen, setPaymentOpen] = useState(false);
  const [selectCustomerOpen, setSelectCustomerOpen] = useState(false);
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [heldOpen, setHeldOpen] = useState(false);
  const [recentOpen, setRecentOpen] = useState(false);
  const [success, setSuccess] = useState<CompletedSale | null>(null);
  const [stockRefreshKey, setStockRefreshKey] = useState(0);
  const [networkOnline, setNetworkOnline] = useState(true);
  const [isPending, startTransition] = useTransition();

  useEffect(() => {
    const online = () => setNetworkOnline(true);
    const offline = () => setNetworkOnline(false);
    setNetworkOnline(navigator.onLine);
    window.addEventListener("online", online);
    window.addEventListener("offline", offline);
    return () => { window.removeEventListener("online", online); window.removeEventListener("offline", offline); };
  }, []);

  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if (event.key === "F4") { event.preventDefault(); if (items.length) setPaymentOpen(true); }
      if (event.key === "Escape") setPaymentOpen(false);
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [items.length]);

  const addProduct = (product: PosProduct) => {
    const stock = Number(product.current_stock ?? 0);
    if (product.track_stock && stock <= 0) { addToast("Product is out of stock", "error", product.name); return; }
    setItems((current) => {
      const index = current.findIndex((item) => item.productId === product.id);
      if (index >= 0) {
        const existing = current[index];
        const nextQuantity = Number(existing.quantity) + 1;
        if (product.track_stock && nextQuantity > stock) { addToast("Insufficient stock", "error", `Only ${stock} available for ${product.name}.`); return current; }
        return current.map((item, itemIndex) => itemIndex === index ? { ...item, quantity: String(nextQuantity) } : item);
      }
      return [...current, { productId: product.id, name: product.name, sku: product.sku, barcode: product.barcode, imageUrl: product.image_url, unitName: product.unit_name, stock: String(product.current_stock), quantity: "1", unitPrice: String(product.selling_price), defaultPrice: String(product.selling_price), taxRate: String(product.tax_rate), discountPercent: "0" }];
    });
  };

  const changeItem = (index: number, patch: Partial<PosCartItem>) => setItems((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, ...patch } : item));
  const reset = () => { setItems([]); setCustomer(null); setInvoiceDiscount("0"); setNotes(""); setHeldInvoiceId(null); setPaymentOpen(false); setSuccess(null); };

  const hold = () => {
    if (!items.length) return;
    startTransition(async () => {
      const result = await holdBillAction({ customerId: customer?.id ?? null, items: items.map((item) => ({ productId: item.productId, quantity: item.quantity, unitPrice: item.unitPrice, discountPercent: item.discountPercent })), invoiceDiscount, notes, heldInvoiceId });
      if (!result.ok || !result.data) { addToast("Unable to hold bill", "error", result.error); return; }
      addToast("Bill held successfully", "success", result.data.invoiceNumber);
      reset();
    });
  };

  const resume = (bill: HeldBillDetail) => {
    setItems(bill.items);
    setCustomer(bill.customer);
    setInvoiceDiscount(String(bill.invoice.invoice_discount ?? "0"));
    setNotes(bill.invoice.notes ?? "");
    setHeldInvoiceId(bill.invoice.id);
    addToast("Held bill resumed", "info", bill.invoice.invoice_number);
  };

  const insufficient = useMemo(() => items.some((item) => Number(item.quantity) <= 0 || Number(item.quantity) > Number(item.stock)), [items]);

  return (
    <div className="min-h-[calc(100vh-3.5rem)] bg-slate-50 p-3 dark:bg-[#071521] sm:p-4">
      <div className="mx-auto max-w-[1700px]">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div><p className="text-[10px] text-slate-400">Home <span className="px-1">›</span> Sales / POS</p><h1 className="mt-1 text-lg font-semibold">New Sale</h1></div>
          <div className="flex flex-wrap gap-2"><div className="hidden items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-[10px] dark:border-slate-700 dark:bg-slate-900 md:flex"><UserRound className="size-3.5 text-indigo-500" /><span className="text-slate-400">Cashier</span><strong>{data.cashierName}</strong></div><button type="button" onClick={() => setHeldOpen(true)} className="inline-flex h-9 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-[10px] font-medium dark:border-slate-700 dark:bg-slate-900"><PauseCircle className="size-3.5" /> Hold Bills</button><button type="button" onClick={() => setRecentOpen(true)} className="inline-flex h-9 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-[10px] font-medium dark:border-slate-700 dark:bg-slate-900"><ReceiptText className="size-3.5" /> Recent Bills</button></div>
        </div>

        <div className="grid min-w-0 gap-3 xl:grid-cols-[330px_minmax(0,1fr)_260px] 2xl:grid-cols-[380px_minmax(0,1fr)_280px]">
          <ProductBrowser initialProducts={data.products} categories={data.categories} onAdd={addProduct} refreshKey={stockRefreshKey} />
          <CartPanel customer={customer} items={items} invoiceDiscount={invoiceDiscount} notes={notes} role={data.role} onCustomer={() => setSelectCustomerOpen(true)} onQuickAdd={() => setQuickAddOpen(true)} onChangeItem={changeItem} onRemove={(index) => setItems((current) => current.filter((_, itemIndex) => itemIndex !== index))} onDiscount={setInvoiceDiscount} onNotes={setNotes} onClear={() => { if (!items.length) return; void confirm({ title: "Clear Current Bill?", description: "Remove every item from the current bill?", confirmLabel: "Clear Bill", tone: "warning" }).then((accepted) => { if (accepted) { setItems([]); setHeldInvoiceId(null); } }); }} />
          <div className="space-y-3"><BillSummary items={items} invoiceDiscount={invoiceDiscount} onPay={() => setPaymentOpen(true)} disabled={insufficient || !networkOnline} /><button type="button" disabled={!items.length || isPending} onClick={hold} className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900"><Clock3 className="size-4" /> {isPending ? "Holding..." : heldInvoiceId ? "Update Held Bill" : "Hold Bill"}</button>{insufficient && <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-[10px] text-rose-600 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300"><AlertTriangle className="mb-1 size-4" /> Fix invalid or insufficient quantities before payment.</div>}</div>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 text-[9px] text-slate-400 dark:border-slate-800 dark:bg-slate-900/70"><span>Keyboard: F2 product search · Enter scanned barcode · F4 payment</span><span>All amounts in INR (₹)</span></div>
        {!networkOnline && <div className="mt-3 flex items-center justify-between rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-xs text-rose-600 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300"><span>Network disconnected. Completing a sale is unavailable until connectivity returns.</span><button type="button" onClick={() => setNetworkOnline(navigator.onLine)} className="rounded-md border border-current px-3 py-1.5 text-[10px]">Retry</button></div>}
      </div>

      {selectCustomerOpen && <CustomerSelectDialog onClose={() => setSelectCustomerOpen(false)} onSelect={setCustomer} onQuickAdd={() => { setSelectCustomerOpen(false); setQuickAddOpen(true); }} />}
      {quickAddOpen && <QuickAddCustomerDialog onClose={() => setQuickAddOpen(false)} onCreated={(created) => { setCustomer(created); addToast("Customer added successfully"); }} />}
      {heldOpen && <HeldBillsDialog onClose={() => setHeldOpen(false)} onResume={resume} />}
      {recentOpen && <RecentBillsDialog onClose={() => setRecentOpen(false)} />}
      {paymentOpen && <PaymentDialog customer={customer} items={items} invoiceDiscount={invoiceDiscount} notes={notes} heldInvoiceId={heldInvoiceId} onClose={() => setPaymentOpen(false)} onSuccess={(sale) => { setPaymentOpen(false); setSuccess(sale); setStockRefreshKey((value) => value + 1); addToast("Invoice created successfully"); }} />}
      {success && <SaleSuccessDialog sale={success} onNewSale={reset} />}
    </div>
  );
}
