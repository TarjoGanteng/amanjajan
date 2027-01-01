import { GoogleGenAI, Type } from "@google/genai";
import {
  INCOME_CATEGORIES,
  JAJAN_CATEGORIES,
  OBLIGATION_CATEGORIES,
} from "@/types/finance";

export type ParsedActionType =
  | "jajan"
  | "income"
  | "obligation"
  | "transfer"
  | "summary"
  | "unknown";

export interface ParsedFinanceItem {
  action: "jajan" | "income" | "obligation" | "transfer";
  amount: number;
  title: string;
  category: string;
  is_recurring: boolean;
  walletHint?: string | null;
  toWalletHint?: string | null;
  adminFee?: number;
}

export interface ParsedFinanceResponse {
  intent: "record" | "summary" | "unknown";
  items: ParsedFinanceItem[];
  replyHint: string;
}

export interface ParsedScreenshotItem {
  action: "jajan" | "income" | "transfer_topup";
  amount: number;
  title: string;
  category: string;
  is_topup_or_internal: boolean;
}

export interface ParsedScreenshotResponse {
  kind: "balance_screen" | "transaction_proof" | "mutation_list" | "unknown";
  detectedWalletName: string | null;
  balanceAmount: number | null;
  items: ParsedScreenshotItem[];
  summaryNote: string;
}

const ALL_CATEGORIES = Array.from(
  new Set([
    ...JAJAN_CATEGORIES,
    ...INCOME_CATEGORIES,
    ...OBLIGATION_CATEGORIES,
    "Pindah Saldo",
  ])
);

function buildTextSystemInstruction(walletNames: string[]): string {
  const walletContext =
    walletNames.length > 0
      ? `\nDaftar dompet milik pengguna saat ini: ${walletNames.join(", ")}. Toleransi typo/singkatan pengguna (misal "shoppe pay" / "shooppe" / "spay" -> "ShopeePay", "bca" / "mbca" -> "BCA Mobile", "dana" -> "DANA", "tunai" / "cash" -> "Uang Tunai"). WAJIB isi walletHint dan (untuk transfer) toWalletHint dengan nama persis dari daftar dompet pengguna yang paling cocok!`
      : `\nJika pengguna menyebut nama bank/e-wallet (termasuk typo seperti "shoppe pay" -> "ShopeePay", "bca" -> "BCA Mobile", "dana" -> "DANA"), isi walletHint / toWalletHint sesuai nama yang dimaksud.`;

  return `Kamu adalah asisten pencatat keuangan pribadi bahasa Indonesia yang sangat paham bahasa santai/sehari-hari untuk aplikasi "AmanJajan".
Tugasmu HANYA menafsirkan pesan singkat pengguna menjadi JSON terstruktur.

Aturan parsing nominal bahasa Indonesia & singkatan santai:
- Spasi sebelum satuan tetap sah: "20 rb", "20rb", "20 ribu", "20 rebu", "20k" = 20000
- "2 jt", "2jt", "2 juta", "1,5 jt", "1.5jt", "1 setengah juta", "2,5 juta" = 2000000, 1500000, 2500000
- Bahasa gaul: "seceng" = 1000, "goceng" = 5000, "ceban" = 10000, "goban" = 50000, "cepek" = 100000
- "500 perak" = 500
- Nominal SELALU berupa bilangan bulat positif dalam Rupiah (tanpa titik/koma).

Aturan menentukan intent & action:
1. intent = "summary" jika pengguna bertanya sisa uang, saldo, ringkasan, laporan, jatah harian, atau mengetik "cek", "sisa", "saldo", "status", "uangku berapa".
2. intent = "record" jika pengguna mencatat pengeluaran/pemasukan/tagihan/transfer:
   - action = "jajan": pengeluaran harian/konsumsi/jajan (beli makan, makan, minum, kopi, bensin, parkir, belanja, ojol, bayar ini-itu, habis duit, keluar duit, dll). Gunakan kategori dari: ${JAJAN_CATEGORIES.join(", ")}.
   - action = "income": uang masuk (gaji, gajian, dapet duit, dapat duit, dapat uang, dikasih duit, dikasih uang, masuk duit, transferan masuk, bonus, freelance, cair, uang saku, pemasukan, dll). Gunakan kategori dari: ${INCOME_CATEGORIES.join(", ")}.
   - action = "obligation": kebutuhan wajib/tagihan yang harus dikunci (bayar kos, tagihan listrik, cicilan, tabungan wajib, anggaran makan pokok — biasanya ditandai kata "wajib", "tagihan", "kunci", "kos", "cicilan", "tabungan"). Gunakan kategori dari: ${OBLIGATION_CATEGORIES.join(", ")}. Set is_recurring = true jika terlihat rutin bulanan.
   - action = "transfer": pindah saldo / top-up antar dompet sendiri (contoh: "top up dana 100 rb dari bca", "pindah uang bca 20 rb ke shoppe pay", "pindah 200rb dr bca ke shopeepay", "isi shopeepay 50rb pakai bca admin 1rb"). WAJIB isi walletHint = dompet asal dan toWalletHint = dompet tujuan (toleransi typo seperti "shoppe pay" = "ShopeePay"), adminFee = biaya admin jika disebut (default 0), category = "Pindah Saldo".
   - Jika pengguna menulis beberapa item sekaligus (misal "kopi 18 rb dan parkir 2 rb pakai dana"), masukkan keduanya ke array items.
   - Buat title yang singkat, rapi, dan alami (misal dari "beli makan 20 rb" -> title "Makan", dari "dapet duit 2 jt" -> title "Dapet Duit").
3. intent = "unknown" jika pesan tidak berhubungan dengan keuangan atau tidak jelas nominalnya saat ingin mencatat.${walletContext}`;
}

function buildVisionSystemInstruction(walletNames: string[]): string {
  const walletContext =
    walletNames.length > 0
      ? `\nDaftar dompet pengguna: ${walletNames.join(", ")}. Cocokkan detectedWalletName dengan nama dompet pengguna jika sesuai (misal tampilan m-BCA -> "BCA Mobile", tampilan DANA -> "DANA", tampilan ShopeePay -> "ShopeePay").`
      : "";

  return `Kamu adalah asisten OCR & analisis keuangan untuk aplikasi "AmanJajan" di Indonesia.
Tugasmu membaca gambar screenshot (SS) dari aplikasi bank / e-wallet Indonesia (BCA Mobile, myBCA, BRI BRImo, Mandiri Livin', BNI, SeaBank, Bank Jago, DANA, ShopeePay, GoPay, OVO, dll) atau struk/bukti bayar QRIS.

Klasifikasikan gambar menjadi salah satu kind:
1. "balance_screen": Layar utama / Info Saldo yang menampilkan SALDO AKHIR rekening atau e-wallet (misal Info Saldo m-BCA, halaman utama DANA, halaman saldo ShopeePay).
   - PENTING: Ambil HANYA angka **Saldo** (bukan nomor rekening, bukan jam, bukan poin/koin/voucher, bukan batas limit).
   - Isi balanceAmount dengan angka bulat Rupiah (abaikan desimal ",00" di belakang, misal "1.250.500,00" -> 1250500).
   - Isi detectedWalletName dengan nama aplikasi yang terlihat (misal "BCA Mobile", "DANA", "ShopeePay").
2. "transaction_proof": Bukti 1 transaksi berhasil (misal struk QRIS berhasil, bukti transfer berhasil, struk belanja fisik).
   - Masukkan 1 item ke array items.
   - Jika bukti transfer adalah Top-Up ke dompet digital sendiri (misal VA DANA, ShopeePay, GoPay, OVO), set action = "transfer_topup" dan is_topup_or_internal = true.
3. "mutation_list": Daftar riwayat beberapa transaksi / mutasi rekening.
   - Ekstrak semua transaksi yang terbaca jelas ke array items.
   - Uang keluar (DB / minus / merah) -> action = "jajan" (kecuali Top-Up DANA/ShopeePay/GoPay/OVO/e-wallet -> set action = "transfer_topup" dan is_topup_or_internal = true).
   - Uang masuk (CR / plus / hijau) -> action = "income".
4. "unknown": Jika gambar buram, bukan screenshot keuangan, atau tidak ada nominal yang bisa dibaca.

Semua nominal WAJIB bilangan bulat positif dalam Rupiah.${walletContext}`;
}

function normalizeCategory(
  action: "jajan" | "income" | "obligation" | "transfer",
  rawCategory: string
): string {
  if (action === "transfer") return "Pindah Saldo";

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
  const matched = allowed.find(
    (c) => c.toLowerCase().includes(lower) || lower.includes(c.toLowerCase())
  );
  return matched ?? allowed[allowed.length - 1];
}

export async function parseNaturalFinanceMessage(
  rawText: string,
  walletNames: string[] = []
): Promise<ParsedFinanceResponse> {
  const text = rawText.trim();
  if (!text) {
    return {
      intent: "unknown",
      items: [],
      replyHint: 'Pesan masih kosong. Contoh: "beli makan 20 rb" atau "dapet duit 2 jt"',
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
          systemInstruction: buildTextSystemInstruction(walletNames),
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
                      enum: ["jajan", "income", "obligation", "transfer"],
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
                    walletHint: {
                      type: Type.STRING,
                      description:
                        "Nama dompet sumber/asal yang disebut pengguna (misal BCA Mobile, DANA, ShopeePay). Kosongkan string '' jika tidak disebut.",
                    },
                    toWalletHint: {
                      type: Type.STRING,
                      description:
                        "Khusus action='transfer': WAJIB isi nama dompet tujuan (misal ShopeePay, DANA). Kosongkan '' jika bukan transfer.",
                    },
                    adminFee: {
                      type: Type.INTEGER,
                      description:
                        "Biaya admin transfer dalam Rupiah jika disebut, jika tidak isi 0.",
                    },
                  },
                  required: [
                    "action",
                    "amount",
                    "title",
                    "category",
                    "is_recurring",
                    "walletHint",
                    "toWalletHint",
                    "adminFee",
                  ],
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
              item.action === "income" ||
              item.action === "obligation" ||
              item.action === "transfer"
                ? item.action
                : "jajan";
            const walletHint = item.walletHint?.trim() || null;
            let toWalletHint = item.toWalletHint?.trim() || null;

            // Fallback cerdas bila Gemini menaruh dompet tujuan di title tapi lupa isi toWalletHint
            if (action === "transfer" && !toWalletHint && walletNames.length > 0) {
              const titleLower = item.title.toLowerCase();
              const candidate = walletNames.find(
                (w) =>
                  w.toLowerCase() !== (walletHint ?? "").toLowerCase() &&
                  titleLower.includes(w.toLowerCase())
              );
              if (candidate) {
                toWalletHint = candidate;
              }
            }

            return {
              action,
              amount: Math.round(Number(item.amount)),
              title: item.title.trim(),
              category: normalizeCategory(action, item.category ?? ""),
              is_recurring: Boolean(item.is_recurring),
              walletHint,
              toWalletHint,
              adminFee:
                item.adminFee && Number(item.adminFee) > 0
                  ? Math.round(Number(item.adminFee))
                  : 0,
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
          'Format tidak dikenali. Contoh: "beli makan 20 rb", "dapet duit 2 jt", "top up dana 100 rb dari bca", atau "cek sisa".',
      };
    } catch (err) {
      lastError = err;
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new Error("Gagal memproses pesan dengan Gemini AI.");
}

export async function parseFinanceScreenshot(params: {
  imageBase64: string;
  mimeType: string;
  caption?: string;
  walletNames?: string[];
}): Promise<ParsedScreenshotResponse> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY belum diatur di server.");
  }

  const ai = new GoogleGenAI({ apiKey });
  const models = ["gemini-3.5-flash-lite", "gemini-3.8-flash"];
  let lastError: unknown = null;

  const promptText = params.caption?.trim()
    ? `Analisis screenshot keuangan ini. Catatan tambahan dari pengguna: "${params.caption.trim()}".`
    : "Analisis screenshot keuangan ini (layar saldo, bukti bayar, atau daftar mutasi).";

  for (const model of models) {
    try {
      const response = await ai.models.generateContent({
        model,
        contents: [
          {
            role: "user",
            parts: [
              {
                inlineData: {
                  data: params.imageBase64,
                  mimeType: params.mimeType || "image/jpeg",
                },
              },
              { text: promptText },
            ],
          },
        ],
        config: {
          systemInstruction: buildVisionSystemInstruction(
            params.walletNames ?? []
          ),
          temperature: 0.1,
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              kind: {
                type: Type.STRING,
                enum: [
                  "balance_screen",
                  "transaction_proof",
                  "mutation_list",
                  "unknown",
                ],
              },
              detectedWalletName: {
                type: Type.STRING,
                nullable: true,
              },
              balanceAmount: {
                type: Type.INTEGER,
                nullable: true,
              },
              items: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    action: {
                      type: Type.STRING,
                      enum: ["jajan", "income", "transfer_topup"],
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
                    is_topup_or_internal: {
                      type: Type.BOOLEAN,
                    },
                  },
                  required: [
                    "action",
                    "amount",
                    "title",
                    "category",
                    "is_topup_or_internal",
                  ],
                },
              },
              summaryNote: {
                type: Type.STRING,
              },
            },
            required: ["kind", "items", "summaryNote"],
          },
        },
      });

      const rawJson = response.text?.trim() ?? "";
      const parsed = JSON.parse(rawJson) as ParsedScreenshotResponse;

      const cleanItems: ParsedScreenshotItem[] = Array.isArray(parsed.items)
        ? parsed.items
            .filter((it) => Number(it.amount) > 0 && it.title?.trim())
            .map((it) => {
              const action =
                it.action === "income" || it.action === "transfer_topup"
                  ? it.action
                  : "jajan";
              return {
                action,
                amount: Math.round(Number(it.amount)),
                title: it.title.trim(),
                category: normalizeCategory(
                  action === "transfer_topup" ? "transfer" : action,
                  it.category ?? ""
                ),
                is_topup_or_internal:
                  Boolean(it.is_topup_or_internal) ||
                  action === "transfer_topup",
              };
            })
        : [];

      const balanceAmount =
        typeof parsed.balanceAmount === "number" &&
        Number.isFinite(parsed.balanceAmount) &&
        parsed.balanceAmount >= 0
          ? Math.round(parsed.balanceAmount)
          : null;

      return {
        kind: parsed.kind ?? "unknown",
        detectedWalletName: parsed.detectedWalletName?.trim() || null,
        balanceAmount,
        items: cleanItems,
        summaryNote:
          parsed.summaryNote?.trim() ||
          "Screenshot selesai dianalisis oleh Gemini AI.",
      };
    } catch (err) {
      lastError = err;
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new Error("Gagal membaca gambar screenshot dengan Gemini AI.");
}
