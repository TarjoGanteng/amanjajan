"use client";

import { AlertTriangle, Calendar, Lock, Pencil, ShieldCheck, Wallet } from "lucide-react";
import { formatRupiah } from "@/lib/format";
import type { FinanceSummary } from "@/types/finance";

interface SafeToSpendCardProps {
  summary: FinanceSummary;
  targetDays: number;
  unpaidCount: number;
  onEditTargetDays: () => void;
  onEditBalance: () => void;
}

export function SafeToSpendCard({
  summary,
  targetDays,
  unpaidCount,
  onEditTargetDays,
  onEditBalance,
}: SafeToSpendCardProps) {
  const themeMap = {
    safe: {
      gradient: "from-emerald-600 via-emerald-600 to-teal-700",
      badgeBg: "bg-white/15 text-emerald-50",
      label: "Aman untuk Jajan",
      icon: ShieldCheck,
      barColor: "bg-white",
    },
    warning: {
      gradient: "from-amber-500 via-amber-600 to-orange-600",
      badgeBg: "bg-white/20 text-amber-50",
      label: "Mulai Menipis — Rem Dulu",
      icon: AlertTriangle,
      barColor: "bg-white",
    },
    danger: {
      gradient: "from-rose-600 via-rose-600 to-red-700",
      badgeBg: "bg-white/20 text-rose-50",
      label: "Stop Jajan! Dana Wajib Terpakai",
      icon: AlertTriangle,
      barColor: "bg-rose-200",
    },
  } as const;

  const theme = themeMap[summary.statusLevel];
  const StatusIcon = theme.icon;

  const safePercent = Math.round(summary.safeRatio * 100);

  return (
    <section
      className={`rounded-3xl bg-gradient-to-br ${theme.gradient} p-5 text-white shadow-lg shadow-slate-900/10`}
    >
      <div className="flex items-center justify-between gap-2">
        <span
          className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${theme.badgeBg}`}
        >
          <StatusIcon className="h-3.5 w-3.5" />
          {theme.label}
        </span>

        <button
          type="button"
          onClick={onEditTargetDays}
          className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-1 text-xs font-medium text-white/95 transition hover:bg-white/25"
        >
          <Calendar className="h-3 w-3" />
          Target {targetDays} hari
        </button>
      </div>

      <div className="mt-4">
        <p className="text-xs font-medium uppercase tracking-wider text-white/80">
          Sisa Uang Aman untuk Jajan
        </p>
        <p className="mt-1 text-3xl sm:text-4xl font-extrabold tracking-tight tabular-nums">
          {formatRupiah(summary.safeToSpend)}
        </p>
      </div>

      <div className="mt-3 space-y-1.5">
        <div className="h-2 w-full overflow-hidden rounded-full bg-black/20">
          <div
            className={`h-full rounded-full transition-all duration-300 ${theme.barColor}`}
            style={{ width: `${safePercent}%` }}
          />
        </div>
        <div className="flex items-center justify-between text-[11px] text-white/85">
          <span>
            {summary.safeToSpend > 0
              ? `${safePercent}% dari saldo bisa dipakai bebas`
              : "Saldo bebas habis — tahan pengeluaran"}
          </span>
          {summary.todayJajan > 0 && (
            <span className="tabular-nums font-medium">
              Jajan hari ini: {formatRupiah(summary.todayJajan)}
            </span>
          )}
        </div>
      </div>

      <div className="mt-4 grid grid-cols-3 gap-2 rounded-2xl bg-black/15 p-3">
        <button
          type="button"
          onClick={onEditBalance}
          aria-label="Edit total uang"
          className="min-w-0 text-left transition hover:opacity-85"
        >
          <div className="flex items-center gap-1 text-[11px] text-white/75">
            <Wallet className="h-3 w-3 shrink-0" />
            <span className="truncate">Saldo Total</span>
            <Pencil className="h-2.5 w-2.5 shrink-0 opacity-80" />
          </div>
          <p className="mt-0.5 truncate text-sm font-bold tabular-nums">
            {formatRupiah(summary.currentBalance)}
          </p>
          <span className="block truncate text-[10px] text-white/70">
            Ketuk untuk edit
          </span>
        </button>

        <div className="min-w-0 border-l border-white/15 pl-2.5">
          <div className="flex items-center gap-1 text-[11px] text-white/75">
            <Lock className="h-3 w-3 shrink-0" />
            <span className="truncate">Terkunci ({unpaidCount})</span>
          </div>
          <p className="mt-0.5 truncate text-sm font-bold tabular-nums">
            {formatRupiah(summary.lockedFunds)}
          </p>
        </div>

        <button
          type="button"
          onClick={onEditTargetDays}
          className="min-w-0 border-l border-white/15 pl-2.5 text-left transition hover:opacity-85"
        >
          <div className="text-[11px] text-white/75 truncate">
            Jatah / Hari
          </div>
          <p className="mt-0.5 truncate text-sm font-bold tabular-nums">
            {formatRupiah(summary.dailyAllowance)}
          </p>
          {summary.todayRemaining < 0 ? (
            <span className="block truncate text-[10px] font-semibold text-rose-200">
              Lewat {formatRupiah(Math.abs(summary.todayRemaining))}
            </span>
          ) : (
            <span className="block truncate text-[10px] text-white/75">
              Sisa hr ini {formatRupiah(summary.todayRemaining)}
            </span>
          )}
        </button>
      </div>
    </section>
  );
}
