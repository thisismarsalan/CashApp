"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  LayoutDashboard, TrendingUp, TrendingDown, PiggyBank, FileBarChart,
  MessageCircle, DatabaseBackup, Wallet, ArrowUpCircle, ArrowDownCircle,
  Scale, Coins, CalendarRange, Plus, Pencil, Trash2, Download, Upload,
  RefreshCw, Sparkles, Fuel, Home as HomeIcon, Shapes, ChevronDown,
} from "lucide-react";
import type { Transaction, TxKind } from "@/lib/types";
import { INCOME_CATEGORIES, EXPENSE_CATEGORIES } from "@/lib/types";
import {
  computeTotals, periodTotals, filterByMonth, filterByYear, sumByCategory,
  lastMonths, monthLabel, monthShort, fullDate, fmtPKR, fmtMoney, todayKey,
  currentMonthKey, incomeCategoryTotals, expenseCategoryTotals, dailyBreakdown,
  CHART_COLORS, isPKR,
} from "@/lib/finance";
import { TxModal, type TxFormValue } from "@/components/TxForm";
import { ChatPanel } from "@/components/ChatPanel";
import { GroupedBars, Donut, AreaLine, HBarList } from "@/components/Charts";

type View = "dashboard" | "income" | "expenses" | "savings" | "reports" | "assistant" | "data";

const NAV: { id: View; label: string; icon: any }[] = [
  { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
  { id: "income", label: "Income", icon: TrendingUp },
  { id: "expenses", label: "Expenses", icon: TrendingDown },
  { id: "savings", label: "Savings", icon: PiggyBank },
  { id: "reports", label: "Reports", icon: FileBarChart },
  { id: "assistant", label: "AI Assistant", icon: MessageCircle },
  { id: "data", label: "Backup & Data", icon: DatabaseBackup },
];

const kindIcon = (k: TxKind) => {
  switch (k) {
    case "income": return <ArrowUpCircle size={18} color="#047857" />;
    case "expense": return <ArrowDownCircle size={18} color="#b91c1c" />;
    case "savings_deposit": return <PiggyBank size={18} color="#1d4ed8" />;
    case "savings_withdrawal": return <Wallet size={18} color="#b45309" />;
  }
};
const kindBg = (k: TxKind) =>
  k === "income" ? "#d1fae5" : k === "expense" ? "#fee2e2" : k === "savings_deposit" ? "#dbeafe" : "#fef3c7";
const kindPill = (k: TxKind) =>
  k === "income" ? "pill-income" : k === "expense" ? "pill-expense" : "pill-savings";
const kindLabelMap: Record<TxKind, string> = {
  income: "Income",
  expense: "Expense",
  savings_deposit: "Savings deposit",
  savings_withdrawal: "Savings withdrawal",
};
const signedAmt = (t: Transaction) => {
  const v = fmtMoney(Number(t.amount), t.currency);
  if (t.kind === "income" || t.kind === "savings_withdrawal") return `+${v}`;
  return `−${v}`;
};
const amtClass = (t: Transaction) =>
  t.kind === "income" ? "pos" : t.kind === "expense" ? "neg" : "save";

function sampleData(): any[] {
  const now = new Date();
  const d = (monthsAgo: number, day: number) => {
    const dt = new Date(now.getFullYear(), now.getMonth() - monthsAgo, Math.min(day, 28));
    return todayKey(dt);
  };
  const rows: any[] = [];
  for (let i = 2; i >= 0; i--) {
    rows.push({ kind: "income", category: "Salary", amount: 85000, currency: "PKR", txn_date: d(i, 1), description: "Monthly salary", source: "manual" });
    rows.push({ kind: "income", category: "Freelancing", amount: 35000 + i * 5000, currency: "PKR", txn_date: d(i, 12), description: "Client project payment", source: "manual" });
    rows.push({ kind: "income", category: "Part-Time Job", amount: 15000, currency: "PKR", txn_date: d(i, 18), description: "Weekend part-time work", source: "manual" });
    rows.push({ kind: "expense", category: "Fuel", amount: 4000 + i * 500, currency: "PKR", txn_date: d(i, 5), description: "Petrol for bike", source: "manual" });
    rows.push({ kind: "expense", category: "Household Expenses", amount: 22000, currency: "PKR", txn_date: d(i, 8), description: "Monthly household expenses", source: "manual" });
    rows.push({ kind: "expense", category: "Household Expenses", amount: 7500, currency: "PKR", txn_date: d(i, 21), description: "Bijli bill", source: "manual" });
    rows.push({ kind: "expense", category: "Miscellaneous", amount: 2500, currency: "PKR", txn_date: d(i, 15), description: "Small daily expenses", source: "manual" });
    rows.push({ kind: "savings_deposit", category: "Savings", amount: 10000, currency: "PKR", txn_date: d(i, 2), description: "Monthly savings transfer", source: "manual" });
  }
  return rows;
}

export default function Home() {
  const [view, setView] = useState<View>("dashboard");
  const [txs, setTxs] = useState<Transaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [dbConfigured, setDbConfigured] = useState<boolean | null>(null);
  const [aiMode, setAiMode] = useState<string>("builtin");
  const [modal, setModal] = useState<{ open: boolean; tx: Transaction | null; kind?: TxKind }>({ open: false, tx: null });
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState<string | null>(null);

  const thisMonth = currentMonthKey();
  const thisYear = thisMonth.slice(0, 4);
  const [reportMonth, setReportMonth] = useState(thisMonth);
  const [reportYear, setReportYear] = useState(thisYear);
  const [expPeriod, setExpPeriod] = useState<"day" | "month" | "year">("month");
  const [expDay, setExpDay] = useState(todayKey());
  const [expMonth, setExpMonth] = useState(thisMonth);
  const [expYear, setExpYear] = useState(thisYear);
  const [backups, setBackups] = useState<any[]>([]);
  const fileRef = useRef<HTMLInputElement>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 4200);
  };

  const reload = useCallback(async () => {
    try {
      const res = await fetch("/api/transactions", { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not load transactions.");
      setTxs(data.transactions ?? []);
      setError(null);
      setDbConfigured(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load transactions.");
      setDbConfigured(false);
    } finally {
      setLoading(false);
    }
  }, []);

  const loadBackups = useCallback(async () => {
    try {
      const res = await fetch("/api/backup", { cache: "no-store" });
      const data = await res.json();
      if (res.ok) setBackups(data.backups ?? []);
    } catch { /* backup list is optional UI */ }
  }, []);

  useEffect(() => {
    reload();
    loadBackups();
    fetch("/api/health", { cache: "no-store" })
      .then((r) => r.json())
      .then((h) => {
        setAiMode(h.aiProvider || "builtin");
        if (h.databaseConfigured === false) setDbConfigured(false);
      })
      .catch(() => {});
  }, [reload, loadBackups]);

  const totals = useMemo(() => computeTotals(txs), [txs]);
  const monthTxs = useMemo(() => filterByMonth(txs, thisMonth), [txs, thisMonth]);
  const monthTotals = useMemo(() => computeTotals(monthTxs), [monthTxs]);
  const existingExpenseCategories = useMemo(
    () => [...new Set(txs.filter((t) => t.kind === "expense").map((t) => t.category))],
    [txs]
  );
  const years = useMemo(() => {
    const s = new Set<string>([thisYear]);
    txs.forEach((t) => s.add(t.txn_date.slice(0, 4)));
    return [...s].sort().reverse();
  }, [txs, thisYear]);

  async function saveTx(v: TxFormValue) {
    setSaving(true);
    try {
      const isEdit = Boolean(modal.tx);
      const res = await fetch(
        isEdit ? `/api/transactions?id=${modal.tx!.id}` : "/api/transactions",
        {
          method: isEdit ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(v),
        }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not save.");
      setModal({ open: false, tx: null });
      showToast(isEdit ? "Transaction updated. Dashboard and reports refreshed." : "Transaction added. Dashboard and reports refreshed.");
      await reload();
    } catch (e) {
      showToast(e instanceof Error ? e.message : "Could not save the transaction.");
    } finally {
      setSaving(false);
    }
  }

  async function deleteTx(t: Transaction) {
    if (!window.confirm(`Delete this ${kindLabelMap[t.kind].toLowerCase()} of ${fmtMoney(Number(t.amount), t.currency)} (${t.category})? This cannot be undone.`)) return;
    try {
      const res = await fetch(`/api/transactions?id=${t.id}`, { method: "DELETE" });
      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || "Could not delete.");
      }
      showToast("Transaction deleted.");
      await reload();
    } catch (e) {
      showToast(e instanceof Error ? e.message : "Could not delete.");
    }
  }

  async function exportExcel(scope: "all" | "month" | "year", period?: string) {
    setBusyAction("excel");
    try {
      const XLSX = await import("xlsx");
      const scoped = scope === "month" ? filterByMonth(txs, period || reportMonth)
        : scope === "year" ? filterByYear(txs, period || reportYear)
        : txs;
      const pt = periodTotals(scoped);
      const wb = XLSX.utils.book_new();

      const summaryRows: (string | number)[][] = [
        ["CashFlow Financial Summary", ""],
        ["Currency", "PKR (Rs.)"],
        ["Scope", scope === "all" ? "All time" : `${scope} ${period || ""}`],
        ["Generated", new Date().toLocaleString("en-GB")],
        ["", ""],
        ["Total income", pt.income],
        ["Total expenses", pt.expenses],
        ["Net cash flow (income − expenses)", pt.net],
        ["Savings deposits", pt.deposits],
        ["Savings withdrawals", pt.withdrawals],
        ["Net savings in this period", pt.savingsNet],
        ["Total savings balance (all time)", totals.totalSavings],
        ["Current balance (all time)", totals.currentBalance],
        ["", ""],
        ["Income by source", ""],
        ...Object.entries(pt.byIncomeSource).map(([k, v]) => [k, v] as [string, number]),
        ["", ""],
        ["Expenses by category", ""],
        ...Object.entries(pt.byExpenseCategory).map(([k, v]) => [k, v] as [string, number]),
      ];
      XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(summaryRows), "Summary");

      const dump = (list: Transaction[], title: string) => {
        const rows = list.map((t) => ({
          Date: t.txn_date,
          Type: kindLabelMap[t.kind],
          Category: t.category,
          Amount: Number(t.amount),
          Currency: t.currency,
          Description: t.description || "",
          Source: t.source || "",
        }));
        const ws = XLSX.utils.json_to_sheet(rows.length ? rows : [{ Date: "", Type: "", Category: "", Amount: "", Currency: "", Description: "No records", Source: "" }]);
        ws["!cols"] = [{ wch: 12 }, { wch: 18 }, { wch: 20 }, { wch: 12 }, { wch: 10 }, { wch: 42 }, { wch: 12 }];
        XLSX.utils.book_append_sheet(wb, ws, title);
      };
      dump(scoped.filter((t) => t.kind === "income"), "Income");
      dump(scoped.filter((t) => t.kind === "expense"), "Expenses");
      dump(scoped.filter((t) => t.kind.startsWith("savings")), "Savings");

      // Monthly summary sheet (12 months of the selected year, or all months present)
      const monthsPresent = [...new Set(scoped.map((t) => t.txn_date.slice(0, 7)))].sort();
      const monthlyRows = monthsPresent.map((mk) => {
        const p = periodTotals(filterByMonth(scoped, mk));
        return { Month: monthLabel(mk), Income: p.income, Expenses: p.expenses, "Net Cash Flow": p.net, "Savings (net)": p.savingsNet };
      });
      XLSX.utils.book_append_sheet(
        wb,
        XLSX.utils.json_to_sheet(monthlyRows.length ? monthlyRows : [{ Month: "No records", Income: "", Expenses: "", "Net Cash Flow": "", "Savings (net)": "" }]),
        "Monthly Summary"
      );

      // Yearly summary sheet
      const yearsPresent = [...new Set(scoped.map((t) => t.txn_date.slice(0, 4)))].sort();
      const yearlyRows = yearsPresent.map((y) => {
        const p = periodTotals(filterByYear(scoped, y));
        return {
          Year: y, Income: p.income, Expenses: p.expenses, "Net Cash Flow": p.net,
          Freelancing: p.byIncomeSource["Freelancing"] || 0,
          Salary: p.byIncomeSource["Salary"] || 0,
          "Part-Time Job": p.byIncomeSource["Part-Time Job"] || 0,
          "Other Income": p.byIncomeSource["Other Income"] || 0,
          Fuel: p.byExpenseCategory["Fuel"] || 0,
          "Household Expenses": p.byExpenseCategory["Household Expenses"] || 0,
          Miscellaneous: p.byExpenseCategory["Miscellaneous"] || 0,
          "Other Expenses": p.byExpenseCategory["Other Expenses"] || 0,
          "Savings (net)": p.savingsNet,
        };
      });
      XLSX.utils.book_append_sheet(
        wb,
        XLSX.utils.json_to_sheet(yearlyRows.length ? yearlyRows : [{ Year: "No records" }]),
        "Yearly Summary"
      );

      const suffix = scope === "all" ? "all" : `${scope}-${period || (scope === "month" ? reportMonth : reportYear)}`;
      XLSX.writeFile(wb, `cashflow-${suffix}.xlsx`);
      showToast("Excel file downloaded.");
    } catch (e) {
      showToast(e instanceof Error ? e.message : "Excel export failed.");
    } finally {
      setBusyAction(null);
    }
  }

  async function createBackupNow() {
    setBusyAction("backup");
    try {
      const res = await fetch("/api/backup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ note: "Manual backup from dashboard" }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Backup failed.");
      showToast("Backup saved to the database and cloud storage.");
      await loadBackups();
    } catch (e) {
      showToast(e instanceof Error ? e.message : "Backup failed.");
    } finally {
      setBusyAction(null);
    }
  }

  async function importFile(file: File, mode: "merge" | "replace") {
    setBusyAction("import");
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const list = Array.isArray(parsed) ? parsed : parsed.transactions;
      if (!Array.isArray(list)) throw new Error("This file does not look like a CashFlow backup.");
      const res = await fetch("/api/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ transactions: list, mode }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Restore failed.");
      showToast(`Restore complete: ${data.imported} transaction(s) imported${data.skipped ? `, ${data.skipped} skipped` : ""}.`);
      await reload();
    } catch (e) {
      showToast(e instanceof Error ? e.message : "Restore failed. Please select a CashFlow JSON backup file.");
    } finally {
      setBusyAction(null);
    }
  }

  async function loadSample() {
    setBusyAction("sample");
    try {
      const res = await fetch("/api/transactions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ bulk: sampleData() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not load sample data.");
      showToast("Sample data loaded. You can delete these records any time, or clear them by restoring an empty backup.");
      await reload();
    } catch (e) {
      showToast(e instanceof Error ? e.message : "Could not load sample data.");
    } finally {
      setBusyAction(null);
    }
  }

  const openAdd = (kind?: TxKind) => setModal({ open: true, tx: null, kind });

  // ---------- shared bits ----------
  const renderTxList = (list: Transaction[], limit?: number) => {
    const shown = limit ? list.slice(0, limit) : list;
    if (shown.length === 0)
      return <p style={{ color: "#64756d", fontSize: 13.5, padding: "8px 0" }}>No transactions yet. Add one manually or through the AI Assistant.</p>;
    return (
      <div>
        {shown.map((t) => (
          <div className="list-row" key={t.id}>
            <div className="tx-icon" style={{ background: kindBg(t.kind) }}>{kindIcon(t.kind)}</div>
            <div className="tx-main">
              <div className="tx-title">{t.description || t.category}</div>
              <div className="tx-meta">{t.category} · {fullDate(t.txn_date)}{t.currency !== "PKR" ? ` · ${t.currency}` : ""}</div>
            </div>
            <div className={`tx-amount ${amtClass(t)}`}>{signedAmt(t)}</div>
            <div className="row-actions">
              <button className="icon-btn" title="Edit" onClick={() => setModal({ open: true, tx: t })}><Pencil size={14} /></button>
              <button className="icon-btn" title="Delete" onClick={() => deleteTx(t)}><Trash2 size={14} /></button>
            </div>
          </div>
        ))}
      </div>
    );
  };

  const statCard = (label: string, value: string, hint: string, icon: React.ReactNode, bg: string) => (
    <div className="stat-card">
      <div className="stat-top">
        <span>{label}</span>
        <span className="stat-icon" style={{ background: bg }}>{icon}</span>
      </div>
      <div className="stat-value">{value}</div>
      <div className="stat-hint">{hint}</div>
    </div>
  );

  // ---------- views ----------
  function DashboardView() {
    const months = lastMonths(thisMonth, 6);
    const inc = months.map((mk) => computeTotals(filterByMonth(txs, mk)).totalIncome);
    const exp = months.map((mk) => computeTotals(filterByMonth(txs, mk)).totalExpenses);
    const srcTotals = incomeCategoryTotals(txs);
    const monthExpByCat = sumByCategory(monthTxs, "expense");
    const foreign = txs.filter((t) => !isPKR(t));
    return (
      <>
        <div className="stats-grid">
          {statCard("Total Income", fmtPKR(totals.totalIncome), "All time, PKR", <TrendingUp size={17} color="#047857" />, "#d1fae5")}
          {statCard("Total Expenses", fmtPKR(totals.totalExpenses), "All time, PKR", <TrendingDown size={17} color="#b91c1c" />, "#fee2e2")}
          {statCard("Current Balance", fmtPKR(totals.currentBalance), "Income − expenses − savings transfers", <Scale size={17} color="#0f766e" />, "#ccfbf1")}
          {statCard("Total Savings", fmtPKR(totals.totalSavings), `Deposits ${fmtPKR(totals.savingsDeposits)} · Withdrawals ${fmtPKR(totals.savingsWithdrawals)}`, <PiggyBank size={17} color="#1d4ed8" />, "#dbeafe")}
          {statCard("Monthly Income", fmtPKR(monthTotals.totalIncome), monthLabel(thisMonth), <Coins size={17} color="#047857" />, "#d1fae5")}
          {statCard("Monthly Expenses", fmtPKR(monthTotals.totalExpenses), monthLabel(thisMonth), <Wallet size={17} color="#b91c1c" />, "#fee2e2")}
        </div>

        {txs.length === 0 && !loading && (
          <div className="empty" style={{ marginBottom: 16 }}>
            <Sparkles size={30} color="#0f766e" style={{ margin: "0 auto" }} />
            <h4>Welcome to CashFlow</h4>
            <p>Record your first transaction by chatting with the AI Assistant — try “Aaj 2000 ka petrol dalwaya” — or add it manually. Everything is saved permanently in your cloud database.</p>
            <div style={{ display: "flex", gap: 10, justifyContent: "center", flexWrap: "wrap" }}>
              <button className="btn btn-primary" onClick={() => setView("assistant")}><MessageCircle size={16} /> Open AI Assistant</button>
              <button className="btn" onClick={loadSample} disabled={busyAction === "sample"}>
                {busyAction === "sample" ? <span className="spinner dark" /> : <Sparkles size={16} />} Load sample data
              </button>
            </div>
          </div>
        )}

        {foreign.length > 0 && (
          <div className="banner banner-info">
            <span>{foreign.length} foreign-currency transaction(s) are recorded separately and are not converted into PKR totals automatically (no exchange rate is invented).</span>
          </div>
        )}

        <div className="grid-2">
          <div className="panel">
            <h3>Income vs Expenses</h3>
            <div className="panel-sub">Last 6 months · hover a month for exact figures</div>
            <GroupedBars months={months} income={inc} expenses={exp} />
          </div>
          <div className="panel">
            <h3>Expenses by Category</h3>
            <div className="panel-sub">{monthLabel(thisMonth)}</div>
            <Donut data={Object.entries(monthExpByCat).map(([label, value]) => ({ label, value }))} />
          </div>
        </div>

        <div className="grid-2">
          <div className="panel">
            <h3>Recent Transactions</h3>
            <div className="panel-sub">Latest activity across income, expenses and savings</div>
            {renderTxList(txs, 8)}
          </div>
          <div className="panel">
            <h3>Income by Source</h3>
            <div className="panel-sub">All-time PKR totals</div>
            <HBarList
              data={Object.entries(srcTotals).map(([label, value]) => ({ label, value }))}
              colorFor={(_l, i) => CHART_COLORS[i % CHART_COLORS.length]}
            />
            <div style={{ marginTop: 18 }}>
              <h3 style={{ fontSize: 14 }}>This month at a glance</h3>
              <div className="panel-sub" style={{ marginBottom: 8 }}>
                Received {fmtPKR(monthTotals.totalIncome)} · Spent {fmtPKR(monthTotals.totalExpenses)} · Net {fmtPKR(monthTotals.netCashFlow)}
              </div>
              <button className="btn btn-sm" onClick={() => setView("reports")}>View full reports <ChevronDown size={14} style={{ transform: "rotate(-90deg)" }} /></button>
            </div>
          </div>
        </div>
      </>
    );
  }

  function IncomeView() {
    const all = txs.filter((t) => t.kind === "income");
    const src = incomeCategoryTotals(txs);
    const overall = Object.values(src).reduce((s, v) => s + v, 0);
    const prevMonth = lastMonths(thisMonth, 2)[0];
    const curBy = incomeCategoryTotals(monthTxs);
    const prevBy = incomeCategoryTotals(filterByMonth(txs, prevMonth));
    const yearBy = incomeCategoryTotals(filterByYear(txs, thisYear));
    const months = lastMonths(thisMonth, 6);
    const monthly = months.map((mk) => computeTotals(filterByMonth(txs, mk)).totalIncome);
    const icons: Record<string, React.ReactNode> = {
      Freelancing: <Sparkles size={16} color="#7c3aed" />,
      Salary: <Wallet size={16} color="#047857" />,
      "Part-Time Job": <Coins size={16} color="#b45309" />,
      "Other Income": <Plus size={16} color="#475569" />,
    };
    return (
      <>
        <div className="kpi-row">
          {INCOME_CATEGORIES.map((c, i) => (
            <div className="mini-card" key={c}>
              <div className="lbl" style={{ display: "flex", gap: 6, alignItems: "center" }}>{icons[c]} {c}</div>
              <div className="val">{fmtPKR(src[c] || 0)}</div>
              <div className="hint">All-time total</div>
            </div>
          ))}
          <div className="mini-card" style={{ background: "#0f766e", borderColor: "#0f766e", color: "#fff" }}>
            <div className="lbl" style={{ color: "#a7e8dd" }}>Overall Earnings</div>
            <div className="val">{fmtPKR(overall)}</div>
            <div className="hint" style={{ color: "#cdeee7" }}>All income sources combined</div>
          </div>
        </div>

        <div className="grid-2">
          <div className="panel">
            <h3>Monthly Income Trend</h3>
            <div className="panel-sub">Last 6 months</div>
            <AreaLine labels={months.map(monthShort)} values={monthly} color="#0f766e" />
          </div>
          <div className="panel">
            <h3>Income Comparison</h3>
            <div className="panel-sub">Current month vs previous month vs current year, by source</div>
            <table className="data">
              <thead><tr><th>Source</th><th className="num">{monthLabel(prevMonth).split(" ")[0]}</th><th className="num">{monthLabel(thisMonth).split(" ")[0]}</th><th className="num">{thisYear}</th></tr></thead>
              <tbody>
                {INCOME_CATEGORIES.map((c) => (
                  <tr key={c}><td>{c}</td><td className="num">{fmtPKR(prevBy[c] || 0)}</td><td className="num">{fmtPKR(curBy[c] || 0)}</td><td className="num">{fmtPKR(yearBy[c] || 0)}</td></tr>
                ))}
                <tr style={{ fontWeight: 800 }}><td>Overall</td><td className="num">{fmtPKR(Object.values(prevBy).reduce((a, b) => a + b, 0))}</td><td className="num">{fmtPKR(Object.values(curBy).reduce((a, b) => a + b, 0))}</td><td className="num">{fmtPKR(Object.values(yearBy).reduce((a, b) => a + b, 0))}</td></tr>
              </tbody>
            </table>
          </div>
        </div>

        <div className="panel">
          <h3>Income History</h3>
          <div className="panel-sub">Every income transaction, newest first</div>
          {renderTxList(all)}
        </div>
      </>
    );
  }

  function ExpensesView() {
    const all = txs.filter((t) => t.kind === "expense");
    const catTotals = expenseCategoryTotals(txs);
    const catIcons: Record<string, React.ReactNode> = {
      Fuel: <Fuel size={16} color="#b45309" />,
      "Household Expenses": <HomeIcon size={16} color="#0f766e" />,
      Miscellaneous: <Shapes size={16} color="#7c3aed" />,
      "Other Expenses": <Plus size={16} color="#475569" />,
    };
    const scoped =
      expPeriod === "day" ? txs.filter((t) => t.txn_date === expDay)
      : expPeriod === "month" ? filterByMonth(txs, expMonth)
      : filterByYear(txs, expYear);
    const scopedExp = scoped.filter((t) => t.kind === "expense");
    const scopedByCat = sumByCategory(scoped, "expense");
    const daily = expPeriod === "month" ? dailyBreakdown(txs, expMonth) : [];
    const monthlyOfYear = expPeriod === "year"
      ? Array.from({ length: 12 }, (_, i) => {
          const mk = `${expYear}-${String(i + 1).padStart(2, "0")}`;
          const v = computeTotals(filterByMonth(txs, mk)).totalExpenses;
          return { label: monthShort(mk), value: v };
        })
      : [];

    return (
      <>
        <div className="kpi-row">
          {Object.entries(catTotals).map(([c, v], i) => (
            <div className="mini-card" key={c}>
              <div className="lbl" style={{ display: "flex", gap: 6, alignItems: "center" }}>
                {catIcons[c] ?? <Shapes size={16} color={CHART_COLORS[i % CHART_COLORS.length]} />} {c}
              </div>
              <div className="val">{fmtPKR(v)}</div>
              <div className="hint">All-time total</div>
            </div>
          ))}
        </div>

        <div className="toolbar">
          <div className="seg" role="tablist" aria-label="Expense period">
            {(["day", "month", "year"] as const).map((p) => (
              <button key={p} className={expPeriod === p ? "active" : ""} onClick={() => setExpPeriod(p)}>
                {p === "day" ? "Daily" : p === "month" ? "Monthly" : "Yearly"}
              </button>
            ))}
          </div>
          {expPeriod === "day" && (
            <label className="field">Date<input type="date" value={expDay} onChange={(e) => setExpDay(e.target.value)} /></label>
          )}
          {expPeriod === "month" && (
            <label className="field">Month<input type="month" value={expMonth} onChange={(e) => setExpMonth(e.target.value)} /></label>
          )}
          {expPeriod === "year" && (
            <label className="field">Year
              <select className="select-clean" value={expYear} onChange={(e) => setExpYear(e.target.value)}>
                {years.map((y) => <option key={y} value={y}>{y}</option>)}
              </select>
            </label>
          )}
          <span className="spacer" />
          <strong style={{ fontSize: 15 }}>
            {expPeriod === "day" ? fullDate(expDay) : expPeriod === "month" ? monthLabel(expMonth) : expYear}: {fmtPKR(computeTotals(scoped).totalExpenses)}
          </strong>
        </div>

        <div className="grid-2">
          <div className="panel">
            <h3>
              {expPeriod === "day" ? "Daily Breakdown" : expPeriod === "month" ? "Monthly Breakdown" : "Yearly Breakdown"}
            </h3>
            <div className="panel-sub">
              {expPeriod === "day" ? "Expenses by category for the selected day" : expPeriod === "month" ? "Expenses by category for the selected month" : "Expenses by category for the selected year"}
            </div>
            <HBarList
              data={Object.entries(scopedByCat).map(([label, value]) => ({ label, value }))}
              colorFor={(_l, i) => CHART_COLORS[i % CHART_COLORS.length]}
            />
            {expPeriod === "month" && (
              <>
                <h3 style={{ marginTop: 22, fontSize: 14 }}>Daily spending in {monthLabel(expMonth)}</h3>
                <table className="data">
                  <thead><tr><th>Date</th><th className="num">Income</th><th className="num">Expenses</th></tr></thead>
                  <tbody>
                    {daily.map((d) => (
                      <tr key={d.date}><td>{fullDate(d.date)}</td><td className="num">{fmtPKR(d.income)}</td><td className="num">{fmtPKR(d.expenses)}</td></tr>
                    ))}
                    {daily.length === 0 && <tr><td colSpan={3} style={{ color: "#64756d" }}>No activity in this month.</td></tr>}
                  </tbody>
                </table>
              </>
            )}
            {expPeriod === "year" && (
              <>
                <h3 style={{ marginTop: 22, fontSize: 14 }}>Month-by-month expenses in {expYear}</h3>
                <AreaLine labels={monthlyOfYear.map((m) => m.label)} values={monthlyOfYear.map((m) => m.value)} color="#d97706" />
              </>
            )}
          </div>
          <div className="panel">
            <h3>Share of Spending</h3>
            <div className="panel-sub">Category distribution for the selected period</div>
            <Donut data={Object.entries(scopedByCat).map(([label, value]) => ({ label, value }))} />
          </div>
        </div>

        <div className="panel">
          <h3>Expense History</h3>
          <div className="panel-sub">Transactions in the selected period are shown first in the breakdown above; full history below</div>
          {renderTxList(scopedExp.length ? scopedExp : all)}
        </div>
      </>
    );
  }

  function SavingsView() {
    const history = txs.filter((t) => t.kind.startsWith("savings"));
    const months = lastMonths(thisMonth, 12);
    const cumulative = months.map((mk) => {
      const [y, m] = mk.split("-").map(Number);
      const end = new Date(y, m + 1, 0);
      let bal = 0;
      for (const t of txs) {
        if (!isPKR(t)) continue;
        const td = new Date(t.txn_date + "T00:00:00");
        if (td <= end) {
          if (t.kind === "savings_deposit") bal += Number(t.amount);
          if (t.kind === "savings_withdrawal") bal -= Number(t.amount);
        }
      }
      return bal;
    });
    const monthlyNet = months.map((mk) => computeTotals(filterByMonth(txs, mk)).totalSavings);
    void monthlyNet;
    return (
      <>
        <div className="kpi-row">
          <div className="mini-card" style={{ background: "#1d4ed8", borderColor: "#1d4ed8", color: "#fff" }}>
            <div className="lbl" style={{ color: "#bfdbfe" }}>Total Savings</div>
            <div className="val">{fmtPKR(totals.totalSavings)}</div>
            <div className="hint" style={{ color: "#dbeafe" }}>Current savings balance</div>
          </div>
          <div className="mini-card">
            <div className="lbl">Total Deposited</div>
            <div className="val" style={{ color: "#047857" }}>{fmtPKR(totals.savingsDeposits)}</div>
            <div className="hint">Money moved into savings</div>
          </div>
          <div className="mini-card">
            <div className="lbl">Total Withdrawn</div>
            <div className="val" style={{ color: "#b45309" }}>{fmtPKR(totals.savingsWithdrawals)}</div>
            <div className="hint">Money taken back out</div>
          </div>
          <div className="mini-card">
            <div className="lbl">This Month (net)</div>
            <div className="val">{fmtPKR(monthTotals.totalSavings)}</div>
            <div className="hint">{monthLabel(thisMonth)}</div>
          </div>
        </div>

        <div className="toolbar">
          <button className="btn btn-primary" onClick={() => openAdd("savings_deposit")}><PiggyBank size={16} /> Add to savings</button>
          <button className="btn" onClick={() => openAdd("savings_withdrawal")}><Wallet size={16} /> Withdraw from savings</button>
          <span style={{ fontSize: 12.5, color: "#64756d" }}>Savings transfers are not counted as income or expenses.</span>
        </div>

        <div className="grid-2b">
          <div className="panel">
            <h3>Savings Growth</h3>
            <div className="panel-sub">Cumulative savings balance, last 12 months</div>
            <AreaLine labels={months.map(monthShort)} values={cumulative} color="#2563eb" />
          </div>
          <div className="panel">
            <h3>Monthly Savings Activity</h3>
            <div className="panel-sub">Net deposits per month, last 6 months</div>
            {(() => {
              const ms = lastMonths(thisMonth, 6);
              return (
                <HBarList
                  data={ms.map((mk) => ({
                    label: monthLabel(mk),
                    value: Math.max(0, computeTotals(filterByMonth(txs, mk)).totalSavings),
                  }))}
                  colorFor={() => "#2563eb"}
                />
              );
            })()}
          </div>
        </div>

        <div className="panel">
          <h3>Savings History</h3>
          <div className="panel-sub">All deposits and withdrawals</div>
          {renderTxList(history)}
        </div>
      </>
    );
  }

  function ReportsView() {
    const mScoped = filterByMonth(txs, reportMonth);
    const mp = periodTotals(mScoped);
    const mIncomeBy = incomeCategoryTotals(mScoped);
    const mExpBy = expenseCategoryTotals(mScoped);
    const cumSavingsToMonth = (() => {
      const [y, m] = reportMonth.split("-").map(Number);
      const end = new Date(y, m + 1, 0);
      let bal = 0;
      for (const t of txs) {
        if (!isPKR(t) || new Date(t.txn_date + "T00:00:00") > end) continue;
        if (t.kind === "savings_deposit") bal += Number(t.amount);
        if (t.kind === "savings_withdrawal") bal -= Number(t.amount);
      }
      return bal;
    })();

    const yScoped = filterByYear(txs, reportYear);
    const yp = periodTotals(yScoped);
    const yIncomeBy = incomeCategoryTotals(yScoped);
    const yExpBy = expenseCategoryTotals(yScoped);
    const yearMonths = Array.from({ length: 12 }, (_, i) => `${reportYear}-${String(i + 1).padStart(2, "0")}`);
    const yInc = yearMonths.map((mk) => computeTotals(filterByMonth(txs, mk)).totalIncome);
    const yExp = yearMonths.map((mk) => computeTotals(filterByMonth(txs, mk)).totalExpenses);

    const reportCard = (label: string, value: string, hint: string, good?: boolean) => (
      <div className="mini-card">
        <div className="lbl">{label}</div>
        <div className="val" style={good === undefined ? undefined : { color: good ? "#047857" : "#b91c1c" }}>{value}</div>
        <div className="hint">{hint}</div>
      </div>
    );

    return (
      <>
        <div className="panel" style={{ marginBottom: 16 }}>
          <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: 12, alignItems: "flex-end" }}>
            <div>
              <h3>Monthly Report</h3>
              <div className="panel-sub" style={{ marginBottom: 0 }}>Select any month — including previous months.</div>
            </div>
            <div style={{ display: "flex", gap: 10, alignItems: "flex-end", flexWrap: "wrap" }}>
              <label className="field">Month<input type="month" value={reportMonth} onChange={(e) => setReportMonth(e.target.value)} /></label>
              <button className="btn" onClick={() => exportExcel("month", reportMonth)} disabled={busyAction === "excel"}>
                <Download size={16} /> Export month (Excel)
              </button>
            </div>
          </div>
          <div className="kpi-row" style={{ marginTop: 16, marginBottom: 0 }}>
            {reportCard("Total Received", fmtPKR(mp.income), "Income in this month", true)}
            {reportCard("Total Spent", fmtPKR(mp.expenses), "Expenses in this month", false)}
            {reportCard("Net Cash Flow", fmtPKR(mp.net), "Received − spent", mp.net >= 0)}
            {reportCard("Savings Balance", fmtPKR(cumSavingsToMonth), `Net ${fmtPKR(mp.savingsNet)} this month`)}
          </div>
          <div className="grid-2b" style={{ marginTop: 16, marginBottom: 0 }}>
            <div>
              <h3 style={{ fontSize: 14 }}>Income Breakdown by Source</h3>
              <HBarList data={Object.entries(mIncomeBy).map(([label, value]) => ({ label, value }))} colorFor={() => "#0f766e"} />
            </div>
            <div>
              <h3 style={{ fontSize: 14 }}>Expense Breakdown by Category</h3>
              <HBarList data={Object.entries(mExpBy).filter(([, v]) => v > 0).map(([label, value]) => ({ label, value }))} colorFor={(_l, i) => CHART_COLORS[i % CHART_COLORS.length]} />
              {Object.values(mExpBy).every((v) => v === 0) && <p style={{ color: "#64756d", fontSize: 13 }}>No expenses recorded this month.</p>}
            </div>
          </div>
          <h3 style={{ fontSize: 14, marginTop: 20 }}>Transaction History — {monthLabel(reportMonth)}</h3>
          {renderTxList(mScoped)}
        </div>

        <div className="panel">
          <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: 12, alignItems: "flex-end" }}>
            <div>
              <h3>Annual Report</h3>
              <div className="panel-sub" style={{ marginBottom: 0 }}>Complete yearly financial position with month-by-month comparison.</div>
            </div>
            <div style={{ display: "flex", gap: 10, alignItems: "flex-end", flexWrap: "wrap" }}>
              <label className="field">Year
                <select className="select-clean" value={reportYear} onChange={(e) => setReportYear(e.target.value)}>
                  {years.map((y) => <option key={y} value={y}>{y}</option>)}
                </select>
              </label>
              <button className="btn" onClick={() => exportExcel("year", reportYear)} disabled={busyAction === "excel"}>
                <Download size={16} /> Export year (Excel)
              </button>
            </div>
          </div>
          <div className="kpi-row" style={{ marginTop: 16 }}>
            {reportCard("Annual Income", fmtPKR(yp.income), `in ${reportYear}`, true)}
            {reportCard("Annual Expenses", fmtPKR(yp.expenses), `in ${reportYear}`, false)}
            {reportCard("Annual Net Balance", fmtPKR(yp.net), "Income − expenses", yp.net >= 0)}
            {reportCard("Annual Savings (net)", fmtPKR(yp.savingsNet), "Deposits − withdrawals")}
          </div>
          <div className="grid-2b">
            <div>
              <h3 style={{ fontSize: 14 }}>Annual Income by Source</h3>
              <HBarList data={Object.entries(yIncomeBy).map(([label, value]) => ({ label, value }))} colorFor={() => "#0f766e"} />
            </div>
            <div>
              <h3 style={{ fontSize: 14 }}>Annual Expenses by Category</h3>
              <HBarList data={Object.entries(yExpBy).filter(([, v]) => v > 0).map(([label, value]) => ({ label, value }))} colorFor={(_l, i) => CHART_COLORS[i % CHART_COLORS.length]} />
              {Object.values(yExpBy).every((v) => v === 0) && <p style={{ color: "#64756d", fontSize: 13 }}>No expenses recorded this year.</p>}
            </div>
          </div>
          <h3 style={{ fontSize: 14, marginTop: 8 }}>Month-by-Month Comparison — {reportYear}</h3>
          <GroupedBars months={yearMonths} income={yInc} expenses={yExp} />
          <div style={{ overflowX: "auto", marginTop: 10 }}>
            <table className="data">
              <thead><tr><th>Month</th><th className="num">Income</th><th className="num">Expenses</th><th className="num">Net</th><th className="num">Savings (net)</th></tr></thead>
              <tbody>
                {yearMonths.map((mk) => {
                  const p = periodTotals(filterByMonth(txs, mk));
                  return (
                    <tr key={mk} style={{ opacity: p.income === 0 && p.expenses === 0 ? 0.55 : 1 }}>
                      <td>{monthLabel(mk)}</td><td className="num">{fmtPKR(p.income)}</td><td className="num">{fmtPKR(p.expenses)}</td><td className="num">{fmtPKR(p.net)}</td><td className="num">{fmtPKR(p.savingsNet)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </>
    );
  }

  function DataView() {
    return (
      <>
        <div className="grid-2b">
          <div className="panel">
            <h3>Automatic &amp; Manual Backup</h3>
            <div className="panel-sub">Every transaction is stored permanently in the cloud database (Supabase Postgres). A backup here saves a full snapshot to the database and a file copy in cloud storage. A scheduled daily backup also runs automatically.</div>
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
              <button className="btn btn-primary" onClick={createBackupNow} disabled={busyAction === "backup"}>
                {busyAction === "backup" ? <span className="spinner" /> : <DatabaseBackup size={16} />} Create backup now
              </button>
              <a className="btn" href="/api/export" download><Download size={16} /> Download full backup (JSON)</a>
              <button className="btn" onClick={() => exportExcel("all")} disabled={busyAction === "excel"}>
                <Download size={16} /> Export all (Excel)
              </button>
            </div>
            <h3 style={{ fontSize: 14, marginTop: 22 }}>Backup history</h3>
            {backups.length === 0 ? (
              <p style={{ color: "#64756d", fontSize: 13.5 }}>No backups yet. Create your first backup above — daily scheduled backups will also appear here.</p>
            ) : (
              <table className="data">
                <thead><tr><th>Created</th><th>Type</th><th>File</th></tr></thead>
                <tbody>
                  {backups.map((b: any) => (
                    <tr key={b.id}>
                      <td>{new Date(b.created_at).toLocaleString("en-GB")}</td>
                      <td><span className="pill pill-savings">{b.kind === "auto" ? "Scheduled" : "Manual"}</span></td>
                      <td style={{ fontSize: 12 }}>{b.storage_path || "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          <div className="panel">
            <h3>Restore from Backup</h3>
            <div className="panel-sub">Upload a previously downloaded CashFlow JSON backup. “Merge” adds its transactions to your current data. “Replace” removes current transactions first and restores only the backup — use it carefully.</div>
            <input ref={fileRef} type="file" accept=".json,application/json" style={{ display: "none" }}
              onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = "";
                if (!f) return;
                const replace = window.confirm(
                  "Restore mode:\n\nOK = Replace all current transactions with the backup.\nCancel = Merge the backup into current data (safer)."
                );
                importFile(f, replace ? "replace" : "merge");
              }}
            />
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
              <button className="btn" onClick={() => fileRef.current?.click()} disabled={busyAction === "import"}>
                {busyAction === "import" ? <span className="spinner dark" /> : <Upload size={16} />} Choose backup file…
              </button>
              <button className="btn" onClick={loadSample} disabled={busyAction === "sample"}>
                {busyAction === "sample" ? <span className="spinner dark" /> : <Sparkles size={16} />} Load sample data
              </button>
              <button className="btn" onClick={() => { reload(); loadBackups(); }}><RefreshCw size={16} /> Refresh data</button>
            </div>
            <div style={{ marginTop: 20, fontSize: 13.5, color: "#475569", lineHeight: 1.65 }}>
              <strong style={{ color: "#0e241f" }}>Excel export includes:</strong> a Summary sheet, separate Income, Expenses and Savings sheets, plus Monthly Summary and Yearly Summary sheets.
              <br /><br />
              <strong style={{ color: "#0e241f" }}>Data safety:</strong> records are saved in the database on every change, survive page refreshes and redeployments, and are never stored only in the browser.
            </div>
          </div>
        </div>
      </>
    );
  }

  const titles: Record<View, [string, string]> = {
    dashboard: ["Dashboard", "Your complete financial position at a glance"],
    income: ["Income", "Earnings by source — freelancing, salary, part-time and other income"],
    expenses: ["Expenses", "Spending breakdowns by day, month and year"],
    savings: ["Savings", "Deposits, withdrawals and savings growth"],
    reports: ["Financial Reports", "Monthly and annual reports with full breakdowns"],
    assistant: ["AI Assistant", "Record transactions by chatting in English, Urdu or Roman Urdu"],
    data: ["Backup & Data", "Cloud backups, Excel export and restore"],
  };

  return (
    <div className="layout">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark">Rs</div>
          <div>
            <div className="brand-name">CashFlow</div>
            <div className="brand-sub">Personal Finance</div>
          </div>
        </div>
        {NAV.map((n) => {
          const Icon = n.icon;
          return (
            <button key={n.id} className={`nav-item ${view === n.id ? "active" : ""}`} onClick={() => setView(n.id)}>
              <Icon size={18} /> {n.label}
              {n.id === "assistant" && <span style={{ marginLeft: "auto", fontSize: 10, background: "#facc15", color: "#0b3b36", fontWeight: 800, padding: "2px 7px", borderRadius: 99 }}>AI</span>}
            </button>
          );
        })}
        <div className="sidebar-foot">
          <button className="side-btn" onClick={createBackupNow} disabled={busyAction === "backup"}>
            {busyAction === "backup" ? <span className="spinner" /> : <DatabaseBackup size={16} />} Backup now
          </button>
          <div className="side-note">
            {dbConfigured === false
              ? "Database connection needs attention — see the notice on the right."
              : "Saved securely in your cloud database. Daily automatic backups enabled."}
            <br />{aiMode === "openai" ? "AI provider: OpenAI (server-side)." : "Assistant: built-in multilingual engine."}
          </div>
        </div>
      </aside>

      <main className="main">
        <div className="page-head">
          <div>
            <h1 className="page-title">{titles[view][0]}</h1>
            <div className="page-sub">{titles[view][1]}</div>
          </div>
          <div className="head-actions">
            <button className="btn" onClick={() => exportExcel("all")} disabled={busyAction === "excel" || txs.length === 0}>
              <Download size={16} /> Excel
            </button>
            <button className="btn btn-primary" onClick={() => openAdd()}><Plus size={16} /> Add Transaction</button>
          </div>
        </div>

        {dbConfigured === false && error && (
          <div className="banner banner-error">
            <span><strong>Database not connected.</strong> {error} Set <code>SUPABASE_URL</code> and <code>SUPABASE_SERVICE_ROLE_KEY</code> in the server environment, then refresh. Your configuration is documented in <code>.env.example</code>.</span>
          </div>
        )}
        {toast && <div className="banner banner-info"><span>{toast}</span></div>}

        {loading ? (
          <div className="loading-center">
            <span className="spinner dark" style={{ width: 28, height: 28 }} />
            <div>Loading your financial data…</div>
          </div>
        ) : view === "assistant" ? (
          <ChatPanel aiMode={aiMode} onSaved={reload} />
        ) : view === "dashboard" ? <DashboardView />
        : view === "income" ? <IncomeView />
        : view === "expenses" ? <ExpensesView />
        : view === "savings" ? <SavingsView />
        : view === "reports" ? <ReportsView />
        : <DataView />}
      </main>

      <nav className="mobile-nav" aria-label="Main navigation">
        <div className="mn-inner">
          {NAV.slice(0, 6).map((n) => {
            const Icon = n.icon;
            return (
              <button key={n.id} className={`mn-item ${view === n.id ? "active" : ""}`} onClick={() => setView(n.id)}>
                <Icon size={20} /> {n.label.replace("AI ", "")}
              </button>
            );
          })}
        </div>
      </nav>

      {modal.open && (
        <TxModal
          initial={modal.tx}
          initialKind={modal.kind}
          existingCategories={existingExpenseCategories}
          onClose={() => setModal({ open: false, tx: null })}
          onSave={saveTx}
          saving={saving}
        />
      )}
    </div>
  );
}
