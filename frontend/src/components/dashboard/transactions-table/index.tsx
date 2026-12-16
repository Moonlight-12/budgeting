"use client";

import { useEffect, useState, useMemo, useRef } from "react";
import { Search, ChevronLeft, ChevronRight, Plus, X, Upload, CheckCircle, AlertCircle } from "lucide-react";
import TransactionDetailModal from "./transaction-detail-modal";
import { useEscape } from "@/src/components/ui/use-escape";
import { useCurrency } from "@/src/contexts/currency-context";
import { billingPeriodStart, todayStr } from "@/src/lib/period";
import { fmt as fmtLib } from "@/src/lib/currency";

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

function prettify(id: string) {
  return id.split("-").map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(" ");
}

const PAGE_SIZE = 20;

function useFmt() {
  const { preferredCurrency } = useCurrency();
  return (cents: number, txnCurrency = "AUD") =>
    fmtLib(cents, txnCurrency, preferredCurrency, true);
}

function getDate(txn: Transaction) {
  const raw = txn.transactionDate ?? txn.settleDate;
  if (!raw) return "—";
  return new Date(raw).toLocaleDateString("en-AU", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

interface Category {
  categoryId: string;
  category: string;
}

function AddTransactionModal({ onClose, onAdded }: { onClose: () => void; onAdded: (txn: Transaction) => void }) {
  useEscape(onClose);
  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState("");
  const [currency, setCurrency] = useState("IDR");
  const [isExpense, setIsExpense] = useState(true);
  const [date, setDate] = useState(todayStr);
  const [categoryId, setCategoryId] = useState("other");
  const [categories, setCategories] = useState<Category[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const isIDR = currency === "IDR";

  useEffect(() => {
    fetch("/api/categories")
      .then((r) => r.json())
      .then((data) => setCategories(data.categories ?? []))
      .catch(() => {});
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = ""; };
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    const parsed = parseFloat(amount);
    if (!description.trim()) { setError("Description is required"); return; }
    if (isNaN(parsed) || parsed <= 0) { setError("Enter a valid amount"); return; }
    const actualAmount = isIDR ? parsed * 1000 : parsed;
    const signedAmount = isExpense ? -actualAmount : actualAmount;
    setSaving(true);
    try {
      const res = await fetch("/api/transactions/manual", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          description: description.trim(),
          amount: signedAmount,
          date,
          categoryId,
          currency,
        }),
      });
      const data = await res.json();
      if (!res.ok) { setError(data.message || "Failed to add transaction"); return; }
      onAdded(data.transaction);
    } catch {
      setError("Network error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/70 backdrop-blur-sm" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-labelledby="add-txn-h" className="h-full w-full max-w-[440px] overflow-y-auto border-l border-line-strong bg-surface animate-in slide-in-from-right duration-200" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-line px-6 py-5">
          <h2 id="add-txn-h" className="font-display text-xl font-semibold">Add transaction</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="flex size-10 items-center justify-center rounded-xl border border-line-strong text-ink hover:bg-hover">
            <X size={16} />
          </button>
        </div>
        <form onSubmit={handleSubmit} className="px-5 py-4 space-y-4">
          <div>
            <label className="text-xs text-zinc-400 mb-1 block">Description</label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="e.g. Grocery store"
              className="w-full bg-rail border border-line-strong rounded-xl px-3.5 min-h-11 text-sm text-ink outline-none focus:border-mint-line"
            />
          </div>

          <div>
            <label className="text-xs text-zinc-400 mb-1 block">Currency</label>
            <div className="flex rounded-lg overflow-hidden border border-line-strong">
              <button type="button" onClick={() => setCurrency("IDR")} className={`flex-1 px-3 py-2 text-xs font-medium transition-colors ${isIDR ? "bg-raised text-ink" : "bg-zinc-800 text-zinc-500 hover:text-zinc-300"}`}>IDR</button>
              <button type="button" onClick={() => setCurrency("AUD")} className={`flex-1 px-3 py-2 text-xs font-medium transition-colors ${!isIDR ? "bg-raised text-ink" : "bg-zinc-800 text-zinc-500 hover:text-zinc-300"}`}>AUD</button>
            </div>
          </div>

          <div className="flex gap-3">
            <div className="flex-1">
              <label className="text-xs text-zinc-400 mb-1 block">
                Amount {isIDR ? <span className="text-zinc-500">(in thousands)</span> : ""}
              </label>
              <div className="relative">
                <input
                  type="number"
                  min="0"
                  step={isIDR ? "1" : "0.01"}
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder={isIDR ? "e.g. 50" : "0.00"}
                  className="w-full bg-rail border border-line-strong rounded-xl px-3.5 min-h-11 pr-12 text-sm text-ink outline-none focus:border-mint-line num"
                />
                {isIDR && (
                  <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-zinc-500 pointer-events-none">,000</span>
                )}
              </div>
              {isIDR && amount && !isNaN(parseFloat(amount)) && (
                <p className="text-xs text-zinc-500 mt-1">
                  = Rp{(parseFloat(amount) * 1000).toLocaleString("id-ID")}
                </p>
              )}
            </div>
            <div>
              <label className="text-xs text-zinc-400 mb-1 block">Type</label>
              <div className="flex rounded-lg overflow-hidden border border-line-strong">
                <button type="button" onClick={() => setIsExpense(true)} className={`px-3 py-2 text-xs font-medium transition-colors ${isExpense ? "bg-rose-500/20 text-rose-400" : "bg-zinc-800 text-zinc-500 hover:text-zinc-300"}`}>Expense</button>
                <button type="button" onClick={() => setIsExpense(false)} className={`px-3 py-2 text-xs font-medium transition-colors ${!isExpense ? "bg-emerald-500/20 text-emerald-400" : "bg-zinc-800 text-zinc-500 hover:text-zinc-300"}`}>Income</button>
              </div>
            </div>
          </div>

          <div>
            <label className="text-xs text-zinc-400 mb-1 block">Date</label>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full bg-rail border border-line-strong rounded-xl px-3.5 min-h-11 text-sm text-ink outline-none focus:border-mint-line"
            />
          </div>
          <div>
            <label className="text-xs text-zinc-400 mb-1 block">Category</label>
            <select
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              className="w-full bg-rail border border-line-strong rounded-xl px-3.5 min-h-11 text-sm text-ink outline-none focus:border-mint-line"
            >
              <option value="other">Other</option>
              {categories.map((c) => (
                <option key={c.categoryId} value={c.categoryId}>{c.category}</option>
              ))}
            </select>
          </div>
          {error && <p className="text-xs text-rose-400">{error}</p>}
          <button
            type="submit"
            disabled={saving}
            className="w-full py-2 rounded-lg bg-mint text-mint-ink text-sm font-medium hover:bg-mint-strong disabled:opacity-50 transition-colors"
          >
            {saving ? "Adding..." : "Add Transaction"}
          </button>
        </form>
      </div>
    </div>
  );
}

function ImportCSVModal({ onClose, onImported }: { onClose: () => void; onImported: () => void }) {
  useEscape(onClose);
  const fileRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [importing, setImporting] = useState(false);
  const [result, setResult] = useState<{ saved: number; skipped: number; errors: number } | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = ""; };
  }, []);

  async function handleImport() {
    if (!file) return;
    setError("");
    setImporting(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      const res = await fetch("/api/transactions/import-csv", { method: "POST", body: formData });
      const data = await res.json();
      if (!res.ok) { setError(data.message || "Import failed"); return; }
      setResult({ saved: data.saved, skipped: data.skipped, errors: data.errors });
      if (data.saved > 0) onImported();
    } catch {
      setError("Network error");
    } finally {
      setImporting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/70 backdrop-blur-sm" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-labelledby="import-h" className="h-full w-full max-w-[440px] overflow-y-auto border-l border-line-strong bg-surface animate-in slide-in-from-right duration-200" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-line px-6 py-5">
          <h2 id="import-h" className="font-display text-xl font-semibold">Import bank CSV</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="flex size-10 items-center justify-center rounded-xl border border-line-strong text-ink hover:bg-hover">
            <X size={16} />
          </button>
        </div>
        <div className="px-5 py-4 space-y-4">
          {!result ? (
            <>
              <p className="text-xs text-zinc-500">
                Export your transactions from CommBank Internet Banking as a CSV file, then upload it here. Duplicate transactions are automatically skipped.
              </p>
              <div
                className="border-2 border-dashed border-line-strong rounded-xl p-6 text-center cursor-pointer hover:border-white/20 transition-colors"
                onClick={() => fileRef.current?.click()}
              >
                <Upload size={20} className="mx-auto mb-2 text-zinc-500" />
                {file ? (
                  <p className="text-sm text-ink">{file.name}</p>
                ) : (
                  <>
                    <p className="text-sm text-zinc-400">Click to select CSV file</p>
                    <p className="text-xs text-zinc-600 mt-1">CommBank export format</p>
                  </>
                )}
                <input
                  ref={fileRef}
                  type="file"
                  accept=".csv,text/csv"
                  className="hidden"
                  onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                />
              </div>
              {error && <p className="text-xs text-rose-400">{error}</p>}
              <button
                onClick={handleImport}
                disabled={!file || importing}
                className="w-full py-2 rounded-lg bg-mint text-mint-ink text-sm font-medium hover:bg-mint-strong disabled:opacity-50 transition-colors"
              >
                {importing ? "Importing..." : "Import"}
              </button>
            </>
          ) : (
            <div className="space-y-3">
              <div className="flex items-center gap-2 text-emerald-400">
                <CheckCircle size={16} />
                <span className="text-sm font-medium">Import complete</span>
              </div>
              <div className="bg-zinc-900 rounded-xl p-4 space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-zinc-400">Added</span>
                  <span className="text-emerald-400 font-medium">{result.saved}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-zinc-400">Skipped (duplicates)</span>
                  <span className="text-zinc-500">{result.skipped}</span>
                </div>
                {result.errors > 0 && (
                  <div className="flex justify-between">
                    <span className="text-zinc-400 flex items-center gap-1"><AlertCircle size={12} /> Errors</span>
                    <span className="text-rose-400">{result.errors}</span>
                  </div>
                )}
              </div>
              <button onClick={onClose} className="w-full py-2 rounded-lg bg-mint text-mint-ink text-sm font-medium hover:bg-mint-strong transition-colors">
                Done
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

interface CategoryOption {
  categoryId: string;
  category: string;
  color?: string;
}

type TypeFilter = "all" | "expense" | "income";
const TYPE_FILTERS: { id: TypeFilter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "expense", label: "Spending" },
  { id: "income", label: "Income" },
];

export default function TransactionsTable({
  initialSearch = "",
  initialPanel = null,
  version = 0,
}: {
  initialSearch?: string;
  initialPanel?: "add" | "import" | null;
  version?: number;
}) {
  const { billingStartDay } = useCurrency();
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [categories, setCategories] = useState<Record<string, CategoryOption>>({});
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState(initialSearch);
  const [typeFilter, setTypeFilter] = useState<TypeFilter>("all");
  const [categoryFilter, setCategoryFilter] = useState("");
  const fmt = useFmt();
  const [page, setPage] = useState(1);
  const [selectedTxn, setSelectedTxn] = useState<Transaction | null>(null);
  const [showAddModal, setShowAddModal] = useState(initialPanel === "add");
  const [showImportModal, setShowImportModal] = useState(initialPanel === "import");
  // A search coming from elsewhere looks across all dates; otherwise default to this period.
  const [dateFrom, setDateFrom] = useState(() => (initialSearch ? "" : billingPeriodStart(billingStartDay)));
  const [dateTo, setDateTo] = useState(() => (initialSearch ? "" : todayStr()));

  const loadTransactions = () =>
    fetch("/api/transactions/all")
      .then((r) => r.json())
      .then((data) => setTransactions(data.transactions ?? []))
      .catch(console.error);

  useEffect(() => {
    Promise.all([
      loadTransactions(),
      fetch("/api/categories")
        .then((r) => r.json())
        .then((data) => {
          const map: Record<string, CategoryOption> = {};
          for (const c of (data.categories ?? []) as CategoryOption[]) map[c.categoryId] = c;
          setCategories(map);
        }),
    ])
      .catch(console.error)
      .finally(() => setLoading(false));
  }, [version]);

  const filtered = useMemo(() => {
    let result = transactions.filter((t) => {
      const raw = t.transactionDate ?? t.settleDate;
      if (!raw) return false;
      const dateStr = raw.slice(0, 10);
      if (dateFrom && dateStr < dateFrom) return false;
      if (dateTo && dateStr > dateTo) return false;
      if (typeFilter === "income" && t.valueInCents <= 0) return false;
      if (typeFilter === "expense" && t.valueInCents >= 0) return false;
      if (categoryFilter && t.categoryId !== categoryFilter) return false;
      return true;
    });
    if (search.trim()) {
      const q = search.toLowerCase();
      result = result.filter(
        (t) =>
          t.description?.toLowerCase().includes(q) ||
          (t.categoryId ?? "").toLowerCase().includes(q) ||
          (t.upCategoryId ?? "").toLowerCase().includes(q) ||
          (Math.abs(t.valueInCents) / 100).toFixed(2).includes(q)
      );
    }
    return result;
  }, [transactions, search, dateFrom, dateTo, typeFilter, categoryFilter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const paginated = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const firstShown = filtered.length === 0 ? 0 : (page - 1) * PAGE_SIZE + 1;
  const lastShown = Math.min(page * PAGE_SIZE, filtered.length);

  // Every filter change returns to page 1.
  const withReset = <T,>(set: (v: T) => void) => (v: T) => {
    set(v);
    setPage(1);
  };

  const catName = (id: string) => categories[id]?.category ?? prettify(id);
  const catColor = (id: string) => categories[id]?.color ?? "#94a3b8";
  const amount = (txn: Transaction) => fmt(txn.valueInCents, txn.currency ?? "AUD").replace(/^-/, "−");
  const fieldCls =
    "min-h-11 rounded-xl border border-line bg-rail px-3 text-ink outline-none focus:border-line-strong";

  return (
    <div className="flex flex-col gap-5">
      <header className="flex flex-wrap items-center gap-3">
        <div className="mr-auto flex flex-col gap-1">
          <h1 className="font-display text-2xl font-semibold sm:text-[28px]">Transactions</h1>
          <p className="text-ink-3">
            {loading ? "Loading…" : `${filtered.length} transaction${filtered.length === 1 ? "" : "s"}`}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowImportModal(true)}
          className="flex min-h-11 items-center gap-2 rounded-xl border border-line-strong px-4 hover:bg-hover"
        >
          <Upload size={16} aria-hidden="true" />
          Import CSV
        </button>
        <button
          type="button"
          onClick={() => setShowAddModal(true)}
          className="flex min-h-11 items-center gap-2 rounded-xl bg-mint px-4 font-semibold text-mint-ink hover:bg-mint-strong"
        >
          <Plus size={16} strokeWidth={2.4} aria-hidden="true" />
          Add transaction
        </button>
      </header>

      {/* Filter bar */}
      <div className="flex flex-wrap items-center gap-2.5 rounded-2xl border border-line bg-surface p-3">
        <label className="flex min-h-11 min-w-[220px] flex-1 items-center gap-2.5 rounded-xl border border-line bg-rail px-3 text-ink-3 focus-within:border-line-strong">
          <Search size={16} aria-hidden="true" />
          <input
            type="search"
            placeholder="Search description or amount"
            aria-label="Search transactions"
            value={search}
            onChange={(e) => withReset(setSearch)(e.target.value)}
            className="min-w-0 flex-1 bg-transparent text-ink outline-none placeholder:text-ink-3"
          />
        </label>
        <div role="group" aria-label="Filter by type" className="flex gap-1 rounded-xl border border-line p-1">
          {TYPE_FILTERS.map(({ id, label }) => (
            <button
              key={id}
              type="button"
              aria-pressed={typeFilter === id}
              onClick={() => withReset(setTypeFilter)(id)}
              className={`min-h-9 rounded-lg px-3.5 text-sm font-medium transition-colors ${
                typeFilter === id ? "bg-[#1e2633] text-ink" : "text-ink-3 hover:text-ink"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <label className="flex items-center gap-2 text-ink-3">
          <span className="sr-only sm:not-sr-only">Category</span>
          <select
            value={categoryFilter}
            onChange={(e) => withReset(setCategoryFilter)(e.target.value)}
            className={fieldCls}
            aria-label="Filter by category"
          >
            <option value="">All categories</option>
            {Object.values(categories).map((c) => (
              <option key={c.categoryId} value={c.categoryId}>
                {c.category}
              </option>
            ))}
          </select>
        </label>
        <label className="flex items-center gap-2 text-ink-3">
          From
          <input type="date" value={dateFrom} onChange={(e) => withReset(setDateFrom)(e.target.value)} className={fieldCls} />
        </label>
        <label className="flex items-center gap-2 text-ink-3">
          To
          <input type="date" value={dateTo} onChange={(e) => withReset(setDateTo)(e.target.value)} className={fieldCls} />
        </label>
      </div>

      <section aria-label="Transaction list" className="overflow-hidden rounded-3xl border border-line bg-surface">
        {/* Mobile list */}
        <ul className="divide-y divide-line sm:hidden">
          {loading &&
            Array.from({ length: 6 }).map((_, i) => (
              <li key={i} className="px-4 py-4">
                <span className="block h-10 animate-pulse rounded-lg bg-raised" />
              </li>
            ))}
          {!loading && paginated.length === 0 && (
            <li className="px-5 py-10 text-center text-ink-3">No matching transactions</li>
          )}
          {paginated.map((txn) => (
            <li key={txn._id}>
              <button
                type="button"
                onClick={() => setSelectedTxn(txn)}
                className="flex w-full items-center gap-3 px-4 py-3.5 text-left hover:bg-hover"
              >
                <span className="size-2.5 shrink-0 rounded-full" style={{ background: catColor(txn.categoryId) }} aria-hidden="true" />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate font-medium">{txn.description}</span>
                  <span className="text-xs text-ink-3">
                    {getDate(txn)} · {catName(txn.categoryId)}
                    {txn.status === "HELD" && <span className="text-warn"> · Pending</span>}
                  </span>
                </span>
                <span className={`num shrink-0 ${txn.valueInCents > 0 ? "text-income" : ""}`}>{amount(txn)}</span>
              </button>
            </li>
          ))}
        </ul>

        {/* Desktop table */}
        <div className="hidden overflow-x-auto sm:block">
          <table className="w-full min-w-[760px] border-separate border-spacing-0 text-left">
            <thead>
              <tr className="text-xs text-ink-3">
                <th scope="col" className="w-[13%] border-b border-line px-5 py-3 font-medium">Date</th>
                <th scope="col" className="w-[29%] border-b border-line px-4 py-3 font-medium">Description</th>
                <th scope="col" className="w-[18%] border-b border-line px-4 py-3 font-medium">Category</th>
                <th scope="col" className="w-[18%] border-b border-line px-4 py-3 font-medium">Up category</th>
                <th scope="col" className="w-[9%] border-b border-line px-4 py-3 font-medium">Status</th>
                <th scope="col" className="w-[13%] border-b border-line px-5 py-3 text-right font-medium">Amount</th>
              </tr>
            </thead>
            <tbody>
              {loading &&
                Array.from({ length: 8 }).map((_, i) => (
                  <tr key={i}>
                    <td colSpan={6} className="border-b border-line px-5 py-3">
                      <span className="block h-5 animate-pulse rounded-md bg-raised" />
                    </td>
                  </tr>
                ))}
              {!loading && paginated.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-5 py-12 text-center text-ink-3">
                    {search || typeFilter !== "all" || categoryFilter ? "No matching transactions" : "No transactions in these dates"}
                  </td>
                </tr>
              )}
              {paginated.map((txn) => (
                <tr key={txn._id} className="hover:bg-hover">
                  <td className="num border-b border-line px-5 py-3 text-[13px] whitespace-nowrap text-ink-2">{getDate(txn)}</td>
                  <th scope="row" className="max-w-0 border-b border-line px-4 py-3 font-medium">
                    <button
                      type="button"
                      onClick={() => setSelectedTxn(txn)}
                      className="block w-full truncate text-left hover:text-mint"
                    >
                      {txn.description}
                    </button>
                  </th>
                  <td className="border-b border-line px-4 py-3">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-raised px-2.5 py-1 text-xs">
                      <span className="size-2 rounded-full" style={{ background: catColor(txn.categoryId) }} aria-hidden="true" />
                      {catName(txn.categoryId || "other")}
                    </span>
                  </td>
                  <td className="border-b border-line px-4 py-3 text-[13px] text-ink-3">
                    {txn.upCategoryId ? prettify(txn.upCategoryId) : "—"}
                  </td>
                  <td className={`border-b border-line px-4 py-3 text-xs ${txn.status === "HELD" ? "text-warn" : "text-ink-3"}`}>
                    {txn.status === "HELD" ? "Pending" : "Settled"}
                  </td>
                  <td className={`num border-b border-line px-5 py-3 text-right ${txn.valueInCents > 0 ? "text-income" : ""}`}>
                    {amount(txn)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {!loading && filtered.length > 0 && (
        <nav aria-label="Pagination" className="flex flex-wrap items-center justify-between gap-3 text-ink-3">
          <span>
            Showing <span className="num">{firstShown}–{lastShown}</span> of <span className="num">{filtered.length}</span>
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={page === 1}
              className="flex min-h-10 items-center gap-1 rounded-xl border border-line-strong px-3.5 text-ink hover:bg-hover disabled:opacity-40"
            >
              <ChevronLeft size={16} aria-hidden="true" /> Previous
            </button>
            <button
              type="button"
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              disabled={page === totalPages}
              className="flex min-h-10 items-center gap-1 rounded-xl border border-line-strong px-3.5 text-ink hover:bg-hover disabled:opacity-40"
            >
              Next <ChevronRight size={16} aria-hidden="true" />
            </button>
          </div>
        </nav>
      )}

      {selectedTxn && (
        <TransactionDetailModal
          transaction={selectedTxn}
          onClose={() => setSelectedTxn(null)}
          onUpdate={(updated) => {
            setTransactions((prev) =>
              prev.map((t) => (t._id === updated._id ? { ...t, categoryId: updated.categoryId } : t))
            );
            setSelectedTxn(null);
          }}
          onDelete={(id) => {
            setTransactions((prev) => prev.filter((t) => t._id !== id));
            setSelectedTxn(null);
          }}
        />
      )}

      {showAddModal && (
        <AddTransactionModal
          onClose={() => setShowAddModal(false)}
          onAdded={(txn) => {
            setTransactions((prev) => [txn, ...prev]);
            setShowAddModal(false);
          }}
        />
      )}

      {showImportModal && <ImportCSVModal onClose={() => setShowImportModal(false)} onImported={loadTransactions} />}
    </div>
  );
}
