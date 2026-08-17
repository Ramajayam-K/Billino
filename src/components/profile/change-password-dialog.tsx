"use client";

import { Check, Eye, EyeOff, KeyRound, LoaderCircle, MailCheck, X } from "lucide-react";
import { FormEvent, useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { useBillnivo } from "@/providers/billnivo-provider";
import { validateNewPassword } from "@/validations/profile";

export function ChangePasswordDialog({ email }: { email: string }) {
  const { addToast } = useBillnivo();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [show, setShow] = useState<Record<string, boolean>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [nextPassword, setNextPassword] = useState("");
  const [pendingPassword, setPendingPassword] = useState("");
  const [nonce, setNonce] = useState("");
  const [step, setStep] = useState<"password" | "reauth">("password");

  useEffect(() => {
    if (!open) return;
    const old = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = old; };
  }, [open]);

  function resetAndClose() {
    if (busy) return;
    setOpen(false);
    setStep("password");
    setErrors({});
    setShow({});
    setNextPassword("");
    setPendingPassword("");
    setNonce("");
  }

  async function requestReauthentication(password: string) {
    const supabase = createClient();
    const { error } = await supabase.auth.reauthenticate();

    if (error) {
      addToast("Unable to verify your account", "error", "We could not send the reauthentication code. Please try again.");
      return false;
    }

    setPendingPassword(password);
    setNonce("");
    setStep("reauth");
    addToast("Verification code sent", "info", `Enter the code sent to ${email}.`);
    return true;
  }

  async function submitPassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;

    const form = new FormData(event.currentTarget);
    const currentPassword = String(form.get("current_password") ?? "");
    const password = String(form.get("new_password") ?? "");
    const confirm = String(form.get("confirm_password") ?? "");
    const validation = validateNewPassword(currentPassword, password, confirm);

    if (Object.keys(validation).length) {
      setErrors(validation);
      return;
    }

    setBusy(true);
    setErrors({});

    try {
      const supabase = createClient();
      const { error } = await supabase.auth.updateUser({
        password,
        current_password: currentPassword,
      });

      if (!error) {
        addToast("Password updated successfully.", "success");
        resetAndClose();
        return;
      }

      const code = String((error as { code?: string }).code ?? "").toLowerCase();
      const message = error.message.toLowerCase();

      if (code === "reauthentication_needed" || message.includes("reauthentication")) {
        await requestReauthentication(password);
        return;
      }

      if (code === "current_password_required" || message.includes("current password required")) {
        setErrors({ currentPassword: "Current password is required." });
        return;
      }

      if (code === "invalid_credentials" || message.includes("incorrect") || message.includes("invalid password")) {
        setErrors({ currentPassword: "Current password is incorrect." });
        return;
      }

      addToast(
        message.includes("session") ? "Your session has expired. Please sign in again." : "Unable to update password. Please try again.",
        "error",
      );
    } finally {
      setBusy(false);
    }
  }

  async function submitNonce(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;

    const code = nonce.replace(/\s/g, "");
    if (!/^\d{6}$/.test(code)) {
      setErrors({ nonce: "Enter the 6-digit verification code." });
      return;
    }

    setBusy(true);
    setErrors({});

    try {
      const supabase = createClient();
      const { error } = await supabase.auth.updateUser({
        password: pendingPassword,
        nonce: code,
      });

      if (error) {
        const errorCode = String((error as { code?: string }).code ?? "").toLowerCase();
        if (errorCode === "reauthentication_not_valid" || error.message.toLowerCase().includes("nonce")) {
          setErrors({ nonce: "The verification code is invalid or expired. Request a new code and try again." });
          return;
        }

        addToast("Unable to update password. Please try again.", "error");
        return;
      }

      addToast("Password updated successfully.", "success");
      resetAndClose();
    } finally {
      setBusy(false);
    }
  }

  const requirements = [
    ["At least 8 characters", nextPassword.length >= 8],
    ["One uppercase letter", /[A-Z]/.test(nextPassword)],
    ["One lowercase letter", /[a-z]/.test(nextPassword)],
    ["One number", /\d/.test(nextPassword)],
  ] as const;

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="h-9 w-full rounded-lg border border-indigo-200 bg-white px-3 text-[10px] font-semibold text-indigo-600 hover:bg-indigo-50 dark:border-indigo-500/30 dark:bg-slate-950 dark:text-violet-300 dark:hover:bg-indigo-500/10">
        Change Password
      </button>

      {open && (
        <>
          <button type="button" onClick={resetAndClose} className="fixed inset-0 z-[70] bg-slate-950/60 backdrop-blur-[2px]" aria-label="Close password dialog" />

          <div className="fixed inset-x-2 bottom-[calc(4.25rem+env(safe-area-inset-bottom))] top-16 z-[75] flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white text-slate-900 shadow-2xl sm:left-1/2 sm:right-auto sm:top-1/2 sm:bottom-auto sm:max-h-[calc(100vh-2rem)] sm:w-[min(760px,calc(100vw-2rem))] sm:-translate-x-1/2 sm:-translate-y-1/2 dark:border-slate-700 dark:bg-[#081925] dark:text-slate-100">
            <header className="flex shrink-0 items-start gap-3 border-b border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#081925]">
              <div className="grid size-9 shrink-0 place-items-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-500/10 dark:text-violet-300">
                {step === "password" ? <KeyRound className="size-4" /> : <MailCheck className="size-4" />}
              </div>
              <div className="min-w-0 flex-1">
                <h2 className="text-base font-bold">{step === "password" ? "Change Password" : "Verify Your Identity"}</h2>
                <p className="mt-1 text-[10px] leading-4 text-slate-500 dark:text-slate-400">
                  {step === "password" ? "Enter your current password and choose a new password." : `Supabase requires recent reauthentication. Enter the 6-digit code sent to ${email}.`}
                </p>
              </div>
              <button type="button" disabled={busy} onClick={resetAndClose} className="grid size-8 place-items-center rounded-lg text-slate-500 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"><X className="size-4" /></button>
            </header>

            {step === "password" ? (
              <form onSubmit={submitPassword} className="flex min-h-0 flex-1 flex-col">
                <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-5">
                  <div className="grid gap-5 md:grid-cols-[minmax(0,1fr)_250px]">
                    <div className="space-y-4">
                      <PasswordField label="Current Password" name="current_password" visible={Boolean(show.current)} toggle={() => setShow((value) => ({ ...value, current: !value.current }))} error={errors.currentPassword} />
                      <PasswordField label="New Password" name="new_password" visible={Boolean(show.new)} toggle={() => setShow((value) => ({ ...value, new: !value.new }))} error={errors.newPassword} change={setNextPassword} />
                      <PasswordField label="Confirm New Password" name="confirm_password" visible={Boolean(show.confirm)} toggle={() => setShow((value) => ({ ...value, confirm: !value.confirm }))} error={errors.confirmPassword} />
                    </div>

                    <aside className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-950/70">
                      <p className="text-[10px] font-semibold">Password must contain:</p>
                      <div className="mt-3 space-y-3">
                        {requirements.map(([label, passed]) => (
                          <p key={label} className={`flex items-center gap-2 text-[9px] ${passed ? "text-emerald-600 dark:text-emerald-300" : "text-slate-500 dark:text-slate-400"}`}>
                            <Check className="size-3.5" />{label}
                          </p>
                        ))}
                      </div>
                    </aside>
                  </div>
                </div>

                <DialogFooter busy={busy} onCancel={resetAndClose} label="Update Password" />
              </form>
            ) : (
              <form onSubmit={submitNonce} className="flex min-h-0 flex-1 flex-col">
                <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-6">
                  <label className="mx-auto block max-w-sm">
                    <span className="mb-2 block text-[10px] font-semibold">Verification Code <span className="text-rose-500">*</span></span>
                    <input
                      value={nonce}
                      onChange={(event) => setNonce(event.target.value.replace(/\D/g, "").slice(0, 6))}
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      placeholder="000000"
                      className="h-12 w-full rounded-xl border border-slate-200 bg-white px-4 text-center text-lg font-semibold tracking-[0.35em] outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/10 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                    />
                    {errors.nonce && <span className="mt-1 block text-[9px] text-rose-500">{errors.nonce}</span>}
                  </label>

                  <button type="button" disabled={busy} onClick={() => void requestReauthentication(pendingPassword)} className="mx-auto mt-4 block text-[10px] font-semibold text-indigo-600 hover:underline dark:text-violet-300">
                    Send a new code
                  </button>
                </div>

                <DialogFooter busy={busy} onCancel={resetAndClose} label="Verify & Update Password" />
              </form>
            )}
          </div>
        </>
      )}
    </>
  );
}

function DialogFooter({ busy, onCancel, label }: { busy: boolean; onCancel: () => void; label: string }) {
  return (
    <footer className="flex shrink-0 flex-col-reverse gap-2 border-t border-slate-200 bg-white p-3 min-[430px]:flex-row min-[430px]:justify-end dark:border-slate-800 dark:bg-[#081925]">
      <button type="button" disabled={busy} onClick={onCancel} className="h-10 rounded-lg border border-slate-200 bg-white px-4 text-[10px] font-semibold dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200">Cancel</button>
      <button type="submit" disabled={busy} className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-indigo-600 to-violet-600 px-4 text-[10px] font-semibold text-white disabled:opacity-60 min-[430px]:min-w-44">
        {busy && <LoaderCircle className="size-3.5 animate-spin" />}{busy ? "Please wait..." : label}
      </button>
    </footer>
  );
}

function PasswordField({ label, name, visible, toggle, error, change }: { label: string; name: string; visible: boolean; toggle: () => void; error?: string; change?: (value: string) => void }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-[10px] font-semibold">{label} <span className="text-rose-500">*</span></span>
      <div className="relative">
        <input
          name={name}
          type={visible ? "text" : "password"}
          autoComplete={name === "current_password" ? "current-password" : "new-password"}
          onChange={(event) => change?.(event.target.value)}
          className={`h-11 w-full rounded-lg border bg-white px-3 pr-10 text-xs outline-none focus:ring-2 dark:bg-slate-950 dark:text-white ${error ? "border-rose-500 focus:ring-rose-500/10" : "border-slate-200 focus:border-indigo-500 focus:ring-indigo-500/10 dark:border-slate-700"}`}
        />
        <button type="button" onClick={toggle} className="absolute right-2 top-1/2 grid size-7 -translate-y-1/2 place-items-center rounded-md text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800">
          {visible ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />}
        </button>
      </div>
      {error && <span className="mt-1 block text-[9px] text-rose-500">{error}</span>}
    </label>
  );
}
