"use client";

import { CircularProgress } from "@heroui/progress";
import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { useCurrency } from "@/src/contexts/currency-context";
import { toDisplayValue, fmtCurrency } from "@/src/lib/currency";

interface Transaction {
  _id: string;
  description: string;
  valueInCents: number;
  transactionDate: string | null;
  settleDate: string | null;
  categoryId: string;
}


function fmtDate(raw: string | null) {
  if (!raw) return "—";
  return new Date(raw).toLocaleDateString("en-AU", {
    day: "numeric",
    month: "short",
  });
}

export function SpendingModal({
  onClose,
  spending,
  budget,
  billingStartDay,
}: {
  onClose: () => void;
  spending: number;
  budget: number;
  billingStartDay: number;
}) {
  const { preferredCurrency } = useCurrency();
  const fmtAmount = (cents: number) => fmtCurrency(toDisplayValue(cents, "AUD", preferredCurrency), preferredCurrency, true);
  const fmtVal = (audCents: number) => fmtCurrency(toDisplayValue(audCents, "AUD", preferredCurrency), preferredCurrency);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Cancel in-flight requests when the period changes so stale
    // responses can't overwrite newer ones.
    const ctrl = new AbortController();
    const utcOffset = new Date().getTimezoneOffset();
    fetch(`/api/transactions/monthly?utcOffset=${utcOffset}&billingStartDay=${billingStartDay}`, { signal: ctrl.signal })
      .then((r) => r.json())
      .then((data) => setTransactions(data.transactions ?? []))
      .catch((err) => {
        if (err?.name !== "AbortError") console.error(err);
      })
      .finally(() => {
        if (!ctrl.signal.aborted) setLoading(false);
      });
    return () => ctrl.abort();
  }, [billingStartDay]);

  useEffect(() => {
    function handleEsc(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    document.addEventListener("keydown", handleEsc);
    return () => document.removeEventListener("keydown", handleEsc);
  }, [onClose]);

  // Only show expenses (negative amounts)
  const expenses = transactions
    .filter((t) => t.valueInCents < 0)
    .sort((a, b) => {
      const da = new Date(a.transactionDate ?? a.settleDate ?? "").getTime();
      const db = new Date(b.transactionDate ?? b.settleDate ?? "").getTime();
      return db - da;
    });

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" />

      <div
        className="relative w-full max-w-lg max-h-[80vh] bg-zinc-900 border border-line-strong rounded-2xl shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-line shrink-0">
          <div>
            <h3 className="text-sm font-semibold text-ink">
              Current Period Spending
            </h3>
            <p className="text-xs text-zinc-500 mt-0.5">
              {fmtVal(spending * 100)} spent of {fmtVal(budget * 100)} budget
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-ink hover:bg-zinc-800 transition-colors"
          >
            <X size={16} />
          </button>
        </div>

        {/* Summary bar */}
        <div className="px-5 py-3 border-b border-line flex items-center gap-3">
          <div className="flex-1 h-2 bg-zinc-800 rounded-full overflow-hidden">
            <div
              className="h-full rounded-full transition-all"
              style={{
                width: `${Math.min((spending / budget) * 100, 100)}%`,
                backgroundColor: spending > budget ? "#f43f5e" : "#10b981",
              }}
            />
          </div>
          <span className="text-xs text-zinc-500 num shrink-0">
            {budget > 0 ? `${Math.round((spending / budget) * 100)}%` : "—"}
          </span>
        </div>

        {/* Transaction list */}
        <div className="overflow-y-auto flex-1">
          {loading ? (
            <p className="text-zinc-500 text-sm text-center py-10">
              Loading...
            </p>
          ) : expenses.length === 0 ? (
            <p className="text-zinc-500 text-sm text-center py-10">
              No spending this period
            </p>
          ) : (
            <table className="w-full text-sm">
              <tbody>
                {expenses.map((txn) => (
                  <tr
                    key={txn._id}
                    className="border-b border-line hover:bg-white/[0.02] transition-colors"
                  >
                    <td className="px-5 py-3 text-zinc-500 whitespace-nowrap text-xs w-16">
                      {fmtDate(txn.transactionDate ?? txn.settleDate)}
                    </td>
                    <td className="px-3 py-3 text-ink truncate max-w-[240px]">
                      {txn.description}
                    </td>
                    <td className="px-5 py-3 text-right text-rose-400 font-medium num whitespace-nowrap">
                      {fmtAmount(txn.valueInCents)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        {/* Footer */}
        {!loading && expenses.length > 0 && (
          <div className="px-5 py-3 border-t border-line flex items-center justify-between text-xs text-zinc-500 shrink-0">
            <span>{expenses.length} transactions</span>
            <span className="text-ink font-medium">
              Total: {fmtVal(spending * 100)}
            </span>
          </div>
        )}
      </div>
    </div>
  );
}

export default function Chart() {
  const { preferredCurrency, billingStartDay } = useCurrency();
  const fmtVal = (audCents: number) => fmtCurrency(toDisplayValue(audCents, "AUD", preferredCurrency), preferredCurrency);
  const [spending, setSpending] = useState(0);
  const [budget, setBudget] = useState(0);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);

  useEffect(() => {
    // Cancel in-flight requests when the period changes so stale
    // responses can't overwrite newer ones.
    const ctrl = new AbortController();
    const utcOffset = new Date().getTimezoneOffset();
    Promise.all([
      fetch(`/api/transactions/calculate-monthly?utcOffset=${utcOffset}&billingStartDay=${billingStartDay}`, { signal: ctrl.signal }),
      fetch("/api/budget", { signal: ctrl.signal }),
      fetch(`/api/transactions/summary?utcOffset=${utcOffset}&billingStartDay=${billingStartDay}`, { signal: ctrl.signal }),
    ])
      .then(async ([spendingRes, budgetRes, summaryRes]) => {
        const spendingData = await spendingRes.json();
        const budgetData = await budgetRes.json();
        const summaryData = await summaryRes.json();
        setSpending(Math.abs(spendingData.totalAmount || 0));
        const target = budgetData.monthlyTarget || 0;
        const income = (summaryData.totalIncome || 0) / 100;
        setBudget(target > 0 ? target : income);
      })
      .catch((err) => {
        if (err?.name !== "AbortError") console.error(err);
      })
      .finally(() => {
        if (!ctrl.signal.aborted) setLoading(false);
      });
    return () => ctrl.abort();
  }, [billingStartDay]);

  const remaining = budget - spending;
  const percentage = budget > 0 ? Math.max(Math.min((remaining / budget) * 100, 100), 0) : 0;
  const isOverBudget = spending > budget;

  return (
    <>
      <div
        className="flex flex-col items-center gap-3 cursor-pointer group"
        onClick={() => !loading && setShowModal(true)}
      >
        <CircularProgress
          classNames={{
            svg: "w-32 h-32 group-hover:drop-shadow-[0_0_8px_rgba(16,185,129,0.2)] transition-[filter]",
            indicator: isOverBudget ? "stroke-rose-500" : "stroke-emerald-500",
            value: "text-xl font-semibold text-ink",
            label: "text-zinc-500 text-xs",
          }}
          showValueLabel={true}
          value={loading ? 0 : percentage}
          valueLabel={loading ? "..." : fmtVal(remaining * 100)}
          label={loading ? "Loading..." : `left of ${fmtVal(budget * 100)}`}
        />
        {!loading && (
          <p className="text-xs text-center">
            {isOverBudget ? (
              <span className="text-rose-400">
                Over by {fmtVal(Math.abs(remaining) * 100)}
              </span>
            ) : (
              <span className="text-zinc-500 group-hover:text-zinc-400 transition-colors">
                Click to view spending
              </span>
            )}
          </p>
        )}
      </div>

      {showModal && (
        <SpendingModal
          onClose={() => setShowModal(false)}
          spending={spending}
          budget={budget}
          billingStartDay={billingStartDay}
        />
      )}
    </>
  );
}
