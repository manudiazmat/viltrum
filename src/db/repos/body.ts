import type { BodyMeasurement, Goal, ProgressPhoto } from '../../domain/types';
import { getDb } from '../client';
import { notifyChange } from '../events';
import { bool, int, newId } from '../ids';

// ── Body measurements ──────────────────────────────────────────────────────

const mapM = (r: Record<string, unknown>): BodyMeasurement => ({
  id: String(r.id),
  date: String(r.date),
  weightKg: (r.weight_kg as number | null) ?? null,
  waistCm: (r.waist_cm as number | null) ?? null,
  chestCm: (r.chest_cm as number | null) ?? null,
  armCm: (r.arm_cm as number | null) ?? null,
  thighCm: (r.thigh_cm as number | null) ?? null,
  hipCm: (r.hip_cm as number | null) ?? null,
  notes: String(r.notes ?? ''),
});

export async function listMeasurements(): Promise<BodyMeasurement[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<Record<string, unknown>>('SELECT * FROM body_measurements ORDER BY date DESC');
  return rows.map(mapM);
}

export async function saveMeasurement(m: Omit<BodyMeasurement, 'id'> & { id?: string }): Promise<string> {
  const db = await getDb();
  const id = m.id ?? newId();
  await db.runAsync(
    'INSERT OR REPLACE INTO body_measurements (id, date, weight_kg, waist_cm, chest_cm, arm_cm, thigh_cm, hip_cm, notes) VALUES (?,?,?,?,?,?,?,?,?)',
    id, m.date, m.weightKg, m.waistCm, m.chestCm, m.armCm, m.thighCm, m.hipCm, m.notes,
  );
  notifyChange('body');
  return id;
}

export async function deleteMeasurement(id: string) {
  const db = await getDb();
  await db.runAsync('DELETE FROM body_measurements WHERE id = ?', id);
  notifyChange('body');
}

// ── Progress photos (metadata; files live in the app's private documents) ──

export async function listPhotos(): Promise<ProgressPhoto[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<Record<string, unknown>>('SELECT * FROM progress_photos ORDER BY date DESC');
  return rows.map((r) => ({ id: String(r.id), date: String(r.date), uri: String(r.uri), pose: r.pose as ProgressPhoto['pose'], notes: String(r.notes ?? '') }));
}

export async function insertPhoto(p: Omit<ProgressPhoto, 'id'>): Promise<string> {
  const db = await getDb();
  const id = newId();
  await db.runAsync('INSERT INTO progress_photos (id, date, uri, pose, notes) VALUES (?,?,?,?,?)', id, p.date, p.uri, p.pose, p.notes);
  notifyChange('body');
  return id;
}

export async function deletePhotoRow(id: string) {
  const db = await getDb();
  await db.runAsync('DELETE FROM progress_photos WHERE id = ?', id);
  notifyChange('body');
}

// ── Goals ──────────────────────────────────────────────────────────────────

const mapGoal = (r: Record<string, unknown>): Goal => ({
  id: String(r.id),
  period: r.period as Goal['period'],
  metric: r.metric as Goal['metric'],
  scope: (r.scope as string | null) ?? null,
  target: Number(r.target),
  label: String(r.label),
  active: bool(r.active),
  createdAt: Number(r.created_at),
});

export async function listGoals(activeOnly = true): Promise<Goal[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<Record<string, unknown>>(`SELECT * FROM goals ${activeOnly ? 'WHERE active = 1' : ''} ORDER BY period DESC, created_at`);
  return rows.map(mapGoal);
}

export async function saveGoal(g: Omit<Goal, 'id' | 'createdAt'> & { id?: string }): Promise<string> {
  const db = await getDb();
  const id = g.id ?? newId();
  await db.runAsync(
    `INSERT INTO goals (id, period, metric, scope, target, label, active, created_at) VALUES (?,?,?,?,?,?,?,?)
     ON CONFLICT(id) DO UPDATE SET period=excluded.period, metric=excluded.metric, scope=excluded.scope, target=excluded.target, label=excluded.label, active=excluded.active`,
    id, g.period, g.metric, g.scope, g.target, g.label.trim() || 'Objetivo', int(g.active), Date.now(),
  );
  notifyChange('goals');
  return id;
}

export async function deleteGoal(id: string) {
  const db = await getDb();
  await db.runAsync('DELETE FROM goals WHERE id = ?', id);
  notifyChange('goals');
}
