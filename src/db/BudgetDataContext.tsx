import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { AppState } from 'react-native';
import { useSQLiteContext } from 'expo-sqlite';
import {
  AMEX_PACKAGE,
  drainCapturedNotifications,
  setEnabledCapturePackages,
  subscribeToCapturedNotifications,
  VENMO_PACKAGE,
  type CapturedNotification,
} from '../../modules/mint-notification-listener';
import {
  DEFAULT_MONTHLY_BUDGET_CENTS,
  resolveBudgetForMonth,
} from '../utils/budget';
import {
  parseSpendNotification,
  suggestCategoryIdForNotification,
} from '../utils/notificationParser';
import {
  formatYM,
  formatYMD,
  getTodayYMD,
  parseYMD,
  shiftMonth,
} from '../utils/dates';
import {
  approvePendingTransaction,
  archiveCategory,
  bulkImportCsvTransactions,
  clearMonthlyBudget,
  countAllTransactions,
  createCategory,
  createTransaction,
  getAppSetting,
  getExistingImportHashes,
  insertPendingNotifications,
  listAllConfirmedTransactions,
  listCategories,
  listMerchantRules,
  listMonthlyBudgets,
  listPendingTransactions,
  listTransactionsForMonth,
  reorderCategories,
  setAppSetting,
  setMonthlyBudget,
  softDeleteTransaction,
  updateCategory,
  updateTransaction,
  upsertMerchantRule,
  type BulkImportCategoryInput,
  type BulkImportRowInput,
} from './repository';
import { serializeTransactionsToCsv } from '../utils/csv';
import type {
  Category,
  CategoryIconKey,
  MerchantRule,
  Transaction,
  TransactionStatus,
} from './types';

export interface QuickAddState {
  visible: boolean;
  editingTransaction: Transaction | null;
  presetDate: string;
}

interface BudgetDataContextValue {
  ready: boolean;
  viewYear: number;
  viewMonth: number;
  selectedDate: string;
  categories: Category[];
  allCategoriesById: Record<string, Category>;
  defaultBudgetCents: number;
  budgetsByMonth: Record<string, number>;
  monthTransactions: Transaction[];
  pendingTransactions: Transaction[];
  merchantRules: MerchantRule[];
  autoCaptureVenmo: boolean;
  autoCaptureAmex: boolean;
  transactionCount: number;
  quickAdd: QuickAddState;
  setSelectedDate: (ymd: string) => void;
  setViewYearMonth: (year: number, month: number) => void;
  goToPrevMonth: () => void;
  goToNextMonth: () => void;
  jumpToToday: () => void;
  getBudgetForMonth: (monthKey: string) => number;
  hasCustomBudgetForMonth: (monthKey: string) => boolean;
  saveDefaultBudget: (budgetCents: number) => Promise<void>;
  saveBudgetForMonth: (monthKey: string, budgetCents: number) => Promise<void>;
  clearBudgetOverrideForMonth: (monthKey: string) => Promise<void>;
  addCategory: (input: {
    name: string;
    icon: CategoryIconKey;
    colorLight: string;
    colorDark: string;
  }) => Promise<void>;
  editCategory: (
    id: string,
    input: {
      name: string;
      icon: CategoryIconKey;
      colorLight: string;
      colorDark: string;
    }
  ) => Promise<void>;
  moveCategory: (index: number, direction: -1 | 1) => Promise<void>;
  removeCategory: (id: string) => Promise<void>;
  addTransaction: (input: {
    amountCents: number;
    categoryId: string;
    date: string;
    note?: string;
    excludeFromBudget?: boolean;
  }) => Promise<void>;
  editTransaction: (
    id: string,
    input: {
      amountCents: number;
      categoryId: string;
      date: string;
      note?: string;
      excludeFromBudget?: boolean;
      status?: TransactionStatus;
      merchant?: string | null;
    }
  ) => Promise<void>;
  deleteTransaction: (id: string) => Promise<void>;
  approvePending: (id: string, categoryId?: string) => Promise<void>;
  dismissPending: (id: string) => Promise<void>;
  setAutoCaptureEnabled: (
    provider: 'venmo' | 'amex',
    enabled: boolean
  ) => Promise<void>;
  syncCapturedNotifications: () => Promise<number>;
  ingestNotifications: (
    notifications: CapturedNotification[]
  ) => Promise<{ queued: number; ignored: number }>;
  openQuickAdd: (presetDate?: string) => void;
  openEditTransaction: (txn: Transaction) => void;
  closeQuickAdd: () => void;
  getImportHashes: () => Promise<Set<string>>;
  importCsvBatch: (input: {
    newCategories: BulkImportCategoryInput[];
    rows: BulkImportRowInput[];
  }) => Promise<{ insertedCount: number; skippedCount: number }>;
  exportAllCsvText: () => Promise<{ csvText: string; count: number }>;
  refreshAll: () => Promise<void>;
}

const BudgetDataContext = createContext<BudgetDataContextValue | null>(null);

export function BudgetDataProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const db = useSQLiteContext();
  const initialToday = useMemo(() => getTodayYMD(), []);
  const initialParsed = useMemo(() => parseYMD(initialToday), [initialToday]);

  const [ready, setReady] = useState(false);
  const [viewYear, setViewYear] = useState(initialParsed.year);
  const [viewMonth, setViewMonth] = useState(initialParsed.month);
  const [selectedDate, setSelectedDate] = useState(initialToday);

  const [categories, setCategories] = useState<Category[]>([]);
  const [allCategoriesById, setAllCategoriesById] = useState<
    Record<string, Category>
  >({});
  const [defaultBudgetCents, setDefaultBudgetCents] = useState<number>(
    DEFAULT_MONTHLY_BUDGET_CENTS
  );
  const [budgetsByMonth, setBudgetsByMonth] = useState<Record<string, number>>(
    {}
  );
  const [monthTransactions, setMonthTransactions] = useState<Transaction[]>([]);
  const [pendingTransactions, setPendingTransactions] = useState<Transaction[]>(
    []
  );
  const [merchantRules, setMerchantRules] = useState<MerchantRule[]>([]);
  const [autoCaptureVenmo, setAutoCaptureVenmo] = useState(true);
  const [autoCaptureAmex, setAutoCaptureAmex] = useState(true);
  const [transactionCount, setTransactionCount] = useState(0);
  const [quickAdd, setQuickAdd] = useState<QuickAddState>({
    visible: false,
    editingTransaction: null,
    presetDate: initialToday,
  });

  const viewMonthKey = formatYM(viewYear, viewMonth);

  const loadDataForMonth = useCallback(
    async (monthKey: string) => {
      const [
        activeCats,
        allCats,
        budgets,
        txns,
        pending,
        rules,
        txnCount,
        savedDefault,
        savedVenmo,
        savedAmex,
      ] = await Promise.all([
        listCategories(db, false),
        listCategories(db, true),
        listMonthlyBudgets(db),
        listTransactionsForMonth(db, monthKey),
        listPendingTransactions(db),
        listMerchantRules(db),
        countAllTransactions(db),
        getAppSetting(db, 'default_monthly_budget_cents'),
        getAppSetting(db, 'auto_capture_venmo'),
        getAppSetting(db, 'auto_capture_amex'),
      ]);

      const catMap: Record<string, Category> = {};
      for (const c of allCats) {
        catMap[c.id] = c;
      }
      const budgetMap: Record<string, number> = {};
      for (const b of budgets) {
        budgetMap[b.month] = b.budgetCents;
      }
      const parsedDefault = Number(savedDefault);
      const resolvedDefault =
        Number.isFinite(parsedDefault) && parsedDefault > 0
          ? Math.round(parsedDefault)
          : DEFAULT_MONTHLY_BUDGET_CENTS;

      return {
        activeCats,
        catMap,
        budgetMap,
        resolvedDefault,
        txns,
        pending,
        rules,
        txnCount,
        venmoEnabled: savedVenmo !== 'false',
        amexEnabled: savedAmex !== 'false',
      };
    },
    [db]
  );

  const applyLoadedMonth = useCallback(
    (res: Awaited<ReturnType<typeof loadDataForMonth>>) => {
      setCategories(res.activeCats);
      setAllCategoriesById(res.catMap);
      setDefaultBudgetCents(res.resolvedDefault);
      setBudgetsByMonth(res.budgetMap);
      setMonthTransactions(res.txns);
      setPendingTransactions(res.pending);
      setMerchantRules(res.rules);
      setTransactionCount(res.txnCount);
      setAutoCaptureVenmo(res.venmoEnabled);
      setAutoCaptureAmex(res.amexEnabled);
      setReady(true);

      const pkgs: string[] = [];
      if (res.venmoEnabled) pkgs.push(VENMO_PACKAGE);
      if (res.amexEnabled) pkgs.push(AMEX_PACKAGE);
      setEnabledCapturePackages(pkgs);
    },
    []
  );

  const refreshAll = useCallback(async () => {
    const res = await loadDataForMonth(viewMonthKey);
    applyLoadedMonth(res);
  }, [applyLoadedMonth, loadDataForMonth, viewMonthKey]);

  const ingestNotifications = useCallback(
    async (
      notifications: CapturedNotification[]
    ): Promise<{ queued: number; ignored: number }> => {
      if (notifications.length === 0) return { queued: 0, ignored: 0 };
      const [activeCats, rules] = await Promise.all([
        listCategories(db, false),
        listMerchantRules(db),
      ]);

      const toInsert = [];
      let ignored = 0;
      for (const n of notifications) {
        const parsed = parseSpendNotification(n);
        if (!parsed) {
          ignored += 1;
          continue;
        }
        const suggestedCategoryId = suggestCategoryIdForNotification(
          parsed,
          activeCats,
          rules
        );
        toInsert.push({
          amountCents: parsed.amountCents,
          categoryId: suggestedCategoryId,
          date: parsed.date,
          merchant: parsed.merchant,
          note: parsed.note,
          paymentMethod: parsed.paymentMethod,
          importHash: parsed.importHash,
        });
      }

      const queued = await insertPendingNotifications(db, toInsert);
      if (queued > 0) {
        await refreshAll();
      }
      return { queued, ignored };
    },
    [db, refreshAll]
  );

  const syncCapturedNotifications = useCallback(async () => {
    const captured = drainCapturedNotifications();
    if (captured.length === 0) return 0;
    const { queued } = await ingestNotifications(captured);
    return queued;
  }, [ingestNotifications]);

  useEffect(() => {
    let active = true;
    void (async () => {
      const res = await loadDataForMonth(viewMonthKey);
      if (!active) return;
      applyLoadedMonth(res);
      const captured = drainCapturedNotifications();
      if (captured.length > 0 && active) {
        await ingestNotifications(captured);
      }
    })();
    return () => {
      active = false;
    };
  }, [applyLoadedMonth, ingestNotifications, loadDataForMonth, viewMonthKey]);

  useEffect(() => {
    const unsubNative = subscribeToCapturedNotifications((item) => {
      void ingestNotifications([item]);
    });
    const appStateSub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        void syncCapturedNotifications();
      }
    });
    return () => {
      unsubNative();
      appStateSub.remove();
    };
  }, [ingestNotifications, syncCapturedNotifications]);

  const setViewYearMonth = useCallback((year: number, month: number) => {
    const today = getTodayYMD();
    const todayParsed = parseYMD(today);
    setViewYear(year);
    setViewMonth(month);
    if (year === todayParsed.year && month === todayParsed.month) {
      setSelectedDate(today);
    } else {
      setSelectedDate(formatYMD(year, month, 1));
    }
  }, []);

  const navigateMonth = useCallback((delta: number) => {
    const next = shiftMonth(viewYear, viewMonth, delta);
    setViewYearMonth(next.year, next.month);
  }, [viewYear, viewMonth, setViewYearMonth]);

  const goToPrevMonth = useCallback(() => navigateMonth(-1), [navigateMonth]);
  const goToNextMonth = useCallback(() => navigateMonth(1), [navigateMonth]);

  const jumpToToday = useCallback(() => {
    const today = getTodayYMD();
    const p = parseYMD(today);
    setViewYear(p.year);
    setViewMonth(p.month);
    setSelectedDate(today);
  }, []);

  const getBudgetForMonth = useCallback(
    (monthKey: string) =>
      resolveBudgetForMonth(budgetsByMonth, monthKey, defaultBudgetCents),
    [budgetsByMonth, defaultBudgetCents]
  );

  const hasCustomBudgetForMonth = useCallback(
    (monthKey: string) => budgetsByMonth[monthKey] !== undefined,
    [budgetsByMonth]
  );

  const saveDefaultBudget = useCallback(
    async (budgetCents: number) => {
      await setAppSetting(
        db,
        'default_monthly_budget_cents',
        String(budgetCents)
      );
      setDefaultBudgetCents(budgetCents);
    },
    [db]
  );

  const saveBudgetForMonth = useCallback(
    async (monthKey: string, budgetCents: number) => {
      await setMonthlyBudget(db, monthKey, budgetCents);
      setBudgetsByMonth((prev) => ({ ...prev, [monthKey]: budgetCents }));
    },
    [db]
  );

  const clearBudgetOverrideForMonth = useCallback(
    async (monthKey: string) => {
      await clearMonthlyBudget(db, monthKey);
      setBudgetsByMonth((prev) => {
        const next = { ...prev };
        delete next[monthKey];
        return next;
      });
    },
    [db]
  );

  const addCategory = useCallback(
    async (input: {
      name: string;
      icon: CategoryIconKey;
      colorLight: string;
      colorDark: string;
    }) => {
      await createCategory(db, input);
      await refreshAll();
    },
    [db, refreshAll]
  );

  const editCategory = useCallback(
    async (
      id: string,
      input: {
        name: string;
        icon: CategoryIconKey;
        colorLight: string;
        colorDark: string;
      }
    ) => {
      await updateCategory(db, id, input);
      await refreshAll();
    },
    [db, refreshAll]
  );

  const moveCategory = useCallback(
    async (index: number, direction: -1 | 1) => {
      const target = index + direction;
      if (target < 0 || target >= categories.length) return;
      const next = [...categories];
      [next[index], next[target]] = [next[target], next[index]];
      setCategories(next);
      await reorderCategories(
        db,
        next.map((c) => c.id)
      );
    },
    [categories, db]
  );

  const removeCategory = useCallback(
    async (id: string) => {
      if (categories.length <= 1) return;
      await archiveCategory(db, id);
      await refreshAll();
    },
    [categories.length, db, refreshAll]
  );

  const addTransaction = useCallback(
    async (input: {
      amountCents: number;
      categoryId: string;
      date: string;
      note?: string;
      excludeFromBudget?: boolean;
    }) => {
      await createTransaction(db, {
        amountCents: input.amountCents,
        categoryId: input.categoryId,
        date: input.date,
        note: input.note,
        excludeFromBudget: input.excludeFromBudget,
        source: 'manual',
        status: 'confirmed',
      });
      const parsed = parseYMD(input.date);
      setViewYear(parsed.year);
      setViewMonth(parsed.month);
      setSelectedDate(input.date);
      const targetKey = formatYM(parsed.year, parsed.month);
      const res = await loadDataForMonth(targetKey);
      setCategories(res.activeCats);
      setAllCategoriesById(res.catMap);
      setDefaultBudgetCents(res.resolvedDefault);
      setBudgetsByMonth(res.budgetMap);
      setMonthTransactions(res.txns);
      setTransactionCount(res.txnCount);
    },
    [db, loadDataForMonth]
  );

  const editTransaction = useCallback(
    async (
      id: string,
      input: {
        amountCents: number;
        categoryId: string;
        date: string;
        note?: string;
        excludeFromBudget?: boolean;
        status?: TransactionStatus;
        merchant?: string | null;
      }
    ) => {
      await updateTransaction(db, id, input);
      if (input.status === 'confirmed' && input.merchant) {
        await upsertMerchantRule(db, input.merchant, input.categoryId);
      }
      const parsed = parseYMD(input.date);
      setViewYear(parsed.year);
      setViewMonth(parsed.month);
      setSelectedDate(input.date);
      const targetKey = formatYM(parsed.year, parsed.month);
      const res = await loadDataForMonth(targetKey);
      applyLoadedMonth(res);
    },
    [applyLoadedMonth, db, loadDataForMonth]
  );

  const deleteTransaction = useCallback(
    async (id: string) => {
      await softDeleteTransaction(db, id);
      await refreshAll();
    },
    [db, refreshAll]
  );

  const approvePending = useCallback(
    async (id: string, categoryId?: string) => {
      await approvePendingTransaction(db, id, categoryId);
      await refreshAll();
    },
    [db, refreshAll]
  );

  const dismissPending = useCallback(
    async (id: string) => {
      await softDeleteTransaction(db, id);
      await refreshAll();
    },
    [db, refreshAll]
  );

  const setAutoCaptureEnabled = useCallback(
    async (provider: 'venmo' | 'amex', enabled: boolean) => {
      const key =
        provider === 'venmo' ? 'auto_capture_venmo' : 'auto_capture_amex';
      await setAppSetting(db, key, enabled ? 'true' : 'false');
      const nextVenmo = provider === 'venmo' ? enabled : autoCaptureVenmo;
      const nextAmex = provider === 'amex' ? enabled : autoCaptureAmex;
      setAutoCaptureVenmo(nextVenmo);
      setAutoCaptureAmex(nextAmex);
      const pkgs: string[] = [];
      if (nextVenmo) pkgs.push(VENMO_PACKAGE);
      if (nextAmex) pkgs.push(AMEX_PACKAGE);
      setEnabledCapturePackages(pkgs);
    },
    [autoCaptureAmex, autoCaptureVenmo, db]
  );

  const openQuickAdd = useCallback(
    (presetDate?: string) => {
      setQuickAdd({
        visible: true,
        editingTransaction: null,
        presetDate: presetDate ?? selectedDate,
      });
    },
    [selectedDate]
  );

  const openEditTransaction = useCallback((txn: Transaction) => {
    setQuickAdd({
      visible: true,
      editingTransaction: txn,
      presetDate: txn.date,
    });
  }, []);

  const closeQuickAdd = useCallback(() => {
    setQuickAdd((prev) => ({
      ...prev,
      visible: false,
      editingTransaction: null,
    }));
  }, []);

  const getImportHashes = useCallback(
    () => getExistingImportHashes(db),
    [db]
  );

  const importCsvBatch = useCallback(
    async (input: {
      newCategories: BulkImportCategoryInput[];
      rows: BulkImportRowInput[];
    }) => {
      const result = await bulkImportCsvTransactions(db, input);
      await refreshAll();
      return result;
    },
    [db, refreshAll]
  );

  const exportAllCsvText = useCallback(async () => {
    const [txns, allCats] = await Promise.all([
      listAllConfirmedTransactions(db),
      listCategories(db, true),
    ]);
    const catMap: Record<string, Category> = {};
    for (const c of allCats) {
      catMap[c.id] = c;
    }
    return {
      csvText: serializeTransactionsToCsv(txns, catMap),
      count: txns.length,
    };
  }, [db]);

  const value = useMemo<BudgetDataContextValue>(
    () => ({
      ready,
      viewYear,
      viewMonth,
      selectedDate,
      categories,
      allCategoriesById,
      defaultBudgetCents,
      budgetsByMonth,
      monthTransactions,
      pendingTransactions,
      merchantRules,
      autoCaptureVenmo,
      autoCaptureAmex,
      transactionCount,
      quickAdd,
      setSelectedDate,
      setViewYearMonth,
      goToPrevMonth,
      goToNextMonth,
      jumpToToday,
      getBudgetForMonth,
      hasCustomBudgetForMonth,
      saveDefaultBudget,
      saveBudgetForMonth,
      clearBudgetOverrideForMonth,
      addCategory,
      editCategory,
      moveCategory,
      removeCategory,
      addTransaction,
      editTransaction,
      deleteTransaction,
      approvePending,
      dismissPending,
      setAutoCaptureEnabled,
      syncCapturedNotifications,
      ingestNotifications,
      openQuickAdd,
      openEditTransaction,
      closeQuickAdd,
      getImportHashes,
      importCsvBatch,
      exportAllCsvText,
      refreshAll,
    }),
    [
      ready,
      viewYear,
      viewMonth,
      selectedDate,
      categories,
      allCategoriesById,
      defaultBudgetCents,
      budgetsByMonth,
      monthTransactions,
      pendingTransactions,
      merchantRules,
      autoCaptureVenmo,
      autoCaptureAmex,
      transactionCount,
      quickAdd,
      setViewYearMonth,
      goToPrevMonth,
      goToNextMonth,
      jumpToToday,
      getBudgetForMonth,
      hasCustomBudgetForMonth,
      saveDefaultBudget,
      saveBudgetForMonth,
      clearBudgetOverrideForMonth,
      addCategory,
      editCategory,
      moveCategory,
      removeCategory,
      addTransaction,
      editTransaction,
      deleteTransaction,
      approvePending,
      dismissPending,
      setAutoCaptureEnabled,
      syncCapturedNotifications,
      ingestNotifications,
      openQuickAdd,
      openEditTransaction,
      closeQuickAdd,
      getImportHashes,
      importCsvBatch,
      exportAllCsvText,
      refreshAll,
    ]
  );

  return (
    <BudgetDataContext.Provider value={value}>
      {children}
    </BudgetDataContext.Provider>
  );
}

export function useBudgetData(): BudgetDataContextValue {
  const ctx = useContext(BudgetDataContext);
  if (!ctx) {
    throw new Error('useBudgetData must be used within a BudgetDataProvider');
  }
  return ctx;
}
