import crypto from "node:crypto";
import { NextResponse } from "next/server";
import {
  fsAddDoc,
  fsDeleteDoc,
  fsGetDoc,
  fsSetDoc,
} from "@/lib/firebase-admin";
import {
  computeFinanceSummary,
  computeWalletBalances,
  formatRupiah,
} from "@/lib/format";
import {
  parseFinanceScreenshot,
  type ParsedScreenshotItem,
} from "@/lib/gemini-parser";
import {
  buildWalletSummaryText,
  loadUserFinanceSnapshot,
  processNaturalFinanceCommandForUser,
} from "@/lib/server-finance";
import {
  answerTelegramCallback,
  downloadTelegramFileAsBase64,
  editTelegramMessage,
  sendTelegramMessage,
  type TelegramInlineKeyboardMarkup,
} from "@/lib/telegram";
import {
  getDefaultWallet,
  guessWalletCategory,
  matchWalletByName,
} from "@/lib/wallets";

interface TelegramUser {
  id: number;
  first_name?: string;
  last_name?: string;
  username?: string;
}

interface TelegramPhotoSize {
  file_id: string;
  width: number;
  height: number;
}

interface TelegramDocument {
  file_id: string;
  mime_type?: string;
}

interface TelegramMessage {
  message_id: number;
  from?: TelegramUser;
  chat: {
    id: number;
    type: string;
  };
  text?: string;
  caption?: string;
  photo?: TelegramPhotoSize[];
  document?: TelegramDocument;
}

interface TelegramCallbackQuery {
  id: string;
  from: TelegramUser;
  message?: TelegramMessage;
  data?: string;
}

interface TelegramUpdate {
  update_id?: number;
  message?: TelegramMessage;
  callback_query?: TelegramCallbackQuery;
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

async function handleScreenshotPhoto(
  chatIdStr: string,
  userId: string,
  fileId: string,
  caption?: string
): Promise<void> {
  const [{ base64, mimeType }, snapshot] = await Promise.all([
    downloadTelegramFileAsBase64(fileId),
    loadUserFinanceSnapshot(userId),
  ]);

  const { wallets, transactions, obligations, targetDays } = snapshot;

  const parsed = await parseFinanceScreenshot({
    imageBase64: base64,
    mimeType,
    caption,
    walletNames: wallets.map((w) => w.name),
  });

  if (parsed.kind === "unknown") {
    await sendTelegramMessage(
      chatIdStr,
      `Maaf, gambar ini belum bisa saya baca sebagai saldo atau bukti transaksi.\n\nTips: kirim screenshot layar Info Saldo (BCA Mobile / DANA / ShopeePay) atau bukti bayar QRIS yang angkanya jelas ya.`
    );
    return;
  }

  const actionId = crypto.randomBytes(6).toString("hex");
  const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();

  // 1. SCREENSHOT LAYAR SALDO (REKONSILIASI)
  if (parsed.kind === "balance_screen" && parsed.balanceAmount !== null) {
    const ssBalance = parsed.balanceAmount;
    const detectedName = parsed.detectedWalletName || "Dompet Baru";
    const matchedWallet = matchWalletByName(wallets, parsed.detectedWalletName);

    // Jika dompet belum ada di daftar user -> tawarkan buat dompet baru
    if (!matchedWallet) {
      const isFirstWallet = wallets.length === 0;
      const legacyTotal = isFirstWallet
        ? computeFinanceSummary(transactions, obligations, targetDays).currentBalance
        : 0;

      await fsSetDoc(`pending_bot_actions/${actionId}`, {
        type: "create_wallet_balance",
        userId,
        chatId: chatIdStr,
        walletName: detectedName,
        targetBalance: ssBalance,
        expiresAt,
      });

      const extraNote =
        isFirstWallet && legacyTotal !== 0
          ? `\n(Saldo tercatat sebelumnya ${formatRupiah(legacyTotal)} akan disesuaikan menjadi ${formatRupiah(ssBalance)})`
          : "";

      const keyboard: TelegramInlineKeyboardMarkup = {
        inline_keyboard: [
          [
            {
              text: `➕ Buat "${detectedName}" (${formatRupiah(ssBalance)})`,
              callback_data: `act:${actionId}:create`,
            },
          ],
          [{ text: "❌ Batal", callback_data: `act:${actionId}:cancel` }],
        ],
      };

      await sendTelegramMessage(
        chatIdStr,
        [
          `📸 Terbaca dari Screenshot (${detectedName}):`,
          `Saldo di SS: ${formatRupiah(ssBalance)}`,
          "",
          `Dompet "${detectedName}" belum ada di daftar Dompet Saya.${extraNote}`,
          "Mau saya buatkan dompetnya sekarang?",
        ].join("\n"),
        keyboard
      );
      return;
    }

    // Dompet ditemukan -> hitung selisihnya
    const walletBalances = computeWalletBalances(wallets, transactions);
    const currentWalletBal = walletBalances.get(matchedWallet.id) ?? 0;
    const diff = ssBalance - currentWalletBal;

    if (diff === 0) {
      await sendTelegramMessage(
        chatIdStr,
        `✅ Mantap! Saldo ${matchedWallet.name} (${formatRupiah(ssBalance)}) sudah sama persis dengan catatan AmanJajan.`
      );
      return;
    }

    await fsSetDoc(`pending_bot_actions/${actionId}`, {
      type: "reconcile_balance",
      userId,
      chatId: chatIdStr,
      walletId: matchedWallet.id,
      walletName: matchedWallet.name,
      targetBalance: ssBalance,
      diff,
      expiresAt,
    });

    if (diff < 0) {
      const absDiff = Math.abs(diff);
      const keyboard: TelegramInlineKeyboardMarkup = {
        inline_keyboard: [
          [
            {
              text: `🍔 Catat ${formatRupiah(absDiff)} sbg Jajan (${matchedWallet.name})`,
              callback_data: `act:${actionId}:jajan`,
            },
          ],
          [
            {
              text: `⚖️ Sesuaikan Saldo ${matchedWallet.name} Saja`,
              callback_data: `act:${actionId}:adjust`,
            },
          ],
          [{ text: "❌ Batal", callback_data: `act:${actionId}:cancel` }],
        ],
      };

      await sendTelegramMessage(
        chatIdStr,
        [
          `📸 Terbaca dari Screenshot (${matchedWallet.name}):`,
          `• Tercatat: ${formatRupiah(currentWalletBal)}`,
          `• Saldo di SS: ${formatRupiah(ssBalance)}`,
          `• Selisih: -${formatRupiah(absDiff)} (ada pengeluaran belum tercatat)`,
          "",
          "Pilih tindakan di bawah:",
        ].join("\n"),
        keyboard
      );
      return;
    }

    // diff > 0 (lebih besar, misal pembulatan atau uang masuk)
    const keyboard: TelegramInlineKeyboardMarkup = {
      inline_keyboard: [
        [
          {
            text: `⚖️ Sesuaikan Saldo Saja (+${formatRupiah(diff)})`,
            callback_data: `act:${actionId}:adjust`,
          },
        ],
        [
          {
            text: `💰 Catat sbg Uang Masuk (+${formatRupiah(diff)})`,
            callback_data: `act:${actionId}:income`,
          },
        ],
        [{ text: "❌ Batal", callback_data: `act:${actionId}:cancel` }],
      ],
    };

    await sendTelegramMessage(
      chatIdStr,
      [
        `📸 Terbaca dari Screenshot (${matchedWallet.name}):`,
        `• Tercatat: ${formatRupiah(currentWalletBal)}`,
        `• Saldo di SS: ${formatRupiah(ssBalance)}`,
        `• Selisih: +${formatRupiah(diff)} (bisa karena pembulatan atau uang masuk)`,
        "",
        "Pilih tindakan di bawah:",
      ].join("\n"),
      keyboard
    );
    return;
  }

  // 2. SCREENSHOT BUKTI BAYAR / DAFTAR MUTASI
  const actionableItems = parsed.items.filter((i) => !i.is_topup_or_internal);
  const skippedTopups = parsed.items.filter((i) => i.is_topup_or_internal);

  if (actionableItems.length === 0) {
    if (skippedTopups.length > 0) {
      await sendTelegramMessage(
        chatIdStr,
        [
          `📸 Terdeteksi ${skippedTopups.length} transaksi Top-Up / pindah antar dompet:`,
          ...skippedTopups.map(
            (t) => `• ${t.title} (${formatRupiah(t.amount)})`
          ),
          "",
          'Transaksi top-up otomatis dilewati agar tidak terhitung jajan dobel. Kalau ingin mencatat pindah saldo, ketik misal: "top up dana 100 rb dari bca".',
        ].join("\n")
      );
      return;
    }

    await sendTelegramMessage(
      chatIdStr,
      "Tidak ada nominal transaksi yang terbaca jelas dari gambar ini. Coba kirim screenshot yang lebih jelas ya."
    );
    return;
  }

  const targetWallet =
    matchWalletByName(wallets, parsed.detectedWalletName) ??
    getDefaultWallet(wallets);
  const walletLabel = targetWallet?.name ?? "Dompet Utama";

  await fsSetDoc(`pending_bot_actions/${actionId}`, {
    type: "record_items",
    userId,
    chatId: chatIdStr,
    walletId: targetWallet?.id ?? null,
    walletName: walletLabel,
    itemsJson: JSON.stringify(actionableItems),
    expiresAt,
  });

  const itemLines = actionableItems.map((it) => {
    const sign = it.action === "income" ? "+" : "-";
    return `• ${it.title} (${sign}${formatRupiah(it.amount)})`;
  });

  const skippedNote =
    skippedTopups.length > 0
      ? `\nℹ️ ${skippedTopups.length} transaksi Top-Up e-wallet otomatis dilewati agar tidak dobel.`
      : "";

  const keyboard: TelegramInlineKeyboardMarkup = {
    inline_keyboard: [
      [
        {
          text: `✅ Simpan ${actionableItems.length} Transaksi (${walletLabel})`,
          callback_data: `act:${actionId}:save`,
        },
      ],
      [{ text: "❌ Batal", callback_data: `act:${actionId}:cancel` }],
    ],
  };

  await sendTelegramMessage(
    chatIdStr,
    [
      `📸 Terbaca dari Screenshot (${walletLabel}):`,
      ...itemLines,
      skippedNote,
      "",
      "Simpan transaksi di atas ke AmanJajan?",
    ]
      .filter((line) => line !== "")
      .join("\n"),
    keyboard
  );
}

async function handleCallbackQuery(cb: TelegramCallbackQuery): Promise<void> {
  const chatIdStr = cb.message?.chat?.id ? String(cb.message.chat.id) : "";
  const messageId = cb.message?.message_id;
  const data = cb.data ?? "";

  if (!chatIdStr || !messageId || !data.startsWith("act:")) {
    await answerTelegramCallback(cb.id);
    return;
  }

  const parts = data.split(":");
  const actionId = parts[1];
  const choice = parts[2];

  if (!actionId || !choice) {
    await answerTelegramCallback(cb.id, "Perintah tidak valid.");
    return;
  }

  const actionPath = `pending_bot_actions/${actionId}`;
  const pending = await fsGetDoc(actionPath);

  if (!pending || String(pending.chatId) !== chatIdStr) {
    await answerTelegramCallback(cb.id, "Konfirmasi sudah kedaluwarsa atau sudah diproses.");
    await editTelegramMessage(
      chatIdStr,
      messageId,
      "ℹ️ Konfirmasi ini sudah diproses atau kedaluwarsa."
    ).catch(() => undefined);
    return;
  }

  // Hapus draft segera agar tidak terjadi double-click
  await fsDeleteDoc(actionPath);

  if (
    pending.expiresAt &&
    new Date(String(pending.expiresAt)).getTime() < Date.now()
  ) {
    await answerTelegramCallback(cb.id, "Konfirmasi kedaluwarsa.");
    await editTelegramMessage(
      chatIdStr,
      messageId,
      "⌛ Konfirmasi sudah kedaluwarsa (lewat 15 menit). Kirim ulang screenshot jika masih ingin diproses."
    );
    return;
  }

  if (choice === "cancel") {
    await answerTelegramCallback(cb.id, "Dibatalkan.");
    await editTelegramMessage(
      chatIdStr,
      messageId,
      "❌ Dibatalkan. Tidak ada perubahan pada saldo Anda."
    );
    return;
  }

  const userId = String(pending.userId);
  const actionType = String(pending.type);
  const nowIso = new Date().toISOString();
  const headerLines: string[] = [];

  if (actionType === "create_wallet_balance" && choice === "create") {
    const walletName = String(pending.walletName ?? "Dompet Baru");
    const targetBalance = Number(pending.targetBalance ?? 0);
    const snapshot = await loadUserFinanceSnapshot(userId);
    const isFirstWallet = snapshot.wallets.length === 0;
    const legacyTotal = isFirstWallet
      ? computeFinanceSummary(
          snapshot.transactions,
          snapshot.obligations,
          snapshot.targetDays
        ).currentBalance
      : 0;
    const balanceDiff = isFirstWallet
      ? targetBalance - legacyTotal
      : targetBalance;

    const newWalletId = await fsAddDoc(`users/${userId}/wallets`, {
      name: walletName,
      category: guessWalletCategory(walletName),
      is_default: isFirstWallet,
      created_at: nowIso,
    });

    if (balanceDiff !== 0) {
      await fsAddDoc(`users/${userId}/transactions`, {
        type: "adjustment",
        amount: balanceDiff,
        title: `Saldo Awal ${walletName} (SS)`,
        category: "Penyesuaian Saldo",
        obligation_id: null,
        wallet_id: newWalletId,
        created_at: nowIso,
      });
    }

    headerLines.push(
      `✅ Dompet "${walletName}" berhasil dibuat dengan saldo ${formatRupiah(targetBalance)}!`
    );
  } else if (actionType === "reconcile_balance") {
    const walletId = String(pending.walletId ?? "");
    const walletName = String(pending.walletName ?? "Dompet");
    const targetBalance = Number(pending.targetBalance ?? 0);
    const diff = Number(pending.diff ?? 0);

    if (choice === "jajan" && diff < 0) {
      await fsAddDoc(`users/${userId}/transactions`, {
        type: "jajan",
        amount: Math.abs(diff),
        title: `Jajan Lupa Tercatat (${walletName})`,
        category: "Lainnya",
        obligation_id: null,
        wallet_id: walletId || null,
        created_at: nowIso,
      });
      headerLines.push(
        `✅ Dicatat sbg Jajan (-${formatRupiah(Math.abs(diff))}) & saldo ${walletName} disamakan ke ${formatRupiah(targetBalance)}.`
      );
    } else if (choice === "income" && diff > 0) {
      await fsAddDoc(`users/${userId}/transactions`, {
        type: "income",
        amount: diff,
        title: `Uang Masuk (${walletName})`,
        category: "Lainnya",
        obligation_id: null,
        wallet_id: walletId || null,
        created_at: nowIso,
      });
      headerLines.push(
        `✅ Dicatat sbg Uang Masuk (+${formatRupiah(diff)}) & saldo ${walletName} disamakan ke ${formatRupiah(targetBalance)}.`
      );
    } else {
      await fsAddDoc(`users/${userId}/transactions`, {
        type: "adjustment",
        amount: diff,
        title: `Penyesuaian Saldo ${walletName} (SS)`,
        category: "Penyesuaian Saldo",
        obligation_id: null,
        wallet_id: walletId || null,
        created_at: nowIso,
      });
      headerLines.push(
        `✅ Saldo ${walletName} disesuaikan ke ${formatRupiah(targetBalance)} (${diff >= 0 ? "+" : ""}${formatRupiah(diff)}).`
      );
    }
  } else if (actionType === "record_items" && choice === "save") {
    const walletId = pending.walletId ? String(pending.walletId) : null;
    const walletName = String(pending.walletName ?? "Dompet");
    const items = JSON.parse(
      String(pending.itemsJson ?? "[]")
    ) as ParsedScreenshotItem[];

    headerLines.push(`✅ Tercatat dari Screenshot (${walletName}):`);
    for (const item of items) {
      const txType = item.action === "income" ? "income" : "jajan";
      await fsAddDoc(`users/${userId}/transactions`, {
        type: txType,
        amount: item.amount,
        title: item.title,
        category: item.category,
        obligation_id: null,
        wallet_id: walletId,
        created_at: nowIso,
      });
      const sign = txType === "income" ? "+" : "-";
      headerLines.push(`• ${item.title} (${sign}${formatRupiah(item.amount)})`);
    }
  } else {
    await answerTelegramCallback(cb.id, "Pilihan tidak dikenali.");
    return;
  }

  const freshSnapshot = await loadUserFinanceSnapshot(userId);
  const summaryReply = buildWalletSummaryText(
    headerLines,
    freshSnapshot.transactions,
    freshSnapshot.obligations,
    freshSnapshot.targetDays,
    freshSnapshot.wallets
  );

  await answerTelegramCallback(cb.id, "✅ Tersimpan!");
  await editTelegramMessage(chatIdStr, messageId, summaryReply);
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

  // Tangani klik tombol inline (callback_query)
  if (update.callback_query) {
    try {
      await handleCallbackQuery(update.callback_query);
    } catch (err) {
      console.error("Error memproses callback_query Telegram:", err);
      await answerTelegramCallback(
        update.callback_query.id,
        "Terjadi kendala saat menyimpan."
      ).catch(() => undefined);
    }
    return NextResponse.json({ ok: true });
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

    // Tangani foto / screenshot (photo atau document bertipe image/*)
    const largestPhoto =
      msg.photo && msg.photo.length > 0
        ? msg.photo[msg.photo.length - 1]
        : null;
    const imageDoc =
      msg.document && msg.document.mime_type?.startsWith("image/")
        ? msg.document
        : null;

    if (largestPhoto || imageDoc) {
      const linkData = await fsGetDoc(`telegram_links/${chatIdStr}`);
      if (!linkData?.userId) {
        await sendTelegramMessage(
          chatIdStr,
          'Akun Telegram Anda belum terhubung ke AmanJajan.\n\nBuka aplikasi web AmanJajan → tap tombol "Bot" di pojok kanan atas → klik "Buat Link Hubungkan Telegram".'
        );
        return NextResponse.json({ ok: true });
      }

      const fileId = largestPhoto?.file_id ?? imageDoc?.file_id ?? "";
      await handleScreenshotPhoto(
        chatIdStr,
        String(linkData.userId),
        fileId,
        msg.caption
      );
      return NextResponse.json({ ok: true });
    }

    const rawText = msg.text?.trim() ?? "";
    if (!rawText) {
      await sendTelegramMessage(
        chatIdStr,
        'Kirim pesan teks atau foto screenshot (SS) saldo/bukti bayar ya!\n\nContoh teks:\n• "beli makan 20 rb"\n• "dapet duit 2 jt"\n• "pindah bca 100 rb ke dana"\n• "cek sisa"'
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
            "Halo! Akun Telegram Anda sudah terhubung dengan AmanJajan.\n\nAnda bisa kirim:\n• Teks: beli makan 20 rb / dapet duit 2 jt / pindah bca 100 rb ke dana / cek sisa\n• Foto Screenshot (SS) saldo BCA Mobile, DANA, ShopeePay, atau bukti bayar QRIS!"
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
        `✅ Akun AmanJajan berhasil terhubung (${label})!\n\nSekarang Anda bisa kirim:\n• beli makan 20 rb\n• kopi 18 rb pakai dana\n• dapet duit 2 jt\n• pindah bca 100 rb ke shopeepay\n• 📸 Foto Screenshot saldo BCA / DANA / ShopeePay atau bukti bayar QRIS!`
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
