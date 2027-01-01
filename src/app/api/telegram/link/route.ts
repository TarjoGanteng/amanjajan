import crypto from "node:crypto";
import { NextResponse } from "next/server";
import {
  fsDeleteDoc,
  fsGetDoc,
  fsSetDoc,
  verifyFirebaseIdToken,
} from "@/lib/firebase-admin";
import {
  getTelegramBotInfo,
  getTelegramWebhookInfo,
  isTelegramConfigured,
  setTelegramWebhook,
} from "@/lib/telegram";

async function authenticateRequest(request: Request) {
  const authHeader = request.headers.get("authorization") ?? "";
  const token = authHeader.startsWith("Bearer ")
    ? authHeader.slice(7).trim()
    : "";

  if (!token) {
    throw new Error("UNAUTHORIZED");
  }

  return verifyFirebaseIdToken(token);
}

function getPublicWebhookUrl(request: Request): string | null {
  const host =
    request.headers.get("x-forwarded-host") || request.headers.get("host") || "";
  const proto =
    request.headers.get("x-forwarded-proto") ||
    (host.includes("localhost") || host.startsWith("127.") ? "http" : "https");

  if (!host || proto !== "https" || host.includes("localhost")) {
    return null;
  }
  return `https://${host}/api/telegram`;
}

export async function GET(request: Request) {
  try {
    const decoded = await authenticateRequest(request);
    const prefData = await fsGetDoc(`users/${decoded.uid}/settings/preferences`);

    const chatId = prefData?.telegramChatId
      ? String(prefData.telegramChatId)
      : null;
    const label = prefData?.telegramLabel
      ? String(prefData.telegramLabel)
      : null;

    const configured = isTelegramConfigured();
    let botUsername: string | null = null;
    let webhookActive = false;

    if (configured) {
      try {
        const [bot, wh] = await Promise.all([
          getTelegramBotInfo(),
          getTelegramWebhookInfo(),
        ]);
        botUsername = bot.username;
        webhookActive = Boolean(wh.url);
      } catch {
        // Ignore transient Telegram lookup errors
      }
    }

    return NextResponse.json({
      configured,
      telegramChatId: chatId,
      telegramLabel: label,
      botUsername,
      webhookActive,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Gagal memuat status Telegram.";
    const status = msg === "UNAUTHORIZED" ? 401 : 500;
    return NextResponse.json({ error: msg }, { status });
  }
}

export async function POST(request: Request) {
  try {
    const decoded = await authenticateRequest(request);

    if (!isTelegramConfigured()) {
      return NextResponse.json(
        {
          error:
            "TELEGRAM_BOT_TOKEN belum diatur di environment variables server (.env.local / Vercel).",
        },
        { status: 400 }
      );
    }

    const bot = await getTelegramBotInfo();
    const publicWebhookUrl = getPublicWebhookUrl(request);
    let webhookSynced = false;

    if (publicWebhookUrl) {
      const secret = process.env.TELEGRAM_WEBHOOK_SECRET?.trim() || undefined;
      try {
        const currentWh = await getTelegramWebhookInfo();
        const hasCallback = currentWh.allowed_updates?.includes("callback_query");
        if (currentWh.url !== publicWebhookUrl || !hasCallback) {
          await setTelegramWebhook(publicWebhookUrl, secret);
        }
        webhookSynced = true;
      } catch {
        webhookSynced = false;
      }
    }

    const code = crypto.randomBytes(6).toString("hex");
    const now = Date.now();
    const expiresAt = new Date(now + 15 * 60 * 1000).toISOString();

    await fsSetDoc(`telegram_link_tokens/${code}`, {
      userId: decoded.uid,
      email: decoded.email ?? null,
      createdAt: new Date(now).toISOString(),
      expiresAt,
    });

    const connectUrl = `https://t.me/${bot.username}?start=${code}`;

    return NextResponse.json({
      code,
      botUsername: bot.username,
      connectUrl,
      webhookSynced,
    });
  } catch (err) {
    const msg =
      err instanceof Error ? err.message : "Gagal membuat link Telegram.";
    const status = msg === "UNAUTHORIZED" ? 401 : 500;
    return NextResponse.json({ error: msg }, { status });
  }
}

export async function DELETE(request: Request) {
  try {
    const decoded = await authenticateRequest(request);
    const prefPath = `users/${decoded.uid}/settings/preferences`;
    const prefData = await fsGetDoc(prefPath);
    const previousChatId = prefData?.telegramChatId
      ? String(prefData.telegramChatId)
      : null;

    await Promise.all([
      previousChatId ? fsDeleteDoc(`telegram_links/${previousChatId}`) : Promise.resolve(),
      fsSetDoc(
        prefPath,
        {
          telegramChatId: null,
          telegramLabel: null,
          updated_at: new Date().toISOString(),
        },
        true
      ),
    ]);

    return NextResponse.json({ telegramChatId: null, telegramLabel: null });
  } catch (err) {
    const msg =
      err instanceof Error ? err.message : "Gagal memutuskan akun Telegram.";
    const status = msg === "UNAUTHORIZED" ? 401 : 500;
    return NextResponse.json({ error: msg }, { status });
  }
}
