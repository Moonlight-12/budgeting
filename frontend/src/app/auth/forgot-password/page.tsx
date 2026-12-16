"use client";

import { useState } from "react";
import { Button } from "@/src/components/ui/button";
import { Field, FieldGroup, FieldLabel } from "@/src/components/ui/field";
import { Input } from "@/src/components/ui/input";
import Link from "next/link";

export default function ForgotPasswordPage() {
  const [step, setStep] = useState<"email" | "reset">("email");
  const [email, setEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);

  const handleSendCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to send code");
        return;
      }
      setStep("reset");
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const handleReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (newPassword !== confirm) {
      setError("Passwords do not match");
      return;
    }
    setLoading(true);
    try {
      const res = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, otp, newPassword }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to reset password");
        return;
      }
      setDone(true);
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div>
      <div>
        {done ? (
          <div className="py-4 text-center space-y-4">
            <p className="text-ink font-semibold">Password reset!</p>
            <p className="text-sm text-ink-3">You can now sign in with your new password.</p>
            <Link href="/auth/signin" className="block w-full">
              <Button className="w-full h-12 rounded-xl text-[15px] font-semibold">Sign in</Button>
            </Link>
          </div>
        ) : step === "email" ? (
          <form className="flex flex-col" onSubmit={handleSendCode}>
            <h1 className="mb-1 font-display text-2xl font-semibold">Forgot password</h1>
            <p className="mb-6 text-ink-2">Enter your linked email and we will send you a reset code.</p>

            <FieldGroup>
              <Field>
                <FieldLabel>Email</FieldLabel>
                <Input className="h-11 rounded-xl bg-rail px-3.5"
                  type="email"
                  placeholder="you@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </Field>
            </FieldGroup>

            {error && <p className="text-sm text-danger mt-3">{error}</p>}

            <Button className="w-full mt-5 h-12 rounded-xl text-[15px] font-semibold" type="submit" disabled={loading}>
              {loading ? "Sending..." : "Send code"}
            </Button>

            <p className="text-center text-sm text-ink-3 mt-4">
              <Link href="/auth/signin" className="font-medium text-mint hover:underline">
                Back to sign in
              </Link>
            </p>
          </form>
        ) : (
          <form className="flex flex-col" onSubmit={handleReset}>
            <h1 className="mb-1 font-display text-2xl font-semibold">Reset password</h1>
            <p className="mb-6 text-ink-2">Enter the code sent to {email}.</p>

            <FieldGroup>
              <Field>
                <FieldLabel>Code</FieldLabel>
                <Input className="h-11 rounded-xl bg-rail px-3.5"
                  placeholder="6-digit code"
                  value={otp}
                  onChange={(e) => setOtp(e.target.value)}
                />
              </Field>
            </FieldGroup>

            <FieldGroup className="my-4">
              <Field>
                <FieldLabel>New password</FieldLabel>
                <Input className="h-11 rounded-xl bg-rail px-3.5"
                  type="password"
                  placeholder="New password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                />
              </Field>
            </FieldGroup>

            <FieldGroup className="my-4">
              <Field>
                <FieldLabel>Confirm password</FieldLabel>
                <Input className="h-11 rounded-xl bg-rail px-3.5"
                  type="password"
                  placeholder="Confirm password"
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                />
              </Field>
            </FieldGroup>

            {error && <p className="text-sm text-danger mb-3">{error}</p>}

            <Button className="w-full h-12 rounded-xl text-[15px] font-semibold" type="submit" disabled={loading}>
              {loading ? "Resetting..." : "Reset password"}
            </Button>

            <p className="text-center text-sm text-ink-3 mt-4">
              <button type="button" onClick={() => { setStep("email"); setError(""); }} className="font-medium text-mint hover:underline">
                Use a different email
              </button>
            </p>
          </form>
        )}
      </div>
    </div>
  );
}
