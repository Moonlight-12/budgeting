"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Plus } from "lucide-react";
import { useCurrency } from "@/src/contexts/currency-context";
import { fmt } from "@/src/lib/currency";

interface Goal {
  _id: string;
  name: string;
  targetAmount: number;
  currentAmount: number;
  color: string;
  deadline?: string;
}

export default function GoalsPreview() {
  const { preferredCurrency } = useCurrency();
  const [goals, setGoals] = useState<Goal[]>([]);
  const [loading, setLoading] = useState(true);
  const f = (cents: number) => fmt(cents, "AUD", preferredCurrency);

  useEffect(() => {
    fetch("/api/savings-goals")
      .then((r) => r.json())
      .then((d) => setGoals(d.goals ?? []))
      .catch(console.error)
      .finally(() => setLoading(false));
  }, []);

  return (
    <section aria-labelledby="g-h" className="flex flex-col gap-4 rounded-3xl border border-line bg-surface p-6">
      <div className="flex items-center justify-between">
        <h2 id="g-h" className="font-display text-lg font-semibold">
          Savings goals
        </h2>
        <Link
          href="/dashboard/goals?new=1"
          aria-label="Add savings goal"
          className="flex size-9 items-center justify-center rounded-xl border border-line-strong hover:bg-hover"
        >
          <Plus size={16} />
        </Link>
      </div>
      {loading && <div className="h-20 animate-pulse rounded-2xl bg-raised" />}
      {!loading && goals.length === 0 && (
        <p className="rounded-2xl bg-rail p-4 text-sm text-ink-3">
          No goals yet. <Link href="/dashboard/goals?new=1" className="text-mint">Add one</Link> to start tracking.
        </p>
      )}
      {goals.slice(0, 3).map((g) => {
        const pct = g.targetAmount > 0 ? Math.min(100, Math.round((g.currentAmount / g.targetAmount) * 100)) : 0;
        return (
          <Link
            key={g._id}
            href="/dashboard/goals"
            className="flex flex-col gap-2.5 rounded-2xl border border-line bg-rail p-4 text-ink hover:border-line-strong"
          >
            <span className="flex justify-between gap-2">
              <span className="truncate font-semibold">{g.name}</span>
              <span className="num text-mint">{pct}%</span>
            </span>
            <span className="h-1.5 overflow-hidden rounded-full bg-line" aria-hidden="true">
              <span className="block h-full rounded-full bg-mint" style={{ width: `${pct}%` }} />
            </span>
            <span className="flex justify-between text-xs text-ink-3">
              <span className="num">
                {f(g.currentAmount)} / {f(g.targetAmount)}
              </span>
              <span>
                {g.deadline
                  ? `by ${new Date(g.deadline).toLocaleDateString("en-AU", { month: "short", year: "numeric" })}`
                  : "No deadline"}
              </span>
            </span>
          </Link>
        );
      })}
    </section>
  );
}
