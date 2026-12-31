import type { Transaction, TxDraft, TxKind } from "../types";
import { parseTransaction, type ParseResult } from "../parser";
import { computeTotals, currentMonthKey, filterByMonth, fmtPKR } from "../finance";

export const aiConfigured = () => Boolean(process.env.OPENAI_API_KEY);

/**
 * Ask a configured LLM (OpenAI-compatible endpoint) to structure the message.
 * Returns null on any failure so the caller can fall back to the built-in
 * multilingual parser. The LLM result is always cross-checked: the amount
 * must actually appear in the user's text.
 */
async function llmParse(message: string, todayISO: string): Promise<TxDraft | null> {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) return null;
  const base = (process.env.OPENAI_BASE_URL || "https://api.openai.com/v1").replace(/\/$/, "");
  const model = process.env.OPENAI_MODEL || "gpt-4o-mini";

  const system = `You convert a personal finance message into ONE structured transaction.
The user may write in English, Urdu script, or Roman Urdu. Today is ${todayISO}.
Respond with ONLY a JSON object:
{"kind":"income"|"expense"|"savings_deposit"|"savings_withdrawal"|null,
 "category":string, "amount":number|null, "currency":"PKR"|"USD",
 "txn_date":"YYYY-MM-DD", "description":string}
Rules:
- Income categories: Freelancing, Salary, Part-Time Job, Other Income.
- Expense categories: Fuel, Household Expenses, Miscellaneous, Other Expenses (a clear custom category is allowed).
- Savings transfers are savings_deposit / savings_withdrawal with category "Savings" — never income or expense.
- Petrol/diesel/fuel => Fuel. Household / ration / home expenses => Household Expenses.
- If the amount is not stated, amount must be null. Never invent amounts or dates; default the date to today only when no date is implied.
- Use ISO date. Relative dates like "kal" (yesterday) or "aaj" (today) must be resolved.`;

  try {
    const res = await fetch(`${base}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        temperature: 0,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: system },
          { role: "user", content: message },
        ],
      }),
    });
    if (!res.ok) return null;
    const json: any = await res.json();
    const content = json?.choices?.[0]?.message?.content;
    if (!content) return null;
    const parsed = JSON.parse(content);
    const kinds: TxKind[] = ["income", "expense", "savings_deposit", "savings_withdrawal"];
    if (!kinds.includes(parsed.kind)) return null;
    const amount = Number(parsed.amount);
    if (!isFinite(amount) || amount <= 0) return null;
    // Cross-check: amount (or its digit form) must appear in the raw text.
    const digits = String(Math.round(amount)).replace(/,/g, "");
    const flat = message.replace(/[^\d]/g, "");
    const flatNoCommas = message.replace(/,/g, "");
    if (!flat.includes(digits) && !flatNoCommas.includes(String(Math.round(amount)))) {
      // Allow lakh/hazaar style only if the local parser agrees on the value.
      const local = parseTransaction(message);
      if (local.draft.amount !== amount) return null;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(parsed.txn_date ?? ""))) return null;
    return {
      kind: parsed.kind,
      category: String(parsed.category || "Other Expenses").slice(0, 80),
      amount,
      currency: parsed.currency === "USD" ? "USD" : "PKR",
      txn_date: parsed.txn_date,
      description: String(parsed.description || message).slice(0, 500),
    };
  } catch {
    return null;
  }
}

/** Detect finance questions asked conversationally, e.g. "iss month kitna kharcha hua?" */
export function detectQuery(message: string): { topic: string } | null {
  const t = message.toLowerCase();
  const isQuestion =
    /\b(how much|kitna|kitne|kitni|kya|what|balance|total)\b/.test(t) || t.trim().endsWith("?");
  if (!isQuestion) return null;
  if (/\b(savings?\s+balance|total savings|bachat|savings mein kitn)/.test(t))
    return { topic: "savings" };
  if (/\b(balance|bacha hua|remaining)\b/.test(t)) return { topic: "balance" };
  if (/\b(kharcha|kharch|expense|spent|lagaya)\b/.test(t)) return { topic: "expenses" };
  if (/\b(income|earning|aamdani|salary|kamaya|received)\b/.test(t)) return { topic: "income" };
  return null;
}

export function answerQuery(topic: string, txs: Transaction[]): string {
  const thisMonth = currentMonthKey();
  const scoped = (list: Transaction[]) =>
    /\b(this month|iss mahine|is mahine|thismonth)\b/i.test("") ? list : list;
  void scoped;
  const totals = computeTotals(txs);
  const monthTxs = filterByMonth(txs, thisMonth);
  const m = computeTotals(monthTxs);
  switch (topic) {
    case "savings":
      return `Your total savings are ${fmtPKR(totals.totalSavings)} (deposits ${fmtPKR(totals.savingsDeposits)} minus withdrawals ${fmtPKR(totals.savingsWithdrawals)}).`;
    case "balance":
      return `Your current available balance is ${fmtPKR(totals.currentBalance)}. Total income ${fmtPKR(totals.totalIncome)}, total expenses ${fmtPKR(totals.totalExpenses)}, savings ${fmtPKR(totals.totalSavings)}.`;
    case "expenses":
      return `This month you have spent ${fmtPKR(m.totalExpenses)}. All-time expenses are ${fmtPKR(totals.totalExpenses)}.`;
    case "income":
      return `This month's income is ${fmtPKR(m.totalIncome)}. All-time income is ${fmtPKR(totals.totalIncome)}.`;
    default:
      return "Here is your current position";
  }
}

export interface InterpretResult {
  draft: TxDraft | null;
  confidence: number;
  needsConfirm: boolean;
  needsClarification: boolean;
  missing: string[];
  notes: string[];
  provider: string;
  local: ParseResult;
}

export async function interpretMessage(
  message: string,
  todayISO: string
): Promise<InterpretResult> {
  const local = parseTransaction(message);
  const llm = await llmParse(message, todayISO);
  if (llm) {
    const base = parseTransaction(message);
    const confidence = Math.min(0.97, Math.max(base.confidence, 0.9));
    return {
      draft: llm,
      confidence,
      needsConfirm: confidence < 0.9,
      needsClarification: false,
      missing: [],
      notes: base.notes,
      provider: "openai",
      local: base,
    };
  }
  return {
    draft: local.draft,
    confidence: local.confidence,
    needsConfirm: local.needsConfirm,
    needsClarification: local.needsClarification,
    missing: local.missing,
    notes: local.notes,
    provider: "builtin",
    local,
  };
}

export function kindLabel(kind: TxKind | null): string {
  switch (kind) {
    case "income":
      return "Income";
    case "expense":
      return "Expense";
    case "savings_deposit":
      return "Savings deposit";
    case "savings_withdrawal":
      return "Savings withdrawal";
    default:
      return "Transaction";
  }
}

export function describeDraft(d: TxDraft): string {
  const amt =
    d.currency === "USD"
      ? "$" + Number(d.amount ?? 0).toLocaleString("en-US")
      : fmtPKR(Number(d.amount ?? 0));
  return `${kindLabel(d.kind)} of ${amt} under ${d.category} dated ${d.txn_date}.`;
}
