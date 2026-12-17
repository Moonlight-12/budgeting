"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";

interface SyncContextValue {
  /** True while a user-triggered sync is running. */
  syncing: boolean;
  /** "HH:MM" of the last successful sync, or null. */
  lastSyncedAt: string | null;
  /** Human-readable result of the last user-triggered sync. */
  result: string | null;
  clearResult: () => void;
  /** Masked Up Bank token when one is saved; null when not connected; undefined while loading. */
  upToken: string | null | undefined;
  setUpToken: (masked: string | null) => void;
  /** Bumped after every successful sync so pages can refetch. */
  version: number;
  sync: (opts?: { full?: boolean; silent?: boolean }) => Promise<void>;
}

const SyncContext = createContext<SyncContextValue | null>(null);

export function SyncProvider({ children }: { children: React.ReactNode }) {
  const [syncing, setSyncing] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [result, setResult] = useState<string | null>(null);
  const [upToken, setUpToken] = useState<string | null | undefined>(undefined);
  const [version, setVersion] = useState(0);
  const started = useRef(false);

  const sync = useCallback(async ({ full = false, silent = false } = {}) => {
    if (!silent) {
      setSyncing(true);
      setResult(null);
    }
    try {
      const url = full ? "/api/transactions/sync?full=true" : "/api/transactions/sync";
      const response = await fetch(url, { method: "POST" });
      const data = await response.json();
      if (response.ok) {
        setLastSyncedAt(new Date().toLocaleTimeString("en-AU", { hour: "2-digit", minute: "2-digit" }));
        if (data.saved || data.recategorized || !silent) setVersion((v) => v + 1);
        if (!silent) {
          const parts = [`${data.saved} new`, `${data.skipped} skipped`];
          if (data.recategorized) parts.push(`${data.recategorized} recategorised`);
          setResult(parts.join(" · "));
        }
      } else if (!silent) {
        setResult(data.message || "Sync failed");
      }
    } catch {
      if (!silent) setResult("Network error — try again");
    } finally {
      if (!silent) setSyncing(false);
    }
  }, []);

  useEffect(() => {
    // Run once per app session, not on every page change.
    if (started.current) return;
    started.current = true;
    fetch("/api/users/up-token")
      .then((r) => r.json())
      .then((data) => setUpToken(data.hasToken ? data.maskedToken : null))
      .catch(() => setUpToken(null));
    sync({ silent: true });
  }, [sync]);

  useEffect(() => {
    // Transactions can arrive in the background (automatic sync), so refresh
    // what's on screen when the user returns to the tab, at most once a minute.
    let last = Date.now();
    const onVisible = () => {
      if (document.visibilityState !== "visible" || Date.now() - last < 60_000) return;
      last = Date.now();
      setVersion((v) => v + 1);
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, []);

  return (
    <SyncContext.Provider
      value={{ syncing, lastSyncedAt, result, clearResult: () => setResult(null), upToken, setUpToken, version, sync }}
    >
      {children}
    </SyncContext.Provider>
  );
}

export function useSync() {
  const ctx = useContext(SyncContext);
  if (!ctx) throw new Error("useSync must be used inside <SyncProvider>");
  return ctx;
}
