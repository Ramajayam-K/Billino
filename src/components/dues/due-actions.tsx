"use client";
import { useState } from "react";
import { ReceiveCustomerPaymentDrawer } from "@/components/dues/receive-customer-payment-drawer";
import { MakeSupplierPaymentDrawer } from "@/components/dues/make-supplier-payment-drawer";
import { ReminderDrawer } from "@/components/dues/reminder-drawer";
import { CustomerDueTable, SupplierDueTable } from "@/components/dues/due-table";
import type { CustomerDueRow, SupplierDueRow } from "@/types/dues";

export function CustomerDueActions({ rows }: { rows: CustomerDueRow[] }) {
  const [payId,setPayId]=useState<string|null>(null); const [remindId,setRemindId]=useState<string|null>(null);
  return <><CustomerDueTable rows={rows} onPay={setPayId} onRemind={setRemindId}/><ReceiveCustomerPaymentDrawer customerId={payId} onClose={()=>setPayId(null)}/><ReminderDrawer customerId={remindId} onClose={()=>setRemindId(null)}/></>;
}
export function SupplierDueActions({ rows }: { rows: SupplierDueRow[] }) {
  const [payId,setPayId]=useState<string|null>(null);
  return <><SupplierDueTable rows={rows} onPay={setPayId}/><MakeSupplierPaymentDrawer supplierId={payId} onClose={()=>setPayId(null)}/></>;
}
