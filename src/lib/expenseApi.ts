import type { Expense } from "../types";
import { isSupabaseConfigured, supabase } from "./supabase";

const LS_KEY = "expense-tracker-v1";

type LocalStore = Record<string, Expense[]>;

function readLocal(): LocalStore {
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as LocalStore;
    return typeof parsed === "object" && parsed !== null ? parsed : {};
  } catch {
    return {};
  }
}

function writeLocal(store: LocalStore) {
  localStorage.setItem(LS_KEY, JSON.stringify(store));
}

function randomId(): string {
  return crypto.randomUUID?.() ?? `local-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

async function ensureAuth(): Promise<void> {
  if (!supabase) return;
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (session) return;
  const { error } = await supabase.auth.signInAnonymously();
  if (error) throw error;
}

export async function fetchExpensesForDate(expenseDate: string): Promise<Expense[]> {
  if (isSupabaseConfigured && supabase) {
    await ensureAuth();
    const { data, error } = await supabase
      .from("expenses")
      .select("id, expense_date, amount, description, created_at")
      .eq("expense_date", expenseDate)
      .order("created_at", { ascending: true });
    if (error) throw error;
    return (data ?? []).map((row) => ({
      id: row.id,
      expense_date: row.expense_date,
      amount: Number(row.amount),
      description: row.description ?? "",
      created_at: row.created_at,
    }));
  }

  const store = readLocal();
  return [...(store[expenseDate] ?? [])].sort(
    (a, b) => (a.created_at ?? "").localeCompare(b.created_at ?? "")
  );
}

export async function addExpense(
  expenseDate: string,
  amount: number,
  description: string
): Promise<Expense> {
  if (isSupabaseConfigured && supabase) {
    await ensureAuth();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) throw new Error("Not signed in");

    const { data, error } = await supabase
      .from("expenses")
      .insert({
        user_id: user.id,
        expense_date: expenseDate,
        amount,
        description: description.trim() || null,
      })
      .select("id, expense_date, amount, description, created_at")
      .single();

    if (error) throw error;
    return {
      id: data.id,
      expense_date: data.expense_date,
      amount: Number(data.amount),
      description: data.description ?? "",
      created_at: data.created_at,
    };
  }

  const store = readLocal();
  const list = store[expenseDate] ?? [];
  const created: Expense = {
    id: randomId(),
    expense_date: expenseDate,
    amount,
    description: description.trim(),
    created_at: new Date().toISOString(),
  };
  store[expenseDate] = [...list, created];
  writeLocal(store);
  return created;
}

/** Sum all saved expenses in the calendar month (`month` is 1–12). */
export async function fetchTotalForMonth(year: number, month: number): Promise<number> {
  const mm = String(month).padStart(2, "0");
  const start = `${year}-${mm}-01`;
  const lastDay = new Date(year, month, 0).getDate();
  const end = `${year}-${mm}-${String(lastDay).padStart(2, "0")}`;

  if (isSupabaseConfigured && supabase) {
    await ensureAuth();
    const { data, error } = await supabase
      .from("expenses")
      .select("amount")
      .gte("expense_date", start)
      .lte("expense_date", end);
    if (error) throw error;
    return (data ?? []).reduce((s, row) => s + Number(row.amount), 0);
  }

  const store = readLocal();
  const prefix = `${year}-${mm}-`;
  let sum = 0;
  for (const [key, list] of Object.entries(store)) {
    if (key.startsWith(prefix)) {
      sum += list.reduce((acc, e) => acc + e.amount, 0);
    }
  }
  return sum;
}

/** All expenses with `expense_date` between `startIso` and `endIso` (inclusive), sorted by date then time. */
export async function fetchExpensesForDateRange(
  startIso: string,
  endIso: string
): Promise<Expense[]> {
  if (startIso > endIso) {
    throw new Error("Start date must be on or before end date.");
  }

  if (isSupabaseConfigured && supabase) {
    await ensureAuth();
    const { data, error } = await supabase
      .from("expenses")
      .select("id, expense_date, amount, description, created_at")
      .gte("expense_date", startIso)
      .lte("expense_date", endIso)
      .order("expense_date", { ascending: true })
      .order("created_at", { ascending: true });
    if (error) throw error;
    return (data ?? []).map((row) => ({
      id: row.id,
      expense_date: row.expense_date,
      amount: Number(row.amount),
      description: row.description ?? "",
      created_at: row.created_at,
    }));
  }

  const store = readLocal();
  const rows: Expense[] = [];
  for (const [dateKey, list] of Object.entries(store)) {
    if (dateKey >= startIso && dateKey <= endIso) {
      rows.push(...list);
    }
  }
  rows.sort((a, b) =>
    a.expense_date === b.expense_date
      ? (a.created_at ?? "").localeCompare(b.created_at ?? "")
      : a.expense_date.localeCompare(b.expense_date)
  );
  return rows;
}

export async function updateExpense(
  id: string,
  expenseDate: string,
  amount: number,
  description: string
): Promise<Expense> {
  if (isSupabaseConfigured && supabase) {
    await ensureAuth();
    const { data, error } = await supabase
      .from("expenses")
      .update({
        amount,
        description: description.trim() || null,
      })
      .eq("id", id)
      .select("id, expense_date, amount, description, created_at")
      .single();

    if (error) throw error;
    return {
      id: data.id,
      expense_date: data.expense_date,
      amount: Number(data.amount),
      description: data.description ?? "",
      created_at: data.created_at,
    };
  }

  const store = readLocal();
  const list = store[expenseDate] ?? [];
  const idx = list.findIndex((e) => e.id === id);
  if (idx < 0) throw new Error("Expense not found.");
  const updated: Expense = {
    ...list[idx],
    amount,
    description: description.trim(),
  };
  const next = [...list];
  next[idx] = updated;
  store[expenseDate] = next;
  writeLocal(store);
  return updated;
}

export async function deleteExpense(id: string, expenseDate: string): Promise<void> {
  if (isSupabaseConfigured && supabase) {
    await ensureAuth();
    const { error } = await supabase.from("expenses").delete().eq("id", id);
    if (error) throw error;
    return;
  }

  const store = readLocal();
  const list = store[expenseDate] ?? [];
  store[expenseDate] = list.filter((e) => e.id !== id);
  writeLocal(store);
}
