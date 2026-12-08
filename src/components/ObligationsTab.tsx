"use client";

import { useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Circle,
  Lock,
  Pencil,
  Plus,
  Repeat,
  Trash2,
} from "lucide-react";
import { formatRupiah } from "@/lib/format";
import type { Obligation } from "@/types/finance";

interface ObligationsTabProps {
  obligations: Obligation[];
  busyId: string | null;
  onAddNew: () => void;
  onEdit: (obligation: Obligation) => void;
  onTogglePaid: (obligation: Obligation) => Promise<void>;
  onDelete: (obligation: Obligation) => Promise<void>;
  onRestoreRecurring: (items: Obligation[]) => Promise<void>;
}

export function ObligationsTab({
  obligations,
  busyId,
  onAddNew,
  onEdit,
  onTogglePaid,
  onDelete,
  onRestoreRecurring,
}: ObligationsTabProps) {
  const [confirmTarget, setConfirmTarget] = useState<Obligation | null>(null);
  const [deleting, setDeleting] = useState(false);

  const unpaid = obligations.filter((o) => !o.is_paid);
  const paid = obligations.filter((o) => o.is_paid);

  // Cari template kebutuhan rutin yang sudah lunas dan belum ada versi "belum dibayar"-nya
  const unpaidTitles = new Set(unpaid.map((u) => u.title.trim().toLowerCase()));
  const seenRecurring = new Set<string>();
  const restorableRecurring: Obligation[] = [];

  for (const item of paid) {
    const key = item.title.trim().toLowerCase();
    if (item.is_recurring && !unpaidTitles.has(key) && !seenRecurring.has(key)) {
      seenRecurring.add(key);
      restorableRecurring.push(item);
    }
  }

  async function handleConfirmDelete() {
    if (!confirmTarget) return;
    setDeleting(true);
    try {
      await onDelete(confirmTarget);
      setConfirmTarget(null);
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-bold text-slate-900">
            Kebutuhan Wajib &amp; Tagihan
          </h2>
          <p className="text-xs text-slate-500">
            Yang belum dibayar otomatis mengunci sisa jajan Anda.
          </p>
        </div>
        <button
          type="button"
          onClick={onAddNew}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-2xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-slate-800 active:scale-95"
        >
          <Plus className="h-3.5 w-3.5" />
          Tambah
        </button>
      </div>

      {restorableRecurring.length > 0 && (
        <div className="flex items-center justify-between gap-3 rounded-2xl bg-emerald-50 p-3.5 ring-1 ring-emerald-200">
          <div className="min-w-0">
            <p className="text-xs font-bold text-emerald-900 flex items-center gap-1.5">
              <Repeat className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
              Baru gajian / uang masuk?
            </p>
            <p className="mt-0.5 text-[11px] text-emerald-700">
              Aktifkan ulang {restorableRecurring.length} tagihan rutin yang
              sudah lunas sebelumnya.
            </p>
          </div>
          <button
            type="button"
            disabled={busyId === "restore-recurring"}
            onClick={() => onRestoreRecurring(restorableRecurring)}
            className="shrink-0 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
          >
            Aktifkan
          </button>
        </div>
      )}

      {/* Daftar Belum Dibayar */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wide text-slate-500">
          <span className="flex items-center gap-1.5">
            <Lock className="h-3.5 w-3.5 text-amber-600" />
            Perlu Dibayar ({unpaid.length})
          </span>
          <span className="tabular-nums text-slate-700">
            {formatRupiah(unpaid.reduce((s, o) => s + o.amount, 0))}
          </span>
        </div>

        {unpaid.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-200 bg-white p-6 text-center">
            <p className="text-sm font-semibold text-slate-700">
              Belum ada kebutuhan wajib yang terkunci
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Tambahkan kos, tagihan, makan pokok, atau tabungan wajib agar
              uangnya tidak ikut terjajan.
            </p>
          </div>
        ) : (
          <div className="space-y-2">
            {unpaid.map((item) => {
              const isBusy = busyId === item.id;
              return (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-3 rounded-2xl bg-white p-3.5 shadow-xs ring-1 ring-slate-200/80"
                >
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => onTogglePaid(item)}
                    aria-label={`Tandai ${item.title} sudah dibayar`}
                    className="flex min-w-0 flex-1 items-center gap-3 text-left disabled:opacity-50"
                  >
                    <Circle className="h-6 w-6 shrink-0 text-slate-300 hover:text-emerald-600" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <p className="truncate text-sm font-semibold text-slate-900">
                          {item.title}
                        </p>
                        {item.is_recurring && (
                          <Repeat className="h-3 w-3 shrink-0 text-emerald-600" />
                        )}
                      </div>
                      <p className="text-xs text-slate-500">{item.category}</p>
                    </div>
                  </button>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="text-sm font-bold tabular-nums text-slate-900 mr-1">
                      {formatRupiah(item.amount)}
                    </span>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => onEdit(item)}
                      aria-label={`Edit ${item.title}`}
                      className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => setConfirmTarget(item)}
                      aria-label={`Hapus ${item.title}`}
                      className="rounded-xl p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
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

      {/* Daftar Sudah Dibayar */}
      {paid.length > 0 && (
        <div className="space-y-2.5 pt-2">
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wide text-slate-400">
            <span>Sudah Dibayar ({paid.length})</span>
            <span className="tabular-nums">
              {formatRupiah(paid.reduce((s, o) => s + o.amount, 0))}
            </span>
          </div>

          <div className="space-y-2">
            {paid.map((item) => {
              const isBusy = busyId === item.id;
              return (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-3 rounded-2xl bg-slate-100/80 p-3.5 ring-1 ring-slate-200/60"
                >
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => onTogglePaid(item)}
                    aria-label={`Batalkan status lunas ${item.title}`}
                    className="flex min-w-0 flex-1 items-center gap-3 text-left disabled:opacity-50"
                  >
                    <CheckCircle2 className="h-6 w-6 shrink-0 text-emerald-600" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <p className="truncate text-sm font-medium text-slate-500 line-through">
                          {item.title}
                        </p>
                        {item.is_recurring && (
                          <Repeat className="h-3 w-3 shrink-0 text-slate-400" />
                        )}
                      </div>
                      <p className="text-[11px] text-slate-400">
                        Lunas · ketuk untuk batalkan
                      </p>
                    </div>
                  </button>

                  <div className="flex items-center gap-1 shrink-0">
                    <span className="text-sm font-semibold tabular-nums text-slate-500 mr-1">
                      {formatRupiah(item.amount)}
                    </span>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => setConfirmTarget(item)}
                      aria-label={`Hapus ${item.title}`}
                      className="rounded-xl p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
      {/* Pop-up Konfirmasi Hapus (2-Langkah Verifikasi) */}
      {confirmTarget && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/50 p-0 sm:p-4 backdrop-blur-xs"
          onClick={(e) => {
            if (e.target === e.currentTarget && !deleting) {
              setConfirmTarget(null);
            }
          }}
        >
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="delete-obligation-title"
            className="w-full max-w-sm rounded-t-3xl sm:rounded-3xl bg-white p-6 shadow-2xl space-y-4 pb-[calc(1.5rem+env(safe-area-inset-bottom))]"
          >
            <div className="flex items-start gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-rose-100 text-rose-600">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <h3
                  id="delete-obligation-title"
                  className="text-base font-bold text-slate-900"
                >
                  Hapus Kebutuhan Wajib?
                </h3>
                <p className="mt-1 text-sm text-slate-600">
                  Anda akan menghapus{" "}
                  <strong className="text-slate-900">
                    {confirmTarget.title}
                  </strong>{" "}
                  ({formatRupiah(confirmTarget.amount)}).
                </p>
                <p className="mt-2 rounded-xl bg-slate-50 p-2.5 text-xs text-slate-500">
                  {confirmTarget.is_paid
                    ? "Catatan lunas ini akan dihapus dari daftar kebutuhan, sedangkan riwayat pembayarannya di tab Aktivitas tetap tersimpan."
                    : `Dana ${formatRupiah(confirmTarget.amount)} yang terkunci akan langsung dilepas kembali ke Sisa Uang Jajan Anda.`}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setConfirmTarget(null)}
                className="rounded-2xl bg-slate-100 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-200 disabled:opacity-50"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleConfirmDelete}
                className="rounded-2xl bg-rose-600 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-rose-700 active:scale-[0.98] disabled:opacity-50"
              >
                {deleting ? "Menghapus..." : "Ya, Hapus"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
