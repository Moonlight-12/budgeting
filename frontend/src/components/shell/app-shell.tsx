"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { CircleDot, LayoutGrid, List, PieChart, Plus, RefreshCw, User, X } from "lucide-react";
import { SyncProvider, useSync } from "./sync-context";

const NAV = [
  { href: "/dashboard", label: "Overview", icon: LayoutGrid },
  { href: "/dashboard/transactions", label: "Transactions", icon: List },
  { href: "/dashboard/categories", label: "Categories", icon: PieChart },
  { href: "/dashboard/goals", label: "Savings goals", icon: CircleDot },
  { href: "/profile", label: "Profile", icon: User },
] as const;

function isActive(pathname: string, href: string) {
  return href === "/dashboard" ? pathname === "/dashboard" : pathname.startsWith(href);
}

export function Logo() {
  return (
    <span className="flex items-center gap-2.5">
      <svg width="28" height="28" viewBox="0 0 28 28" aria-hidden="true">
        <circle cx="14" cy="14" r="11" fill="none" stroke="currentColor" strokeWidth="2" className="text-mint" />
        <circle cx="14" cy="14" r="4" className="fill-mint" />
      </svg>
      <span className="font-display text-lg font-bold tracking-wide">Budget</span>
    </span>
  );
}

function SyncCard() {
  const { syncing, lastSyncedAt, upToken, sync } = useSync();
  const connected = !!upToken;
  return (
    <div className="flex flex-col gap-2.5 rounded-2xl border border-line bg-surface p-3.5">
      <div className="flex items-center gap-2 text-xs text-ink-3">
        <span
          className={`size-2 rounded-full ${connected ? "bg-mint shadow-[0_0_8px_var(--color-mint)]" : "bg-warn"}`}
          aria-hidden="true"
        />
        {upToken === undefined ? "Checking Up Bank…" : connected ? "Up Bank connected" : "Up Bank not connected"}
      </div>
      {connected ? (
        <>
          <p className="text-[13px]">
            {lastSyncedAt ? (
              <>Last synced <span className="num">{lastSyncedAt}</span></>
            ) : (
              "Not synced yet"
            )}
          </p>
          <button
            type="button"
            onClick={() => sync()}
            disabled={syncing}
            className="flex min-h-10 items-center justify-center gap-2 rounded-xl border border-line-strong text-sm transition-colors hover:bg-hover disabled:opacity-60"
          >
            <RefreshCw size={15} className={syncing ? "animate-spin" : ""} aria-hidden="true" />
            {syncing ? "Syncing…" : "Sync now"}
          </button>
        </>
      ) : (
        upToken === null && (
          <Link href="/profile#up-bank" className="text-[13px] font-medium text-mint hover:text-emerald-300">
            Connect your Up Bank token →
          </Link>
        )
      )}
    </div>
  );
}

function SyncToast() {
  const { result, clearResult } = useSync();
  if (!result) return null;
  return (
    <div
      role="status"
      className="fixed bottom-24 left-1/2 z-40 flex -translate-x-1/2 items-center gap-3 rounded-xl border border-line-strong bg-raised px-4 py-2.5 text-sm shadow-xl lg:bottom-6"
    >
      <span>Sync complete · {result}</span>
      <button type="button" onClick={clearResult} aria-label="Dismiss" className="rounded-md p-1 text-ink-3 hover:text-ink">
        <X size={14} />
      </button>
    </div>
  );
}

function Rail() {
  const pathname = usePathname();
  return (
    <nav
      aria-label="Main"
      className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col gap-7 border-r border-line bg-rail px-4 py-6 lg:flex"
    >
      <Link href="/dashboard" className="px-2 text-ink hover:text-ink">
        <Logo />
      </Link>
      <ul className="flex flex-col gap-1">
        {NAV.map(({ href, label, icon: Icon }) => {
          const active = isActive(pathname, href);
          return (
            <li key={href}>
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={`flex min-h-11 items-center gap-3 rounded-xl px-3 transition-colors ${
                  active ? "bg-[#151c24] font-semibold text-mint" : "text-ink-2 hover:bg-hover hover:text-ink"
                }`}
              >
                <Icon size={18} aria-hidden="true" />
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
      <div className="mt-auto">
        <SyncCard />
      </div>
    </nav>
  );
}

function TabBar() {
  const pathname = usePathname();
  const tabs = [NAV[0], NAV[1], null, NAV[3], NAV[4]];
  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-30 flex items-center justify-around border-t border-line bg-rail/95 px-3 pt-2 pb-[max(1rem,env(safe-area-inset-bottom))] backdrop-blur lg:hidden"
    >
      {tabs.map((tab) => {
        if (!tab) {
          return (
            <Link
              key="add"
              href="/dashboard/transactions?add=1"
              aria-label="Add transaction"
              className="-mt-6 flex size-14 items-center justify-center rounded-2xl bg-mint text-mint-ink shadow-[0_8px_24px_rgba(94,234,212,0.25)]"
            >
              <Plus size={24} strokeWidth={2.4} />
            </Link>
          );
        }
        const active = isActive(pathname, tab.href);
        const Icon = tab.icon;
        return (
          <Link
            key={tab.href}
            href={tab.href}
            aria-current={active ? "page" : undefined}
            className={`flex min-h-12 min-w-14 flex-col items-center justify-center gap-1 text-[11px] ${
              active ? "font-semibold text-mint" : "text-ink-2"
            }`}
          >
            <Icon size={22} aria-hidden="true" />
            {tab.label === "Transactions" ? "Activity" : tab.label === "Savings goals" ? "Goals" : tab.label}
          </Link>
        );
      })}
    </nav>
  );
}

export default function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <SyncProvider>
      <div className="flex min-h-dvh bg-canvas text-ink">
        <Rail />
        <div className="min-w-0 flex-1 pb-28 lg:pb-0">{children}</div>
      </div>
      <TabBar />
      <SyncToast />
    </SyncProvider>
  );
}

/** Shared page frame: consistent padding and a title row. */
export function PageHeader({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: React.ReactNode;
  children?: React.ReactNode;
}) {
  return (
    <header className="flex flex-wrap items-center gap-3">
      <div className="mr-auto flex flex-col gap-1">
        <h1 className="font-display text-2xl font-semibold sm:text-[28px]">{title}</h1>
        {subtitle && <div className="text-ink-3">{subtitle}</div>}
      </div>
      {children}
    </header>
  );
}

export function MobileSyncButton() {
  const { syncing, sync, upToken } = useSync();
  if (!upToken) return null;
  return (
    <button
      type="button"
      onClick={() => sync()}
      disabled={syncing}
      aria-label="Sync with Up Bank"
      className="flex size-11 items-center justify-center rounded-xl border border-line-strong text-ink hover:bg-hover disabled:opacity-60 lg:hidden"
    >
      <RefreshCw size={18} className={syncing ? "animate-spin" : ""} />
    </button>
  );
}
