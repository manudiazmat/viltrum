import { getSport } from '../../domain/sports';
import { factFromSession, type SessionFacts } from '../../domain/stats';
import { estimateOneRepMax, sessionVolume } from '../../domain/strength';
import { rangeMillis } from '../../domain/time';
import type {
  Exercise,
  ISODate,
  PersonalRecord,
  SessionData,
  SessionExercise,
  SessionStatus,
  SetKind,
  SportCategory,
  TrainingSession,
  TrainingSet,
} from '../../domain/types';
import { getDb } from '../client';
import { notifyChange } from '../events';
import { bool, int, newId, parseJSON } from '../ids';
import { exerciseMap, getRoutine } from './library';
import { linkPlannedToSession } from './plan';

// ── Mapping ────────────────────────────────────────────────────────────────

const mapSession = (r: Record<string, unknown>): TrainingSession => ({
  id: String(r.id),
  sportId: String(r.sport_id),
  category: r.category as SportCategory,
  title: String(r.title),
  status: r.status as SessionStatus,
  startedAt: Number(r.started_at),
  endedAt: (r.ended_at as number | null) ?? null,
  durationSeconds: Number(r.duration_seconds ?? 0),
  notes: String(r.notes ?? ''),
  rpe: (r.rpe as number | null) ?? null,
  feeling: (r.feeling as number | null) ?? null,
  tags: parseJSON<string[]>(r.tags, []),
  plannedId: (r.planned_id as string | null) ?? null,
  calories: (r.calories as number | null) ?? null,
  data: parseJSON<SessionData>(r.data, { kind: 'custom', activityId: '', values: {} }),
  createdAt: Number(r.created_at),
  updatedAt: Number(r.updated_at),
});

const mapSet = (r: Record<string, unknown>): TrainingSet => ({
  id: String(r.id),
  sessionId: String(r.session_id),
  sessionExerciseId: String(r.session_exercise_id),
  exerciseId: String(r.exercise_id),
  setIndex: Number(r.set_index),
  kind: (r.kind as SetKind) ?? 'working',
  weightKg: (r.weight_kg as number | null) ?? null,
  reps: (r.reps as number | null) ?? null,
  durationSeconds: (r.duration_seconds as number | null) ?? null,
  rir: (r.rir as number | null) ?? null,
  assistKg: (r.assist_kg as number | null) ?? null,
  completed: bool(r.completed),
  completedAt: (r.completed_at as number | null) ?? null,
});

const mapSessionExercise = (r: Record<string, unknown>): SessionExercise => ({
  id: String(r.id),
  sessionId: String(r.session_id),
  exerciseId: String(r.exercise_id),
  position: Number(r.position),
  supersetGroup: (r.superset_group as string | null) ?? null,
  restSeconds: Number(r.rest_seconds),
  repMin: Number(r.rep_min),
  repMax: Number(r.rep_max),
  targetRir: Number(r.target_rir),
  notes: String(r.notes ?? ''),
});

// ── Generic sessions ───────────────────────────────────────────────────────

export interface NewSession {
  sportId: string;
  title: string;
  data: SessionData;
  plannedId?: string | null;
  startedAt?: number;
  status?: SessionStatus;
  durationSeconds?: number;
  endedAt?: number | null;
  notes?: string;
  rpe?: number | null;
  feeling?: number | null;
  calories?: number | null;
  tags?: string[];
}

export async function createSession(s: NewSession): Promise<string> {
  const db = await getDb();
  const id = newId();
  const now = Date.now();
  await db.runAsync(
    `INSERT INTO training_sessions (id, sport_id, category, title, status, started_at, ended_at, duration_seconds, notes, rpe, feeling, tags, planned_id, calories, data, created_at, updated_at)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    id, s.sportId, getSport(s.sportId).category, s.title, s.status ?? 'in_progress', s.startedAt ?? now, s.endedAt ?? null, Math.round(s.durationSeconds ?? 0),
    s.notes ?? '', s.rpe ?? null, s.feeling ?? null, JSON.stringify(s.tags ?? []), s.plannedId ?? null, s.calories ?? null, JSON.stringify(s.data), now, now,
  );
  if (s.status === 'completed' && s.plannedId) await linkPlannedToSession(s.plannedId, id);
  notifyChange('sessions');
  return id;
}

export async function getSession(id: string): Promise<TrainingSession | null> {
  const db = await getDb();
  const r = await db.getFirstAsync<Record<string, unknown>>('SELECT * FROM training_sessions WHERE id = ?', id);
  return r ? mapSession(r) : null;
}

export async function updateSession(id: string, patch: Partial<Omit<TrainingSession, 'id' | 'createdAt'>>) {
  const cur = await getSession(id);
  if (!cur) return;
  const n = { ...cur, ...patch };
  const db = await getDb();
  await db.runAsync(
    `UPDATE training_sessions SET sport_id=?, category=?, title=?, status=?, started_at=?, ended_at=?, duration_seconds=?, notes=?, rpe=?, feeling=?,
     tags=?, planned_id=?, calories=?, data=?, updated_at=? WHERE id = ?`,
    n.sportId, getSport(n.sportId).category, n.title, n.status, n.startedAt, n.endedAt, Math.round(n.durationSeconds), n.notes, n.rpe, n.feeling,
    JSON.stringify(n.tags), n.plannedId, n.calories, JSON.stringify(n.data), Date.now(), id,
  );
  notifyChange('sessions');
}

/** Marks a session as completed, links its plan entry and records PRs. Returns new records. */
export async function completeSession(id: string, patch: Partial<TrainingSession> = {}): Promise<PersonalRecord[]> {
  const cur = await getSession(id);
  if (!cur) return [];
  const endedAt = patch.endedAt ?? cur.endedAt ?? Date.now();
  await updateSession(id, { ...patch, endedAt, status: 'completed' });
  if (cur.plannedId) await linkPlannedToSession(cur.plannedId, id);
  const prs = cur.category === 'strength' ? await detectStrengthRecords(id) : [];
  notifyChange('records');
  return prs;
}

export async function discardSession(id: string) {
  const db = await getDb();
  await db.runAsync('DELETE FROM training_sessions WHERE id = ?', id);
  await db.runAsync('UPDATE planned_activities SET session_id = NULL WHERE session_id = ?', id);
  await db.runAsync('DELETE FROM personal_records WHERE session_id = ?', id);
  notifyChange('sessions');
  notifyChange('plan');
}

export const deleteSession = discardSession;

export async function findInProgress(): Promise<TrainingSession[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<Record<string, unknown>>("SELECT * FROM training_sessions WHERE status IN ('in_progress','paused') ORDER BY started_at DESC");
  return rows.map(mapSession);
}

export interface SessionQuery {
  from?: ISODate;
  to?: ISODate;
  sportId?: string | null;
  category?: SportCategory | null;
  search?: string;
  limit?: number;
}

export async function listSessions(q: SessionQuery = {}): Promise<TrainingSession[]> {
  const db = await getDb();
  const where: string[] = ["status = 'completed'"];
  const params: (string | number)[] = [];
  if (q.from && q.to) {
    const [a, b] = rangeMillis(q.from, q.to);
    where.push('started_at BETWEEN ? AND ?');
    params.push(a, b);
  }
  if (q.sportId) {
    where.push('sport_id = ?');
    params.push(q.sportId);
  }
  if (q.category) {
    where.push('category = ?');
    params.push(q.category);
  }
  if (q.search?.trim()) {
    where.push('(title LIKE ? OR notes LIKE ? OR tags LIKE ?)');
    const like = `%${q.search.trim()}%`;
    params.push(like, like, like);
  }
  const rows = await db.getAllAsync<Record<string, unknown>>(
    `SELECT * FROM training_sessions WHERE ${where.join(' AND ')} ORDER BY started_at DESC ${q.limit ? `LIMIT ${Math.floor(q.limit)}` : ''}`,
    ...params,
  );
  return rows.map(mapSession);
}

// ── Bodyweight for volume ──────────────────────────────────────────────────

export async function currentBodyweight(): Promise<number | null> {
  const db = await getDb();
  const m = await db.getFirstAsync<{ w: number }>('SELECT weight_kg AS w FROM body_measurements WHERE weight_kg IS NOT NULL ORDER BY date DESC LIMIT 1');
  if (m?.w) return m.w;
  const p = await db.getFirstAsync<{ w: number | null }>('SELECT start_weight_kg AS w FROM user_profile WHERE id = 1');
  return p?.w ?? null;
}

// ── Facts for stats ────────────────────────────────────────────────────────

export async function sessionFacts(from: ISODate, to: ISODate): Promise<SessionFacts[]> {
  const db = await getDb();
  const sessions = await listSessions({ from, to });
  if (sessions.length === 0) return [];
  const ids = sessions.map((s) => s.id);
  const ph = ids.map(() => '?').join(',');
  const gps = await db.getAllAsync<{ session_id: string; distance_m: number }>(`SELECT session_id, distance_m FROM gps_activities WHERE session_id IN (${ph})`, ...ids);
  const gpsMap = new Map(gps.map((g) => [g.session_id, g.distance_m]));
  const strengthIds = sessions.filter((s) => s.category === 'strength').map((s) => s.id);
  const volumes = new Map<string, number>();
  if (strengthIds.length) {
    const ex = await exerciseMap();
    const bw = await currentBodyweight();
    const sph = strengthIds.map(() => '?').join(',');
    const sets = (await db.getAllAsync<Record<string, unknown>>(`SELECT * FROM training_sets WHERE session_id IN (${sph})`, ...strengthIds)).map(mapSet);
    for (const id of strengthIds) volumes.set(id, sessionVolume(sets.filter((s) => s.sessionId === id), ex, bw));
  }
  return sessions.map((s) => factFromSession(s, { distanceM: gpsMap.get(s.id), volumeKg: volumes.get(s.id) }));
}

// ── Strength ───────────────────────────────────────────────────────────────

export interface StrengthExerciseBlock {
  sessionExercise: SessionExercise;
  exercise: Exercise;
  sets: TrainingSet[];
  previous: TrainingSet[]; // last completed session's sets for this exercise
}

export async function lastPerformance(exerciseId: string, excludeSessionId?: string): Promise<TrainingSet[]> {
  const db = await getDb();
  const last = await db.getFirstAsync<{ session_id: string }>(
    `SELECT ts.session_id FROM training_sets ts JOIN training_sessions s ON s.id = ts.session_id
     WHERE ts.exercise_id = ? AND ts.completed = 1 AND s.status = 'completed' AND ts.session_id != ?
     ORDER BY s.started_at DESC LIMIT 1`,
    exerciseId, excludeSessionId ?? '',
  );
  if (!last) return [];
  const rows = await db.getAllAsync<Record<string, unknown>>(
    'SELECT * FROM training_sets WHERE session_id = ? AND exercise_id = ? AND completed = 1 ORDER BY set_index',
    last.session_id, exerciseId,
  );
  return rows.map(mapSet);
}

export async function startStrengthSession(opts: { routineId: string | null; plannedId?: string | null; title?: string }): Promise<string> {
  const routine = opts.routineId ? await getRoutine(opts.routineId) : null;
  const title = opts.title ?? routine?.routine.name ?? 'Entrenamiento libre';
  const id = await createSession({
    sportId: 'strength',
    title,
    plannedId: opts.plannedId ?? null,
    data: { kind: 'strength', routineId: opts.routineId, routineName: routine?.routine.name ?? '', currentExerciseIndex: 0 },
  });
  if (routine) {
    for (const item of routine.items) {
      await addExerciseToSession(id, item.exerciseId, {
        sets: item.sets,
        repMin: item.repMin,
        repMax: item.repMax,
        targetRir: item.targetRir,
        restSeconds: item.restSeconds,
        supersetGroup: item.supersetGroup,
        notes: item.notes,
      });
    }
  }
  return id;
}

export async function addExerciseToSession(
  sessionId: string,
  exerciseId: string,
  plan: { sets: number; repMin: number; repMax: number; targetRir: number; restSeconds: number; supersetGroup?: string | null; notes?: string },
): Promise<string> {
  const db = await getDb();
  const seId = newId();
  const prev = await lastPerformance(exerciseId, sessionId);
  const prevWorking = prev.filter((s) => s.kind === 'working');
  await db.withTransactionAsync(async () => {
    const pos = await db.getFirstAsync<{ p: number }>('SELECT COALESCE(MAX(position), -1) + 1 AS p FROM session_exercises WHERE session_id = ?', sessionId);
    await db.runAsync(
      'INSERT INTO session_exercises (id, session_id, exercise_id, position, superset_group, rest_seconds, rep_min, rep_max, target_rir, notes) VALUES (?,?,?,?,?,?,?,?,?,?)',
      seId, sessionId, exerciseId, pos?.p ?? 0, plan.supersetGroup ?? null, plan.restSeconds, plan.repMin, plan.repMax, plan.targetRir, plan.notes ?? '',
    );
    for (let i = 0; i < plan.sets; i++) {
      const p = prevWorking[i] ?? prevWorking[prevWorking.length - 1];
      await db.runAsync(
        'INSERT INTO training_sets (id, session_id, session_exercise_id, exercise_id, set_index, kind, weight_kg, reps, duration_seconds, rir, assist_kg, completed) VALUES (?,?,?,?,?,?,?,?,?,?,?,0)',
        newId(), sessionId, seId, exerciseId, i, 'working', p?.weightKg ?? null, null, null, null, p?.assistKg ?? null,
      );
    }
  });
  notifyChange('sessions');
  return seId;
}

export async function removeSessionExercise(sessionExerciseId: string) {
  const db = await getDb();
  await db.runAsync('DELETE FROM session_exercises WHERE id = ?', sessionExerciseId);
  notifyChange('sessions');
}

export async function updateSessionExercise(id: string, patch: Partial<Pick<SessionExercise, 'restSeconds' | 'notes' | 'supersetGroup'>>) {
  const db = await getDb();
  const cur = await db.getFirstAsync<Record<string, unknown>>('SELECT * FROM session_exercises WHERE id = ?', id);
  if (!cur) return;
  const se = { ...mapSessionExercise(cur), ...patch };
  await db.runAsync('UPDATE session_exercises SET rest_seconds = ?, notes = ?, superset_group = ? WHERE id = ?', se.restSeconds, se.notes, se.supersetGroup, id);
  notifyChange('sessions');
}

export async function getStrengthBlocks(sessionId: string): Promise<StrengthExerciseBlock[]> {
  const db = await getDb();
  const ses = (await db.getAllAsync<Record<string, unknown>>('SELECT * FROM session_exercises WHERE session_id = ? ORDER BY position', sessionId)).map(mapSessionExercise);
  const sets = (await db.getAllAsync<Record<string, unknown>>('SELECT * FROM training_sets WHERE session_id = ? ORDER BY set_index', sessionId)).map(mapSet);
  const exMap = await exerciseMap();
  const blocks: StrengthExerciseBlock[] = [];
  for (const se of ses) {
    const exercise = exMap.get(se.exerciseId);
    if (!exercise) continue;
    blocks.push({
      sessionExercise: se,
      exercise,
      sets: sets.filter((s) => s.sessionExerciseId === se.id).sort((a, b) => a.setIndex - b.setIndex),
      previous: await lastPerformance(se.exerciseId, sessionId),
    });
  }
  return blocks;
}

export async function addSet(sessionExerciseId: string, kind: SetKind = 'working'): Promise<string> {
  const db = await getDb();
  const se = await db.getFirstAsync<Record<string, unknown>>('SELECT * FROM session_exercises WHERE id = ?', sessionExerciseId);
  if (!se) throw new Error('Ejercicio no encontrado');
  const last = await db.getFirstAsync<Record<string, unknown>>('SELECT * FROM training_sets WHERE session_exercise_id = ? ORDER BY set_index DESC LIMIT 1', sessionExerciseId);
  const id = newId();
  const idx = last ? Number(last.set_index) + 1 : 0;
  const weight = last?.weight_kg ?? null;
  const dropWeight = kind === 'drop' && typeof weight === 'number' ? Math.round(weight * 0.8 * 2) / 2 : weight;
  await db.runAsync(
    'INSERT INTO training_sets (id, session_id, session_exercise_id, exercise_id, set_index, kind, weight_kg, reps, rir, assist_kg, completed) VALUES (?,?,?,?,?,?,?,?,?,?,0)',
    id, String(se.session_id), sessionExerciseId, String(se.exercise_id), idx, kind, dropWeight as number | null, null, null, (last?.assist_kg as number | null) ?? null,
  );
  notifyChange('sessions');
  return id;
}

export async function updateSet(id: string, patch: Partial<Pick<TrainingSet, 'kind' | 'weightKg' | 'reps' | 'durationSeconds' | 'rir' | 'assistKg' | 'completed'>>) {
  const db = await getDb();
  const cur = await db.getFirstAsync<Record<string, unknown>>('SELECT * FROM training_sets WHERE id = ?', id);
  if (!cur) return;
  const s = { ...mapSet(cur), ...patch };
  const completedAt = patch.completed === true && !s.completedAt ? Date.now() : patch.completed === false ? null : s.completedAt;
  await db.runAsync(
    'UPDATE training_sets SET kind=?, weight_kg=?, reps=?, duration_seconds=?, rir=?, assist_kg=?, completed=?, completed_at=? WHERE id = ?',
    s.kind, s.weightKg, s.reps, s.durationSeconds, s.rir, s.assistKg, int(s.completed), completedAt, id,
  );
  await db.runAsync('UPDATE training_sessions SET updated_at = ? WHERE id = ?', Date.now(), s.sessionId);
  notifyChange('sessions');
}

export async function deleteSet(id: string) {
  const db = await getDb();
  await db.runAsync('DELETE FROM training_sets WHERE id = ?', id);
  notifyChange('sessions');
}

export async function strengthSummary(sessionId: string) {
  const blocks = await getStrengthBlocks(sessionId);
  const bw = await currentBodyweight();
  const exMap = new Map(blocks.map((b) => [b.exercise.id, b.exercise]));
  const all = blocks.flatMap((b) => b.sets);
  const done = all.filter((s) => s.completed);
  const volume = sessionVolume(all, exMap, bw);
  const prevVolume = sessionVolume(blocks.flatMap((b) => b.previous), exMap, bw);
  return {
    blocks,
    exercises: blocks.filter((b) => b.sets.some((s) => s.completed)).length,
    sets: done.filter((s) => s.kind !== 'warmup').length,
    warmups: done.filter((s) => s.kind === 'warmup').length,
    reps: done.reduce((a, s) => a + (s.reps ?? 0), 0),
    volume,
    prevVolume,
  };
}

// ── Personal records ───────────────────────────────────────────────────────

async function bestRecord(key: string, kind: PersonalRecord['kind']): Promise<number | null> {
  const db = await getDb();
  const r = await db.getFirstAsync<{ v: number | null }>('SELECT MAX(value) v FROM personal_records WHERE key = ? AND kind = ?', key, kind);
  return r?.v ?? null;
}

async function insertRecord(rec: Omit<PersonalRecord, 'id'>, baseline = false) {
  const db = await getDb();
  await db.runAsync(
    'INSERT INTO personal_records (id, key, kind, value, label, session_id, achieved_at, is_baseline) VALUES (?,?,?,?,?,?,?,?)',
    newId(), rec.key, rec.kind, rec.value, rec.label, rec.sessionId, rec.achievedAt, baseline ? 1 : 0,
  );
}

async function detectStrengthRecords(sessionId: string): Promise<PersonalRecord[]> {
  const blocks = await getStrengthBlocks(sessionId);
  const session = await getSession(sessionId);
  const found: PersonalRecord[] = [];
  for (const b of blocks) {
    const working = b.sets.filter((s) => s.completed && s.kind !== 'warmup' && (s.reps ?? 0) > 0);
    if (working.length === 0 || b.exercise.timed) continue;
    const candidates: { kind: PersonalRecord['kind']; value: number; label: string }[] = [];
    if (!b.exercise.bodyweight && !b.exercise.assisted) {
      const maxW = Math.max(...working.map((s) => s.weightKg ?? 0));
      if (maxW > 0) candidates.push({ kind: 'max_weight', value: maxW, label: `${b.exercise.name}: carga máxima` });
      const e1 = Math.max(...working.map((s) => estimateOneRepMax(s.weightKg ?? 0, s.reps ?? 0) ?? 0));
      if (e1 > 0) candidates.push({ kind: 'e1rm', value: e1, label: `${b.exercise.name}: 1RM estimado` });
    } else {
      const maxR = Math.max(...working.map((s) => s.reps ?? 0));
      candidates.push({ kind: 'max_reps', value: maxR, label: `${b.exercise.name}: repeticiones máximas` });
    }
    for (const c of candidates) {
      const best = await bestRecord(b.exercise.id, c.kind);
      if (best === null || c.value > best) {
        const rec = { key: b.exercise.id, kind: c.kind, value: c.value, label: c.label, sessionId, achievedAt: session?.endedAt ?? Date.now() };
        await insertRecord(rec, best === null); // the very first log is a baseline, not a record
        if (best !== null) found.push({ ...rec, id: '' });
      }
    }
  }
  return found;
}

export async function recordGpsRecords(sessionId: string, sportId: string, efforts: { key: string; label: string; seconds: number }[], distanceM: number): Promise<PersonalRecord[]> {
  const found: PersonalRecord[] = [];
  const now = Date.now();
  for (const e of efforts) {
    const db = await getDb();
    const prev = await db.getFirstAsync<{ v: number | null }>('SELECT MIN(value) v FROM personal_records WHERE key = ? AND kind = ?', `${sportId}:${e.key}`, 'fastest_distance');
    if (prev?.v === null || prev?.v === undefined || e.seconds < prev.v) {
      const rec = { key: `${sportId}:${e.key}`, kind: 'fastest_distance' as const, value: e.seconds, label: e.label, sessionId, achievedAt: now };
      const first = prev?.v === null || prev?.v === undefined;
      await insertRecord(rec, first);
      if (prev?.v !== null && prev?.v !== undefined) found.push({ ...rec, id: '' });
    }
  }
  const longest = await bestRecord(`${sportId}:distance`, 'longest_distance');
  if (distanceM > 0 && (longest === null || distanceM > longest)) {
    const rec = { key: `${sportId}:distance`, kind: 'longest_distance' as const, value: Math.round(distanceM), label: `${getSport(sportId).name}: distancia más larga`, sessionId, achievedAt: now };
    await insertRecord(rec, longest === null);
    if (longest !== null) found.push({ ...rec, id: '' });
  }
  notifyChange('records');
  return found;
}

export async function listRecords(): Promise<PersonalRecord[]> {
  const db = await getDb();
  // Latest best per key/kind
  const rows = await db.getAllAsync<Record<string, unknown>>(
    `SELECT pr.* FROM personal_records pr
     JOIN (SELECT key, kind, MAX(achieved_at) at FROM personal_records GROUP BY key, kind) last
       ON last.key = pr.key AND last.kind = pr.kind AND last.at = pr.achieved_at
     ORDER BY pr.achieved_at DESC`,
  );
  return rows.map((r) => ({
    id: String(r.id),
    key: String(r.key),
    kind: r.kind as PersonalRecord['kind'],
    value: Number(r.value),
    label: String(r.label),
    sessionId: String(r.session_id),
    achievedAt: Number(r.achieved_at),
  }));
}

export async function recordsForSession(sessionId: string): Promise<PersonalRecord[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<Record<string, unknown>>('SELECT * FROM personal_records WHERE session_id = ? AND is_baseline = 0', sessionId);
  return rows.map((r) => ({ id: String(r.id), key: String(r.key), kind: r.kind as PersonalRecord['kind'], value: Number(r.value), label: String(r.label), sessionId, achievedAt: Number(r.achieved_at) }));
}

/** History of an exercise: per session, the top working set and the volume. */
export async function exerciseHistory(exerciseId: string, limit = 30) {
  const db = await getDb();
  const rows = await db.getAllAsync<{ session_id: string; started_at: number; weight_kg: number | null; reps: number | null; kind: string }>(
    `SELECT ts.session_id, s.started_at, ts.weight_kg, ts.reps, ts.kind FROM training_sets ts JOIN training_sessions s ON s.id = ts.session_id
     WHERE ts.exercise_id = ? AND ts.completed = 1 AND s.status = 'completed' ORDER BY s.started_at`,
    exerciseId,
  );
  const bySession = new Map<string, { startedAt: number; topKg: number; topReps: number; volume: number; e1rm: number }>();
  for (const r of rows) {
    if (r.kind === 'warmup') continue;
    const cur = bySession.get(r.session_id) ?? { startedAt: r.started_at, topKg: 0, topReps: 0, volume: 0, e1rm: 0 };
    const w = r.weight_kg ?? 0;
    const reps = r.reps ?? 0;
    if (w > cur.topKg || (w === cur.topKg && reps > cur.topReps)) {
      cur.topKg = w;
      cur.topReps = reps;
    }
    cur.volume += w * reps;
    cur.e1rm = Math.max(cur.e1rm, estimateOneRepMax(w, reps) ?? 0);
    bySession.set(r.session_id, cur);
  }
  return [...bySession.entries()].map(([sessionId, v]) => ({ sessionId, ...v })).slice(-limit);
}

/** Weekly strength volume per muscle group in a date range. */
export async function volumeByMuscle(from: ISODate, to: ISODate): Promise<{ group: string; volume: number; sets: number }[]> {
  const db = await getDb();
  const [a, b] = rangeMillis(from, to);
  const rows = await db.getAllAsync<{ group_name: string; volume: number; sets: number }>(
    `SELECT c.name AS group_name, SUM(COALESCE(ts.weight_kg,0) * COALESCE(ts.reps,0)) AS volume, COUNT(*) AS sets
     FROM training_sets ts JOIN training_sessions s ON s.id = ts.session_id
     JOIN exercises e ON e.id = ts.exercise_id JOIN exercise_categories c ON c.id = e.muscle_group
     WHERE ts.completed = 1 AND ts.kind != 'warmup' AND s.status = 'completed' AND s.started_at BETWEEN ? AND ?
     GROUP BY c.id ORDER BY sets DESC`,
    a, b,
  );
  return rows.map((r) => ({ group: r.group_name, volume: Math.round(r.volume), sets: r.sets }));
}
