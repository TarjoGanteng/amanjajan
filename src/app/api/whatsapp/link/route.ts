import { NextResponse } from "next/server";
import { getAdminAuth, getAdminDb } from "@/lib/firebase-admin";
import { formatWhatsAppDisplay, normalizeWhatsAppPhone } from "@/lib/phone";

async function authenticateRequest(request: Request) {
  const authHeader = request.headers.get("authorization") ?? "";
  const token = authHeader.startsWith("Bearer ")
    ? authHeader.slice(7).trim()
    : "";

  if (!token) {
    throw new Error("UNAUTHORIZED");
  }

  return getAdminAuth().verifyIdToken(token);
}

export async function GET(request: Request) {
  try {
    const decoded = await authenticateRequest(request);
    const db = getAdminDb();

    const prefSnap = await db
      .doc(`users/${decoded.uid}/settings/preferences`)
      .get();

    const phone = prefSnap.exists
      ? (prefSnap.data()?.whatsappPhone as string | undefined) ?? null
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

    const db = getAdminDb();
    const linkRef = db.doc(`whatsapp_links/${normalized}`);
    const existingLink = await linkRef.get();

    if (
      existingLink.exists &&
      existingLink.data()?.userId &&
      existingLink.data()?.userId !== decoded.uid
    ) {
      return NextResponse.json(
        { error: "Nomor WhatsApp ini sudah terhubung ke akun lain." },
        { status: 409 }
      );
    }

    const prefRef = db.doc(`users/${decoded.uid}/settings/preferences`);
    const prefSnap = await prefRef.get();
    const previousPhone = prefSnap.exists
      ? (prefSnap.data()?.whatsappPhone as string | undefined)
      : undefined;

    const batch = db.batch();
    if (previousPhone && previousPhone !== normalized) {
      batch.delete(db.doc(`whatsapp_links/${previousPhone}`));
    }

    const nowIso = new Date().toISOString();
    batch.set(linkRef, {
      userId: decoded.uid,
      email: decoded.email ?? null,
      phone: normalized,
      linkedAt: nowIso,
    });
    batch.set(
      prefRef,
      {
        whatsappPhone: normalized,
        updated_at: nowIso,
      },
      { merge: true }
    );

    await batch.commit();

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
    const db = getAdminDb();
    const prefRef = db.doc(`users/${decoded.uid}/settings/preferences`);
    const prefSnap = await prefRef.get();
    const previousPhone = prefSnap.exists
      ? (prefSnap.data()?.whatsappPhone as string | undefined)
      : undefined;

    const batch = db.batch();
    if (previousPhone) {
      batch.delete(db.doc(`whatsapp_links/${previousPhone}`));
    }
    batch.set(
      prefRef,
      {
        whatsappPhone: null,
        updated_at: new Date().toISOString(),
      },
      { merge: true }
    );
    await batch.commit();

    return NextResponse.json({ whatsappPhone: null, displayPhone: null });
  } catch (err) {
    const msg =
      err instanceof Error ? err.message : "Gagal memutuskan nomor WhatsApp.";
    const status = msg === "UNAUTHORIZED" ? 401 : 500;
    return NextResponse.json({ error: msg }, { status });
  }
}
