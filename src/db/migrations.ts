import type { SQLiteDatabase } from 'expo-sqlite';
import { DEFAULT_MONTHLY_BUDGET_CENTS } from '../utils/budget';
import { getCurrentMonthKey } from '../utils/dates';
import type { CategoryIconKey } from './types';

export const DATABASE_NAME = 'mint-daily-budget.db';
export const CURRENT_SCHEMA_VERSION = 4;

interface SeedCategory {
  id: string;
  name: string;
  icon: CategoryIconKey;
  colorLight: string;
  colorDark: string;
}

export const DEFAULT_CATEGORIES: SeedCategory[] = [
  {
    id: 'cat_groceries',
    name: 'Groceries',
    icon: 'cart',
    colorLight: '#2F7D57',
    colorDark: '#7EC699',
  },
  {
    id: 'cat_dining',
    name: 'Dining',
    icon: 'utensils',
    colorLight: '#C45D3B',
    colorDark: '#E89B6C',
  },
  {
    id: 'cat_coffee',
    name: 'Coffee',
    icon: 'coffee',
    colorLight: '#A66D24',
    colorDark: '#EBC16D',
  },
  {
    id: 'cat_transport',
    name: 'Transport',
    icon: 'car',
    colorLight: '#3A7499',
    colorDark: '#8BBCD8',
  },
  {
    id: 'cat_games_fun',
    name: 'Games & Fun',
    icon: 'gamepad',
    colorLight: '#7B5399',
    colorDark: '#C7A0D9',
  },
  {
    id: 'cat_shopping',
    name: 'Shopping',
    icon: 'bag',
    colorLight: '#B54B6E',
    colorDark: '#E595A8',
  },
  {
    id: 'cat_bills',
    name: 'Bills',
    icon: 'home',
    colorLight: '#515E99',
    colorDark: '#A8B0DC',
  },
  {
    id: 'cat_health',
    name: 'Health',
    icon: 'heart',
    colorLight: '#2A7F76',
    colorDark: '#76C7BA',
  },
];

export async function initializeDatabase(db: SQLiteDatabase): Promise<void> {
  // Connection pragmas must run outside migration transactions.
  await db.execAsync('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');

  const row = await db.getFirstAsync<{ user_version: number }>(
    'PRAGMA user_version'
  );
  if (row === null) {
    throw new Error('Could not read SQLite schema version');
  }
  if (row.user_version > CURRENT_SCHEMA_VERSION) {
    throw new Error(
      `Database schema v${row.user_version} is newer than supported v${CURRENT_SCHEMA_VERSION}`
    );
  }
  if (row.user_version === CURRENT_SCHEMA_VERSION) {
    return;
  }

  await db.withTransactionAsync(async () => {
    if (row.user_version < 1) {
      await db.execAsync(`
        CREATE TABLE IF NOT EXISTS categories (
          id TEXT PRIMARY KEY NOT NULL,
          name TEXT NOT NULL,
          icon TEXT NOT NULL,
          color_light TEXT NOT NULL,
          color_dark TEXT NOT NULL,
          sort_order INTEGER NOT NULL DEFAULT 0,
          is_archived INTEGER NOT NULL DEFAULT 0,
          updated_at INTEGER NOT NULL
        );

        CREATE TABLE IF NOT EXISTS transactions (
          id TEXT PRIMARY KEY NOT NULL,
          amount_cents INTEGER NOT NULL,
          category_id TEXT NOT NULL,
          date TEXT NOT NULL,
          merchant TEXT,
          note TEXT NOT NULL DEFAULT '',
          source TEXT NOT NULL DEFAULT 'manual',
          status TEXT NOT NULL DEFAULT 'confirmed',
          import_hash TEXT,
          sheets_synced_at INTEGER,
          updated_at INTEGER NOT NULL,
          deleted_at INTEGER,
          FOREIGN KEY (category_id) REFERENCES categories(id)
        );

        CREATE INDEX IF NOT EXISTS idx_transactions_date
          ON transactions(date) WHERE deleted_at IS NULL;

        CREATE INDEX IF NOT EXISTS idx_transactions_category
          ON transactions(category_id) WHERE deleted_at IS NULL;

        CREATE UNIQUE INDEX IF NOT EXISTS idx_transactions_import_hash
          ON transactions(import_hash) WHERE import_hash IS NOT NULL;

        CREATE TABLE IF NOT EXISTS monthly_budgets (
          month TEXT PRIMARY KEY NOT NULL,
          budget_cents INTEGER NOT NULL,
          updated_at INTEGER NOT NULL
        );

        CREATE TABLE IF NOT EXISTS app_settings (
          key TEXT PRIMARY KEY NOT NULL,
          value TEXT NOT NULL
        );
      `);

      const now = Date.now();
      const catStmt = await db.prepareAsync(
        `INSERT OR IGNORE INTO categories
          (id, name, icon, color_light, color_dark, sort_order, is_archived, updated_at)
         VALUES ($id, $name, $icon, $colorLight, $colorDark, $sortOrder, 0, $updatedAt)`
      );
      try {
        for (let i = 0; i < DEFAULT_CATEGORIES.length; i++) {
          const c = DEFAULT_CATEGORIES[i];
          await catStmt.executeAsync({
            $id: c.id,
            $name: c.name,
            $icon: c.icon,
            $colorLight: c.colorLight,
            $colorDark: c.colorDark,
            $sortOrder: i,
            $updatedAt: now,
          });
        }
      } finally {
        await catStmt.finalizeAsync();
      }

      const currentMonth = getCurrentMonthKey();
      await db.runAsync(
        `INSERT OR IGNORE INTO monthly_budgets (month, budget_cents, updated_at)
         VALUES (?, ?, ?)`,
        currentMonth,
        DEFAULT_MONTHLY_BUDGET_CENTS,
        now
      );

      await db.runAsync(
        `INSERT OR IGNORE INTO app_settings (key, value) VALUES ('theme_preference', 'system')`
      );
      await db.runAsync(
        `INSERT OR IGNORE INTO app_settings (key, value) VALUES ('show_dev_badges', 'true')`
      );
    }

    if (row.user_version < 2) {
      await db.execAsync(
        'ALTER TABLE transactions ADD COLUMN payment_method TEXT;'
      );
    }

    if (row.user_version < 3) {
      await db.execAsync(
        'ALTER TABLE transactions ADD COLUMN exclude_from_budget INTEGER NOT NULL DEFAULT 0;'
      );

      // Migrate the user's current configured monthly budget to the global default cap
      const latestBudget = await db.getFirstAsync<{ budget_cents: number }>(
        'SELECT budget_cents FROM monthly_budgets ORDER BY month DESC LIMIT 1'
      );
      const defaultCents =
        latestBudget?.budget_cents ?? DEFAULT_MONTHLY_BUDGET_CENTS;
      await db.runAsync(
        `INSERT OR IGNORE INTO app_settings (key, value) VALUES ('default_monthly_budget_cents', ?)`,
        String(defaultCents)
      );

      // If only the single initial seeded month row exists, clear it so the global default governs cleanly
      const budgetCount = await db.getFirstAsync<{ cnt: number }>(
        'SELECT COUNT(*) AS cnt FROM monthly_budgets'
      );
      if ((budgetCount?.cnt ?? 0) <= 1) {
        await db.runAsync('DELETE FROM monthly_budgets');
      }
    }

    if (row.user_version < 4) {
      await db.execAsync(`
        CREATE TABLE IF NOT EXISTS merchant_rules (
          pattern TEXT PRIMARY KEY NOT NULL,
          category_id TEXT NOT NULL,
          hit_count INTEGER NOT NULL DEFAULT 1,
          updated_at INTEGER NOT NULL,
          FOREIGN KEY (category_id) REFERENCES categories(id)
        );
      `);
      await db.runAsync(
        `INSERT OR IGNORE INTO app_settings (key, value) VALUES ('auto_capture_venmo', 'true')`
      );
      await db.runAsync(
        `INSERT OR IGNORE INTO app_settings (key, value) VALUES ('auto_capture_amex', 'true')`
      );
    }

    await db.execAsync(`PRAGMA user_version = ${CURRENT_SCHEMA_VERSION}`);
  });
}
