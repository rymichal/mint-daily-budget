import assert from 'node:assert/strict';
import test from 'node:test';
import {
  matchExistingCategoryId,
  normalizeCsvDate,
  parseBudgetCsv,
  serializeTransactionsToCsv,
  suggestIconForCategoryName,
} from '../src/utils/csv.ts';

test('normalizeCsvDate handles Daily Pocket MM/DD/YYYY and ISO YYYY-MM-DD', () => {
  assert.equal(normalizeCsvDate('01/05/2020'), '2020-01-05');
  assert.equal(normalizeCsvDate('12/28/2026'), '2026-12-28');
  assert.equal(normalizeCsvDate('2026-12-28'), '2026-12-28');
  assert.equal(normalizeCsvDate('bad-date'), null);
});

test('parseBudgetCsv parses Daily Pocket BOM, preserves same-day identical rows, skips Income, and deduplicates re-imports', () => {
  const sample = [
    '\uFEFF"Date","Spending/Income","Category","Payment Method","Amount","Memo"',
    '"12/18/2026","Spending","Eating Out","Credit card",20,',
    '"12/18/2026","Spending","Eating Out","Credit card",20,',
    '"12/19/2026","Spending","Other","Credit card",160.5,"Keyboard, mechanical"',
    '"12/20/2026","Income","Extra credit ",,100,"Refund"',
  ].join('\r\n');

  const firstPass = parseBudgetCsv(sample);
  assert.equal(firstPass.format, 'daily_pocket');
  assert.equal(firstPass.spendingRows.length, 3);
  assert.equal(firstPass.newRows.length, 3);
  assert.equal(firstPass.incomeSkippedCount, 1);
  assert.equal(firstPass.invalidSkippedCount, 0);
  assert.equal(firstPass.duplicateCount, 0);
  assert.equal(firstPass.spendingRows[2].amountCents, 16050);
  assert.equal(firstPass.spendingRows[2].note, 'Keyboard, mechanical');
  // Both identical $20 Eating Out rows on 12/18 get distinct occurrence hashes
  assert.notEqual(
    firstPass.spendingRows[0].importHash,
    firstPass.spendingRows[1].importHash
  );

  // Re-importing the same CSV yields 0 new rows and 3 duplicates
  const existingHashes = new Set(
    firstPass.spendingRows.map((r) => r.importHash)
  );
  const secondPass = parseBudgetCsv(sample, existingHashes);
  assert.equal(secondPass.newRows.length, 0);
  assert.equal(secondPass.duplicateCount, 3);
});

test('matchExistingCategoryId maps Daily Pocket aliases when enabled', () => {
  const starter = [
    { id: 'cat_groceries', name: 'Groceries' },
    { id: 'cat_dining', name: 'Dining' },
    { id: 'cat_transport', name: 'Transport' },
    { id: 'cat_shopping', name: 'Shopping' },
    { id: 'cat_games', name: 'Games & Fun' },
    { id: 'cat_bills', name: 'Bills' },
  ];
  assert.equal(matchExistingCategoryId('Grocery', starter, true), 'cat_groceries');
  assert.equal(matchExistingCategoryId('Eating Out', starter, true), 'cat_dining');
  assert.equal(matchExistingCategoryId('Gas / Car', starter, true), 'cat_transport');
  assert.equal(matchExistingCategoryId('Clothes', starter, true), 'cat_shopping');
  assert.equal(matchExistingCategoryId('Games', starter, true), 'cat_games');
  assert.equal(matchExistingCategoryId('Misc bills', starter, true), 'cat_bills');
  assert.equal(matchExistingCategoryId('Other', starter, true), null);

  // With smart aliases disabled, non-exact names create new categories
  assert.equal(matchExistingCategoryId('Eating Out', starter, false), null);
  assert.equal(suggestIconForCategoryName('Gas / Car'), 'car');
  assert.equal(suggestIconForCategoryName('Sports'), 'dumbbell');
});

test('serializeTransactionsToCsv round-trips cleanly through parseBudgetCsv', () => {
  const cats = {
    cat_dining: {
      id: 'cat_dining',
      name: 'Dining',
      icon: 'utensils',
      colorLight: '#C45D3B',
      colorDark: '#E89B6C',
      sortOrder: 0,
      isArchived: false,
      updatedAt: 1,
    },
  };
  const txns = [
    {
      id: 't1',
      amountCents: 2450,
      categoryId: 'cat_dining',
      date: '2026-12-27',
      merchant: null,
      note: 'Sunday "brunch", patio',
      paymentMethod: 'Credit card',
      excludeFromBudget: true,
      source: 'manual',
      status: 'confirmed',
      importHash: null,
      sheetsSyncedAt: null,
      updatedAt: 1,
      deletedAt: null,
    },
  ];
  const csv = serializeTransactionsToCsv(txns, cats);
  const parsed = parseBudgetCsv(csv);
  assert.equal(parsed.format, 'mint_budget');
  assert.equal(parsed.spendingRows.length, 1);
  assert.equal(parsed.spendingRows[0].amountCents, 2450);
  assert.equal(parsed.spendingRows[0].note, 'Sunday "brunch", patio');
  assert.equal(parsed.spendingRows[0].paymentMethod, 'Credit card');
  assert.equal(parsed.spendingRows[0].excludeFromBudget, true);
});
