import { NextResponse } from "next/server";
import { parseNaturalFinanceMessage } from "@/lib/gemini-parser";

export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => null)) as {
      text?: unknown;
    } | null;

    const text = typeof body?.text === "string" ? body.text.trim() : "";
    if (!text) {
      return NextResponse.json(
        { error: 'Teks tidak boleh kosong. Contoh: "makan 20 ribu".' },
        { status: 400 }
      );
    }

    if (text.length > 300) {
      return NextResponse.json(
        { error: "Teks terlalu panjang (maksimal 300 karakter)." },
        { status: 400 }
      );
    }

    const parsed = await parseNaturalFinanceMessage(text);
    return NextResponse.json({ parsed });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Gagal memproses dengan Gemini AI.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
