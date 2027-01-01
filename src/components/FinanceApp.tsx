"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { onAuthStateChanged, signOut, type User } from "firebase/auth";
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  orderBy,
  query,
  setDoc,
  updateDoc,
  writeBatch,
} from "firebase/firestore";
import {
  Cloud,
  HardDrive,
  History,
  ListChecks,
  LogOut,
  MessageCircle,
  Minus,
  PieChart,
  Plus,
  Smartphone,
  Wallet,
} from "lucide-react";
import { ActionSheetModal, type SheetKind } from "@/components/ActionSheetModal";
import { ActivityTab } from "@/components/ActivityTab";
import { AuthScreen } from "@/components/AuthScreen";
import {
  InstallGuideModal,
  type BeforeInstallPromptEvent,
} from "@/components/InstallGuideModal";
import { ObligationsTab } from "@/components/ObligationsTab";
import { SafeToSpendCard } from "@/components/SafeToSpendCard";
import { SmartAiInput } from "@/components/SmartAiInput";
import { SummaryTab } from "@/components/SummaryTab";
import { ChatBotModal } from "@/components/ChatBotModal";
import { WalletModal, type WalletModalState } from "@/components/WalletModal";
import { WalletsBar } from "@/components/WalletsBar";
import {
  loadDemoState,
  resetDemoState,
  saveDemoState,
} from "@/lib/demo-store";
import {
  getFirebaseAuth,
  getFirestoreDb,
  isFirebaseConfigured,
} from "@/lib/firebase";
import { computeFinanceSummary, computeWalletBalances } from "@/lib/format";
import type { ParsedFinanceItem } from "@/lib/gemini-parser";
import { formatWhatsAppDisplay } from "@/lib/phone";
import { getDefaultWallet, matchWalletByName } from "@/lib/wallets";
import type {
  Obligation,
  Transaction,
  Wallet as WalletItem,
  WalletCategory,
} from "@/types/finance";

type ActiveTab = "obligations" | "activity" | "summary";

export function FinanceApp() {
  const [authReady, setAuthReady] = useState(!isFirebaseConfigured);
  const [user, setUser] = useState<User | null>(null);
  const [isDemoMode, setIsDemoMode] = useState(false);

  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [obligations, setObligations] = useState<Obligation[]>([]);
  const [wallets, setWallets] = useState<WalletItem[]>([]);
  const [targetDays, setTargetDays] = useState<number>(30);
  const [loadingData, setLoadingData] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<ActiveTab>("obligations");
  const [sheet, setSheet] = useState<SheetKind | null>(null);
  const [walletModal, setWalletModal] = useState<WalletModalState | null>(null);
  const [installGuideOpen, setInstallGuideOpen] = useState(false);
  const [chatBotModalOpen, setChatBotModalOpen] = useState(false);
  const [linkedWaPhone, setLinkedWaPhone] = useState<string | null>(null);
  const [linkedTelegramLabel, setLinkedTelegramLabel] = useState<string | null>(null);
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [referenceDate, setReferenceDate] = useState<Date | null>(null);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) setReferenceDate(new Date());
    });
    return () => {
      active = false;
    };
  }, []);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 2800);
    return () => window.clearTimeout(timer);
  }, [toast]);

  // Capture Android Chrome install prompt
  useEffect(() => {
    function handleBeforeInstallPrompt(e: Event) {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    }
    window.addEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
    return () => {
      window.removeEventListener(
        "beforeinstallprompt",
        handleBeforeInstallPrompt
      );
    };
  }, []);

  // Auth listener for Firebase
  useEffect(() => {
    const auth = getFirebaseAuth();
    if (!auth) {
      return;
    }

    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      if (nextUser) {
        setIsDemoMode(false);
      }
      setAuthReady(true);
    });

    return () => unsubscribe();
  }, []);

  // Subscribe to real-time Firestore updates when signed in (so WhatsApp entries appear live)
  useEffect(() => {
    if (!user) return;
    const db = getFirestoreDb();
    if (!db) return;

    let active = true;
    Promise.resolve().then(() => {
      if (active) setLoadingData(true);
    });

    const txCol = collection(db, "users", user.uid, "transactions");
    const obCol = collection(db, "users", user.uid, "obligations");
    const walletCol = collection(db, "users", user.uid, "wallets");
    const prefRef = doc(db, "users", user.uid, "settings", "preferences");

    let txReady = false;
    let obReady = false;
    const checkDone = () => {
      if (active && txReady && obReady) {
        setLoadingData(false);
      }
    };

    const unsubTx = onSnapshot(
      query(txCol, orderBy("created_at", "desc")),
      (snap) => {
        if (!active) return;
        const loadedTx: Transaction[] = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            user_id: user.uid,
            type: data.type,
            amount: Number(data.amount),
            title: String(data.title ?? ""),
            category: String(data.category ?? "Lainnya"),
            obligation_id: data.obligation_id ?? null,
            wallet_id: data.wallet_id ? String(data.wallet_id) : null,
            to_wallet_id: data.to_wallet_id ? String(data.to_wallet_id) : null,
            created_at: String(data.created_at ?? new Date().toISOString()),
          };
        });
        setTransactions(loadedTx);
        txReady = true;
        checkDone();
      },
      (err) => {
        if (active) {
          showToast(err.message || "Gagal memuat transaksi.");
          setLoadingData(false);
        }
      }
    );

    const unsubOb = onSnapshot(
      query(obCol, orderBy("created_at", "desc")),
      (snap) => {
        if (!active) return;
        const loadedOb: Obligation[] = snap.docs
          .map((d) => {
            const data = d.data();
            return {
              id: d.id,
              user_id: user.uid,
              title: String(data.title ?? ""),
              amount: Number(data.amount),
              category: String(data.category ?? "Tagihan"),
              is_paid: Boolean(data.is_paid),
              is_recurring: Boolean(data.is_recurring),
              paid_at: data.paid_at ? String(data.paid_at) : null,
              created_at: String(data.created_at ?? new Date().toISOString()),
            };
          })
          .sort((a, b) => Number(a.is_paid) - Number(b.is_paid));
        setObligations(loadedOb);
        obReady = true;
        checkDone();
      },
      (err) => {
        if (active) {
          showToast(err.message || "Gagal memuat kebutuhan wajib.");
          setLoadingData(false);
        }
      }
    );

    const unsubWallets = onSnapshot(
      query(walletCol, orderBy("created_at", "asc")),
      (snap) => {
        if (!active) return;
        const loadedWallets: WalletItem[] = snap.docs
          .map((d) => {
            const data = d.data();
            return {
              id: d.id,
              user_id: user.uid,
              name: String(data.name ?? "Dompet"),
              category: (data.category as WalletCategory) ?? "other",
              is_default: Boolean(data.is_default),
              created_at: String(data.created_at ?? new Date().toISOString()),
            };
          })
          .sort((a, b) => Number(b.is_default) - Number(a.is_default));
        setWallets(loadedWallets);
      },
      (err) => {
        if (active) {
          showToast(err.message || "Gagal memuat daftar dompet.");
        }
      }
    );

    const unsubPref = onSnapshot(prefRef, (snap) => {
      if (!active) return;
      const prefData = snap.exists() ? snap.data() : null;
      setTargetDays(Number(prefData?.target_days ?? 30));
      const waRaw =
        typeof prefData?.whatsappPhone === "string" && prefData.whatsappPhone
          ? prefData.whatsappPhone
          : null;
      setLinkedWaPhone(waRaw ? formatWhatsAppDisplay(waRaw) : null);
      const tgLabel =
        typeof prefData?.telegramLabel === "string" && prefData.telegramLabel
          ? prefData.telegramLabel
          : typeof prefData?.telegramChatId === "string" && prefData.telegramChatId
            ? `Chat ${prefData.telegramChatId}`
            : null;
      setLinkedTelegramLabel(tgLabel);
    });

    return () => {
      active = false;
      unsubTx();
      unsubOb();
      unsubWallets();
      unsubPref();
    };
  }, [user, showToast]);

  const syncDemo = useCallback(
    (
      nextTx: Transaction[],
      nextOb: Obligation[],
      nextDays = targetDays,
      nextWallets = wallets
    ) => {
      setTransactions(nextTx);
      setObligations(nextOb);
      setTargetDays(nextDays);
      setWallets(nextWallets);
      saveDemoState({
        transactions: nextTx,
        obligations: nextOb,
        wallets: nextWallets,
        targetDays: nextDays,
      });
    },
    [targetDays, wallets]
  );

  const summary = useMemo(
    () =>
      computeFinanceSummary(
        transactions,
        obligations,
        targetDays,
        referenceDate
      ),
    [transactions, obligations, targetDays, referenceDate]
  );

  const walletBalances = useMemo(
    () => computeWalletBalances(wallets, transactions),
    [wallets, transactions]
  );

  const defaultWallet = useMemo(() => getDefaultWallet(wallets), [wallets]);

  const unpaidCount = useMemo(
    () => obligations.filter((o) => !o.is_paid).length,
    [obligations]
  );

  async function handleTriggerInstall() {
    if (!deferredPrompt) return;
    await deferredPrompt.prompt();
    const result = await deferredPrompt.userChoice;
    if (result.outcome === "accepted") {
      setDeferredPrompt(null);
      setInstallGuideOpen(false);
      showToast("Aplikasi sedang dipasang ke layar utama HP Anda!");
    }
  }

  async function handleAddJajan(payload: {
    amount: number;
    title: string;
    category: string;
    walletId: string | null;
  }) {
    const nowIso = new Date().toISOString();
    const resolvedWalletId = payload.walletId ?? defaultWallet?.id ?? null;
    if (isDemoMode) {
      const newTx: Transaction = {
        id: crypto.randomUUID(),
        user_id: "demo-user",
        type: "jajan",
        amount: payload.amount,
        title: payload.title,
        category: payload.category,
        obligation_id: null,
        wallet_id: resolvedWalletId,
        created_at: nowIso,
      };
      syncDemo([newTx, ...transactions], obligations);
      showToast("Jajan dicatat!");
      return;
    }

    const db = getFirestoreDb();
    if (!db || !user) return;
    await addDoc(collection(db, "users", user.uid, "transactions"), {
      type: "jajan",
      amount: payload.amount,
      title: payload.title,
      category: payload.category,
      obligation_id: null,
      wallet_id: resolvedWalletId,
      created_at: nowIso,
    });
    showToast("Jajan dicatat!");
  }

  async function handleExecuteAiItems(items: ParsedFinanceItem[]): Promise<{
    nextTransactions: Transaction[];
    nextObligations: Obligation[];
  }> {
    const nowIso = new Date().toISOString();
    const addedTx: Transaction[] = [];
    const addedOb: Obligation[] = [];

    if (isDemoMode) {
      for (const item of items) {
        if (item.action === "obligation") {
          addedOb.push({
            id: crypto.randomUUID(),
            user_id: "demo-user",
            title: item.title,
            amount: item.amount,
            category: item.category,
            is_paid: false,
            is_recurring: item.is_recurring,
            paid_at: null,
            created_at: nowIso,
          });
        } else if (item.action === "transfer") {
          const fromW =
            matchWalletByName(wallets, item.walletHint) ?? defaultWallet;
          const toW = matchWalletByName(wallets, item.toWalletHint);
          if (!fromW || !toW || fromW.id === toW.id) {
            throw new Error(
              `Dompet tujuan "${item.toWalletHint || "?"}" belum cocok dengan daftar Dompet Saya.`
            );
          }
            addedTx.push({
              id: crypto.randomUUID(),
              user_id: "demo-user",
              type: "transfer",
              amount: item.amount,
              title: `Top-Up: ${fromW.name} → ${toW.name}`,
              category: "Pindah Saldo",
              obligation_id: null,
              wallet_id: fromW.id,
              to_wallet_id: toW.id,
              created_at: nowIso,
            });
            if (item.adminFee && item.adminFee > 0) {
              addedTx.push({
                id: crypto.randomUUID(),
                user_id: "demo-user",
                type: "jajan",
                amount: item.adminFee,
                title: `Biaya Admin ${fromW.name} → ${toW.name}`,
                category: "Lainnya",
                obligation_id: null,
                wallet_id: fromW.id,
                created_at: nowIso,
              });
            }
        } else {
          const targetW =
            matchWalletByName(wallets, item.walletHint) ?? defaultWallet;
          addedTx.push({
            id: crypto.randomUUID(),
            user_id: "demo-user",
            type: item.action,
            amount: item.amount,
            title: item.title,
            category: item.category,
            obligation_id: null,
            wallet_id: targetW?.id ?? null,
            created_at: nowIso,
          });
        }
      }
      const nextTransactions = [...addedTx, ...transactions];
      const nextObligations = [...addedOb, ...obligations];
      syncDemo(nextTransactions, nextObligations);
      return { nextTransactions, nextObligations };
    }

    const db = getFirestoreDb();
    if (!db || !user) {
      return { nextTransactions: transactions, nextObligations: obligations };
    }

    const batch = writeBatch(db);
    for (const item of items) {
      if (item.action === "obligation") {
        const obRef = doc(collection(db, "users", user.uid, "obligations"));
        batch.set(obRef, {
          title: item.title,
          amount: item.amount,
          category: item.category,
          is_paid: false,
          is_recurring: item.is_recurring,
          paid_at: null,
          created_at: nowIso,
        });
        addedOb.push({
          id: obRef.id,
          user_id: user.uid,
          title: item.title,
          amount: item.amount,
          category: item.category,
          is_paid: false,
          is_recurring: item.is_recurring,
          paid_at: null,
          created_at: nowIso,
        });
      } else if (item.action === "transfer") {
        const fromW =
          matchWalletByName(wallets, item.walletHint) ?? defaultWallet;
        const toW = matchWalletByName(wallets, item.toWalletHint);
        if (!fromW || !toW || fromW.id === toW.id) {
          throw new Error(
            `Dompet tujuan "${item.toWalletHint || "?"}" belum cocok dengan daftar Dompet Saya.`
          );
        }
        {
          const txRef = doc(collection(db, "users", user.uid, "transactions"));
          const transferTitle = `Top-Up: ${fromW.name} → ${toW.name}`;
          batch.set(txRef, {
            type: "transfer",
            amount: item.amount,
            title: transferTitle,
            category: "Pindah Saldo",
            obligation_id: null,
            wallet_id: fromW.id,
            to_wallet_id: toW.id,
            created_at: nowIso,
          });
          addedTx.push({
            id: txRef.id,
            user_id: user.uid,
            type: "transfer",
            amount: item.amount,
            title: transferTitle,
            category: "Pindah Saldo",
            obligation_id: null,
            wallet_id: fromW.id,
            to_wallet_id: toW.id,
            created_at: nowIso,
          });
          if (item.adminFee && item.adminFee > 0) {
            const feeRef = doc(
              collection(db, "users", user.uid, "transactions")
            );
            batch.set(feeRef, {
              type: "jajan",
              amount: item.adminFee,
              title: `Biaya Admin ${fromW.name} → ${toW.name}`,
              category: "Lainnya",
              obligation_id: null,
              wallet_id: fromW.id,
              created_at: nowIso,
            });
            addedTx.push({
              id: feeRef.id,
              user_id: user.uid,
              type: "jajan",
              amount: item.adminFee,
              title: `Biaya Admin ${fromW.name} → ${toW.name}`,
              category: "Lainnya",
              obligation_id: null,
              wallet_id: fromW.id,
              created_at: nowIso,
            });
          }
        }
      } else {
        const targetW =
          matchWalletByName(wallets, item.walletHint) ?? defaultWallet;
        const txRef = doc(collection(db, "users", user.uid, "transactions"));
        batch.set(txRef, {
          type: item.action,
          amount: item.amount,
          title: item.title,
          category: item.category,
          obligation_id: null,
          wallet_id: targetW?.id ?? null,
          created_at: nowIso,
        });
        addedTx.push({
          id: txRef.id,
          user_id: user.uid,
          type: item.action,
          amount: item.amount,
          title: item.title,
          category: item.category,
          obligation_id: null,
          wallet_id: targetW?.id ?? null,
          created_at: nowIso,
        });
      }
    }

    await batch.commit();
    const nextTransactions = [...addedTx, ...transactions];
    const nextObligations = [...addedOb, ...obligations];
    return { nextTransactions, nextObligations };
  }

  async function handleAddIncome(payload: {
    amount: number;
    title: string;
    category: string;
    walletId: string | null;
  }) {
    const nowIso = new Date().toISOString();
    const resolvedWalletId = payload.walletId ?? defaultWallet?.id ?? null;
    if (isDemoMode) {
      const newTx: Transaction = {
        id: crypto.randomUUID(),
        user_id: "demo-user",
        type: "income",
        amount: payload.amount,
        title: payload.title,
        category: payload.category,
        obligation_id: null,
        wallet_id: resolvedWalletId,
        created_at: nowIso,
      };
      syncDemo([newTx, ...transactions], obligations);
      showToast("Uang masuk ditambahkan!");
      return;
    }

    const db = getFirestoreDb();
    if (!db || !user) return;
    await addDoc(collection(db, "users", user.uid, "transactions"), {
      type: "income",
      amount: payload.amount,
      title: payload.title,
      category: payload.category,
      obligation_id: null,
      wallet_id: resolvedWalletId,
      created_at: nowIso,
    });
    showToast("Uang masuk ditambahkan!");
  }

  async function handleSaveObligation(payload: {
    id?: string;
    title: string;
    amount: number;
    category: string;
    is_recurring: boolean;
  }) {
    const nowIso = new Date().toISOString();
    if (isDemoMode) {
      if (payload.id) {
        const nextOb = obligations.map((ob) =>
          ob.id === payload.id
            ? {
                ...ob,
                title: payload.title,
                amount: payload.amount,
                category: payload.category,
                is_recurring: payload.is_recurring,
              }
            : ob
        );
        syncDemo(transactions, nextOb);
        showToast("Kebutuhan diperbarui!");
      } else {
        const newOb: Obligation = {
          id: crypto.randomUUID(),
          user_id: "demo-user",
          title: payload.title,
          amount: payload.amount,
          category: payload.category,
          is_paid: false,
          is_recurring: payload.is_recurring,
          paid_at: null,
          created_at: nowIso,
        };
        syncDemo(transactions, [newOb, ...obligations]);
        showToast("Kebutuhan dikunci dari uang jajan!");
      }
      return;
    }

    const db = getFirestoreDb();
    if (!db || !user) return;

    if (payload.id) {
      await updateDoc(doc(db, "users", user.uid, "obligations", payload.id), {
        title: payload.title,
        amount: payload.amount,
        category: payload.category,
        is_recurring: payload.is_recurring,
      });
      showToast("Kebutuhan diperbarui!");
    } else {
      await addDoc(collection(db, "users", user.uid, "obligations"), {
        title: payload.title,
        amount: payload.amount,
        category: payload.category,
        is_paid: false,
        is_recurring: payload.is_recurring,
        paid_at: null,
        created_at: nowIso,
      });
      showToast("Kebutuhan dikunci dari uang jajan!");
    }
  }

  async function handleTogglePaid(ob: Obligation) {
    setBusyId(ob.id);
    const nextPaid = !ob.is_paid;
    const nowIso = new Date().toISOString();

    try {
      if (isDemoMode) {
        const nextOb = obligations.map((item) =>
          item.id === ob.id
            ? { ...item, is_paid: nextPaid, paid_at: nextPaid ? nowIso : null }
            : item
        );

        let nextTx: Transaction[];
        if (nextPaid) {
          const billTx: Transaction = {
            id: crypto.randomUUID(),
            user_id: "demo-user",
            type: "bill_payment",
            amount: ob.amount,
            title: `Bayar: ${ob.title}`,
            category: ob.category,
            obligation_id: ob.id,
            wallet_id: defaultWallet?.id ?? null,
            created_at: nowIso,
          };
          nextTx = [billTx, ...transactions];
        } else {
          nextTx = transactions.filter(
            (tx) => !(tx.type === "bill_payment" && tx.obligation_id === ob.id)
          );
        }

        syncDemo(nextTx, nextOb);
        showToast(
          nextPaid
            ? `${ob.title} ditandai lunas!`
            : `Status lunas ${ob.title} dibatalkan.`
        );
        return;
      }

      const db = getFirestoreDb();
      if (!db || !user) return;

      const batch = writeBatch(db);
      const obRef = doc(db, "users", user.uid, "obligations", ob.id);
      batch.update(obRef, {
        is_paid: nextPaid,
        paid_at: nextPaid ? nowIso : null,
      });

      if (nextPaid) {
        const txRef = doc(collection(db, "users", user.uid, "transactions"));
        batch.set(txRef, {
          type: "bill_payment",
          amount: ob.amount,
          title: `Bayar: ${ob.title}`,
          category: ob.category,
          obligation_id: ob.id,
          wallet_id: defaultWallet?.id ?? null,
          created_at: nowIso,
        });
      } else {
        const linked = transactions.filter(
          (tx) => tx.type === "bill_payment" && tx.obligation_id === ob.id
        );
        for (const tx of linked) {
          batch.delete(doc(db, "users", user.uid, "transactions", tx.id));
        }
      }

      await batch.commit();

      showToast(
        nextPaid
          ? `${ob.title} ditandai lunas!`
          : `Status lunas ${ob.title} dibatalkan.`
      );
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Gagal memperbarui status."
      );
    } finally {
      setBusyId(null);
    }
  }

  async function handleDeleteObligation(ob: Obligation) {
    setBusyId(ob.id);
    try {
      if (isDemoMode) {
        const nextOb = obligations.filter((item) => item.id !== ob.id);
        syncDemo(transactions, nextOb);
        showToast(`"${ob.title}" dihapus.`);
        return;
      }

      const db = getFirestoreDb();
      if (!db || !user) return;
      await deleteDoc(doc(db, "users", user.uid, "obligations", ob.id));

      showToast(`"${ob.title}" dihapus.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Gagal menghapus.");
    } finally {
      setBusyId(null);
    }
  }

  async function handleRestoreRecurring(items: Obligation[]) {
    if (items.length === 0) return;
    setBusyId("restore-recurring");
    const nowIso = new Date().toISOString();

    try {
      if (isDemoMode) {
        const cloned: Obligation[] = items.map((item) => ({
          id: crypto.randomUUID(),
          user_id: "demo-user",
          title: item.title,
          amount: item.amount,
          category: item.category,
          is_paid: false,
          is_recurring: true,
          paid_at: null,
          created_at: nowIso,
        }));
        syncDemo(transactions, [...cloned, ...obligations]);
        showToast(`${cloned.length} tagihan rutin diaktifkan kembali!`);
        return;
      }

      const db = getFirestoreDb();
      if (!db || !user) return;

      const batch = writeBatch(db);

      for (const item of items) {
        const obRef = doc(collection(db, "users", user.uid, "obligations"));
        batch.set(obRef, {
          title: item.title,
          amount: item.amount,
          category: item.category,
          is_paid: false,
          is_recurring: true,
          paid_at: null,
          created_at: nowIso,
        });
      }

      await batch.commit();

      showToast(`${items.length} tagihan rutin diaktifkan kembali!`);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Gagal mengaktifkan tagihan rutin."
      );
    } finally {
      setBusyId(null);
    }
  }

  async function handleDeleteTransaction(tx: Transaction) {
    setBusyId(tx.id);
    try {
      if (isDemoMode) {
        const nextTx = transactions.filter((item) => item.id !== tx.id);
        let nextOb = obligations;
        if (tx.type === "bill_payment" && tx.obligation_id) {
          nextOb = obligations.map((ob) =>
            ob.id === tx.obligation_id
              ? { ...ob, is_paid: false, paid_at: null }
              : ob
          );
        }
        syncDemo(nextTx, nextOb);
        showToast("Catatan transaksi dihapus.");
        return;
      }

      const db = getFirestoreDb();
      if (!db || !user) return;

      const batch = writeBatch(db);
      batch.delete(doc(db, "users", user.uid, "transactions", tx.id));

      const linkedObExists =
        tx.type === "bill_payment" &&
        tx.obligation_id &&
        obligations.some((ob) => ob.id === tx.obligation_id);

      if (linkedObExists && tx.obligation_id) {
        batch.update(doc(db, "users", user.uid, "obligations", tx.obligation_id), {
          is_paid: false,
          paid_at: null,
        });
      }

      await batch.commit();

      showToast("Catatan transaksi dihapus.");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Gagal menghapus.");
    } finally {
      setBusyId(null);
    }
  }

  async function handleSaveTargetDays(days: number) {
    if (isDemoMode) {
      syncDemo(transactions, obligations, days);
      showToast(`Target bertahan diatur ke ${days} hari.`);
      return;
    }

    const db = getFirestoreDb();
    if (!db || !user) return;
    await setDoc(
      doc(db, "users", user.uid, "settings", "preferences"),
      {
        target_days: days,
        updated_at: new Date().toISOString(),
      },
      { merge: true }
    );
    showToast(`Target bertahan diatur ke ${days} hari.`);
  }

  async function handleSaveBalance(payload: {
    newBalance: number;
    note: string;
    walletId: string | null;
  }) {
    const targetWalletId = payload.walletId ?? defaultWallet?.id ?? null;
    const baseBalance =
      wallets.length > 0 && targetWalletId
        ? (walletBalances.get(targetWalletId) ?? 0)
        : summary.currentBalance;
    const diff = payload.newBalance - baseBalance;
    if (diff === 0) {
      showToast("Saldo sudah sesuai.");
      return;
    }

    const nowIso = new Date().toISOString();
    if (isDemoMode) {
      const adjTx: Transaction = {
        id: crypto.randomUUID(),
        user_id: "demo-user",
        type: "adjustment",
        amount: diff,
        title: payload.note,
        category: "Penyesuaian Saldo",
        obligation_id: null,
        wallet_id: targetWalletId,
        created_at: nowIso,
      };
      syncDemo([adjTx, ...transactions], obligations);
      showToast("Saldo berhasil diperbarui!");
      return;
    }

    const db = getFirestoreDb();
    if (!db || !user) return;
    await addDoc(collection(db, "users", user.uid, "transactions"), {
      type: "adjustment",
      amount: diff,
      title: payload.note,
      category: "Penyesuaian Saldo",
      obligation_id: null,
      wallet_id: targetWalletId,
      created_at: nowIso,
    });
    showToast("Saldo berhasil diperbarui!");
  }

  async function handleCreateWallet(payload: {
    name: string;
    category: WalletCategory;
    initialBalance: number;
    isDefault: boolean;
  }) {
    const nowIso = new Date().toISOString();
    const isFirstWallet = wallets.length === 0;
    const balanceDiff = isFirstWallet
      ? payload.initialBalance - summary.currentBalance
      : payload.initialBalance;

    if (isDemoMode) {
      const newWallet: WalletItem = {
        id: crypto.randomUUID(),
        user_id: "demo-user",
        name: payload.name,
        category: payload.category,
        is_default: isFirstWallet || payload.isDefault,
        created_at: nowIso,
      };
      const updatedWallets = (
        payload.isDefault
          ? wallets.map((w) => ({ ...w, is_default: false }))
          : wallets
      ).concat(newWallet);

      let nextTx = transactions;
      if (balanceDiff !== 0) {
        const adjTx: Transaction = {
          id: crypto.randomUUID(),
          user_id: "demo-user",
          type: "adjustment",
          amount: balanceDiff,
          title: `Saldo Awal ${payload.name}`,
          category: "Penyesuaian Saldo",
          obligation_id: null,
          wallet_id: newWallet.id,
          created_at: nowIso,
        };
        nextTx = [adjTx, ...transactions];
      }

      syncDemo(nextTx, obligations, targetDays, updatedWallets);
      showToast(`Dompet "${payload.name}" ditambahkan!`);
      return;
    }

    const db = getFirestoreDb();
    if (!db || !user) return;

    const batch = writeBatch(db);
    if (payload.isDefault) {
      for (const w of wallets) {
        if (w.is_default) {
          batch.update(doc(db, "users", user.uid, "wallets", w.id), {
            is_default: false,
          });
        }
      }
    }

    const newWalletRef = doc(collection(db, "users", user.uid, "wallets"));
    batch.set(newWalletRef, {
      name: payload.name,
      category: payload.category,
      is_default: isFirstWallet || payload.isDefault,
      created_at: nowIso,
    });

    if (balanceDiff !== 0) {
      const txRef = doc(collection(db, "users", user.uid, "transactions"));
      batch.set(txRef, {
        type: "adjustment",
        amount: balanceDiff,
        title: `Saldo Awal ${payload.name}`,
        category: "Penyesuaian Saldo",
        obligation_id: null,
        wallet_id: newWalletRef.id,
        created_at: nowIso,
      });
    }

    await batch.commit();
    showToast(`Dompet "${payload.name}" ditambahkan!`);
  }

  async function handleSetDefaultWallet(walletId: string) {
    if (isDemoMode) {
      const nextWallets = wallets.map((w) => ({
        ...w,
        is_default: w.id === walletId,
      }));
      syncDemo(transactions, obligations, targetDays, nextWallets);
      showToast("Dompet utama diperbarui!");
      return;
    }

    const db = getFirestoreDb();
    if (!db || !user) return;

    const batch = writeBatch(db);
    for (const w of wallets) {
      if (w.is_default && w.id !== walletId) {
        batch.update(doc(db, "users", user.uid, "wallets", w.id), {
          is_default: false,
        });
      }
    }
    batch.update(doc(db, "users", user.uid, "wallets", walletId), {
      is_default: true,
    });
    await batch.commit();
    showToast("Dompet utama diperbarui!");
  }

  async function handleDeleteWallet(wallet: WalletItem) {
    const remaining = wallets.filter((w) => w.id !== wallet.id);
    const needNewDefault = wallet.is_default && remaining.length > 0;

    if (isDemoMode) {
      const nextWallets = remaining.map((w, idx) => ({
        ...w,
        is_default: needNewDefault ? idx === 0 : w.is_default,
      }));
      syncDemo(transactions, obligations, targetDays, nextWallets);
      showToast(`Dompet "${wallet.name}" dihapus.`);
      return;
    }

    const db = getFirestoreDb();
    if (!db || !user) return;

    const batch = writeBatch(db);
    batch.delete(doc(db, "users", user.uid, "wallets", wallet.id));
    if (needNewDefault) {
      batch.update(doc(db, "users", user.uid, "wallets", remaining[0].id), {
        is_default: true,
      });
    }
    await batch.commit();
    showToast(`Dompet "${wallet.name}" dihapus.`);
  }

  async function handleTransferWallet(payload: {
    fromWalletId: string;
    toWalletId: string;
    amount: number;
    adminFee: number;
    note: string;
  }) {
    const fromW = wallets.find((w) => w.id === payload.fromWalletId);
    const toW = wallets.find((w) => w.id === payload.toWalletId);
    if (!fromW || !toW) return;

    const nowIso = new Date().toISOString();
    const transferTitle =
      payload.note || `Top-Up: ${fromW.name} → ${toW.name}`;

    if (isDemoMode) {
      const added: Transaction[] = [
        {
          id: crypto.randomUUID(),
          user_id: "demo-user",
          type: "transfer",
          amount: payload.amount,
          title: transferTitle,
          category: "Pindah Saldo",
          obligation_id: null,
          wallet_id: fromW.id,
          to_wallet_id: toW.id,
          created_at: nowIso,
        },
      ];
      if (payload.adminFee > 0) {
        added.push({
          id: crypto.randomUUID(),
          user_id: "demo-user",
          type: "jajan",
          amount: payload.adminFee,
          title: `Biaya Admin ${fromW.name} → ${toW.name}`,
          category: "Lainnya",
          obligation_id: null,
          wallet_id: fromW.id,
          created_at: nowIso,
        });
      }
      syncDemo([...added, ...transactions], obligations);
      showToast(`Saldo dipindahkan ke ${toW.name}!`);
      return;
    }

    const db = getFirestoreDb();
    if (!db || !user) return;

    const batch = writeBatch(db);
    const transferRef = doc(collection(db, "users", user.uid, "transactions"));
    batch.set(transferRef, {
      type: "transfer",
      amount: payload.amount,
      title: transferTitle,
      category: "Pindah Saldo",
      obligation_id: null,
      wallet_id: fromW.id,
      to_wallet_id: toW.id,
      created_at: nowIso,
    });

    if (payload.adminFee > 0) {
      const feeRef = doc(collection(db, "users", user.uid, "transactions"));
      batch.set(feeRef, {
        type: "jajan",
        amount: payload.adminFee,
        title: `Biaya Admin ${fromW.name} → ${toW.name}`,
        category: "Lainnya",
        obligation_id: null,
        wallet_id: fromW.id,
        created_at: nowIso,
      });
    }

    await batch.commit();
    showToast(`Saldo dipindahkan ke ${toW.name}!`);
  }

  async function handleSignOut() {
    if (isDemoMode) {
      setIsDemoMode(false);
      return;
    }
    const auth = getFirebaseAuth();
    if (auth) {
      await signOut(auth);
      setTransactions([]);
      setObligations([]);
      setWallets([]);
    }
  }

  function handleResetDemo() {
    const emptyState = resetDemoState(true);
    setTransactions(emptyState.transactions);
    setObligations(emptyState.obligations);
    setWallets(emptyState.wallets);
    setTargetDays(emptyState.targetDays);
    showToast("Data demo dikosongkan. Siap diisi dari Rp 0!");
  }

  if (!authReady) {
    return (
      <div className="min-h-dvh flex items-center justify-center bg-slate-50">
        <div className="flex flex-col items-center gap-3 text-slate-500">
          <div className="h-10 w-10 animate-spin rounded-full border-4 border-emerald-600 border-t-transparent" />
          <p className="text-sm font-medium">Menyiapkan dompet...</p>
        </div>
      </div>
    );
  }

  function handleEnterDemo() {
    const demo = loadDemoState();
    setTransactions(demo.transactions);
    setObligations(demo.obligations);
    setWallets(demo.wallets);
    setTargetDays(demo.targetDays);
    setIsDemoMode(true);
  }

  if (!user && !isDemoMode) {
    return (
      <>
        <AuthScreen
          onEnterDemo={handleEnterDemo}
          onOpenInstallGuide={() => setInstallGuideOpen(true)}
        />
        <InstallGuideModal
          open={installGuideOpen}
          onClose={() => setInstallGuideOpen(false)}
          deferredPrompt={deferredPrompt}
          onTriggerInstall={handleTriggerInstall}
        />
      </>
    );
  }

  return (
    <div className="min-h-dvh bg-slate-50 text-slate-900">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/90 backdrop-blur-md pt-[env(safe-area-inset-top)]">
        <div className="mx-auto flex max-w-lg items-center justify-between px-4 py-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-xs">
              <Wallet className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h1 className="text-base font-bold leading-tight text-slate-900">
                AmanJajan
              </h1>
              <p className="flex items-center gap-1 truncate text-[11px] font-medium text-slate-500">
                {isDemoMode ? (
                  <>
                    <HardDrive className="h-3 w-3 text-amber-600 shrink-0" />
                    <span>Mode Demo Lokal</span>
                  </>
                ) : (
                  <>
                    <Cloud className="h-3 w-3 text-emerald-600 shrink-0" />
                    <span className="truncate">
                      {user?.displayName || user?.email}
                    </span>
                  </>
                )}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setChatBotModalOpen(true)}
              aria-label="Hubungkan Chat Bot"
              className="relative inline-flex items-center gap-1 rounded-xl bg-emerald-50 px-2.5 py-2 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-200 hover:bg-emerald-100"
            >
              <MessageCircle className="h-3.5 w-3.5" />
              <span>Bot</span>
              {(linkedTelegramLabel || linkedWaPhone) && (
                <span className="h-2 w-2 rounded-full bg-emerald-500" />
              )}
            </button>
            <button
              type="button"
              onClick={() => setInstallGuideOpen(true)}
              aria-label="Pasang di HP"
              className="inline-flex items-center gap-1 rounded-xl bg-slate-100 px-2.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-200"
            >
              <Smartphone className="h-3.5 w-3.5 text-emerald-600" />
              <span className="hidden xs:inline">Install</span>
            </button>
            <button
              type="button"
              onClick={handleSignOut}
              aria-label="Keluar"
              className="rounded-xl p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-lg space-y-4 px-4 pt-4 pb-32">
        <SafeToSpendCard
          summary={summary}
          targetDays={targetDays}
          unpaidCount={unpaidCount}
          onEditTargetDays={() => setSheet({ type: "target_days" })}
          onEditBalance={() => setSheet({ type: "edit_balance" })}
        />

        <WalletsBar
          wallets={wallets}
          walletBalances={walletBalances}
          onAddWallet={() => setWalletModal({ mode: "add" })}
          onSelectWallet={(w) => setWalletModal({ mode: "manage", wallet: w })}
          onOpenTransfer={() => setWalletModal({ mode: "transfer" })}
        />

        <SmartAiInput
          transactions={transactions}
          obligations={obligations}
          wallets={wallets}
          targetDays={targetDays}
          referenceDate={referenceDate}
          onExecuteItems={handleExecuteAiItems}
        />

        {/* Navigation Tabs */}
        <div className="grid grid-cols-3 gap-1 rounded-2xl bg-slate-200/70 p-1">
          {[
            {
              key: "obligations" as const,
              label: "Kebutuhan",
              icon: ListChecks,
              badge: unpaidCount > 0 ? unpaidCount : undefined,
            },
            {
              key: "activity" as const,
              label: "Aktivitas",
              icon: History,
            },
            {
              key: "summary" as const,
              label: "Ringkasan",
              icon: PieChart,
            },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setActiveTab(tab.key)}
                className={`flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-bold transition ${
                  active
                    ? "bg-white text-slate-900 shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{tab.label}</span>
                {tab.badge !== undefined && (
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[10px] leading-none ${
                      active
                        ? "bg-amber-100 text-amber-800"
                        : "bg-slate-300 text-slate-700"
                    }`}
                  >
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {loadingData ? (
          <div className="rounded-2xl bg-white p-8 text-center text-sm text-slate-500 ring-1 ring-slate-200/80">
            Memuat data keuangan Anda...
          </div>
        ) : activeTab === "obligations" ? (
          <ObligationsTab
            obligations={obligations}
            busyId={busyId}
            onAddNew={() => setSheet({ type: "obligation" })}
            onEdit={(ob) => setSheet({ type: "obligation", editing: ob })}
            onTogglePaid={handleTogglePaid}
            onDelete={handleDeleteObligation}
            onRestoreRecurring={handleRestoreRecurring}
          />
        ) : activeTab === "activity" ? (
          <ActivityTab
            transactions={transactions}
            wallets={wallets}
            busyId={busyId}
            onDeleteTransaction={handleDeleteTransaction}
          />
        ) : (
          <SummaryTab
            summary={summary}
            transactions={transactions}
            obligations={obligations}
            targetDays={targetDays}
            isDemoMode={isDemoMode}
            onEditTargetDays={() => setSheet({ type: "target_days" })}
            onEditBalance={() => setSheet({ type: "edit_balance" })}
            onResetDemo={handleResetDemo}
          />
        )}
      </main>

      {/* Toast Notification */}
      {toast && (
        <div className="pointer-events-none fixed inset-x-0 bottom-24 z-40 flex justify-center px-4">
          <div className="rounded-full bg-slate-900 px-4 py-2 text-xs font-semibold text-white shadow-lg">
            {toast}
          </div>
        </div>
      )}

      {/* Sticky Bottom Action Bar (Safe-Area Aware) */}
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200/80 bg-white/95 backdrop-blur-md pb-[env(safe-area-inset-bottom)]">
        <div className="mx-auto grid max-w-lg grid-cols-2 gap-3 px-4 py-3">
          <button
            type="button"
            onClick={() => setSheet({ type: "income" })}
            className="flex items-center justify-center gap-2 rounded-2xl bg-emerald-50 py-3.5 text-sm font-bold text-emerald-700 ring-1 ring-emerald-200 transition hover:bg-emerald-100 active:scale-[0.98]"
          >
            <Plus className="h-4 w-4" />
            Uang Masuk
          </button>
          <button
            type="button"
            onClick={() => setSheet({ type: "jajan" })}
            className="flex items-center justify-center gap-2 rounded-2xl bg-rose-600 py-3.5 text-sm font-bold text-white shadow-md shadow-rose-600/20 transition hover:bg-rose-700 active:scale-[0.98]"
          >
            <Minus className="h-4 w-4" />
            Catat Jajan
          </button>
        </div>
      </div>

      {/* Modals */}
      <ActionSheetModal
        sheet={sheet}
        currentTargetDays={targetDays}
        currentBalance={summary.currentBalance}
        lockedFunds={summary.lockedFunds}
        wallets={wallets}
        walletBalances={walletBalances}
        defaultWalletId={defaultWallet?.id ?? null}
        onClose={() => setSheet(null)}
        onAddJajan={handleAddJajan}
        onAddIncome={handleAddIncome}
        onSaveObligation={handleSaveObligation}
        onSaveTargetDays={handleSaveTargetDays}
        onSaveBalance={handleSaveBalance}
      />

      <WalletModal
        modal={walletModal}
        wallets={wallets}
        walletBalances={walletBalances}
        currentTotalBalance={summary.currentBalance}
        onClose={() => setWalletModal(null)}
        onCreateWallet={handleCreateWallet}
        onSetDefaultWallet={handleSetDefaultWallet}
        onDeleteWallet={handleDeleteWallet}
        onEditWalletBalance={(walletId) =>
          setSheet({ type: "edit_balance", walletId })
        }
        onTransferWallet={handleTransferWallet}
        onSwitchToTransfer={(fromWalletId) =>
          setWalletModal({ mode: "transfer", initialFromId: fromWalletId })
        }
      />

      <InstallGuideModal
        open={installGuideOpen}
        onClose={() => setInstallGuideOpen(false)}
        deferredPrompt={deferredPrompt}
        onTriggerInstall={handleTriggerInstall}
      />

      <ChatBotModal
        open={chatBotModalOpen}
        isDemoMode={isDemoMode}
        linkedWaPhone={linkedWaPhone}
        linkedTelegramLabel={linkedTelegramLabel}
        getIdToken={async () => (user ? user.getIdToken() : null)}
        onWaChange={(phone) => setLinkedWaPhone(phone)}
        onTelegramChange={(label) => setLinkedTelegramLabel(label)}
        onClose={() => setChatBotModalOpen(false)}
      />
    </div>
  );
}
