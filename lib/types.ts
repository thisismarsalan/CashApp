export type TxKind = "income" | "expense" | "savings_deposit" | "savings_withdrawal";

export interface Transaction {
  id: string;
  kind: TxKind;
  category: string;
  amount: number;
  currency: string;
  txn_date: string; // YYYY-MM-DD
  description: string;
  source: string;
  raw_message?: string;
  created_at?: string;
  updated_at?: string;
}

export interface TxDraft {
  kind: TxKind | null;
  category: string;
  amount: number | null;
  currency: string;
  txn_date: string; // YYYY-MM-DD
  description: string;
}

export interface ChatResponse {
  reply: string;
  draft: TxDraft | null;
  savedTransaction: Transaction | null;
  needsConfirm: boolean;
  needsClarification: boolean;
  missing: string[];
  confidence: number; // 0..1
  provider: string; // 'openai' | 'builtin' | 'builtin+query' ...
}

export const INCOME_CATEGORIES = [
  "Freelancing",
  "Salary",
  "Part-Time Job",
  "Other Income",
] as const;

export const EXPENSE_CATEGORIES = [
  "Fuel",
  "Household Expenses",
  "Miscellaneous",
  "Other Expenses",
] as const;

export const SAVINGS_CATEGORY = "Savings";
