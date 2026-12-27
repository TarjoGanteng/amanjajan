export type TransactionType = "income" | "jajan" | "bill_payment" | "adjustment";

export interface Transaction {
  id: string;
  user_id: string;
  type: TransactionType;
  amount: number;
  title: string;
  category: string;
  obligation_id: string | null;
  created_at: string;
}

export interface Obligation {
  id: string;
  user_id: string;
  title: string;
  amount: number;
  category: string;
  is_paid: boolean;
  is_recurring: boolean;
  paid_at: string | null;
  created_at: string;
}

export interface UserSettings {
  user_id: string;
  target_days: number;
  updated_at: string;
}

export interface FinanceSummary {
  totalIncome: number;
  totalJajan: number;
  totalPaidBills: number;
  currentBalance: number;
  lockedFunds: number;
  safeToSpend: number;
  dailyAllowance: number;
  todayJajan: number;
  todayRemaining: number;
  safeRatio: number;
  statusLevel: "safe" | "warning" | "danger";
}

export const JAJAN_CATEGORIES = [
  "Makan & Minum",
  "Kopi / Camilan",
  "Transportasi",
  "Belanja",
  "Hiburan",
  "Lainnya",
] as const;

export const OBLIGATION_CATEGORIES = [
  "Tagihan",
  "Kos / Sewa",
  "Makan Pokok",
  "Tabungan Wajib",
  "Cicilan",
  "Lainnya",
] as const;

export const INCOME_CATEGORIES = [
  "Gaji / Bulanan",
  "Bonus / Freelance",
  "Uang Saku",
  "Saldo Awal",
  "Lainnya",
] as const;
