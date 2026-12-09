import { listPlanned } from '../db/repos/plan';
import { findInProgress, listSessions, sessionFacts } from '../db/repos/sessions';
import { listGoals } from '../db/repos/body';
import { getSport } from '../domain/sports';
import { goalProgress, sumFacts, weekMatrix, type GoalProgress, type SessionFacts, type Totals } from '../domain/stats';
import { addDays, dateOfMillis, endOfMonth, startOfMonth, startOfWeek, todayISO, weekDays } from '../domain/time';
import type { ISODate, PlannedActivity, TrainingSession } from '../domain/types';
import type { DayStatus } from '../ui/DayStrip';

export interface WeekOverview {
  days: ISODate[];
  planned: PlannedActivity[];
  facts: SessionFacts[];
  totals: Totals;
  plannedCount: number;
  plannedDone: number;
  status: Record<ISODate, { state: DayStatus; tone?: string }>;
  matrix: ReturnType<typeof weekMatrix>;
  goals: GoalProgress[];
  recent: TrainingSession[];
  inProgress: TrainingSession[];
  sessionsByDay: Record<ISODate, TrainingSession[]>;
}

export async function loadWeek(anyDay: ISODate = todayISO()): Promise<WeekOverview> {
  const days = weekDays(anyDay);
  const from = days[0];
  const to = days[6];
  const today = todayISO();
  const [planned, facts, goalsAll, recent, inProgress, weekSessions] = await Promise.all([
    listPlanned(from, to),
    sessionFacts(from, to),
    listGoals(),
    listSessions({ limit: 6 }),
    findInProgress(),
    listSessions({ from, to }),
  ]);

  const monthFacts = goalsAll.some((g) => g.period === 'month') ? await sessionFacts(startOfMonth(anyDay), endOfMonth(anyDay)) : [];
  const goals = goalsAll.map((g) => goalProgress(g, g.period === 'month' ? monthFacts : facts));

  const status: WeekOverview['status'] = {};
  const sessionsByDay: Record<ISODate, TrainingSession[]> = {};
  for (const s of weekSessions) (sessionsByDay[dateOfMillis(s.startedAt)] ??= []).push(s);
  for (const d of days) {
    const done = sessionsByDay[d];
    const p = planned.filter((x) => x.date === d);
    if (done?.length) status[d] = { state: 'done', tone: getSport(done[0].sportId).category };
    else if (p.some((x) => !x.isRest)) {
      const first = p.find((x) => !x.isRest)!;
      status[d] = { state: d < today ? 'missed' : 'planned', tone: getSport(first.sportId).category };
    } else if (p.some((x) => x.isRest)) status[d] = { state: 'rest' };
    else status[d] = { state: 'none' };
  }

  const trainable = planned.filter((p) => !p.isRest);
  return {
    days,
    planned,
    facts,
    totals: sumFacts(facts),
    plannedCount: trainable.length,
    plannedDone: trainable.filter((p) => p.sessionId).length,
    status,
    matrix: weekMatrix(facts, anyDay),
    goals,
    recent,
    inProgress,
    sessionsByDay,
  };
}

export function previousWeek(day: ISODate) {
  return addDays(startOfWeek(day), -7);
}
