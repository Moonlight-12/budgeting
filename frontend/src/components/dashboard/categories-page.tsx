"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Plus } from "lucide-react";
import { useCurrency } from "@/src/contexts/currency-context";
import { useSync } from "@/src/components/shell/sync-context";
import { fmt } from "@/src/lib/currency";

interface Category {
  _id: string;
  categoryId: string;
  category: string;
  budget: number; // whole dollars
  color: string;
  icon?: string;
  upCategories: string[];
}

const PALETTE = [
  ["Mint", "#5eead4"],
  ["Blue", "#60a5fa"],
  ["Pink", "#f472b6"],
  ["Violet", "#a78bfa"],
  ["Yellow", "#facc15"],
  ["Green", "#34d399"],
  ["Orange", "#fb923c"],
  ["Slate", "#94a3b8"],
] as const;

function prettify(id: string) {
  return id.split("-").map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(" ");
}

function slugify(name: string) {
  return name.toLowerCase().replace(/\s+/g, "-").replace(/[^a-z0-9-]/g, "");
}

const fieldCls =
  "min-h-11 w-full rounded-xl border border-line-strong bg-rail px-3.5 text-ink outline-none placeholder:text-ink-3 focus:border-mint-line";

// ─── Monthly target ──────────────────────────────────────────────────────────

function MonthlyTarget({ assignedCents }: { assignedCents: number }) {
  const { preferredCurrency } = useCurrency();
  const [target, setTarget] = useState<number | null>(null);
  const [draft, setDraft] = useState("");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const f = (cents: number) => fmt(cents, "AUD", preferredCurrency);

  useEffect(() => {
    fetch("/api/budget")
      .then((r) => r.json())
      .then((d) => {
        const t = d.monthlyTarget ?? 0;
        setTarget(t);
        setDraft(t ? String(t) : "");
      })
      .catch(() => setTarget(0));
  }, []);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const value = parseFloat(draft);
    if (isNaN(value) || value < 0) return;
    setSaving(true);
    setSaved(false);
    const res = await fetch("/api/budget", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ monthlyTarget: value }),
    }).catch(() => null);
    setSaving(false);
    if (res?.ok) {
      setTarget(value);
      setSaved(true);
    }
  };

  const targetCents = Math.round((target ?? 0) * 100);
  const unassigned = targetCents - assignedCents;

  return (
    <section
      id="target"
      aria-labelledby="target-h"
      className="flex scroll-mt-6 flex-wrap items-center gap-5 rounded-3xl border border-line bg-[radial-gradient(120%_160%_at_0%_0%,#12201f_0%,#11141b_60%)] p-6"
    >
      <div className="mr-auto flex flex-col gap-1.5">
        <h2 id="target-h" className="text-[13px] font-medium tracking-[0.08em] text-ink-3 uppercase">
          Monthly spending target
        </h2>
        <p className="num text-3xl font-semibold sm:text-[34px]">{target === null ? "—" : f(targetCents)}</p>
        {target !== null && target > 0 && (
          <p className="text-ink-2">
            Category budgets add up to <span className="num text-ink">{f(assignedCents)}</span> ·{" "}
            {unassigned >= 0 ? (
              <span className="text-mint">{f(unassigned)} unassigned</span>
            ) : (
              <span className="text-spend">{f(-unassigned)} more than your target</span>
            )}
          </p>
        )}
        {target === 0 && <p className="text-ink-2">No target yet — your income is used instead.</p>}
      </div>
      <form onSubmit={save} className="flex flex-wrap items-center gap-2.5">
        <label className="flex min-h-11 items-center rounded-xl border border-line-strong bg-rail px-3 text-ink-3 focus-within:border-mint-line">
          <span aria-hidden="true">$</span>
          <input
            inputMode="decimal"
            value={draft}
            onChange={(e) => {
              setDraft(e.target.value);
              setSaved(false);
            }}
            aria-label="Monthly spending target in dollars"
            placeholder="3200"
            className="num w-28 bg-transparent pl-1 text-ink outline-none"
          />
        </label>
        <button
          type="submit"
          disabled={saving}
          className="min-h-11 rounded-xl border border-line-strong px-4 hover:bg-hover disabled:opacity-60"
        >
          {saving ? "Saving…" : saved ? "Saved ✓" : "Update target"}
        </button>
      </form>
    </section>
  );
}

// ─── Page ────────────────────────────────────────────────────────────────────

export default function CategoriesPage() {
  const { preferredCurrency, billingStartDay } = useCurrency();
  const { version } = useSync();
  const [categories, setCategories] = useState<Category[]>([]);
  const [spent, setSpent] = useState<Record<string, number>>({});
  const [upCats, setUpCats] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);

  // Editor state: categoryId being edited, or "new".
  const [editing, setEditing] = useState<string | "new" | null>(null);
  const [name, setName] = useState("");
  const [color, setColor] = useState<string>(PALETTE[0][1]);
  const [budget, setBudget] = useState("");
  const [selectedUps, setSelectedUps] = useState<Set<string>>(new Set());
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const [reapplying, setReapplying] = useState(false);

  const f = (cents: number) => fmt(cents, "AUD", preferredCurrency);

  const openedFirst = useRef(false);

  const openEditor = (cat: Category | null) => {
    setError("");
    setStatus("");
    setConfirmDelete(false);
    if (cat) {
      setEditing(cat.categoryId);
      setName(cat.category);
      setColor(cat.color || PALETTE[0][1]);
      setBudget(cat.budget ? String(cat.budget) : "");
      setSelectedUps(new Set(cat.upCategories ?? []));
    } else {
      setEditing("new");
      setName("");
      setColor(PALETTE[0][1]);
      setBudget("");
      setSelectedUps(new Set());
    }
  };

  const load = useCallback(() => {
    const utcOffset = new Date().getTimezoneOffset();
    return Promise.all([
      fetch("/api/categories").then((r) => r.json()),
      fetch(`/api/transactions/categories-summary?utcOffset=${utcOffset}&billingStartDay=${billingStartDay}`).then((r) => r.json()),
      fetch("/api/transactions/up-categories").then((r) => r.json()),
    ])
      .then(([c, s, u]) => {
        const cats: Category[] = c.categories ?? [];
        setCategories(cats);
        // Open the first category on first load so the editor is never empty.
        if (!openedFirst.current && cats.length > 0) {
          openedFirst.current = true;
          openEditor(cats[0]);
        }
        const map: Record<string, number> = {};
        for (const row of (s.current ?? []) as { _id: string; totalInCents: number }[]) map[row._id] = Math.abs(row.totalInCents);
        setSpent(map);
        setUpCats(u.upCategories ?? []);
      })
      .catch(console.error)
      .finally(() => setLoading(false));
  }, [billingStartDay]);

  useEffect(() => {
    load();
  }, [load, version]);

  const owner = useMemo(() => {
    const m: Record<string, string> = {};
    for (const c of categories) for (const u of c.upCategories ?? []) m[u] = c.categoryId;
    return m;
  }, [categories]);

  const unmapped = upCats.filter((u) => !owner[u]);
  const assignedCents = categories.reduce((sum, c) => sum + Math.round((c.budget || 0) * 100), 0);
  const totalSpent = categories.reduce((sum, c) => sum + (spent[c.categoryId] ?? 0), 0);

  const toggleUp = (u: string) =>
    setSelectedUps((prev) => {
      const next = new Set(prev);
      if (next.has(u)) next.delete(u);
      else next.add(u);
      return next;
    });

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError("Give the category a name.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      const body = { category: name.trim(), color, budget: parseFloat(budget) || 0 };
      let id = editing as string;
      if (editing === "new") {
        id = slugify(name);
        const res = await fetch("/api/categories", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ categoryId: id, ...body }),
        });
        if (!res.ok) throw new Error((await res.json()).message || "Couldn't create the category");
      } else {
        const current = categories.find((c) => c.categoryId === editing);
        const res = await fetch(`/api/categories/${editing}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...body, icon: current?.icon }),
        });
        if (!res.ok) throw new Error((await res.json()).message || "Couldn't save the category");
      }

      // Rebuild the full mapping so each Up Bank category belongs to one group.
      // Include every Up category already assigned (even ones with no recent
      // transactions): the endpoint rebuilds each category from this map.
      const mappings: Record<string, string> = {};
      for (const u of new Set([...upCats, ...Object.keys(owner), ...selectedUps])) {
        if (selectedUps.has(u)) mappings[u] = id;
        else if (owner[u] === id) mappings[u] = "";
        else mappings[u] = owner[u] ?? "";
      }
      await fetch("/api/categories/mapping", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mappings }),
      });

      await load();
      setEditing(id);
      setStatus("Saved. New transactions from Up Bank will use this grouping.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    if (!editing || editing === "new") return;
    setSaving(true);
    await fetch(`/api/categories/${editing}`, { method: "DELETE" }).catch(() => null);
    setSaving(false);
    setEditing(null);
    await load();
  };

  const reapply = async () => {
    setReapplying(true);
    setStatus("");
    const res = await fetch("/api/transactions/recategorize", { method: "POST" }).catch(() => null);
    const data = res?.ok ? await res.json() : null;
    setReapplying(false);
    setStatus(data ? `Updated ${data.updated} past transaction${data.updated === 1 ? "" : "s"}.` : "Couldn't update past transactions.");
    load();
  };

  return (
    <main className="mx-auto flex max-w-[1400px] flex-col gap-5 px-4 py-6 sm:px-6 lg:px-10">
      <header className="flex flex-wrap items-center gap-3">
        <div className="mr-auto flex flex-col gap-1">
          <h1 className="font-display text-2xl font-semibold sm:text-[28px]">Categories</h1>
          <p className="text-ink-3">Group your Up Bank spending and give each group a budget</p>
        </div>
        <button
          type="button"
          onClick={() => openEditor(null)}
          className="flex min-h-11 items-center gap-2 rounded-xl bg-mint px-4 font-semibold text-mint-ink hover:bg-mint-strong"
        >
          <Plus size={16} strokeWidth={2.4} aria-hidden="true" /> New category
        </button>
      </header>

      <MonthlyTarget assignedCents={assignedCents} />

      <div className="flex flex-wrap items-start gap-4">
        <section
          aria-label="Your categories"
          className="min-w-0 flex-[3_1_560px] overflow-x-auto rounded-3xl border border-line bg-surface"
        >
          <table className="w-full min-w-[600px] border-separate border-spacing-0 text-left">
            <thead>
              <tr className="text-xs text-ink-3">
                <th scope="col" className="w-[26%] border-b border-line px-5 py-3 font-medium">Category</th>
                <th scope="col" className="w-[30%] border-b border-line px-4 py-3 font-medium">This period</th>
                <th scope="col" className="w-[32%] border-b border-line px-4 py-3 font-medium">Up Bank categories</th>
                <th scope="col" className="w-[12%] border-b border-line px-5 py-3 font-medium">
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {loading &&
                Array.from({ length: 5 }).map((_, i) => (
                  <tr key={i}>
                    <td colSpan={4} className="border-b border-line px-5 py-4">
                      <span className="block h-6 animate-pulse rounded-md bg-raised" />
                    </td>
                  </tr>
                ))}
              {!loading && categories.length === 0 && (
                <tr>
                  <td colSpan={4} className="px-5 py-12 text-center text-ink-3">
                    No categories yet. Create one to start budgeting.
                  </td>
                </tr>
              )}
              {categories.map((c) => {
                const s = spent[c.categoryId] ?? 0;
                const b = Math.round((c.budget || 0) * 100);
                const over = b > 0 && s > b;
                const pct = b > 0 ? Math.min(100, (s / b) * 100) : 0;
                const active = editing === c.categoryId;
                return (
                  <tr key={c.categoryId} className={active ? "bg-hover" : "hover:bg-hover"}>
                    <th scope="row" className="border-b border-line px-5 py-3.5">
                      <span className="flex items-center gap-2.5 font-semibold">
                        <span className="size-3 shrink-0 rounded" style={{ background: c.color }} aria-hidden="true" />
                        {c.category}
                      </span>
                    </th>
                    <td className="border-b border-line px-4 py-3.5">
                      <span className="flex flex-col gap-1.5">
                        <span className="num text-[13px]">
                          {f(s)}
                          {b > 0 ? (
                            <span className="text-ink-3"> / {f(b)}</span>
                          ) : (
                            <span className="font-sans text-ink-3"> · no budget set</span>
                          )}
                          {over && <span className="font-sans text-spend"> · over by {f(s - b)}</span>}
                        </span>
                        <span className="h-1.5 overflow-hidden rounded-full bg-line" aria-hidden="true">
                          <span
                            className="block h-full rounded-full"
                            style={{ width: `${pct}%`, background: over ? "var(--color-spend)" : c.color }}
                          />
                        </span>
                      </span>
                    </td>
                    <td className="border-b border-line px-4 py-3.5 text-[13px] text-ink-2">
                      {(c.upCategories ?? []).length ? c.upCategories.map(prettify).join(" · ") : <span className="text-ink-3">None</span>}
                    </td>
                    <td className="border-b border-line px-5 py-3.5 text-right">
                      <button
                        type="button"
                        onClick={() => openEditor(c)}
                        aria-label={`Edit ${c.category}`}
                        className="min-h-9 rounded-lg border border-line-strong px-3 hover:bg-raised"
                      >
                        Edit
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
            {categories.length > 0 && (
              <tfoot>
                <tr>
                  <th scope="row" className="border-t border-line-strong px-5 py-3.5 font-semibold">Total</th>
                  <td className="num border-t border-line-strong px-4 py-3.5 text-[13px]">
                    {f(totalSpent)} <span className="text-ink-3">/ {f(assignedCents)}</span>
                  </td>
                  <td className="border-t border-line-strong" />
                  <td className="border-t border-line-strong" />
                </tr>
              </tfoot>
            )}
          </table>
        </section>

        <aside className="flex flex-[1_1_320px] flex-col gap-4">
          {editing && (
            <form
              onSubmit={save}
              aria-labelledby="editor-h"
              className="flex flex-col gap-4 rounded-3xl border border-line-strong bg-surface p-6"
            >
              <h2 id="editor-h" className="font-display text-lg font-semibold">
                {editing === "new" ? "New category" : `Edit ${categories.find((c) => c.categoryId === editing)?.category ?? ""}`}
              </h2>
              <label className="flex flex-col gap-1.5 text-[13px] text-ink-3">
                Name
                <input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Groceries" className={fieldCls} />
              </label>
              <fieldset className="flex flex-col gap-2">
                <legend className="mb-2 text-[13px] text-ink-3">Colour</legend>
                <div className="flex flex-wrap gap-2">
                  {PALETTE.map(([label, hex]) => (
                    <button
                      key={hex}
                      type="button"
                      aria-label={label}
                      aria-pressed={color.toLowerCase() === hex}
                      onClick={() => setColor(hex)}
                      className={`size-9 rounded-xl border-2 ${color.toLowerCase() === hex ? "border-ink" : "border-transparent"}`}
                      style={{ background: hex }}
                    />
                  ))}
                </div>
              </fieldset>
              <label className="flex flex-col gap-1.5 text-[13px] text-ink-3">
                Monthly budget
                <span className="flex min-h-11 items-center rounded-xl border border-line-strong bg-rail px-3.5 focus-within:border-mint-line">
                  <span aria-hidden="true">$</span>
                  <input
                    inputMode="decimal"
                    value={budget}
                    onChange={(e) => setBudget(e.target.value)}
                    placeholder="0"
                    aria-label="Monthly budget in dollars"
                    className="num min-w-0 flex-1 bg-transparent pl-1 text-ink outline-none"
                  />
                </span>
              </label>
              <fieldset>
                <legend className="mb-2 text-[13px] text-ink-3">Up Bank categories in this group</legend>
                {upCats.length === 0 ? (
                  <p className="text-[13px] text-ink-3">Sync with Up Bank first to see its categories.</p>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {upCats.map((u) => {
                      const on = selectedUps.has(u);
                      const elsewhere = !on && owner[u] && owner[u] !== editing;
                      return (
                        <button
                          key={u}
                          type="button"
                          aria-pressed={on}
                          onClick={() => toggleUp(u)}
                          title={elsewhere ? `Currently in ${categories.find((c) => c.categoryId === owner[u])?.category}` : undefined}
                          className={`min-h-8 rounded-full border px-3 text-xs transition-colors ${
                            on
                              ? "border-mint-line bg-mint-wash text-mint"
                              : elsewhere
                                ? "border-line text-ink-3 hover:text-ink"
                                : "border-line-strong text-ink-2 hover:text-ink"
                          }`}
                        >
                          {prettify(u)}
                        </button>
                      );
                    })}
                  </div>
                )}
              </fieldset>
              {error && <p role="alert" className="text-sm text-danger">{error}</p>}
              {status && <p role="status" className="text-sm text-mint">{status}</p>}
              <div className="flex gap-2.5">
                {editing !== "new" &&
                  (confirmDelete ? (
                    <button
                      type="button"
                      onClick={remove}
                      disabled={saving}
                      className="min-h-12 rounded-xl bg-[#f87171] px-3.5 font-semibold text-[#1f0707] disabled:opacity-60"
                    >
                      Confirm delete
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(true)}
                      className="min-h-12 rounded-xl border border-danger-line px-3.5 text-danger hover:bg-[#2a1512]"
                    >
                      Delete
                    </button>
                  ))}
                <button
                  type="submit"
                  disabled={saving}
                  className="min-h-12 flex-1 rounded-xl bg-mint font-semibold text-mint-ink hover:bg-mint-strong disabled:opacity-60"
                >
                  {saving ? "Saving…" : editing === "new" ? "Create category" : "Save category"}
                </button>
              </div>
            </form>
          )}

          {unmapped.length > 0 && (
            <div className="flex flex-col gap-1.5 rounded-2xl border border-[#3a2c14] bg-[#1a1610] p-4">
              <p className="font-semibold text-warn">
                {unmapped.length} Up Bank {unmapped.length === 1 ? "category isn't" : "categories aren't"} grouped
              </p>
              <p className="text-[13px] text-ink-2">
                {unmapped.slice(0, 4).map(prettify).join(", ")}
                {unmapped.length > 4 ? ` and ${unmapped.length - 4} more` : ""} show as “Other” until you add them to a category.
              </p>
            </div>
          )}

          <div className="flex flex-col gap-2 rounded-2xl border border-line bg-surface p-4">
            <p className="text-[13px] text-ink-2">
              Grouping changes apply to new transactions. You can also re-apply them to past ones — this replaces any
              categories you changed by hand.
            </p>
            <button
              type="button"
              onClick={reapply}
              disabled={reapplying}
              className="min-h-10 self-start rounded-xl border border-line-strong px-3.5 text-sm hover:bg-hover disabled:opacity-60"
            >
              {reapplying ? "Updating…" : "Re-apply to past transactions"}
            </button>
          </div>
        </aside>
      </div>
    </main>
  );
}
