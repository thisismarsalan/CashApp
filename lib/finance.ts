import type { Transaction } from "./types";
import { INCOME_CATEGORIES, EXPENSE_CATEGORIES } from "./types";

export const fmtPKR = (n: number) =>
  "Rs. " + Math.round(n).toLocaleString("en-PK");

export const fmtMoney = (amount: number, currency: string) =>
  currency === "USD"
    ? "$" + amount.toLocaleString("en-US")
    : fmtPKR(amount);

export const isPKR = (t: Transaction) =>
  !t.currency || t.currency.toUpperCase() === "PKR";

const monthKey = (d: string) => d.slice(0, 7); // YYYY-MM
const yearKey = (d: string) => d.slice(0, 4);

export interface Totals {
  totalIncome: number;
  totalExpenses: number;
  totalSavings: number; // net deposits - withdrawals
  savingsDeposits: number;
  savingsWithdrawals: number;
  currentBalance: number; // available: income - expenses - net savings transfers
  netCashFlow: number; // income - expenses
}

export function computeTotals(txs: Transaction[]): Totals {
  let income = 0,
    expenses = 0,
    deposits = 0,
    withdrawals = 0;
  for (const t of txs) {
    if (!isPKR(t)) continue;
    const a = Number(t.amount) || 0;
    if (t.kind === "income") income += a;
    else if (t.kind === "expense") expenses += a;
    else if (t.kind === "savings_deposit") deposits += a;
    else if (t.kind === "savings_withdrawal") withdrawals += a;
  }
  const netSavings = deposits - withdrawals;
  return {
    totalIncome: income,
    totalExpenses: expenses,
    totalSavings: netSavings,
    savingsDeposits: deposits,
    savingsWithdrawals: withdrawals,
    currentBalance: income - expenses - netSavings,
    netCashFlow: income - expenses,
  };
}

export function sumByCategory(
  txs: Transaction[],
  kind: "income" | "expense"
): Record<string, number> {
  const out: Record<string, number> = {};
  for (const t of txs) {
    if (t.kind !== kind || !isPKR(t)) continue;
    out[t.category] = (out[t.category] || 0) + Number(t.amount);
  }
  return out;
}

export function filterByMonth(txs: Transaction[], month: string) {
  return txs.filter((t) => monthKey(t.txn_date) === month);
}
export function filterByYear(txs: Transaction[], year: string) {
  return txs.filter((t) => yearKey(t.txn_date) === year);
}

export function periodTotals(txs: Transaction[]) {
  const t = computeTotals(txs);
  return {
    income: t.totalIncome,
    expenses: t.totalExpenses,
    net: t.netCashFlow,
    savingsNet: t.totalSavings,
    deposits: t.savingsDeposits,
    withdrawals: t.savingsWithdrawals,
    byIncomeSource: sumByCategory(txs, "income"),
    byExpenseCategory: sumByCategory(txs, "expense"),
  };
}

/** Last N calendar months ending at `endMonth` (YYYY-MM), oldest first. */
export function lastMonths(endMonth: string, n: number): string[] {
  const [y, m] = endMonth.split("-").map(Number);
  const base = new Date(y, m - 1, 1);
  const out: string[] = [];
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(base.getFullYear(), base.getMonth() - i, 1);
    out.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`);
  }
  return out;
}

export const monthLabel = (mk: string) => {
  const [y, m] = mk.split("-").map(Number);
  return new Date(y, m - 1, 1).toLocaleString("en-GB", {
    month: "short",
    year: "numeric",
  });
};
export const monthShort = (mk: string) => {
  const [y, m] = mk.split("-").map(Number);
  return new Date(y, m - 1, 1).toLocaleString("en-GB", { month: "short" });
};
export const fullDate = (d: string) =>
  new Date(d + "T00:00:00").toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });

export const todayKey = (now = new Date()) =>
  `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;

export const currentMonthKey = (now = new Date()) => todayKey(now).slice(0, 7);

export const incomeCategoryTotals = (txs: Transaction[]) => {
  const by = sumByCategory(txs, "income");
  const out: Record<string, number> = {};
  for (const c of INCOME_CATEGORIES) out[c] = by[c] || 0;
  // any custom income categories that snuck in
  for (const [k, v] of Object.entries(by))
    if (!(k in out)) out[k] = v;
  return out;
};

export const expenseCategoryTotals = (txs: Transaction[]) => {
  const by = sumByCategory(txs, "expense");
  const out: Record<string, number> = {};
  for (const c of EXPENSE_CATEGORIES) out[c] = by[c] || 0;
  for (const [k, v] of Object.entries(by))
    if (!(k in out)) out[k] = v;
  return out;
};

/** Daily totals for a given month (for daily breakdown), ascending by day. */
export function dailyBreakdown(txs: Transaction[], month: string) {
  const days = new Map<string, { income: number; expenses: number }>();
  for (const t of txs) {
    if (monthKey(t.txn_date) !== month || !isPKR(t)) continue;
    const cur = days.get(t.txn_date) || { income: 0, expenses: 0 };
    if (t.kind === "income") cur.income += Number(t.amount);
    if (t.kind === "expense") cur.expenses += Number(t.amount);
    days.set(t.txn_date, cur);
  }
  return [...days.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, v]) => ({ date, ...v }));
}

export const CHART_COLORS = [
  "#0f766e",
  "#f59e0b",
  "#2563eb",
  "#db2777",
  "#7c3aed",
  "#0891b2",
  "#65a30d",
  "#ea580c",
  "#475569",
  "#9333ea",
];
