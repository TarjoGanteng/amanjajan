"use client";

import { useMemo, useState, type FormEvent } from "react";
import {
  AlertTriangle,
  ArrowLeftRight,
  Check,
  Pencil,
  Search,
  Star,
  Trash2,
  X,
} from "lucide-react";
import { WalletCategoryIcon } from "@/components/WalletsBar";
import {
  formatNumberInput,
  formatRupiah,
  parseRupiahInput,
} from "@/lib/format";
import {
  filterWalletPresets,
  guessWalletCategory,
  WALLET_CATEGORY_LABELS,
} from "@/lib/wallets";
import type { Wallet, WalletCategory } from "@/types/finance";

export type WalletModalState =
  | { mode: "add" }
  | { mode: "manage"; wallet: Wallet }
  | { mode: "transfer"; initialFromId?: string };

interface WalletModalProps {
  modal: WalletModalState | null;
  wallets: Wallet[];
  walletBalances: Map<string, number>;
  currentTotalBalance: number;
  onClose: () => void;
  onCreateWallet: (payload: {
    name: string;
    category: WalletCategory;
    initialBalance: number;
    isDefault: boolean;
  }) => Promise<void>;
  onSetDefaultWallet: (walletId: string) => Promise<void>;
  onDeleteWallet: (wallet: Wallet) => Promise<void>;
  onEditWalletBalance: (walletId: string) => void;
  onTransferWallet: (payload: {
    fromWalletId: string;
    toWalletId: string;
    amount: number;
    adminFee: number;
    note: string;
  }) => Promise<void>;
  onSwitchToTransfer: (fromWalletId: string) => void;
}

const QUICK_TRANSFER_AMOUNTS = [50000, 100000, 200000, 500000];
const QUICK_ADMIN_FEES = [0, 1000, 2500];
const WALLET_CATEGORIES: WalletCategory[] = ["bank", "ewallet", "cash", "other"];

export function WalletModal(props: WalletModalProps) {
  if (!props.modal) return null;

  const modalKey =
    props.modal.mode === "manage"
      ? `manage-${props.modal.wallet.id}`
      : props.modal.mode === "transfer"
        ? `transfer-${props.modal.initialFromId ?? "default"}`
        : "add";

  return <WalletModalInner key={modalKey} {...props} modal={props.modal} />;
}

function WalletModalInner({
  modal,
  wallets,
  walletBalances,
  currentTotalBalance,
  onClose,
  onCreateWallet,
  onSetDefaultWallet,
  onDeleteWallet,
  onEditWalletBalance,
  onTransferWallet,
  onSwitchToTransfer,
}: Omit<WalletModalProps, "modal"> & { modal: WalletModalState }) {
  const isFirstWallet = wallets.length === 0;

  // Add mode states
  const [nameInput, setNameInput] = useState("");
  const [dropdownOpen, setDropdownOpen] = useState(true);
  const [category, setCategory] = useState<WalletCategory>("bank");
  const [categoryTouched, setCategoryTouched] = useState(false);
  const [initialBalanceText, setInitialBalanceText] = useState(
    isFirstWallet && currentTotalBalance > 0
      ? formatNumberInput(String(currentTotalBalance))
      : ""
  );
  const [makeDefault, setMakeDefault] = useState(isFirstWallet);

  // Manage mode states
  const [confirmDelete, setConfirmDelete] = useState(false);

  // Transfer mode states
  const defaultFromId =
    (modal.mode === "transfer" && modal.initialFromId) ||
    wallets.find((w) => w.is_default)?.id ||
    wallets[0]?.id ||
    "";
  const defaultToId =
    wallets.find((w) => w.id !== defaultFromId)?.id || wallets[0]?.id || "";

  const [fromId, setFromId] = useState(defaultFromId);
  const [toId, setToId] = useState(defaultToId);
  const [transferAmountText, setTransferAmountText] = useState("");
  const [adminFeeText, setAdminFeeText] = useState("");
  const [transferNote, setTransferNote] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const suggestions = useMemo(
    () => filterWalletPresets(nameInput),
    [nameInput]
  );

  const existingNamesLower = useMemo(
    () => new Set(wallets.map((w) => w.name.trim().toLowerCase())),
    [wallets]
  );

  function handleNameChange(value: string) {
    setNameInput(value);
    setDropdownOpen(true);
    if (!categoryTouched) {
      setCategory(guessWalletCategory(value));
    }
  }

  function handlePickSuggestion(presetName: string, presetCat: WalletCategory) {
    setNameInput(presetName);
    setCategory(presetCat);
    setCategoryTouched(true);
    setDropdownOpen(false);
    setError(null);
  }

  async function handleAddSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    const cleanName = nameInput.trim();
    if (!cleanName) {
      setError("Masukkan nama dompet, misal BCA Mobile atau DANA.");
      return;
    }

    if (existingNamesLower.has(cleanName.toLowerCase())) {
      setError(`Dompet "${cleanName}" sudah ada di daftar Anda.`);
      return;
    }

    const initialBalance = parseRupiahInput(initialBalanceText);
    setSubmitting(true);
    try {
      await onCreateWallet({
        name: cleanName,
        category,
        initialBalance,
        isDefault: isFirstWallet || makeDefault,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal menambahkan dompet.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleTransferSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    if (!fromId || !toId || fromId === toId) {
      setError("Pilih dua dompet yang berbeda.");
      return;
    }

    const amount = parseRupiahInput(transferAmountText);
    if (amount <= 0) {
      setError("Masukkan nominal pindah saldo lebih dari Rp 0.");
      return;
    }

    const adminFee = parseRupiahInput(adminFeeText);
    setSubmitting(true);
    try {
      await onTransferWallet({
        fromWalletId: fromId,
        toWalletId: toId,
        amount,
        adminFee,
        note: transferNote.trim(),
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal memindahkan saldo.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSetDefault(walletId: string) {
    setSubmitting(true);
    setError(null);
    try {
      await onSetDefaultWallet(walletId);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal mengubah dompet utama.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete(wallet: Wallet) {
    setSubmitting(true);
    setError(null);
    try {
      await onDeleteWallet(wallet);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal menghapus dompet.");
    } finally {
      setSubmitting(false);
    }
  }

  const transferAmount = parseRupiahInput(transferAmountText);
  const transferFee = parseRupiahInput(adminFeeText);
  const fromWallet = wallets.find((w) => w.id === fromId);
  const toWallet = wallets.find((w) => w.id === toId);
  const fromCurrentBal = fromWallet ? (walletBalances.get(fromWallet.id) ?? 0) : 0;
  const toCurrentBal = toWallet ? (walletBalances.get(toWallet.id) ?? 0) : 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/50 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget && !submitting) onClose();
      }}
    >
      <div className="w-full max-w-md rounded-t-3xl sm:rounded-3xl bg-white p-5 sm:p-6 shadow-2xl max-h-[92dvh] overflow-y-auto pb-[calc(1.25rem+env(safe-area-inset-bottom))]">
        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
          <h2 className="text-lg font-bold text-slate-900">
            {modal.mode === "add"
              ? "Tambah Dompet Baru"
              : modal.mode === "transfer"
                ? "Pindah / Top-Up Saldo"
                : modal.wallet.name}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup"
            className="rounded-full p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* MODE: ADD WALLET */}
        {modal.mode === "add" && (
          <form onSubmit={handleAddSubmit} className="mt-4 space-y-4">
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold uppercase tracking-wide text-slate-500">
                Nama Bank / E-Wallet / Dompet
              </label>
              <div className="relative">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  autoFocus
                  required
                  value={nameInput}
                  onFocus={() => setDropdownOpen(true)}
                  onChange={(e) => handleNameChange(e.target.value)}
                  placeholder='Ketik "BCA", "DANA", "ShopeePay", atau nama bebas...'
                  className="w-full rounded-2xl border border-slate-200 bg-slate-50 py-3 pl-10 pr-4 text-base text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                />
              </div>

              {dropdownOpen && (
                <div className="max-h-44 overflow-y-auto rounded-2xl border border-slate-200 bg-white p-1.5 shadow-sm">
                  {suggestions.length === 0 ? (
                    <div className="px-3 py-2 text-xs text-slate-500">
                      Tidak ada di daftar preset — tetap bisa disimpan sebagai{" "}
                      <strong className="text-slate-800">
                        &ldquo;{nameInput.trim()}&rdquo;
                      </strong>
                      .
                    </div>
                  ) : (
                    <div className="space-y-0.5">
                      {suggestions.map((preset) => {
                        const alreadyExists = existingNamesLower.has(
                          preset.name.toLowerCase()
                        );
                        const isSelected =
                          nameInput.trim().toLowerCase() ===
                          preset.name.toLowerCase();
                        return (
                          <button
                            key={preset.name}
                            type="button"
                            disabled={alreadyExists}
                            onClick={() =>
                              handlePickSuggestion(preset.name, preset.category)
                            }
                            className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-xs transition ${
                              alreadyExists
                                ? "cursor-not-allowed opacity-45"
                                : isSelected
                                  ? "bg-emerald-50 text-emerald-900 font-bold"
                                  : "text-slate-700 hover:bg-slate-100"
                            }`}
                          >
                            <span className="flex items-center gap-2 font-medium">
                              <WalletCategoryIcon
                                category={preset.category}
                                className="h-3.5 w-3.5 text-slate-500"
                              />
                              <span>{preset.name}</span>
                            </span>
                            <span className="text-[10px] font-semibold text-slate-400">
                              {alreadyExists
                                ? "Sudah ada"
                                : isSelected
                                  ? "Dipilih"
                                  : WALLET_CATEGORY_LABELS[preset.category]}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-semibold uppercase tracking-wide text-slate-500">
                Jenis Dompet
              </label>
              <div className="grid grid-cols-4 gap-1.5">
                {WALLET_CATEGORIES.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => {
                      setCategory(cat);
                      setCategoryTouched(true);
                    }}
                    className={`flex flex-col items-center justify-center gap-1 rounded-xl py-2 text-[11px] font-semibold transition ${
                      category === cat
                        ? "bg-slate-900 text-white"
                        : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                    }`}
                  >
                    <WalletCategoryIcon category={cat} className="h-3.5 w-3.5" />
                    <span>{WALLET_CATEGORY_LABELS[cat]}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-semibold uppercase tracking-wide text-slate-500">
                Saldo Saat Ini di Dompet Ini (Opsional)
              </label>
              {isFirstWallet && currentTotalBalance !== 0 && (
                <p className="rounded-xl bg-emerald-50 p-2.5 text-[11px] text-emerald-800 ring-1 ring-emerald-200">
                  Saldo tercatat saat ini (
                  <strong className="tabular-nums">
                    {formatRupiah(currentTotalBalance)}
                  </strong>
                  ) otomatis masuk ke dompet pertama ini. Ubah jika saldo asli
                  dompet ini berbeda.
                </p>
              )}
              <div className="relative">
                <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-base font-bold text-slate-400">
                  Rp
                </span>
                <input
                  type="text"
                  inputMode="numeric"
                  value={initialBalanceText}
                  onChange={(e) =>
                    setInitialBalanceText(formatNumberInput(e.target.value))
                  }
                  placeholder="0"
                  className="w-full rounded-2xl border border-slate-200 bg-slate-50 py-3 pl-12 pr-4 text-lg font-extrabold tabular-nums text-slate-900 placeholder:text-slate-300 focus:border-emerald-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                />
              </div>
            </div>

            {!isFirstWallet && (
              <label className="flex cursor-pointer items-center gap-2.5 rounded-2xl border border-slate-200 bg-slate-50 p-3 text-xs font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={makeDefault}
                  onChange={(e) => setMakeDefault(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                />
                <span>Jadikan Dompet Utama (dipilih otomatis saat catat jajan)</span>
              </label>
            )}

            {error && (
              <div className="rounded-2xl bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700 ring-1 ring-rose-200">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-2xl bg-emerald-600 py-3.5 text-base font-bold text-white shadow-sm transition hover:bg-emerald-700 active:scale-[0.99] disabled:opacity-50"
            >
              {submitting ? "Menyimpan..." : "Simpan Dompet"}
            </button>
          </form>
        )}

        {/* MODE: MANAGE WALLET */}
        {modal.mode === "manage" && (
          <div className="mt-4 space-y-4">
            <div className="rounded-2xl bg-slate-50 p-4 ring-1 ring-slate-200/80">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-600 ring-1 ring-slate-200">
                  <WalletCategoryIcon
                    category={modal.wallet.category}
                    className="h-3 w-3"
                  />
                  {WALLET_CATEGORY_LABELS[modal.wallet.category]}
                </span>
                {modal.wallet.is_default && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-1 text-[11px] font-bold text-emerald-800">
                    <Star className="h-3 w-3 fill-emerald-600 text-emerald-600" />
                    Dompet Utama
                  </span>
                )}
              </div>
              <p className="mt-3 text-xs text-slate-500">Saldo saat ini</p>
              <p className="mt-0.5 text-2xl font-extrabold tabular-nums text-slate-900">
                {formatRupiah(walletBalances.get(modal.wallet.id) ?? 0)}
              </p>
            </div>

            {!confirmDelete ? (
              <div className="space-y-2">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => {
                    onClose();
                    onEditWalletBalance(modal.wallet.id);
                  }}
                  className="flex w-full items-center justify-between rounded-2xl bg-slate-900 px-4 py-3.5 text-sm font-bold text-white transition hover:bg-slate-800"
                >
                  <span className="flex items-center gap-2.5">
                    <Pencil className="h-4 w-4" />
                    Edit Saldo Dompet Ini
                  </span>
                </button>

                {wallets.length >= 2 && (
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => onSwitchToTransfer(modal.wallet.id)}
                    className="flex w-full items-center justify-between rounded-2xl bg-sky-50 px-4 py-3.5 text-sm font-bold text-sky-800 ring-1 ring-sky-200 transition hover:bg-sky-100"
                  >
                    <span className="flex items-center gap-2.5">
                      <ArrowLeftRight className="h-4 w-4" />
                      Pindah / Top-Up ke Dompet Lain
                    </span>
                  </button>
                )}

                {!modal.wallet.is_default && (
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => handleSetDefault(modal.wallet.id)}
                    className="flex w-full items-center justify-between rounded-2xl bg-emerald-50 px-4 py-3.5 text-sm font-bold text-emerald-800 ring-1 ring-emerald-200 transition hover:bg-emerald-100"
                  >
                    <span className="flex items-center gap-2.5">
                      <Check className="h-4 w-4" />
                      Jadikan Dompet Utama
                    </span>
                  </button>
                )}

                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => setConfirmDelete(true)}
                  className="flex w-full items-center justify-between rounded-2xl bg-rose-50 px-4 py-3.5 text-sm font-semibold text-rose-700 ring-1 ring-rose-200 transition hover:bg-rose-100"
                >
                  <span className="flex items-center gap-2.5">
                    <Trash2 className="h-4 w-4" />
                    Hapus Dompet
                  </span>
                </button>
              </div>
            ) : (
              <div className="rounded-2xl bg-rose-50 p-4 ring-1 ring-rose-200 space-y-3">
                <div className="flex items-start gap-2.5">
                  <AlertTriangle className="h-5 w-5 shrink-0 text-rose-600 mt-0.5" />
                  <div className="text-xs text-rose-900">
                    <p className="font-bold text-sm">
                      Hapus dompet &ldquo;{modal.wallet.name}&rdquo;?
                    </p>
                    <p className="mt-1 text-rose-800">
                      Riwayat transaksi tetap disimpan aman, dan sisa saldonya
                      akan otomatis dialihkan ke Dompet Utama.
                    </p>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => setConfirmDelete(false)}
                    className="rounded-xl bg-white py-2.5 text-xs font-bold text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50"
                  >
                    Batal
                  </button>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => handleDelete(modal.wallet)}
                    className="rounded-xl bg-rose-600 py-2.5 text-xs font-bold text-white hover:bg-rose-700 disabled:opacity-50"
                  >
                    {submitting ? "Menghapus..." : "Ya, Hapus"}
                  </button>
                </div>
              </div>
            )}

            {error && (
              <div className="rounded-2xl bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700 ring-1 ring-rose-200">
                {error}
              </div>
            )}
          </div>
        )}

        {/* MODE: TRANSFER / TOP-UP */}
        {modal.mode === "transfer" && (
          <form onSubmit={handleTransferSubmit} className="mt-4 space-y-4">
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold uppercase tracking-wide text-slate-500">
                Dari Dompet
              </label>
              <div className="flex flex-wrap gap-1.5">
                {wallets.map((w) => (
                  <button
                    key={w.id}
                    type="button"
                    onClick={() => {
                      setFromId(w.id);
                      if (toId === w.id) {
                        const other = wallets.find((x) => x.id !== w.id);
                        if (other) setToId(other.id);
                      }
                    }}
                    className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                      fromId === w.id
                        ? "bg-slate-900 text-white"
                        : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                    }`}
                  >
                    {w.name} ({formatRupiah(walletBalances.get(w.id) ?? 0)})
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-semibold uppercase tracking-wide text-slate-500">
                Ke Dompet Tujuan
              </label>
              <div className="flex flex-wrap gap-1.5">
                {wallets
                  .filter((w) => w.id !== fromId)
                  .map((w) => (
                    <button
                      key={w.id}
                      type="button"
                      onClick={() => setToId(w.id)}
                      className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                        toId === w.id
                          ? "bg-sky-600 text-white"
                          : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                      }`}
                    >
                      {w.name} ({formatRupiah(walletBalances.get(w.id) ?? 0)})
                    </button>
                  ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-semibold uppercase tracking-wide text-slate-500">
                Nominal Pindah / Top-Up (Rp)
              </label>
              <div className="relative">
                <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-base font-bold text-slate-400">
                  Rp
                </span>
                <input
                  type="text"
                  inputMode="numeric"
                  autoFocus
                  value={transferAmountText}
                  onChange={(e) =>
                    setTransferAmountText(formatNumberInput(e.target.value))
                  }
                  placeholder="0"
                  className="w-full rounded-2xl border border-slate-200 bg-slate-50 py-3.5 pl-12 pr-4 text-xl font-extrabold tabular-nums text-slate-900 placeholder:text-slate-300 focus:border-sky-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-sky-500/20"
                />
              </div>
              <div className="flex flex-wrap gap-1.5 pt-1">
                {QUICK_TRANSFER_AMOUNTS.map((val) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() =>
                      setTransferAmountText(
                        formatNumberInput(String(transferAmount + val))
                      )
                    }
                    className="rounded-xl bg-slate-100 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-200"
                  >
                    +{val / 1000}rb
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-semibold uppercase tracking-wide text-slate-500">
                Biaya Admin (Opsional)
              </label>
              <div className="flex items-center gap-2">
                <div className="relative flex-1">
                  <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">
                    Rp
                  </span>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={adminFeeText}
                    onChange={(e) =>
                      setAdminFeeText(formatNumberInput(e.target.value))
                    }
                    placeholder="0"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-3 text-base sm:text-sm font-bold tabular-nums text-slate-900 focus:border-sky-500 focus:bg-white focus:outline-none"
                  />
                </div>
                {QUICK_ADMIN_FEES.map((fee) => (
                  <button
                    key={fee}
                    type="button"
                    onClick={() =>
                      setAdminFeeText(
                        fee === 0 ? "" : formatNumberInput(String(fee))
                      )
                    }
                    className="rounded-xl bg-slate-100 px-2.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-200"
                  >
                    {fee === 0 ? "Gratis" : `${fee / 1000}rb`}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-semibold uppercase tracking-wide text-slate-500">
                Catatan (Opsional)
              </label>
              <input
                type="text"
                value={transferNote}
                onChange={(e) => setTransferNote(e.target.value)}
                placeholder="Misal: Top-up buat jajan minggu ini"
                className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-base sm:text-sm text-slate-900 placeholder:text-slate-400 focus:border-sky-500 focus:bg-white focus:outline-none"
              />
            </div>

            {fromWallet && toWallet && transferAmount > 0 && (
              <div className="rounded-2xl border border-sky-200 bg-sky-50/70 p-3 text-xs space-y-1">
                <div className="flex items-center justify-between">
                  <span className="text-slate-600">{fromWallet.name} nanti:</span>
                  <strong className="tabular-nums text-slate-900">
                    {formatRupiah(fromCurrentBal - transferAmount - transferFee)}
                  </strong>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-600">{toWallet.name} nanti:</span>
                  <strong className="tabular-nums text-slate-900">
                    {formatRupiah(toCurrentBal + transferAmount)}
                  </strong>
                </div>
                <p className="pt-1 text-[11px] text-sky-800">
                  Sisa Uang Aman Jajan tidak berkurang
                  {transferFee > 0
                    ? ` (hanya terpotong biaya admin ${formatRupiah(transferFee)})`
                    : ""}
                  .
                </p>
              </div>
            )}

            {error && (
              <div className="rounded-2xl bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700 ring-1 ring-rose-200">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-2xl bg-sky-600 py-3.5 text-base font-bold text-white shadow-sm transition hover:bg-sky-700 active:scale-[0.99] disabled:opacity-50"
            >
              {submitting ? "Memindahkan..." : "Pindahkan Saldo"}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
