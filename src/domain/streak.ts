import { addDays } from './time';
import type { ISODate } from './types';

/**
 * Streaks (user request, 2026-12-11). Product rule kept: rest is a planned state,
 * never a broken streak. A day keeps the streak alive when the person trained or
 * had a rest day planned in the app; a day with neither breaks it.
 */
export type DayKind = 'train' | 'rest';
export type DayMap = Record<ISODate, DayKind>;

export interface Streak {
  /** Days in the unbroken run (training days and planned rest days). 0 when there is no run. */
  days: number;
  /** Training days inside the run. */
  trained: number;
  /** Today already counts (trained or planned rest). */
  todayDone: boolean;
  /** The run is alive but today still needs a session or a planned rest to keep it. */
  atRisk: boolean;
  /** First day of the run, or null. */
  since: ISODate | null;
}

const NONE: Streak = { days: 0, trained: 0, todayDone: false, atRisk: false, since: null };

/**
 * Walks back from today. If today has nothing yet, the run may still be alive
 * from yesterday (the day is not over). A run made only of rest days is not a streak,
 * and rest days before the first training day of the run don't count.
 * `notBefore` cuts the run (a pair streak only counts since the friendship).
 */
export function computeStreak(days: DayMap, today: ISODate, notBefore?: ISODate | null): Streak {
  const todayDone = !!days[today];
  let d = todayDone ? today : addDays(today, -1);
  const run: { day: ISODate; kind: DayKind }[] = [];
  for (let i = 0; i < 3660; i++) {
    if (notBefore && d < notBefore) break;
    const k = days[d];
    if (!k) break;
    run.push({ day: d, kind: k });
    d = addDays(d, -1);
  }
  // The run starts at its oldest training day.
  while (run.length && run[run.length - 1].kind === 'rest') run.pop();
  const trained = run.filter((r) => r.kind === 'train').length;
  if (trained === 0) return { ...NONE, todayDone };
  return { days: run.length, trained, todayDone, atRisk: !todayDone, since: run[run.length - 1].day };
}

/** A pair keeps its streak on days when both kept theirs. Both resting counts as rest. */
export function mergePair(a: DayMap, b: DayMap): DayMap {
  const out: DayMap = {};
  for (const day of Object.keys(a)) {
    const ka = a[day];
    const kb = b[day];
    if (!kb) continue;
    out[day] = ka === 'rest' && kb === 'rest' ? 'rest' : 'train';
  }
  return out;
}

/** Builds the day map from completed session dates and planned rest dates (rest only up to today). */
export function buildDayMap(trainedDates: ISODate[], restDates: ISODate[], today: ISODate): DayMap {
  const out: DayMap = {};
  for (const d of restDates) if (d <= today) out[d] = 'rest';
  for (const d of trainedDates) if (d <= today) out[d] = 'train';
  return out;
}

export function streakLabel(n: number): string {
  return n === 1 ? '1 día' : `${n} días`;
}
