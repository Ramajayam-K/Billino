"use client";

import { Mail, Smartphone } from "lucide-react";
import { FormEvent, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { useBillnivo } from "@/providers/billnivo-provider";
import { PasswordInput } from "@/components/auth/password-input";
import { OtpInput } from "@/components/auth/otp-input";
import { ForgotPasswordDialog } from "@/components/auth/forgot-password-dialog";

const emailPattern = /^\S+@\S+\.\S+$/;
const phonePattern = /^\+?[1-9]\d{7,14}$/;

function normalizePhone(value: string) {
  const trimmed = value.trim();
  return trimmed.startsWith("+") ? `+${trimmed.slice(1).replace(/\D/g, "")}` : trimmed.replace(/\D/g, "");
}

function isPhone(value: string) {
  return phonePattern.test(normalizePhone(value));
}

function friendlyAuthError(message: string) {
  const lower = message.toLowerCase();
  if (lower.includes("invalid login credentials")) return "Invalid email or password.";
  if (lower.includes("email not confirmed")) return "Please verify your email before signing in.";
  if (lower.includes("token has expired") || lower.includes("otp_expired")) return "OTP expired. Please request a new code.";
  if (lower.includes("invalid") && lower.includes("otp")) return "Invalid OTP. Please enter the correct 6-digit code.";
  if (lower.includes("rate limit")) return "Too many attempts. Please wait a moment and try again.";
  return "Unable to sign in. Please try again.";
}

async function validateMembership() {
  const supabase = createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return { ok: false, message: "Unable to verify your account." };
  const { data: active, error } = await supabase
    .from("shop_users")
    .select("id")
    .eq("user_id", auth.user.id)
    .eq("is_active", true)
    .is("deleted_at", null)
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();
  if (error) return { ok: false, message: "Unable to verify your Billnivo account." };
  if (active) return { ok: true, message: "" };

  const { data: anyMembership } = await supabase
    .from("shop_users")
    .select("id,is_active")
    .eq("user_id", auth.user.id)
    .is("deleted_at", null)
    .limit(1)
    .maybeSingle();
  if (anyMembership && !anyMembership.is_active) return { ok: false, message: "Your account is inactive." };
  return { ok: false, message: "No Billnivo shop is assigned to this account." };
}

export function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const { addToast } = useBillnivo();
  const [mode, setMode] = useState<"password" | "otp">("password");
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [remember, setRemember] = useState(true);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [forgotOpen, setForgotOpen] = useState(false);
  const [otpSent, setOtpSent] = useState(false);
  const [otp, setOtp] = useState("");
  const [countdown, setCountdown] = useState(0);

  const nextPath = useMemo(() => {
    const next = params.get("next");
    return next && next.startsWith("/") && !next.startsWith("//") ? next : "/";
  }, [params]);

  useEffect(() => {
    const saved = localStorage.getItem("billnivo-login-identifier");
    if (saved) setIdentifier(saved);

    if (params.get("loggedOut") === "1") addToast("Logged out successfully.", "success");
    const reason = params.get("reason");
    if (reason === "inactive") setError("Your account is inactive.");
    if (reason === "membership") setError("No active Billnivo shop is assigned to this account.");
    if (params.get("authError") === "callback") setError("The authentication link is invalid or expired. Please try again.");
  }, [addToast, params]);

  useEffect(() => {
    if (countdown <= 0) return;
    const timer = window.setInterval(() => setCountdown((value) => Math.max(0, value - 1)), 1000);
    return () => window.clearInterval(timer);
  }, [countdown]);

  const finishLogin = async (successMessage: string) => {
    const membership = await validateMembership();
    if (!membership.ok) {
      await createClient().auth.signOut();
      setError(membership.message);
      return false;
    }
    if (remember) localStorage.setItem("billnivo-login-identifier", identifier.trim());
    else localStorage.removeItem("billnivo-login-identifier");
    addToast(successMessage, "success");
    router.replace('sales/pos');
    router.refresh();
    return true;
  };

  const passwordLogin = async (event: FormEvent) => {
    event.preventDefault();
    setError("");
    const email = identifier.trim().toLowerCase();
    if (!email) return setError("Email is required.");
    if (!emailPattern.test(email)) {
      if (isPhone(identifier)) return setError("Use OTP Login to sign in with a mobile number.");
      return setError("Enter a valid email address.");
    }
    if (!password) return setError("Password is required.");

    setBusy(true);
    try {
      const { error: signInError } = await createClient().auth.signInWithPassword({ email, password });
      if (signInError) throw signInError;
      await finishLogin("Login successful. Welcome back!");
    } catch (signInError) {
      const message = signInError instanceof Error ? signInError.message : "";
      setError(friendlyAuthError(message));
    } finally {
      setBusy(false);
    }
  };

  const sendOtp = async () => {
    setError("");
    const value = identifier.trim();
    if (!value) return setError("Email or mobile number is required.");

    const supabase = createClient();
    setBusy(true);
    try {
      if (isPhone(value)) {
        const phone = normalizePhone(value);
        const { error: otpError } = await supabase.auth.signInWithOtp({ phone, options: { shouldCreateUser: false } });
        if (otpError) throw otpError;
      } else {
        const email = value.toLowerCase();
        if (!emailPattern.test(email)) return setError("Enter a valid email address or international mobile number.");
        const { error: otpError } = await supabase.auth.signInWithOtp({
          email,
          options: {
            shouldCreateUser: false,
            emailRedirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(nextPath)}`,
          },
        });
        if (otpError) throw otpError;
      }
      setOtpSent(true);
      setOtp("");
      setCountdown(30);
      addToast("OTP sent successfully.", "success");
    } catch (otpError) {
      const message = otpError instanceof Error ? otpError.message : "";
      setError(friendlyAuthError(message));
    } finally {
      setBusy(false);
    }
  };

  const verifyOtp = async () => {
    setError("");
    if (otp.length !== 6) return setError("Enter the 6-digit OTP.");
    const value = identifier.trim();
    setBusy(true);
    try {
      const supabase = createClient();
      const result = isPhone(value)
        ? await supabase.auth.verifyOtp({ phone: normalizePhone(value), token: otp, type: "sms" })
        : await supabase.auth.verifyOtp({ email: value.toLowerCase(), token: otp, type: "email" });
      if (result.error) throw result.error;
      await finishLogin("OTP verified successfully.");
    } catch (verifyError) {
      const message = verifyError instanceof Error ? verifyError.message : "";
      setError(friendlyAuthError(message) === "Unable to sign in. Please try again." ? "Invalid OTP. Please enter the correct 6-digit code." : friendlyAuthError(message));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <div className="w-full max-w-[430px] rounded-2xl border border-slate-200 bg-white p-6 shadow-[0_24px_70px_-38px_rgba(15,23,42,.4)] sm:p-7 dark:border-slate-700 dark:bg-[#102333]">
        <div className="grid grid-cols-2 border-b border-slate-200 dark:border-slate-700">
          <button type="button" onClick={() => { setMode("password"); setError(""); }} className={`relative pb-3 text-xs font-medium ${mode === "password" ? "text-slate-900 dark:text-white" : "text-slate-400"}`}>Password Login{mode === "password" && <span className="absolute inset-x-0 -bottom-px h-0.5 bg-indigo-600" />}</button>
          <button type="button" onClick={() => { setMode("otp"); setError(""); }} className={`relative pb-3 text-xs font-medium ${mode === "otp" ? "text-indigo-600 dark:text-violet-400" : "text-slate-400"}`}>OTP Login{mode === "otp" && <span className="absolute inset-x-0 -bottom-px h-0.5 bg-indigo-600" />}</button>
        </div>

        <div className="pt-6">
          <h2 className="text-2xl font-bold tracking-tight text-slate-950 dark:text-white">Welcome back</h2>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Sign in to continue to Billnivo</p>
        </div>

        {mode === "password" ? (
          <form onSubmit={passwordLogin} className="mt-6 space-y-4">
            <div>
              <label className="mb-1.5 block text-[11px] font-medium text-slate-700 dark:text-slate-300">Email or Mobile Number</label>
              <div className="relative"><Mail className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" /><input value={identifier} onChange={(event) => setIdentifier(event.target.value)} autoComplete="username" placeholder="Enter email or mobile number" className="h-11 w-full rounded-lg border border-slate-200 bg-white pl-10 pr-3 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-900 dark:text-white" /></div>
            </div>

            <div>
              <label className="mb-1.5 block text-[11px] font-medium text-slate-700 dark:text-slate-300">Password</label>
              <PasswordInput value={password} onChange={setPassword} />
            </div>

            <div className="flex items-center justify-between gap-3">
              <label className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400"><input type="checkbox" checked={remember} onChange={(event) => setRemember(event.target.checked)} className="size-3.5 rounded border-slate-300 accent-indigo-600" />Remember me</label>
              <button type="button" onClick={() => setForgotOpen(true)} className="text-[11px] font-medium text-indigo-600 hover:text-indigo-700 dark:text-violet-400">Forgot password?</button>
            </div>

            {error && <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2.5 text-[11px] leading-5 text-rose-600 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">{error}</div>}

            <button type="submit" disabled={busy} className="h-11 w-full rounded-lg bg-gradient-to-r from-indigo-600 to-violet-600 text-sm font-semibold text-white shadow-md shadow-indigo-500/15 transition hover:brightness-105 disabled:opacity-60">{busy ? "Signing in..." : "Sign In"}</button>

            <div className="flex items-center gap-3"><span className="h-px flex-1 bg-slate-200 dark:bg-slate-700" /><span className="text-[10px] text-slate-400">or</span><span className="h-px flex-1 bg-slate-200 dark:bg-slate-700" /></div>
            <button type="button" onClick={() => { setMode("otp"); setError(""); }} className="flex h-11 w-full items-center justify-center gap-2 rounded-lg border border-indigo-300 text-xs font-semibold text-indigo-600 hover:bg-indigo-50 dark:border-indigo-500/50 dark:text-violet-300 dark:hover:bg-indigo-500/10"><Smartphone className="size-4" />Sign in with OTP</button>
          </form>
        ) : (
          <div className="mt-6 space-y-4">
            <div>
              <label className="mb-1.5 block text-[11px] font-medium text-slate-700 dark:text-slate-300">Mobile Number or Email</label>
              <div className="relative"><Smartphone className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" /><input value={identifier} onChange={(event) => { setIdentifier(event.target.value); setOtpSent(false); setOtp(""); }} placeholder="+91 98765 43210 or you@example.com" className="h-11 w-full rounded-lg border border-slate-200 bg-white pl-10 pr-3 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-900 dark:text-white" /></div>
            </div>

            <button type="button" onClick={sendOtp} disabled={busy || (otpSent && countdown > 0)} className="h-11 w-full rounded-lg bg-gradient-to-r from-indigo-600 to-violet-600 text-sm font-semibold text-white disabled:opacity-60">{busy && !otpSent ? "Sending OTP..." : otpSent && countdown > 0 ? `Resend OTP in 00:${String(countdown).padStart(2, "0")}` : otpSent ? "Resend OTP" : "Send OTP"}</button>

            {otpSent && (
              <div className="space-y-3">
                <label className="block text-[11px] font-medium text-slate-700 dark:text-slate-300">Enter 6-digit OTP</label>
                <OtpInput value={otp} onChange={setOtp} />
                <button type="button" onClick={verifyOtp} disabled={busy || otp.length !== 6} className="h-11 w-full rounded-lg bg-gradient-to-r from-indigo-600 to-violet-600 text-sm font-semibold text-white disabled:opacity-60">{busy ? "Verifying..." : "Verify OTP"}</button>
              </div>
            )}

            {error && <div className="rounded-lg border border-rose-300 bg-rose-50 px-3 py-2.5 text-[11px] leading-5 text-rose-600 dark:border-rose-500/40 dark:bg-rose-500/10 dark:text-rose-300">{error}</div>}
          </div>
        )}

        <p className="mt-7 text-center text-[11px] text-slate-500 dark:text-slate-400">Don&apos;t have an account? <button type="button" onClick={() => addToast("Account creation is managed by your Billnivo administrator.", "info")} className="font-semibold text-indigo-600 dark:text-violet-400">Create account</button></p>
      </div>

      <ForgotPasswordDialog open={forgotOpen} onClose={() => setForgotOpen(false)} />
    </>
  );
}
