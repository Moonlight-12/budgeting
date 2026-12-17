"use client";

import { useEffect, useState } from "react";
import { Link2, Loader2, RefreshCw, Zap } from "lucide-react";
import { useSync } from "@/src/components/shell/sync-context";

export function UpBankSection() {
  const { upToken, setUpToken, sync, syncing, lastSyncedAt } = useSync();
  const [editing, setEditing] = useState(false);
  const [token, setToken] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const connected = !!upToken;
  const showForm = editing || upToken === null;

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token.trim()) return setError("Paste your Up Bank personal access token.");
    setSaving(true);
    setError("");
    try {
      const res = await fetch("/api/users/up-token", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ upApiKey: token.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Couldn't save the token");
      setUpToken(data.maskedToken ?? "connected");
      setToken("");
      setEditing(false);
      sync();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't save the token");
    } finally {
      setSaving(false);
    }
  };

  return (
    <section id="up-bank" aria-labelledby="up-h" className="flex scroll-mt-6 flex-col gap-4 rounded-3xl border border-line bg-surface p-6">
      <div className="flex flex-wrap items-center gap-3">
        <span className="flex size-10 items-center justify-center rounded-xl bg-mint-wash text-mint" aria-hidden="true">
          <Link2 size={18} />
        </span>
        <div className="mr-auto flex flex-col">
          <h2 id="up-h" className="font-display text-lg font-semibold">Up Bank</h2>
          <p className="text-[13px] text-ink-3">
            {upToken === undefined
              ? "Checking…"
              : connected
                ? `Connected · ${lastSyncedAt ? `last synced ${new Date(lastSyncedAt).toLocaleTimeString("en-AU", { hour: "numeric", minute: "2-digit" })}` : "not synced yet this session"}`
                : "Not connected"}
          </p>
        </div>
        <span className={`flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs ${connected ? "bg-mint-wash text-mint" : "bg-raised text-ink-3"}`}>
          <span className={`size-1.5 rounded-full ${connected ? "bg-mint" : "bg-ink-3"}`} aria-hidden="true" />
          {connected ? "Connected" : "Offline"}
        </span>
      </div>

      {connected && !editing && (
        <>
          <p className="num truncate rounded-xl bg-rail px-3.5 py-3 text-[13px] text-ink-2">{upToken}</p>
          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={() => sync()}
              disabled={syncing}
              className="flex min-h-11 items-center gap-2 rounded-xl bg-mint px-4 font-semibold text-mint-ink hover:bg-mint-strong disabled:opacity-60"
            >
              <RefreshCw size={15} className={syncing ? "animate-spin" : ""} aria-hidden="true" />
              {syncing ? "Syncing…" : "Sync now"}
            </button>
            <button
              type="button"
              onClick={() => sync({ full: true })}
              disabled={syncing}
              className="min-h-11 rounded-xl border border-line-strong px-4 hover:bg-hover disabled:opacity-60"
            >
              Full re-sync
            </button>
            <button type="button" onClick={() => setEditing(true)} className="min-h-11 rounded-xl px-3 text-ink-2 hover:bg-hover hover:text-ink">
              Replace token
            </button>
          </div>
          <p className="text-[13px] text-ink-3">
            Sync fetches only new transactions. Full re-sync re-reads your whole history from Up — use it if something looks missing.
          </p>
          <AutoSync />
        </>
      )}

      {showForm && (
        <form onSubmit={save} className="flex flex-col gap-3">
          <label className="flex flex-col gap-1.5 text-[13px] text-ink-3">
            Personal access token
            <input
              type="password"
              autoComplete="off"
              value={token}
              onChange={(e) => {
                setToken(e.target.value);
                setError("");
              }}
              placeholder="up:yeah:…"
              className="num min-h-11 rounded-xl border border-line-strong bg-rail px-3.5 text-ink outline-none placeholder:text-ink-3 focus:border-mint-line"
            />
          </label>
          <p className="text-[13px] text-ink-3">
            Get one at <span className="text-ink-2">api.up.com.au</span>. It&apos;s stored encrypted and only used to read your transactions.
          </p>
          {error && <p role="alert" className="text-sm text-danger">{error}</p>}
          <div className="flex gap-2.5">
            <button
              type="submit"
              disabled={saving}
              className="flex min-h-11 items-center gap-2 rounded-xl bg-mint px-4 font-semibold text-mint-ink hover:bg-mint-strong disabled:opacity-60"
            >
              {saving && <Loader2 size={14} className="animate-spin" />}
              {saving ? "Checking token…" : "Connect Up Bank"}
            </button>
            {editing && (
              <button type="button" onClick={() => setEditing(false)} className="min-h-11 rounded-xl border border-line-strong px-4 hover:bg-hover">
                Cancel
              </button>
            )}
          </div>
        </form>
      )}
    </section>
  );
}

/** Switch for Up Bank webhooks: new transactions arrive without pressing Sync. */
function AutoSync() {
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    fetch("/api/users/up-webhook")
      .then((r) => r.json())
      .then((d) => setEnabled(!!d.enabled))
      .catch(() => setEnabled(false));
  }, []);

  const toggle = async () => {
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/users/up-webhook", { method: enabled ? "DELETE" : "POST" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Couldn't change automatic sync");
      setEnabled(!!data.enabled);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't change automatic sync");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-2 border-t border-line pt-4">
      <div className="flex items-center gap-3">
        <Zap size={16} className={enabled ? "text-mint" : "text-ink-3"} aria-hidden="true" />
        <div className="mr-auto flex flex-col">
          <span id="autosync-label" className="font-medium">Automatic sync</span>
          <span className="text-[13px] text-ink-3">
            {enabled ? "On · Up sends new transactions here as they happen." : "Off · transactions update when you sync."}
          </span>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={!!enabled}
          aria-labelledby="autosync-label"
          onClick={toggle}
          disabled={busy || enabled === null}
          className={`relative h-7 w-12 shrink-0 rounded-full transition-colors disabled:opacity-60 ${enabled ? "bg-mint" : "bg-raised border border-line-strong"}`}
        >
          <span
            className={`absolute top-1/2 size-5 -translate-y-1/2 rounded-full bg-white shadow transition-[left] ${enabled ? "left-6" : "left-1"}`}
            aria-hidden="true"
          />
        </button>
      </div>
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
    </div>
  );
}

export function SignOutSection() {
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);

  const signOut = async () => {
    setBusy(true);
    await fetch("/api/auth/signout", { method: "POST" }).catch(() => {});
    window.location.href = "/auth/signin";
  };

  return (
    <section aria-labelledby="signout-h" className="flex flex-wrap items-center gap-3 rounded-3xl border border-line bg-surface p-6">
      <div className="mr-auto flex flex-col">
        <h2 id="signout-h" className="font-display text-lg font-semibold">Sign out</h2>
        <p className="text-[13px] text-ink-3">Signs you out on this device.</p>
      </div>
      {confirming ? (
        <span className="flex gap-2">
          <button type="button" onClick={() => setConfirming(false)} className="min-h-11 rounded-xl border border-line-strong px-4 hover:bg-hover">
            Stay signed in
          </button>
          <button
            type="button"
            onClick={signOut}
            disabled={busy}
            className="min-h-11 rounded-xl bg-[#f87171] px-4 font-semibold text-[#1f0707] disabled:opacity-60"
          >
            {busy ? "Signing out…" : "Yes, sign out"}
          </button>
        </span>
      ) : (
        <button
          type="button"
          onClick={() => setConfirming(true)}
          className="min-h-11 rounded-xl border border-danger-line px-4 text-danger hover:bg-[#2a1512]"
        >
          Sign out
        </button>
      )}
    </section>
  );
}
