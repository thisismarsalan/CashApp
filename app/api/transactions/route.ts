import { NextRequest, NextResponse } from "next/server";
import {
  listTransactions,
  insertTransaction,
  insertTransactions,
  updateTransaction,
  deleteTransaction,
  validateTxInput,
} from "@/lib/server/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function fail(err: unknown, status = 500) {
  const message = err instanceof Error ? err.message : "Unexpected server error.";
  return NextResponse.json({ error: message }, { status });
}

export async function GET() {
  try {
    const transactions = await listTransactions();
    return NextResponse.json({ transactions });
  } catch (e) {
    return fail(e, 503);
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => null);
    // Bulk insert (used by sample-data loader)
    if (body && Array.isArray(body.bulk)) {
      const inputs = [];
      for (const item of body.bulk) {
        const v = validateTxInput(item);
        if (!v.ok) return NextResponse.json({ error: v.error }, { status: 400 });
        inputs.push(v.value!);
      }
      const saved = await insertTransactions(inputs);
      return NextResponse.json({ transactions: saved }, { status: 201 });
    }
    const v = validateTxInput(body);
    if (!v.ok) return NextResponse.json({ error: v.error }, { status: 400 });
    const saved = await insertTransaction(v.value!);
    return NextResponse.json({ transaction: saved }, { status: 201 });
  } catch (e) {
    return fail(e, 503);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const id = req.nextUrl.searchParams.get("id");
    if (!id) return NextResponse.json({ error: "Missing transaction id." }, { status: 400 });
    const body = await req.json().catch(() => null);
    const v = validateTxInput(body);
    if (!v.ok) return NextResponse.json({ error: v.error }, { status: 400 });
    const saved = await updateTransaction(id, v.value!);
    return NextResponse.json({ transaction: saved });
  } catch (e) {
    return fail(e, 503);
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const id = req.nextUrl.searchParams.get("id");
    if (!id) return NextResponse.json({ error: "Missing transaction id." }, { status: 400 });
    await deleteTransaction(id);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return fail(e, 503);
  }
}
