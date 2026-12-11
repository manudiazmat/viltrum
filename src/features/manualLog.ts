import { saveGpsSummary } from '../db/repos/gps';
import { completeSession, createSession, currentBodyweight } from '../db/repos/sessions';
import { estimateCalories } from '../domain/gps';
import { getSport } from '../domain/sports';
import { fromISODate } from '../domain/time';
import type { ISODate, SessionData } from '../domain/types';

export interface ManualLogInput {
  sportId: string;
  title?: string;
  date: ISODate;
  time?: string | null; // HH:MM, noon when missing
  minutes: number;
  distanceKm?: number | null;
  rounds?: number | null;
  elevationM?: number | null;
  notes?: string;
  rpe?: number | null;
  plannedId?: string | null;
}

/**
 * Records an activity done without live tracking (a run with a watch, a class…).
 * Used by the «Registrar actividad» screen and by the AI coach.
 */
export async function logManualSession(input: ManualLogInput): Promise<string> {
  const sport = getSport(input.sportId);
  const m = input.minutes;
  const start = fromISODate(input.date);
  const [hh, mm] = (input.time?.trim() || '12:00').split(':').map(Number);
  start.setHours(hh, mm, 0, 0);
  const startedAt = start.valueOf();
  const durationSeconds = Math.round(m * 60);
  const km = input.distanceKm ?? null;
  const rounds = input.rounds ?? 0;
  let data: SessionData;
  if (sport.category === 'strength') data = { kind: 'strength', routineId: null, routineName: '', currentExerciseIndex: 0 };
  else if (sport.category === 'combat') data = { kind: 'combat', sessionType: 'bag', rounds, roundSeconds: 180, restSeconds: 60, completedRounds: rounds, technique: '' };
  else if (sport.gps) data = { kind: 'gps', runType: 'manual', targetDistanceKm: null, targetTimeMin: null };
  else if (sport.category === 'cardio') data = { kind: 'cardio', machine: sport.name, distanceKm: km, avgSpeedKmh: km ? Math.round((km / (m / 60)) * 10) / 10 : null, inclinePct: null, resistance: null, avgHr: null, intervals: [], hiitProtocolId: null };
  else if (sport.category === 'recovery') data = { kind: 'recovery', exercises: [], areas: [], intensity: 2 };
  else data = { kind: 'custom', activityId: input.sportId.replace('custom:', ''), values: {} };

  const weight = await currentBodyweight();
  const calories = estimateCalories({
    met: sport.met,
    weightKg: weight,
    movingSeconds: durationSeconds,
    distanceM: sport.gps && km ? km * 1000 : undefined,
    kcalPerKgKm: sport.gps && sport.speedMetric === 'pace' ? (input.sportId === 'run' ? 1 : 0.65) : undefined,
  });
  const id = await createSession({
    sportId: input.sportId,
    title: input.title?.trim() || sport.name,
    data,
    plannedId: input.plannedId || null,
    startedAt,
    endedAt: startedAt + durationSeconds * 1000,
    durationSeconds,
    notes: input.notes ?? '',
    rpe: input.rpe ?? null,
    calories,
    status: 'in_progress',
  });
  if (sport.gps && km) {
    await saveGpsSummary(
      { sessionId: id, distanceM: km * 1000, movingSeconds: durationSeconds, elapsedSeconds: durationSeconds, avgPaceSecPerKm: durationSeconds / km, bestPaceSecPerKm: null, avgSpeedKmh: km / (m / 60), maxSpeedKmh: null, elevationGainM: input.elevationM ?? 0, elevationLossM: 0, routeId: null, pointCount: 0 },
      [],
    );
  }
  await completeSession(id, { endedAt: startedAt + durationSeconds * 1000 });
  return id;
}
