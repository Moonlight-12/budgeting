"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useCurrency } from "@/src/contexts/currency-context";
import { fmt } from "@/src/lib/currency";
import { currentPeriod } from "@/src/lib/period";
import { useHydrated } from "@/src/lib/use-hydrated";
import { SpendingModal } from "./chart";

const R = 52;
const C = 2 * Math.PI * R;

/**
 * Hero card: how much is left this period, a ring for % spent, and a daily
 * allowance that keeps the user on track.
 */
export default function LeftToSpend({ version = 0 }: { version?: number }) {
  const { preferredCurrency, billingStartDay } = useCurrency();
  const [spentCents, setSpentCents] = useState(0);
  const [budgetCents, setBudgetCents] = useState(0);
  const [budgetIsIncome, setBudgetIsIncome] = useState(false);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [showSpending, setShowSpending] = useState(false);

  const f = (cents: number) => fmt(cents, "AUD", preferredCurrency);

  useEffect(() => {
    // Cancel in-flight requests when the period changes so stale
    // responses can't overwrite newer ones.
    const ctrl = new AbortController();
    const utcOffset = new Date().getTimezoneOffset();
    const q = `utcOffset=${utcOffset}&billingStartDay=${billingStartDay}`;
    const get = (url: string) =>
      fetch(url, { signal: ctrl.signal }).then((r) => {
        if (!r.ok) throw new Error(`${url} → ${r.status}`);
        return r.json();
      });
    Promise.all([get(`/api/transactions/calculate-monthly?${q}`), get("/api/budget"), get(`/api/transactions/summary?${q}`)])
      .then(([spending, budget, summary]) => {
        if (ctrl.signal.aborted) return;
        setSpentCents(Math.abs(spending.totalAmountInCents ?? Math.round((spending.totalAmount ?? 0) * 100)));
        const target = budget.monthlyTarget || 0;
        setBudgetIsIncome(!(target > 0));
        setBudgetCents(target > 0 ? Math.round(target * 100) : summary.totalIncome || 0);
        setFailed(false);
      })
      .catch((err) => {
        if (ctrl.signal.aborted) return;
        console.error(err);
        setFailed(true);
      })
      .finally(() => {
        if (!ctrl.signal.aborted) setLoading(false);
      });
    return () => ctrl.abort();
  }, [billingStartDay, version]);

  const period = currentPeriod(billingStartDay);
  const hydrated = useHydrated();
  const remaining = budgetCents - spentCents;
  const over = remaining < 0;
  const pctSpent = budgetCents > 0 ? Math.min(spentCents / budgetCents, 1) : 0;
  const perDay = !over && period.daysLeft > 0 ? Math.floor(remaining / period.daysLeft) : 0;

  return (
    <section
      aria-labelledby="left-h"
      className="flex flex-wrap items-center gap-6 rounded-3xl border border-line bg-[radial-gradient(120%_140%_at_0%_0%,#12201f_0%,#11141b_55%)] p-6 sm:gap-8 sm:p-7"
    >
      <button
        type="button"
        onClick={() => !loading && setShowSpending(true)}
        aria-label="Show this period's spending"
        className="group rounded-full"
      >
        <svg width="140" height="140" viewBox="0 0 140 140" role="img" aria-label={`${Math.round(pctSpent * 100)}% of budget spent`}>
          <circle cx="70" cy="70" r={R} fill="none" stroke="var(--color-line)" strokeWidth="12" />
          <circle
            cx="70"
            cy="70"
            r={R}
            fill="none"
            stroke={over ? "var(--color-spend)" : "var(--color-mint)"}
            strokeWidth="12"
            strokeLinecap="round"
            strokeDasharray={C}
            strokeDashoffset={loading ? C : C * (1 - pctSpent)}
            transform="rotate(-90 70 70)"
            className="transition-[stroke-dashoffset] duration-700 ease-out"
          />
          <text x="70" y="68" textAnchor="middle" className="fill-ink font-mono text-2xl font-semibold">
            {loading ? "—" : `${Math.round(pctSpent * 100)}%`}
          </text>
          <text x="70" y="88" textAnchor="middle" className="fill-ink-3 text-[11px]">
            spent
          </text>
        </svg>
      </button>

      <div className="flex min-w-[220px] flex-col gap-2">
        <h2 id="left-h" className="text-[13px] font-medium tracking-[0.08em] text-ink-3 uppercase">
          {over ? "Over budget by" : "Left to spend"}
        </h2>
        <p className={`num text-4xl font-semibold tracking-tight sm:text-5xl ${over ? "text-spend" : ""}`}>
          {loading || failed ? "—" : f(Math.abs(remaining))}
        </p>
        {failed && (
          <p role="alert" className="text-sm text-danger">
            Couldn&apos;t load your budget right now. Refresh to try again.
          </p>
        )}
        <p className={`text-ink-2 ${failed ? "hidden" : ""}`}>
          of {loading ? "—" : f(budgetCents)} {budgetIsIncome ? "income" : "budget"} ·{" "}
          {hydrated ? `${period.daysLeft} ${period.daysLeft === 1 ? "day" : "days"} left` : "— days left"} ·{" "}
          <Link href="/dashboard/categories#target" className="text-mint hover:text-mint-strong">
            {budgetIsIncome ? "Set a budget" : "Edit budget"}
          </Link>
        </p>
        {!loading && !failed && !over && budgetCents > 0 && (
          <p className="mt-1 inline-flex self-start rounded-full bg-mint-wash px-3 py-1.5 text-[13px] font-medium text-mint">
            ≈&nbsp;<span className="num">{f(perDay)}</span>&nbsp;a day keeps you on track
          </p>
        )}
        {!loading && !failed && over && (
          <p className="mt-1 inline-flex self-start rounded-full bg-[#2a1c12] px-3 py-1.5 text-[13px] font-medium text-spend">
            Try to hold off on extras until {period.end.toLocaleDateString("en-AU", { day: "numeric", month: "short" })}
          </p>
        )}
      </div>

      {showSpending && (
        <SpendingModal
          onClose={() => setShowSpending(false)}
          spending={spentCents / 100}
          budget={budgetCents / 100}
          billingStartDay={billingStartDay}
        />
      )}
    </section>
  );
}
