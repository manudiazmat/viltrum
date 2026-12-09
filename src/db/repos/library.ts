import type { Exercise, ExerciseCategory, HiitProtocol, RoutineExercise, WorkoutRoutine, CustomActivity } from '../../domain/types';
import { getDb } from '../client';
import { notifyChange } from '../events';
import { bool, int, newId, parseJSON } from '../ids';

const mapExercise = (r: Record<string, unknown>): Exercise => ({
  id: String(r.id),
  name: String(r.name),
  muscleGroup: String(r.muscle_group),
  equipment: String(r.equipment ?? ''),
  mechanics: r.mechanics === 'compound' ? 'compound' : 'isolation',
  bodyweight: bool(r.bodyweight),
  unilateral: bool(r.unilateral),
  assisted: bool(r.assisted),
  timed: bool(r.timed),
  notes: String(r.notes ?? ''),
  custom: bool(r.custom),
  archived: bool(r.archived),
});

export async function listCategories(): Promise<ExerciseCategory[]> {
  const db = await getDb();
  return db.getAllAsync<ExerciseCategory>('SELECT id, name FROM exercise_categories ORDER BY position');
}

export async function listExercises(opts: { includeArchived?: boolean } = {}): Promise<Exercise[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<Record<string, unknown>>(
    `SELECT * FROM exercises ${opts.includeArchived ? '' : 'WHERE archived = 0'} ORDER BY name COLLATE NOCASE`,
  );
  return rows.map(mapExercise);
}

export async function exerciseMap(): Promise<Map<string, Exercise>> {
  const all = await listExercises({ includeArchived: true });
  return new Map(all.map((e) => [e.id, e]));
}

export async function saveExercise(e: Omit<Exercise, 'id'> & { id?: string }): Promise<string> {
  const db = await getDb();
  const id = e.id ?? newId();
  await db.runAsync(
    `INSERT INTO exercises (id, name, muscle_group, equipment, mechanics, bodyweight, unilateral, assisted, timed, notes, custom, archived)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?)
     ON CONFLICT(id) DO UPDATE SET name=excluded.name, muscle_group=excluded.muscle_group, equipment=excluded.equipment,
       mechanics=excluded.mechanics, bodyweight=excluded.bodyweight, unilateral=excluded.unilateral, assisted=excluded.assisted,
       timed=excluded.timed, notes=excluded.notes, archived=excluded.archived`,
    id, e.name.trim(), e.muscleGroup, e.equipment, e.mechanics, int(e.bodyweight), int(e.unilateral), int(e.assisted), int(e.timed), e.notes, int(e.custom), int(e.archived),
  );
  notifyChange('exercises');
  return id;
}

// ── Routines ───────────────────────────────────────────────────────────────

const mapRoutine = (r: Record<string, unknown>): WorkoutRoutine => ({
  id: String(r.id),
  name: String(r.name),
  description: String(r.description ?? ''),
  position: Number(r.position ?? 0),
  archived: bool(r.archived),
  updatedAt: Number(r.updated_at),
});

const mapRoutineEx = (r: Record<string, unknown>): RoutineExercise => ({
  id: String(r.id),
  routineId: String(r.routine_id),
  exerciseId: String(r.exercise_id),
  position: Number(r.position),
  sets: Number(r.sets),
  repMin: Number(r.rep_min),
  repMax: Number(r.rep_max),
  targetRir: Number(r.target_rir),
  restSeconds: Number(r.rest_seconds),
  supersetGroup: (r.superset_group as string | null) ?? null,
  notes: String(r.notes ?? ''),
});

export async function listRoutines(): Promise<(WorkoutRoutine & { exerciseCount: number; setCount: number })[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<Record<string, unknown>>(
    `SELECT r.*, COUNT(re.id) AS exercise_count, COALESCE(SUM(re.sets),0) AS set_count
     FROM workout_routines r LEFT JOIN routine_exercises re ON re.routine_id = r.id
     WHERE r.archived = 0 GROUP BY r.id ORDER BY r.position, r.name`,
  );
  return rows.map((r) => ({ ...mapRoutine(r), exerciseCount: Number(r.exercise_count), setCount: Number(r.set_count) }));
}

export async function getRoutine(id: string): Promise<{ routine: WorkoutRoutine; items: RoutineExercise[] } | null> {
  const db = await getDb();
  const r = await db.getFirstAsync<Record<string, unknown>>('SELECT * FROM workout_routines WHERE id = ?', id);
  if (!r) return null;
  const items = await db.getAllAsync<Record<string, unknown>>('SELECT * FROM routine_exercises WHERE routine_id = ? ORDER BY position', id);
  return { routine: mapRoutine(r), items: items.map(mapRoutineEx) };
}

export async function saveRoutine(routine: Pick<WorkoutRoutine, 'name' | 'description'> & { id?: string }, items: Omit<RoutineExercise, 'id' | 'routineId'>[]): Promise<string> {
  const db = await getDb();
  const id = routine.id ?? newId();
  const now = Date.now();
  await db.withTransactionAsync(async () => {
    const pos = await db.getFirstAsync<{ p: number }>('SELECT COALESCE(MAX(position), -1) + 1 AS p FROM workout_routines');
    await db.runAsync(
      `INSERT INTO workout_routines (id, name, description, position, updated_at) VALUES (?,?,?,?,?)
       ON CONFLICT(id) DO UPDATE SET name=excluded.name, description=excluded.description, updated_at=excluded.updated_at`,
      id, routine.name.trim() || 'Rutina', routine.description, pos?.p ?? 0, now,
    );
    await db.runAsync('DELETE FROM routine_exercises WHERE routine_id = ?', id);
    for (const [i, it] of items.entries()) {
      await db.runAsync(
        'INSERT INTO routine_exercises (id, routine_id, exercise_id, position, sets, rep_min, rep_max, target_rir, rest_seconds, superset_group, notes) VALUES (?,?,?,?,?,?,?,?,?,?,?)',
        newId(), id, it.exerciseId, i, it.sets, it.repMin, it.repMax, it.targetRir, it.restSeconds, it.supersetGroup, it.notes,
      );
    }
  });
  notifyChange('routines');
  return id;
}

export async function duplicateRoutine(id: string): Promise<string | null> {
  const r = await getRoutine(id);
  if (!r) return null;
  return saveRoutine({ name: `${r.routine.name} (copia)`, description: r.routine.description }, r.items);
}

export async function archiveRoutine(id: string) {
  const db = await getDb();
  await db.runAsync('UPDATE workout_routines SET archived = 1, updated_at = ? WHERE id = ?', Date.now(), id);
  notifyChange('routines');
}

// ── HIIT protocols ─────────────────────────────────────────────────────────

export async function listHiit(): Promise<HiitProtocol[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<Record<string, number | string>>('SELECT * FROM hiit_protocols ORDER BY name');
  return rows.map((r) => ({
    id: String(r.id),
    name: String(r.name),
    warmupSeconds: Number(r.warmup_seconds),
    workSeconds: Number(r.work_seconds),
    restSeconds: Number(r.rest_seconds),
    rounds: Number(r.rounds),
    blocks: Number(r.blocks),
    blockRestSeconds: Number(r.block_rest_seconds),
    cooldownSeconds: Number(r.cooldown_seconds),
  }));
}

export async function saveHiit(p: Omit<HiitProtocol, 'id'> & { id?: string }): Promise<string> {
  const db = await getDb();
  const id = p.id ?? newId();
  await db.runAsync(
    `INSERT OR REPLACE INTO hiit_protocols (id, name, warmup_seconds, work_seconds, rest_seconds, rounds, blocks, block_rest_seconds, cooldown_seconds) VALUES (?,?,?,?,?,?,?,?,?)`,
    id, p.name.trim() || 'Protocolo', p.warmupSeconds, p.workSeconds, p.restSeconds, p.rounds, p.blocks, p.blockRestSeconds, p.cooldownSeconds,
  );
  notifyChange('custom');
  return id;
}

export async function deleteHiit(id: string) {
  const db = await getDb();
  await db.runAsync('DELETE FROM hiit_protocols WHERE id = ?', id);
  notifyChange('custom');
}

// ── Custom activities ──────────────────────────────────────────────────────

export async function listCustomActivities(): Promise<CustomActivity[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<Record<string, unknown>>('SELECT * FROM custom_activities WHERE archived = 0 ORDER BY name COLLATE NOCASE');
  return rows.map((r) => ({
    id: String(r.id),
    name: String(r.name),
    category: (r.category as CustomActivity['category']) ?? 'custom',
    icon: String(r.icon ?? 'star'),
    metrics: parseJSON(r.metrics, []),
    defaultDurationMin: (r.default_duration_min as number | null) ?? null,
    archived: bool(r.archived),
  }));
}

export async function getCustomActivity(id: string): Promise<CustomActivity | null> {
  return (await listCustomActivities()).find((a) => a.id === id) ?? null;
}

export async function saveCustomActivity(a: Omit<CustomActivity, 'id' | 'archived'> & { id?: string }): Promise<string> {
  const db = await getDb();
  const id = a.id ?? newId();
  await db.runAsync(
    'INSERT OR REPLACE INTO custom_activities (id, name, category, icon, metrics, default_duration_min, archived) VALUES (?,?,?,?,?,?,0)',
    id, a.name.trim(), a.category, a.icon, JSON.stringify(a.metrics), a.defaultDurationMin,
  );
  notifyChange('custom');
  return id;
}

export async function archiveCustomActivity(id: string) {
  const db = await getDb();
  await db.runAsync('UPDATE custom_activities SET archived = 1 WHERE id = ?', id);
  notifyChange('custom');
}
