"use client";

import { useEffect, useState } from "react";
import { Check, Loader2, Pencil, Plus, Trash2 } from "lucide-react";
import { useCurrency } from "@/src/contexts/currency-context";
import { fmt as fmtLib } from "@/src/lib/currency";

interface Goal {
  _id: string;
  name: string;
  targetAmount: number; // cents
  currentAmount: number; // cents
  color: string;
  deadline?: string;
}

const COLORS = ["#5eead4", "#60a5fa", "#a78bfa", "#f472b6", "#facc15", "#34d399", "#fb923c", "#94a3b8"];
const R = 36;
const C = 2 * Math.PI * R;

const fieldCls =
  "min-h-11 w-full rounded-xl border border-line-strong bg-rail px-3.5 text-ink outline-none placeholder:text-ink-3 focus:border-mint-line";

function monthsUntil(deadline: string) {
  const now = new Date();
  const d = new Date(deadline);
  return (d.getFullYear() - now.getFullYear()) * 12 + (d.getMonth() - now.getMonth()) + (d.getDate() >= now.getDate() ? 0 : -1);
}

function GoalForm({
  initial,
  onSave,
  onCancel,
  title,
}: {
  initial?: Partial<Goal>;
  onSave: (data: Omit<Goal, "_id">) => Promise<void>;
  onCancel: () => void;
  title: string;
}) {
  const [name, setName] = useState(initial?.name ?? "");
  const [target, setTarget] = useState(initial?.targetAmount ? String(initial.targetAmount / 100) : "");
  const [current, setCurrent] = useState(initial?.currentAmount ? String(initial.currentAmount / 100) : "");
  const [color, setColor] = useState(initial?.color ?? COLORS[0]);
  const [deadline, setDeadline] = useState(initial?.deadline ? initial.deadline.slice(0, 10) : "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    const targetCents = Math.round(parseFloat(target) * 100);
    const currentCents = Math.round(parseFloat(current || "0") * 100);
    if (!name.trim()) return setError("Give the goal a name.");
    if (isNaN(targetCents) || targetCents <= 0) return setError("Enter a target amount above zero.");
    setSaving(true);
    try {
      await onSave({ name: name.trim(), targetAmount: targetCents, currentAmount: currentCents, color, deadline: deadline || undefined });
    } catch {
      setError("Couldn't save. Try again.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} aria-label={title} className="flex flex-col gap-4 rounded-3xl border border-line-strong bg-surface p-6">
      <h2 className="font-display text-lg font-semibold">{title}</h2>
      <div className="flex flex-wrap gap-3">
        <label className="flex min-w-[200px] flex-[2_1_200px] flex-col gap-1.5 text-[13px] text-ink-3">
          Goal name
          <input className={fieldCls} placeholder="e.g. Japan trip" value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <label className="flex flex-[1_1_140px] flex-col gap-1.5 text-[13px] text-ink-3">
          Target amount ($)
          <input className={`${fieldCls} num`} inputMode="decimal" placeholder="4000" value={target} onChange={(e) => setTarget(e.target.value)} />
        </label>
        <label className="flex flex-[1_1_140px] flex-col gap-1.5 text-[13px] text-ink-3">
          Saved so far ($)
          <input className={`${fieldCls} num`} inputMode="decimal" placeholder="0" value={current} onChange={(e) => setCurrent(e.target.value)} />
        </label>
        <label className="flex flex-[1_1_160px] flex-col gap-1.5 text-[13px] text-ink-3">
          Deadline (optional)
          <input className={fieldCls} type="date" value={deadline} onChange={(e) => setDeadline(e.target.value)} />
        </label>
      </div>
      <fieldset>
        <legend className="mb-2 text-[13px] text-ink-3">Colour</legend>
        <div className="flex flex-wrap gap-2">
          {COLORS.map((c) => (
            <button
              key={c}
              type="button"
              aria-label={`Colour ${c}`}
              aria-pressed={color === c}
              onClick={() => setColor(c)}
              className={`size-9 rounded-xl border-2 ${color === c ? "border-ink" : "border-transparent"}`}
              style={{ backgroundColor: c }}
            />
          ))}
        </div>
      </fieldset>
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      <div className="flex justify-end gap-2.5">
        <button type="button" onClick={onCancel} className="min-h-11 rounded-xl border border-line-strong px-4 hover:bg-hover">
          Cancel
        </button>
        <button
          type="submit"
          disabled={saving}
          className="flex min-h-11 items-center gap-2 rounded-xl bg-mint px-5 font-semibold text-mint-ink hover:bg-mint-strong disabled:opacity-60"
        >
          {saving && <Loader2 size={14} className="animate-spin" />}
          Save goal
        </button>
      </div>
    </form>
  );
}

function GoalCard({
  goal,
  f,
  onEdit,
  onDelete,
  onAdd,
}: {
  goal: Goal;
  f: (cents: number) => string;
  onEdit: () => void;
  onDelete: () => Promise<void>;
  onAdd: (cents: number) => Promise<void>;
}) {
  const [amount, setAmount] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const p = goal.targetAmount > 0 ? Math.min(goal.currentAmount / goal.targetAmount, 1) : 0;
  const done = goal.currentAmount >= goal.targetAmount;
  const left = Math.max(0, goal.targetAmount - goal.currentAmount);

  let hint = "";
  if (done) hint = "Goal reached — nice work.";
  else if (goal.deadline) {
    const months = monthsUntil(goal.deadline);
    const when = new Date(goal.deadline).toLocaleDateString("en-AU", { month: "long", year: "numeric" });
    hint = months > 0 ? `Save about ${f(Math.ceil(left / months))} a month to get there by ${when}.` : `Deadline reached · ${f(left)} to go.`;
  } else hint = `${f(left)} to go. Add a deadline to get a monthly amount.`;

  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    const cents = Math.round(parseFloat(amount) * 100);
    if (isNaN(cents) || cents === 0) return;
    setBusy(true);
    await onAdd(cents).catch(() => {});
    setBusy(false);
    setAmount("");
  };

  return (
    <article className="flex flex-[1_1_300px] flex-col gap-4 rounded-3xl border border-line bg-surface p-6">
      <div className="flex items-center gap-4">
        <svg width="88" height="88" viewBox="0 0 88 88" role="img" aria-label={`${goal.name}: ${Math.round(p * 100)}% saved`} className="shrink-0">
          <circle cx="44" cy="44" r={R} fill="none" stroke="var(--color-line)" strokeWidth="8" />
          <circle
            cx="44"
            cy="44"
            r={R}
            fill="none"
            stroke={goal.color || "var(--color-mint)"}
            strokeWidth="8"
            strokeLinecap="round"
            strokeDasharray={C}
            strokeDashoffset={C * (1 - p)}
            transform="rotate(-90 44 44)"
            className="transition-[stroke-dashoffset] duration-700"
          />
          <text x="44" y="49" textAnchor="middle" className="fill-ink font-mono text-base font-semibold">
            {Math.round(p * 100)}%
          </text>
        </svg>
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <h2 className="flex items-center gap-2 font-display text-lg font-semibold">
            <span className="truncate">{goal.name}</span>
            {done && (
              <span className="flex items-center gap-1 rounded-full bg-mint-wash px-2 py-0.5 font-sans text-xs text-mint">
                <Check size={11} /> Done
              </span>
            )}
          </h2>
          <p className="num">
            {f(goal.currentAmount)} <span className="text-ink-3">/ {f(goal.targetAmount)}</span>
          </p>
          <p className="text-[13px] text-ink-3">
            {goal.deadline
              ? `Due ${new Date(goal.deadline).toLocaleDateString("en-AU", { month: "long", year: "numeric" })}`
              : "No deadline"}
          </p>
        </div>
      </div>
      <p className="rounded-xl bg-rail px-3.5 py-3 text-[13px] text-ink-2">{hint}</p>
      <form onSubmit={add} className="flex gap-2">
        <label className="flex min-h-11 flex-1 items-center rounded-xl border border-line-strong bg-rail px-3 text-ink-3 focus-within:border-mint-line">
          <span aria-hidden="true">$</span>
          <input
            inputMode="decimal"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="Amount"
            aria-label={`Amount to add to ${goal.name}`}
            className="num min-w-0 flex-1 bg-transparent pl-1 text-ink outline-none"
          />
        </label>
        <button type="submit" disabled={busy || !amount} className="min-h-11 rounded-xl border border-line-strong px-3.5 hover:bg-hover disabled:opacity-50">
          {busy ? "Adding…" : "Add money"}
        </button>
      </form>
      <div className="flex gap-2 text-sm">
        <button type="button" onClick={onEdit} className="flex min-h-9 items-center gap-1.5 rounded-lg px-2.5 text-ink-2 hover:bg-hover hover:text-ink">
          <Pencil size={14} aria-hidden="true" /> Edit
        </button>
        {confirmDelete ? (
          <span className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onDelete()}
              className="min-h-9 rounded-lg bg-[#f87171] px-3 font-semibold text-[#1f0707]"
            >
              Delete goal
            </button>
            <button type="button" onClick={() => setConfirmDelete(false)} className="min-h-9 rounded-lg px-2.5 text-ink-2 hover:bg-hover">
              Keep
            </button>
          </span>
        ) : (
          <button
            type="button"
            onClick={() => setConfirmDelete(true)}
            className="flex min-h-9 items-center gap-1.5 rounded-lg px-2.5 text-ink-2 hover:bg-hover hover:text-danger"
          >
            <Trash2 size={14} aria-hidden="true" /> Delete
          </button>
        )}
      </div>
    </article>
  );
}

export default function SavingsGoals({ initialNew = false }: { initialNew?: boolean }) {
  const { preferredCurrency } = useCurrency();
  const f = (cents: number) => fmtLib(cents, "AUD", preferredCurrency);

  const [goals, setGoals] = useState<Goal[]>([]);
  const [loading, setLoading] = useState(true);
  const [showAdd, setShowAdd] = useState(initialNew);
  const [editingId, setEditingId] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/savings-goals")
      .then((r) => r.json())
      .then((d) => setGoals(d.goals ?? []))
      .catch(console.error)
      .finally(() => setLoading(false));
  }, []);

  const handleCreate = async (data: Omit<Goal, "_id">) => {
    const res = await fetch("/api/savings-goals", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.message);
    setGoals((prev) => [...prev, json.goal]);
    setShowAdd(false);
  };

  const handleUpdate = async (id: string, data: Partial<Omit<Goal, "_id">>) => {
    const res = await fetch(`/api/savings-goals/${id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.message);
    setGoals((prev) => prev.map((g) => (g._id === id ? json.goal : g)));
    setEditingId(null);
  };

  const handleDelete = async (id: string) => {
    await fetch(`/api/savings-goals/${id}`, { method: "DELETE" });
    setGoals((prev) => prev.filter((g) => g._id !== id));
  };

  const saved = goals.reduce((s, g) => s + g.currentAmount, 0);
  const target = goals.reduce((s, g) => s + g.targetAmount, 0);
  const editing = goals.find((g) => g._id === editingId);

  return (
    <main className="mx-auto flex max-w-[1400px] flex-col gap-5 px-4 py-6 sm:px-6 lg:px-10">
      <header className="flex flex-wrap items-center gap-3">
        <div className="mr-auto flex flex-col gap-1">
          <h1 className="font-display text-2xl font-semibold sm:text-[28px]">Savings goals</h1>
          <p className="text-ink-3">Track progress toward your targets</p>
        </div>
        <button
          type="button"
          aria-expanded={showAdd}
          onClick={() => {
            setShowAdd((v) => !v);
            setEditingId(null);
          }}
          className="flex min-h-11 items-center gap-2 rounded-xl bg-mint px-4 font-semibold text-mint-ink hover:bg-mint-strong"
        >
          <Plus size={16} strokeWidth={2.4} aria-hidden="true" /> New goal
        </button>
      </header>

      {goals.length > 0 && (
        <section aria-label="Savings overview" className="flex flex-col gap-1.5 self-start rounded-2xl border border-line bg-surface px-5 py-4">
          <span className="text-xs text-ink-3">Saved across all goals</span>
          <span className="num text-2xl font-semibold sm:text-[28px]">{f(saved)}</span>
          <span className="text-[13px] text-ink-2">
            of {f(target)} · {target > 0 ? Math.round((saved / target) * 100) : 0}%
          </span>
        </section>
      )}

      {showAdd && <GoalForm title="New goal" onSave={handleCreate} onCancel={() => setShowAdd(false)} />}
      {editing && (
        <GoalForm
          key={editing._id}
          title={`Edit ${editing.name}`}
          initial={editing}
          onSave={(data) => handleUpdate(editing._id, data)}
          onCancel={() => setEditingId(null)}
        />
      )}

      {loading ? (
        <div className="flex flex-wrap gap-4">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="h-72 flex-[1_1_300px] animate-pulse rounded-3xl bg-surface" />
          ))}
        </div>
      ) : goals.length === 0 && !showAdd ? (
        <div className="flex flex-col items-start gap-3 rounded-3xl border border-line bg-surface p-8">
          <p className="font-display text-lg font-semibold">No goals yet</p>
          <p className="text-ink-2">Add a goal — a trip, an emergency fund, a new laptop — and watch it fill up.</p>
          <button type="button" onClick={() => setShowAdd(true)} className="min-h-11 rounded-xl bg-mint px-4 font-semibold text-mint-ink">
            Add your first goal
          </button>
        </div>
      ) : (
        <section aria-label="Your goals" className="flex flex-wrap gap-4">
          {goals.map((goal) => (
            <GoalCard
              key={goal._id}
              goal={goal}
              f={f}
              onEdit={() => {
                setEditingId(goal._id);
                setShowAdd(false);
                window.scrollTo({ top: 0, behavior: "smooth" });
              }}
              onDelete={() => handleDelete(goal._id)}
              onAdd={(cents) =>
                handleUpdate(goal._id, {
                  name: goal.name,
                  targetAmount: goal.targetAmount,
                  color: goal.color,
                  deadline: goal.deadline,
                  currentAmount: Math.max(0, goal.currentAmount + cents),
                })
              }
            />
          ))}
        </section>
      )}
    </main>
  );
}
