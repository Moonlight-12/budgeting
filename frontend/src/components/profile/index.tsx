"use client";

import { useEffect, useState, useCallback } from "react";
import { Mail, Chrome, CheckCircle, Loader2, Lock, Eye, EyeOff, Coins, X } from "lucide-react";
import { useCurrency } from "@/src/contexts/currency-context";
import { SignOutSection, UpBankSection } from "./up-bank-section";
import { useEscape } from "@/src/components/ui/use-escape";

declare global {
  interface Window {
    google?: {
      accounts: {
        id: {
          initialize: (config: { client_id: string; callback: (res: { credential: string }) => void }) => void;
          renderButton: (el: HTMLElement, opts: object) => void;
        };
      };
    };
  }
}

interface UserProfile {
  _id: string;
  username: string;
  email?: string;
  googleId?: string;
}

type ModalStep = "input" | "otp";

export default function ProfilePage() {
  const { preferredCurrency, setCurrency } = useCurrency();
  const [user, setUser] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [showLinkModal, setShowLinkModal] = useState(false);
  const closeLinkModal = useCallback(() => setShowLinkModal(false), []);

  // Modal state
  const [step, setStep] = useState<ModalStep>("input");
  const [email, setEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [googleLoading, setGoogleLoading] = useState(false);

  // Change password state
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [pwSubmitting, setPwSubmitting] = useState(false);
  const [pwError, setPwError] = useState("");
  const [pwSuccess, setPwSuccess] = useState("");
  const [showCurrentPw, setShowCurrentPw] = useState(false);
  const [showNewPw, setShowNewPw] = useState(false);
  const [showConfirmPw, setShowConfirmPw] = useState(false);

  useEffect(() => {
    fetch("/api/users/profile")
      .then((r) => r.json())
      .then((data) => setUser(data.user ?? null))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const handleGoogleCredential = useCallback(async (response: { credential: string }) => {
    setGoogleLoading(true);
    setError("");
    try {
      const res = await fetch("/api/users/link-google", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ credential: response.credential }),
      });
      const data = await res.json();
      if (res.ok) {
        setUser((prev) => prev ? { ...prev, googleId: "linked", email: data.email ?? prev.email } : prev);
        setShowLinkModal(false);
      } else {
        setError(data.message || "Failed to link Google account");
      }
    } catch {
      setError("Network error");
    } finally {
      setGoogleLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!showLinkModal) return;
    const clientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID;
    if (!clientId) return;

    const init = () => {
      window.google?.accounts.id.initialize({ client_id: clientId, callback: handleGoogleCredential });
      const btn = document.getElementById("google-link-btn");
      if (btn) {
        window.google?.accounts.id.renderButton(btn, { theme: "outline", size: "large", width: btn.offsetWidth || 320, text: "signin_with" });
      }
    };

    if (window.google) { init(); return; }
    const existing = document.getElementById("google-gsi");
    if (existing) { existing.addEventListener("load", init); return; }
    const script = document.createElement("script");
    script.id = "google-gsi";
    script.src = "https://accounts.google.com/gsi/client";
    script.async = true;
    script.defer = true;
    script.onload = init;
    document.body.appendChild(script);
  }, [showLinkModal, handleGoogleCredential]);

  useEffect(() => {
    if (showLinkModal) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "";
    }
    return () => { document.body.style.overflow = ""; };
  }, [showLinkModal]);

  const handleSendOtp = async () => {
    if (!email.trim()) return;
    setSubmitting(true);
    setError("");
    try {
      const res = await fetch("/api/users/link-email/send-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim() }),
      });
      const data = await res.json();
      if (res.ok) {
        setStep("otp");
      } else {
        setError(data.message || "Failed to send OTP");
      }
    } catch {
      setError("Network error");
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyOtp = async () => {
    if (!otp.trim()) return;
    setSubmitting(true);
    setError("");
    try {
      const res = await fetch("/api/users/link-email/verify-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim(), otp: otp.trim() }),
      });
      const data = await res.json();
      if (res.ok) {
        setUser((prev) => prev ? { ...prev, email: data.email } : prev);
        setShowLinkModal(false);
      } else {
        setError(data.message || "Invalid OTP");
      }
    } catch {
      setError("Network error");
    } finally {
      setSubmitting(false);
    }
  };

  const handleChangePassword = async () => {
    setPwError("");
    setPwSuccess("");

    if (!currentPassword || !newPassword || !confirmPassword) {
      setPwError("All fields are required");
      return;
    }
    if (newPassword.length < 6) {
      setPwError("New password must be at least 6 characters");
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwError("New passwords do not match");
      return;
    }

    setPwSubmitting(true);
    try {
      const res = await fetch("/api/auth/change-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password: currentPassword, newPassword }),
      });
      const data = await res.json();
      if (res.ok) {
        setPwSuccess("Password changed. Signing out…");
        await fetch("/api/auth/signout", { method: "POST" });
        window.location.href = "/auth/signin";
        return;
      } else {
        setPwError(data.error || data.message || "Failed to change password");
      }
    } catch {
      setPwError("Network error");
    } finally {
      setPwSubmitting(false);
    }
  };

  const openModal = () => {
    setStep("input");
    setEmail("");
    setOtp("");
    setError("");
    setShowLinkModal(true);
  };

  useEscape(closeLinkModal);

  const showGoogle = !!process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID;

  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center" role="status" aria-label="Loading profile">
        <Loader2 size={20} className="animate-spin text-ink-3" />
      </div>
    );
  }

  return (
    <main className="mx-auto flex max-w-[760px] flex-col gap-5 px-4 py-6 sm:px-6 lg:px-10">
      <header className="flex flex-col gap-1">
        <h1 className="font-display text-2xl font-semibold sm:text-[28px]">Profile</h1>
        <p className="text-ink-3">Your account, bank connection and preferences</p>
      </header>

      <UpBankSection />

      <section aria-labelledby="account-h" className="flex flex-col rounded-3xl border border-line bg-surface">
        <h2 id="account-h" className="px-6 pt-6 pb-2 font-display text-lg font-semibold">Account</h2>
        <div className="divide-y divide-line">
        {/* Username */}
        <div className="flex items-center justify-between px-6 py-4">
          <div>
            <p className="text-xs text-zinc-500 mb-0.5">Username</p>
            <p className="text-white text-sm font-medium">{user?.username}</p>
          </div>
        </div>

        {/* Email */}
        <div className="flex items-center justify-between px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex size-9 items-center justify-center rounded-xl bg-raised" aria-hidden="true">
              <Mail size={14} className="text-zinc-400" />
            </div>
            <div>
              <p className="text-xs text-zinc-500 mb-0.5">Email</p>
              {user?.email ? (
                <p className="text-white text-sm flex items-center gap-1.5">
                  {user.email}
                  <CheckCircle size={13} className="text-mint" aria-label="Verified" />
                </p>
              ) : (
                <p className="text-zinc-500 text-sm">Not linked</p>
              )}
            </div>
          </div>
          {!user?.email && (
            <button
              onClick={openModal}
              className="min-h-9 rounded-lg border border-line-strong px-3.5 text-sm hover:bg-hover"
            >
              Link
            </button>
          )}
        </div>

        {/* Google */}
        <div className="flex items-center justify-between px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex size-9 items-center justify-center rounded-xl bg-raised" aria-hidden="true">
              <Chrome size={14} className="text-zinc-400" />
            </div>
            <div>
              <p className="text-xs text-zinc-500 mb-0.5">Google</p>
              {user?.googleId ? (
                <p className="text-white text-sm flex items-center gap-1.5">
                  Connected
                  <CheckCircle size={13} className="text-mint" aria-label="Verified" />
                </p>
              ) : (
                <p className="text-zinc-500 text-sm">Not linked</p>
              )}
            </div>
          </div>
          {!user?.googleId && (
            <button
              onClick={openModal}
              className="min-h-9 rounded-lg border border-line-strong px-3.5 text-sm hover:bg-hover"
            >
              Link
            </button>
          )}
        </div>
        </div>
      </section>

      {/* Display Currency */}
      <section aria-labelledby="currency-h" className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-line bg-surface p-6">
        <h2 id="currency-h" className="sr-only">Display currency</h2>
        <div className="flex items-center gap-3">
          <Coins size={18} className="text-ink-3" aria-hidden="true" />
          <div>
          <p className="font-medium">
            {preferredCurrency === "IDR" ? "Indonesian Rupiah (IDR)" : "Australian Dollar (AUD)"}
          </p>
          <p className="mt-0.5 text-[13px] text-ink-3">Display currency · 1 AUD = 11,000 IDR</p>
          </div>
        </div>
        <div role="group" aria-label="Display currency" className="flex gap-1 rounded-xl border border-line p-1">
          <button
            onClick={() => setCurrency("AUD")}
            aria-pressed={preferredCurrency === "AUD"}
            className={`min-h-9 rounded-lg px-4 text-sm font-medium transition-colors ${preferredCurrency === "AUD" ? "bg-[#1e2633] text-ink" : "text-ink-3 hover:text-ink"}`}
          >
            AUD
          </button>
          <button
            onClick={() => setCurrency("IDR")}
            aria-pressed={preferredCurrency === "IDR"}
            className={`min-h-9 rounded-lg px-4 text-sm font-medium transition-colors ${preferredCurrency === "IDR" ? "bg-[#1e2633] text-ink" : "text-ink-3 hover:text-ink"}`}
          >
            IDR
          </button>
        </div>
      </section>

      {/* Change Password */}
      <section aria-labelledby="pw-h" className="flex flex-col gap-4 rounded-3xl border border-line bg-surface p-6">
        <h2 id="pw-h" className="flex items-center gap-2 font-display text-lg font-semibold">
          <Lock size={16} className="text-ink-3" aria-hidden="true" />
          Change password
        </h2>
        <div className="space-y-1.5">
          <label className="text-[13px] text-ink-3">Current password</label>
          <div className="relative">
            <input
              type={showCurrentPw ? "text" : "password"}
              value={currentPassword}
              onChange={(e) => { setCurrentPassword(e.target.value); setPwError(""); setPwSuccess(""); }}
              placeholder="Enter current password"
              className="min-h-11 w-full rounded-xl border border-line-strong bg-rail px-3.5 pr-11 text-ink outline-none placeholder:text-ink-3 focus:border-mint-line"
            />
            <button
              type="button"
              onClick={() => setShowCurrentPw(!showCurrentPw)}
              aria-label="Show or hide password"
              className="absolute right-1 top-1/2 flex size-9 -translate-y-1/2 items-center justify-center text-ink-3 hover:text-ink"
            >
              {showCurrentPw ? <EyeOff size={14} /> : <Eye size={14} />}
            </button>
          </div>
        </div>

        <div className="space-y-1.5">
          <label className="text-[13px] text-ink-3">New password</label>
          <div className="relative">
            <input
              type={showNewPw ? "text" : "password"}
              value={newPassword}
              onChange={(e) => { setNewPassword(e.target.value); setPwError(""); setPwSuccess(""); }}
              placeholder="Enter new password"
              className="min-h-11 w-full rounded-xl border border-line-strong bg-rail px-3.5 pr-11 text-ink outline-none placeholder:text-ink-3 focus:border-mint-line"
            />
            <button
              type="button"
              onClick={() => setShowNewPw(!showNewPw)}
              aria-label="Show or hide password"
              className="absolute right-1 top-1/2 flex size-9 -translate-y-1/2 items-center justify-center text-ink-3 hover:text-ink"
            >
              {showNewPw ? <EyeOff size={14} /> : <Eye size={14} />}
            </button>
          </div>
        </div>

        <div className="space-y-1.5">
          <label className="text-[13px] text-ink-3">Confirm new password</label>
          <div className="relative">
            <input
              type={showConfirmPw ? "text" : "password"}
              value={confirmPassword}
              onChange={(e) => { setConfirmPassword(e.target.value); setPwError(""); setPwSuccess(""); }}
              onKeyDown={(e) => { if (e.key === "Enter") handleChangePassword(); }}
              placeholder="Re-enter new password"
              className="min-h-11 w-full rounded-xl border border-line-strong bg-rail px-3.5 pr-11 text-ink outline-none placeholder:text-ink-3 focus:border-mint-line"
            />
            <button
              type="button"
              onClick={() => setShowConfirmPw(!showConfirmPw)}
              aria-label="Show or hide password"
              className="absolute right-1 top-1/2 flex size-9 -translate-y-1/2 items-center justify-center text-ink-3 hover:text-ink"
            >
              {showConfirmPw ? <EyeOff size={14} /> : <Eye size={14} />}
            </button>
          </div>
        </div>

        {pwError && <p role="alert" className="text-sm text-danger">{pwError}</p>}
        {pwSuccess && <p role="status" className="text-sm text-mint">{pwSuccess}</p>}

        <button
          onClick={handleChangePassword}
          disabled={!currentPassword || !newPassword || !confirmPassword || pwSubmitting}
          className="min-h-12 w-full rounded-xl bg-mint font-semibold text-mint-ink hover:bg-mint-strong disabled:opacity-40 disabled:cursor-not-allowed transition-colors flex items-center justify-center gap-2"
        >
          {pwSubmitting && <Loader2 size={14} className="animate-spin" />}
          Update password
        </button>
      </section>

      <SignOutSection />

      {/* Link modal */}
      {showLinkModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
          onClick={() => setShowLinkModal(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Link account"
            className="w-full max-w-sm space-y-4 rounded-3xl border border-line-strong bg-surface p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-semibold">Link account</h2>
              <button type="button" onClick={closeLinkModal} aria-label="Close" className="flex size-9 items-center justify-center rounded-lg text-ink-3 hover:bg-hover hover:text-ink">
                <X size={16} />
              </button>
            </div>

            {step === "input" ? (
              <>
                <div className="space-y-2">
                  <label className="text-[13px] text-ink-3">Email address</label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    onKeyDown={(e) => { if (e.key === "Enter") handleSendOtp(); }}
                    placeholder="you@example.com"
                    className="w-full bg-zinc-800 border border-white/10 rounded-lg px-3 py-2 text-sm text-white placeholder:text-zinc-600 focus:outline-none focus:border-white/25"
                  />
                </div>

                {error && <p className="text-xs text-rose-400">{error}</p>}

                <button
                  onClick={handleSendOtp}
                  disabled={!email.trim() || submitting}
                  className="min-h-12 w-full rounded-xl bg-mint font-semibold text-mint-ink hover:bg-mint-strong disabled:opacity-40 disabled:cursor-not-allowed transition-colors flex items-center justify-center gap-2"
                >
                  {submitting && <Loader2 size={14} className="animate-spin" />}
                  Send verification code
                </button>
              </>
            ) : (
              <>
                <p className="text-xs text-zinc-400">Enter the 6-digit code sent to <span className="text-white">{email}</span></p>
                <div className="space-y-2">
                  <input
                    type="text"
                    value={otp}
                    onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
                    onKeyDown={(e) => { if (e.key === "Enter") handleVerifyOtp(); }}
                    placeholder="000000"
                    maxLength={6}
                    className="w-full bg-zinc-800 border border-white/10 rounded-lg px-3 py-2 text-sm text-white placeholder:text-zinc-600 focus:outline-none focus:border-white/25 tracking-widest text-center font-mono"
                  />
                </div>

                {error && <p className="text-xs text-rose-400">{error}</p>}

                <div className="flex gap-2">
                  <button
                    onClick={() => { setStep("input"); setOtp(""); setError(""); }}
                    className="flex-1 py-2 rounded-lg border border-white/10 text-zinc-400 text-sm hover:text-white hover:border-white/20 transition-colors"
                  >
                    Back
                  </button>
                  <button
                    onClick={handleVerifyOtp}
                    disabled={otp.length !== 6 || submitting}
                    className="flex-1 py-2 rounded-lg bg-mint text-mint-ink text-sm font-medium hover:bg-mint-strong disabled:opacity-40 disabled:cursor-not-allowed transition-colors flex items-center justify-center gap-2"
                  >
                    {submitting && <Loader2 size={14} className="animate-spin" />}
                    Verify
                  </button>
                </div>
              </>
            )}

            {showGoogle && step === "input" && (
              <>
                <div className="flex items-center gap-3">
                  <div className="flex-1 h-px bg-white/8" />
                  <span className="text-xs text-zinc-500">or</span>
                  <div className="flex-1 h-px bg-white/8" />
                </div>
                {googleLoading ? (
                  <div className="w-full h-10 flex items-center justify-center text-sm text-zinc-500">
                    <Loader2 size={14} className="animate-spin mr-2" /> Linking…
                  </div>
                ) : (
                  <div id="google-link-btn" className="w-full flex justify-center" />
                )}
              </>
            )}
          </div>
        </div>
      )}
    </main>
  );
}
