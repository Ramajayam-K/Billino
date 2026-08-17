"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { PasswordInput } from "@/components/auth/password-input";
import { createClient } from "@/lib/supabase/client";
import { useBillnivo } from "@/providers/billnivo-provider";

export function ResetPasswordForm() {
  const router = useRouter();
  const { addToast } = useBillnivo();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError("");
    if (password.length < 8) return setError("Password must be at least 8 characters.");
    if (password !== confirm) return setError("Passwords do not match.");
    setBusy(true);
    try {
      const { error: updateError } = await createClient().auth.updateUser({ password });
      if (updateError) throw updateError;
      addToast("Password updated successfully.", "success");
      await createClient().auth.signOut();
      router.replace("/login");
      router.refresh();
    } catch (updateError) {
      console.error("Password update failed", updateError);
      setError("Unable to update password. Request a new reset link and try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="mt-6 space-y-4">
      <div><label className="mb-1.5 block text-[11px] font-medium text-slate-700 dark:text-slate-300">New Password</label><PasswordInput value={password} onChange={setPassword} placeholder="Enter new password" autoComplete="new-password" /></div>
      <div><label className="mb-1.5 block text-[11px] font-medium text-slate-700 dark:text-slate-300">Confirm Password</label><PasswordInput value={confirm} onChange={setConfirm} placeholder="Confirm new password" autoComplete="new-password" /></div>
      {error && <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-[11px] text-rose-600 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">{error}</div>}
      <button type="submit" disabled={busy} className="h-11 w-full rounded-lg bg-gradient-to-r from-indigo-600 to-violet-600 text-sm font-semibold text-white disabled:opacity-60">{busy ? "Updating..." : "Update password"}</button>
    </form>
  );
}
