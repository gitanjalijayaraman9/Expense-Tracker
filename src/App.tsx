import { useCallback, useEffect, useMemo, useState } from "react";
import "./App.css";
import {
  addDays,
  formatDisplayDate,
  parseISODateLocal,
  toISODateLocal,
} from "./lib/dateUtils";
import {
  addExpense,
  deleteExpense,
  fetchExpensesForDate,
  fetchTotalForMonth,
} from "./lib/expenseApi";
import { isSupabaseConfigured } from "./lib/supabase";
import type { Expense } from "./types";
import { ExportPdfCard } from "./ExportPdfCard";

function formatMoney(n: number): string {
  return n.toLocaleString("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function sumAmounts(items: Expense[]): number {
  return items.reduce((s, e) => s + e.amount, 0);
}

export default function App() {
  const [selectedDate, setSelectedDate] = useState(() => toISODateLocal(new Date()));
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [amountInput, setAmountInput] = useState("");
  const [descriptionInput, setDescriptionInput] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const [monthTotalSaved, setMonthTotalSaved] = useState(0);
  /** Year-month (`YYYY-MM`) that `monthTotalSaved` belongs to. */
  const [monthTotalKey, setMonthTotalKey] = useState(() =>
    toISODateLocal(new Date()).slice(0, 7)
  );

  const selectedYearMonth = selectedDate.slice(0, 7);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const rows = await fetchExpensesForDate(selectedDate);
      setExpenses(rows);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load expenses.");
    } finally {
      setLoading(false);
    }
  }, [selectedDate]);

  useEffect(() => {
    void load();
  }, [load]);

  const refreshMonthTotal = useCallback(async (yearMonth: string) => {
    const [y, m] = yearMonth.split("-").map(Number);
    if (!Number.isFinite(y) || !Number.isFinite(m) || m < 1 || m > 12) return;
    try {
      const total = await fetchTotalForMonth(y, m);
      setMonthTotalSaved(total);
      setMonthTotalKey(yearMonth);
    } catch {
      /* keep previous month total on failure */
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    const yearMonth = selectedYearMonth;
    const [y, m] = yearMonth.split("-").map(Number);
    if (!Number.isFinite(y) || !Number.isFinite(m) || m < 1 || m > 12) return;

    void (async () => {
      try {
        const total = await fetchTotalForMonth(y, m);
        if (cancelled) return;
        setMonthTotalSaved(total);
        setMonthTotalKey(yearMonth);
      } catch {
        /* keep previous month total on failure */
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [selectedYearMonth]);

  const savedTotal = useMemo(() => sumAmounts(expenses), [expenses]);

  const draftAmount = useMemo(() => {
    const raw = amountInput.trim();
    if (raw === "") return 0;
    const n = Number.parseFloat(raw);
    return Number.isFinite(n) && n >= 0 ? n : null;
  }, [amountInput]);

  const previewTotal =
    draftAmount === null ? savedTotal : savedTotal + draftAmount;

  const monthTotalDisplayed = useMemo(() => {
    // Until the fetched total matches the selected month, show the visible day only
    // so we never mix another month's sum into the figure.
    if (monthTotalKey !== selectedYearMonth) return previewTotal;
    return monthTotalSaved - savedTotal + previewTotal;
  }, [
    monthTotalKey,
    monthTotalSaved,
    previewTotal,
    savedTotal,
    selectedYearMonth,
  ]);

  const monthTitle = useMemo(() => {
    const d = parseISODateLocal(`${selectedYearMonth}-01`);
    return d.toLocaleString("en-IN", { month: "long", year: "numeric" });
  }, [selectedYearMonth]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (draftAmount === null || draftAmount <= 0) {
      setError("Enter a valid amount greater than zero.");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const created = await addExpense(selectedDate, draftAmount, descriptionInput);
      setExpenses((prev) => [...prev, created]);
      setAmountInput("");
      setDescriptionInput("");
      void refreshMonthTotal(selectedYearMonth);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save expense.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete(id: string) {
    setError(null);
    try {
      await deleteExpense(id, selectedDate);
      setExpenses((prev) => prev.filter((x) => x.id !== id));
      void refreshMonthTotal(selectedYearMonth);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete.");
    }
  }

  const isToday = selectedDate === toISODateLocal(new Date());

  return (
    <div className="app">
      <header className="app-header">
        <h1>Expense tracker</h1>
      </header>

      {!isSupabaseConfigured && (
        <div className="banner warn">
          Running in <strong>browser storage</strong> mode (no Supabase keys in{" "}
          <code>.env</code>). Data stays on this device. Add{" "}
          <code>VITE_SUPABASE_URL</code> and <code>VITE_SUPABASE_ANON_KEY</code> for a free
          cloud database. Run <code>supabase/schema.sql</code> in the Supabase SQL editor and
          enable Anonymous sign-ins under Authentication → Providers.
        </div>
      )}

      {error && <div className="banner error">{error}</div>}

      <div className="app-body">
        <div className="app-primary">
          <nav className="date-nav" aria-label="Choose day">
            <button
              type="button"
              onClick={() => setSelectedDate((d) => addDays(d, -1))}
              aria-label="Previous day"
            >
              ← Prev
            </button>
            <span className="date-label">{formatDisplayDate(selectedDate)}</span>
            <button
              type="button"
              onClick={() => setSelectedDate((d) => addDays(d, 1))}
              aria-label="Next day"
            >
              Next →
            </button>
            <div className="spacer" />
            <button
              type="button"
              onClick={() => setSelectedDate(toISODateLocal(new Date()))}
              disabled={isToday}
            >
              Today
            </button>
            <input
              id="pick-date"
              type="date"
              value={selectedDate}
              aria-label="Jump to date"
              onChange={(e) => {
                const v = e.target.value;
                if (v) setSelectedDate(v);
              }}
            />
          </nav>

          <section className="total-card" aria-live="polite">
            <div className="totals-grid">
              <div className="total-block">
                <div className="label">Total for this day</div>
                <div className="amount">{formatMoney(previewTotal)}</div>
              </div>
              <div className="total-block total-block-month">
                <div className="label">This month ({monthTitle})</div>
                <div className="amount amount-month">{formatMoney(monthTotalDisplayed)}</div>
              </div>
            </div>
            {draftAmount !== null && draftAmount > 0 && (
              <div className="hint">
                Saved: {formatMoney(savedTotal)} · Including new entry: {formatMoney(previewTotal)}
              </div>
            )}
            {draftAmount === null && amountInput.trim() !== "" && (
              <div className="hint">Fix the amount to see the updated total.</div>
            )}
          </section>

          <section className="sheet-section" aria-labelledby="entries-heading">
            <h2 id="entries-heading" className="section-title">
              Entries
            </h2>

            {loading ? (
              <p className="loading">Loading…</p>
            ) : (
              <div className="expense-sheet" role="presentation">
                <div className="sheet-row sheet-head" aria-hidden="true">
                  <span className="sheet-cell-desc">Description</span>
                  <span className="sheet-cell-amt">Amount</span>
                  <span className="sheet-cell-act" />
                </div>

                {expenses.map((ex) => (
                  <div key={ex.id} className="sheet-row sheet-row-data">
                    <div className="sheet-cell-desc">
                      <span className="sheet-desc-text">{ex.description || "—"}</span>
                      {ex.created_at && (
                        <span className="sheet-meta">
                          {new Date(ex.created_at).toLocaleTimeString(undefined, {
                            hour: "numeric",
                            minute: "2-digit",
                          })}
                        </span>
                      )}
                    </div>
                    <div className="sheet-cell-amt">{formatMoney(ex.amount)}</div>
                    <div className="sheet-cell-act">
                      <button
                        type="button"
                        className="sheet-remove"
                        onClick={() => void handleDelete(ex.id)}
                        aria-label={`Remove ${ex.description || "expense"}`}
                      >
                        ×
                      </button>
                    </div>
                  </div>
                ))}

                <form className="sheet-row sheet-row-add" onSubmit={handleSubmit}>
                  <div className="sheet-cell-desc">
                    <label className="sheet-sr-only" htmlFor="new-desc">
                      Description
                    </label>
                    <input
                      id="new-desc"
                      type="text"
                      placeholder="What was it?"
                      value={descriptionInput}
                      onChange={(e) => setDescriptionInput(e.target.value)}
                      autoComplete="off"
                    />
                  </div>
                  <div className="sheet-cell-amt sheet-cell-amt-input">
                    <label className="sheet-sr-only" htmlFor="new-amt">
                      Amount (₹)
                    </label>
                    <input
                      id="new-amt"
                      type="number"
                      inputMode="decimal"
                      min={0}
                      step="0.01"
                      placeholder="0.00"
                      value={amountInput}
                      onChange={(e) => setAmountInput(e.target.value)}
                      autoComplete="off"
                    />
                  </div>
                  <div className="sheet-cell-act">
                    <button
                      type="submit"
                      className="sheet-add-btn"
                      disabled={submitting || loading}
                      aria-label={submitting ? "Saving" : "Add expense"}
                    >
                      {submitting ? "…" : "Add"}
                    </button>
                  </div>
                </form>
              </div>
            )}

            {!loading && expenses.length === 0 && (
              <p className="sheet-empty-hint">No entries yet — use the row below.</p>
            )}
          </section>
        </div>

        <aside className="app-aside">
          <ExportPdfCard />
        </aside>
      </div>
    </div>
  );
}
