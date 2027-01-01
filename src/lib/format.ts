import type { FinanceSummary, Obligation, Transaction, Wallet } from "@/types/finance";

const idrFormatter = new Intl.NumberFormat("id-ID", {
  style: "currency",
  currency: "IDR",
  maximumFractionDigits: 0,
});

const numberFormatter = new Intl.NumberFormat("id-ID");

export function formatRupiah(amount: number): string {
  if (amount < 0) {
    return `-${idrFormatter.format(Math.abs(amount))}`;
  }
  return idrFormatter.format(amount);
}

export function formatNumberInput(rawDigits: string): string {
  const digits = rawDigits.replace(/\D/g, "");
  if (!digits) return "";
  return numberFormatter.format(Number(digits));
}

export function parseRupiahInput(value: string): number {
  const digits = value.replace(/\D/g, "");
  return digits ? Number(digits) : 0;
}

export function isSameLocalDay(
  isoDate: string,
  reference = new Date(),
  timeZone?: string
): boolean {
  const date = new Date(isoDate);
  if (timeZone) {
    const fmt = new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    });
    return fmt.format(date) === fmt.format(reference);
  }
  return (
    date.getFullYear() === reference.getFullYear() &&
    date.getMonth() === reference.getMonth() &&
    date.getDate() === reference.getDate()
  );
}

export function formatShortDate(isoDate: string): string {
  const date = new Date(isoDate);
  const now = new Date();

  const timeText = date.toLocaleTimeString("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
  });

  if (isSameLocalDay(isoDate, now)) {
    return `Hari ini, ${timeText}`;
  }

  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (isSameLocalDay(isoDate, yesterday)) {
    return `Kemarin, ${timeText}`;
  }

  const dateText = date.toLocaleDateString("id-ID", {
    day: "numeric",
    month: "short",
  });
  return `${dateText}, ${timeText}`;
}

export function computeFinanceSummary(
  transactions: Transaction[],
  obligations: Obligation[],
  targetDays: number,
  referenceDate: Date | null = null,
  timeZone?: string
): FinanceSummary {
  let totalIncome = 0;
  let totalJajan = 0;
  let totalPaidBills = 0;
  let totalAdjustment = 0;
  let todayJajan = 0;

  for (const tx of transactions) {
    if (tx.type === "income") {
      totalIncome += tx.amount;
    } else if (tx.type === "jajan") {
      totalJajan += tx.amount;
      if (referenceDate && isSameLocalDay(tx.created_at, referenceDate, timeZone)) {
        todayJajan += tx.amount;
      }
    } else if (tx.type === "bill_payment") {
      totalPaidBills += tx.amount;
    } else if (tx.type === "adjustment") {
      totalAdjustment += tx.amount;
    }
  }

  const lockedFunds = obligations
    .filter((item) => !item.is_paid)
    .reduce((sum, item) => sum + item.amount, 0);

  const currentBalance =
    totalIncome + totalAdjustment - totalJajan - totalPaidBills;
  const safeToSpend = currentBalance - lockedFunds;

  const safeDays = Math.max(1, targetDays || 30);
  const startOfDaySafe = Math.max(0, safeToSpend + todayJajan);
  const dailyAllowance = Math.floor(startOfDaySafe / safeDays);
  const todayRemaining = dailyAllowance - todayJajan;

  const safeRatio =
    currentBalance > 0
      ? Math.max(0, Math.min(1, safeToSpend / currentBalance))
      : 0;

  let statusLevel: FinanceSummary["statusLevel"] = "safe";
  if (safeToSpend <= 0) {
    statusLevel = "danger";
  } else if (safeRatio < 0.25 || todayRemaining < 0) {
    statusLevel = "warning";
  }

  return {
    totalIncome,
    totalJajan,
    totalPaidBills,
    currentBalance,
    lockedFunds,
    safeToSpend,
    dailyAllowance,
    todayJajan,
    todayRemaining,
    safeRatio,
    statusLevel,
  };
}

export function computeWalletBalances(
  wallets: Wallet[],
  transactions: Transaction[]
): Map<string, number> {
  const balances = new Map<string, number>();
  for (const w of wallets) {
    balances.set(w.id, 0);
  }
  if (wallets.length === 0) return balances;

  const defaultWallet = wallets.find((w) => w.is_default) ?? wallets[0];

  const resolveWalletId = (id?: string | null): string => {
    if (id && balances.has(id)) return id;
    return defaultWallet.id;
  };

  for (const tx of transactions) {
    if (tx.type === "transfer") {
      const fromId = resolveWalletId(tx.wallet_id);
      const toId = resolveWalletId(tx.to_wallet_id);
      if (fromId !== toId) {
        balances.set(fromId, (balances.get(fromId) ?? 0) - tx.amount);
        balances.set(toId, (balances.get(toId) ?? 0) + tx.amount);
      }
      continue;
    }

    const targetId = resolveWalletId(tx.wallet_id);
    const current = balances.get(targetId) ?? 0;

    if (tx.type === "income" || tx.type === "adjustment") {
      balances.set(targetId, current + tx.amount);
    } else if (tx.type === "jajan" || tx.type === "bill_payment") {
      balances.set(targetId, current - tx.amount);
    }
  }

  return balances;
}
