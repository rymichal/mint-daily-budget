import type { SQLiteDatabase } from 'expo-sqlite';
import { generateId } from '../utils/budget';
import type {
  Category,
  CategoryIconKey,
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
  // Archive instead of hard-deleting so historical transactions keep valid FK references.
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

// ============================================================
// TRANSACTIONS (Ready for Milestone 2 & CSV Migration in M4)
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

export async function countAllTransactions(
  db: SQLiteDatabase
): Promise<number> {
  const row = await db.getFirstAsync<{ cnt: number }>(
    `SELECT COUNT(*) AS cnt FROM transactions WHERE deleted_at IS NULL AND status = 'confirmed'`
  );
  return row?.cnt ?? 0;
}

export async function createTransaction(
  db: SQLiteDatabase,
  input: {
    amountCents: number;
    categoryId: string;
    date: string;
    merchant?: string | null;
    note?: string;
    source?: TransactionSource;
    status?: TransactionStatus;
    importHash?: string | null;
  }
): Promise<Transaction> {
  const id = generateId('txn');
  const updatedAt = Date.now();
  const note = (input.note ?? '').trim();
  const source = input.source ?? 'manual';
  const status = input.status ?? 'confirmed';

  await db.runAsync(
    `INSERT INTO transactions
      (id, amount_cents, category_id, date, merchant, note, source, status, import_hash, sheets_synced_at, updated_at, deleted_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, NULL)`,
    id,
    input.amountCents,
    input.categoryId,
    input.date,
    input.merchant ?? null,
    note,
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
  }
): Promise<void> {
  await db.runAsync(
    `UPDATE transactions
     SET amount_cents = ?, category_id = ?, date = ?, note = ?, updated_at = ?
     WHERE id = ?`,
    input.amountCents,
    input.categoryId,
    input.date,
    (input.note ?? '').trim(),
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
