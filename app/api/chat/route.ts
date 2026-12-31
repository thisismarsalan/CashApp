import { NextRequest, NextResponse } from "next/server";
import { interpretMessage, detectQuery, answerQuery, describeDraft, aiConfigured } from "@/lib/server/ai";
import { insertTransaction, listTransactions } from "@/lib/server/db";
import { todayKey } from "@/lib/finance";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => null);
    const message = String(body?.message ?? "").trim();
    const confirmDraft = body?.confirmDraft ?? null;

    if (!message && !confirmDraft) {
      return NextResponse.json(
        { error: "Please type a message describing the transaction." },
        { status: 400 }
      );
    }

    // --- User confirmed a previewed draft: save it exactly as shown. ---
    if (confirmDraft) {
      const d = confirmDraft;
      if (!["income", "expense", "savings_deposit", "savings_withdrawal"].includes(d.kind)) {
        return NextResponse.json({ error: "Invalid transaction type in draft." }, { status: 400 });
      }
      const saved = await insertTransaction({
        kind: d.kind,
        category: String(d.category || "Other Expenses").slice(0, 80),
        amount: Number(d.amount),
        currency: String(d.currency || "PKR").slice(0, 8),
        txn_date: String(d.txn_date),
        description: String(d.description || "").slice(0, 500),
        source: body?.source === "ai" ? "ai_chat" : "chat_confirm",
        raw_message: message.slice(0, 1000),
      });
      return NextResponse.json({
        reply: `Saved. ${describeDraft(d)} Your dashboard and reports have been updated.`,
        draft: d,
        savedTransaction: saved,
        needsConfirm: false,
        needsClarification: false,
        missing: [],
        confidence: 1,
        provider: aiConfigured() ? "openai" : "builtin",
      });
    }

    // --- Conversational balance/expense questions ---
    const query = detectQuery(message);
    if (query) {
      const txs = await listTransactions();
      return NextResponse.json({
        reply: answerQuery(query.topic, txs),
        draft: null,
        savedTransaction: null,
        needsConfirm: false,
        needsClarification: false,
        missing: [],
        confidence: 1,
        provider: aiConfigured() ? "openai" : "builtin+query",
      });
    }

    // --- Interpret and (when confident) save immediately ---
    const today = todayKey();
    const result = await interpretMessage(message, today);
    const { draft } = result;

    if (result.needsClarification || !draft || draft.amount === null || !draft.kind) {
      const asks: string[] = [];
      if (result.missing.includes("amount")) asks.push("What is the amount?");
      if (result.missing.some((m) => m.includes("type")))
        asks.push("Is this income, an expense, or a savings transfer?");
      const reply =
        asks.length > 0
          ? `I understood part of that, but I need one detail: ${asks.join(" ")} For example: "Aaj 2000 ka petrol dalwaya."`
          : "Could you please repeat that with the amount? For example: \"Today I received 50,000 salary.\"";
      return NextResponse.json({
        reply,
        draft,
        savedTransaction: null,
        needsConfirm: false,
        needsClarification: true,
        missing: result.missing,
        confidence: result.confidence,
        provider: result.provider,
      });
    }

    if (result.needsConfirm) {
      return NextResponse.json({
        reply: `Before I save this, please confirm the details below.${result.notes.length ? " " + result.notes.join(" ") : ""}`,
        draft,
        savedTransaction: null,
        needsConfirm: true,
        needsClarification: false,
        missing: [],
        confidence: result.confidence,
        provider: result.provider,
      });
    }

    const saved = await insertTransaction({
      kind: draft.kind,
      category: draft.category,
      amount: draft.amount,
      currency: draft.currency,
      txn_date: draft.txn_date,
      description: draft.description || message,
      source: "ai_chat",
      raw_message: message,
    });

    return NextResponse.json({
      reply: `Saved successfully. ${describeDraft(draft)} Dashboard updated.`,
      draft,
      savedTransaction: saved,
      needsConfirm: false,
      needsClarification: false,
      missing: [],
      confidence: result.confidence,
      provider: result.provider,
    });
  } catch (e) {
    const message = e instanceof Error ? e.message : "Unexpected server error.";
    return NextResponse.json({ error: message }, { status: 503 });
  }
}
