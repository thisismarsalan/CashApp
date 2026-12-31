import { NextResponse } from "next/server";
import { listTransactions } from "@/lib/server/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const transactions = await listTransactions();
    const payload = {
      app: "CashFlow",
      version: 1,
      exported_at: new Date().toISOString(),
      transactions,
    };
    const stamp = new Date().toISOString().slice(0, 10);
    return new NextResponse(JSON.stringify(payload, null, 2), {
      headers: {
        "Content-Type": "application/json",
        "Content-Disposition": `attachment; filename="cashflow-backup-${stamp}.json"`,
      },
    });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Export failed." },
      { status: 503 }
    );
  }
}
