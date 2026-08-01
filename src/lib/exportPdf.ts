import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import type { Expense } from "../types";

function formatInrAmount(n: number): string {
  return n.toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function formatPdfDate(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  if (!y || !m || !d) return iso;
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export function downloadExpensePdf(
  expenses: Expense[],
  periodTitle: string,
  fileBaseName: string
): void {
  const sorted = [...expenses].sort((a, b) =>
    a.expense_date === b.expense_date
      ? (a.created_at ?? "").localeCompare(b.created_at ?? "")
      : a.expense_date.localeCompare(b.expense_date)
  );

  const total = sorted.reduce((s, e) => s + e.amount, 0);

  const body = sorted.map((e) => [
    formatPdfDate(e.expense_date),
    (e.description || "—").replace(/\s+/g, " ").trim().slice(0, 200),
    `₹${formatInrAmount(e.amount)}`,
  ]);

  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  doc.setFontSize(16);
  doc.text("Expense report", 14, 16);
  doc.setFontSize(10);
  doc.setTextColor(60, 90, 110);
  doc.text(periodTitle, 14, 23);
  doc.setTextColor(0, 0, 0);

  autoTable(doc, {
    startY: 28,
    head: [["Date", "Description", "Amount (INR)"]],
    body,
    foot: [["", "Total", `₹${formatInrAmount(total)}`]],
    showFoot: "lastPage",
    styles: { fontSize: 9, cellPadding: 2 },
    headStyles: { fillColor: [61, 143, 209], textColor: 255 },
    footStyles: { fontStyle: "bold", fillColor: [232, 244, 252], textColor: 40 },
    columnStyles: {
      0: { cellWidth: 30 },
      2: { cellWidth: 34, halign: "right" },
    },
  });

  const safe = fileBaseName.replace(/[^\w.-]+/g, "-").replace(/-+/g, "-").slice(0, 80);
  doc.save(`${safe || "expenses"}.pdf`);
}
