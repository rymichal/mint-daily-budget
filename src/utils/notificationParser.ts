import type { Category, MerchantRule } from '../db/types';
import { formatYMD } from './dates';

export const VENMO_PACKAGE_NAME = 'com.venmo';
export const AMEX_PACKAGE_NAME = 'com.americanexpress.android.acctsvcs.us';

export type NotificationProvider = 'venmo' | 'amex';

export interface RawNotificationInput {
  id: string;
  packageName: string;
  title: string;
  text: string;
  postedAt: number; // epoch ms
}

export interface ParsedSpendNotification {
  provider: NotificationProvider;
  amountCents: number;
  merchant: string | null;
  note: string;
  paymentMethod: string;
  date: string; // YYYY-MM-DD
  importHash: string;
}

const IGNORED_AMEX_PATTERNS = [
  /\bdeclined\b/i,
  /\bpayment\s+(received|posted|confirmed|thank|was\s+applied)/i,
  /\bthank\s+you\s+for\s+your\s+payment\b/i,
  /\bstatement\s+(is\s+)?ready\b/i,
  /\b(verification|security|one[- ]time)\s+code\b/i,
  /\b(credit|refund)\s+(of|for|posted)\b/i,
  /\bstatement\s+credit\b/i,
  /\bautopay\b/i,
  /\bpoints?\s+earned\b/i,
];

const IGNORED_VENMO_PATTERNS = [
  /\bpaid\s+you\b/i,
  /\brequests?\b/i,
  /\brequested\b/i,
  /\bcharged\s+you\b/i,
  /\btransfer(red)?\s+.*bank\b/i,
  /\bdirect\s+deposit\b/i,
  /\bdeclined\b/i,
  /\bcommented\b/i,
  /\bliked\b/i,
  /\bfriend\s+request\b/i,
  /\brefund\b/i,
];

function extractDollarCents(text: string): number | null {
  const match = text.match(/\$\s*(\d{1,3}(?:,\d{3})*(?:\.\d{1,2})?|\d+(?:\.\d{1,2})?)/);
  if (!match) return null;
  const num = Number(match[1].replace(/,/g, ''));
  if (!Number.isFinite(num) || num <= 0) return null;
  return Math.round(num * 100);
}

function cleanMerchantName(raw: string): string {
  const cleaned = raw
    .replace(/\s+#\d+.*$/, '')
    .replace(/\s+\d{3,}$/, '')
    .replace(/\s+with\s+your\s+.*$/i, '')
    .replace(/\s+on\s+your\s+.*$/i, '')
    .replace(/\s+using\s+your\s+.*$/i, '')
    .replace(/[.,;!?]+$/, '')
    .trim();
  if (!cleaned) return '';

  // If ALL CAPS (typical Amex merchant string), gently Title Case it
  if (cleaned === cleaned.toUpperCase() && /[A-Z]{2,}/.test(cleaned)) {
    return cleaned
      .toLowerCase()
      .replace(/(^|\s|[-/])([a-z])/g, (_, sep: string, ch: string) => `${sep}${ch.toUpperCase()}`);
  }
  return cleaned;
}

function epochToLocalYMD(epochMs: number): string {
  const d = new Date(epochMs);
  return formatYMD(d.getFullYear(), d.getMonth() + 1, d.getDate());
}

function parseAmexNotification(
  input: RawNotificationInput
): ParsedSpendNotification | null {
  const combined = `${input.title} ${input.text}`.trim();
  if (!combined) return null;
  if (IGNORED_AMEX_PATTERNS.some((re) => re.test(combined))) return null;

  const amountCents = extractDollarCents(combined);
  if (amountCents === null) return null;

  // Must look like a spend/charge/purchase notification
  const looksLikeSpend =
    /\b(purchase|spent|charge|charged|transaction|approved|authorized|card\s+at)\b/i.test(
      combined
    ) || /\bat\s+[A-Za-z0-9]/i.test(combined);
  if (!looksLikeSpend) return null;

  let merchant: string | null = null;
  const atMatch = combined.match(
    /\bat\s+([A-Za-z0-9&'’.*\-/# ]{2,45}?)(?:\s+(?:with|on|using|for)\s+|\.|!|$)/i
  );
  if (atMatch?.[1]) {
    const cleaned = cleanMerchantName(atMatch[1]);
    if (cleaned) merchant = cleaned;
  }

  const note = merchant ? `Amex · ${merchant}` : 'Amex charge';

  return {
    provider: 'amex',
    amountCents,
    merchant,
    note,
    paymentMethod: 'Amex',
    date: epochToLocalYMD(input.postedAt),
    importHash: `notif|amex|${input.id}`,
  };
}

function parseVenmoNotification(
  input: RawNotificationInput
): ParsedSpendNotification | null {
  const combined = `${input.title} ${input.text}`.trim();
  if (!combined) return null;
  if (IGNORED_VENMO_PATTERNS.some((re) => re.test(combined))) return null;

  const amountCents = extractDollarCents(combined);
  if (amountCents === null) return null;

  // Pattern 1: "You paid <Person> $<amt> [for <memo>]"
  const paidPersonFirst = combined.match(
    /\byou\s+paid\s+([A-Za-z0-9 .'\-]{2,40}?)\s+\$[\d,]+(?:\.\d{1,2})?(?:\s+for\s+(.+))?$/i
  );
  if (paidPersonFirst) {
    const person = cleanMerchantName(paidPersonFirst[1]);
    const memo = (paidPersonFirst[2] ?? '').replace(/[.!]+$/, '').trim();
    const note = memo
      ? `Venmo: ${person} — ${memo}`
      : `Venmo: ${person}`;
    return {
      provider: 'venmo',
      amountCents,
      merchant: person || 'Venmo',
      note,
      paymentMethod: 'Venmo',
      date: epochToLocalYMD(input.postedAt),
      importHash: `notif|venmo|${input.id}`,
    };
  }

  // Pattern 2: "You paid $<amt> to <Person> [for <memo>]"
  const paidAmountFirst = combined.match(
    /\byou\s+paid\s+\$[\d,]+(?:\.\d{1,2})?\s+to\s+([A-Za-z0-9 .'\-]{2,40}?)(?:\s+for\s+(.+))?$/i
  );
  if (paidAmountFirst) {
    const person = cleanMerchantName(paidAmountFirst[1]);
    const memo = (paidAmountFirst[2] ?? '').replace(/[.!]+$/, '').trim();
    const note = memo
      ? `Venmo: ${person} — ${memo}`
      : `Venmo: ${person}`;
    return {
      provider: 'venmo',
      amountCents,
      merchant: person || 'Venmo',
      note,
      paymentMethod: 'Venmo',
      date: epochToLocalYMD(input.postedAt),
      importHash: `notif|venmo|${input.id}`,
    };
  }

  // Pattern 3: Venmo Card / Merchant purchase: "purchase of $14.20 at Starbucks"
  const cardPurchase = combined.match(
    /\b(purchase|spent|paid)\b.*?\bat\s+([A-Za-z0-9&'’.*\-/# ]{2,45}?)(?:\s+(?:with|on|using)\s+|\.|!|$)/i
  );
  if (cardPurchase?.[2]) {
    const merchant = cleanMerchantName(cardPurchase[2]);
    return {
      provider: 'venmo',
      amountCents,
      merchant: merchant || 'Venmo Card',
      note: merchant ? `Venmo · ${merchant}` : 'Venmo purchase',
      paymentMethod: 'Venmo',
      date: epochToLocalYMD(input.postedAt),
      importHash: `notif|venmo|${input.id}`,
    };
  }

  return null;
}

export function parseSpendNotification(
  input: RawNotificationInput
): ParsedSpendNotification | null {
  const pkg = input.packageName.trim().toLowerCase();
  if (pkg === AMEX_PACKAGE_NAME || pkg.includes('americanexpress')) {
    return parseAmexNotification(input);
  }
  if (pkg === VENMO_PACKAGE_NAME || pkg.includes('venmo')) {
    return parseVenmoNotification(input);
  }
  return null;
}

const KEYWORD_CATEGORY_HINTS: {
  pattern: RegExp;
  preferredCategoryNames: string[];
}[] = [
  {
    pattern: /\b(trader joe|whole foods|costco|kroger|aldi|safeway|publix|wegmans|heb|grocery|groceries|market)\b/i,
    preferredCategoryNames: ['groceries', 'grocery'],
  },
  {
    pattern: /\b(starbucks|dunkin|peet|blue bottle|coffee|cafe|espresso|latte|boba)\b/i,
    preferredCategoryNames: ['coffee', 'eating out', 'dining'],
  },
  {
    pattern: /\b(chipotle|sweetgreen|panera|mcdonald|chick-fil-a|ramen|sushi|pizza|taco|burger|dinner|lunch|brunch|breakfast|bar|drinks|restaurant|doordash|uber eats|grubhub)\b/i,
    preferredCategoryNames: ['eating out', 'dining'],
  },
  {
    pattern: /\b(shell|chevron|exxon|bp|mobil|sunoco|gas|fuel|uber|lyft|parking|metro|transit|ezpass|toll)\b/i,
    preferredCategoryNames: ['gas / car', 'transport'],
  },
  {
    pattern: /\b(steam|playstation|xbox|nintendo|gamestop|amc|regal|movie|concert|ticketmaster|game)\b/i,
    preferredCategoryNames: ['games', 'games & fun'],
  },
  {
    pattern: /\b(target|amazon|walmart|uniqlo|nike|adidas|zara|nordstrom|old navy|gap|clothes|clothing|shoes)\b/i,
    preferredCategoryNames: ['clothes', 'shopping'],
  },
  {
    pattern: /\b(cvs|walgreens|pharmacy|doctor|dentist|hospital|gym|equinox|planet fitness)\b/i,
    preferredCategoryNames: ['health', 'sports'],
  },
  {
    pattern: /\b(verizon|at&t|t-mobile|comcast|xfinity|coned|electric|internet|rent|utility|insurance|bill)\b/i,
    preferredCategoryNames: ['misc bills', 'bills'],
  },
];

export function suggestCategoryIdForNotification(
  parsed: Pick<ParsedSpendNotification, 'merchant' | 'note'>,
  categories: Pick<Category, 'id' | 'name'>[],
  merchantRules: Pick<MerchantRule, 'pattern' | 'categoryId'>[]
): string {
  const activeIds = new Set(categories.map((c) => c.id));
  const merchantLower = (parsed.merchant ?? '').trim().toLowerCase();

  // 1. Check learned merchant rules first (exact or substring match)
  if (merchantLower) {
    const exactRule = merchantRules.find(
      (r) => r.pattern === merchantLower && activeIds.has(r.categoryId)
    );
    if (exactRule) return exactRule.categoryId;

    const partialRule = merchantRules.find(
      (r) =>
        activeIds.has(r.categoryId) &&
        (merchantLower.includes(r.pattern) || r.pattern.includes(merchantLower))
    );
    if (partialRule) return partialRule.categoryId;
  }

  // 2. Check merchant/note keyword hints against active categories
  const haystack = `${parsed.merchant ?? ''} ${parsed.note}`;
  for (const hint of KEYWORD_CATEGORY_HINTS) {
    if (hint.pattern.test(haystack)) {
      for (const targetName of hint.preferredCategoryNames) {
        const match = categories.find(
          (c) => c.name.trim().toLowerCase() === targetName
        );
        if (match) return match.id;
      }
    }
  }

  // 3. Fallback to "Other" or first category
  const other = categories.find((c) => c.name.trim().toLowerCase() === 'other');
  return other?.id ?? categories[0]?.id ?? 'cat_groceries';
}
