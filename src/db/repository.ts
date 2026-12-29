import type { SQLiteDatabase } from 'expo-sqlite';
import { generateId } from '../utils/budget';
import type {
  Category,
  CategoryIconKey,
  MerchantRule,
  MonthlyBudget,
  Transaction,
  TransactionSource,
  TransactionStatus,
} from './types';

interface CategoryRow {
  id: string;
  name: string;
  icon: string;
  color_light: string;
  color_dark: string;
  sort_order: number;
  is_archived: number;
  updated_at: number;
}

interface TransactionRow {
  id: string;
  amount_cents: number;
  category_id: string;
  date: string;
  merchant: string | null;
  note: string;
  payment_method: string | null;
  exclude_from_budget: number;
  source: string;
  status: string;
  import_hash: string | null;
  sheets_synced_at: number | null;
  updated_at: number;
  deleted_at: number | null;
}

interface MonthlyBudgetRow {
  month: string;
  budget_cents: number;
  updated_at: number;
}

function mapCategory(row: CategoryRow): Category {
  return {
    id: row.id,
    name: row.name,
    icon: row.icon as CategoryIconKey,
    colorLight: row.color_light,
    colorDark: row.color_dark,
    sortOrder: row.sort_order,
    isArchived: row.is_archived === 1,
    updatedAt: row.updated_at,
  };
}

function mapTransaction(row: TransactionRow): Transaction {
  return {
    id: row.id,
    amountCents: row.amount_cents,
    categoryId: row.category_id,
    date: row.date,
    merchant: row.merchant,
    note: row.note,
    paymentMethod: row.payment_method ?? null,
    excludeFromBudget: row.exclude_from_budget === 1,
    source: row.source as TransactionSource,
    status: row.status as TransactionStatus,
    importHash: row.import_hash,
    sheetsSyncedAt: row.sheets_synced_at,
    updatedAt: row.updated_at,
    deletedAt: row.deleted_at,
  };
}

// ============================================================
// APP SETTINGS
// ============================================================
export async function getAppSetting(
  db: SQLiteDatabase,
  key: string
): Promise<string | null> {
  const row = await db.getFirstAsync<{ value: string }>(
    'SELECT value FROM app_settings WHERE key = ?',
    key
  );
  return row ? row.value : null;
}

export async function setAppSetting(
  db: SQLiteDatabase,
  key: string,
  value: string
): Promise<void> {
  await db.runAsync(
    `INSERT INTO app_settings (key, value) VALUES (?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
    key,
    value
  );
}

// ============================================================
// CATEGORIES
// ============================================================
export async function listCategories(
  db: SQLiteDatabase,
  includeArchived = false
): Promise<Category[]> {
  const sql = includeArchived
    ? 'SELECT * FROM categories ORDER BY sort_order ASC, name ASC'
    : 'SELECT * FROM categories WHERE is_archived = 0 ORDER BY sort_order ASC, name ASC';
  const rows = await db.getAllAsync<CategoryRow>(sql);
  return rows.map(mapCategory);
}

export async function createCategory(
  db: SQLiteDatabase,
  input: {
    name: string;
    icon: CategoryIconKey;
    colorLight: string;
    colorDark: string;
  }
): Promise<Category> {
  const maxRow = await db.getFirstAsync<{ max_order: number | null }>(
    'SELECT MAX(sort_order) AS max_order FROM categories'
  );
  const sortOrder = (maxRow?.max_order ?? -1) + 1;
  const id = generateId('cat');
  const updatedAt = Date.now();

  await db.runAsync(
    `INSERT INTO categories
      (id, name, icon, color_light, color_dark, sort_order, is_archived, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, 0, ?)`,
    id,
    input.name.trim(),
    input.icon,
    input.colorLight,
    input.colorDark,
    sortOrder,
    updatedAt
  );

  return {
    id,
    name: input.name.trim(),
    icon: input.icon,
    colorLight: input.colorLight,
    colorDark: input.colorDark,
    sortOrder,
    isArchived: false,
    updatedAt,
  };
}

export async function updateCategory(
  db: SQLiteDatabase,
  id: string,
  input: {
    name: string;
    icon: CategoryIconKey;
    colorLight: string;
    colorDark: string;
  }
): Promise<void> {
  await db.runAsync(
    `UPDATE categories
     SET name = ?, icon = ?, color_light = ?, color_dark = ?, updated_at = ?
     WHERE id = ?`,
    input.name.trim(),
    input.icon,
    input.colorLight,
    input.colorDark,
    Date.now(),
    id
  );
}

export async function reorderCategories(
  db: SQLiteDatabase,
  orderedIds: string[]
): Promise<void> {
  const now = Date.now();
  await db.withTransactionAsync(async () => {
    const stmt = await db.prepareAsync(
      'UPDATE categories SET sort_order = $order, updated_at = $now WHERE id = $id'
    );
    try {
      for (let i = 0; i < orderedIds.length; i++) {
        await stmt.executeAsync({
          $order: i,
          $now: now,
          $id: orderedIds[i],
        });
      }
    } finally {
      await stmt.finalizeAsync();
    }
  });
}

export async function archiveCategory(
  db: SQLiteDatabase,
  id: string
): Promise<void> {
  await db.runAsync(
    'UPDATE categories SET is_archived = 1, updated_at = ? WHERE id = ?',
    Date.now(),
    id
  );
}

// ============================================================
// MONTHLY BUDGETS
// ============================================================
export async function listMonthlyBudgets(
  db: SQLiteDatabase
): Promise<MonthlyBudget[]> {
  const rows = await db.getAllAsync<MonthlyBudgetRow>(
    'SELECT * FROM monthly_budgets ORDER BY month ASC'
  );
  return rows.map((r) => ({
    month: r.month,
    budgetCents: r.budget_cents,
    updatedAt: r.updated_at,
  }));
}

export async function setMonthlyBudget(
  db: SQLiteDatabase,
  month: string,
  budgetCents: number
): Promise<void> {
  await db.runAsync(
    `INSERT INTO monthly_budgets (month, budget_cents, updated_at)
     VALUES (?, ?, ?)
     ON CONFLICT(month) DO UPDATE SET
       budget_cents = excluded.budget_cents,
       updated_at = excluded.updated_at`,
    month,
    budgetCents,
    Date.now()
  );
}

export async function clearMonthlyBudget(
  db: SQLiteDatabase,
  month: string
): Promise<void> {
  await db.runAsync('DELETE FROM monthly_budgets WHERE month = ?', month);
}

// ============================================================
// TRANSACTIONS & CSV BULK IMPORT/EXPORT
// ============================================================
export async function listTransactionsForMonth(
  db: SQLiteDatabase,
  monthKey: string
): Promise<Transaction[]> {
  const rows = await db.getAllAsync<TransactionRow>(
    `SELECT * FROM transactions
     WHERE deleted_at IS NULL
       AND status = 'confirmed'
       AND date LIKE ?
     ORDER BY date DESC, updated_at DESC`,
    `${monthKey}-%`
  );
  return rows.map(mapTransaction);
}

export async function listAllConfirmedTransactions(
  db: SQLiteDatabase
): Promise<Transaction[]> {
  const rows = await db.getAllAsync<TransactionRow>(
    `SELECT * FROM transactions
     WHERE deleted_at IS NULL
       AND status = 'confirmed'
     ORDER BY date ASC, updated_at ASC`
  );
  return rows.map(mapTransaction);
}

export async function countAllTransactions(
  db: SQLiteDatabase
): Promise<number> {
  const row = await db.getFirstAsync<{ cnt: number }>(
    `SELECT COUNT(*) AS cnt FROM transactions WHERE deleted_at IS NULL AND status = 'confirmed'`
  );
  return row?.cnt ?? 0;
}

export async function getExistingImportHashes(
  db: SQLiteDatabase
): Promise<Set<string>> {
  const rows = await db.getAllAsync<{ import_hash: string }>(
    'SELECT import_hash FROM transactions WHERE import_hash IS NOT NULL'
  );
  return new Set(rows.map((r) => r.import_hash));
}

export async function createTransaction(
  db: SQLiteDatabase,
  input: {
    amountCents: number;
    categoryId: string;
    date: string;
    merchant?: string | null;
    note?: string;
    paymentMethod?: string | null;
    excludeFromBudget?: boolean;
    source?: TransactionSource;
    status?: TransactionStatus;
    importHash?: string | null;
  }
): Promise<Transaction> {
  const id = generateId('txn');
  const updatedAt = Date.now();
  const note = (input.note ?? '').trim();
  const excludeFromBudget = Boolean(input.excludeFromBudget);
  const source = input.source ?? 'manual';
  const status = input.status ?? 'confirmed';

  await db.runAsync(
    `INSERT INTO transactions
      (id, amount_cents, category_id, date, merchant, note, payment_method, exclude_from_budget, source, status, import_hash, sheets_synced_at, updated_at, deleted_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, NULL)`,
    id,
    input.amountCents,
    input.categoryId,
    input.date,
    input.merchant ?? null,
    note,
    input.paymentMethod ?? null,
    excludeFromBudget ? 1 : 0,
    source,
    status,
    input.importHash ?? null,
    updatedAt
  );

  return {
    id,
    amountCents: input.amountCents,
    categoryId: input.categoryId,
    date: input.date,
    merchant: input.merchant ?? null,
    note,
    paymentMethod: input.paymentMethod ?? null,
    excludeFromBudget,
    source,
    status,
    importHash: input.importHash ?? null,
    sheetsSyncedAt: null,
    updatedAt,
    deletedAt: null,
  };
}

export async function updateTransaction(
  db: SQLiteDatabase,
  id: string,
  input: {
    amountCents: number;
    categoryId: string;
    date: string;
    note?: string;
    excludeFromBudget?: boolean;
    status?: TransactionStatus;
  }
): Promise<void> {
  if (input.status) {
    await db.runAsync(
      `UPDATE transactions
       SET amount_cents = ?, category_id = ?, date = ?, note = ?, exclude_from_budget = ?, status = ?, updated_at = ?
       WHERE id = ?`,
      input.amountCents,
      input.categoryId,
      input.date,
      (input.note ?? '').trim(),
      input.excludeFromBudget ? 1 : 0,
      input.status,
      Date.now(),
      id
    );
    return;
  }
  await db.runAsync(
    `UPDATE transactions
     SET amount_cents = ?, category_id = ?, date = ?, note = ?, exclude_from_budget = ?, updated_at = ?
     WHERE id = ?`,
    input.amountCents,
    input.categoryId,
    input.date,
    (input.note ?? '').trim(),
    input.excludeFromBudget ? 1 : 0,
    Date.now(),
    id
  );
}

export async function softDeleteTransaction(
  db: SQLiteDatabase,
  id: string
): Promise<void> {
  const now = Date.now();
  await db.runAsync(
    'UPDATE transactions SET deleted_at = ?, updated_at = ? WHERE id = ?',
    now,
    now,
    id
  );
}

export interface BulkImportCategoryInput {
  id: string;
  name: string;
  icon: CategoryIconKey;
  colorLight: string;
  colorDark: string;
}

export interface BulkImportRowInput {
  amountCents: number;
  categoryId: string;
  date: string;
  note: string;
  paymentMethod: string | null;
  excludeFromBudget?: boolean;
  importHash: string;
}

export async function bulkImportCsvTransactions(
  db: SQLiteDatabase,
  input: {
    newCategories: BulkImportCategoryInput[];
    rows: BulkImportRowInput[];
  }
): Promise<{ insertedCount: number; skippedCount: number }> {
  const now = Date.now();
  let insertedCount = 0;
  let skippedCount = 0;

  await db.withTransactionAsync(async () => {
    if (input.newCategories.length > 0) {
      const maxRow = await db.getFirstAsync<{ max_order: number | null }>(
        'SELECT MAX(sort_order) AS max_order FROM categories'
      );
      let nextOrder = (maxRow?.max_order ?? -1) + 1;
      const catStmt = await db.prepareAsync(
        `INSERT OR IGNORE INTO categories
          (id, name, icon, color_light, color_dark, sort_order, is_archived, updated_at)
         VALUES ($id, $name, $icon, $colorLight, $colorDark, $sortOrder, 0, $updatedAt)`
      );
      try {
        for (const cat of input.newCategories) {
          await catStmt.executeAsync({
            $id: cat.id,
            $name: cat.name.trim(),
            $icon: cat.icon,
            $colorLight: cat.colorLight,
            $colorDark: cat.colorDark,
            $sortOrder: nextOrder++,
            $updatedAt: now,
          });
        }
      } finally {
        await catStmt.finalizeAsync();
      }
    }

    const txnStmt = await db.prepareAsync(
      `INSERT OR IGNORE INTO transactions
        (id, amount_cents, category_id, date, merchant, note, payment_method, exclude_from_budget, source, status, import_hash, sheets_synced_at, updated_at, deleted_at)
       VALUES ($id, $amountCents, $categoryId, $date, NULL, $note, $paymentMethod, $excludeFromBudget, 'csv_import', 'confirmed', $importHash, NULL, $updatedAt, NULL)`
    );
    try {
      for (let i = 0; i < input.rows.length; i++) {
        const row = input.rows[i];
        const res = await txnStmt.executeAsync({
          $id: `${generateId('csv')}_${i}`,
          $amountCents: row.amountCents,
          $categoryId: row.categoryId,
          $date: row.date,
          $note: row.note,
          $paymentMethod: row.paymentMethod,
          $excludeFromBudget: row.excludeFromBudget ? 1 : 0,
          $importHash: row.importHash,
          $updatedAt: now,
        });
        if (res.changes > 0) {
          insertedCount += 1;
        } else {
          skippedCount += 1;
        }
      }
    } finally {
      await txnStmt.finalizeAsync();
    }
  });

  return { insertedCount, skippedCount };
}

// ============================================================
// PENDING NOTIFICATION INBOX & MERCHANT RULES (M6)
// ============================================================
export async function listPendingTransactions(
  db: SQLiteDatabase
): Promise<Transaction[]> {
  const rows = await db.getAllAsync<TransactionRow>(
    `SELECT * FROM transactions
     WHERE deleted_at IS NULL
       AND status = 'pending_review'
     ORDER BY updated_at DESC`
  );
  return rows.map(mapTransaction);
}

export async function listMerchantRules(
  db: SQLiteDatabase
): Promise<MerchantRule[]> {
  const rows = await db.getAllAsync<{
    pattern: string;
    category_id: string;
    hit_count: number;
    updated_at: number;
  }>('SELECT * FROM merchant_rules ORDER BY hit_count DESC, updated_at DESC');
  return rows.map((r) => ({
    pattern: r.pattern,
    categoryId: r.category_id,
    hitCount: r.hit_count,
    updatedAt: r.updated_at,
  }));
}

export async function upsertMerchantRule(
  db: SQLiteDatabase,
  rawMerchant: string,
  categoryId: string
): Promise<void> {
  const pattern = rawMerchant.trim().toLowerCase();
  if (!pattern) return;
  await db.runAsync(
    `INSERT INTO merchant_rules (pattern, category_id, hit_count, updated_at)
     VALUES (?, ?, 1, ?)
     ON CONFLICT(pattern) DO UPDATE SET
       category_id = excluded.category_id,
       hit_count = merchant_rules.hit_count + 1,
       updated_at = excluded.updated_at`,
    pattern,
    categoryId,
    Date.now()
  );
}

export interface PendingNotificationInsert {
  amountCents: number;
  categoryId: string;
  date: string;
  merchant: string | null;
  note: string;
  paymentMethod: string;
  importHash: string;
}

export async function insertPendingNotifications(
  db: SQLiteDatabase,
  items: PendingNotificationInsert[]
): Promise<number> {
  if (items.length === 0) return 0;
  const now = Date.now();
  let inserted = 0;

  await db.withTransactionAsync(async () => {
    const stmt = await db.prepareAsync(
      `INSERT OR IGNORE INTO transactions
        (id, amount_cents, category_id, date, merchant, note, payment_method, exclude_from_budget, source, status, import_hash, sheets_synced_at, updated_at, deleted_at)
       VALUES ($id, $amountCents, $categoryId, $date, $merchant, $note, $paymentMethod, 0, 'notification', 'pending_review', $importHash, NULL, $updatedAt, NULL)`
    );
    try {
      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        const res = await stmt.executeAsync({
          $id: `${generateId('ntf')}_${i}`,
          $amountCents: item.amountCents,
          $categoryId: item.categoryId,
          $date: item.date,
          $merchant: item.merchant,
          $note: item.note,
          $paymentMethod: item.paymentMethod,
          $importHash: item.importHash,
          $updatedAt: now,
        });
        if (res.changes > 0) inserted += 1;
      }
    } finally {
      await stmt.finalizeAsync();
    }
  });

  return inserted;
}

export async function approvePendingTransaction(
  db: SQLiteDatabase,
  id: string,
  categoryId?: string
): Promise<void> {
  const existing = await db.getFirstAsync<TransactionRow>(
    'SELECT * FROM transactions WHERE id = ?',
    id
  );
  if (!existing) return;

  const finalCategoryId = categoryId ?? existing.category_id;
  await db.runAsync(
    `UPDATE transactions
     SET status = 'confirmed', category_id = ?, updated_at = ?
     WHERE id = ?`,
    finalCategoryId,
    Date.now(),
    id
  );

  if (existing.merchant) {
    await upsertMerchantRule(db, existing.merchant, finalCategoryId);
  }
}
