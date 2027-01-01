"use client";

import { useState } from "react";
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  Receipt,
  SlidersHorizontal,
  Trash2,
} from "lucide-react";
import { formatRupiah, formatShortDate } from "@/lib/format";
import type { Transaction, TransactionType, Wallet } from "@/types/finance";

interface ActivityTabProps {
  transactions: Transaction[];
  wallets: Wallet[];
  busyId: string | null;
  onDeleteTransaction: (tx: Transaction) => Promise<void>;
}

export function ActivityTab({
  transactions,
  wallets,
  busyId,
  onDeleteTransaction,
}: ActivityTabProps) {
  const [filter, setFilter] = useState<"all" | TransactionType>("all");
  const walletNameMap = new Map(wallets.map((w) => [w.id, w.name]));

  const filtered =
    filter === "all"
      ? transactions
      : transactions.filter((tx) => tx.type === filter);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-bold text-slate-900">
            Riwayat Aktivitas
          </h2>
          <p className="text-xs text-slate-500">
            Semua pemasukan, jajan, dan pembayaran tagihan.
          </p>
        </div>
      </div>

      <div className="flex gap-1.5 overflow-x-auto pb-1">
        {[
          { key: "all", label: "Semua" },
          { key: "jajan", label: "Jajan" },
          { key: "income", label: "Uang Masuk" },
          { key: "transfer", label: "Top-Up / Pindah" },
          { key: "bill_payment", label: "Bayar Tagihan" },
          { key: "adjustment", label: "Penyesuaian" },
        ].map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setFilter(tab.key as "all" | TransactionType)}
            className={`shrink-0 rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
              filter === tab.key
                ? "bg-slate-900 text-white"
                : "bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-100"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-200 bg-white p-6 text-center">
          <p className="text-sm font-semibold text-slate-700">
            Belum ada catatan transaksi
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Gunakan tombol <strong>+ Uang Masuk</strong> atau{" "}
            <strong>- Catat Jajan</strong> di bawah layar.
          </p>
        </div>
      ) : (
        <div className="space-y-2">
          {filtered.map((tx) => {
            const isIncome = tx.type === "income";
            const isBill = tx.type === "bill_payment";
            const isAdjustment = tx.type === "adjustment";
            const isTransfer = tx.type === "transfer";
            const isPositive = isIncome || (isAdjustment && tx.amount >= 0);
            const isBusy = busyId === tx.id;
            const walletLabel = isTransfer
              ? `${walletNameMap.get(tx.wallet_id ?? "") ?? "Dompet"} → ${walletNameMap.get(tx.to_wallet_id ?? "") ?? "Dompet"}`
              : tx.wallet_id
                ? walletNameMap.get(tx.wallet_id) ?? null
                : null;

            return (
              <div
                key={tx.id}
                className="flex items-center justify-between gap-3 rounded-2xl bg-white p-3.5 shadow-xs ring-1 ring-slate-200/80"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <div
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl ${
                      isIncome
                        ? "bg-emerald-100 text-emerald-700"
                        : isBill
                          ? "bg-slate-100 text-slate-700"
                          : isTransfer
                            ? "bg-sky-100 text-sky-700"
                            : isAdjustment
                              ? "bg-amber-100 text-amber-700"
                              : "bg-rose-100 text-rose-700"
                    }`}
                  >
                    {isIncome ? (
                      <ArrowDownLeft className="h-5 w-5" />
                    ) : isBill ? (
                      <Receipt className="h-5 w-5" />
                    ) : isTransfer ? (
                      <ArrowLeftRight className="h-5 w-5" />
                    ) : isAdjustment ? (
                      <SlidersHorizontal className="h-5 w-5" />
                    ) : (
                      <ArrowUpRight className="h-5 w-5" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-slate-900">
                      {tx.title}
                    </p>
                    <p className="truncate text-xs text-slate-500">
                      {walletLabel ? `${walletLabel} · ` : ""}
                      {tx.category} · {formatShortDate(tx.created_at)}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <span
                    className={`text-sm font-bold tabular-nums ${
                      isPositive
                        ? "text-emerald-600"
                        : isBill
                          ? "text-slate-700"
                          : isTransfer
                            ? "text-sky-700"
                            : isAdjustment
                              ? "text-amber-700"
                              : "text-rose-600"
                    }`}
                  >
                    {isTransfer
                      ? formatRupiah(tx.amount)
                      : isAdjustment
                        ? tx.amount >= 0
                          ? `+${formatRupiah(tx.amount)}`
                          : formatRupiah(tx.amount)
                        : `${isIncome ? "+" : "-"}${formatRupiah(tx.amount)}`}
                  </span>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => onDeleteTransaction(tx)}
                    aria-label={`Hapus transaksi ${tx.title}`}
                    className="rounded-xl p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-50"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
