"use client";

import { Mail, X } from "lucide-react";
import { FormEvent, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { useBillnivo } from "@/providers/billnivo-provider";

export function ForgotPasswordDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { addToast } = useBillnivo();
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);

  if (!open) return null;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError("");
    const normalized = email.trim().toLowerCase();
    if (!normalized) {
      setError("Email is required.");
      return;
    }
    if (!/^\S+@\S+\.\S+$/.test(normalized)) {
      setError("Enter a valid email address.");
      return;
    }

    setSending(true);
    try {
      const supabase = createClient();
      const callback = `${window.location.origin}/auth/callback?next=/reset-password`;
      const { error: resetError } = await supabase.auth.resetPasswordForEmail(normalized, {
        redirectTo: callback,
      });
      if (resetError) throw resetError;
      addToast("Password reset instructions sent successfully.", "success");
    } catch (resetError) {
      console.error("Password reset request failed", resetError);
      addToast("Unable to send reset instructions. Please try again.", "error");
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-sm" role="dialog" aria-modal="true" aria-labelledby="forgot-title">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-700 dark:bg-[#102333]">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="forgot-title" className="text-lg font-semibold text-slate-950 dark:text-white">Forgot Password</h2>
            <p className="mt-1 text-xs leading-5 text-slate-500 dark:text-slate-400">Enter your email and we&apos;ll send password reset instructions.</p>
          </div>
          <button type="button" onClick={onClose} className="grid size-8 place-items-center rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800" aria-label="Close"><X className="size-4" /></button>
        </div>

        <form onSubmit={submit} className="mt-5 space-y-4">
          <div>
            <label className="mb-1.5 block text-[11px] font-medium text-slate-700 dark:text-slate-300">Email</label>
            <div className="relative">
              <Mail className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
              <input value={email} onChange={(event) => setEmail(event.target.value)} type="email" autoComplete="email" placeholder="you@example.com" className={`h-11 w-full rounded-lg border bg-white pl-10 pr-3 text-sm outline-none focus:ring-2 focus:ring-indigo-500/20 dark:bg-slate-900 dark:text-white ${error ? "border-rose-400" : "border-slate-200 focus:border-indigo-500 dark:border-slate-700"}`} />
            </div>
            {error && <p className="mt-1.5 text-[11px] text-rose-500">{error}</p>}
          </div>

          <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-[11px] leading-5 text-emerald-700 dark:border-emerald-500/20 dark:bg-emerald-500/10 dark:text-emerald-300">For privacy, Billnivo shows the same success message whether or not an account exists for that email.</div>

          <button type="submit" disabled={sending} className="h-11 w-full rounded-lg bg-gradient-to-r from-indigo-600 to-violet-600 text-sm font-semibold text-white shadow-sm transition hover:brightness-105 disabled:opacity-60">{sending ? "Sending..." : "Send reset link"}</button>
        </form>
      </div>
    </div>
  );
}
