import { getAdminDb } from "@/lib/firebase-admin";
import { computeFinanceSummary, formatRupiah } from "@/lib/format";
import { parseNaturalFinanceMessage } from "@/lib/gemini-parser";
import type { Obligation, Transaction } from "@/types/finance";

export function buildWalletSummaryText(
  headerLines: string[],
  transactions: Transaction[],
  obligations: Obligation[],
  targetDays: number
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

  return [
    ...headerLines,
    "",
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
  const parsed = await parseNaturalFinanceMessage(text);

  if (parsed.intent === "unknown") {
    return [
      parsed.replyHint,
      "",
      "Contoh perintah:",
      "• makan 20 ribu",
      "• gajian 3,5 juta",
      "• bayar kos 950rb wajib",
      "• cek sisa",
    ].join("\n");
  }

  const db = getAdminDb();
  const [txSnap, obSnap, prefSnap] = await Promise.all([
    db.collection(`users/${userId}/transactions`).get(),
    db.collection(`users/${userId}/obligations`).get(),
    db.doc(`users/${userId}/settings/preferences`).get(),
  ]);

  const transactions: Transaction[] = txSnap.docs.map((d) => {
    const data = d.data();
    return {
      id: d.id,
      user_id: userId,
      type: data.type,
      amount: Number(data.amount),
      title: String(data.title ?? ""),
      category: String(data.category ?? "Lainnya"),
      obligation_id: data.obligation_id ?? null,
      created_at: String(data.created_at ?? new Date().toISOString()),
    };
  });

  const obligations: Obligation[] = obSnap.docs.map((d) => {
    const data = d.data();
    return {
      id: d.id,
      user_id: userId,
      title: String(data.title ?? ""),
      amount: Number(data.amount),
      category: String(data.category ?? "Tagihan"),
      is_paid: Boolean(data.is_paid),
      is_recurring: Boolean(data.is_recurring),
      paid_at: data.paid_at ? String(data.paid_at) : null,
      created_at: String(data.created_at ?? new Date().toISOString()),
    };
  });

  const targetDays = Number(prefSnap.data()?.target_days ?? 30);

  if (parsed.intent === "summary") {
    return buildWalletSummaryText(
      ["📊 Ringkasan Dompet AmanJajan"],
      transactions,
      obligations,
      targetDays
    );
  }

  const nowIso = new Date().toISOString();
  const batch = db.batch();
  const recordedLines: string[] = ["✅ Tercatat di AmanJajan:"];

  for (const item of parsed.items) {
    if (item.action === "obligation") {
      const obRef = db.collection(`users/${userId}/obligations`).doc();
      batch.set(obRef, {
        title: item.title,
        amount: item.amount,
        category: item.category,
        is_paid: false,
        is_recurring: item.is_recurring,
        paid_at: null,
        created_at: nowIso,
      });
      obligations.unshift({
        id: obRef.id,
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
    } else {
      const txRef = db.collection(`users/${userId}/transactions`).doc();
      batch.set(txRef, {
        type: item.action,
        amount: item.amount,
        title: item.title,
        category: item.category,
        obligation_id: null,
        created_at: nowIso,
      });
      transactions.unshift({
        id: txRef.id,
        user_id: userId,
        type: item.action,
        amount: item.amount,
        title: item.title,
        category: item.category,
        obligation_id: null,
        created_at: nowIso,
      });
      const sign = item.action === "income" ? "+" : "-";
      recordedLines.push(
        `• ${item.title} (${sign}${formatRupiah(item.amount)})`
      );
    }
  }

  await batch.commit();

  return buildWalletSummaryText(
    recordedLines,
    transactions,
    obligations,
    targetDays
  );
}
