"use client";

import { useEffect, useState } from "react";
import { useCurrency } from "@/src/contexts/currency-context";
import { fmt } from "@/src/lib/currency";

interface SummaryData {
  totalSpending: number;
  totalIncome: number;
  avgTransaction: number;
  biggestExpense: number;
  count: number;
}

export default function SummaryCards({ version = 0 }: { version?: number }) {
  const { preferredCurrency, billingStartDay } = useCurrency();
  const [data, setData] = useState<SummaryData | null>(null);
  const [loading, setLoading] = useState(true);

  // Summary data from Up Bank is always AUD cents
  const f = (cents: number) => fmt(Math.abs(cents), "AUD", preferredCurrency);

  useEffect(() => {
    // Cancel in-flight requests when the period changes so stale
    // responses can't overwrite newer ones.
    const ctrl = new AbortController();
    const utcOffset = new Date().getTimezoneOffset();
    fetch(`/api/transactions/summary?utcOffset=${utcOffset}&billingStartDay=${billingStartDay}`, { signal: ctrl.signal })
      .then((r) => r.json())
      .then(setData)
      .catch((err) => {
        if (err?.name !== "AbortError") console.error(err);
      })
      .finally(() => {
        if (!ctrl.signal.aborted) setLoading(false);
      });
    return () => ctrl.abort();
  }, [billingStartDay, version]);

  const tiles = [
    { label: "Total spent", value: data?.totalSpending, tone: "text-spend" },
    { label: "Total income", value: data?.totalIncome, tone: "text-income" },
    { label: "Biggest expense", value: data?.biggestExpense, tone: "" },
    {
      label: "Avg transaction",
      value: data?.avgTransaction,
      tone: "",
      note: data ? `${data.count} transaction${data.count === 1 ? "" : "s"}` : undefined,
    },
  ];

  return (
    <dl className="grid grid-cols-2 gap-3 sm:gap-4">
      {tiles.map(({ label, value, tone, note }) => (
        <div key={label} className="flex flex-col gap-1.5 rounded-2xl border border-line bg-surface p-4 sm:p-5">
          <dt className="text-xs text-ink-3">{label}</dt>
          <dd className={`num text-lg font-medium sm:text-[22px] ${tone}`}>
            {loading ? (
              <span className="inline-block h-6 w-24 animate-pulse rounded-md bg-raised" aria-label="Loading" />
            ) : (
              f(value ?? 0)
            )}
          </dd>
          {note && <dd className="text-xs text-ink-3">{note}</dd>}
        </div>
      ))}
    </dl>
  );
}
