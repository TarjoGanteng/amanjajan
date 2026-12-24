import { NextResponse } from "next/server";
import {
  fsDeleteDoc,
  fsGetDoc,
  fsSetDoc,
  verifyFirebaseIdToken,
} from "@/lib/firebase-admin";
import { formatWhatsAppDisplay, normalizeWhatsAppPhone } from "@/lib/phone";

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

export async function GET(request: Request) {
  try {
    const decoded = await authenticateRequest(request);
    const prefData = await fsGetDoc(`users/${decoded.uid}/settings/preferences`);

    const phone = prefData?.whatsappPhone
      ? String(prefData.whatsappPhone)
      : null;

    return NextResponse.json({
      whatsappPhone: phone,
      displayPhone: phone ? formatWhatsAppDisplay(phone) : null,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Gagal memuat status WA.";
    const status = msg === "UNAUTHORIZED" ? 401 : 500;
    return NextResponse.json({ error: msg }, { status });
  }
}

export async function POST(request: Request) {
  try {
    const decoded = await authenticateRequest(request);
    const body = (await request.json().catch(() => null)) as {
      phone?: unknown;
    } | null;

    const rawPhone = typeof body?.phone === "string" ? body.phone : "";
    const normalized = normalizeWhatsAppPhone(rawPhone);

    if (!normalized) {
      return NextResponse.json(
        {
          error:
            "Nomor WhatsApp tidak valid. Contoh format: 081234567890 atau 6281234567890.",
        },
        { status: 400 }
      );
    }

    const existingLink = await fsGetDoc(`whatsapp_links/${normalized}`);
    if (existingLink?.userId && existingLink.userId !== decoded.uid) {
      return NextResponse.json(
        { error: "Nomor WhatsApp ini sudah terhubung ke akun lain." },
        { status: 409 }
      );
    }

    const prefPath = `users/${decoded.uid}/settings/preferences`;
    const prefData = await fsGetDoc(prefPath);
    const previousPhone = prefData?.whatsappPhone
      ? String(prefData.whatsappPhone)
      : null;

    const nowIso = new Date().toISOString();
    await Promise.all([
      previousPhone && previousPhone !== normalized
        ? fsDeleteDoc(`whatsapp_links/${previousPhone}`)
        : Promise.resolve(),
      fsSetDoc(`whatsapp_links/${normalized}`, {
        userId: decoded.uid,
        email: decoded.email ?? null,
        phone: normalized,
        linkedAt: nowIso,
      }),
      fsSetDoc(
        prefPath,
        {
          whatsappPhone: normalized,
          updated_at: nowIso,
        },
        true
      ),
    ]);

    return NextResponse.json({
      whatsappPhone: normalized,
      displayPhone: formatWhatsAppDisplay(normalized),
    });
  } catch (err) {
    const msg =
      err instanceof Error ? err.message : "Gagal menghubungkan nomor WhatsApp.";
    const status = msg === "UNAUTHORIZED" ? 401 : 500;
    return NextResponse.json({ error: msg }, { status });
  }
}

export async function DELETE(request: Request) {
  try {
    const decoded = await authenticateRequest(request);
    const prefPath = `users/${decoded.uid}/settings/preferences`;
    const prefData = await fsGetDoc(prefPath);
    const previousPhone = prefData?.whatsappPhone
      ? String(prefData.whatsappPhone)
      : null;

    await Promise.all([
      previousPhone
        ? fsDeleteDoc(`whatsapp_links/${previousPhone}`)
        : Promise.resolve(),
      fsSetDoc(
        prefPath,
        {
          whatsappPhone: null,
          updated_at: new Date().toISOString(),
        },
        true
      ),
    ]);

    return NextResponse.json({ whatsappPhone: null, displayPhone: null });
  } catch (err) {
    const msg =
      err instanceof Error ? err.message : "Gagal memutuskan nomor WhatsApp.";
    const status = msg === "UNAUTHORIZED" ? 401 : 500;
    return NextResponse.json({ error: msg }, { status });
  }
}
