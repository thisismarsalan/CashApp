"use client";

import { useMemo, useState } from "react";
import { X } from "lucide-react";
import type { Transaction, TxKind } from "@/lib/types";
import { EXPENSE_CATEGORIES, INCOME_CATEGORIES } from "@/lib/types";
import { todayKey } from "@/lib/finance";

export interface TxFormValue {
  kind: TxKind;
  category: string;
  amount: number;
  currency: string;
  txn_date: string;
  description: string;
}

export function TxModal({
  initial,
  initialKind,
  existingCategories,
  onClose,
  onSave,
  saving,
}: {
  initial?: Transaction | null;
  initialKind?: TxKind;
  existingCategories: string[];
  onClose: () => void;
  onSave: (v: TxFormValue) => Promise<void> | void;
  saving: boolean;
}) {
  const [kind, setKind] = useState<TxKind>(initial?.kind ?? initialKind ?? "expense");
  const [category, setCategory] = useState(initial?.category ?? "Fuel");
  const [customCategory, setCustomCategory] = useState("");
  const [useCustom, setUseCustom] = useState(false);
  const [amount, setAmount] = useState(initial ? String(initial.amount) : "");
  const [currency, setCurrency] = useState(initial?.currency ?? "PKR");
  const [date, setDate] = useState(initial?.txn_date ?? todayKey());
  const [description, setDescription] = useState(initial?.description ?? "");

  const categories = useMemo(() => {
    if (kind === "income") return [...INCOME_CATEGORIES] as string[];
    if (kind === "expense") {
      const extra = existingCategories.filter(
        (c) => !(EXPENSE_CATEGORIES as readonly string[]).includes(c)
      );
      return [...EXPENSE_CATEGORIES, ...extra];
    }
    return ["Savings"];
  }, [kind, existingCategories]);

  const finalCategory =
    kind === "savings_deposit" || kind === "savings_withdrawal"
      ? "Savings"
      : useCustom
        ? customCategory.trim()
        : category;

  const kindLabels: [TxKind, string][] = [
    ["income", "Income"],
    ["expense", "Expense"],
    ["savings_deposit", "Add to Savings"],
    ["savings_withdrawal", "Withdraw Savings"],
  ];

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Transaction form">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
          <div>
            <h3>{initial ? "Edit Transaction" : "Add Transaction"}</h3>
            <div className="sub">All amounts are recorded in the selected currency. PKR is the default.</div>
          </div>
          <button className="icon-btn" onClick={onClose} aria-label="Close">
            <X size={16} />
          </button>
        </div>

        <div className="form-grid">
          <label className="field full">
            Transaction type
            <select
              value={kind}
              onChange={(e) => {
                const k = e.target.value as TxKind;
                setKind(k);
                if (k === "income") setCategory("Salary");
                else if (k === "expense") setCategory("Fuel");
                else setCategory("Savings");
              }}
            >
              {kindLabels.map(([v, l]) => (
                <option key={v} value={v}>{l}</option>
              ))}
            </select>
          </label>

          {(kind === "income" || kind === "expense") && (
            <label className="field full">
              Category
              <select
                value={useCustom ? "__custom__" : category}
                onChange={(e) => {
                  if (e.target.value === "__custom__") setUseCustom(true);
                  else {
                    setUseCustom(false);
                    setCategory(e.target.value);
                  }
                }}
              >
                {categories.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
                {kind === "expense" && <option value="__custom__">Custom category…</option>}
              </select>
            </label>
          )}

          {useCustom && kind === "expense" && (
            <label className="field full">
              Custom expense category
              <input
                value={customCategory}
                onChange={(e) => setCustomCategory(e.target.value)}
                placeholder="e.g. Health, Education, Transport"
              />
            </label>
          )}

          <label className="field">
            Amount
            <input
              type="number"
              min="0"
              step="0.01"
              inputMode="decimal"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="0.00"
            />
          </label>
          <label className="field">
            Currency
            <select value={currency} onChange={(e) => setCurrency(e.target.value)}>
              <option value="PKR">PKR (Rs.)</option>
              <option value="USD">USD ($)</option>
            </select>
          </label>

          <label className="field">
            Date
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </label>
          <label className="field">
            Description (optional)
            <input
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="e.g. Monthly salary, fuel for bike"
            />
          </label>
        </div>

        <div className="form-actions">
          <button className="btn" onClick={onClose} disabled={saving}>Cancel</button>
          <button
            className="btn btn-primary"
            disabled={saving || !amount || Number(amount) <= 0 || !finalCategory || !date}
            onClick={() =>
              onSave({
                kind,
                category: finalCategory,
                amount: Number(amount),
                currency,
                txn_date: date,
                description: description.trim(),
              })
            }
          >
            {saving ? <span className="spinner" /> : null}
            {initial ? "Save changes" : "Add transaction"}
          </button>
        </div>
      </div>
    </div>
  );
}
