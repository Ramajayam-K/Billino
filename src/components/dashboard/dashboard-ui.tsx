import type { ReactNode } from "react";
import { Card } from "@/components/ui/primitives";
import { cn } from "@/lib/utils";

export function DashboardFrame({ children }: { children: ReactNode }) { return <div className="mx-auto w-full max-w-[1540px] p-3 sm:p-4 lg:p-5">{children}</div>; }
export function DashboardCard({ children, className }: { children: ReactNode; className?: string }) { return <Card className={cn("shadow-sm", className)}>{children}</Card>; }
export function Money({ value }: { value: number }) { return <>{new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(value)}</>; }
