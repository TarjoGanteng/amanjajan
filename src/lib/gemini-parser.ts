import { GoogleGenAI, Type } from "@google/genai";
import {
  INCOME_CATEGORIES,
  JAJAN_CATEGORIES,
  OBLIGATION_CATEGORIES,
} from "@/types/finance";

export type ParsedActionType = "jajan" | "income" | "obligation" | "summary" | "unknown";

export interface ParsedFinanceItem {
  action: "jajan" | "income" | "obligation";
  amount: number;
  title: string;
  category: string;
  is_recurring: boolean;
}

export interface ParsedFinanceResponse {
  intent: "record" | "summary" | "unknown";
  items: ParsedFinanceItem[];
  replyHint: string;
}

const ALL_CATEGORIES = Array.from(
  new Set([
    ...JAJAN_CATEGORIES,
    ...INCOME_CATEGORIES,
    ...OBLIGATION_CATEGORIES,
  ])
);

const SYSTEM_INSTRUCTION = `Kamu adalah asisten pencatat keuangan pribadi bahasa Indonesia untuk aplikasi "AmanJajan".
Tugasmu HANYA menafsirkan pesan singkat pengguna menjadi JSON terstruktur.

Aturan parsing nominal Indonesia:
- "20 ribu", "20rb", "20k" = 20000
- "1,5 juta", "1.5jt", "1 setengah juta" = 1500000
- "500 perak" = 500
- Nominal selalu berupa bilangan bulat positif dalam Rupiah (tanpa titik/koma).

Aturan menentukan intent & action:
1. intent = "summary" jika pengguna bertanya sisa uang, saldo, ringkasan, laporan, jatah harian, atau mengetik "cek", "sisa", "saldo", "status".
2. intent = "record" jika pengguna mencatat pengeluaran/pemasukan/tagihan:
   - action = "jajan": pengeluaran harian/konsumsi/jajan (makan, kopi, bensin, parkir, belanja, ojol, pulsa hiburan, dll). Gunakan salah satu kategori dari: ${JAJAN_CATEGORIES.join(", ")}.
   - action = "income": uang masuk (gaji, gajian, dapat transfer, bonus, uang saku, pemasukan, dll). Gunakan salah satu kategori dari: ${INCOME_CATEGORIES.join(", ")}.
   - action = "obligation": kebutuhan wajib/tagihan yang harus dikunci (bayar kos, tagihan listrik, cicilan, tabungan wajib, anggaran makan pokok, dll — biasanya ditandai kata "wajib", "tagihan", "kunci", "kos", "cicilan", "tabungan"). Gunakan salah satu kategori dari: ${OBLIGATION_CATEGORIES.join(", ")}. Set is_recurring = true jika terlihat rutin bulanan (kos, listrik, kuota, cicilan, tabungan).
   - Jika pengguna menulis beberapa item sekaligus (misal "kopi 18rb dan parkir 2rb"), masukkan keduanya ke array items.
3. intent = "unknown" jika pesan tidak berhubungan dengan keuangan atau tidak jelas nominalnya saat ingin mencatat.`;

function normalizeCategory(action: "jajan" | "income" | "obligation", rawCategory: string): string {
  const allowed: readonly string[] =
    action === "jajan"
      ? JAJAN_CATEGORIES
      : action === "income"
        ? INCOME_CATEGORIES
        : OBLIGATION_CATEGORIES;

  if (allowed.includes(rawCategory)) {
    return rawCategory;
  }

  const lower = rawCategory.toLowerCase();
  const matched = allowed.find((c) => c.toLowerCase().includes(lower) || lower.includes(c.toLowerCase()));
  return matched ?? allowed[allowed.length - 1];
}

export async function parseNaturalFinanceMessage(
  rawText: string
): Promise<ParsedFinanceResponse> {
  const text = rawText.trim();
  if (!text) {
    return {
      intent: "unknown",
      items: [],
      replyHint: "Pesan masih kosong. Contoh: makan 20 ribu",
    };
  }

  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY belum diatur di server.");
  }

  const ai = new GoogleGenAI({ apiKey });
  const models = ["gemini-3.5-flash-lite", "gemini-3.8-flash"];
  let lastError: unknown = null;

  for (const model of models) {
    try {
      const response = await ai.models.generateContent({
        model,
        contents: text,
        config: {
          systemInstruction: SYSTEM_INSTRUCTION,
          temperature: 0.1,
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              intent: {
                type: Type.STRING,
                enum: ["record", "summary", "unknown"],
              },
              items: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    action: {
                      type: Type.STRING,
                      enum: ["jajan", "income", "obligation"],
                    },
                    amount: {
                      type: Type.INTEGER,
                    },
                    title: {
                      type: Type.STRING,
                    },
                    category: {
                      type: Type.STRING,
                      enum: ALL_CATEGORIES,
                    },
                    is_recurring: {
                      type: Type.BOOLEAN,
                    },
                  },
                  required: ["action", "amount", "title", "category", "is_recurring"],
                },
              },
              replyHint: {
                type: Type.STRING,
              },
            },
            required: ["intent", "items", "replyHint"],
          },
        },
      });

      const rawJson = response.text?.trim() ?? "";
      const parsed = JSON.parse(rawJson) as ParsedFinanceResponse;

      if (parsed.intent === "summary") {
        return {
          intent: "summary",
          items: [],
          replyHint: parsed.replyHint || "Berikut ringkasan keuangan Anda.",
        };
      }

      if (parsed.intent === "record" && Array.isArray(parsed.items)) {
        const cleanItems: ParsedFinanceItem[] = parsed.items
          .filter((item) => Number(item.amount) > 0 && item.title?.trim())
          .map((item) => {
            const action =
              item.action === "income" || item.action === "obligation"
                ? item.action
                : "jajan";
            return {
              action,
              amount: Math.round(Number(item.amount)),
              title: item.title.trim(),
              category: normalizeCategory(action, item.category ?? ""),
              is_recurring: Boolean(item.is_recurring),
            };
          });

        if (cleanItems.length > 0) {
          return {
            intent: "record",
            items: cleanItems,
            replyHint: parsed.replyHint || "Siap dicatat.",
          };
        }
      }

      return {
        intent: "unknown",
        items: [],
        replyHint:
          parsed.replyHint ||
          'Format tidak dikenali. Contoh: "makan 20 ribu", "gajian 3 juta", atau "cek sisa".',
      };
    } catch (err) {
      lastError = err;
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new Error("Gagal memproses pesan dengan Gemini AI.");
}
