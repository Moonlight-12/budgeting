"use client";

import { useEffect, useState } from "react";
import { X, Calendar, Tag, DollarSign, ArrowUpDown, Loader2, Trash2, FileText } from "lucide-react";
import { useCurrency } from "@/src/contexts/currency-context";
import { fmt as fmtLib } from "@/src/lib/currency";

interface Transaction {
  _id: string;
  description: string;
  note?: string;
  valueInCents: number;
  transactionDate: string | null;
  settleDate: string | null;
  categoryId: string;
  upCategoryId: string | null;
  status: string;
  currency?: string;
}

interface Category {
  _id: string;
  categoryId: string;
  category: string;
  color: string;
}

interface Props {
  transaction: Transaction;
  onClose: () => void;
  onUpdate: (updated: Transaction) => void;
  onDelete?: (id: string) => void;
}

function prettify(id: string) {
  return id
    .split("-")
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}


function fmtDate(raw: string | null) {
  if (!raw) return "—";
  return new Date(raw).toLocaleDateString("en-AU", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function fmtTime(raw: string | null) {
  if (!raw) return "";
  return new Date(raw).toLocaleTimeString("en-AU", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function TransactionDetailModal({
  transaction,
  onClose,
  onUpdate,
  onDelete,
}: Props) {
  const { preferredCurrency } = useCurrency();
  const fmtAmount = (cents: number, txnCurrency = "AUD") =>
    fmtLib(cents, txnCurrency, preferredCurrency, true);
  const [categories, setCategories] = useState<Category[]>([]);
  const [selectedCategoryId, setSelectedCategoryId] = useState(transaction.categoryId);
  const [note, setNote] = useState(transaction.note ?? "");
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [loadingCats, setLoadingCats] = useState(true);

  useEffect(() => {
    fetch("/api/categories")
      .then((r) => r.json())
      .then((data) => setCategories(data.categories ?? []))
      .catch(console.error)
      .finally(() => setLoadingCats(false));
  }, []);

  useEffect(() => {
    function handleEsc(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    document.addEventListener("keydown", handleEsc);
    return () => document.removeEventListener("keydown", handleEsc);
  }, [onClose]);

  async function handleSave() {
    if (!hasChanged) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/transaction/${transaction._id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ categoryId: selectedCategoryId, note }),
      });
      const data = await res.json();
      if (res.ok && data.transaction) {
        onUpdate(data.transaction);
      }
    } catch (e) {
      console.error("Failed to update category:", e);
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    setDeleting(true);
    try {
      const res = await fetch(`/api/transaction/${transaction._id}`, { method: "DELETE" });
      if (res.ok) {
        onDelete?.(transaction._id);
        onClose();
      }
    } catch (e) {
      console.error("Failed to delete transaction:", e);
    } finally {
      setDeleting(false);
    }
  }

  const isNegative = transaction.valueInCents < 0;
  const dateRaw = transaction.transactionDate ?? transaction.settleDate;
  const hasChanged = selectedCategoryId !== transaction.categoryId || note !== (transaction.note ?? "");

  const selectedCat = categories.find(
    (c) => c.categoryId === selectedCategoryId
  );

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      onClick={onClose}
    >
      {/* Backdrop */}
      <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" />

      {/* Modal */}
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Transaction details"
        className="relative h-full w-full max-w-[440px] overflow-y-auto border-l border-line-strong bg-surface shadow-2xl animate-in slide-in-from-right duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-line">
          <h3 className="text-sm font-semibold text-ink">
            Transaction Details
          </h3>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-ink hover:bg-zinc-800 transition-colors"
          >
            <X size={16} />
          </button>
        </div>

        {/* Amount hero */}
        <div className="px-5 pt-5 pb-4 text-center">
          <p
            className={`text-3xl font-bold num ${
              isNegative ? "text-rose-400" : "text-emerald-400"
            }`}
          >
            {fmtAmount(transaction.valueInCents, transaction.currency ?? "AUD")}
          </p>
          <p className="mt-1 text-sm text-zinc-400 max-w-xs mx-auto truncate">
            {transaction.description}
          </p>
        </div>

        {/* Details grid */}
        <div className="px-5 pb-4 space-y-3">
          {/* Date */}
          <div className="flex items-center gap-3 text-sm">
            <div className="flex items-center justify-center w-8 h-8 rounded-lg bg-zinc-800">
              <Calendar size={14} className="text-zinc-400" />
            </div>
            <div>
              <p className="text-xs text-zinc-500">Date</p>
              <p className="text-ink">
                {fmtDate(dateRaw)}
                {dateRaw && (
                  <span className="ml-2 text-zinc-500">{fmtTime(dateRaw)}</span>
                )}
              </p>
            </div>
          </div>

          {/* Status */}
          <div className="flex items-center gap-3 text-sm">
            <div className="flex items-center justify-center w-8 h-8 rounded-lg bg-zinc-800">
              <ArrowUpDown size={14} className="text-zinc-400" />
            </div>
            <div>
              <p className="text-xs text-zinc-500">Status</p>
              <p className="text-ink capitalize">
                {transaction.status ?? "—"}
              </p>
            </div>
          </div>

          {/* Up Bank category */}
          {transaction.upCategoryId && (
            <div className="flex items-center gap-3 text-sm">
              <div className="flex items-center justify-center w-8 h-8 rounded-lg bg-zinc-800">
                <Tag size={14} className="text-zinc-400" />
              </div>
              <div>
                <p className="text-xs text-zinc-500">Up Bank Category</p>
                <p className="text-ink">
                  {prettify(transaction.upCategoryId)}
                </p>
              </div>
            </div>
          )}

          {/* Settle date (if different from transaction date) */}
          {transaction.settleDate &&
            transaction.transactionDate &&
            transaction.settleDate !== transaction.transactionDate && (
              <div className="flex items-center gap-3 text-sm">
                <div className="flex items-center justify-center w-8 h-8 rounded-lg bg-zinc-800">
                  <Calendar size={14} className="text-zinc-400" />
                </div>
                <div>
                  <p className="text-xs text-zinc-500">Settled</p>
                  <p className="text-ink">
                    {fmtDate(transaction.settleDate)}
                  </p>
                </div>
              </div>
            )}
        </div>

        {/* Note */}
        <div className="mx-5 mb-4 p-4 bg-zinc-800/60 border border-line rounded-xl">
          <label className="block text-xs font-medium text-zinc-400 mb-2">
            <FileText size={12} className="inline mr-1 -mt-0.5" />
            Note
          </label>
          <textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Add a personal note..."
            rows={2}
            className="w-full bg-zinc-900 border border-line-strong rounded-lg px-3 py-2 text-sm text-ink placeholder-zinc-500 outline-none focus:border-mint-line resize-none transition-colors"
          />
        </div>

        {/* Category selector */}
        <div className="mx-5 mb-5 p-4 bg-zinc-800/60 border border-line rounded-xl">
          <label className="block text-xs font-medium text-zinc-400 mb-2">
            <DollarSign size={12} className="inline mr-1 -mt-0.5" />
            Category
          </label>
          {loadingCats ? (
            <div className="flex items-center gap-2 text-sm text-zinc-500 py-1">
              <Loader2 size={14} className="animate-spin" />
              Loading categories...
            </div>
          ) : (
            <div className="flex items-center gap-2">
              {selectedCat?.color && (
                <span
                  className="w-3 h-3 rounded-full shrink-0"
                  style={{ backgroundColor: selectedCat.color }}
                />
              )}
              <select
                value={selectedCategoryId}
                onChange={(e) => setSelectedCategoryId(e.target.value)}
                className="flex-1 bg-zinc-900 border border-line-strong rounded-lg px-3 py-2 text-sm text-ink outline-none focus:border-mint-line transition-colors appearance-none cursor-pointer"
              >
                {categories.map((cat) => (
                  <option key={cat.categoryId} value={cat.categoryId}>
                    {cat.category}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-2 px-5 py-3 border-t border-line">
          {/* Delete */}
          {confirmDelete ? (
            <div className="flex items-center gap-2">
              <span className="text-xs text-zinc-400">Delete?</span>
              <button
                onClick={handleDelete}
                disabled={deleting}
                className="px-3 py-1.5 text-xs font-medium rounded-lg bg-[#f87171] text-[#1f0707] font-semibold hover:bg-[#fca5a5] disabled:opacity-50 transition-colors flex items-center gap-1"
              >
                {deleting ? <Loader2 size={12} className="animate-spin" /> : null}
                Yes, delete
              </button>
              <button onClick={() => setConfirmDelete(false)} className="px-3 py-1.5 text-xs text-zinc-400 hover:text-ink rounded-lg hover:bg-zinc-800 transition-colors">
                Cancel
              </button>
            </div>
          ) : (
            <button
              onClick={() => setConfirmDelete(true)}
              className="p-1.5 text-zinc-600 hover:text-rose-400 hover:bg-zinc-800 rounded-lg transition-colors"
            >
              <Trash2 size={15} />
            </button>
          )}

          <div className="flex items-center gap-2">
            <button
              onClick={onClose}
              className="px-4 py-2 text-sm text-zinc-400 hover:text-ink rounded-lg hover:bg-zinc-800 transition-colors"
            >
              Cancel
            </button>
            <button
              onClick={handleSave}
              disabled={!hasChanged || saving}
              className="px-4 py-2 text-sm font-medium rounded-lg bg-mint text-mint-ink hover:bg-mint-strong disabled:opacity-40 disabled:cursor-not-allowed transition-colors flex items-center gap-2"
            >
              {saving && <Loader2 size={14} className="animate-spin" />}
              Save
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
