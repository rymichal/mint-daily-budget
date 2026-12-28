export const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

export const SHORT_MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

export const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

export function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function formatYMD(year: number, month: number, day: number): string {
  return `${year}-${pad2(month)}-${pad2(day)}`;
}

export function formatYM(year: number, month: number): string {
  return `${year}-${pad2(month)}`;
}

export function parseYMD(ymd: string): { year: number; month: number; day: number } {
  const [y, m, d] = ymd.split('-').map(Number);
  return { year: y, month: m, day: d };
}

export function parseYM(ym: string): { year: number; month: number } {
  const [y, m] = ym.split('-').map(Number);
  return { year: y, month: m };
}

export function getTodayYMD(now: Date = new Date()): string {
  return formatYMD(now.getFullYear(), now.getMonth() + 1, now.getDate());
}

export function getCurrentMonthKey(now: Date = new Date()): string {
  return formatYM(now.getFullYear(), now.getMonth() + 1);
}

export function daysInMonth(year: number, month: number): number {
  return new Date(year, month, 0).getDate();
}

export function firstDayOfWeek(year: number, month: number): number {
  return new Date(year, month - 1, 1).getDay();
}

export function shiftMonth(
  year: number,
  month: number,
  delta: number
): { year: number; month: number } {
  let m = month + delta;
  let y = year;
  while (m < 1) {
    m += 12;
    y -= 1;
  }
  while (m > 12) {
    m -= 12;
    y += 1;
  }
  return { year: y, month: m };
}

export function formatMonthTitle(year: number, month: number): string {
  return `${MONTH_NAMES[month - 1]} ${year}`;
}

export function formatNiceDate(ymd: string, todayYMD: string = getTodayYMD()): string {
  const { year, month, day } = parseYMD(ymd);
  const shortLabel = `${SHORT_MONTHS[month - 1]} ${day}`;
  if (ymd === todayYMD) return `Today, ${shortLabel}`;

  const t = parseYMD(todayYMD);
  const yesterday = new Date(t.year, t.month - 1, t.day - 1);
  const yesterdayYMD = formatYMD(
    yesterday.getFullYear(),
    yesterday.getMonth() + 1,
    yesterday.getDate()
  );
  if (ymd === yesterdayYMD) return `Yesterday, ${shortLabel}`;

  const dow = WEEKDAYS[new Date(year, month - 1, day).getDay()];
  return `${dow}, ${shortLabel}`;
}
