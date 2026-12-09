import type { ISODate, Millis } from './types';

/** Local-calendar helpers. Weeks start on Monday (ISO 8601), as in Spain. */

export const DAY_SHORT = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
export const DAY_LONG = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];
export const MONTH_LONG = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
export const MONTH_SHORT = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

const pad = (n: number, w = 2) => String(Math.trunc(n)).padStart(w, '0');

export function toISODate(d: Date): ISODate {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function fromISODate(s: ISODate): Date {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, (m ?? 1) - 1, d ?? 1, 12, 0, 0, 0); // noon avoids DST edge cases
}

export function todayISO(now: Date = new Date()): ISODate {
  return toISODate(now);
}

export function addDays(iso: ISODate, days: number): ISODate {
  const d = fromISODate(iso);
  d.setDate(d.getDate() + days);
  return toISODate(d);
}

/** 1 = Monday … 7 = Sunday */
export function isoWeekday(iso: ISODate): number {
  const js = fromISODate(iso).getDay();
  return js === 0 ? 7 : js;
}

export function startOfWeek(iso: ISODate): ISODate {
  return addDays(iso, 1 - isoWeekday(iso));
}

export function weekDays(iso: ISODate): ISODate[] {
  const start = startOfWeek(iso);
  return Array.from({ length: 7 }, (_, i) => addDays(start, i));
}

export function startOfMonth(iso: ISODate): ISODate {
  return `${iso.slice(0, 7)}-01`;
}

export function daysInMonth(iso: ISODate): number {
  const d = fromISODate(startOfMonth(iso));
  return new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
}

export function endOfMonth(iso: ISODate): ISODate {
  return `${iso.slice(0, 7)}-${pad(daysInMonth(iso))}`;
}

export function addMonths(iso: ISODate, months: number): ISODate {
  const d = fromISODate(startOfMonth(iso));
  d.setMonth(d.getMonth() + months);
  return toISODate(d);
}

/** ISO week number */
export function isoWeekNumber(iso: ISODate): number {
  const d = fromISODate(iso);
  const target = new Date(d.valueOf());
  const dayNr = (d.getDay() + 6) % 7;
  target.setDate(target.getDate() - dayNr + 3);
  const firstThursday = new Date(target.getFullYear(), 0, 4);
  const diff = (target.valueOf() - firstThursday.valueOf()) / 86400000;
  return 1 + Math.round((diff - 3 + ((firstThursday.getDay() + 6) % 7)) / 7);
}

/** Calendar grid for a month: weeks of 7 ISO dates (Monday first), padded with neighbouring days. */
export function monthGrid(iso: ISODate): ISODate[][] {
  const first = startOfMonth(iso);
  const start = startOfWeek(first);
  const last = endOfMonth(iso);
  const weeks: ISODate[][] = [];
  let cursor = start;
  while (cursor <= last || weeks.length === 0) {
    const week = Array.from({ length: 7 }, (_, i) => addDays(cursor, i));
    weeks.push(week);
    cursor = addDays(cursor, 7);
  }
  return weeks;
}

export function dateOfMillis(ms: Millis): ISODate {
  return toISODate(new Date(ms));
}

export function rangeMillis(fromIso: ISODate, toIsoInclusive: ISODate): [Millis, Millis] {
  const a = fromISODate(fromIso);
  a.setHours(0, 0, 0, 0);
  const b = fromISODate(toIsoInclusive);
  b.setHours(23, 59, 59, 999);
  return [a.valueOf(), b.valueOf()];
}

export function formatLongDate(iso: ISODate): string {
  const d = fromISODate(iso);
  return `${DAY_LONG[isoWeekday(iso) - 1]} ${d.getDate()} de ${MONTH_LONG[d.getMonth()]}`;
}

export function formatShortDate(iso: ISODate): string {
  const d = fromISODate(iso);
  return `${d.getDate()} ${MONTH_SHORT[d.getMonth()]}`;
}

export function formatMonthYear(iso: ISODate): string {
  const d = fromISODate(iso);
  const m = MONTH_LONG[d.getMonth()];
  return `${m.charAt(0).toUpperCase()}${m.slice(1)} ${d.getFullYear()}`;
}

export function relativeDayLabel(iso: ISODate, today: ISODate = todayISO()): string {
  if (iso === today) return 'Hoy';
  if (iso === addDays(today, 1)) return 'Mañana';
  if (iso === addDays(today, -1)) return 'Ayer';
  const wd = DAY_LONG[isoWeekday(iso) - 1];
  return `${wd.charAt(0).toUpperCase()}${wd.slice(1)} ${fromISODate(iso).getDate()}`;
}

export function formatClock(ms: Millis): string {
  const d = new Date(ms);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function greeting(now: Date = new Date()): string {
  const h = now.getHours();
  if (h < 6) return 'Buenas noches';
  if (h < 14) return 'Buenos días';
  if (h < 21) return 'Buenas tardes';
  return 'Buenas noches';
}

export function ageFrom(birth: ISODate | null, today: ISODate = todayISO()): number | null {
  if (!birth) return null;
  const b = fromISODate(birth);
  const t = fromISODate(today);
  let age = t.getFullYear() - b.getFullYear();
  if (t.getMonth() < b.getMonth() || (t.getMonth() === b.getMonth() && t.getDate() < b.getDate())) age--;
  return age;
}

export const isValidTime = (t: string) => /^([01]?\d|2[0-3]):[0-5]\d$/.test(t.trim());
