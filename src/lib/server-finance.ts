import { fsAddDoc, fsGetDoc, fsListDocs } from "@/lib/firebase-admin";
import {
  computeFinanceSummary,
  computeWalletBalances,
  formatRupiah,
} from "@/lib/format";
import { parseNaturalFinanceMessage } from "@/lib/gemini-parser";
import { getDefaultWallet, matchWalletByName } from "@/lib/wallets";
import type {
  Obligation,
  Transaction,
  Wallet,
  WalletCategory,
} from "@/types/finance";

export interface UserFinanceSnapshot {
  transactions: Transaction[];
  obligations: Obligation[];
  wallets: Wallet[];
  targetDays: number;
}

export async function loadUserFinanceSnapshot(
  userId: string
): Promise<UserFinanceSnapshot> {
  const [txDocs, obDocs, walletDocs, prefData] = await Promise.all([
    fsListDocs(`users/${userId}/transactions`),
    fsListDocs(`users/${userId}/obligations`),
    fsListDocs(`users/${userId}/wallets`),
    fsGetDoc(`users/${userId}/settings/preferences`),
  ]);

  const transactions: Transaction[] = txDocs.map(({ id, data }) => ({
    id,
    user_id: userId,
    type: data.type as Transaction["type"],
    amount: Number(data.amount),
    title: String(data.title ?? ""),
    category: String(data.category ?? "Lainnya"),
    obligation_id: data.obligation_id ? String(data.obligation_id) : null,
    wallet_id: data.wallet_id ? String(data.wallet_id) : null,
    to_wallet_id: data.to_wallet_id ? String(data.to_wallet_id) : null,
    created_at: String(data.created_at ?? new Date().toISOString()),
  }));

  const obligations: Obligation[] = obDocs.map(({ id, data }) => ({
    id,
    user_id: userId,
    title: String(data.title ?? ""),
    amount: Number(data.amount),
    category: String(data.category ?? "Tagihan"),
    is_paid: Boolean(data.is_paid),
    is_recurring: Boolean(data.is_recurring),
    paid_at: data.paid_at ? String(data.paid_at) : null,
    created_at: String(data.created_at ?? new Date().toISOString()),
  }));

  const wallets: Wallet[] = walletDocs
    .map(({ id, data }) => ({
      id,
      user_id: userId,
      name: String(data.name ?? "Dompet"),
      category: (data.category as WalletCategory) ?? "other",
      is_default: Boolean(data.is_default),
      created_at: String(data.created_at ?? new Date().toISOString()),
    }))
    .sort((a, b) => Number(b.is_default) - Number(a.is_default));

  const targetDays = Number(prefData?.target_days ?? 30);

  return { transactions, obligations, wallets, targetDays };
}

export function buildWalletSummaryText(
  headerLines: string[],
  transactions: Transaction[],
  obligations: Obligation[],
  targetDays: number,
  wallets: Wallet[] = []
): string {
  const summary = computeFinanceSummary(
    transactions,
    obligations,
    targetDays,
    new Date(),
    "Asia/Jakarta"
  );

  const statusEmoji =
    summary.statusLevel === "safe"
      ? "🟢"
      : summary.statusLevel === "warning"
        ? "🟡"
        : "🔴";

  const remainingTodayText =
    summary.todayRemaining >= 0
      ? `Sisa hr ini: ${formatRupiah(summary.todayRemaining)}`
      : `Lewat batas hr ini: ${formatRupiah(Math.abs(summary.todayRemaining))}`;

  const walletLines: string[] = [];
  if (wallets.length > 0) {
    const balances = computeWalletBalances(wallets, transactions);
    const parts = wallets.map(
      (w) => `${w.name}: ${formatRupiah(balances.get(w.id) ?? 0)}`
    );
    walletLines.push(`🏦 Dompet: ${parts.join(" | ")}`);
  }

  return [
    ...headerLines,
    "",
    ...walletLines,
    `💰 Saldo Total: ${formatRupiah(summary.currentBalance)}`,
    `🔒 Terkunci Wajib: ${formatRupiah(summary.lockedFunds)}`,
    `${statusEmoji} Sisa Aman Jajan: ${formatRupiah(summary.safeToSpend)}`,
    `📅 Jatah Harian (${targetDays} hr): ${formatRupiah(summary.dailyAllowance)} (${remainingTodayText})`,
  ].join("\n");
}

export async function processNaturalFinanceCommandForUser(
  userId: string,
  rawText: string
): Promise<string> {
  const text = rawText.trim();
  const snapshot = await loadUserFinanceSnapshot(userId);
  const { transactions, obligations, wallets, targetDays } = snapshot;

  const parsed = await parseNaturalFinanceMessage(
    text,
    wallets.map((w) => w.name)
  );

  if (parsed.intent === "unknown") {
    return [
      parsed.replyHint,
      "",
      "Contoh perintah:",
      "• beli makan 20 rb",
      "• kopi 18 rb pakai dana",
      "• dapet duit 2 jt",
      "• top up dana 100 rb dari bca",
      "• bayar kos 950rb wajib",
      "• cek sisa",
    ].join("\n");
  }

  if (parsed.intent === "summary") {
    return buildWalletSummaryText(
      ["📊 Ringkasan Dompet AmanJajan"],
      transactions,
      obligations,
      targetDays,
      wallets
    );
  }

  const defaultWallet = getDefaultWallet(wallets);
  const nowIso = new Date().toISOString();
  const recordedLines: string[] = ["✅ Tercatat di AmanJajan:"];

  for (const item of parsed.items) {
    if (item.action === "obligation") {
      const id = await fsAddDoc(`users/${userId}/obligations`, {
        title: item.title,
        amount: item.amount,
        category: item.category,
        is_paid: false,
        is_recurring: item.is_recurring,
        paid_at: null,
        created_at: nowIso,
      });
      obligations.unshift({
        id,
        user_id: userId,
        title: item.title,
        amount: item.amount,
        category: item.category,
        is_paid: false,
        is_recurring: item.is_recurring,
        paid_at: null,
        created_at: nowIso,
      });
      recordedLines.push(
        `• Dikunci: ${item.title} (${formatRupiah(item.amount)})`
      );
      continue;
    }

    if (item.action === "transfer") {
      const fromWallet =
        matchWalletByName(wallets, item.walletHint) ?? defaultWallet;
      const toWallet = matchWalletByName(wallets, item.toWalletHint);

      if (!fromWallet || !toWallet || fromWallet.id === toWallet.id) {
        recordedLines.push(
          `⚠️ Pindah saldo dilewati: dompet (${item.walletHint ?? "asal"} → ${item.toWalletHint ?? "tujuan"}) belum ditemukan di daftar Dompet Saya.`
        );
        continue;
      }

      const transferTitle = `Top-Up: ${fromWallet.name} → ${toWallet.name}`;
      const id = await fsAddDoc(`users/${userId}/transactions`, {
        type: "transfer",
        amount: item.amount,
        title: transferTitle,
        category: "Pindah Saldo",
        obligation_id: null,
        wallet_id: fromWallet.id,
        to_wallet_id: toWallet.id,
        created_at: nowIso,
      });
      transactions.unshift({
        id,
        user_id: userId,
        type: "transfer",
        amount: item.amount,
        title: transferTitle,
        category: "Pindah Saldo",
        obligation_id: null,
        wallet_id: fromWallet.id,
        to_wallet_id: toWallet.id,
        created_at: nowIso,
      });
      recordedLines.push(
        `• Pindah Saldo: ${fromWallet.name} → ${toWallet.name} (${formatRupiah(item.amount)})`
      );

      if (item.adminFee && item.adminFee > 0) {
        const feeId = await fsAddDoc(`users/${userId}/transactions`, {
          type: "jajan",
          amount: item.adminFee,
          title: `Biaya Admin ${fromWallet.name} → ${toWallet.name}`,
          category: "Lainnya",
          obligation_id: null,
          wallet_id: fromWallet.id,
          created_at: nowIso,
        });
        transactions.unshift({
          id: feeId,
          user_id: userId,
          type: "jajan",
          amount: item.adminFee,
          title: `Biaya Admin ${fromWallet.name} → ${toWallet.name}`,
          category: "Lainnya",
          obligation_id: null,
          wallet_id: fromWallet.id,
          created_at: nowIso,
        });
        recordedLines.push(
          `• Biaya Admin: -${formatRupiah(item.adminFee)} (${fromWallet.name})`
        );
      }
      continue;
    }

    const matchedWallet =
      matchWalletByName(wallets, item.walletHint) ?? defaultWallet;
    const id = await fsAddDoc(`users/${userId}/transactions`, {
      type: item.action,
      amount: item.amount,
      title: item.title,
      category: item.category,
      obligation_id: null,
      wallet_id: matchedWallet?.id ?? null,
      created_at: nowIso,
    });
    transactions.unshift({
      id,
      user_id: userId,
      type: item.action,
      amount: item.amount,
      title: item.title,
      category: item.category,
      obligation_id: null,
      wallet_id: matchedWallet?.id ?? null,
      created_at: nowIso,
    });
    const sign = item.action === "income" ? "+" : "-";
    const wTag = matchedWallet ? ` [${matchedWallet.name}]` : "";
    recordedLines.push(
      `• ${item.title} (${sign}${formatRupiah(item.amount)})${wTag}`
    );
  }

  return buildWalletSummaryText(
    recordedLines,
    transactions,
    obligations,
    targetDays,
    wallets
  );
}
