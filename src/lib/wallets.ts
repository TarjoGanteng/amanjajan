import type { Wallet, WalletCategory } from "@/types/finance";

export interface WalletPreset {
  name: string;
  category: WalletCategory;
  aliases: string[];
}

export const WALLET_PRESETS: WalletPreset[] = [
  // Bank Populer Indonesia
  { name: "BCA Mobile", category: "bank", aliases: ["bca", "m-bca", "mbca", "bank central asia"] },
  { name: "myBCA", category: "bank", aliases: ["my bca", "bca"] },
  { name: "BRI (BRImo)", category: "bank", aliases: ["bri", "brimo", "bank rakyat indonesia"] },
  { name: "Mandiri (Livin')", category: "bank", aliases: ["mandiri", "livin", "livin mandiri"] },
  { name: "BNI (wondr)", category: "bank", aliases: ["bni", "wondr", "bni mobile"] },
  { name: "BSI (BYOND)", category: "bank", aliases: ["bsi", "byond", "bank syariah indonesia"] },
  { name: "SeaBank", category: "bank", aliases: ["seabank", "sea bank"] },
  { name: "Bank Jago", category: "bank", aliases: ["jago", "kantong jago"] },
  { name: "Blu by BCA Digital", category: "bank", aliases: ["blu", "bca digital"] },
  { name: "Jenius", category: "bank", aliases: ["jenius", "btpn", "smbc"] },
  { name: "CIMB Niaga (OCTO)", category: "bank", aliases: ["cimb", "octo", "octo mobile"] },
  { name: "PermataME", category: "bank", aliases: ["permata", "bank permata"] },
  { name: "Superbank", category: "bank", aliases: ["superbank", "super bank"] },
  { name: "Allo Bank", category: "bank", aliases: ["allo", "allobank"] },
  { name: "Neobank (BNC)", category: "bank", aliases: ["neo", "neobank", "bnc"] },
  { name: "BTN", category: "bank", aliases: ["btn", "btn mobile", "bale"] },
  { name: "Danamon", category: "bank", aliases: ["danamon", "d-bank", "dbank"] },
  { name: "OCBC", category: "bank", aliases: ["ocbc", "nisp"] },
  { name: "Panin Bank", category: "bank", aliases: ["panin"] },
  { name: "Bank Mega", category: "bank", aliases: ["mega", "m-smile"] },

  // Dompet Digital (E-Wallet)
  { name: "DANA", category: "ewallet", aliases: ["dana"] },
  { name: "ShopeePay", category: "ewallet", aliases: ["shopee", "spay", "shopeepay", "shopee pay", "shoppe", "shoppe pay", "shope", "shope pay", "shooppe", "shooppe pay"] },
  { name: "GoPay", category: "ewallet", aliases: ["gopay", "go-pay", "gojek"] },
  { name: "OVO", category: "ewallet", aliases: ["ovo"] },
  { name: "LinkAja", category: "ewallet", aliases: ["linkaja", "link aja"] },
  { name: "AstraPay", category: "ewallet", aliases: ["astrapay", "astra pay"] },
  { name: "i.saku", category: "ewallet", aliases: ["isaku", "i.saku", "indomaret"] },
  { name: "PayPal", category: "ewallet", aliases: ["paypal"] },

  // Tunai & Kartu Uang Elektronik
  { name: "Uang Tunai", category: "cash", aliases: ["tunai", "cash", "dompet", "uang cash"] },
  { name: "Dompet Fisik", category: "cash", aliases: ["dompet", "cash", "tunai"] },
  { name: "Celengan / Tabungan Rumah", category: "cash", aliases: ["celengan", "tabungan"] },
  { name: "Flazz BCA", category: "other", aliases: ["flazz", "kartu flazz"] },
  { name: "Mandiri e-Money", category: "other", aliases: ["emoney", "e-money"] },
  { name: "BRIZZI", category: "other", aliases: ["brizzi"] },
  { name: "TapCash", category: "other", aliases: ["tapcash", "tap cash"] },
];

export const WALLET_CATEGORY_LABELS: Record<WalletCategory, string> = {
  bank: "Bank",
  ewallet: "E-Wallet",
  cash: "Tunai",
  other: "Lainnya",
};

export function filterWalletPresets(query: string): WalletPreset[] {
  const clean = query.trim().toLowerCase();
  if (!clean) {
    return WALLET_PRESETS.slice(0, 10);
  }

  return WALLET_PRESETS.filter((preset) => {
    if (preset.name.toLowerCase().includes(clean)) return true;
    return preset.aliases.some((alias) => alias.includes(clean));
  });
}

export function guessWalletCategory(name: string): WalletCategory {
  const clean = name.trim().toLowerCase();
  if (!clean) return "other";

  const exact = WALLET_PRESETS.find(
    (p) =>
      p.name.toLowerCase() === clean ||
      p.aliases.some((alias) => alias === clean)
  );
  if (exact) return exact.category;

  const partial = WALLET_PRESETS.find(
    (p) =>
      p.name.toLowerCase().includes(clean) ||
      clean.includes(p.name.toLowerCase()) ||
      p.aliases.some((alias) => clean.includes(alias))
  );
  if (partial) return partial.category;

  if (clean.includes("bank") || clean.includes("rekening")) return "bank";
  if (clean.includes("pay") || clean.includes("wallet")) return "ewallet";
  if (clean.includes("tunai") || clean.includes("cash") || clean.includes("dompet")) {
    return "cash";
  }
  return "other";
}

export function getDefaultWallet(wallets: Wallet[]): Wallet | null {
  if (wallets.length === 0) return null;
  return wallets.find((w) => w.is_default) ?? wallets[0];
}

function levenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  const dp: number[][] = Array.from({ length: m + 1 }, () =>
    Array<number>(n + 1).fill(0)
  );
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + cost
      );
    }
  }
  return dp[m][n];
}

function normalizeToken(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]/g, "");
}

export function matchWalletByName(
  wallets: Wallet[],
  hint: string | null | undefined
): Wallet | null {
  const clean = (hint ?? "").trim().toLowerCase();
  if (!clean || wallets.length === 0) return null;
  const cleanNorm = normalizeToken(clean);

  // 1. Exact name match
  const exact = wallets.find(
    (w) =>
      w.name.toLowerCase() === clean || normalizeToken(w.name) === cleanNorm
  );
  if (exact) return exact;

  // 2. Substring match on wallet name
  const sub = wallets.find((w) => {
    const wNorm = normalizeToken(w.name);
    return (
      w.name.toLowerCase().includes(clean) ||
      clean.includes(w.name.toLowerCase()) ||
      (cleanNorm.length >= 3 && (wNorm.includes(cleanNorm) || cleanNorm.includes(wNorm)))
    );
  });
  if (sub) return sub;

  // 3. Alias match via presets
  for (const w of wallets) {
    const preset = WALLET_PRESETS.find(
      (p) =>
        p.name.toLowerCase() === w.name.toLowerCase() ||
        p.aliases.some((a) => w.name.toLowerCase().includes(a))
    );
    if (
      preset &&
      (preset.name.toLowerCase().includes(clean) ||
        preset.aliases.some((a) => {
          const aNorm = normalizeToken(a);
          return (
            a === clean ||
            clean.includes(a) ||
            a.includes(clean) ||
            (cleanNorm.length >= 3 &&
              (aNorm === cleanNorm ||
                aNorm.includes(cleanNorm) ||
                cleanNorm.includes(aNorm)))
          );
        }))
    ) {
      return w;
    }
  }

  // 4. Typo-tolerant fuzzy match (Levenshtein distance <= 2)
  let bestWallet: Wallet | null = null;
  let bestDist = Infinity;
  for (const w of wallets) {
    const candidates = [normalizeToken(w.name)];
    const preset = WALLET_PRESETS.find(
      (p) => p.name.toLowerCase() === w.name.toLowerCase()
    );
    if (preset) {
      for (const a of preset.aliases) candidates.push(normalizeToken(a));
    }
    for (const cand of candidates) {
      if (cand.length < 3 || cleanNorm.length < 3) continue;
      const dist = levenshtein(cleanNorm, cand);
      const maxAllowed = Math.min(2, Math.floor(Math.max(cand.length, cleanNorm.length) / 3));
      if (dist <= maxAllowed && dist < bestDist) {
        bestDist = dist;
        bestWallet = w;
      }
    }
  }

  return bestWallet;
}
