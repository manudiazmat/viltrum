import { DEFAULT_SETTINGS } from '../../domain/defaults';
import type { AppSettings, UserProfile } from '../../domain/types';
import { getDb } from '../client';
import { bool, int, parseJSON } from '../ids';
import { notifyChange } from '../events';

// ── Profile ────────────────────────────────────────────────────────────────

export async function getProfile(): Promise<UserProfile> {
  const db = await getDb();
  const r = await db.getFirstAsync<Record<string, unknown>>('SELECT * FROM user_profile WHERE id = 1');
  return {
    name: String(r?.name ?? ''),
    heightCm: Number(r?.height_cm ?? 175),
    startWeightKg: (r?.start_weight_kg as number | null) ?? null,
    birthDate: (r?.birth_date as string | null) ?? null,
    sex: ((r?.sex as UserProfile['sex']) ?? 'unspecified'),
    trainingPreferences: String(r?.training_preferences ?? ''),
    onboarded: bool(r?.onboarded),
    createdAt: Number(r?.created_at ?? Date.now()),
  };
}

export async function saveProfile(p: Partial<UserProfile>) {
  const db = await getDb();
  const cur = await getProfile();
  const n = { ...cur, ...p };
  await db.runAsync(
    'UPDATE user_profile SET name=?, height_cm=?, start_weight_kg=?, birth_date=?, sex=?, training_preferences=?, onboarded=? WHERE id = 1',
    n.name, n.heightCm, n.startWeightKg, n.birthDate, n.sex, n.trainingPreferences, int(n.onboarded),
  );
  notifyChange('profile');
}

// ── Settings ───────────────────────────────────────────────────────────────

export async function getSettings(): Promise<AppSettings> {
  const db = await getDb();
  const rows = await db.getAllAsync<{ key: string; value: string }>('SELECT key, value FROM app_settings');
  const s: Record<string, unknown> = { ...DEFAULT_SETTINGS };
  for (const r of rows) {
    if (r.key in DEFAULT_SETTINGS) s[r.key] = parseJSON(r.value, (DEFAULT_SETTINGS as unknown as Record<string, unknown>)[r.key]);
  }
  return s as unknown as AppSettings;
}

export async function setSetting<K extends keyof AppSettings>(key: K, value: AppSettings[K]) {
  const db = await getDb();
  await db.runAsync('INSERT OR REPLACE INTO app_settings (key, value) VALUES (?, ?)', key, JSON.stringify(value));
  notifyChange('settings');
}

// ── Active state (interrupted-session recovery) ─────────────────────────────

export async function getActive<T>(key: string): Promise<T | null> {
  const db = await getDb();
  const r = await db.getFirstAsync<{ value: string }>('SELECT value FROM active_state WHERE key = ?', key);
  return r ? parseJSON<T | null>(r.value, null) : null;
}

export async function setActive(key: string, value: unknown) {
  const db = await getDb();
  await db.runAsync('INSERT OR REPLACE INTO active_state (key, value, updated_at) VALUES (?, ?, ?)', key, JSON.stringify(value), Date.now());
}

export async function clearActive(key: string) {
  const db = await getDb();
  await db.runAsync('DELETE FROM active_state WHERE key = ?', key);
}

// ── Storage info ───────────────────────────────────────────────────────────

export async function storageSummary() {
  const db = await getDb();
  const one = async (sql: string) => (await db.getFirstAsync<{ n: number }>(sql))?.n ?? 0;
  const page = await db.getFirstAsync<{ page_count: number }>('PRAGMA page_count');
  const size = await db.getFirstAsync<{ page_size: number }>('PRAGMA page_size');
  return {
    sessions: await one("SELECT COUNT(*) n FROM training_sessions WHERE status = 'completed'"),
    sets: await one('SELECT COUNT(*) n FROM training_sets WHERE completed = 1'),
    gpsPoints: await one('SELECT COUNT(*) n FROM gps_points'),
    routes: await one('SELECT COUNT(*) n FROM routes'),
    measurements: await one('SELECT COUNT(*) n FROM body_measurements'),
    photos: await one('SELECT COUNT(*) n FROM progress_photos'),
    bytes: (page?.page_count ?? 0) * (size?.page_size ?? 0),
  };
}
