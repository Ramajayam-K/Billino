"use client";
import { useState } from "react";
import { BellRing, HandCoins } from "lucide-react";
import { Button } from "@/components/ui/primitives";
import { ReceiveCustomerPaymentDrawer } from "@/components/dues/receive-customer-payment-drawer";
import { MakeSupplierPaymentDrawer } from "@/components/dues/make-supplier-payment-drawer";
import { ReminderDrawer } from "@/components/dues/reminder-drawer";
export function CustomerDetailActions({customerId}:{customerId:string}){const[pay,setPay]=useState(false);const[remind,setRemind]=useState(false);return <><div className="flex gap-2"><Button size="sm" onClick={()=>setPay(true)}><HandCoins className="size-3.5"/>Receive Payment</Button><Button size="sm" variant="secondary" onClick={()=>setRemind(true)}><BellRing className="size-3.5"/>Send Reminder</Button></div><ReceiveCustomerPaymentDrawer customerId={pay?customerId:null} onClose={()=>setPay(false)}/><ReminderDrawer customerId={remind?customerId:null} onClose={()=>setRemind(false)}/></>}
export function SupplierDetailActions({supplierId}:{supplierId:string}){const[pay,setPay]=useState(false);return <><Button size="sm" onClick={()=>setPay(true)}><HandCoins className="size-3.5"/>Make Payment</Button><MakeSupplierPaymentDrawer supplierId={pay?supplierId:null} onClose={()=>setPay(false)}/></>}
