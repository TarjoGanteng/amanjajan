"use client";

import {
  ArrowLeftRight,
  Banknote,
  Building2,
  CreditCard,
  Plus,
  Smartphone,
  Star,
} from "lucide-react";
import { formatRupiah } from "@/lib/format";
import type { Wallet, WalletCategory } from "@/types/finance";

interface WalletsBarProps {
  wallets: Wallet[];
  walletBalances: Map<string, number>;
  onAddWallet: () => void;
  onSelectWallet: (wallet: Wallet) => void;
  onOpenTransfer: () => void;
}

export function WalletCategoryIcon({
  category,
  className = "h-3.5 w-3.5",
}: {
  category: WalletCategory;
  className?: string;
}) {
  switch (category) {
    case "bank":
      return <Building2 className={className} />;
    case "ewallet":
      return <Smartphone className={className} />;
    case "cash":
      return <Banknote className={className} />;
    default:
      return <CreditCard className={className} />;
  }
}

export function WalletsBar({
  wallets,
  walletBalances,
  onAddWallet,
  onSelectWallet,
  onOpenTransfer,
}: WalletsBarProps) {
  return (
    <section className="rounded-2xl bg-white p-3.5 shadow-xs ring-1 ring-slate-200/80 space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-xs font-bold text-slate-800">
          Dompet Saya {wallets.length > 0 ? `(${wallets.length})` : ""}
        </h2>
        <div className="flex items-center gap-1.5">
          {wallets.length >= 2 && (
            <button
              type="button"
              onClick={onOpenTransfer}
              className="inline-flex items-center gap-1 rounded-xl bg-sky-50 px-2.5 py-1.5 text-[11px] font-bold text-sky-700 ring-1 ring-sky-200 transition hover:bg-sky-100 active:scale-95"
            >
              <ArrowLeftRight className="h-3 w-3" />
              Top-Up
            </button>
          )}
          <button
            type="button"
            onClick={onAddWallet}
            className="inline-flex items-center gap-1 rounded-xl bg-slate-900 px-2.5 py-1.5 text-[11px] font-bold text-white transition hover:bg-slate-800 active:scale-95"
          >
            <Plus className="h-3 w-3" />
            Dompet
          </button>
        </div>
      </div>

      {wallets.length === 0 ? (
        <button
          type="button"
          onClick={onAddWallet}
          className="w-full rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-3.5 py-3 text-left transition hover:border-emerald-300 hover:bg-emerald-50/40"
        >
          <p className="text-xs font-semibold text-slate-700">
            Pisahkan saldo per rekening / e-wallet
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">
            Tambahkan BCA Mobile, DANA, ShopeePay, atau Tunai agar mudah
            dicocokkan &amp; dipotong per dompet.
          </p>
        </button>
      ) : (
        <div className="flex gap-2 overflow-x-auto pb-0.5">
          {wallets.map((wallet) => {
            const balance = walletBalances.get(wallet.id) ?? 0;
            return (
              <button
                key={wallet.id}
                type="button"
                onClick={() => onSelectWallet(wallet)}
                className={`group flex min-w-[132px] max-w-[170px] shrink-0 flex-col rounded-2xl border p-2.5 text-left transition active:scale-[0.98] ${
                  wallet.is_default
                    ? "border-emerald-200 bg-emerald-50/60 hover:bg-emerald-50"
                    : "border-slate-200 bg-slate-50/70 hover:bg-slate-100/80"
                }`}
              >
                <div className="flex items-center justify-between gap-1.5">
                  <span
                    className={`inline-flex items-center gap-1 truncate text-[11px] font-bold ${
                      wallet.is_default ? "text-emerald-800" : "text-slate-700"
                    }`}
                  >
                    <WalletCategoryIcon
                      category={wallet.category}
                      className="h-3 w-3 shrink-0"
                    />
                    <span className="truncate">{wallet.name}</span>
                  </span>
                  {wallet.is_default && (
                    <Star className="h-3 w-3 shrink-0 fill-emerald-500 text-emerald-500" />
                  )}
                </div>
                <p
                  className={`mt-1 truncate text-sm font-extrabold tabular-nums ${
                    balance < 0 ? "text-rose-600" : "text-slate-900"
                  }`}
                >
                  {formatRupiah(balance)}
                </p>
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}
