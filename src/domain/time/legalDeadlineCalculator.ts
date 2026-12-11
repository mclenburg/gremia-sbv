import { GERMAN_LEGAL_TIME_ZONE, legalCalendarDate } from './legalTime.js';

/**
 * Zentrale Fristberechnung nach §§ 187 ff. BGB.
 *
 * - Der Tag des fristauslösenden Ereignisses zählt nicht mit (§ 187 Abs. 1 BGB).
 * - Tages-, Wochen- und Monatsfristen enden mit Ablauf des letzten Tages (§ 188 Abs. 1, 2 BGB);
 *   fehlt der Tag im Endmonat, endet die Frist am Monatsletzten (§ 188 Abs. 3 BGB).
 * - Die Verschiebung auf den nächsten Werktag (§ 193 BGB, § 64 Abs. 3 SGG, § 222 Abs. 2 ZPO) wird nur
 *   angewendet, wenn die jeweilige Frist das vorsieht. Berücksichtigt werden ausschließlich bundesweite
 *   Feiertage. Landesfeiertage können das Fristende nur nach hinten verschieben; ohne sie zeigt die
 *   Berechnung im Zweifel den früheren und damit sicheren Tag.
 */

export type LegalPeriodUnit = 'days' | 'weeks' | 'months';

export interface LegalPeriod {
  amount: number;
  unit: LegalPeriodUnit;
}

export interface LegalDeadlineInput {
  /** Fristauslösendes Ereignis als ISO-Zeitpunkt oder Kalenderdatum (YYYY-MM-DD). */
  event: string;
  period: LegalPeriod;
  shiftToNextWorkingDay: boolean;
}

export interface LegalDeadlineResult {
  /** Letzter Tag der Frist als deutsches Kalenderdatum (YYYY-MM-DD). */
  endDate: string;
  /** Ablauf des letzten Fristtages (23:59:59,999 deutscher Zeit) als ISO-Zeitpunkt. */
  dueAt: string;
  /** Rechnerisches Fristende vor der Verschiebung nach § 193 BGB, falls verschoben wurde. */
  shiftedFrom?: string;
}

const CALENDAR_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
const DAY_MS = 24 * 60 * 60 * 1000;

function parseCalendarDate(value: string): Date | undefined {
  const match = CALENDAR_DATE.exec(value);
  if (!match) return undefined;
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  return formatCalendarDate(date) === value ? date : undefined;
}

function formatCalendarDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function eventCalendarDate(event: string): Date {
  const calendar = parseCalendarDate(event);
  if (calendar) return calendar;
  const instant = new Date(event);
  if (!event || Number.isNaN(instant.getTime())) throw new Error('Fristbeginn ist kein gültiges Datum.');
  return parseCalendarDate(legalCalendarDate(instant))!;
}

function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * DAY_MS);
}

function addMonthsClamped(date: Date, months: number): Date {
  const year = date.getUTCFullYear();
  const month = date.getUTCMonth() + months;
  const lastDayOfTargetMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  return new Date(Date.UTC(year, month, Math.min(date.getUTCDate(), lastDayOfTargetMonth)));
}

function easterSunday(year: number): Date {
  // Anonymer gregorianischer Algorithmus (Meeus/Jones/Butcher).
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(Date.UTC(year, month - 1, day));
}

const holidayCache = new Map<number, Set<string>>();

function nationwideHolidays(year: number): Set<string> {
  const cached = holidayCache.get(year);
  if (cached) return cached;
  const easter = easterSunday(year);
  const holidays = new Set([
    `${year}-01-01`,
    formatCalendarDate(addDays(easter, -2)),
    formatCalendarDate(addDays(easter, 1)),
    `${year}-05-01`,
    formatCalendarDate(addDays(easter, 39)),
    formatCalendarDate(addDays(easter, 50)),
    `${year}-10-03`,
    `${year}-12-25`,
    `${year}-12-26`,
  ]);
  holidayCache.set(year, holidays);
  return holidays;
}

export function isGermanNationwideHoliday(calendarDate: string): boolean {
  const date = parseCalendarDate(calendarDate);
  if (!date) throw new Error(`Ungültiges Kalenderdatum: ${calendarDate}`);
  return nationwideHolidays(date.getUTCFullYear()).has(calendarDate);
}

export function isLegalWorkingDay(calendarDate: string): boolean {
  const date = parseCalendarDate(calendarDate);
  if (!date) throw new Error(`Ungültiges Kalenderdatum: ${calendarDate}`);
  const weekday = date.getUTCDay();
  return weekday !== 0 && weekday !== 6 && !isGermanNationwideHoliday(calendarDate);
}

const hourFormatter = new Intl.DateTimeFormat('en-GB', { timeZone: GERMAN_LEGAL_TIME_ZONE, hour: '2-digit', hourCycle: 'h23' });

/** Ablauf eines deutschen Kalendertages (23:59:59,999 Uhr deutscher Zeit) als ISO-Zeitpunkt. */
export function endOfLegalDayInstant(calendarDate: string): string {
  const date = parseCalendarDate(calendarDate);
  if (!date) throw new Error(`Ungültiges Kalenderdatum: ${calendarDate}`);
  const utcEndOfDay = date.getTime() + DAY_MS - 1;
  for (const offsetHours of [1, 2]) {
    const candidate = new Date(utcEndOfDay - offsetHours * 60 * 60 * 1000);
    if (legalCalendarDate(candidate) === calendarDate && hourFormatter.format(candidate) === '23') return candidate.toISOString();
  }
  throw new Error(`Tagesende für ${calendarDate} konnte nicht bestimmt werden.`);
}

export function calculateLegalDeadline(input: LegalDeadlineInput): LegalDeadlineResult {
  const { amount, unit } = input.period;
  if (!Number.isInteger(amount) || amount < 1) throw new Error('Fristdauer muss eine positive ganze Zahl sein.');
  const start = eventCalendarDate(input.event);
  const calculated = unit === 'months'
    ? addMonthsClamped(start, amount)
    : addDays(start, unit === 'weeks' ? amount * 7 : amount);

  let end = calculated;
  if (input.shiftToNextWorkingDay) {
    while (!isLegalWorkingDay(formatCalendarDate(end))) end = addDays(end, 1);
  }
  const endDate = formatCalendarDate(end);
  return {
    endDate,
    dueAt: endOfLegalDayInstant(endDate),
    shiftedFrom: end === calculated ? undefined : formatCalendarDate(calculated),
  };
}
