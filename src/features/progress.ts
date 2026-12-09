import { listMeasurements } from '../db/repos/body';
import { gpsHistory } from '../db/repos/gps';
import { listGoals } from '../db/repos/body';
import { listRecords, sessionFacts, volumeByMuscle } from '../db/repos/sessions';
import { getSport } from '../domain/sports';
import { goalProgress, sumFacts, type SessionFacts } from '../domain/stats';
import { addDays, addMonths, endOfMonth, MONTH_SHORT, fromISODate, startOfMonth, startOfWeek, todayISO } from '../domain/time';

export interface Bucket {
  label: string;
  from: string;
  to: string;
}

export function lastWeeks(n: number, today = todayISO()): Bucket[] {
  const start = startOfWeek(today);
  return Array.from({ length: n }, (_, i) => {
    const from = addDays(start, -7 * (n - 1 - i));
    return { from, to: addDays(from, 6), label: `${fromISODate(from).getDate()}/${fromISODate(from).getMonth() + 1}` };
  });
}

export function lastMonths(n: number, today = todayISO()): Bucket[] {
  return Array.from({ length: n }, (_, i) => {
    const from = addMonths(startOfMonth(today), -(n - 1 - i));
    return { from, to: endOfMonth(from), label: MONTH_SHORT[fromISODate(from).getMonth()] };
  });
}

export const inBucket = (f: SessionFacts, b: Bucket) => f.date >= b.from && f.date <= b.to;

export async function loadProgress() {
  const today = todayISO();
  const months = lastMonths(6, today);
  const weeks = lastWeeks(8, today);
  const facts = await sessionFacts(months[0].from < weeks[0].from ? months[0].from : weeks[0].from, today);
  const allFacts = await sessionFacts('2000-01-01', today);
  const [records, runs, outdoor, muscles, body, goals] = await Promise.all([
    listRecords(),
    gpsHistory(['run'], 120),
    gpsHistory(['walk', 'hike', 'cycling', 'outdoor-route', 'excursion'], 120),
    volumeByMuscle(addDays(startOfWeek(today), -21), today),
    listMeasurements(),
    listGoals(),
  ]);

  // Weekly goals met in each of the last 8 weeks (history of compliance).
  const goalWeeks = weeks.map((w) => {
    const wf = facts.filter((f) => inBucket(f, w));
    const weekly = goals.filter((g) => g.period === 'week');
    return { label: w.label, met: weekly.filter((g) => goalProgress(g, wf).met).length, total: weekly.length };
  });

  const byCat = (cat: string) => facts.filter((f) => f.category === cat);
  const perSport = new Map<string, { sessions: number; seconds: number; meters: number }>();
  for (const f of allFacts) {
    if (!['cardio', 'outdoor'].includes(f.category)) continue;
    const cur = perSport.get(f.sportId) ?? { sessions: 0, seconds: 0, meters: 0 };
    cur.sessions++;
    cur.seconds += f.durationSeconds;
    cur.meters += f.distanceM;
    perSport.set(f.sportId, cur);
  }

  return {
    today,
    weeks,
    months,
    facts,
    allTotals: sumFacts(allFacts),
    monthTotals: sumFacts(facts.filter((f) => inBucket(f, months[months.length - 1]))),
    weeklyFrequency: weeks.map((w) => facts.filter((f) => inBucket(f, w)).length),
    monthlyMinutes: months.map((m) => Math.round(facts.filter((f) => inBucket(f, m)).reduce((a, f) => a + f.durationSeconds, 0) / 60)),
    goalWeeks,
    strength: {
      weeklyVolume: weeks.map((w) => byCat('strength').filter((f) => inBucket(f, w)).reduce((a, f) => a + f.volumeKg, 0)),
      weeklySessions: weeks.map((w) => byCat('strength').filter((f) => inBucket(f, w)).length),
      muscles,
      records: records.filter((r) => ['max_weight', 'e1rm', 'max_reps'].includes(r.kind)),
    },
    run: {
      weeklyKm: weeks.map((w) => byCat('run').filter((f) => inBucket(f, w)).reduce((a, f) => a + f.distanceM, 0) / 1000),
      monthlyKm: months.map((m) => byCat('run').filter((f) => inBucket(f, m)).reduce((a, f) => a + f.distanceM, 0) / 1000),
      runs,
      totalSeconds: allFacts.filter((f) => f.category === 'run').reduce((a, f) => a + f.durationSeconds, 0),
      totalKm: allFacts.filter((f) => f.category === 'run').reduce((a, f) => a + f.distanceM, 0) / 1000,
      totalElevation: runs.reduce((a, r) => a + r.elevationGainM, 0),
      records: records.filter((r) => r.key.startsWith('run:')),
    },
    combat: {
      facts: allFacts.filter((f) => f.category === 'combat'),
      weeklyRounds: weeks.map((w) => byCat('combat').filter((f) => inBucket(f, w)).reduce((a, f) => a + f.rounds, 0)),
      weeklySessions: weeks.map((w) => byCat('combat').filter((f) => inBucket(f, w)).length),
    },
    other: [...perSport.entries()].map(([sportId, v]) => ({ sportId, name: getSport(sportId).name, ...v })).sort((a, b) => b.sessions - a.sessions),
    outdoor,
    body,
  };
}
