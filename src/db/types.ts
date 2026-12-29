export type CategoryIconKey =
  | 'cart'
  | 'utensils'
  | 'coffee'
  | 'car'
  | 'gamepad'
  | 'bag'
  | 'home'
  | 'heart'
  | 'bolt'
  | 'plane'
  | 'gift'
  | 'music'
  | 'dumbbell'
  | 'book'
  | 'tag';

export interface Category {
  id: string;
  name: string;
  icon: CategoryIconKey;
  colorLight: string;
  colorDark: string;
  sortOrder: number;
  isArchived: boolean;
  updatedAt: number;
}

export type TransactionSource =
  | 'manual'
  | 'csv_import'
  | 'notification'
  | 'ai_text';

export type TransactionStatus = 'confirmed' | 'pending_review';

export interface Transaction {
  id: string;
  amountCents: number;
  categoryId: string;
  date: string; // YYYY-MM-DD (local date)
  merchant: string | null;
  note: string;
  paymentMethod: string | null;
  excludeFromBudget: boolean;
  source: TransactionSource;
  status: TransactionStatus;
  importHash: string | null;
  sheetsSyncedAt: number | null;
  updatedAt: number;
  deletedAt: number | null;
}

export interface MonthlyBudget {
  month: string; // YYYY-MM
  budgetCents: number;
  updatedAt: number;
}

export interface MerchantRule {
  pattern: string; // normalized lowercase merchant key
  categoryId: string;
  hitCount: number;
  updatedAt: number;
}
