"use client";

import { Button } from "@/src/components/ui/button";
import { Field, FieldGroup, FieldLabel } from "@/src/components/ui/field";
import { Input } from "@/src/components/ui/input";
import { useState, useEffect, useCallback } from "react";
import Link from "next/link";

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

export default function SigninForm() {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);

  const handleGoogleCredential = useCallback(async (response: { credential: string }) => {
    setGoogleLoading(true);
    setError("");
    try {
      const res = await fetch("/api/auth/google", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ credential: response.credential }),
      });
      if (res.ok) {
        window.location.href = "/dashboard";
      } else {
        const data = await res.json();
        setError(data.error || "Google sign-in failed");
      }
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setGoogleLoading(false);
    }
  }, []);

  useEffect(() => {
    const clientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID;
    if (!clientId) return;

    function tryInit() {
      if (window.google) {
        initGoogle(clientId!);
      } else {
        const existingScript = document.getElementById("google-gsi");
        if (existingScript) {
          existingScript.addEventListener("load", () => initGoogle(clientId!), { once: true });
        } else {
          const script = document.createElement("script");
          script.id = "google-gsi";
          script.src = "https://accounts.google.com/gsi/client";
          script.async = true;
          script.defer = true;
          script.onload = () => initGoogle(clientId!);
          document.body.appendChild(script);
        }
      }
    }

    tryInit();

    // Re-init when page is restored from bfcache (back navigation in native apps)
    const handlePageShow = (e: PageTransitionEvent) => {
      if (e.persisted) setTimeout(() => initGoogle(clientId!), 0);
    };
    window.addEventListener("pageshow", handlePageShow);
    return () => window.removeEventListener("pageshow", handlePageShow);
  }, [handleGoogleCredential]);

  function initGoogle(clientId: string) {
    window.google?.accounts.id.initialize({
      client_id: clientId,
      callback: handleGoogleCredential,
    });
    const btn = document.getElementById("google-signin-btn");
    if (btn) {
      window.google?.accounts.id.renderButton(btn, {
        theme: "filled_black",
        size: "large",
        width: btn.offsetWidth || 320,
        text: "signin_with",
      });
    }
  }

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const response = await fetch("/api/auth/signin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });

      if (!response.ok) {
        const data = await response.json();
        setError(data.message || "Sign in failed");
        return;
      }

      window.location.href = "/dashboard";
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const showGoogle = !!process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID;

  return (
    <form className="flex flex-col" onSubmit={handleSubmit}>
      <h1 className="mb-1 font-display text-2xl font-semibold">Welcome back</h1>
      <p className="mb-6 text-ink-2">Sign in to see what&apos;s left to spend.</p>
      <FieldGroup>
        <Field>
          <FieldLabel>Username</FieldLabel>
          <Input className="h-11 rounded-xl bg-rail px-3.5"
            autoComplete="username"
            placeholder="Username"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
          />
        </Field>
      </FieldGroup>

      <FieldGroup className="my-5">
        <Field>
          <FieldLabel>Password</FieldLabel>
          <Input className="h-11 rounded-xl bg-rail px-3.5"
            type="password"
            autoComplete="current-password"
            placeholder="Password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </Field>
      </FieldGroup>

      {error && (
        <p role="alert" className="mb-3 text-sm text-danger">
          {error}
        </p>
      )}

      <Button className="w-full h-12 rounded-xl text-[15px] font-semibold" type="submit" disabled={loading}>
        {loading ? "Signing in…" : "Sign in"}
      </Button>

      <p className="text-right text-sm mt-2">
        <Link href="/auth/forgot-password" className="text-[13px] text-ink-2 hover:text-ink hover:underline">
          Forgot password?
        </Link>
      </p>

      <p className="text-center text-sm text-ink-3 mt-4">
        Don&apos;t have an account?{" "}
        <Link href="/auth/signup" className="font-medium text-mint hover:underline">
          Create one
        </Link>
      </p>

      {showGoogle && (
        <>
          <div className="flex items-center gap-3 my-4">
            <div className="flex-1 h-px bg-line" />
            <span className="text-xs text-ink-3">or</span>
            <div className="flex-1 h-px bg-line" />
          </div>

          {googleLoading ? (
            <div className="w-full h-10 flex items-center justify-center text-sm text-ink-3">
              Signing in…
            </div>
          ) : (
            <div id="google-signin-btn" className="w-full flex justify-center" />
          )}
        </>
      )}
    </form>
  );
}
