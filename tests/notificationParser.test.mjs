import assert from 'node:assert/strict';
import test from 'node:test';
import {
  AMEX_PACKAGE_NAME,
  parseSpendNotification,
  suggestCategoryIdForNotification,
  VENMO_PACKAGE_NAME,
} from '../src/utils/notificationParser.ts';

const NOW = new Date(2026, 11, 28, 18, 15, 0).getTime();

test('parseSpendNotification extracts Amex purchase alerts accurately', () => {
  const res = parseSpendNotification({
    id: 'amex-1',
    packageName: AMEX_PACKAGE_NAME,
    title: 'American Express',
    text: "A purchase of $42.18 was made on your Amex card at TRADER JOE'S #114.",
    postedAt: NOW,
  });
  assert.ok(res);
  assert.equal(res.provider, 'amex');
  assert.equal(res.amountCents, 4218);
  assert.equal(res.merchant, "Trader Joe's");
  assert.equal(res.paymentMethod, 'Amex');
  assert.equal(res.date, '2026-12-28');

  const res2 = parseSpendNotification({
    id: 'amex-2',
    packageName: AMEX_PACKAGE_NAME,
    title: 'Large Purchase Approved',
    text: 'You spent $1,250.50 at DELTA AIR LINES with your Card ending in 1004.',
    postedAt: NOW,
  });
  assert.ok(res2);
  assert.equal(res2.amountCents, 125050);
  assert.equal(res2.merchant, 'Delta Air Lines');
});

test('parseSpendNotification ignores declined, payment, OTP, and refund Amex alerts', () => {
  const ignoredSamples = [
    'Your charge of $50.00 at TARGET was declined.',
    'Thank you for your payment of $1,200.00.',
    'Your one-time security code is 482910.',
    'A statement credit of $15.00 was applied to your account.',
  ];
  for (const text of ignoredSamples) {
    const res = parseSpendNotification({
      id: `ign-${text}`,
      packageName: AMEX_PACKAGE_NAME,
      title: 'American Express',
      text,
      postedAt: NOW,
    });
    assert.equal(res, null, `Expected ignored: ${text}`);
  }
});

test('parseSpendNotification extracts outgoing Venmo payments and card spend', () => {
  const p1 = parseSpendNotification({
    id: 'v-1',
    packageName: VENMO_PACKAGE_NAME,
    title: 'Venmo',
    text: 'You paid Alex Chen $28.50 for Ramen dinner',
    postedAt: NOW,
  });
  assert.ok(p1);
  assert.equal(p1.provider, 'venmo');
  assert.equal(p1.amountCents, 2850);
  assert.equal(p1.merchant, 'Alex Chen');
  assert.equal(p1.note, 'Venmo: Alex Chen — Ramen dinner');

  const p2 = parseSpendNotification({
    id: 'v-2',
    packageName: VENMO_PACKAGE_NAME,
    title: 'Venmo',
    text: 'You paid $15 to Jordan Lee',
    postedAt: NOW,
  });
  assert.ok(p2);
  assert.equal(p2.amountCents, 1500);
  assert.equal(p2.merchant, 'Jordan Lee');

  const p3 = parseSpendNotification({
    id: 'v-3',
    packageName: VENMO_PACKAGE_NAME,
    title: 'Venmo Debit Card',
    text: 'Your Venmo Debit Card purchase of $6.75 at Starbucks',
    postedAt: NOW,
  });
  assert.ok(p3);
  assert.equal(p3.amountCents, 675);
  assert.equal(p3.merchant, 'Starbucks');
});

test('parseSpendNotification ignores incoming Venmo payments, requests, and transfers', () => {
  const ignoredSamples = [
    'Alex Chen paid you $28.50 for Ramen dinner',
    'Jordan Lee requested $40.00 for Airbnb',
    'You transferred $250.00 to your bank account',
    'Sam liked your payment',
  ];
  for (const text of ignoredSamples) {
    const res = parseSpendNotification({
      id: `vign-${text}`,
      packageName: VENMO_PACKAGE_NAME,
      title: 'Venmo',
      text,
      postedAt: NOW,
    });
    assert.equal(res, null, `Expected ignored: ${text}`);
  }
});

test('suggestCategoryIdForNotification prioritizes learned merchant rules over keyword hints', () => {
  const cats = [
    { id: 'cat_groceries', name: 'Groceries' },
    { id: 'cat_dining', name: 'Dining' },
    { id: 'cat_shopping', name: 'Shopping' },
    { id: 'cat_other', name: 'Other' },
  ];

  // Keyword hint matches Trader Joe's -> Groceries
  assert.equal(
    suggestCategoryIdForNotification(
      { merchant: "Trader Joe's", note: "Amex · Trader Joe's" },
      cats,
      []
    ),
    'cat_groceries'
  );

  // Learned rule overrides keyword hint (e.g., user mapped Target -> Groceries)
  assert.equal(
    suggestCategoryIdForNotification(
      { merchant: 'Target', note: 'Amex · Target' },
      cats,
      [{ pattern: 'target', categoryId: 'cat_groceries' }]
    ),
    'cat_groceries'
  );

  // Unknown merchant falls back to Other
  assert.equal(
    suggestCategoryIdForNotification(
      { merchant: 'Acme Co', note: 'Amex · Acme Co' },
      cats,
      []
    ),
    'cat_other'
  );
});
