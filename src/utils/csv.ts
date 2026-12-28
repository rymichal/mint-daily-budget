import type { Category, CategoryIconKey, Transaction } from '../db/types';
import { pad2 } from './dates';

export type CsvDetectedFormat = 'daily_pocket' | 'mint_budget' | 'generic';

export interface ParsedCsvRow {
  date: string; // YYYY-MM-DD
  amountCents: number;
  rawCategory: string;
  paymentMethod: string | null;
  note: string;
  excludeFromBudget: boolean;
  importHash: string;
}

export interface CsvCategorySummary {
  rawName: string;
  count: number;
  totalCents: number;
  suggestedIcon: CategoryIconKey;
}

export interface ParsedCsvResult {
  format: CsvDetectedFormat;
  totalDataRows: number;
  spendingRows: ParsedCsvRow[];
  incomeSkippedCount: number;
  invalidSkippedCount: number;
  duplicateCount: number;
  newRows: ParsedCsvRow[];
  categories: CsvCategorySummary[];
  minDate: string | null;
  maxDate: string | null;
}

/**
 * RFC 4180 compliant CSV parser supporting UTF-8 BOM, quoted fields,
 * escaped quotes (""), commas inside quotes, and multiline memos.
 */
export function parseCsvMatrix(rawText: string): string[][] {
  const text = rawText.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"' && text[i + 1] === '"') {
        field += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === ',') {
        row.push(field);
        field = '';
      } else if (ch === '\r' && text[i + 1] === '\n') {
        row.push(field);
        rows.push(row);
        row = [];
        field = '';
        i += 1;
      } else if (ch === '\n' || ch === '\r') {
        row.push(field);
        rows.push(row);
        row = [];
        field = '';
      } else {
        field += ch;
      }
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }

  return rows.filter((r) => r.some((cell) => cell.trim().length > 0));
}

/**
 * Normalizes supported date strings into YYYY-MM-DD:
 * - MM/DD/YYYY or M/D/YYYY (Daily Pocket)
 * - YYYY-MM-DD or YYYY/MM/DD (Mint Daily Budget / ISO)
 */
export function normalizeCsvDate(input: string): string | null {
  const s = input.trim();
  const iso = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
  if (iso) {
    const y = Number(iso[1]);
    const m = Number(iso[2]);
    const d = Number(iso[3]);
    if (m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      return `${y}-${pad2(m)}-${pad2(d)}`;
    }
    return null;
  }

  const us = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (us) {
    const m = Number(us[1]);
    const d = Number(us[2]);
    const y = Number(us[3]);
    if (m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      return `${y}-${pad2(m)}-${pad2(d)}`;
    }
    return null;
  }

  return null;
}

export function suggestIconForCategoryName(name: string): CategoryIconKey {
  const lower = name.trim().toLowerCase();
  if (/grocer|market|supermarket|costco/.test(lower)) return 'cart';
  if (/eat|din|food|restaurant|lunch|dinner|breakfast/.test(lower)) return 'utensils';
  if (/coffee|cafe|tea|drink/.test(lower)) return 'coffee';
  if (/gas|car|auto|fuel|transport|uber|transit|park/.test(lower)) return 'car';
  if (/game|fun|entertain|movie|concert/.test(lower)) return 'gamepad';
  if (/cloth|shop|apparel|shoe|amazon|target/.test(lower)) return 'bag';
  if (/bill|rent|home|util|phone|internet|misc bill/.test(lower)) return 'home';
  if (/health|med|pharm|doctor|dentist/.test(lower)) return 'heart';
  if (/sport|gym|fit|workout/.test(lower)) return 'dumbbell';
  if (/travel|flight|hotel|trip|vacat/.test(lower)) return 'plane';
  if (/gift|holiday|donat/.test(lower)) return 'gift';
  if (/music|spotify|sub|stream/.test(lower)) return 'music';
  if (/book|edu|school|learn/.test(lower)) return 'book';
  if (/electric|power|energy/.test(lower)) return 'bolt';
  return 'tag';
}

const SMART_ALIASES: Record<string, string[]> = {
  groceries: ['grocery', 'groceries', 'supermarket'],
  dining: ['eating out', 'dining', 'dining out', 'restaurants', 'food'],
  coffee: ['coffee', 'cafe', 'drinks'],
  transport: ['gas / car', 'gas', 'car', 'auto', 'transport', 'transportation'],
  'games & fun': ['games', 'gaming', 'entertainment', 'fun', 'games & fun'],
  shopping: ['clothes', 'clothing', 'shopping', 'apparel'],
  bills: ['misc bills', 'bills', 'utilities', 'bills & home'],
  health: ['health', 'medical', 'pharmacy', 'sports', 'fitness'],
};

/**
 * Returns an existing category ID if `rawCategoryName` closely matches one
 * (exact match or known Daily Pocket alias), or null to create a new category.
 */
export function matchExistingCategoryId(
  rawCategoryName: string,
  existingCategories: Pick<Category, 'id' | 'name'>[],
  useSmartAliases: boolean
): string | null {
  const normalized = rawCategoryName.trim().toLowerCase();

  // Exact name match always wins
  const exact = existingCategories.find(
    (c) => c.name.trim().toLowerCase() === normalized
  );
  if (exact) return exact.id;

  if (!useSmartAliases) return null;

  for (const cat of existingCategories) {
    const catLower = cat.name.trim().toLowerCase();
    const aliases = SMART_ALIASES[catLower];
    if (aliases && aliases.includes(normalized)) {
      return cat.id;
    }
  }

  return null;
}

export function parseBudgetCsv(
  rawText: string,
  existingImportHashes: Set<string> = new Set()
): ParsedCsvResult {
  const matrix = parseCsvMatrix(rawText);
  if (matrix.length < 2) {
    return {
      format: 'generic',
      totalDataRows: 0,
      spendingRows: [],
      incomeSkippedCount: 0,
      invalidSkippedCount: 0,
      duplicateCount: 0,
      newRows: [],
      categories: [],
      minDate: null,
      maxDate: null,
    };
  }

  const headers = matrix[0].map((h) => h.trim().toLowerCase());
  const dateIdx = headers.findIndex((h) => h === 'date');
  const typeIdx = headers.findIndex(
    (h) => h === 'spending/income' || h === 'type'
  );
  const catIdx = headers.findIndex((h) => h === 'category');
  const methodIdx = headers.findIndex(
    (h) => h === 'payment method' || h === 'payment_method'
  );
  const amtIdx = headers.findIndex((h) => h === 'amount');
  const noteIdx = headers.findIndex(
    (h) => h === 'memo' || h === 'note' || h === 'description'
  );
  const excludedIdx = headers.findIndex(
    (h) => h === 'excluded' || h === 'exclude_from_budget' || h === 'not in budget'
  );

  let format: CsvDetectedFormat = 'generic';
  if (
    headers[0] === 'date' &&
    headers[1] === 'spending/income' &&
    headers[2] === 'category'
  ) {
    // Check first data row date format to distinguish Daily Pocket MM/DD/YYYY vs Mint YYYY-MM-DD
    const firstDate = (matrix[1]?.[0] ?? '').trim();
    format = /^\d{1,2}\/\d{1,2}\/\d{4}$/.test(firstDate)
      ? 'daily_pocket'
      : 'mint_budget';
  }

  // Fallback positional indexes if header names differ slightly
  const colDate = dateIdx >= 0 ? dateIdx : 0;
  const colAmt = amtIdx >= 0 ? amtIdx : typeIdx >= 0 ? 4 : 1;
  const colCat = catIdx >= 0 ? catIdx : typeIdx >= 0 ? 2 : 2;
  const colNote = noteIdx >= 0 ? noteIdx : typeIdx >= 0 ? 5 : 3;

  const spendingRows: ParsedCsvRow[] = [];
  const newRows: ParsedCsvRow[] = [];
  let incomeSkippedCount = 0;
  let invalidSkippedCount = 0;
  let duplicateCount = 0;

  const occurrenceCounts = new Map<string, number>();
  const catSummaryMap = new Map<
    string,
    { rawName: string; count: number; totalCents: number }
  >();
  let minDate: string | null = null;
  let maxDate: string | null = null;

  for (let i = 1; i < matrix.length; i++) {
    const r = matrix[i];

    // Check Spending vs Income when column exists
    if (typeIdx >= 0) {
      const typeVal = (r[typeIdx] ?? '').trim().toLowerCase();
      if (typeVal === 'income') {
        incomeSkippedCount += 1;
        continue;
      }
    }

    const date = normalizeCsvDate(r[colDate] ?? '');
    const rawAmt = (r[colAmt] ?? '').replace(/[$,\s]/g, '');
    const numAmt = Number(rawAmt);

    if (!date || !Number.isFinite(numAmt) || numAmt <= 0) {
      invalidSkippedCount += 1;
      continue;
    }

    const amountCents = Math.round(numAmt * 100);
    const rawCategory = (r[colCat] ?? '').trim() || 'Other';
    const paymentMethod =
      methodIdx >= 0 ? (r[methodIdx] ?? '').trim() || null : null;
    const note = (r[colNote] ?? '').trim();
    const excludedRaw =
      excludedIdx >= 0 ? (r[excludedIdx] ?? '').trim().toLowerCase() : '';
    const excludeFromBudget =
      excludedRaw === 'true' || excludedRaw === 'yes' || excludedRaw === '1';

    const baseSig = `v1|${date}|${amountCents}|${rawCategory.toLowerCase()}|${note.toLowerCase()}`;
    const occ = (occurrenceCounts.get(baseSig) ?? 0) + 1;
    occurrenceCounts.set(baseSig, occ);
    const importHash = `${baseSig}|#${occ}`;

    const parsedRow: ParsedCsvRow = {
      date,
      amountCents,
      rawCategory,
      paymentMethod,
      note,
      excludeFromBudget,
      importHash,
    };

    spendingRows.push(parsedRow);

    if (existingImportHashes.has(importHash)) {
      duplicateCount += 1;
    } else {
      newRows.push(parsedRow);
    }

    if (!minDate || date < minDate) minDate = date;
    if (!maxDate || date > maxDate) maxDate = date;

    const catKey = rawCategory.toLowerCase();
    const existing = catSummaryMap.get(catKey);
    if (existing) {
      existing.count += 1;
      existing.totalCents += amountCents;
    } else {
      catSummaryMap.set(catKey, {
        rawName: rawCategory,
        count: 1,
        totalCents: amountCents,
      });
    }
  }

  const categories: CsvCategorySummary[] = Array.from(catSummaryMap.values())
    .sort((a, b) => b.count - a.count)
    .map((c) => ({
      ...c,
      suggestedIcon: suggestIconForCategoryName(c.rawName),
    }));

  return {
    format,
    totalDataRows: matrix.length - 1,
    spendingRows,
    incomeSkippedCount,
    invalidSkippedCount,
    duplicateCount,
    newRows,
    categories,
    minDate,
    maxDate,
  };
}

function escapeCsvCell(value: string): string {
  if (/[",\r\n]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

export function serializeTransactionsToCsv(
  transactions: Transaction[],
  categoriesById: Record<string, Category>
): string {
  const header =
    'Date,Spending/Income,Category,Payment Method,Amount,Memo,Excluded';
  const lines = transactions.map((t) => {
    const catName = categoriesById[t.categoryId]?.name ?? 'Other';
    const paymentMethod = t.paymentMethod ?? '';
    const amount = (t.amountCents / 100).toFixed(2);
    return [
      escapeCsvCell(t.date),
      'Spending',
      escapeCsvCell(catName),
      escapeCsvCell(paymentMethod),
      amount,
      escapeCsvCell(t.note ?? ''),
      t.excludeFromBudget ? 'yes' : '',
    ].join(',');
  });
  return [header, ...lines].join('\n');
}
