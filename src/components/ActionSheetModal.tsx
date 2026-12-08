"use client";

import { useState, type FormEvent } from "react";
import { Repeat, X } from "lucide-react";
import { formatNumberInput, parseRupiahInput } from "@/lib/format";
import {
  INCOME_CATEGORIES,
  JAJAN_CATEGORIES,
  OBLIGATION_CATEGORIES,
  type Obligation,
} from "@/types/finance";

export type SheetKind =
  | { type: "jajan" }
  | { type: "income" }
  | { type: "obligation"; editing?: Obligation }
  | { type: "target_days" };

interface ActionSheetModalProps {
  sheet: SheetKind | null;
  currentTargetDays: number;
  onClose: () => void;
  onAddJajan: (payload: {
    amount: number;
    title: string;
    category: string;
  }) => Promise<void>;
  onAddIncome: (payload: {
    amount: number;
    title: string;
    category: string;
  }) => Promise<void>;
  onSaveObligation: (payload: {
    id?: string;
    title: string;
    amount: number;
    category: string;
    is_recurring: boolean;
  }) => Promise<void>;
  onSaveTargetDays: (days: number) => Promise<void>;
}

const QUICK_JAJAN_AMOUNTS = [5000, 10000, 20000, 50000, 100000];
const QUICK_INCOME_AMOUNTS = [100000, 500000, 1000000, 2000000];

export function ActionSheetModal(props: ActionSheetModalProps) {
  if (!props.sheet) return null;

  const sheetKey =
    props.sheet.type === "obligation"
      ? `obligation-${props.sheet.editing?.id ?? "new"}`
      : props.sheet.type;

  return <ActionSheetForm key={sheetKey} {...props} sheet={props.sheet} />;
}

function ActionSheetForm({
  sheet,
  currentTargetDays,
  onClose,
  onAddJajan,
  onAddIncome,
  onSaveObligation,
  onSaveTargetDays,
}: Omit<ActionSheetModalProps, "sheet"> & { sheet: SheetKind }) {
  const initialAmount =
    sheet.type === "obligation" && sheet.editing
      ? formatNumberInput(String(sheet.editing.amount))
      : "";
  const initialTitle =
    sheet.type === "obligation" && sheet.editing ? sheet.editing.title : "";
  const initialCategory =
    sheet.type === "jajan"
      ? JAJAN_CATEGORIES[0]
      : sheet.type === "income"
        ? INCOME_CATEGORIES[0]
        : sheet.type === "obligation"
          ? sheet.editing?.category ?? OBLIGATION_CATEGORIES[0]
          : OBLIGATION_CATEGORIES[0];
  const initialRecurring =
    sheet.type === "obligation" ? (sheet.editing?.is_recurring ?? true) : false;

  const [amountText, setAmountText] = useState(initialAmount);
  const [title, setTitle] = useState(initialTitle);
  const [category, setCategory] = useState<string>(initialCategory);
  const [isRecurring, setIsRecurring] = useState(initialRecurring);
  const [daysInput, setDaysInput] = useState(String(currentTargetDays));
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function addQuickAmount(delta: number) {
    const current = parseRupiahInput(amountText);
    const next = current + delta;
    setAmountText(formatNumberInput(String(next)));
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!sheet) return;
    setError(null);

    if (sheet.type === "target_days") {
      const parsedDays = Math.max(1, Math.min(365, Number(daysInput) || 30));
      setSubmitting(true);
      try {
        await onSaveTargetDays(parsedDays);
        onClose();
      } catch (err) {
        setError(err instanceof Error ? err.message : "Gagal menyimpan target.");
      } finally {
        setSubmitting(false);
      }
      return;
    }

    const amount = parseRupiahInput(amountText);
    if (amount <= 0) {
      setError("Masukkan nominal lebih dari Rp 0.");
      return;
    }

    const cleanTitle =
      title.trim() ||
      (sheet.type === "jajan"
        ? category
        : sheet.type === "income"
          ? category
          : "");

    if (!cleanTitle) {
      setError("Nama kebutuhan wajib harus diisi.");
      return;
    }

    setSubmitting(true);
    try {
      if (sheet.type === "jajan") {
        await onAddJajan({ amount, title: cleanTitle, category });
      } else if (sheet.type === "income") {
        await onAddIncome({ amount, title: cleanTitle, category });
      } else if (sheet.type === "obligation") {
        await onSaveObligation({
          id: sheet.editing?.id,
          title: cleanTitle,
          amount,
          category,
          is_recurring: isRecurring,
        });
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal menyimpan data.");
    } finally {
      setSubmitting(false);
    }
  }

  const headerTitle =
    sheet.type === "jajan"
      ? "Catat Pengeluaran Jajan"
      : sheet.type === "income"
        ? "Tambah Uang Masuk"
        : sheet.type === "obligation"
          ? sheet.editing
            ? "Edit Kebutuhan Wajib"
            : "Tambah Kebutuhan Wajib"
          : "Atur Target Bertahan";

  const categories =
    sheet.type === "jajan"
      ? JAJAN_CATEGORIES
      : sheet.type === "income"
        ? INCOME_CATEGORIES
        : OBLIGATION_CATEGORIES;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/50 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-md rounded-t-3xl sm:rounded-3xl bg-white p-5 sm:p-6 shadow-2xl max-h-[92dvh] overflow-y-auto pb-[calc(1.25rem+env(safe-area-inset-bottom))]">
        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
          <h2 className="text-lg font-bold text-slate-900">{headerTitle}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup"
            className="rounded-full p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          {sheet.type === "target_days" ? (
            <div className="space-y-3">
              <p className="text-sm text-slate-600">
                Uang jajan aman Anda akan dibagi dengan jumlah hari ini untuk
                memberi tahu batas jajan harian.
              </p>
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Target Bertahan (Hari)
                </label>
                <input
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={365}
                  value={daysInput}
                  onChange={(e) => setDaysInput(e.target.value)}
                  className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-base font-bold text-slate-900 focus:border-emerald-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                />
              </div>
              <div className="flex flex-wrap gap-2">
                {[7, 14, 20, 25, 30].map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setDaysInput(String(d))}
                    className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                      Number(daysInput) === d
                        ? "bg-emerald-600 text-white"
                        : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                    }`}
                  >
                    {d} hari
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <>
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Nominal (Rp)
                </label>
                <div className="relative">
                  <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-base font-bold text-slate-400">
                    Rp
                  </span>
                  <input
                    type="text"
                    inputMode="numeric"
                    autoFocus
                    value={amountText}
                    onChange={(e) =>
                      setAmountText(formatNumberInput(e.target.value))
                    }
                    placeholder="0"
                    className="w-full rounded-2xl border border-slate-200 bg-slate-50 py-3.5 pl-12 pr-4 text-xl font-extrabold tabular-nums text-slate-900 placeholder:text-slate-300 focus:border-emerald-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                  />
                </div>

                {(sheet.type === "jajan" || sheet.type === "income") && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {(sheet.type === "jajan"
                      ? QUICK_JAJAN_AMOUNTS
                      : QUICK_INCOME_AMOUNTS
                    ).map((val) => (
                      <button
                        key={val}
                        type="button"
                        onClick={() => addQuickAmount(val)}
                        className="rounded-xl bg-slate-100 px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-200 active:scale-95"
                      >
                        +{val >= 1000000 ? `${val / 1000000}jt` : `${val / 1000}rb`}
                      </button>
                    ))}
                    {amountText && (
                      <button
                        type="button"
                        onClick={() => setAmountText("")}
                        className="rounded-xl bg-rose-50 px-2.5 py-1.5 text-xs font-semibold text-rose-600 hover:bg-rose-100"
                      >
                        Reset
                      </button>
                    )}
                  </div>
                )}
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold uppercase tracking-wide text-slate-500">
                  {sheet.type === "obligation"
                    ? "Nama Kebutuhan Wajib"
                    : "Catatan (Opsional)"}
                </label>
                <input
                  type="text"
                  required={sheet.type === "obligation"}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder={
                    sheet.type === "jajan"
                      ? "Misal: Es kopi, bakso, bensin..."
                      : sheet.type === "income"
                        ? "Misal: Gaji masuk, transferan..."
                        : "Misal: Bayar kos, listrik, tabungan..."
                  }
                  className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-base text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Kategori
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {categories.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setCategory(cat)}
                      className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                        category === cat
                          ? "bg-slate-900 text-white"
                          : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
              </div>

              {sheet.type === "obligation" && (
                <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-3.5">
                  <input
                    type="checkbox"
                    checked={isRecurring}
                    onChange={(e) => setIsRecurring(e.target.checked)}
                    className="mt-0.5 h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                  />
                  <div className="text-xs">
                    <span className="flex items-center gap-1.5 font-semibold text-slate-800">
                      <Repeat className="h-3.5 w-3.5 text-emerald-600" />
                      Tandai sebagai kebutuhan rutin
                    </span>
                    <p className="mt-0.5 text-slate-500">
                      Nanti saat uang bulanan masuk lagi, Anda bisa aktifkan
                      ulang dengan 1 klik.
                    </p>
                  </div>
                </label>
              )}
            </>
          )}

          {error && (
            <div className="rounded-2xl bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700 ring-1 ring-rose-200">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className={`w-full rounded-2xl py-3.5 text-base font-bold text-white shadow-sm transition active:scale-[0.99] disabled:opacity-50 ${
              sheet.type === "jajan"
                ? "bg-rose-600 hover:bg-rose-700"
                : "bg-emerald-600 hover:bg-emerald-700"
            }`}
          >
            {submitting
              ? "Menyimpan..."
              : sheet.type === "jajan"
                ? "Simpan Pengeluaran Jajan"
                : sheet.type === "income"
                  ? "Tambah ke Saldo"
                  : sheet.type === "obligation"
                    ? sheet.editing
                      ? "Simpan Perubahan"
                      : "Kunci Kebutuhan Ini"
                    : "Simpan Target"}
          </button>
        </form>
      </div>
    </div>
  );
}
