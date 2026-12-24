import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { getAdminDb } from "@/lib/firebase-admin";
import { processNaturalFinanceCommandForUser } from "@/lib/server-finance";

interface MetaWebhookMessage {
  id?: string;
  from?: string;
  type?: string;
  text?: { body?: string };
}

interface MetaWebhookPayload {
  object?: string;
  entry?: Array<{
    changes?: Array<{
      value?: {
        messages?: MetaWebhookMessage[];
      };
    }>;
  }>;
}

function verifyMetaSignature(rawBody: string, signatureHeader: string | null): boolean {
  const appSecret = process.env.WHATSAPP_APP_SECRET?.trim();
  if (!appSecret) return true;
  if (!signatureHeader || !signatureHeader.startsWith("sha256=")) return false;

  const expected = crypto
    .createHmac("sha256", appSecret)
    .update(rawBody)
    .digest("hex");
  const received = signatureHeader.slice("sha256=".length);

  if (expected.length !== received.length) return false;
  return crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(received));
}

async function sendWhatsAppReply(to: string, body: string): Promise<void> {
  const accessToken = process.env.WHATSAPP_ACCESS_TOKEN?.trim();
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID?.trim();

  if (!accessToken || !phoneNumberId) {
    console.error("WHATSAPP_ACCESS_TOKEN atau WHATSAPP_PHONE_NUMBER_ID belum diatur.");
    return;
  }

  const res = await fetch(
    `https://graph.facebook.com/v22.0/${phoneNumberId}/messages`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        recipient_type: "individual",
        to,
        type: "text",
        text: {
          preview_url: false,
          body,
        },
      }),
    }
  );

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    console.error("Gagal kirim balasan WhatsApp:", res.status, errText);
  }
}

// GET: Verifikasi Webhook oleh Meta Developers
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const mode = searchParams.get("hub.mode");
  const token = searchParams.get("hub.verify_token");
  const challenge = searchParams.get("hub.challenge");

  const expectedToken = process.env.WHATSAPP_VERIFY_TOKEN?.trim();

  if (mode === "subscribe" && expectedToken && token === expectedToken && challenge) {
    return new Response(challenge, { status: 200 });
  }

  return NextResponse.json({ error: "Forbidden" }, { status: 403 });
}

// POST: Menerima pesan WhatsApp masuk
export async function POST(request: Request) {
  const rawBody = await request.text();
  const signature = request.headers.get("x-hub-signature-256");

  if (!verifyMetaSignature(rawBody, signature)) {
    return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
  }

  let payload: MetaWebhookPayload;
  try {
    payload = JSON.parse(rawBody) as MetaWebhookPayload;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  if (payload.object !== "whatsapp_business_account") {
    return NextResponse.json({ received: true });
  }

  const incomingMessages: MetaWebhookMessage[] = [];
  for (const entry of payload.entry ?? []) {
    for (const change of entry.changes ?? []) {
      for (const msg of change.value?.messages ?? []) {
        incomingMessages.push(msg);
      }
    }
  }

  if (incomingMessages.length === 0) {
    return NextResponse.json({ received: true });
  }

  const db = getAdminDb();

  for (const msg of incomingMessages) {
    const from = msg.from?.replace(/\D/g, "") ?? "";
    const messageId = msg.id?.trim();
    if (!from) continue;

    try {
      if (messageId) {
        const dedupRef = db.doc(`processed_wa_messages/${messageId}`);
        const dedupSnap = await dedupRef.get();
        if (dedupSnap.exists) {
          continue;
        }
        await dedupRef.set({
          from,
          processedAt: new Date().toISOString(),
        });
      }

      if (msg.type !== "text" || !msg.text?.body) {
        await sendWhatsAppReply(
          from,
          'Saat ini AmanJajan baru membaca pesan teks ya. Contoh ketik:\n• "makan 20 ribu"\n• "gajian 3 juta"\n• "cek sisa"'
        );
        continue;
      }

      const linkSnap = await db.doc(`whatsapp_links/${from}`).get();
      if (!linkSnap.exists || !linkSnap.data()?.userId) {
        await sendWhatsAppReply(
          from,
          "Nomor WhatsApp Anda belum terhubung ke akun AmanJajan.\n\nBuka aplikasi web AmanJajan → tap tombol *Bot* di pojok kanan atas → pilih tab WhatsApp dan masukkan nomor Anda."
        );
        continue;
      }

      const userId = String(linkSnap.data()?.userId);
      const reply = await processNaturalFinanceCommandForUser(
        userId,
        msg.text.body
      );
      await sendWhatsAppReply(from, reply);
    } catch (err) {
      console.error("Error memproses pesan WA dari", from, err);
      await sendWhatsAppReply(
        from,
        "Maaf, terjadi kendala saat memproses pesan Anda. Coba lagi sebentar ya."
      );
    }
  }

  return NextResponse.json({ received: true });
}
