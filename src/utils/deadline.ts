// Deal deadline helpers.
// Deadlines are stored as display text. Older deals use relative words
// ("Bugun, 15:00", "Ertaga"), which go stale the next day, so the picker now
// writes an absolute date ("26-Noyabr, 15:00") and shows "Bugun"/"Ertaga" only
// as a live label next to it.

export const UZ_MONTHS = [
  'Yanvar', 'Fevral', 'Mart', 'Aprel', 'May', 'Iyun',
  'Iyul', 'Avgust', 'Sentabr', 'Oktabr', 'Noyabr', 'Dekabr'
];

export const UZ_WEEKDAYS_SHORT = ['Du', 'Se', 'Ch', 'Pa', 'Ju', 'Sh', 'Ya'];
export const UZ_WEEKDAYS = ['Dushanba', 'Seshanba', 'Chorshanba', 'Payshanba', 'Juma', 'Shanba', 'Yakshanba'];

export interface ParsedDeadline {
  date: Date;
  time: string; // "HH:MM" or ''
}

export const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());

export const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);

export const dayDiff = (a: Date, b: Date) =>
  Math.round((startOfDay(a).getTime() - startOfDay(b).getTime()) / 86400000);

/** Monday = 0 ... Sunday = 6 */
export const weekdayIndex = (d: Date) => (d.getDay() + 6) % 7;

export function parseDeadline(value: string | undefined | null, now = new Date()): ParsedDeadline | null {
  if (!value) return null;
  const m = value.trim().match(
    /^(bugun|ertaga|kecha|(\d{1,2})-([a-z'ʻ’]+)(?:\s+(\d{4}))?)(?:\s*,\s*(\d{1,2}):(\d{2}))?$/i
  );
  if (!m) return null;

  const word = m[1].toLowerCase();
  let date: Date;
  if (word === 'bugun') date = startOfDay(now);
  else if (word === 'ertaga') date = addDays(now, 1);
  else if (word === 'kecha') date = addDays(now, -1);
  else {
    const monthIdx = UZ_MONTHS.findIndex(x => x.toLowerCase() === m[3].toLowerCase());
    if (monthIdx < 0) return null;
    date = new Date(m[4] ? Number(m[4]) : now.getFullYear(), monthIdx, Number(m[2]));
  }

  const time = m[5] ? `${m[5].padStart(2, '0')}:${m[6]}` : '';
  return { date, time };
}

export function formatDeadline(date: Date, time: string, now = new Date()): string {
  const year = date.getFullYear() !== now.getFullYear() ? ` ${date.getFullYear()}` : '';
  const base = `${date.getDate()}-${UZ_MONTHS[date.getMonth()]}${year}`;
  return time ? `${base}, ${time}` : base;
}

/** "Bugun", "Ertaga", "3 kundan keyin", "2 kun o'tdi" ... or the weekday name. */
export function relativeDayLabel(date: Date, now = new Date()): string {
  const d = dayDiff(date, now);
  if (d === 0) return 'Bugun';
  if (d === 1) return 'Ertaga';
  if (d === -1) return 'Kecha';
  if (d > 1 && d < 7) return UZ_WEEKDAYS[weekdayIndex(date)];
  if (d >= 7) return `${d} kundan keyin`;
  return `${-d} kun o'tdi`;
}
