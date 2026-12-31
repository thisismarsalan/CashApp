import { NextRequest, NextResponse } from "next/server";
import {
  validateTxInput,
  insertTransactions,
  clearTransactions,
  type TxInput,
} from "@/lib/server/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Restore from a CashFlow JSON backup.
 * Body: { transactions: [...], mode: "merge" | "replace" }
 * "replace" deletes existing CashFlow transactions first — the client
 * always asks the user to confirm before sending mode=replace.
 */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => null);
    const list = Array.isArray(body?.transactions)
      ? body.transactions
      : Array.isArray(body)
        ? body
        : null;
    if (!list) {
      return NextResponse.json(
        { error: "Expected a JSON backup containing a transactions array." },
        { status: 400 }
      );
    }
    const mode = body?.mode === "replace" ? "replace" : "merge";
    const inputs: TxInput[] = [];
    let skipped = 0;
    for (const item of list) {
      const v = validateTxInput({
        kind: item.kind,
        category: item.category,
        amount: item.amount,
        currency: item.currency ?? "PKR",
        txn_date: item.txn_date ?? item.date,
        description: item.description ?? "",
        source: "restore",
        raw_message: item.raw_message ?? "",
      });
      if (!v.ok) {
        skipped++;
        continue;
      }
      inputs.push(v.value!);
    }
    if (inputs.length === 0) {
      return NextResponse.json({ error: "No valid transactions found in this file." }, { status: 400 });
    }
    if (mode === "replace") await clearTransactions();
    // Insert in chunks to keep requests reasonable.
    let imported = 0;
    for (let i = 0; i < inputs.length; i += 200) {
      const chunk = inputs.slice(i, i + 200);
      const saved = await insertTransactions(chunk);
      imported += saved.length;
    }
    return NextResponse.json({ imported, skipped, mode });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Restore failed." },
      { status: 503 }
    );
  }
}
