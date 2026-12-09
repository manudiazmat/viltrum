import { getSport } from './sports';
import { dateOfMillis, weekDays } from './time';
import type { Goal, ISODate, SportCategory, TrainingSession } from './types';

/**
 * Per-session numbers the aggregations need. Magnitudes are kept apart:
 * time, distance, strength volume and rounds are never blended.
 */
export interface SessionFacts {
  id: string;
  sportId: string;
  category: SportCategory;
  date: ISODate;
  startedAt: number;
  durationSeconds: number;
  distanceM: number; // GPS or machine distance, 0 if none
  volumeKg: number; // strength only
  rounds: number; // combat only
}

export interface Totals {
  sessions: number;
  durationSeconds: number;
  distanceM: number;
  volumeKg: number;
  rounds: number;
}

export const emptyTotals = (): Totals => ({ sessions: 0, durationSeconds: 0, distanceM: 0, volumeKg: 0, rounds: 0 });

export function sumFacts(facts: SessionFacts[]): Totals {
  const t = emptyTotals();
  for (const f of facts) {
    t.sessions++;
    t.durationSeconds += f.durationSeconds;
    t.distanceM += f.distanceM;
    t.volumeKg += f.volumeKg;
    t.rounds += f.rounds;
  }
  return t;
}

export function factsInRange(facts: SessionFacts[], from: ISODate, to: ISODate): SessionFacts[] {
  return facts.filter((f) => f.date >= from && f.date <= to);
}

export function matchesScope(f: Pick<SessionFacts, 'sportId' | 'category'>, scope: string | null): boolean {
  if (!scope) return true;
  return f.sportId === scope || f.category === scope;
}

export function goalValue(goal: Pick<Goal, 'metric' | 'scope'>, facts: SessionFacts[]): number {
  const scoped = facts.filter((f) => matchesScope(f, goal.scope));
  switch (goal.metric) {
    case 'sessions':
      return scoped.length;
    case 'distance_km':
      return Math.round((scoped.reduce((a, f) => a + f.distanceM, 0) / 1000) * 10) / 10;
    case 'duration_min':
      return Math.round(scoped.reduce((a, f) => a + f.durationSeconds, 0) / 60);
    case 'volume_kg':
      return Math.round(scoped.reduce((a, f) => a + f.volumeKg, 0));
    case 'rounds':
      return scoped.reduce((a, f) => a + f.rounds, 0);
  }
}

export interface GoalProgress {
  goal: Goal;
  value: number;
  ratio: number; // 0..1 (capped)
  met: boolean;
}

export function goalProgress(goal: Goal, facts: SessionFacts[]): GoalProgress {
  const value = goalValue(goal, facts);
  const ratio = goal.target > 0 ? Math.min(1, value / goal.target) : 0;
  return { goal, value, ratio, met: value >= goal.target };
}

/** Minutes per day and category for a week, for the weekly discipline chart. */
export function weekMatrix(facts: SessionFacts[], anyDayInWeek: ISODate): { date: ISODate; byCategory: Partial<Record<SportCategory, number>>; total: number }[] {
  return weekDays(anyDayInWeek).map((date) => {
    const byCategory: Partial<Record<SportCategory, number>> = {};
    let total = 0;
    for (const f of facts) {
      if (f.date !== date) continue;
      const min = f.durationSeconds / 60;
      byCategory[f.category] = (byCategory[f.category] ?? 0) + min;
      total += min;
    }
    return { date, byCategory, total };
  });
}

/** Simple moving average used for the body-weight trend (7 days). */
export function trailingAverage(points: { date: ISODate; value: number }[], windowDays = 7): { date: ISODate; value: number; avg: number }[] {
  const sorted = [...points].sort((a, b) => (a.date < b.date ? -1 : 1));
  return sorted.map((p, i) => {
    const t = new Date(p.date).valueOf();
    const win = sorted.slice(0, i + 1).filter((q) => t - new Date(q.date).valueOf() < windowDays * 86400000);
    const avg = win.reduce((a, q) => a + q.value, 0) / win.length;
    return { ...p, avg: Math.round(avg * 10) / 10 };
  });
}

export function factFromSession(s: TrainingSession, extra: { distanceM?: number; volumeKg?: number }): SessionFacts {
  const rounds = s.data.kind === 'combat' ? s.data.completedRounds : 0;
  const machineKm = s.data.kind === 'cardio' ? s.data.distanceKm ?? 0 : 0;
  return {
    id: s.id,
    sportId: s.sportId,
    category: s.category ?? getSport(s.sportId).category,
    date: dateOfMillis(s.startedAt),
    startedAt: s.startedAt,
    durationSeconds: s.durationSeconds,
    distanceM: extra.distanceM ?? machineKm * 1000,
    volumeKg: extra.volumeKg ?? 0,
    rounds,
  };
}

export const GOAL_METRIC_LABEL: Record<Goal['metric'], { label: string; unit: string }> = {
  sessions: { label: 'Sesiones', unit: '' },
  distance_km: { label: 'Distancia', unit: 'km' },
  duration_min: { label: 'Tiempo', unit: 'min' },
  volume_kg: { label: 'Volumen', unit: 'kg' },
  rounds: { label: 'Rounds', unit: '' },
};
