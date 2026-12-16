"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useCurrency } from "@/src/contexts/currency-context";
import { fmt } from "@/src/lib/currency";

interface Transaction {
  _id: string;
  description: string;
  valueInCents: number;
  transactionDate: string | null;
  settleDate: string | null;
  categoryId: string;
  status: string;
  currency?: string;
}

interface Category {
  categoryId: string;
  category: string;
  color?: string;
}

type Filter = "all" | "expense" | "income";
const FILTERS: { id: Filter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "expense", label: "Spending" },
  { id: "income", label: "Income" },
];

function prettify(id: string) {
  return id.split("-").map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(" ");
}

export default function RecentTransactions({ version = 0, limit = 8 }: { version?: number; limit?: number }) {
  const { preferredCurrency } = useCurrency();
  const [txns, setTxns] = useState<Transaction[]>([]);
  const [cats, setCats] = useState<Record<string, Category>>({});
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<Filter>("all");

  useEffect(() => {
    Promise.all([
      fetch("/api/transactions/all").then((r) => r.json()),
      fetch("/api/categories").then((r) => r.json()),
    ])
      .then(([t, c]) => {
        setTxns(t.transactions ?? []);
        const map: Record<string, Category> = {};
        for (const cat of (c.categories ?? []) as Category[]) map[cat.categoryId] = cat;
        setCats(map);
      })
      .catch(console.error)
      .finally(() => setLoading(false));
  }, [version]);

  const rows = useMemo(() => {
    const dated = (t: Transaction) => new Date(t.transactionDate ?? t.settleDate ?? 0).getTime();
    return [...txns]
      .filter((t) => (filter === "all" ? true : filter === "income" ? t.valueInCents > 0 : t.valueInCents < 0))
      .sort((a, b) => dated(b) - dated(a))
      .slice(0, limit);
  }, [txns, filter, limit]);

  return (
    <section aria-labelledby="tx-h" className="flex min-w-0 flex-col gap-4 rounded-3xl border border-line bg-surface pt-6 pb-2">
      <div className="flex flex-wrap items-center gap-3 px-6">
        <h2 id="tx-h" className="mr-auto font-display text-lg font-semibold">
          Recent transactions
        </h2>
        <div role="group" aria-label="Filter by type" className="flex gap-1 rounded-xl border border-line p-1">
          {FILTERS.map(({ id, label }) => (
            <button
              key={id}
              type="button"
              aria-pressed={filter === id}
              onClick={() => setFilter(id)}
              className={`min-h-9 rounded-lg px-3.5 text-sm font-medium transition-colors ${
                filter === id ? "bg-[#1e2633] text-ink" : "text-ink-3 hover:text-ink"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[560px] border-separate border-spacing-0 text-left">
          <thead>
            <tr className="text-xs text-ink-3">
              <th scope="col" className="w-[16%] border-b border-line px-6 py-3 font-medium">Date</th>
              <th scope="col" className="w-[38%] border-b border-line px-4 py-3 font-medium">Description</th>
              <th scope="col" className="w-[22%] border-b border-line px-4 py-3 font-medium">Category</th>
              <th scope="col" className="w-[24%] border-b border-line px-6 py-3 text-right font-medium">Amount</th>
            </tr>
          </thead>
          <tbody>
            {loading &&
              Array.from({ length: 5 }).map((_, i) => (
                <tr key={i}>
                  <td colSpan={4} className="border-b border-line px-6 py-3">
                    <span className="block h-5 animate-pulse rounded-md bg-raised" />
                  </td>
                </tr>
              ))}
            {!loading && rows.length === 0 && (
              <tr>
                <td colSpan={4} className="px-6 py-10 text-center text-ink-3">
                  No transactions yet. Sync with Up Bank or add one.
                </td>
              </tr>
            )}
            {rows.map((t) => {
              const cat = cats[t.categoryId];
              const income = t.valueInCents > 0;
              const raw = t.transactionDate ?? t.settleDate;
              return (
                <tr key={t._id} className="hover:bg-hover">
                  <td className="num border-b border-line px-6 py-3 text-[13px] text-ink-2">
                    {raw ? new Date(raw).toLocaleDateString("en-AU", { day: "2-digit", month: "short" }) : "—"}
                  </td>
                  <th scope="row" className="max-w-0 truncate border-b border-line px-4 py-3 font-medium">
                    {t.description}
                    {t.status === "HELD" && <span className="ml-2 text-xs font-normal text-warn">Pending</span>}
                  </th>
                  <td className="border-b border-line px-4 py-3">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-raised px-2.5 py-1 text-xs">
                      <span className="size-2 rounded-full" style={{ background: cat?.color ?? "#94a3b8" }} aria-hidden="true" />
                      {cat?.category ?? prettify(t.categoryId || "other")}
                    </span>
                  </td>
                  <td className={`num border-b border-line px-6 py-3 text-right ${income ? "text-income" : ""}`}>
                    {fmt(t.valueInCents, t.currency ?? "AUD", preferredCurrency, true).replace(/^-/, "−")}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <Link href="/dashboard/transactions" className="px-6 pt-1 pb-3 text-[13px] text-mint hover:text-emerald-300">
        View all transactions →
      </Link>
    </section>
  );
}
