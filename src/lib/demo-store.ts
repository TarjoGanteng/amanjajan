import type { Obligation, Transaction, Wallet } from "@/types/finance";

const STORAGE_KEY = "amanjajan_demo_state_v2";

export interface DemoState {
  transactions: Transaction[];
  obligations: Obligation[];
  wallets: Wallet[];
  targetDays: number;
}

function createInitialDemoState(): DemoState {
  const now = new Date();
  const hoursAgo = (h: number) =>
    new Date(now.getTime() - h * 60 * 60 * 1000).toISOString();

  return {
    targetDays: 25,
    wallets: [
      {
        id: "demo-w-bca",
        user_id: "demo-user",
        name: "BCA Mobile",
        category: "bank",
        is_default: true,
        created_at: hoursAgo(50),
      },
      {
        id: "demo-w-dana",
        user_id: "demo-user",
        name: "DANA",
        category: "ewallet",
        is_default: false,
        created_at: hoursAgo(49),
      },
      {
        id: "demo-w-spay",
        user_id: "demo-user",
        name: "ShopeePay",
        category: "ewallet",
        is_default: false,
        created_at: hoursAgo(49),
      },
    ],
    transactions: [
      {
        id: "demo-tx-1",
        user_id: "demo-user",
        type: "income",
        amount: 3500000,
        title: "Pemasukan Bulanan",
        category: "Gaji / Bulanan",
        obligation_id: null,
        wallet_id: "demo-w-bca",
        created_at: hoursAgo(48),
      },
      {
        id: "demo-tx-transfer-1",
        user_id: "demo-user",
        type: "transfer",
        amount: 200000,
        title: "Top-Up: BCA Mobile → DANA",
        category: "Pindah Saldo",
        obligation_id: null,
        wallet_id: "demo-w-bca",
        to_wallet_id: "demo-w-dana",
        created_at: hoursAgo(30),
      },
      {
        id: "demo-tx-2",
        user_id: "demo-user",
        type: "bill_payment",
        amount: 150000,
        title: "Bayar: Paket Internet & Kuota",
        category: "Tagihan",
        obligation_id: "demo-ob-2",
        wallet_id: "demo-w-bca",
        created_at: hoursAgo(26),
      },
      {
        id: "demo-tx-3",
        user_id: "demo-user",
        type: "jajan",
        amount: 24000,
        title: "Es Kopi Susu",
        category: "Kopi / Camilan",
        obligation_id: null,
        wallet_id: "demo-w-dana",
        created_at: hoursAgo(3),
      },
    ],
    obligations: [
      {
        id: "demo-ob-1",
        user_id: "demo-user",
        title: "Bayar Kos",
        amount: 950000,
        category: "Kos / Sewa",
        is_paid: false,
        is_recurring: true,
        paid_at: null,
        created_at: hoursAgo(47),
      },
      {
        id: "demo-ob-2",
        user_id: "demo-user",
        title: "Paket Internet & Kuota",
        amount: 150000,
        category: "Tagihan",
        is_paid: true,
        is_recurring: true,
        paid_at: hoursAgo(26),
        created_at: hoursAgo(47),
      },
      {
        id: "demo-ob-3",
        user_id: "demo-user",
        title: "Anggaran Makan Pokok",
        amount: 900000,
        category: "Makan Pokok",
        is_paid: false,
        is_recurring: true,
        paid_at: null,
        created_at: hoursAgo(46),
      },
      {
        id: "demo-ob-4",
        user_id: "demo-user",
        title: "Tabungan Wajib (Dikunci)",
        amount: 500000,
        category: "Tabungan Wajib",
        is_paid: false,
        is_recurring: true,
        paid_at: null,
        created_at: hoursAgo(46),
      },
    ],
  };
}

export function loadDemoState(): DemoState {
  if (typeof window === "undefined") {
    return createInitialDemoState();
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const initial = createInitialDemoState();
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(initial));
      return initial;
    }
    const parsed = JSON.parse(raw) as Partial<DemoState>;
    return {
      transactions: parsed.transactions ?? [],
      obligations: parsed.obligations ?? [],
      wallets: parsed.wallets ?? [],
      targetDays: parsed.targetDays ?? 30,
    };
  } catch {
    return createInitialDemoState();
  }
}

export function saveDemoState(state: DemoState): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors
  }
}

export function resetDemoState(empty = false): DemoState {
  const next: DemoState = empty
    ? { transactions: [], obligations: [], wallets: [], targetDays: 30 }
    : createInitialDemoState();
  saveDemoState(next);
  return next;
}
