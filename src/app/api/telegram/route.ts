import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { fsDeleteDoc, fsGetDoc, fsSetDoc } from "@/lib/firebase-admin";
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

  try {
    if (update.update_id !== undefined) {
      const dedupPath = `processed_tg_updates/${update.update_id}`;
      const existing = await fsGetDoc(dedupPath);
      if (existing) {
        return NextResponse.json({ ok: true });
      }
      await fsSetDoc(dedupPath, {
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

    if (rawText.startsWith("/start")) {
      const parts = rawText.split(/\s+/);
      const code = parts[1]?.trim();

      if (!code) {
        const existingLink = await fsGetDoc(`telegram_links/${chatIdStr}`);
        if (existingLink?.userId) {
          await sendTelegramMessage(
            chatIdStr,
            "Halo! Akun Telegram Anda sudah terhubung dengan AmanJajan.\n\nLangsung ketik saja pengeluaran/pemasukan Anda, misalnya:\n• makan 20 ribu\n• kopi 18rb\n• gajian 3,5 juta\n• cek sisa"
          );
        } else {
          await sendTelegramMessage(
            chatIdStr,
            'Selamat datang di Bot AmanJajan!\n\nUntuk menghubungkan akun Anda:\n1. Buka aplikasi web AmanJajan\n2. Tap tombol "Bot" di pojok kanan atas\n3. Pilih Telegram → klik "Buat Link Hubungkan Telegram"'
          );
        }
        return NextResponse.json({ ok: true });
      }

      const tokenPath = `telegram_link_tokens/${code}`;
      const tokenData = await fsGetDoc(tokenPath);

      if (!tokenData?.userId) {
        await sendTelegramMessage(
          chatIdStr,
          "Kode tautan tidak ditemukan atau sudah kedaluwarsa. Silakan buat link baru dari aplikasi web AmanJajan."
        );
        return NextResponse.json({ ok: true });
      }

      const expiresAt = String(tokenData.expiresAt ?? "");
      if (new Date(expiresAt).getTime() < Date.now()) {
        await fsDeleteDoc(tokenPath);
        await sendTelegramMessage(
          chatIdStr,
          "Kode tautan sudah kedaluwarsa (lewat 15 menit). Silakan klik ulang tombol hubungkan di aplikasi web AmanJajan."
        );
        return NextResponse.json({ ok: true });
      }

      const userId = String(tokenData.userId);
      const prefPath = `users/${userId}/settings/preferences`;
      const prefData = await fsGetDoc(prefPath);
      const previousChatId = prefData?.telegramChatId
        ? String(prefData.telegramChatId)
        : null;

      const label = buildTelegramLabel(msg.from, msg.chat.id);
      const nowIso = new Date().toISOString();

      await Promise.all([
        previousChatId && previousChatId !== chatIdStr
          ? fsDeleteDoc(`telegram_links/${previousChatId}`)
          : Promise.resolve(),
        fsSetDoc(`telegram_links/${chatIdStr}`, {
          userId,
          email: tokenData.email ?? null,
          label,
          linkedAt: nowIso,
        }),
        fsSetDoc(
          prefPath,
          {
            telegramChatId: chatIdStr,
            telegramLabel: label,
            updated_at: nowIso,
          },
          true
        ),
        fsDeleteDoc(tokenPath),
      ]);

      await sendTelegramMessage(
        chatIdStr,
        `✅ Akun AmanJajan berhasil terhubung (${label})!\n\nSekarang Anda tinggal ketik santai di sini, contoh:\n• makan 20 ribu\n• es kopi 18rb\n• gajian 3,5 juta\n• bayar kos 950rb wajib\n• cek sisa`
      );
      return NextResponse.json({ ok: true });
    }

    if (rawText === "/unlink" || rawText === "/putus") {
      const linkData = await fsGetDoc(`telegram_links/${chatIdStr}`);
      if (linkData?.userId) {
        const uid = String(linkData.userId);
        await Promise.all([
          fsDeleteDoc(`telegram_links/${chatIdStr}`),
          fsSetDoc(
            `users/${uid}/settings/preferences`,
            {
              telegramChatId: null,
              telegramLabel: null,
              updated_at: new Date().toISOString(),
            },
            true
          ),
        ]);
      }
      await sendTelegramMessage(
        chatIdStr,
        "Koneksi Telegram dengan akun AmanJajan sudah diputuskan."
      );
      return NextResponse.json({ ok: true });
    }

    const linkData = await fsGetDoc(`telegram_links/${chatIdStr}`);
    if (!linkData?.userId) {
      await sendTelegramMessage(
        chatIdStr,
        'Akun Telegram Anda belum terhubung ke AmanJajan.\n\nBuka aplikasi web AmanJajan → tap tombol "Bot" di pojok kanan atas → klik "Buat Link Hubungkan Telegram".'
      );
      return NextResponse.json({ ok: true });
    }

    const userId = String(linkData.userId);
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
