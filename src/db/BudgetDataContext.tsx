import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { useSQLiteContext } from 'expo-sqlite';
import { resolveBudgetForMonth } from '../utils/budget';
import {
  formatYM,
  formatYMD,
  getTodayYMD,
  parseYMD,
  shiftMonth,
} from '../utils/dates';
import {
  archiveCategory,
  countAllTransactions,
  createCategory,
  createTransaction,
  listCategories,
  listMonthlyBudgets,
  listTransactionsForMonth,
  reorderCategories,
  setMonthlyBudget,
  softDeleteTransaction,
  updateCategory,
  updateTransaction,
} from './repository';
import type { Category, CategoryIconKey, Transaction } from './types';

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
  budgetsByMonth: Record<string, number>;
  monthTransactions: Transaction[];
  transactionCount: number;
  quickAdd: QuickAddState;
  setSelectedDate: (ymd: string) => void;
  goToPrevMonth: () => void;
  goToNextMonth: () => void;
  jumpToToday: () => void;
  getBudgetForMonth: (monthKey: string) => number;
  saveBudgetForMonth: (monthKey: string, budgetCents: number) => Promise<void>;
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
  }) => Promise<void>;
  editTransaction: (
    id: string,
    input: {
      amountCents: number;
      categoryId: string;
      date: string;
      note?: string;
    }
  ) => Promise<void>;
  deleteTransaction: (id: string) => Promise<void>;
  openQuickAdd: (presetDate?: string) => void;
  openEditTransaction: (txn: Transaction) => void;
  closeQuickAdd: () => void;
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
  const [budgetsByMonth, setBudgetsByMonth] = useState<Record<string, number>>(
    {}
  );
  const [monthTransactions, setMonthTransactions] = useState<Transaction[]>([]);
  const [transactionCount, setTransactionCount] = useState(0);
  const [quickAdd, setQuickAdd] = useState<QuickAddState>({
    visible: false,
    editingTransaction: null,
    presetDate: initialToday,
  });

  const viewMonthKey = formatYM(viewYear, viewMonth);

  const loadDataForMonth = useCallback(
    async (monthKey: string) => {
      const [activeCats, allCats, budgets, txns, txnCount] = await Promise.all([
        listCategories(db, false),
        listCategories(db, true),
        listMonthlyBudgets(db),
        listTransactionsForMonth(db, monthKey),
        countAllTransactions(db),
      ]);

      const catMap: Record<string, Category> = {};
      for (const c of allCats) {
        catMap[c.id] = c;
      }
      const budgetMap: Record<string, number> = {};
      for (const b of budgets) {
        budgetMap[b.month] = b.budgetCents;
      }

      return { activeCats, catMap, budgetMap, txns, txnCount };
    },
    [db]
  );

  const refreshAll = useCallback(async () => {
    const res = await loadDataForMonth(viewMonthKey);
    setCategories(res.activeCats);
    setAllCategoriesById(res.catMap);
    setBudgetsByMonth(res.budgetMap);
    setMonthTransactions(res.txns);
    setTransactionCount(res.txnCount);
    setReady(true);
  }, [loadDataForMonth, viewMonthKey]);

  useEffect(() => {
    let active = true;
    void (async () => {
      const res = await loadDataForMonth(viewMonthKey);
      if (!active) return;
      setCategories(res.activeCats);
      setAllCategoriesById(res.catMap);
      setBudgetsByMonth(res.budgetMap);
      setMonthTransactions(res.txns);
      setTransactionCount(res.txnCount);
      setReady(true);
    })();
    return () => {
      active = false;
    };
  }, [loadDataForMonth, viewMonthKey]);

  const navigateMonth = useCallback((delta: number) => {
    const next = shiftMonth(viewYear, viewMonth, delta);
    const today = getTodayYMD();
    const todayParsed = parseYMD(today);
    setViewYear(next.year);
    setViewMonth(next.month);
    if (next.year === todayParsed.year && next.month === todayParsed.month) {
      setSelectedDate(today);
    } else {
      setSelectedDate(formatYMD(next.year, next.month, 1));
    }
  }, [viewYear, viewMonth]);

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
    (monthKey: string) => resolveBudgetForMonth(budgetsByMonth, monthKey),
    [budgetsByMonth]
  );

  const saveBudgetForMonth = useCallback(
    async (monthKey: string, budgetCents: number) => {
      await setMonthlyBudget(db, monthKey, budgetCents);
      setBudgetsByMonth((prev) => ({ ...prev, [monthKey]: budgetCents }));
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
    }) => {
      await createTransaction(db, {
        amountCents: input.amountCents,
        categoryId: input.categoryId,
        date: input.date,
        note: input.note,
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
      }
    ) => {
      await updateTransaction(db, id, input);
      const parsed = parseYMD(input.date);
      setViewYear(parsed.year);
      setViewMonth(parsed.month);
      setSelectedDate(input.date);
      const targetKey = formatYM(parsed.year, parsed.month);
      const res = await loadDataForMonth(targetKey);
      setCategories(res.activeCats);
      setAllCategoriesById(res.catMap);
      setBudgetsByMonth(res.budgetMap);
      setMonthTransactions(res.txns);
      setTransactionCount(res.txnCount);
    },
    [db, loadDataForMonth]
  );

  const deleteTransaction = useCallback(
    async (id: string) => {
      await softDeleteTransaction(db, id);
      await refreshAll();
    },
    [db, refreshAll]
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

  const value = useMemo<BudgetDataContextValue>(
    () => ({
      ready,
      viewYear,
      viewMonth,
      selectedDate,
      categories,
      allCategoriesById,
      budgetsByMonth,
      monthTransactions,
      transactionCount,
      quickAdd,
      setSelectedDate,
      goToPrevMonth,
      goToNextMonth,
      jumpToToday,
      getBudgetForMonth,
      saveBudgetForMonth,
      addCategory,
      editCategory,
      moveCategory,
      removeCategory,
      addTransaction,
      editTransaction,
      deleteTransaction,
      openQuickAdd,
      openEditTransaction,
      closeQuickAdd,
      refreshAll,
    }),
    [
      ready,
      viewYear,
      viewMonth,
      selectedDate,
      categories,
      allCategoriesById,
      budgetsByMonth,
      monthTransactions,
      transactionCount,
      quickAdd,
      goToPrevMonth,
      goToNextMonth,
      jumpToToday,
      getBudgetForMonth,
      saveBudgetForMonth,
      addCategory,
      editCategory,
      moveCategory,
      removeCategory,
      addTransaction,
      editTransaction,
      deleteTransaction,
      openQuickAdd,
      openEditTransaction,
      closeQuickAdd,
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
