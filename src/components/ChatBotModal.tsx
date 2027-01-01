"use client";

import { useState, type FormEvent } from "react";
import {
  CheckCircle2,
  ExternalLink,
  MessageCircle,
  Send,
  Unlink,
  X,
} from "lucide-react";

interface ChatBotModalProps {
  open: boolean;
  isDemoMode: boolean;
  linkedWaPhone: string | null;
  linkedTelegramLabel: string | null;
  getIdToken: () => Promise<string | null>;
  onWaChange: (displayPhone: string | null) => void;
  onTelegramChange: (label: string | null) => void;
  onClose: () => void;
}

export function ChatBotModal({
  open,
  isDemoMode,
  linkedWaPhone,
  linkedTelegramLabel,
  getIdToken,
  onWaChange,
  onTelegramChange,
  onClose,
}: ChatBotModalProps) {
  const [channel, setChannel] = useState<"telegram" | "whatsapp">("telegram");

  // Telegram states
  const [tgConnectUrl, setTgConnectUrl] = useState<string | null>(null);
  const [tgBotUsername, setTgBotUsername] = useState<string | null>(null);
  const [tgWebhookSynced, setTgWebhookSynced] = useState<boolean | null>(null);

  // WhatsApp states
  const [phoneInput, setPhoneInput] = useState("");

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  if (!open) return null;

  async function handleGenerateTelegramLink() {
    setError(null);
    setSuccess(null);

    if (isDemoMode) {
      setError(
        "Silakan login dengan akun Google atau Email terlebih dahulu untuk menghubungkan Telegram."
      );
      return;
    }

    setLoading(true);
    try {
      const token = await getIdToken();
      if (!token) throw new Error("Sesi login tidak ditemukan.");

      const res = await fetch("/api/telegram/link", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      const data = (await res.json().catch(() => null)) as {
        connectUrl?: string;
        botUsername?: string;
        webhookSynced?: boolean;
        error?: string;
      } | null;

      if (!res.ok || !data?.connectUrl) {
        throw new Error(
          data?.error || `Gagal membuat link Telegram (HTTP ${res.status}).`
        );
      }

      setTgConnectUrl(data.connectUrl);
      setTgBotUsername(data.botUsername ?? null);
      setTgWebhookSynced(Boolean(data.webhookSynced));
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Gagal membuat link Telegram."
      );
    } finally {
      setLoading(false);
    }
  }

  async function handleUnlinkTelegram() {
    setError(null);
    setSuccess(null);
    setLoading(true);
    try {
      const token = await getIdToken();
      if (!token) throw new Error("Sesi login tidak ditemukan.");

      const res = await fetch("/api/telegram/link", {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });

      if (!res.ok) {
        const data = (await res.json().catch(() => null)) as {
          error?: string;
        } | null;
        throw new Error(data?.error || "Gagal memutuskan Telegram.");
      }

      onTelegramChange(null);
      setTgConnectUrl(null);
      setSuccess("Koneksi Telegram berhasil diputuskan.");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Gagal memutuskan Telegram."
      );
    } finally {
      setLoading(false);
    }
  }

  async function handleSaveWa(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    if (isDemoMode) {
      setError(
        "Silakan login dengan akun Google atau Email terlebih dahulu untuk menghubungkan WhatsApp."
      );
      return;
    }

    setLoading(true);
    try {
      const token = await getIdToken();
      if (!token) throw new Error("Sesi login tidak ditemukan.");

      const res = await fetch("/api/whatsapp/link", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ phone: phoneInput }),
      });

      const data = (await res.json().catch(() => null)) as {
        displayPhone?: string;
        error?: string;
      } | null;

      if (!res.ok || !data) {
        throw new Error(
          data?.error || `Gagal menyimpan nomor WhatsApp (HTTP ${res.status}).`
        );
      }

      onWaChange(data.displayPhone ?? null);
      setPhoneInput("");
      setSuccess("Nomor WhatsApp berhasil dihubungkan ke akun Anda!");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Gagal menghubungkan WhatsApp."
      );
    } finally {
      setLoading(false);
    }
  }

  async function handleUnlinkWa() {
    setError(null);
    setSuccess(null);
    setLoading(true);
    try {
      const token = await getIdToken();
      if (!token) throw new Error("Sesi login tidak ditemukan.");

      const res = await fetch("/api/whatsapp/link", {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });

      if (!res.ok) {
        const data = (await res.json().catch(() => null)) as {
          error?: string;
        } | null;
        throw new Error(data?.error || "Gagal memutuskan nomor WhatsApp.");
      }

      onWaChange(null);
      setSuccess("Nomor WhatsApp berhasil diputuskan.");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Gagal memutuskan nomor WhatsApp."
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/50 p-0 sm:p-4 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget && !loading) onClose();
      }}
    >
      <div className="w-full max-w-md rounded-t-3xl sm:rounded-3xl bg-white p-6 shadow-2xl space-y-4 max-h-[90dvh] overflow-y-auto pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-700">
              <MessageCircle className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900">
                Catat via Chat Bot
              </h2>
              <p className="text-xs text-slate-500">
                Ketik santai di chat, otomatis masuk &amp; hitung sisa uang
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup"
            className="rounded-full p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Channel Switcher */}
        <div className="grid grid-cols-2 rounded-2xl bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => {
              setChannel("telegram");
              setError(null);
              setSuccess(null);
            }}
            className={`flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-bold transition ${
              channel === "telegram"
                ? "bg-white text-slate-900 shadow-xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <Send className="h-3.5 w-3.5 text-sky-600" />
            <span>Telegram</span>
            {linkedTelegramLabel && (
              <span className="h-2 w-2 rounded-full bg-emerald-500" />
            )}
          </button>
          <button
            type="button"
            onClick={() => {
              setChannel("whatsapp");
              setError(null);
              setSuccess(null);
            }}
            className={`flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-bold transition ${
              channel === "whatsapp"
                ? "bg-white text-slate-900 shadow-xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <MessageCircle className="h-3.5 w-3.5 text-emerald-600" />
            <span>WhatsApp</span>
            {linkedWaPhone && (
              <span className="h-2 w-2 rounded-full bg-emerald-500" />
            )}
          </button>
        </div>

        {channel === "telegram" ? (
          <div className="space-y-3">
            {linkedTelegramLabel ? (
              <div className="flex items-center justify-between gap-2 rounded-2xl bg-emerald-50 p-3.5 ring-1 ring-emerald-200">
                <div className="flex items-center gap-2 min-w-0">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                  <div className="min-w-0">
                    <p className="text-[11px] font-medium text-emerald-700">
                      Telegram terhubung
                    </p>
                    <p className="truncate text-sm font-bold text-emerald-950">
                      {linkedTelegramLabel}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={loading}
                  onClick={handleUnlinkTelegram}
                  className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-white px-2.5 py-1.5 text-xs font-semibold text-rose-600 ring-1 ring-rose-200 hover:bg-rose-50 disabled:opacity-50"
                >
                  <Unlink className="h-3.5 w-3.5" />
                  Putuskan
                </button>
              </div>
            ) : (
              <div className="rounded-2xl bg-sky-50 p-3.5 text-xs text-sky-900 ring-1 ring-sky-200">
                <p className="font-bold">Gratis &amp; Praktis (Direkomendasikan)</p>
                <p className="mt-1 text-sky-800">
                  Tidak perlu nomor kedua atau verifikasi Meta. Klik tombol di
                  bawah lalu tekan <strong>Start</strong> di Telegram.
                </p>
              </div>
            )}

            {!tgConnectUrl ? (
              <button
                type="button"
                disabled={loading || isDemoMode}
                onClick={handleGenerateTelegramLink}
                className="flex w-full items-center justify-center gap-2 rounded-2xl bg-sky-600 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-sky-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Send className="h-4 w-4" />
                {loading
                  ? "Menyiapkan Link..."
                  : linkedTelegramLabel
                    ? "Tautkan Ulang / Ganti Akun Telegram"
                    : "Buat Link Hubungkan Telegram"}
              </button>
            ) : (
              <div className="space-y-2.5 rounded-2xl border border-sky-200 bg-sky-50/70 p-4">
                <p className="text-xs font-semibold text-slate-700">
                  Link siap (berlaku 15 menit):
                </p>
                <a
                  href={tgConnectUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-sky-600 py-3 text-sm font-bold text-white shadow-sm hover:bg-sky-700"
                >
                  <ExternalLink className="h-4 w-4" />
                  Buka {tgBotUsername ? `@${tgBotUsername}` : "Bot"} &amp; Tekan Start
                </a>
                {tgWebhookSynced === false && (
                  <p className="text-[11px] text-amber-700">
                    Catatan: Webhook Telegram otomatis aktif setelah dibuka dari
                    domain HTTPS Vercel.
                  </p>
                )}
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-3">
            {linkedWaPhone && (
              <div className="flex items-center justify-between gap-2 rounded-2xl bg-emerald-50 p-3.5 ring-1 ring-emerald-200">
                <div className="flex items-center gap-2 min-w-0">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                  <div className="min-w-0">
                    <p className="text-[11px] font-medium text-emerald-700">
                      WhatsApp terhubung
                    </p>
                    <p className="truncate text-sm font-bold text-emerald-950">
                      {linkedWaPhone}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={loading}
                  onClick={handleUnlinkWa}
                  className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-white px-2.5 py-1.5 text-xs font-semibold text-rose-600 ring-1 ring-rose-200 hover:bg-rose-50 disabled:opacity-50"
                >
                  <Unlink className="h-3.5 w-3.5" />
                  Putuskan
                </button>
              </div>
            )}

            <form onSubmit={handleSaveWa} className="space-y-3">
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold uppercase tracking-wide text-slate-500">
                  {linkedWaPhone
                    ? "Ganti Nomor WhatsApp"
                    : "Nomor WhatsApp Anda"}
                </label>
                <input
                  type="tel"
                  required
                  value={phoneInput}
                  onChange={(e) => setPhoneInput(e.target.value)}
                  placeholder="Contoh: 081234567890"
                  className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-base text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                />
                <p className="text-[11px] text-slate-500">
                  Memerlukan setup webhook WhatsApp Cloud API di Meta
                  Developers.
                </p>
              </div>

              <button
                type="submit"
                disabled={loading || isDemoMode}
                className="w-full rounded-2xl bg-emerald-600 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {loading
                  ? "Menyimpan..."
                  : linkedWaPhone
                    ? "Simpan Nomor Baru"
                    : "Hubungkan Nomor WhatsApp"}
              </button>
            </form>
          </div>
        )}

        {error && (
          <div className="rounded-2xl bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700 ring-1 ring-rose-200">
            {error}
          </div>
        )}

        {success && (
          <div className="rounded-2xl bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-800 ring-1 ring-emerald-200">
            {success}
          </div>
        )}

        <div className="rounded-2xl bg-slate-50 p-3.5 text-xs text-slate-600 space-y-1.5">
          <p className="font-bold text-slate-800">Contoh pesan di chat:</p>
          <ul className="space-y-1 list-disc list-inside">
            <li>
              <code>beli makan 20 rb pakai dana</code> — catat jajan per dompet
            </li>
            <li>
              <code>dapet duit 2 jt</code> — tambah pemasukan
            </li>
            <li>
              <code>pindah bca 100 rb ke shopeepay</code> — top-up antar dompet
            </li>
            <li>
              <code>📸 Kirim Foto SS Saldo / Bukti Bayar</code> — rekonsiliasi otomatis (Telegram)
            </li>
            <li>
              <code>cek sisa</code> — lihat ringkasan dompet &amp; jatah harian
            </li>
          </ul>
        </div>
      </div>
    </div>
  );
}
