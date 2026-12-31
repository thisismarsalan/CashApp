import { NextResponse } from "next/server";
import { supabaseConfigured, listTransactions } from "@/lib/server/db";
import { aiConfigured } from "@/lib/server/ai";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const db = supabaseConfigured();
  let dbOk = false;
  let count: number | null = null;
  if (db) {
    try {
      count = (await listTransactions()).length;
      dbOk = true;
    } catch {
      dbOk = false;
    }
  }
  return NextResponse.json({
    ok: true,
    app: "CashFlow",
    databaseConfigured: db,
    databaseReachable: dbOk,
    transactionCount: count,
    aiProvider: aiConfigured() ? "openai" : "builtin",
    aiConfigured: aiConfigured(),
    time: new Date().toISOString(),
  });
}
