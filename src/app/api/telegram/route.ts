import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { getAdminDb } from "@/lib/firebase-admin";
import { processNaturalFinanceCommandForUser } from "@/lib/server-finance";
import { sendTelegramMessage } from "@/lib/telegram";

interface TelegramUser {
  id: number;
  first_name?: string;
  last_name?: string;
  username?: string;
}

interface TelegramMessage {
  message_id: number;
  from?: TelegramUser;
  chat: {
    id: number;
    type: string;
  };
  text?: string;
}

interface TelegramUpdate {
  update_id?: number;
  message?: TelegramMessage;
}

function verifyTelegramSecret(request: Request): boolean {
  const expected = process.env.TELEGRAM_WEBHOOK_SECRET?.trim();
  if (!expected) return true;

  const received = request.headers.get("x-telegram-bot-api-secret-token") ?? "";
  if (expected.length !== received.length) return false;
  return crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(received));
}

function buildTelegramLabel(from?: TelegramUser, chatId?: number): string {
  if (from?.username) return `@${from.username}`;
  const fullName = [from?.first_name, from?.last_name]
    .filter(Boolean)
    .join(" ")
    .trim();
  if (fullName) return fullName;
  return `Chat ${chatId ?? ""}`.trim();
}

export async function POST(request: Request) {
  if (!verifyTelegramSecret(request)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  let update: TelegramUpdate;
  try {
    update = (await request.json()) as TelegramUpdate;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const msg = update.message;
  if (!msg || !msg.chat?.id) {
    return NextResponse.json({ ok: true });
  }

  const chatIdStr = String(msg.chat.id);
  const db = getAdminDb();

  try {
    // Cegah proses ulang jika Telegram mengulang pengiriman update_id
    if (update.update_id !== undefined) {
      const dedupRef = db.doc(`processed_tg_updates/${update.update_id}`);
      const dedupSnap = await dedupRef.get();
      if (dedupSnap.exists) {
        return NextResponse.json({ ok: true });
      }
      await dedupRef.set({
        chatId: chatIdStr,
        processedAt: new Date().toISOString(),
      });
    }

    const rawText = msg.text?.trim() ?? "";
    if (!rawText) {
      await sendTelegramMessage(
        chatIdStr,
        'Saat ini AmanJajan baru membaca pesan teks ya. Contoh ketik:\n• "makan 20 ribu"\n• "gajian 3,5 juta"\n• "cek sisa"'
      );
      return NextResponse.json({ ok: true });
    }

    // Tangani perintah /start atau /start <kode>
    if (rawText.startsWith("/start")) {
      const parts = rawText.split(/\s+/);
      const code = parts[1]?.trim();

      if (!code) {
        const existingLink = await db.doc(`telegram_links/${chatIdStr}`).get();
        if (existingLink.exists && existingLink.data()?.userId) {
          await sendTelegramMessage(
            chatIdStr,
            "Halo! Akun Telegram Anda sudah terhubung dengan AmanJajan.\n\nLangsung ketik saja pengeluaran/pemasukan Anda, misalnya:\n• makan 20 ribu\n• kopi 18rb\n• gajian 3,5 juta\n• cek sisa"
          );
        } else {
          await sendTelegramMessage(
            chatIdStr,
            'Selamat datang di Bot AmanJajan!\n\nUntuk menghubungkan akun Anda:\n1. Buka aplikasi web AmanJajan\n2. Tap tombol "Bot" di pojok kanan atas\n3. Pilih Telegram → klik "Hubungkan Telegram Sekarang"'
          );
        }
        return NextResponse.json({ ok: true });
      }

      const tokenRef = db.doc(`telegram_link_tokens/${code}`);
      const tokenSnap = await tokenRef.get();

      if (!tokenSnap.exists) {
        await sendTelegramMessage(
          chatIdStr,
          "Kode tautan tidak ditemukan atau sudah kedaluwarsa. Silakan buat link baru dari aplikasi web AmanJajan."
        );
        return NextResponse.json({ ok: true });
      }

      const tokenData = tokenSnap.data() as {
        userId: string;
        email?: string | null;
        expiresAt: string;
      };

      if (new Date(tokenData.expiresAt).getTime() < Date.now()) {
        await tokenRef.delete();
        await sendTelegramMessage(
          chatIdStr,
          "Kode tautan sudah kedaluwarsa (lewat 15 menit). Silakan klik ulang tombol hubungkan di aplikasi web AmanJajan."
        );
        return NextResponse.json({ ok: true });
      }

      const prefRef = db.doc(`users/${tokenData.userId}/settings/preferences`);
      const prefSnap = await prefRef.get();
      const previousChatId = prefSnap.exists
        ? (prefSnap.data()?.telegramChatId as string | undefined)
        : undefined;

      const label = buildTelegramLabel(msg.from, msg.chat.id);
      const nowIso = new Date().toISOString();

      const batch = db.batch();
      if (previousChatId && previousChatId !== chatIdStr) {
        batch.delete(db.doc(`telegram_links/${previousChatId}`));
      }
      batch.set(db.doc(`telegram_links/${chatIdStr}`), {
        userId: tokenData.userId,
        email: tokenData.email ?? null,
        label,
        linkedAt: nowIso,
      });
      batch.set(
        prefRef,
        {
          telegramChatId: chatIdStr,
          telegramLabel: label,
          updated_at: nowIso,
        },
        { merge: true }
      );
      batch.delete(tokenRef);

      await batch.commit();

      await sendTelegramMessage(
        chatIdStr,
        `✅ Akun AmanJajan berhasil terhubung (${label})!\n\nSekarang Anda tinggal ketik santai di sini, contoh:\n• makan 20 ribu\n• es kopi 18rb\n• gajian 3,5 juta\n• bayar kos 950rb wajib\n• cek sisa`
      );
      return NextResponse.json({ ok: true });
    }

    // Tangani perintah putus koneksi dari Telegram
    if (rawText === "/unlink" || rawText === "/putus") {
      const linkRef = db.doc(`telegram_links/${chatIdStr}`);
      const linkSnap = await linkRef.get();
      if (linkSnap.exists && linkSnap.data()?.userId) {
        const uid = String(linkSnap.data()?.userId);
        const batch = db.batch();
        batch.delete(linkRef);
        batch.set(
          db.doc(`users/${uid}/settings/preferences`),
          {
            telegramChatId: null,
            telegramLabel: null,
            updated_at: new Date().toISOString(),
          },
          { merge: true }
        );
        await batch.commit();
      }
      await sendTelegramMessage(
        chatIdStr,
        "Koneksi Telegram dengan akun AmanJajan sudah diputuskan."
      );
      return NextResponse.json({ ok: true });
    }

    // Cek apakah chatId sudah tertaut ke user
    const linkSnap = await db.doc(`telegram_links/${chatIdStr}`).get();
    if (!linkSnap.exists || !linkSnap.data()?.userId) {
      await sendTelegramMessage(
        chatIdStr,
        'Akun Telegram Anda belum terhubung ke AmanJajan.\n\nBuka aplikasi web AmanJajan → tap tombol "Bot" di pojok kanan atas → klik "Hubungkan Telegram".'
      );
      return NextResponse.json({ ok: true });
    }

    const userId = String(linkSnap.data()?.userId);
    const reply = await processNaturalFinanceCommandForUser(userId, rawText);
    await sendTelegramMessage(chatIdStr, reply);
  } catch (err) {
    console.error("Error memproses update Telegram:", err);
    await sendTelegramMessage(
      chatIdStr,
      "Maaf, terjadi kendala saat memproses pesan Anda. Coba lagi sebentar ya."
    ).catch(() => undefined);
  }

  return NextResponse.json({ ok: true });
}
