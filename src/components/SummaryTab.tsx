"use client";

import { Calendar, Download, PieChart, RotateCcw, Wallet } from "lucide-react";
import { formatRupiah } from "@/lib/format";
import type { FinanceSummary, Obligation, Transaction } from "@/types/finance";

interface SummaryTabProps {
  summary: FinanceSummary;
  transactions: Transaction[];
  obligations: Obligation[];
  targetDays: number;
  isDemoMode: boolean;
  onEditTargetDays: () => void;
  onEditBalance: () => void;
  onResetDemo?: () => void;
}

export function SummaryTab({
  summary,
  transactions,
  obligations,
  targetDays,
  isDemoMode,
  onEditTargetDays,
  onEditBalance,
  onResetDemo,
}: SummaryTabProps) {
  const jajanByCategory = new Map<string, number>();
  for (const tx of transactions) {
    if (tx.type === "jajan") {
      jajanByCategory.set(
        tx.category,
        (jajanByCategory.get(tx.category) ?? 0) + tx.amount
      );
    }
  }

  const categoryRows = Array.from(jajanByCategory.entries()).sort(
    (a, b) => b[1] - a[1]
  );

  const totalAllocated = Math.max(
    1,
    summary.lockedFunds + summary.totalPaidBills + summary.totalJajan + Math.max(0, summary.safeToSpend)
  );

  const pctBills = Math.round(
    ((summary.lockedFunds + summary.totalPaidBills) / totalAllocated) * 100
  );
  const pctJajan = Math.round((summary.totalJajan / totalAllocated) * 100);
  const pctSafe = Math.max(0, 100 - pctBills - pctJajan);

  function handleExportJson() {
    const payload = {
      exportedAt: new Date().toISOString(),
      targetDays,
      summary,
      obligations,
      transactions,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `amanjajan-backup-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-4">
      <div className="rounded-2xl bg-white p-4 shadow-xs ring-1 ring-slate-200/80 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <PieChart className="h-4 w-4 text-emerald-600" />
            Alokasi Seluruh Dana
          </h2>
          <span className="text-xs text-slate-500">
            Masuk: <strong className="tabular-nums">{formatRupiah(summary.totalIncome)}</strong>
          </span>
        </div>

        <div className="flex h-3 w-full overflow-hidden rounded-full bg-slate-100">
          <div
            className="bg-amber-500 transition-all"
            style={{ width: `${pctBills}%` }}
            title={`Kebutuhan Wajib (${pctBills}%)`}
          />
          <div
            className="bg-rose-500 transition-all"
            style={{ width: `${pctJajan}%` }}
            title={`Jajan Terpakai (${pctJajan}%)`}
          />
          <div
            className="bg-emerald-500 transition-all"
            style={{ width: `${pctSafe}%` }}
            title={`Sisa Jajan Aman (${pctSafe}%)`}
          />
        </div>

        <div className="grid grid-cols-3 gap-2 pt-1 text-xs">
          <div className="rounded-xl bg-amber-50 p-2.5">
            <span className="block text-[11px] font-medium text-amber-800">
              Kebutuhan Wajib
            </span>
            <span className="mt-0.5 block font-bold tabular-nums text-amber-950">
              {formatRupiah(summary.lockedFunds + summary.totalPaidBills)}
            </span>
          </div>
          <div className="rounded-xl bg-rose-50 p-2.5">
            <span className="block text-[11px] font-medium text-rose-800">
              Jajan Terpakai
            </span>
            <span className="mt-0.5 block font-bold tabular-nums text-rose-950">
              {formatRupiah(summary.totalJajan)}
            </span>
          </div>
          <div className="rounded-xl bg-emerald-50 p-2.5">
            <span className="block text-[11px] font-medium text-emerald-800">
              Sisa Aman
            </span>
            <span className="mt-0.5 block font-bold tabular-nums text-emerald-950">
              {formatRupiah(summary.safeToSpend)}
            </span>
          </div>
        </div>
      </div>

      <div className="rounded-2xl bg-white p-4 shadow-xs ring-1 ring-slate-200/80 space-y-3">
        <h3 className="text-sm font-bold text-slate-900">
          Jajan Paling Banyak Lari ke Mana?
        </h3>

        {categoryRows.length === 0 ? (
          <p className="text-xs text-slate-500">
            Belum ada pengeluaran jajan yang tercatat.
          </p>
        ) : (
          <div className="space-y-2.5">
            {categoryRows.map(([cat, total]) => {
              const pct =
                summary.totalJajan > 0
                  ? Math.round((total / summary.totalJajan) * 100)
                  : 0;
              return (
                <div key={cat} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-700">{cat}</span>
                    <span className="font-bold tabular-nums text-slate-900">
                      {formatRupiah(total)}{" "}
                      <span className="font-normal text-slate-400">
                        ({pct}%)
                      </span>
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full bg-rose-500"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className="rounded-2xl bg-white p-4 shadow-xs ring-1 ring-slate-200/80 space-y-2.5">
        <h3 className="text-sm font-bold text-slate-900">Pengaturan &amp; Backup</h3>

        <button
          type="button"
          onClick={onEditBalance}
          className="flex w-full items-center justify-between rounded-xl bg-slate-50 px-3.5 py-2.5 text-left text-xs font-semibold text-slate-700 hover:bg-slate-100"
        >
          <span className="flex items-center gap-2">
            <Wallet className="h-4 w-4 text-emerald-600" />
            Edit total uang (saldo)
          </span>
          <span className="rounded-lg bg-white px-2.5 py-1 tabular-nums text-slate-900 ring-1 ring-slate-200">
            {formatRupiah(summary.currentBalance)}
          </span>
        </button>

        <button
          type="button"
          onClick={onEditTargetDays}
          className="flex w-full items-center justify-between rounded-xl bg-slate-50 px-3.5 py-2.5 text-left text-xs font-semibold text-slate-700 hover:bg-slate-100"
        >
          <span className="flex items-center gap-2">
            <Calendar className="h-4 w-4 text-emerald-600" />
            Target bertahan saat ini
          </span>
          <span className="rounded-lg bg-white px-2.5 py-1 text-slate-900 ring-1 ring-slate-200">
            {targetDays} hari
          </span>
        </button>

        <button
          type="button"
          onClick={handleExportJson}
          className="flex w-full items-center justify-between rounded-xl bg-slate-50 px-3.5 py-2.5 text-left text-xs font-semibold text-slate-700 hover:bg-slate-100"
        >
          <span className="flex items-center gap-2">
            <Download className="h-4 w-4 text-slate-600" />
            Unduh Backup Data (.json)
          </span>
          <span className="text-slate-400">Ekspor</span>
        </button>

        {isDemoMode && onResetDemo && (
          <button
            type="button"
            onClick={onResetDemo}
            className="flex w-full items-center justify-between rounded-xl bg-rose-50 px-3.5 py-2.5 text-left text-xs font-semibold text-rose-700 hover:bg-rose-100"
          >
            <span className="flex items-center gap-2">
              <RotateCcw className="h-4 w-4" />
              Kosongkan Data Demo (Mulai dari Rp 0)
            </span>
          </button>
        )}
      </div>
    </div>
  );
}
