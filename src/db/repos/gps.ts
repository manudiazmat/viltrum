import type { TrackPoint } from '../../domain/gps';
import type { GPSActivity, Route, Split } from '../../domain/types';
import { getDb } from '../client';
import { notifyChange } from '../events';
import { bool, newId, parseJSON } from '../ids';

/** INSERT OR IGNORE on (session_id, ts): the same fix delivered twice is stored once. */
export async function insertPoints(sessionId: string, points: TrackPoint[]): Promise<number> {
  if (points.length === 0) return 0;
  const db = await getDb();
  let inserted = 0;
  await db.withTransactionAsync(async () => {
    for (const p of points) {
      const r = await db.runAsync(
        'INSERT OR IGNORE INTO gps_points (session_id, ts, lat, lng, alt, accuracy, speed, segment) VALUES (?,?,?,?,?,?,?,?)',
        sessionId, Math.round(p.ts), p.lat, p.lng, p.alt, p.accuracy, p.speed, p.segment,
      );
      inserted += r.changes;
    }
  });
  return inserted;
}

export async function getPoints(sessionId: string): Promise<TrackPoint[]> {
  const db = await getDb();
  return db.getAllAsync<TrackPoint>('SELECT ts, lat, lng, alt, accuracy, speed, segment FROM gps_points WHERE session_id = ? ORDER BY ts', sessionId);
}

export async function lastPoint(sessionId: string): Promise<TrackPoint | null> {
  const db = await getDb();
  return db.getFirstAsync<TrackPoint>('SELECT ts, lat, lng, alt, accuracy, speed, segment FROM gps_points WHERE session_id = ? ORDER BY ts DESC LIMIT 1', sessionId);
}

export async function saveGpsSummary(a: GPSActivity, splits: Omit<Split, 'sessionId'>[]) {
  const db = await getDb();
  await db.withTransactionAsync(async () => {
    await db.runAsync(
      `INSERT OR REPLACE INTO gps_activities (session_id, distance_m, moving_seconds, elapsed_seconds, avg_pace, best_pace, avg_speed_kmh, max_speed_kmh, elevation_gain_m, elevation_loss_m, route_id, point_count)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
      a.sessionId, a.distanceM, a.movingSeconds, a.elapsedSeconds, a.avgPaceSecPerKm, a.bestPaceSecPerKm, a.avgSpeedKmh, a.maxSpeedKmh, a.elevationGainM, a.elevationLossM, a.routeId, a.pointCount,
    );
    await db.runAsync('DELETE FROM splits WHERE session_id = ?', a.sessionId);
    for (const s of splits) {
      await db.runAsync('INSERT INTO splits (session_id, idx, distance_m, duration_seconds, pace, elevation_gain_m) VALUES (?,?,?,?,?,?)', a.sessionId, s.index, s.distanceM, s.durationSeconds, s.paceSecPerKm, s.elevationGainM);
    }
  });
  notifyChange('gps');
}

export async function getGpsSummary(sessionId: string): Promise<{ activity: GPSActivity; splits: Split[] } | null> {
  const db = await getDb();
  const r = await db.getFirstAsync<Record<string, number | string | null>>('SELECT * FROM gps_activities WHERE session_id = ?', sessionId);
  if (!r) return null;
  const splits = await db.getAllAsync<Record<string, number>>('SELECT * FROM splits WHERE session_id = ? ORDER BY idx', sessionId);
  return {
    activity: {
      sessionId,
      distanceM: Number(r.distance_m),
      movingSeconds: Number(r.moving_seconds),
      elapsedSeconds: Number(r.elapsed_seconds),
      avgPaceSecPerKm: (r.avg_pace as number | null) ?? null,
      bestPaceSecPerKm: (r.best_pace as number | null) ?? null,
      avgSpeedKmh: (r.avg_speed_kmh as number | null) ?? null,
      maxSpeedKmh: (r.max_speed_kmh as number | null) ?? null,
      elevationGainM: Number(r.elevation_gain_m),
      elevationLossM: Number(r.elevation_loss_m),
      routeId: (r.route_id as string | null) ?? null,
      pointCount: Number(r.point_count),
    },
    splits: splits.map((s) => ({ sessionId, index: s.idx, distanceM: s.distance_m, durationSeconds: s.duration_seconds, paceSecPerKm: s.pace, elevationGainM: s.elevation_gain_m })),
  };
}

export interface GpsHistoryRow {
  sessionId: string;
  sportId: string;
  title: string;
  startedAt: number;
  distanceM: number;
  movingSeconds: number;
  avgPace: number | null;
  avgSpeedKmh: number | null;
  elevationGainM: number;
}

export async function gpsHistory(sportIds?: string[], limit = 200): Promise<GpsHistoryRow[]> {
  const db = await getDb();
  const filter = sportIds?.length ? `AND s.sport_id IN (${sportIds.map(() => '?').join(',')})` : '';
  const rows = await db.getAllAsync<Record<string, unknown>>(
    `SELECT s.id, s.sport_id, s.title, s.started_at, g.distance_m, g.moving_seconds, g.avg_pace, g.avg_speed_kmh, g.elevation_gain_m
     FROM training_sessions s JOIN gps_activities g ON g.session_id = s.id
     WHERE s.status = 'completed' ${filter} ORDER BY s.started_at DESC LIMIT ${Math.floor(limit)}`,
    ...(sportIds ?? []),
  );
  return rows.map((r) => ({
    sessionId: String(r.id),
    sportId: String(r.sport_id),
    title: String(r.title),
    startedAt: Number(r.started_at),
    distanceM: Number(r.distance_m),
    movingSeconds: Number(r.moving_seconds),
    avgPace: (r.avg_pace as number | null) ?? null,
    avgSpeedKmh: (r.avg_speed_kmh as number | null) ?? null,
    elevationGainM: Number(r.elevation_gain_m),
  }));
}

// ── Favourite routes ───────────────────────────────────────────────────────

const mapRoute = (r: Record<string, unknown>): Route => ({
  id: String(r.id),
  name: String(r.name),
  sportId: String(r.sport_id),
  distanceM: Number(r.distance_m),
  points: parseJSON(r.points, []),
  sourceSessionId: (r.source_session_id as string | null) ?? null,
  favorite: bool(r.favorite),
  createdAt: Number(r.created_at),
});

export async function saveRoute(r: Omit<Route, 'id' | 'createdAt' | 'favorite'>): Promise<string> {
  const db = await getDb();
  const id = newId();
  await db.runAsync(
    'INSERT INTO routes (id, name, sport_id, distance_m, points, source_session_id, favorite, created_at) VALUES (?,?,?,?,?,?,1,?)',
    id, r.name.trim() || 'Ruta', r.sportId, r.distanceM, JSON.stringify(r.points), r.sourceSessionId, Date.now(),
  );
  if (r.sourceSessionId) await db.runAsync('UPDATE gps_activities SET route_id = ? WHERE session_id = ?', id, r.sourceSessionId);
  notifyChange('gps');
  return id;
}

export async function listRoutes(): Promise<Route[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<Record<string, unknown>>('SELECT * FROM routes WHERE favorite = 1 ORDER BY created_at DESC');
  return rows.map(mapRoute);
}

export async function deleteRoute(id: string) {
  const db = await getDb();
  await db.runAsync('DELETE FROM routes WHERE id = ?', id);
  await db.runAsync('UPDATE gps_activities SET route_id = NULL WHERE route_id = ?', id);
  notifyChange('gps');
}
