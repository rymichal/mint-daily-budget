import { daysInMonth, formatYM, parseYMD } from './dates';

export const DEFAULT_MONTHLY_BUDGET_CENTS = 250000; // $2,500.00

export interface BudgetTransactionLike {
  amountCents: number;
  categoryId: string;
  date: string;
  excludeFromBudget?: boolean;
}

export interface CategoryTotal {
  categoryId: string;
  totalCents: number;
  count: number;
}

export interface MonthStats {
  monthKey: string;
  spentCents: number;
  excludedCents: number;
  excludedCount: number;
  budgetCents: number;
  remainingCents: number;
  pctUsed: number;
  totalDays: number;
  elapsedDays: number;
  daysLeft: number;
  isCurrentMonth: boolean;
  isFutureMonth: boolean;
  isPastMonth: boolean;
  dailySafeCents: number;
  dailyTargetCents: number;
  avgDailySpentCents: number;
  paceDiffCents: number;
  byDay: Record<string, number>;
  byDayExcluded: Record<string, number>;
  byCategory: CategoryTotal[];
}

export function formatMoney(cents: number, compact = false): string {
  const abs = Math.abs(cents) / 100;
  const sign = cents < 0 ? '-' : '';
  if (compact) {
    if (abs >= 1000) return `${sign}$${(Math.round(abs / 100) / 10).toFixed(1)}k`;
    return `${sign}$${Math.round(abs)}`;
  }
  return `${sign}$${abs.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatWholeOrCents(cents: number): string {
  const abs = Math.abs(cents);
  const sign = cents < 0 ? '-' : '';
  if (abs % 100 === 0) {
    return `${sign}$${(abs / 100).toLocaleString('en-US')}`;
  }
  return formatMoney(cents);
}

export function parseDollarsToCents(input: string): number | null {
  const cleaned = input.replace(/[$,\s]/g, '').trim();
  if (!cleaned || !/^\d+(\.\d{1,2})?$/.test(cleaned)) {
    return null;
  }
  const value = Number(cleaned);
  if (!Number.isFinite(value) || value <= 0) {
    return null;
  }
  return Math.round(value * 100);
}

/**
 * Resolves the active monthly budget cap for a given YYYY-MM month.
 * Uses an explicit per-month override when present; otherwise falls back to
 * the user's configured default monthly cap (`defaultBudgetCents`).
 */
export function resolveBudgetForMonth(
  budgetsByMonth: Record<string, number>,
  monthKey: string,
  defaultBudgetCents: number = DEFAULT_MONTHLY_BUDGET_CENTS
): number {
  if (budgetsByMonth[monthKey] !== undefined) {
    return budgetsByMonth[monthKey];
  }
  return defaultBudgetCents;
}

export function computeMonthStats(
  year: number,
  month: number,
  transactions: BudgetTransactionLike[],
  budgetCents: number,
  todayYMD: string
): MonthStats {
  const monthKey = formatYM(year, month);
  const prefix = `${monthKey}-`;
  const monthTxns = transactions.filter((t) => t.date.startsWith(prefix));

  let spentCents = 0;
  let excludedCents = 0;
  let excludedCount = 0;
  const byDay: Record<string, number> = {};
  const byDayExcluded: Record<string, number> = {};
  const catMap: Record<string, CategoryTotal> = {};

  for (const t of monthTxns) {
    if (t.excludeFromBudget) {
      excludedCents += t.amountCents;
      excludedCount += 1;
      byDayExcluded[t.date] = (byDayExcluded[t.date] ?? 0) + t.amountCents;
      continue;
    }

    spentCents += t.amountCents;
    byDay[t.date] = (byDay[t.date] ?? 0) + t.amountCents;
    const entry = catMap[t.categoryId];
    if (entry) {
      entry.totalCents += t.amountCents;
      entry.count += 1;
    } else {
      catMap[t.categoryId] = {
        categoryId: t.categoryId,
        totalCents: t.amountCents,
        count: 1,
      };
    }
  }

  const remainingCents = budgetCents - spentCents;
  const totalDays = daysInMonth(year, month);
  const pctUsed = budgetCents > 0 ? (spentCents / budgetCents) * 100 : 0;

  const today = parseYMD(todayYMD);
  const isCurrentMonth = year === today.year && month === today.month;
  const isFutureMonth =
    year > today.year || (year === today.year && month > today.month);
  const isPastMonth = !isCurrentMonth && !isFutureMonth;

  const elapsedDays = isCurrentMonth
    ? today.day
    : isFutureMonth
      ? 0
      : totalDays;
  const daysLeft = isCurrentMonth
    ? Math.max(1, totalDays - today.day + 1)
    : isFutureMonth
      ? totalDays
      : 0;

  const dailySafeCents =
    daysLeft > 0 ? Math.max(0, Math.round(remainingCents / daysLeft)) : 0;
  const dailyTargetCents = Math.round(budgetCents / totalDays);
  const avgDailySpentCents =
    elapsedDays > 0 ? Math.round(spentCents / elapsedDays) : 0;
  const expectedByNow = Math.round((budgetCents / totalDays) * elapsedDays);
  const paceDiffCents = expectedByNow - spentCents;

  const byCategory = Object.values(catMap).sort(
    (a, b) => b.totalCents - a.totalCents
  );

  return {
    monthKey,
    spentCents,
    excludedCents,
    excludedCount,
    budgetCents,
    remainingCents,
    pctUsed,
    totalDays,
    elapsedDays,
    daysLeft,
    isCurrentMonth,
    isFutureMonth,
    isPastMonth,
    dailySafeCents,
    dailyTargetCents,
    avgDailySpentCents,
    paceDiffCents,
    byDay,
    byDayExcluded,
    byCategory,
  };
}

export function generateId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

export type KeypadKey =
  | '0'
  | '1'
  | '2'
  | '3'
  | '4'
  | '5'
  | '6'
  | '7'
  | '8'
  | '9'
  | '.'
  | 'backspace';

export function applyKeypadInput(current: string, key: KeypadKey): string {
  if (key === 'backspace') {
    return current.length <= 1 ? '0' : current.slice(0, -1);
  }
  if (key === '.') {
    return current.includes('.') ? current : `${current}.`;
  }
  if (current.includes('.')) {
    const decimals = current.split('.')[1] ?? '';
    if (decimals.length >= 2) return current;
  }
  if (current.replace('.', '').length >= 7) {
    return current;
  }
  return current === '0' ? key : `${current}${key}`;
}

export function formatKeypadDisplay(raw: string): string {
  if (!raw || raw === '0') return '$0';
  const parts = raw.split('.');
  const intVal = Number(parts[0] || 0).toLocaleString('en-US');
  return parts.length > 1 ? `$${intVal}.${parts[1]}` : `$${intVal}`;
}

