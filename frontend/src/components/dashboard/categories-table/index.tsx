"use client";

import { useEffect, useState, useRef, useMemo } from "react";
import { TrendingDown, TrendingUp, Minus, X, Pencil, Check, PiggyBank, ChevronDown, ChevronUp, Loader2 } from "lucide-react";
import TransactionDetailModal from "@/src/components/dashboard/transactions-table/transaction-detail-modal";
import { useCurrency } from "@/src/contexts/currency-context";
import { useHydrated } from "@/src/lib/use-hydrated";
import { fmt as fmtCurrency } from "@/src/lib/currency";

interface Category {
  _id: string;
  categoryId: string;
  category: string;
  budget: number;
  color: string;
}

interface CategorySpend {
  _id: string;
  totalInCents: number;
}

interface Row {
  categoryId: string;
  name: string;
  color: string;
  budgetCents: number;
  allocationCents: number;
  spentCents: number;
  prevSpentCents: number;
}

interface Transaction {
  _id: string;
  description: string;
  valueInCents: number;
  transactionDate: string | null;
  settleDate: string | null;
  categoryId: string;
  upCategoryId: string | null;
  status: string;
  currency?: string;
}

interface Allocation {
  categoryId: string;
  amount: number;
}

// All Up Bank / budget data is AUD cents — formatters convert to preferred display currency
function useFormatters() {
  const { preferredCurrency } = useCurrency();
  return {
    fmt: (cents: number, txnCurrency = "AUD") => fmtCurrency(cents, txnCurrency, preferredCurrency),
    fmtFull: (cents: number, txnCurrency = "AUD") => fmtCurrency(cents, txnCurrency, preferredCurrency, true),
  };
}

function ordinal(n: number) {
  const s = ["th", "st", "nd", "rd"];
  const v = n % 100;
  return n + (s[(v - 20) % 10] ?? s[v] ?? s[0]);
}

function computePeriodLabel(startDay: number): string {
  const now = new Date();
  const day = now.getDate();
  const month = now.getMonth();
  const year = now.getFullYear();

  let sMonth, sYear, eMonth, eYear;
  if (day < startDay) {
    sMonth = month === 0 ? 11 : month - 1;
    sYear  = month === 0 ? year - 1 : year;
    eMonth = month;
    eYear  = year;
  } else {
    sMonth = month; sYear = year;
    eMonth = month === 11 ? 0 : month + 1;
    eYear  = month === 11 ? year + 1 : year;
  }

  const fmt = (d: number, m: number, y: number) =>
    new Date(y, m, d).toLocaleDateString("en-AU", { day: "numeric", month: "short" });

  if (startDay === 1) {
    const lastDay = new Date(sYear, sMonth + 1, 0).getDate();
    return `${fmt(1, sMonth, sYear)} – ${fmt(lastDay, sMonth, sYear)}`;
  }
  return `${fmt(startDay, sMonth, sYear)} – ${fmt(startDay - 1, eMonth, eYear)}`;
}

function getDate(txn: Transaction) {
  const raw = txn.transactionDate ?? txn.settleDate;
  if (!raw) return "—";
  return new Date(raw).toLocaleDateString("en-AU", { day: "numeric", month: "short", year: "numeric" });
}

function CategoryTransactionsModal({ row, onClose, onBudgetSaved, onTransactionMoved, periodFrom, periodTo }: { row: Row; onClose: () => void; onBudgetSaved: (newBudgetCents: number) => void; onTransactionMoved: (valueInCents: number, newCategoryId: string) => void; periodFrom: string; periodTo: string }) {
  const { fmtFull } = useFormatters();
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedTxn, setSelectedTxn] = useState<Transaction | null>(null);
  const [editingBudget, setEditingBudget] = useState(false);
  const [budgetInput, setBudgetInput] = useState(String(row.budgetCents / 100));
  const [saving, setSaving] = useState(false);
  const [currentBudgetCents, setCurrentBudgetCents] = useState(row.budgetCents);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const from = new Date(periodFrom).getTime();
    const to = new Date(periodTo).getTime();
    fetch("/api/transactions/all")
      .then((r) => r.json())
      .then((data) => {
        const all: Transaction[] = data.transactions ?? [];
        setTransactions(
          all.filter((t) => {
            if (t.categoryId !== row.categoryId) return false;
            const d = new Date(t.transactionDate ?? t.settleDate ?? "").getTime();
            return d >= from && d <= to;
          })
        );
      })
      .catch(console.error)
      .finally(() => setLoading(false));
  }, [row.categoryId, periodFrom, periodTo]);

  useEffect(() => {
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = ""; };
  }, []);

  useEffect(() => {
    if (editingBudget) inputRef.current?.focus();
  }, [editingBudget]);

  const saveBudget = async () => {
    const value = parseFloat(budgetInput);
    if (isNaN(value) || value < 0) return;
    setSaving(true);
    await fetch(`/api/categories/${row.categoryId}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ budget: value }),
    });
    const newCents = Math.round(value * 100);
    setSaving(false);
    setCurrentBudgetCents(newCents);
    setEditingBudget(false);
    onBudgetSaved(newCents);
  };

  return (
    <>
      <div
        className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4"
        onClick={onClose}
      >
      <div
          className="rounded-3xl border border-line-strong bg-surface w-full max-w-lg max-h-[80vh] flex flex-col"
          onClick={(e) => e.stopPropagation()}
        >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-line shrink-0">
          <div className="flex items-center gap-2.5 flex-wrap">
            <span className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: row.color }} />
            <h2 className="text-ink font-semibold">{row.name}</h2>
            {!loading && (
              <span className="text-xs text-zinc-500 bg-zinc-800 px-2 py-0.5 rounded-full">
                {transactions.length} transactions
              </span>
            )}
            {/* Budget inline edit */}
            {editingBudget ? (
              <div className="flex items-center gap-1.5">
                <span className="text-xs text-zinc-500">$</span>
                <input
                  ref={inputRef}
                  type="number"
                  value={budgetInput}
                  onChange={(e) => setBudgetInput(e.target.value)}
                  onKeyDown={(e) => { if (e.key === "Enter") saveBudget(); if (e.key === "Escape") setEditingBudget(false); }}
                  className="w-24 bg-zinc-800 border border-white/15 rounded-lg px-2 py-1 text-sm text-ink focus:outline-none focus:border-white/30"
                />
                <button
                  onClick={saveBudget}
                  disabled={saving}
                  className="p-1 text-emerald-400 hover:text-emerald-300 disabled:opacity-50 transition-colors"
                >
                  <Check size={14} />
                </button>
                <button
                  onClick={() => setEditingBudget(false)}
                  className="p-1 text-zinc-500 hover:text-ink transition-colors"
                >
                  <X size={14} />
                </button>
              </div>
            ) : (
              <button
                onClick={() => { setBudgetInput(String(currentBudgetCents / 100)); setEditingBudget(true); }}
                className="flex items-center gap-1 text-xs text-zinc-500 hover:text-zinc-300 transition-colors"
              >
                <Pencil size={11} />
                {currentBudgetCents > 0 ? `$${currentBudgetCents / 100}/mo` : "set budget"}
              </button>
            )}
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-zinc-500 hover:text-ink hover:bg-zinc-800 rounded-lg transition-colors shrink-0"
          >
            <X size={16} />
          </button>
        </div>

        {/* Body */}
        <div className="overflow-y-auto flex-1">
          {loading ? (
            <p className="text-zinc-500 text-sm text-center py-10">Loading...</p>
          ) : transactions.length === 0 ? (
            <p className="text-zinc-500 text-sm text-center py-10">No transactions in this category</p>
          ) : (
            <table className="w-full text-sm">
              <tbody>
                {transactions.map((txn) => {
                  const isNegative = txn.valueInCents < 0;
                  return (
                    <tr key={txn._id} onClick={() => setSelectedTxn(txn)} className="border-b border-line hover:bg-white/4 transition-colors cursor-pointer">
                      <td className="px-5 py-3 text-zinc-400 whitespace-nowrap text-xs">{getDate(txn)}</td>
                      <td className="px-4 py-3 text-ink truncate max-w-[240px]">{txn.description}</td>
                      <td className={`px-5 py-3 text-right font-medium num whitespace-nowrap ${isNegative ? "text-rose-400" : "text-emerald-400"}`}>
                        {fmtFull(txn.valueInCents, txn.currency ?? "AUD")}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
        </div>
      </div>
      {selectedTxn && (
        <TransactionDetailModal
          transaction={selectedTxn}
          onClose={() => setSelectedTxn(null)}
          onUpdate={(updated) => {
            const txn = transactions.find((t) => t._id === updated._id);
            if (txn && updated.categoryId !== row.categoryId) {
              onTransactionMoved(txn.valueInCents, updated.categoryId);
            }
            setTransactions((prev) => prev.filter((t) => t._id !== updated._id || updated.categoryId === row.categoryId));
            setSelectedTxn(null);
          }}
        />
      )}
    </>
  );
}

export default function CategoriesTable() {
  const { fmt } = useFormatters();
  const { billingStartDay, setBillingStartDay } = useCurrency();
  const mounted = useHydrated();
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);

  const [periodLabel, setPeriodLabel] = useState("");
  const [periodFrom, setPeriodFrom] = useState("");
  const [periodTo, setPeriodTo] = useState("");
  const [selectedRow, setSelectedRow] = useState<Row | null>(null);

  // Savings / allocation state
  const [savedBalance, setSavedBalance] = useState(0);
  const [showAllocationPanel, setShowAllocationPanel] = useState(false);
  const [allocationDraft, setAllocationDraft] = useState<Record<string, string>>({});
  const [savingBalance, setSavingBalance] = useState(false);
  const [savingAllocations, setSavingAllocations] = useState(false);

  useEffect(() => {
    // Cancel in-flight requests when the period changes so stale
    // responses can't overwrite newer ones.
    const ctrl = new AbortController();
    const utcOffset = new Date().getTimezoneOffset();

    Promise.all([
      fetch(`/api/transactions/categories-summary?utcOffset=${utcOffset}&billingStartDay=${billingStartDay}`, { signal: ctrl.signal }).then((r) => r.json()),
      fetch("/api/categories", { signal: ctrl.signal }).then((r) => r.json()),
      fetch("/api/budget/savings", { signal: ctrl.signal }).then((r) => r.json()),
    ])
      .then(([summaryData, categoriesData, savingsData]) => {
        const categories: Category[] = categoriesData.categories ?? [];
        const current: CategorySpend[] = summaryData.current ?? [];
        const previous: CategorySpend[] = summaryData.previous ?? [];
        const allocations: Allocation[] = savingsData.allocations ?? [];

        const currentMap = Object.fromEntries(current.map((c) => [c._id, c.totalInCents]));
        const previousMap = Object.fromEntries(previous.map((c) => [c._id, c.totalInCents]));
        const allocationMap = Object.fromEntries(allocations.map((a) => [a.categoryId, a.amount]));

        const allCategoryIds = new Set([
          ...categories.map((c) => c.categoryId),
          ...current.map((c) => c._id),
        ]);

        const merged: Row[] = Array.from(allCategoryIds).map((id) => {
          const cat = categories.find((c) => c.categoryId === id);
          return {
            categoryId: id,
            name: cat?.category ?? id,
            color: cat?.color ?? "#6b7280",
            budgetCents: (cat?.budget ?? 0) * 100,
            allocationCents: allocationMap[id] ?? 0,
            spentCents: Math.abs(currentMap[id] ?? 0),
            prevSpentCents: Math.abs(previousMap[id] ?? 0),
          };
        });

        merged.sort((a, b) => b.spentCents - a.spentCents);
        setRows(merged);
        setSavedBalance(savingsData.savedBalance ?? 0);

        // Initialize allocation draft from existing allocations
        const draft: Record<string, string> = {};
        for (const a of allocations) {
          if (a.amount > 0) draft[a.categoryId] = String(a.amount / 100);
        }
        setAllocationDraft(draft);

        if (summaryData.period?.from) {
          const from = new Date(summaryData.period.from).toLocaleDateString("en-AU", {
            day: "numeric",
            month: "short",
          });
          const to = new Date(summaryData.period.to).toLocaleDateString("en-AU", {
            day: "numeric",
            month: "short",
          });
          setPeriodFrom(summaryData.period.from);
          setPeriodTo(summaryData.period.to);
          setPeriodLabel(`${from} – ${to}`);
        }
      })
      .catch((err) => {
        if (err?.name !== "AbortError") console.error(err);
      })
      .finally(() => {
        if (!ctrl.signal.aborted) setLoading(false);
      });
    return () => ctrl.abort();
  }, [billingStartDay]);

  // Compute totals
  const totals = useMemo(() => {
    const totalBudget = rows.reduce((s, r) => s + r.budgetCents + r.allocationCents, 0);
    const totalSpent = rows.reduce((s, r) => s + r.spentCents, 0);
    const totalRemaining = totalBudget - totalSpent;
    return { totalBudget, totalSpent, totalRemaining };
  }, [rows]);

  // Compute allocated total from draft
  const draftAllocatedTotal = useMemo(() => {
    return Object.values(allocationDraft).reduce((s, v) => {
      const n = parseFloat(v);
      return s + (isNaN(n) ? 0 : Math.round(n * 100));
    }, 0);
  }, [allocationDraft]);

  const unallocatedBalance = savedBalance - draftAllocatedTotal;

  const handleSaveRemaining = async () => {
    const amount = totals.totalRemaining;
    if (amount <= 0) return;
    setSavingBalance(true);
    try {
      const res = await fetch("/api/budget/savings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ amount }),
      });
      const data = await res.json();
      if (res.ok) setSavedBalance(data.savedBalance ?? amount);
    } catch (e) {
      console.error("Failed to save balance:", e);
    } finally {
      setSavingBalance(false);
    }
  };

  const handleApplyAllocations = async () => {
    const allocations: Allocation[] = Object.entries(allocationDraft)
      .map(([categoryId, val]) => ({
        categoryId,
        amount: Math.round((parseFloat(val) || 0) * 100),
      }))
      .filter((a) => a.amount > 0);

    setSavingAllocations(true);
    try {
      const res = await fetch("/api/budget/savings/allocate", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ allocations }),
      });
      if (res.ok) {
        const allocationMap = Object.fromEntries(allocations.map((a) => [a.categoryId, a.amount]));
        setRows((prev) =>
          prev.map((r) => ({
            ...r,
            allocationCents: allocationMap[r.categoryId] ?? 0,
          }))
        );
      }
    } catch (e) {
      console.error("Failed to apply allocations:", e);
    } finally {
      setSavingAllocations(false);
    }
  };

  return (
    <div className="rounded-3xl border border-line bg-surface overflow-hidden">
      <div className="px-5 py-4 flex items-center justify-between border-b border-line">
        <h2 className="font-display text-lg font-semibold">Spending by category</h2>
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1.5">
            <button
              onClick={() => setBillingStartDay(Math.max(1, billingStartDay - 1))}
              className="w-5 h-5 flex items-center justify-center rounded text-zinc-400 hover:text-ink hover:bg-zinc-700 transition-colors text-xs"
            >−</button>
            <div className="text-center">
              <div className="text-xs text-zinc-300 num leading-tight">{mounted ? ordinal(billingStartDay) : ""}</div>
              <div className="text-[10px] text-zinc-500 leading-tight whitespace-nowrap">{mounted ? computePeriodLabel(billingStartDay) : ""}</div>
            </div>
            <button
              onClick={() => setBillingStartDay(Math.min(28, billingStartDay + 1))}
              className="w-5 h-5 flex items-center justify-center rounded text-zinc-400 hover:text-ink hover:bg-zinc-700 transition-colors text-xs"
            >+</button>
          </div>
          {savedBalance > 0 && (
            <span className="text-xs text-emerald-400/80 bg-emerald-400/10 px-2 py-0.5 rounded-full">
              <PiggyBank size={11} className="inline mr-1 -mt-0.5" />
              {fmt(savedBalance)} saved
            </span>
          )}
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-line">
              <th className="text-left px-5 py-3 text-xs text-ink-3 font-medium sticky left-0 bg-surface z-10">
                Category
              </th>
              <th className="hidden sm:table-cell text-right px-4 py-3 text-xs text-ink-3 font-medium">
                Budget
              </th>
              <th className="text-right px-4 py-3 text-xs text-ink-3 font-medium">
                Spent
              </th>
              <th className="px-4 py-3 text-xs text-ink-3 font-medium min-w-28">
                Progress
              </th>
              <th className="hidden lg:table-cell text-right px-4 py-3 text-xs text-ink-3 font-medium">
                Remaining
              </th>
              <th className="hidden lg:table-cell text-right px-5 py-3 text-xs text-ink-3 font-medium">
                vs Last Period
              </th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={6} className="px-5 py-10 text-center text-ink-3">
                  Loading...
                </td>
              </tr>
            ) : rows.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-5 py-10 text-center text-ink-3">
                  No data for this period
                </td>
              </tr>
            ) : (
              rows.filter((row) => row.spentCents !== 0 || row.budgetCents !== 0).map((row) => {
                const effectiveBudget = row.budgetCents + row.allocationCents;
                const pct = effectiveBudget > 0
                  ? (row.spentCents / effectiveBudget) * 100
                  : 0;
                const barPct = Math.min(pct, 100);
                const remaining = effectiveBudget - row.spentCents;
                const overBudget = remaining < 0;
                const diff = row.spentCents - row.prevSpentCents;

                return (
                  <tr
                    key={row.categoryId}
                    onClick={() => setSelectedRow(row)}
                    className="border-b border-line hover:bg-hover transition-colors cursor-pointer"
                  >
                    <td className="px-5 py-3.5 sticky left-0 bg-surface z-10">
                      <div className="flex items-center gap-2.5">
                        <span
                          className="w-2.5 h-2.5 rounded-full flex-shrink-0"
                          style={{ backgroundColor: row.color }}
                        />
                        <span className="text-ink font-medium">{row.name}</span>
                      </div>
                    </td>
                    <td className="hidden sm:table-cell px-4 py-3.5 text-right text-zinc-400">
                      {effectiveBudget > 0 ? (
                        <span>
                          {fmt(row.budgetCents)}
                          {row.allocationCents > 0 && (
                            <span className="text-emerald-400/70 text-xs ml-1">
                              +{fmt(row.allocationCents)}
                            </span>
                          )}
                        </span>
                      ) : (
                        <span className="text-zinc-600">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3.5 text-right text-ink font-medium">
                      {fmt(row.spentCents)}
                    </td>
                    <td className="px-4 py-3.5">
                      {effectiveBudget > 0 ? (
                        <div className="flex items-center gap-2">
                          <div className="flex-1 h-1.5 bg-zinc-800 rounded-full overflow-hidden">
                            <div
                              className="h-full rounded-full transition-all"
                              style={{
                                width: `${barPct}%`,
                                backgroundColor: overBudget ? "#f43f5e" : row.color,
                              }}
                            />
                          </div>
                          <span className={`text-xs w-8 text-right ${overBudget ? "text-rose-400" : "text-zinc-500"}`}>
                            {Math.round(pct)}%
                          </span>
                        </div>
                      ) : (
                        <span className="text-zinc-600 text-xs">no budget set</span>
                      )}
                    </td>
                    <td className="hidden lg:table-cell px-4 py-3.5 text-right">
                      {effectiveBudget > 0 ? (
                        <span className={overBudget ? "text-rose-400" : "text-emerald-400"}>
                          {overBudget ? `-${fmt(Math.abs(remaining))}` : fmt(remaining)}
                        </span>
                      ) : (
                        <span className="text-zinc-600">—</span>
                      )}
                    </td>
                    <td className="hidden lg:table-cell px-5 py-3.5 text-right">
                      {row.prevSpentCents === 0 && row.spentCents === 0 ? (
                        <span className="text-zinc-600">—</span>
                      ) : (
                        <div className="flex items-center justify-end gap-1">
                          {diff === 0 ? (
                            <Minus size={12} className="text-zinc-500" />
                          ) : diff > 0 ? (
                            <TrendingUp size={12} className="text-rose-400" />
                          ) : (
                            <TrendingDown size={12} className="text-emerald-400" />
                          )}
                          <span
                            className={`text-xs font-medium ${
                              diff === 0
                                ? "text-zinc-500"
                                : diff > 0
                                ? "text-rose-400"
                                : "text-emerald-400"
                            }`}
                          >
                            {diff === 0 ? "—" : `${diff > 0 ? "+" : "-"}${fmt(Math.abs(diff))}`}
                          </span>
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>

          {/* Total remaining row */}
          {!loading && rows.length > 0 && (
            <tfoot>
              <tr className="border-t border-line-strong bg-white/[0.02]">
                <td className="px-5 py-3.5 sticky left-0 bg-surface z-10">
                  <span className="text-ink font-semibold text-xs uppercase tracking-wider">Total</span>
                </td>
                <td className="px-4 py-3.5 text-right text-zinc-300 font-semibold">
                  {totals.totalBudget > 0 ? fmt(totals.totalBudget) : "—"}
                </td>
                <td className="px-4 py-3.5 text-right text-ink font-semibold">
                  {fmt(totals.totalSpent)}
                </td>
                <td className="px-4 py-3.5">
                  {totals.totalBudget > 0 && (
                    <div className="flex items-center gap-2">
                      <div className="flex-1 h-1.5 bg-zinc-800 rounded-full overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all bg-white/30"
                          style={{ width: `${Math.min((totals.totalSpent / totals.totalBudget) * 100, 100)}%` }}
                        />
                      </div>
                      <span className="text-xs text-zinc-500 w-8 text-right">
                        {Math.round((totals.totalSpent / totals.totalBudget) * 100)}%
                      </span>
                    </div>
                  )}
                </td>
                <td className="px-4 py-3.5 text-right">
                  {totals.totalBudget > 0 && (
                    <span className={`font-semibold ${totals.totalRemaining < 0 ? "text-rose-400" : "text-emerald-400"}`}>
                      {totals.totalRemaining < 0
                        ? `-${fmt(Math.abs(totals.totalRemaining))}`
                        : fmt(totals.totalRemaining)}
                    </span>
                  )}
                </td>
                <td className="px-5 py-3.5 text-right">
                  {totals.totalRemaining > 0 && (
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        handleSaveRemaining();
                      }}
                      disabled={savingBalance}
                      className="text-xs text-emerald-400 hover:text-emerald-300 bg-emerald-400/10 hover:bg-emerald-400/15 px-2.5 py-1 rounded-lg transition-colors disabled:opacity-50 flex items-center gap-1 ml-auto"
                    >
                      {savingBalance ? (
                        <Loader2 size={11} className="animate-spin" />
                      ) : (
                        <PiggyBank size={11} />
                      )}
                      Save
                    </button>
                  )}
                </td>
              </tr>
            </tfoot>
          )}
        </table>
      </div>

      {/* Allocation panel */}
      {savedBalance > 0 && !loading && (
        <div className="border-t border-line">
          <button
            onClick={() => setShowAllocationPanel((v) => !v)}
            className="w-full px-5 py-3 flex items-center justify-between text-sm text-zinc-400 hover:text-ink hover:bg-white/[0.02] transition-colors"
          >
            <div className="flex items-center gap-2">
              <PiggyBank size={14} className="text-emerald-400" />
              <span>
                Allocate Saved Balance{" "}
                <span className="text-emerald-400 font-medium">{fmt(savedBalance)}</span>
              </span>
            </div>
            {showAllocationPanel ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
          </button>

          {showAllocationPanel && (
            <div className="px-5 pb-5 space-y-3">
              {/* Unallocated indicator */}
              <div className="flex items-center justify-between text-xs">
                <span className="text-zinc-500">
                  Allocated: <span className="text-ink">{fmt(draftAllocatedTotal)}</span>
                </span>
                <span className={unallocatedBalance < 0 ? "text-rose-400" : "text-emerald-400"}>
                  {unallocatedBalance < 0 ? "Over by " : "Remaining: "}
                  {fmt(Math.abs(unallocatedBalance))}
                </span>
              </div>

              {/* Progress bar for allocation pool */}
              <div className="h-1.5 bg-zinc-800 rounded-full overflow-hidden">
                <div
                  className="h-full rounded-full transition-all"
                  style={{
                    width: `${Math.min((draftAllocatedTotal / savedBalance) * 100, 100)}%`,
                    backgroundColor: unallocatedBalance < 0 ? "#f43f5e" : "#10b981",
                  }}
                />
              </div>

              {/* Per-category allocation inputs */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mt-2">
                {rows
                  .filter((r) => r.budgetCents > 0)
                  .map((row) => (
                    <div
                      key={row.categoryId}
                      className="flex items-center gap-2 bg-zinc-800/50 rounded-lg px-3 py-2"
                    >
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: row.color }}
                      />
                      <span className="text-xs text-zinc-300 flex-1 truncate">
                        {row.name}
                      </span>
                      <div className="flex items-center gap-1">
                        <span className="text-xs text-zinc-500">$</span>
                        <input
                          type="number"
                          placeholder="0"
                          value={allocationDraft[row.categoryId] ?? ""}
                          onChange={(e) =>
                            setAllocationDraft((prev) => ({
                              ...prev,
                              [row.categoryId]: e.target.value,
                            }))
                          }
                          className="w-16 bg-zinc-900 border border-line-strong rounded px-2 py-1 text-xs text-ink text-right outline-none focus:border-mint-line num"
                        />
                      </div>
                    </div>
                  ))}
              </div>

              {/* Apply button */}
              <button
                onClick={handleApplyAllocations}
                disabled={savingAllocations || unallocatedBalance < 0}
                className="w-full mt-2 px-4 py-2 text-sm font-medium rounded-lg bg-mint text-mint-ink hover:bg-mint-strong disabled:opacity-40 disabled:cursor-not-allowed transition-colors flex items-center justify-center gap-2"
              >
                {savingAllocations && <Loader2 size={14} className="animate-spin" />}
                Apply Allocations
              </button>
            </div>
          )}
        </div>
      )}

      {selectedRow && (
        <CategoryTransactionsModal
          row={selectedRow}
          onClose={() => setSelectedRow(null)}
          periodFrom={periodFrom}
          periodTo={periodTo}
          onBudgetSaved={(newBudgetCents) => {
            setRows((prev) =>
              prev.map((r) =>
                r.categoryId === selectedRow.categoryId ? { ...r, budgetCents: newBudgetCents } : r
              )
            );
            setSelectedRow((r) => r ? { ...r, budgetCents: newBudgetCents } : r);
          }}
          onTransactionMoved={(valueInCents, newCategoryId) => {
            const amount = Math.abs(valueInCents);
            setRows((prev) => prev.map((r) => {
              if (r.categoryId === selectedRow.categoryId) return { ...r, spentCents: r.spentCents - amount };
              if (r.categoryId === newCategoryId) return { ...r, spentCents: r.spentCents + amount };
              return r;
            }));
          }}
        />
      )}
    </div>
  );
}
