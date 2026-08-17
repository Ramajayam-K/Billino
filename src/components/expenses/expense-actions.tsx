"use client";
import { useState } from "react";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/primitives";
import { ExpenseFormDrawer } from "@/components/expenses/expense-form-drawer";
import type { ExpenseCategory } from "@/types/expense";
export function ExpenseActions({categories}:{categories:ExpenseCategory[]}){const [open,setOpen]=useState(false);return <><Button size="sm" onClick={()=>setOpen(true)}><Plus className="size-3.5"/>Add Expense</Button><ExpenseFormDrawer open={open} onClose={()=>setOpen(false)} categories={categories}/></>}
