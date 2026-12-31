"use client";

import { useEffect, useRef, useState } from "react";
import { Send, Check, X, Bot } from "lucide-react";
import type { ChatResponse, Transaction, TxDraft } from "@/lib/types";
import { fmtMoney, fullDate } from "@/lib/finance";

export interface ChatMsg {
  id: number;
  from: "me" | "them";
  text: string;
  time: string;
  draft?: TxDraft | null;
  draftState?: "pending" | "confirmed" | "cancelled";
  saved?: Transaction | null;
}

const SUGGESTIONS = [
  "Aaj 2000 ka petrol dalwaya",
  "Today I received 50,000 salary",
  "Freelancing se ek client ko 35,000 receive huay",
  "5000 ghar ke kharchay mein lagay",
  "Part-time job se 15000 mile",
  "3000 savings mein transfer kiye",
  "Kal bijli ka bill 8000 pay kiya",
  "Iss month kitna kharcha hua?",
];

const kindText: Record<string, string> = {
  income: "Income",
  expense: "Expense",
  savings_deposit: "Savings deposit",
  savings_withdrawal: "Savings withdrawal",
};

function nowTime() {
  return new Date().toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
}

export function ChatPanel({
  onSaved,
  aiMode,
}: {
  onSaved: () => Promise<void>;
  aiMode: string;
}) {
  const [messages, setMessages] = useState<ChatMsg[]>([
    {
      id: 0,
      from: "them",
      text: "Assalam-o-Alaikum. I am your CashFlow assistant.\n\nType any transaction in English, Urdu, or Roman Urdu and I will record it for you — for example:\n\"Aaj 2000 ka petrol dalwaya\" or \"Today I received 50,000 salary\".\n\nYou can also ask me things like \"Iss month kitna kharcha hua?\"",
      time: nowTime(),
    },
  ]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const idRef = useRef(1);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages, busy]);

  async function send(textRaw: string) {
    const text = textRaw.trim();
    if (!text || busy) return;
    setInput("");
    const myId = idRef.current++;
    setMessages((m) => [...m, { id: myId, from: "me", text, time: nowTime() }]);
    setBusy(true);
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: text }),
      });
      const data = (await res.json()) as ChatResponse & { error?: string };
      if (!res.ok) throw new Error(data.error || "The assistant could not process that message.");
      const replyId = idRef.current++;
      setMessages((m) => [
        ...m,
        {
          id: replyId,
          from: "them",
          text: data.reply,
          time: nowTime(),
          draft: data.needsConfirm ? data.draft : null,
          draftState: data.needsConfirm ? "pending" : undefined,
          saved: data.savedTransaction ?? null,
        },
      ]);
      if (data.savedTransaction) await onSaved();
    } catch (e) {
      const replyId = idRef.current++;
      setMessages((m) => [
        ...m,
        {
          id: replyId,
          from: "them",
          text: e instanceof Error ? e.message : "Something went wrong. Please try again.",
          time: nowTime(),
        },
      ]);
    } finally {
      setBusy(false);
    }
  }

  async function confirmDraft(msgId: number) {
    const msg = messages.find((m) => m.id === msgId);
    if (!msg?.draft) return;
    setBusy(true);
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: msg.draft.description || "Confirmed", confirmDraft: msg.draft }),
      });
      const data = (await res.json()) as ChatResponse & { error?: string };
      if (!res.ok) throw new Error(data.error || "Could not save the transaction.");
      setMessages((m) =>
        m.map((x) =>
          x.id === msgId ? { ...x, draftState: "confirmed" as const, text: "Confirmed — saving now." } : x
        )
      );
      const replyId = idRef.current++;
      setMessages((m) => [
        ...m,
        { id: replyId, from: "them", text: data.reply, time: nowTime(), saved: data.savedTransaction ?? null },
      ]);
      await onSaved();
    } catch (e) {
      const replyId = idRef.current++;
      setMessages((m) => [
        ...m,
        { id: replyId, from: "them", text: e instanceof Error ? e.message : "Could not save. Please try again.", time: nowTime() },
      ]);
    } finally {
      setBusy(false);
    }
  }

  function cancelDraft(msgId: number) {
    setMessages((m) =>
      m.map((x) => (x.id === msgId ? { ...x, draftState: "cancelled" as const } : x))
    );
    const replyId = idRef.current++;
    setMessages((m) => [
      ...m,
      { id: replyId, from: "them", text: "Cancelled. Nothing was saved. Type the transaction again with more detail whenever you are ready.", time: nowTime() },
    ]);
  }

  return (
    <div className="chat-shell">
      <div className="chat-head">
        <div className="chat-avatar"><Bot size={22} /></div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div className="chat-head-name">CashFlow Assistant</div>
          <div className="chat-head-status">
            {aiMode === "openai" ? "AI assistant · online" : "Smart assistant · online"} — English · Urdu · Roman Urdu
          </div>
        </div>
      </div>

      <div className="chat-body" ref={scrollRef}>
        <div className="chat-day">Today</div>
        {messages.map((msg) => (
          <div key={msg.id} className={`bubble-row ${msg.from}`}>
            <div className={`bubble ${msg.from}`}>
              {msg.text}
              {msg.draft && (
                <div className="preview-card">
                  <div className="pc-title">Please confirm this transaction</div>
                  <dl>
                    <dt>Type</dt>
                    <dd>{kindText[msg.draft.kind ?? ""] ?? "Transaction"}</dd>
                    <dt>Amount</dt>
                    <dd>{fmtMoney(Number(msg.draft.amount ?? 0), msg.draft.currency)}</dd>
                    <dt>Category</dt>
                    <dd>{msg.draft.category || "—"}</dd>
                    <dt>Date</dt>
                    <dd>{fullDate(msg.draft.txn_date)}</dd>
                    {msg.draft.description && (
                      <>
                        <dt>Message</dt>
                        <dd>{msg.draft.description}</dd>
                      </>
                    )}
                  </dl>
                  {msg.draftState === "pending" ? (
                    <div className="preview-actions">
                      <button className="btn btn-primary btn-sm" onClick={() => confirmDraft(msg.id)} disabled={busy}>
                        <Check size={15} /> Confirm &amp; save
                      </button>
                      <button className="btn btn-sm" onClick={() => cancelDraft(msg.id)} disabled={busy}>
                        <X size={15} /> Cancel
                      </button>
                    </div>
                  ) : (
                    <div style={{ fontSize: 12.5, color: msg.draftState === "confirmed" ? "#047857" : "#b91c1c", fontWeight: 650 }}>
                      {msg.draftState === "confirmed" ? "Confirmed and saved." : "Cancelled — not saved."}
                    </div>
                  )}
                </div>
              )}
              <div className="bubble-time">{msg.time} {msg.from === "me" ? "✓✓" : ""}</div>
            </div>
          </div>
        ))}
        {busy && (
          <div className="bubble-row">
            <div className="bubble them">
              <span className="typing"><i /><i /><i /></span>
            </div>
          </div>
        )}
      </div>

      <div className="chips">
        {SUGGESTIONS.map((s) => (
          <button key={s} className="chip" onClick={() => send(s)} disabled={busy}>
            {s}
          </button>
        ))}
      </div>

      <form
        className="chat-input-bar"
        onSubmit={(e) => {
          e.preventDefault();
          send(input);
        }}
      >
        <textarea
          className="chat-input"
          rows={1}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              send(input);
            }
          }}
          placeholder="Type a transaction… e.g. Aaj 2000 ka petrol dalwaya"
          aria-label="Chat message"
        />
        <button className="chat-send" type="submit" disabled={busy || !input.trim()} aria-label="Send message">
          <Send size={19} />
        </button>
      </form>
    </div>
  );
}
