import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Transaction } from "../types";

let cached: SupabaseClient | null = null;

export function supabaseConfigured() {
  return Boolean(
    process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY
  );
}

export function getSupabase(): SupabaseClient {
  if (!supabaseConfigured()) {
    throw new Error(
      "Database is not configured. Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY on the server."
    );
  }
  if (!cached) {
    cached = createClient(
      process.env.SUPABASE_URL as string,
      process.env.SUPABASE_SERVICE_ROLE_KEY as string,
      { auth: { persistSession: false, autoRefreshToken: false } }
    );
  }
  return cached;
}

export const TX_TABLE = "cashflow_transactions";
export const BACKUP_TABLE = "cashflow_backups";
export const BACKUP_BUCKET = "cashflow-backups";

export async function listTransactions(): Promise<Transaction[]> {
  const sb = getSupabase();
  const { data, error } = await sb
    .from(TX_TABLE)
    .select("*")
    .order("txn_date", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(5000);
  if (error) throw new Error(error.message);
  return (data ?? []) as Transaction[];
}

export interface TxInput {
  kind: Transaction["kind"];
  category: string;
  amount: number;
  currency?: string;
  txn_date: string;
  description?: string;
  source?: string;
  raw_message?: string;
}

export function validateTxInput(body: any): { ok: boolean; error?: string; value?: TxInput } {
  if (!body || typeof body !== "object") return { ok: false, error: "Request body must be a JSON object." };
  const kinds = ["income", "expense", "savings_deposit", "savings_withdrawal"];
  if (!kinds.includes(body.kind)) return { ok: false, error: "Invalid transaction type." };
  const amount = Number(body.amount);
  if (!isFinite(amount) || amount <= 0) return { ok: false, error: "Amount must be greater than zero." };
  const category = String(body.category ?? "").trim();
  if (!category) return { ok: false, error: "Category is required." };
  const txn_date = String(body.txn_date ?? "").trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(txn_date)) return { ok: false, error: "Date must use YYYY-MM-DD format." };
  const currency = String(body.currency ?? "PKR").trim().toUpperCase() || "PKR";
  return {
    ok: true,
    value: {
      kind: body.kind,
      category: category.slice(0, 80),
      amount: Math.round(amount * 100) / 100,
      currency: currency.slice(0, 8),
      txn_date,
      description: String(body.description ?? "").slice(0, 500),
      source: String(body.source ?? "manual").slice(0, 40),
      raw_message: String(body.raw_message ?? "").slice(0, 1000),
    },
  };
}

export async function insertTransaction(input: TxInput): Promise<Transaction> {
  const sb = getSupabase();
  const { data, error } = await sb.from(TX_TABLE).insert(input).select("*").single();
  if (error) throw new Error(error.message);
  return data as Transaction;
}

export async function insertTransactions(inputs: TxInput[]): Promise<Transaction[]> {
  const sb = getSupabase();
  const { data, error } = await sb.from(TX_TABLE).insert(inputs).select("*");
  if (error) throw new Error(error.message);
  return (data ?? []) as Transaction[];
}

export async function updateTransaction(id: string, input: TxInput): Promise<Transaction> {
  const sb = getSupabase();
  const { data, error } = await sb
    .from(TX_TABLE)
    .update({ ...input, updated_at: new Date().toISOString() })
    .eq("id", id)
    .select("*")
    .single();
  if (error) throw new Error(error.message);
  return data as Transaction;
}

export async function deleteTransaction(id: string): Promise<void> {
  const sb = getSupabase();
  const { error } = await sb.from(TX_TABLE).delete().eq("id", id);
  if (error) throw new Error(error.message);
}

export async function clearTransactions(): Promise<void> {
  const sb = getSupabase();
  const { error } = await sb.from(TX_TABLE).delete().neq("created_at", "1970-01-01T00:00:00Z");
  if (error) throw new Error(error.message);
}

export interface BackupRecord {
  id: string;
  kind: string;
  note: string;
  storage_path: string;
  created_at: string;
  payload?: unknown;
}

export async function createBackup(kind: string, note = ""): Promise<BackupRecord> {
  const sb = getSupabase();
  const transactions = await listTransactions();
  const payload = {
    app: "CashFlow",
    version: 1,
    exported_at: new Date().toISOString(),
    transactions,
  };
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const storage_path = `backup-${stamp}.json`;

  // 1) Durable snapshot row in the database (primary backup copy).
  const { data, error } = await sb
    .from(BACKUP_TABLE)
    .insert({ kind, note, payload, storage_path })
    .select("id,kind,note,storage_path,created_at")
    .single();
  if (error) throw new Error(error.message);

  // 2) File copy in Supabase Storage bucket (secondary copy). Non-fatal if
  //    the bucket is unavailable — the database snapshot is already saved.
  try {
    await sb.storage
      .from(BACKUP_BUCKET)
      .upload(storage_path, JSON.stringify(payload, null, 2), {
        contentType: "application/json",
        upsert: false,
      });
  } catch {
    /* storage copy is best-effort; DB snapshot above is authoritative */
  }

  return data as BackupRecord;
}

export async function listBackups(): Promise<BackupRecord[]> {
  const sb = getSupabase();
  const { data, error } = await sb
    .from(BACKUP_TABLE)
    .select("id,kind,note,storage_path,created_at")
    .order("created_at", { ascending: false })
    .limit(30);
  if (error) throw new Error(error.message);
  return (data ?? []) as BackupRecord[];
}
