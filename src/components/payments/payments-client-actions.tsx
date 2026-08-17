"use client";
import { useState } from "react";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/primitives";
import { ReceivePaymentDrawer } from "@/components/payments/receive-payment-drawer";
export function PaymentsClientActions(){const[open,setOpen]=useState(false);return <><Button size="sm" onClick={()=>setOpen(true)}><Plus className="size-3.5"/>Receive Payment</Button><ReceivePaymentDrawer open={open} onClose={()=>setOpen(false)}/></>}
