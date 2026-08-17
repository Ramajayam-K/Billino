"use client";

import {
  ButtonHTMLAttributes,
  InputHTMLAttributes,
  ReactNode,
  SelectHTMLAttributes,
  TextareaHTMLAttributes,
} from "react";
import { ChevronDown, LoaderCircle } from "lucide-react";
import { cn } from "@/lib/utils";

export function Button({ className, variant = "primary", size = "md", loading, children, disabled, ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "secondary" | "ghost" | "danger"; size?: "sm" | "md"; loading?: boolean; }) {
  const variants = {
    primary: "bg-gradient-to-r from-indigo-600 to-violet-600 text-white shadow-sm hover:from-indigo-700 hover:to-violet-700 dark:hover:from-indigo-500 dark:hover:to-violet-500",
    secondary: "border border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-slate-600 dark:hover:bg-slate-800",
    ghost: "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800",
    danger: "bg-rose-600 text-white hover:bg-rose-700 dark:bg-rose-600 dark:hover:bg-rose-500",
  };
  return <button disabled={disabled || loading} className={cn("inline-flex items-center justify-center gap-2 rounded-lg font-medium transition focus:outline-none focus:ring-2 focus:ring-indigo-500/30 disabled:pointer-events-none disabled:opacity-50", size === "sm" ? "h-8 px-3 text-xs" : "h-10 px-4 text-sm", variants[variant], className)} {...props}>{loading && <LoaderCircle className="size-4 animate-spin" />}{children}</button>;
}

export function Input({ className, type, ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return <input type={type} data-billnivo-field data-field-kind={type === "date" || type === "datetime-local" ? "date" : "input"} className={cn("h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 hover:border-slate-300 hover:bg-slate-50/40 focus:border-indigo-500 focus:bg-white focus:ring-2 focus:ring-indigo-500/10 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400 dark:border-slate-700 dark:bg-slate-950/70 dark:text-slate-100 dark:placeholder:text-slate-500 dark:hover:border-slate-600 dark:hover:bg-slate-900 dark:focus:border-violet-500 dark:focus:bg-slate-950 dark:focus:ring-violet-500/10 dark:disabled:bg-slate-900 dark:disabled:text-slate-500", className)} {...props} />;
}

export function Select({ className, children, ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  return <span className="relative inline-flex w-full min-w-0"><select data-billnivo-field data-field-kind="select" className={cn("h-10 w-full appearance-none rounded-lg border border-slate-200 bg-white px-3 pr-9 text-sm text-slate-800 outline-none transition hover:border-slate-300 hover:bg-slate-50/40 focus:border-indigo-500 focus:bg-white focus:ring-2 focus:ring-indigo-500/10 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400 dark:border-slate-700 dark:bg-slate-950/70 dark:text-slate-100 dark:hover:border-slate-600 dark:hover:bg-slate-900 dark:focus:border-violet-500 dark:focus:bg-slate-950 dark:focus:ring-violet-500/10 dark:disabled:bg-slate-900 dark:disabled:text-slate-500", className)} {...props}>{children}</select><ChevronDown aria-hidden="true" className="pointer-events-none absolute right-3 top-1/2 size-3.5 -translate-y-1/2 text-slate-400 dark:text-slate-500" /></span>;
}

export function Textarea({ className, ...props }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea data-billnivo-field data-field-kind="textarea" className={cn("min-h-24 w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 hover:border-slate-300 hover:bg-slate-50/40 focus:border-indigo-500 focus:bg-white focus:ring-2 focus:ring-indigo-500/10 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400 dark:border-slate-700 dark:bg-slate-950/70 dark:text-slate-100 dark:placeholder:text-slate-500 dark:hover:border-slate-600 dark:hover:bg-slate-900 dark:focus:border-violet-500 dark:focus:bg-slate-950 dark:focus:ring-violet-500/10", className)} {...props} />;
}

export function Switch({ checked, onCheckedChange, disabled = false, name, label, size = "md", className }: { checked: boolean; onCheckedChange: (checked: boolean) => void; disabled?: boolean; name?: string; label: string; size?: "sm" | "md"; className?: string; }) {
  const track = size === "sm" ? "h-5 w-9" : "h-6 w-11";
  const knob = "size-4";
  const onLeft = size === "sm" ? "left-[18px]" : "left-6";
  return <span className={cn("inline-flex items-center", className)}>{name ? <input type="hidden" name={name} value={checked ? "on" : ""} /> : null}<button type="button" role="switch" aria-checked={checked} aria-label={label} disabled={disabled} onClick={() => onCheckedChange(!checked)} className={cn("relative shrink-0 rounded-full border transition duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 dark:focus-visible:ring-offset-slate-950", track, checked ? "border-indigo-600 bg-indigo-600 hover:bg-indigo-700 dark:border-violet-500 dark:bg-violet-600 dark:hover:bg-violet-500" : "border-slate-300 bg-slate-200 hover:bg-slate-300 dark:border-slate-600 dark:bg-slate-700 dark:hover:bg-slate-600")}><span className={cn("absolute top-1/2 -translate-y-1/2 rounded-full bg-white shadow-sm ring-1 ring-black/5 transition-all duration-200", knob, checked ? onLeft : "left-1")} /></button></span>;
}

export function Field({ label, required, error, hint, children, className }: { label: string; required?: boolean; error?: string; hint?: string; children: ReactNode; className?: string; }) {
  return <label className={cn("block", className)}><span className="mb-1.5 block text-[11px] font-medium text-slate-600 dark:text-slate-300">{label}{required && <span className="ml-0.5 text-rose-500">*</span>}</span>{children}{error ? <span role="alert" className="mt-1 block text-[11px] text-rose-500">{error}</span> : hint ? <span className="mt-1 block text-[10px] text-slate-400 dark:text-slate-500">{hint}</span> : null}</label>;
}

export function Card({ children, className }: { children: ReactNode; className?: string }) { return <div className={cn("rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900/70", className)}>{children}</div>; }
export function StatusBadge({ status }: { status: "Active" | "Inactive" }) { return <span className={cn("inline-flex rounded px-2 py-1 text-[10px] font-medium", status === "Active" ? "bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-400" : "bg-rose-50 text-rose-600 dark:bg-rose-500/10 dark:text-rose-400")}>{status}</span>; }
export function Skeleton({ className }: { className?: string }) { return <div className={cn("animate-pulse rounded bg-slate-200 dark:bg-slate-800", className)} />; }
