import { useMemo, useState } from "react";
import {
  currentMonthInputValue,
  monthDateRange,
  toISODateLocal,
  yearDateRange,
} from "./lib/dateUtils";
import { fetchExpensesForDateRange } from "./lib/expenseApi";
import { downloadExpensePdf } from "./lib/exportPdf";

type ExportMode = "month" | "range" | "year";

function defaultRange(): { start: string; end: string } {
  const d = new Date();
  const start = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-01`;
  const end = toISODateLocal(d);
  return { start, end };
}

export function ExportPdfCard() {
  const [mode, setMode] = useState<ExportMode>("month");
  const [monthValue, setMonthValue] = useState(currentMonthInputValue);
  const [rangeStart, setRangeStart] = useState(() => defaultRange().start);
  const [rangeEnd, setRangeEnd] = useState(() => defaultRange().end);
  const [yearValue, setYearValue] = useState(() => String(new Date().getFullYear()));
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const yearOptions = useMemo(() => {
    const y = new Date().getFullYear();
    return Array.from({ length: 21 }, (_, i) => String(y - 10 + i));
  }, []);

  async function handleDownload() {
    setMsg(null);
    let start = "";
    let end = "";
    let title = "";
    let fileBase = "expenses";

    try {
      if (mode === "month") {
        const r = monthDateRange(monthValue);
        start = r.start;
        end = r.end;
        const [yy, mm] = monthValue.split("-").map(Number);
        title = `Period: ${new Date(yy, mm - 1, 1).toLocaleString("en-IN", { month: "long", year: "numeric" })}`;
        fileBase = `expenses-${monthValue}`;
      } else if (mode === "year") {
        const y = Number.parseInt(yearValue, 10);
        if (!Number.isFinite(y) || y < 1900 || y > 2100) {
          setMsg("Enter a valid year (1900–2100).");
          return;
        }
        const r = yearDateRange(y);
        start = r.start;
        end = r.end;
        title = `Period: calendar year ${y}`;
        fileBase = `expenses-${y}`;
      } else {
        start = rangeStart;
        end = rangeEnd;
        if (!start || !end) {
          setMsg("Choose both start and end dates.");
          return;
        }
        if (start > end) {
          setMsg("Start date must be on or before end date.");
          return;
        }
        title = `Period: ${start} to ${end}`;
        fileBase = `expenses-${start}-to-${end}`;
      }

      setBusy(true);
      const rows = await fetchExpensesForDateRange(start, end);
      if (rows.length === 0) {
        setMsg("No expenses in this period.");
        return;
      }
      downloadExpensePdf(rows, title, fileBase);
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Could not create PDF.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="export-card" aria-labelledby="export-pdf-heading">
      <h2 id="export-pdf-heading" className="section-title">
        Download PDF
      </h2>
      <p className="export-intro">Export expenses in INR for a month, a date range, or a full year.</p>

      <fieldset className="export-fieldset">
        <legend className="sheet-sr-only">Report period</legend>
        <div className="export-modes">
          <label className="export-radio">
            <input
              type="radio"
              name="export-mode"
              checked={mode === "month"}
              onChange={() => setMode("month")}
            />
            Month
          </label>
          <label className="export-radio">
            <input
              type="radio"
              name="export-mode"
              checked={mode === "range"}
              onChange={() => setMode("range")}
            />
            Date range
          </label>
          <label className="export-radio">
            <input
              type="radio"
              name="export-mode"
              checked={mode === "year"}
              onChange={() => setMode("year")}
            />
            Year
          </label>
        </div>
      </fieldset>

      {mode === "month" && (
        <label className="export-label">
          Month
          <input
            type="month"
            value={monthValue}
            onChange={(e) => e.target.value && setMonthValue(e.target.value)}
            className="export-input"
          />
        </label>
      )}

      {mode === "range" && (
        <div className="export-range-row">
          <label className="export-label">
            From
            <input
              type="date"
              value={rangeStart}
              onChange={(e) => setRangeStart(e.target.value)}
              className="export-input"
            />
          </label>
          <label className="export-label">
            To
            <input
              type="date"
              value={rangeEnd}
              onChange={(e) => setRangeEnd(e.target.value)}
              className="export-input"
            />
          </label>
        </div>
      )}

      {mode === "year" && (
        <label className="export-label">
          Year
          <select
            value={yearValue}
            onChange={(e) => setYearValue(e.target.value)}
            className="export-input"
          >
            {yearOptions.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
        </label>
      )}

      {msg && <p className="export-msg">{msg}</p>}

      <button type="button" className="export-btn" disabled={busy} onClick={() => void handleDownload()}>
        {busy ? "Preparing…" : "Download PDF"}
      </button>
    </section>
  );
}
