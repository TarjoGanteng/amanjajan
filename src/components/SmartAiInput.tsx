"use client";

import { useState, type FormEvent } from "react";
import { Loader2, SendHorizontal, Sparkles, X } from "lucide-react";
import { computeFinanceSummary, formatRupiah } from "@/lib/format";
import type { ParsedFinanceItem, ParsedFinanceResponse } from "@/lib/gemini-parser";
import type { Obligation, Transaction, Wallet } from "@/types/finance";

interface SmartAiInputProps {
  transactions: Transaction[];
  obligations: Obligation[];
  wallets: Wallet[];
  targetDays: number;
  referenceDate: Date | null;
  onExecuteItems: (items: ParsedFinanceItem[]) => Promise<{
    nextTransactions: Transaction[];
    nextObligations: Obligation[];
  }>;
}

interface AiReplyCard {
  recordedLines: string[];
  safeToSpend: number;
  currentBalance: number;
  lockedFunds: number;
  dailyAllowance: number;
  isError?: boolean;
  message?: string;
}

const EXAMPLE_PROMPTS = ["beli makan 20 rb", "dapet duit 2 jt", "cek sisa"];

export function SmartAiInput({
  transactions,
  obligations,
  wallets,
  targetDays,
  referenceDate,
  onExecuteItems,
}: SmartAiInputProps) {
  const [text, setText] = useState("");
  const [loading, setLoading] = useState(false);
  const [reply, setReply] = useState<AiReplyCard | null>(null);

  async function submitText(raw: string) {
    const clean = raw.trim();
    if (!clean || loading) return;

    setLoading(true);
    try {
      const res = await fetch("/api/ai/parse", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: clean,
          walletNames: wallets.map((w) => w.name),
        }),
      });

      const data = (await res.json()) as {
        parsed?: ParsedFinanceResponse;
        error?: string;
      };

      if (!res.ok || !data.parsed) {
        throw new Error(data.error || "Gagal memproses kalimat.");
      }

      const parsed = data.parsed;

      if (parsed.intent === "unknown") {
        setReply({
          recordedLines: [],
          safeToSpend: 0,
          currentBalance: 0,
          lockedFunds: 0,
          dailyAllowance: 0,
          isError: true,
          message: parsed.replyHint,
        });
        return;
      }

      if (parsed.intent === "summary") {
        const current = computeFinanceSummary(
          transactions,
          obligations,
          targetDays,
          referenceDate
        );
        setReply({
          recordedLines: ["Ringkasan dompet Anda saat ini:"],
          safeToSpend: current.safeToSpend,
          currentBalance: current.currentBalance,
          lockedFunds: current.lockedFunds,
          dailyAllowance: current.dailyAllowance,
        });
        setText("");
        return;
      }

      const { nextTransactions, nextObligations } = await onExecuteItems(
        parsed.items
      );

      const updatedSummary = computeFinanceSummary(
        nextTransactions,
        nextObligations,
        targetDays,
        referenceDate
      );

      const lines = parsed.items.map((item) => {
        if (item.action === "transfer") {
          const fromLabel = item.walletHint || "Dompet Utama";
          const toLabel = item.toWalletHint || "Dompet Tujuan";
          return `Pindah: ${fromLabel} → ${toLabel} (${formatRupiah(item.amount)})`;
        }
        const walletTag = item.walletHint ? ` [${item.walletHint}]` : "";
        if (item.action === "income") {
          return `Masuk: ${item.title} (+${formatRupiah(item.amount)})${walletTag}`;
        }
        if (item.action === "obligation") {
          return `Dikunci: ${item.title} (${formatRupiah(item.amount)})`;
        }
        return `Jajan: ${item.title} (-${formatRupiah(item.amount)})${walletTag}`;
      });

      setReply({
        recordedLines: lines,
        safeToSpend: updatedSummary.safeToSpend,
        currentBalance: updatedSummary.currentBalance,
        lockedFunds: updatedSummary.lockedFunds,
        dailyAllowance: updatedSummary.dailyAllowance,
      });
      setText("");
    } catch (err) {
      setReply({
        recordedLines: [],
        safeToSpend: 0,
        currentBalance: 0,
        lockedFunds: 0,
        dailyAllowance: 0,
        isError: true,
        message:
          err instanceof Error ? err.message : "Terjadi kesalahan saat memproses.",
      });
    } finally {
      setLoading(false);
    }
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    void submitText(text);
  }

  return (
    <section className="rounded-2xl bg-white p-3.5 shadow-xs ring-1 ring-slate-200/80 space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-800">
          <Sparkles className="h-3.5 w-3.5 text-emerald-600" />
          Catat Cepat AI (Gemini)
        </span>
        <div className="flex items-center gap-1 overflow-x-auto">
          {EXAMPLE_PROMPTS.map((sample) => (
            <button
              key={sample}
              type="button"
              disabled={loading}
              onClick={() => setText(sample)}
              className="shrink-0 rounded-lg bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600 hover:bg-slate-200"
            >
              {sample}
            </button>
          ))}
        </div>
      </div>

      <form onSubmit={handleSubmit} className="flex items-center gap-2">
        <input
          type="text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          disabled={loading}
          placeholder='Misal "beli makan 20 rb pakai dana" atau "dapet duit 2 jt"...'
          className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-base sm:text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20 disabled:opacity-60"
        />
        <button
          type="submit"
          disabled={loading || !text.trim()}
          aria-label="Kirim ke Gemini AI"
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-xs transition hover:bg-emerald-700 active:scale-95 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {loading ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <SendHorizontal className="h-4 w-4" />
          )}
        </button>
      </form>

      {reply && (
        <div
          className={`relative rounded-xl p-3 text-xs ${
            reply.isError
              ? "bg-rose-50 text-rose-800 ring-1 ring-rose-200"
              : "bg-emerald-50 text-emerald-950 ring-1 ring-emerald-200"
          }`}
        >
          <button
            type="button"
            onClick={() => setReply(null)}
            aria-label="Tutup ringkasan AI"
            className="absolute right-2 top-2 rounded-lg p-1 text-slate-400 hover:bg-black/5 hover:text-slate-700"
          >
            <X className="h-3.5 w-3.5" />
          </button>

          {reply.isError ? (
            <p className="pr-6 font-medium">{reply.message}</p>
          ) : (
            <div className="space-y-1.5 pr-6">
              {reply.recordedLines.map((line, idx) => (
                <p key={idx} className="font-bold text-emerald-900">
                  {line}
                </p>
              ))}
              <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-emerald-800">
                <span>
                  Saldo: <strong className="tabular-nums">{formatRupiah(reply.currentBalance)}</strong>
                </span>
                <span>
                  Terkunci: <strong className="tabular-nums">{formatRupiah(reply.lockedFunds)}</strong>
                </span>
                <span>
                  Aman Jajan: <strong className="tabular-nums">{formatRupiah(reply.safeToSpend)}</strong>
                </span>
                <span>
                  Jatah/hari: <strong className="tabular-nums">{formatRupiah(reply.dailyAllowance)}</strong>
                </span>
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
