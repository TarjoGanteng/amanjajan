"use client";

import { Share, Smartphone, X, MoreVertical, Download } from "lucide-react";

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

interface InstallGuideModalProps {
  open: boolean;
  onClose: () => void;
  deferredPrompt: BeforeInstallPromptEvent | null;
  onTriggerInstall: () => Promise<void>;
}

export function InstallGuideModal({
  open,
  onClose,
  deferredPrompt,
  onTriggerInstall,
}: InstallGuideModalProps) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/50 p-0 sm:p-4 backdrop-blur-xs">
      <div className="w-full max-w-md rounded-t-3xl sm:rounded-3xl bg-white p-6 shadow-2xl space-y-5 max-h-[90dvh] overflow-y-auto pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-700">
              <Smartphone className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900">
                Pasang AmanJajan di HP
              </h2>
              <p className="text-xs text-slate-500">
                Berfungsi seperti aplikasi asli di Android &amp; iPhone
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup panduan"
            className="rounded-full p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {deferredPrompt && (
          <button
            type="button"
            onClick={onTriggerInstall}
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-600 py-3.5 text-sm font-semibold text-white shadow-sm hover:bg-emerald-700"
          >
            <Download className="h-4 w-4" />
            Install Langsung Sekarang
          </button>
        )}

        <div className="space-y-3">
          <div className="rounded-2xl border border-slate-200 p-4 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-sm font-bold text-slate-900">
                Android (Google Chrome)
              </span>
              <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                Direkomendasikan
              </span>
            </div>
            <ol className="list-decimal list-inside space-y-1.5 text-sm text-slate-600">
              <li>Buka link aplikasi ini di browser <strong>Chrome</strong>.</li>
              <li className="flex flex-wrap items-center gap-1">
                <span>Tap menu titik tiga</span>
                <span className="inline-flex items-center rounded bg-slate-100 px-1.5 py-0.5 text-xs font-semibold text-slate-800">
                  <MoreVertical className="h-3.5 w-3.5" />
                </span>
                <span>di pojok kanan atas.</span>
              </li>
              <li>
                Pilih <strong>Install app</strong> atau{" "}
                <strong>Tambahkan ke layar utama</strong>.
              </li>
            </ol>
          </div>

          <div className="rounded-2xl border border-slate-200 p-4 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-sm font-bold text-slate-900">
                iPhone / iOS (Safari)
              </span>
              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
                Wajib Safari
              </span>
            </div>
            <ol className="list-decimal list-inside space-y-1.5 text-sm text-slate-600">
              <li>Buka link aplikasi ini menggunakan <strong>Safari</strong>.</li>
              <li className="flex flex-wrap items-center gap-1">
                <span>Tap tombol Share</span>
                <span className="inline-flex items-center rounded bg-slate-100 px-1.5 py-0.5 text-xs font-semibold text-slate-800">
                  <Share className="h-3.5 w-3.5" />
                </span>
                <span>di bagian bawah layar.</span>
              </li>
              <li>
                Pilih <strong>Add to Home Screen</strong> (Tambahkan ke Layar
                Utama), lalu tap <strong>Add</strong>.
              </li>
            </ol>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="w-full rounded-2xl bg-slate-100 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-200"
        >
          Mengerti
        </button>
      </div>
    </div>
  );
}
