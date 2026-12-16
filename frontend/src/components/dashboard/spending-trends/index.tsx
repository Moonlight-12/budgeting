"use client";

import { useEffect, useState } from "react";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, ReferenceLine } from "recharts";
import { useCurrency } from "@/src/contexts/currency-context";
import { toDisplayValue, fmtCurrency } from "@/src/lib/currency";

interface TrendPoint {
  label: string;
  spending: number;
  income: number;
}

function CustomTooltip({ active, payload, label, preferredCurrency }: {
  active?: boolean;
  payload?: { value: number; name: string }[];
  label?: string;
  preferredCurrency: string;
}) {
  if (!active || !payload?.length) return null;
  const fmt = (cents: number) => fmtCurrency(toDisplayValue(cents, "AUD", preferredCurrency), preferredCurrency);
  return (
    <div className="rounded-xl border border-line-strong bg-raised px-3 py-2 text-xs shadow-xl">
      <p className="text-zinc-400 mb-1">{label}</p>
      {payload.map((p) => (
        <p key={p.name} className={`num ${p.name === "spending" ? "text-spend" : "text-income"}`}>
          {p.name === "spending" ? "Spent" : "Income"}: {fmt(p.value)}
        </p>
      ))}
    </div>
  );
}

export default function SpendingTrends({ version = 0 }: { version?: number }) {
  const { preferredCurrency, billingStartDay } = useCurrency();
  const [trends, setTrends] = useState<TrendPoint[]>([]);
  const [loading, setLoading] = useState(true);
  const fmt = (cents: number) => fmtCurrency(toDisplayValue(cents, "AUD", preferredCurrency), preferredCurrency);

  useEffect(() => {
    // Cancel in-flight requests when the period changes so stale
    // responses can't overwrite newer ones.
    const ctrl = new AbortController();
    const utcOffset = new Date().getTimezoneOffset();
    fetch(`/api/transactions/spending-trends?utcOffset=${utcOffset}&months=6&billingStartDay=${billingStartDay}`, { signal: ctrl.signal })
      .then((r) => r.json())
      .then((data) => setTrends(data.trends ?? []))
      .catch((err) => {
        if (err?.name !== "AbortError") console.error(err);
      })
      .finally(() => {
        if (!ctrl.signal.aborted) setLoading(false);
      });
    return () => ctrl.abort();
  }, [billingStartDay, version]);

  const maxSpending = Math.max(...trends.map((t) => t.spending), 1);

  return (
    <section aria-labelledby="trends-h" className="h-full rounded-3xl border border-line bg-surface p-6">
      <div className="flex items-center justify-between mb-4">
        <div>
          <h2 id="trends-h" className="font-display text-lg font-semibold">Spending trends</h2>
          <p className="mt-0.5 text-[13px] text-ink-3">Last 6 billing periods</p>
        </div>
        {!loading && trends.length > 0 && (
          <div className="flex items-center gap-4 text-xs text-ink-2">
            <span className="flex items-center gap-1.5"><span className="inline-block size-2.5 rounded-sm bg-income" />Income</span>
            <span className="flex items-center gap-1.5"><span className="inline-block size-2.5 rounded-sm bg-spend" />Spending</span>
          </div>
        )}
      </div>

      {loading ? (
        <div className="h-48 animate-pulse rounded-2xl bg-raised" aria-label="Loading" />
      ) : trends.length === 0 ? (
        <div className="flex h-48 items-center justify-center text-sm text-ink-3">No data yet — sync to see trends</div>
      ) : (
        <div role="img" aria-label="Income and spending for the last six billing periods">
        <ResponsiveContainer width="100%" height={220}>
          <BarChart data={trends} barGap={4} margin={{ top: 4, right: 4, bottom: 0, left: 0 }}>
            <XAxis dataKey="label" tick={{ fill: "#98a2b3", fontSize: 11, fontFamily: "var(--font-mono)" }} axisLine={false} tickLine={false} />
            <YAxis
              tick={{ fill: "#98a2b3", fontSize: 10, fontFamily: "var(--font-mono)" }}
              axisLine={false}
              tickLine={false}
              width={56}
              tickFormatter={(v) => fmt(v)}
            />
            <Tooltip content={<CustomTooltip preferredCurrency={preferredCurrency} />} cursor={{ fill: "rgba(255,255,255,0.03)" }} />
            <ReferenceLine y={maxSpending} stroke="rgba(255,255,255,0.04)" strokeDasharray="3 3" />
            <Bar dataKey="income" fill="#60a5fa" radius={[4, 4, 0, 0]} />
            <Bar dataKey="spending" fill="#fb923c" radius={[4, 4, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
        </div>
      )}
    </section>
  );
}
