/** Number formatting for Spanish (Spain): comma decimals, thin grouping. */

export function fmtNumber(value: number | null | undefined, decimals = 0): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  const fixed = Math.abs(value).toFixed(decimals);
  const [int, dec] = fixed.split('.');
  const grouped = int.length > 4 ? int.replace(/\B(?=(\d{3})+(?!\d))/g, '.') : int;
  const sign = value < 0 && Number(fixed) !== 0 ? '−' : '';
  return dec ? `${sign}${grouped},${dec}` : `${sign}${grouped}`;
}

/** Trims trailing zeros: 82,5 / 80 / 1,25 */
export function fmtKg(kg: number | null | undefined): string {
  if (kg === null || kg === undefined || !Number.isFinite(kg)) return '—';
  const rounded = Math.round(kg * 100) / 100;
  const decimals = Number.isInteger(rounded) ? 0 : Number.isInteger(rounded * 10) ? 1 : 2;
  return fmtNumber(rounded, decimals);
}

export function fmtKm(meters: number | null | undefined, decimals = 2): string {
  if (meters === null || meters === undefined) return '—';
  return fmtNumber(meters / 1000, decimals);
}

/** 1:02:03 or 12:34 */
export function fmtDuration(totalSeconds: number | null | undefined, forceHours = false): string {
  if (totalSeconds === null || totalSeconds === undefined || !Number.isFinite(totalSeconds)) return '—';
  const s = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const mm = String(m).padStart(2, '0');
  const ss = String(sec).padStart(2, '0');
  return h > 0 || forceHours ? `${h}:${mm}:${ss}` : `${m}:${ss}`;
}

/** 1 h 05 min / 45 min / 30 s */
export function fmtDurationWords(totalSeconds: number | null | undefined): string {
  if (totalSeconds === null || totalSeconds === undefined || !Number.isFinite(totalSeconds)) return '—';
  const s = Math.max(0, Math.round(totalSeconds));
  if (s < 60) return `${s} s`;
  const h = Math.floor(s / 3600);
  const m = Math.round((s % 3600) / 60);
  if (h === 0) return `${m} min`;
  return `${h} h ${String(m).padStart(2, '0')} min`;
}

/** Pace in min:ss per km, "—" when unknown or absurd. */
export function fmtPace(secPerKm: number | null | undefined): string {
  if (secPerKm === null || secPerKm === undefined || !Number.isFinite(secPerKm) || secPerKm <= 0 || secPerKm > 59 * 60) return '—';
  const total = Math.round(secPerKm);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

export function fmtSpeed(kmh: number | null | undefined): string {
  return fmtNumber(kmh ?? null, 1);
}

export function fmtVolume(kg: number | null | undefined): string {
  if (kg === null || kg === undefined) return '—';
  if (kg >= 10000) return `${fmtNumber(kg / 1000, 1)} t`;
  return `${fmtNumber(kg, 0)} kg`;
}

export function plural(n: number, one: string, many: string): string {
  return `${fmtNumber(n)} ${n === 1 ? one : many}`;
}

/** Parses "82,5" or "82.5" from a text field. Returns null on empty or invalid. */
export function parseDecimal(text: string): number | null {
  const t = text.trim().replace(',', '.');
  if (t === '') return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}
