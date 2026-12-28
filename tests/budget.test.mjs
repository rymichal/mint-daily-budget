import assert from 'node:assert/strict';
import test from 'node:test';
import {
  applyKeypadInput,
  computeMonthStats,
  formatKeypadDisplay,
  formatMoney,
  formatWholeOrCents,
  parseDollarsToCents,
  resolveBudgetForMonth,
} from '../src/utils/budget.ts';
import {
  daysInMonth,
  formatNiceDate,
  shiftMonth,
} from '../src/utils/dates.ts';

test('parseDollarsToCents parses valid amounts and rejects invalid input', () => {
  assert.equal(parseDollarsToCents('2500'), 250000);
  assert.equal(parseDollarsToCents('$1,250.50'), 125050);
  assert.equal(parseDollarsToCents('0.99'), 99);
  assert.equal(parseDollarsToCents('0'), null);
  assert.equal(parseDollarsToCents('-50'), null);
  assert.equal(parseDollarsToCents('12.345'), null);
  assert.equal(parseDollarsToCents('abc'), null);
});

test('formatMoney and formatWholeOrCents handle cents cleanly', () => {
  assert.equal(formatMoney(123456), '$1,234.56');
  assert.equal(formatMoney(-500), '-$5.00');
  assert.equal(formatMoney(145000, true), '$1.5k');
  assert.equal(formatWholeOrCents(250000), '$2,500');
  assert.equal(formatWholeOrCents(250050), '$2,500.50');
});

test('applyKeypadInput and formatKeypadDisplay handle decimal and length guards', () => {
  let s = '0';
  s = applyKeypadInput(s, '4');
  s = applyKeypadInput(s, '2');
  s = applyKeypadInput(s, '.');
  s = applyKeypadInput(s, '.'); // ignored duplicate dot
  s = applyKeypadInput(s, '5');
  s = applyKeypadInput(s, '9');
  s = applyKeypadInput(s, '8'); // ignored 3rd decimal digit
  assert.equal(s, '42.59');
  assert.equal(formatKeypadDisplay(s), '$42.59');

  s = applyKeypadInput(s, 'backspace');
  assert.equal(s, '42.5');
  assert.equal(formatKeypadDisplay('0'), '$0');
  assert.equal(applyKeypadInput('5', 'backspace'), '0');
});

test('resolveBudgetForMonth uses explicit override or global default cap for all months', () => {
  const overrides = {
    '2026-11': 180000,
  };
  assert.equal(resolveBudgetForMonth(overrides, '2026-11', 140000), 180000);
  // Both past and future months without an override use the global default cap
  assert.equal(resolveBudgetForMonth(overrides, '2026-09', 140000), 140000);
  assert.equal(resolveBudgetForMonth(overrides, '2026-12', 140000), 140000);
  assert.equal(resolveBudgetForMonth({}, '2020-01', 140000), 140000);
});

test('computeMonthStats excludes not-in-budget items from cap while tracking excluded totals', () => {
  const txns = [
    { amountCents: 153400, categoryId: 'cat_dining', date: '2026-11-10' },
    {
      amountCents: 54000,
      categoryId: 'cat_other',
      date: '2026-11-27',
      excludeFromBudget: true,
    },
  ];
  const stats = computeMonthStats(2026, 11, txns, 140000, '2026-12-28');
  assert.equal(stats.spentCents, 153400);
  assert.equal(stats.excludedCents, 54000);
  assert.equal(stats.excludedCount, 1);
  assert.equal(stats.remainingCents, -13400); // -$134.00
  assert.equal(stats.byDay['2026-11-27'], undefined);
  assert.equal(stats.byDayExcluded['2026-11-27'], 54000);
  assert.equal(stats.byCategory.length, 1);
});

test('computeMonthStats calculates remaining cap, daily safe spend, and edge months', () => {
  const txns = [
    { amountCents: 100000, categoryId: 'cat_groceries', date: '2026-12-05' },
    { amountCents: 50000, categoryId: 'cat_dining', date: '2026-12-27' },
    { amountCents: 99900, categoryId: 'cat_bills', date: '2026-11-15' },
  ];
  const stats = computeMonthStats(2026, 12, txns, 250000, '2026-12-27');
  assert.equal(stats.spentCents, 150000);
  assert.equal(stats.remainingCents, 100000);
  assert.equal(stats.daysLeft, 5); // Dec 27-31 inclusive
  assert.equal(stats.dailySafeCents, 20000);
  assert.equal(stats.byCategory[0].categoryId, 'cat_groceries');

  // Last day of month: 1 day left
  const lastDay = computeMonthStats(2026, 12, txns, 250000, '2026-12-31');
  assert.equal(lastDay.daysLeft, 1);
  assert.equal(lastDay.dailySafeCents, 100000);

  // Past month: daysLeft=0, avgDailySpentCents computed over full month
  const past = computeMonthStats(2026, 11, txns, 240000, '2026-12-27');
  assert.equal(past.isPastMonth, true);
  assert.equal(past.daysLeft, 0);
  assert.equal(past.avgDailySpentCents, Math.round(99900 / 30));

  // Future month: elapsedDays=0, daysLeft=31
  const future = computeMonthStats(2027, 1, [], 250000, '2026-12-27');
  assert.equal(future.isFutureMonth, true);
  assert.equal(future.daysLeft, 31);
  assert.equal(future.dailySafeCents, Math.round(250000 / 31));

  // Over-budget clamps dailySafeCents to 0
  const over = computeMonthStats(
    2026,
    12,
    [{ amountCents: 300000, categoryId: 'cat_shopping', date: '2026-12-10' }],
    250000,
    '2026-12-27'
  );
  assert.equal(over.remainingCents, -50000);
  assert.equal(over.dailySafeCents, 0);
});

test('date utilities handle leap years, month rollovers, and nice labels', () => {
  assert.equal(daysInMonth(2024, 2), 29);
  assert.equal(daysInMonth(2026, 2), 28);
  assert.deepEqual(shiftMonth(2026, 12, 1), { year: 2027, month: 1 });
  assert.deepEqual(shiftMonth(2026, 1, -1), { year: 2025, month: 12 });
  assert.equal(formatNiceDate('2026-12-27', '2026-12-27'), 'Today, Dec 27');
  assert.equal(formatNiceDate('2026-12-26', '2026-12-27'), 'Yesterday, Dec 26');
});
