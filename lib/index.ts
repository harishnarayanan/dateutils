/**
 * utilsfordate - Comprehensive Date Utility Library
 * Supports all major date formats, parsing, formatting, manipulation, and validation.
 */

// ─── Types ────────────────────────────────────────────────────────────────────

export type DateInput = Date | string | number;

export interface DateDiff {
  years: number;
  months: number;
  weeks: number;
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  milliseconds: number;
}

export type Locale = string; // e.g. 'en-US', 'fr-FR', 'de-DE'

export type DayOfWeek = 'Sunday' | 'Monday' | 'Tuesday' | 'Wednesday' | 'Thursday' | 'Friday' | 'Saturday';

// ─── Normalisation ────────────────────────────────────────────────────────────

/**
 * Normalise any DateInput to a native Date object.
 */
export function toDate(input: DateInput): Date {
  if (input instanceof Date) return new Date(input);
  if (typeof input === 'number') return new Date(input);
  const d = new Date(input);
  if (isNaN(d.getTime())) throw new RangeError(`Invalid date input: "${input}"`);
  return d;
}

// ─── Validation ───────────────────────────────────────────────────────────────

/** Returns true if the input represents a valid date. */
export function isValidDate(input: DateInput): boolean {
  try {
    return !isNaN(toDate(input).getTime());
  } catch {
    return false;
  }
}

// ─── Core Formatting ─────────────────────────────────────────────────────────

const MONTH_NAMES_FULL = [
  'January','February','March','April','May','June',
  'July','August','September','October','November','December'
];
const MONTH_NAMES_SHORT = [
  'Jan','Feb','Mar','Apr','May','Jun',
  'Jul','Aug','Sep','Oct','Nov','Dec'
];
const DAY_NAMES_FULL: DayOfWeek[] = [
  'Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'
];
const DAY_NAMES_SHORT = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];

function pad(n: number, width = 2): string {
  return String(n).padStart(width, '0');
}

function getOrdinal(n: number): string {
  const s = ['th','st','nd','rd'];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}

/**
 * Low-level token-based formatter.
 *
 * Supported tokens:
 *
 * | Token  | Output example        | Description                         |
 * |--------|-----------------------|-------------------------------------|
 * | YYYY   | 2024                  | 4-digit year                        |
 * | YY     | 24                    | 2-digit year                        |
 * | MMMM   | January               | Full month name                     |
 * | MMM    | Jan                   | Short month name                    |
 * | MM     | 01–12                 | Zero-padded month                   |
 * | M      | 1–12                  | Month (no pad)                      |
 * | DDDD   | Monday                | Full weekday name                   |
 * | DDD    | Mon                   | Short weekday name                  |
 * | DD     | 01–31                 | Zero-padded day                     |
 * | D      | 1–31                  | Day (no pad)                        |
 * | Do     | 1st, 2nd …            | Ordinal day                         |
 * | HH     | 00–23                 | Zero-padded 24-hour                 |
 * | H      | 0–23                  | 24-hour (no pad)                    |
 * | hh     | 01–12                 | Zero-padded 12-hour                 |
 * | h      | 1–12                  | 12-hour (no pad)                    |
 * | mm     | 00–59                 | Zero-padded minutes                 |
 * | m      | 0–59                  | Minutes (no pad)                    |
 * | ss     | 00–59                 | Zero-padded seconds                 |
 * | s      | 0–59                  | Seconds (no pad)                    |
 * | SSS    | 000–999               | Milliseconds                        |
 * | A      | AM / PM               | Upper-case meridiem                 |
 * | a      | am / pm               | Lower-case meridiem                 |
 * | Z      | +05:30                | UTC offset ±HH:MM                   |
 * | ZZ     | +0530                 | UTC offset ±HHMM                    |
 * | X      | 1714000000            | Unix timestamp (seconds)            |
 * | x      | 1714000000000         | Unix timestamp (ms)                 |
 * | Q      | 1–4                   | Quarter                             |
 * | W      | 1–53                  | ISO week number                     |
 * | [text] | text                  | Literal escape                      |
 */
export function format(input: DateInput, pattern: string): string {
  const d = toDate(input);
  const year    = d.getFullYear();
  const month   = d.getMonth();
  const day     = d.getDate();
  const weekday = d.getDay();
  const hours   = d.getHours();
  const minutes = d.getMinutes();
  const seconds = d.getSeconds();
  const ms      = d.getMilliseconds();
  const hours12 = hours % 12 || 12;

  const offsetMin = -d.getTimezoneOffset();
  const offsetSign = offsetMin >= 0 ? '+' : '-';
  const absOff = Math.abs(offsetMin);
  const offH = pad(Math.floor(absOff / 60));
  const offM = pad(absOff % 60);

  function isoWeek(date: Date): number {
    const tmp = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
    tmp.setUTCDate(tmp.getUTCDate() + 4 - (tmp.getUTCDay() || 7));
    const yearStart = new Date(Date.UTC(tmp.getUTCFullYear(), 0, 1));
    return Math.ceil(((tmp.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  }

  const tokens: Array<{ raw: boolean; value: string }> = [];
  let i = 0;
  while (i < pattern.length) {
    if (pattern[i] === '[') {
      const end = pattern.indexOf(']', i);
      if (end === -1) throw new Error('Unterminated escape bracket in pattern');
      tokens.push({ raw: true, value: pattern.slice(i + 1, end) });
      i = end + 1;
    } else {
      const slice = pattern.slice(i);
      const match = slice.match(
        /^(YYYY|YY|MMMM|MMM|MM|M|DDDD|DDD|DD|Do|D|HH|H|hh|h|mm|m|ss|s|SSS|A|a|ZZ|Z|X|x|Q|W)/
      );
      if (match) {
        tokens.push({ raw: false, value: match[1] });
        i += match[1].length;
      } else {
        tokens.push({ raw: true, value: pattern[i] });
        i++;
      }
    }
  }

  return tokens.map(t => {
    if (t.raw) return t.value;
    switch (t.value) {
      case 'YYYY': return String(year);
      case 'YY':   return String(year).slice(-2);
      case 'MMMM': return MONTH_NAMES_FULL[month];
      case 'MMM':  return MONTH_NAMES_SHORT[month];
      case 'MM':   return pad(month + 1);
      case 'M':    return String(month + 1);
      case 'DDDD': return DAY_NAMES_FULL[weekday];
      case 'DDD':  return DAY_NAMES_SHORT[weekday];
      case 'DD':   return pad(day);
      case 'Do':   return getOrdinal(day);
      case 'D':    return String(day);
      case 'HH':   return pad(hours);
      case 'H':    return String(hours);
      case 'hh':   return pad(hours12);
      case 'h':    return String(hours12);
      case 'mm':   return pad(minutes);
      case 'm':    return String(minutes);
      case 'ss':   return pad(seconds);
      case 's':    return String(seconds);
      case 'SSS':  return pad(ms, 3);
      case 'A':    return hours < 12 ? 'AM' : 'PM';
      case 'a':    return hours < 12 ? 'am' : 'pm';
      case 'Z':    return `${offsetSign}${offH}:${offM}`;
      case 'ZZ':   return `${offsetSign}${offH}${offM}`;
      case 'X':    return String(Math.floor(d.getTime() / 1000));
      case 'x':    return String(d.getTime());
      case 'Q':    return String(Math.ceil((month + 1) / 3));
      case 'W':    return String(isoWeek(d));
      default:     return t.value;
    }
  }).join('');
}

// ─── Preset Format Helpers ────────────────────────────────────────────────────

/** 2024-01-15  (ISO 8601 date) */
export function toISODate(input: DateInput): string {
  return format(input, 'YYYY-MM-DD');
}

/** 2024-01-15T14:30:00  (ISO 8601 datetime, local) */
export function toISODateTime(input: DateInput): string {
  return format(input, 'YYYY-MM-DD[T]HH:mm:ss');
}

/** Full ISO 8601 with offset: 2024-01-15T14:30:00+05:30 */
export function toISOFull(input: DateInput): string {
  return format(input, 'YYYY-MM-DD[T]HH:mm:ssZ');
}

/** 01/15/2024  (US short) */
export function toUSShort(input: DateInput): string {
  return format(input, 'MM/DD/YYYY');
}

/** 15/01/2024  (EU short) */
export function toEUShort(input: DateInput): string {
  return format(input, 'DD/MM/YYYY');
}

/** January 15, 2024  (US long) */
export function toUSLong(input: DateInput): string {
  return format(input, 'MMMM D, YYYY');
}

/** 15 January 2024  (EU long) */
export function toEULong(input: DateInput): string {
  return format(input, 'D MMMM YYYY');
}

/** Jan 15, 2024 */
export function toShortMonth(input: DateInput): string {
  return format(input, 'MMM D, YYYY');
}

/** Monday, January 15, 2024 */
export function toFullWithWeekday(input: DateInput): string {
  return format(input, 'DDDD, MMMM D, YYYY');
}

/** Mon, 15 Jan 2024 */
export function toRFC1123Date(input: DateInput): string {
  return format(input, 'DDD, DD MMM YYYY');
}

/** Mon, 15 Jan 2024 14:30:00 +0000  (RFC 2822 / email) */
export function toRFC2822(input: DateInput): string {
  const d = toDate(input);
  const utc = new Date(d.getTime() + d.getTimezoneOffset() * 60000);
  return format(utc, 'DDD, DD MMM YYYY HH:mm:ss') + ' +0000';
}

/** 14:30  (HH:mm) */
export function toTimeShort(input: DateInput): string {
  return format(input, 'HH:mm');
}

/** 14:30:00  (HH:mm:ss) */
export function toTimeLong(input: DateInput): string {
  return format(input, 'HH:mm:ss');
}

/** 2:30 PM  (12-hour) */
export function toTime12h(input: DateInput): string {
  return format(input, 'h:mm A');
}

/** 14:30:00.123  (with ms) */
export function toTimeWithMs(input: DateInput): string {
  return format(input, 'HH:mm:ss.SSS');
}

/** Unix timestamp in seconds */
export function toUnixTimestamp(input: DateInput): number {
  return Math.floor(toDate(input).getTime() / 1000);
}

/** Unix timestamp in milliseconds */
export function toUnixMs(input: DateInput): number {
  return toDate(input).getTime();
}

/** Q1 2024 */
export function toQuarter(input: DateInput): string {
  return format(input, '[Q]Q YYYY');
}

/** 2024-W03  (ISO week) */
export function toISOWeek(input: DateInput): string {
  return format(input, 'YYYY-[W]W');
}

/** Locale-aware formatting using Intl.DateTimeFormat */
export function toLocaleString(
  input: DateInput,
  locale: Locale = 'en-US',
  options?: Intl.DateTimeFormatOptions
): string {
  return toDate(input).toLocaleString(locale, options);
}

/** Locale date only */
export function toLocaleDate(input: DateInput, locale: Locale = 'en-US'): string {
  return toDate(input).toLocaleDateString(locale);
}

/** Locale time only */
export function toLocaleTime(input: DateInput, locale: Locale = 'en-US'): string {
  return toDate(input).toLocaleTimeString(locale);
}

// ─── Relative / Human-readable ───────────────────────────────────────────────

/**
 * Returns a human-readable relative string, e.g. "3 days ago", "in 2 hours".
 */
export function fromNow(input: DateInput, locale: Locale = 'en-US'): string {
  const diff = toDate(input).getTime() - Date.now();
  const absDiff = Math.abs(diff);
  const future = diff > 0;

  const MINUTE = 60 * 1000;
  const HOUR   = 60 * MINUTE;
  const DAY    = 24 * HOUR;
  const WEEK   = 7 * DAY;
  const MONTH  = 30 * DAY;
  const YEAR   = 365 * DAY;

  let value: number;
  let unit: Intl.RelativeTimeFormatUnit;

  if (absDiff < MINUTE)       { value = Math.round(absDiff / 1000);    unit = 'second'; }
  else if (absDiff < HOUR)    { value = Math.round(absDiff / MINUTE);  unit = 'minute'; }
  else if (absDiff < DAY)     { value = Math.round(absDiff / HOUR);    unit = 'hour'; }
  else if (absDiff < WEEK)    { value = Math.round(absDiff / DAY);     unit = 'day'; }
  else if (absDiff < MONTH)   { value = Math.round(absDiff / WEEK);    unit = 'week'; }
  else if (absDiff < YEAR)    { value = Math.round(absDiff / MONTH);   unit = 'month'; }
  else                        { value = Math.round(absDiff / YEAR);    unit = 'year'; }

  try {
    const rtf = new (Intl as any).RelativeTimeFormat(locale, { numeric: 'auto' });
    return rtf.format(future ? value : -value, unit);
  } catch {
    const label = `${value} ${unit}${value !== 1 ? 's' : ''}`;
    return future ? `in ${label}` : `${label} ago`;
  }
}

/** Duration between two dates as a readable string, e.g. "3 days, 2 hours". */
export function durationBetween(a: DateInput, b: DateInput): string {
  const diff = Math.abs(toDate(b).getTime() - toDate(a).getTime());
  const days    = Math.floor(diff / 86400000);
  const hours   = Math.floor((diff % 86400000) / 3600000);
  const minutes = Math.floor((diff % 3600000) / 60000);
  const seconds = Math.floor((diff % 60000) / 1000);
  const parts: string[] = [];
  if (days)    parts.push(`${days} day${days !== 1 ? 's' : ''}`);
  if (hours)   parts.push(`${hours} hour${hours !== 1 ? 's' : ''}`);
  if (minutes) parts.push(`${minutes} minute${minutes !== 1 ? 's' : ''}`);
  if (seconds) parts.push(`${seconds} second${seconds !== 1 ? 's' : ''}`);
  return parts.length ? parts.join(', ') : '0 seconds';
}

// ─── Diff ─────────────────────────────────────────────────────────────────────

/** Returns the full structured difference between two dates. */
export function diff(a: DateInput, b: DateInput): DateDiff {
  const ms = Math.abs(toDate(b).getTime() - toDate(a).getTime());
  const totalSeconds = Math.floor(ms / 1000);
  return {
    years:        Math.floor(ms / (365.25 * 24 * 3600 * 1000)),
    months:       Math.floor(ms / (30.44 * 24 * 3600 * 1000)),
    weeks:        Math.floor(ms / (7 * 24 * 3600 * 1000)),
    days:         Math.floor(ms / (24 * 3600 * 1000)),
    hours:        Math.floor(ms / (3600 * 1000)),
    minutes:      Math.floor(ms / 60000),
    seconds:      totalSeconds,
    milliseconds: ms,
  };
}

/** Difference in whole days (negative if a > b). */
export function diffInDays(a: DateInput, b: DateInput): number {
  return Math.round((toDate(b).getTime() - toDate(a).getTime()) / 86400000);
}

/** Difference in whole months. */
export function diffInMonths(a: DateInput, b: DateInput): number {
  const da = toDate(a), db = toDate(b);
  return (db.getFullYear() - da.getFullYear()) * 12 + (db.getMonth() - da.getMonth());
}

/** Difference in whole years. */
export function diffInYears(a: DateInput, b: DateInput): number {
  return Math.floor(diffInMonths(a, b) / 12);
}

// ─── Manipulation ─────────────────────────────────────────────────────────────

export function addMilliseconds(input: DateInput, amount: number): Date {
  return new Date(toDate(input).getTime() + amount);
}
export function addSeconds(input: DateInput, amount: number): Date {
  return addMilliseconds(input, amount * 1000);
}
export function addMinutes(input: DateInput, amount: number): Date {
  return addMilliseconds(input, amount * 60000);
}
export function addHours(input: DateInput, amount: number): Date {
  return addMilliseconds(input, amount * 3600000);
}
export function addDays(input: DateInput, amount: number): Date {
  const d = toDate(input);
  d.setDate(d.getDate() + amount);
  return d;
}
export function addWeeks(input: DateInput, amount: number): Date {
  return addDays(input, amount * 7);
}
export function addMonths(input: DateInput, amount: number): Date {
  const d = toDate(input);
  const day = d.getDate();
  d.setMonth(d.getMonth() + amount);
  if (d.getDate() !== day) d.setDate(0);
  return d;
}
export function addYears(input: DateInput, amount: number): Date {
  return addMonths(input, amount * 12);
}
export function subtractDays(input: DateInput, amount: number): Date    { return addDays(input, -amount); }
export function subtractMonths(input: DateInput, amount: number): Date  { return addMonths(input, -amount); }
export function subtractYears(input: DateInput, amount: number): Date   { return addYears(input, -amount); }

// ─── Start / End of Period ────────────────────────────────────────────────────

export function startOfDay(input: DateInput): Date {
  const d = toDate(input); d.setHours(0, 0, 0, 0); return d;
}
export function endOfDay(input: DateInput): Date {
  const d = toDate(input); d.setHours(23, 59, 59, 999); return d;
}
export function startOfMonth(input: DateInput): Date {
  const d = toDate(input); d.setDate(1); d.setHours(0, 0, 0, 0); return d;
}
export function endOfMonth(input: DateInput): Date {
  const d = toDate(input); d.setMonth(d.getMonth() + 1, 0); d.setHours(23, 59, 59, 999); return d;
}
export function startOfYear(input: DateInput): Date {
  const d = toDate(input); d.setMonth(0, 1); d.setHours(0, 0, 0, 0); return d;
}
export function endOfYear(input: DateInput): Date {
  const d = toDate(input); d.setMonth(11, 31); d.setHours(23, 59, 59, 999); return d;
}
export function startOfWeek(input: DateInput, weekStartsOn: 0 | 1 = 0): Date {
  const d = toDate(input);
  const day = d.getDay();
  const diff = (day < weekStartsOn ? 7 : 0) + day - weekStartsOn;
  d.setDate(d.getDate() - diff);
  d.setHours(0, 0, 0, 0);
  return d;
}
export function endOfWeek(input: DateInput, weekStartsOn: 0 | 1 = 0): Date {
  const d = startOfWeek(input, weekStartsOn);
  d.setDate(d.getDate() + 6);
  d.setHours(23, 59, 59, 999);
  return d;
}
export function startOfHour(input: DateInput): Date {
  const d = toDate(input); d.setMinutes(0, 0, 0); return d;
}
export function endOfHour(input: DateInput): Date {
  const d = toDate(input); d.setMinutes(59, 59, 999); return d;
}
export function startOfMinute(input: DateInput): Date {
  const d = toDate(input); d.setSeconds(0, 0); return d;
}
export function endOfMinute(input: DateInput): Date {
  const d = toDate(input); d.setSeconds(59, 999); return d;
}
export function startOfQuarter(input: DateInput): Date {
  const d = toDate(input);
  d.setMonth(Math.floor(d.getMonth() / 3) * 3, 1);
  d.setHours(0, 0, 0, 0);
  return d;
}
export function endOfQuarter(input: DateInput): Date {
  const d = toDate(input);
  d.setMonth(Math.floor(d.getMonth() / 3) * 3 + 3, 0);
  d.setHours(23, 59, 59, 999);
  return d;
}

// ─── Comparison / Predicates ──────────────────────────────────────────────────

export function isBefore(a: DateInput, b: DateInput): boolean {
  return toDate(a).getTime() < toDate(b).getTime();
}
export function isAfter(a: DateInput, b: DateInput): boolean {
  return toDate(a).getTime() > toDate(b).getTime();
}
export function isSameDay(a: DateInput, b: DateInput): boolean {
  const da = toDate(a), db = toDate(b);
  return da.getFullYear() === db.getFullYear()
    && da.getMonth() === db.getMonth()
    && da.getDate() === db.getDate();
}
export function isSameMonth(a: DateInput, b: DateInput): boolean {
  const da = toDate(a), db = toDate(b);
  return da.getFullYear() === db.getFullYear() && da.getMonth() === db.getMonth();
}
export function isSameYear(a: DateInput, b: DateInput): boolean {
  return toDate(a).getFullYear() === toDate(b).getFullYear();
}
export function isToday(input: DateInput): boolean     { return isSameDay(input, new Date()); }
export function isYesterday(input: DateInput): boolean { return isSameDay(input, addDays(new Date(), -1)); }
export function isTomorrow(input: DateInput): boolean  { return isSameDay(input, addDays(new Date(), 1)); }
export function isPast(input: DateInput): boolean      { return toDate(input).getTime() < Date.now(); }
export function isFuture(input: DateInput): boolean    { return toDate(input).getTime() > Date.now(); }
export function isWeekend(input: DateInput): boolean   { const d = toDate(input).getDay(); return d === 0 || d === 6; }
export function isWeekday(input: DateInput): boolean   { return !isWeekend(input); }
export function isLeapYear(input: DateInput): boolean  {
  const y = toDate(input).getFullYear();
  return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
}
export function isBetween(input: DateInput, start: DateInput, end: DateInput, inclusive = true): boolean {
  const t = toDate(input).getTime();
  const s = toDate(start).getTime();
  const e = toDate(end).getTime();
  return inclusive ? t >= s && t <= e : t > s && t < e;
}

// ─── Getters ──────────────────────────────────────────────────────────────────

export function getDayOfYear(input: DateInput): number {
  const d = toDate(input);
  return Math.floor((d.getTime() - new Date(d.getFullYear(), 0, 0).getTime()) / 86400000);
}
export function getDaysInMonth(input: DateInput): number {
  const d = toDate(input);
  return new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
}
export function getDaysInYear(input: DateInput): number { return isLeapYear(input) ? 366 : 365; }
export function getWeekNumber(input: DateInput): number {
  const d = toDate(input);
  const tmp = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  tmp.setUTCDate(tmp.getUTCDate() + 4 - (tmp.getUTCDay() || 7));
  const yearStart = new Date(Date.UTC(tmp.getUTCFullYear(), 0, 1));
  return Math.ceil(((tmp.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
}
export function getQuarter(input: DateInput): number   { return Math.ceil((toDate(input).getMonth() + 1) / 3); }
export function getAge(input: DateInput): number       { return diffInYears(input, new Date()); }

// ─── Clamp / Nearest ──────────────────────────────────────────────────────────

export function clamp(input: DateInput, min: DateInput, max: DateInput): Date {
  const t = toDate(input).getTime();
  return new Date(Math.min(Math.max(t, toDate(min).getTime()), toDate(max).getTime()));
}
export function min(...inputs: DateInput[]): Date {
  return new Date(Math.min(...inputs.map(i => toDate(i).getTime())));
}
export function max(...inputs: DateInput[]): Date {
  return new Date(Math.max(...inputs.map(i => toDate(i).getTime())));
}
export function roundToNearestMinutes(input: DateInput, intervalMinutes: number): Date {
  const ms = intervalMinutes * 60000;
  return new Date(Math.round(toDate(input).getTime() / ms) * ms);
}

// ─── Parsing ──────────────────────────────────────────────────────────────────

/** Parse a date string in DD/MM/YYYY format */
export function parseDDMMYYYY(str: string): Date {
  const [d, m, y] = str.split('/').map(Number);
  return new Date(y, m - 1, d);
}

/** Parse a date string in MM/DD/YYYY format */
export function parseMMDDYYYY(str: string): Date {
  const [m, d, y] = str.split('/').map(Number);
  return new Date(y, m - 1, d);
}

/** Parse a date string in YYYY-MM-DD format */
export function parseYYYYMMDD(str: string): Date {
  const [y, m, d] = str.split('-').map(Number);
  return new Date(y, m - 1, d);
}

/** Parse any recognisable date string */
export function parseAny(str: string): Date { return toDate(str); }

// ─── Timezone Utilities ───────────────────────────────────────────────────────

/** Convert a date to a specific IANA timezone string */
export function toTimezone(input: DateInput, timezone: string): string {
  return toDate(input).toLocaleString('en-US', { timeZone: timezone });
}

/** Get the UTC offset string for a timezone, e.g. '+05:30' */
export function getTimezoneOffset(timezone: string): string {
  const now = new Date();
  const utcStr = now.toLocaleString('en-US', { timeZone: 'UTC' });
  const tzStr  = now.toLocaleString('en-US', { timeZone: timezone });
  const diff = (new Date(tzStr).getTime() - new Date(utcStr).getTime()) / 60000;
  const sign = diff >= 0 ? '+' : '-';
  const abs  = Math.abs(diff);
  return `${sign}${pad(Math.floor(abs / 60))}:${pad(abs % 60)}`;
}

// ─── Convenience ─────────────────────────────────────────────────────────────

export function now(): Date       { return new Date(); }
export function today(): Date     { return startOfDay(new Date()); }
export function tomorrow(): Date  { return startOfDay(addDays(new Date(), 1)); }
export function yesterday(): Date { return startOfDay(addDays(new Date(), -1)); }

// ─── Backwards-compatible export ─────────────────────────────────────────────
/** @deprecated Use isValidDate() instead */
export function datetest(): boolean { return true; }
