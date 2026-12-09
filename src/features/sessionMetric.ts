import { getDb } from '../db/client';
import { exerciseMap } from '../db/repos/library';
import { currentBodyweight } from '../db/repos/sessions';
import { bool } from '../db/ids';
import { fmtDurationWords, fmtKm, fmtNumber, fmtPace, fmtVolume } from '../domain/format';
import { getSport } from '../domain/sports';
import { sessionVolume } from '../domain/strength';
import type { TrainingSession, TrainingSet } from '../domain/types';

export interface SessionMetric {
  primary: string; // the discipline's own headline number
  secondary: string;
}

/** Each discipline keeps its own headline: kg moved, km, rounds, minutes. */
export async function metricsFor(sessions: TrainingSession[]): Promise<Record<string, SessionMetric>> {
  const out: Record<string, SessionMetric> = {};
  if (!sessions.length) return out;
  const db = await getDb();
  const ids = sessions.map((s) => s.id);
  const ph = ids.map(() => '?').join(',');
  const gps = await db.getAllAsync<{ session_id: string; distance_m: number; avg_pace: number | null; avg_speed_kmh: number | null }>(
    `SELECT session_id, distance_m, avg_pace, avg_speed_kmh FROM gps_activities WHERE session_id IN (${ph})`,
    ...ids,
  );
  const gpsMap = new Map(gps.map((g) => [g.session_id, g]));
  const strength = sessions.filter((s) => s.category === 'strength');
  let setRows: TrainingSet[] = [];
  if (strength.length) {
    const sph = strength.map(() => '?').join(',');
    const rows = await db.getAllAsync<Record<string, unknown>>(`SELECT * FROM training_sets WHERE session_id IN (${sph})`, ...strength.map((s) => s.id));
    setRows = rows.map((r) => ({
      id: String(r.id),
      sessionId: String(r.session_id),
      sessionExerciseId: String(r.session_exercise_id),
      exerciseId: String(r.exercise_id),
      setIndex: Number(r.set_index),
      kind: r.kind as TrainingSet['kind'],
      weightKg: (r.weight_kg as number | null) ?? null,
      reps: (r.reps as number | null) ?? null,
      durationSeconds: (r.duration_seconds as number | null) ?? null,
      rir: (r.rir as number | null) ?? null,
      assistKg: (r.assist_kg as number | null) ?? null,
      completed: bool(r.completed),
      completedAt: (r.completed_at as number | null) ?? null,
    }));
  }
  const ex = strength.length ? await exerciseMap() : new Map();
  const bw = strength.length ? await currentBodyweight() : null;

  for (const s of sessions) {
    const dur = fmtDurationWords(s.durationSeconds);
    const g = gpsMap.get(s.id);
    if (s.category === 'strength') {
      const sets = setRows.filter((r) => r.sessionId === s.id);
      const done = sets.filter((r) => r.completed && r.kind !== 'warmup').length;
      out[s.id] = { primary: fmtVolume(sessionVolume(sets, ex, bw)), secondary: `${done} series · ${dur}` };
    } else if (g) {
      const speed = getSport(s.sportId).speedMetric === 'speed';
      out[s.id] = { primary: `${fmtKm(g.distance_m)} km`, secondary: `${speed ? `${fmtNumber(g.avg_speed_kmh, 1)} km/h` : `${fmtPace(g.avg_pace)} /km`} · ${dur}` };
    } else if (s.data.kind === 'combat') {
      out[s.id] = { primary: `${s.data.completedRounds} rounds`, secondary: dur };
    } else if (s.data.kind === 'cardio' && s.data.distanceKm) {
      out[s.id] = { primary: `${fmtNumber(s.data.distanceKm, 2)} km`, secondary: dur };
    } else {
      out[s.id] = { primary: dur, secondary: s.rpe ? `Esfuerzo ${s.rpe}/10` : '' };
    }
  }
  return out;
}
