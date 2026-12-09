import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';
import { Linking, Platform } from 'react-native';
import { clearActive, getActive, getSettings, setActive } from '../db/repos/core';
import { getPoints, insertPoints, saveGpsSummary } from '../db/repos/gps';
import { completeSession, currentBodyweight, getSession, recordGpsRecords, updateSession } from '../db/repos/sessions';
import {
  AutoPause,
  bestEffortSeconds,
  bestPaceSecPerKm,
  computeSplits,
  derivedSpeed,
  elevationGainLoss,
  estimateCalories,
  judgeFix,
  movingSeconds,
  trackDistance,
  type RawFix,
  type TrackPoint,
} from '../domain/gps';
import { getSport } from '../domain/sports';
import { elapsedMs, newStopwatch, pauseStopwatch, resumeStopwatch, type StopwatchState } from '../domain/timers';
import type { PersonalRecord } from '../domain/types';

/**
 * GPS tracking engine shared by Running and Outdoor.
 *
 * - Fixes arrive from a TaskManager background task (keeps running with the
 *   phone locked or another app open, once iOS grants location in background)
 *   or, as a fallback, from a foreground watcher.
 * - Every fix is filtered (accuracy, duplicates, impossible speed, jitter),
 *   auto-pause is applied, and accepted points are written straight to SQLite,
 *   so a killed app loses nothing and the session can be recovered.
 */

export const LOCATION_TASK = 'viltrum-location-tracking';
const STATE_KEY = 'gps';

export interface TrackingState {
  sessionId: string;
  sportId: string;
  segment: number;
  manualPaused: boolean;
  autoPaused: boolean;
  lastFix: RawFix | null;
  stopwatch: StopwatchState;
  mode: 'background' | 'foreground';
  cfg: { maxAccuracyM: number; maxSpeedMps: number; autoPause: boolean; autoPauseSpeedMps: number };
  signal: 'good' | 'weak' | 'lost' | 'searching';
  lastFixAt: number | null;
  startedAt: number;
}

type Listener = (e: { state: TrackingState; added: TrackPoint[] }) => void;
const listeners = new Set<Listener>();
let state: TrackingState | null = null;
let autoPause: AutoPause | null = null;
let foregroundSub: Location.LocationSubscription | null = null;
let queue: Promise<void> = Promise.resolve();

export function subscribeTracking(l: Listener): () => void {
  listeners.add(l);
  return () => listeners.delete(l);
}

function emit(added: TrackPoint[] = []) {
  if (!state) return;
  for (const l of [...listeners]) l({ state, added });
}

async function persist() {
  if (state) await setActive(STATE_KEY, state);
}

async function loadState(): Promise<TrackingState | null> {
  if (state) return state;
  state = await getActive<TrackingState>(STATE_KEY);
  if (state) autoPause = new AutoPause(state.cfg.autoPauseSpeedMps);
  return state;
}

export async function getTrackingState(): Promise<TrackingState | null> {
  return loadState();
}

export function trackingElapsedMs(s: TrackingState, now = Date.now()) {
  return elapsedMs(s.stopwatch, now);
}

// ── Ingestion (runs for background and foreground fixes) ───────────────────

function toFix(l: Location.LocationObject): RawFix {
  return {
    ts: l.timestamp,
    lat: l.coords.latitude,
    lng: l.coords.longitude,
    alt: l.coords.altitude ?? null,
    accuracy: l.coords.accuracy ?? null,
    speed: l.coords.speed !== null && l.coords.speed !== undefined && l.coords.speed >= 0 ? l.coords.speed : null,
  };
}

export function ingestLocations(locations: Location.LocationObject[]): Promise<void> {
  queue = queue.then(() => ingest(locations)).catch(() => {});
  return queue;
}

async function ingest(locations: Location.LocationObject[]) {
  const s = await loadState();
  if (!s) return;
  const fixes = locations.map(toFix).sort((a, b) => a.ts - b.ts);
  const accepted: TrackPoint[] = [];
  for (const fix of fixes) {
    s.lastFixAt = Date.now();
    s.signal = fix.accuracy === null ? 'good' : fix.accuracy <= 15 ? 'good' : fix.accuracy <= s.cfg.maxAccuracyM ? 'weak' : 'weak';
    if (s.manualPaused) continue;

    const speed = derivedSpeed(s.lastFix, fix);
    if (s.cfg.autoPause && autoPause) {
      const { paused, changed } = autoPause.update(fix.ts, speed);
      if (changed) {
        s.autoPaused = paused;
        if (paused) s.stopwatch = pauseStopwatch(s.stopwatch, fix.ts);
        else {
          s.stopwatch = resumeStopwatch(s.stopwatch, fix.ts);
          s.segment += 1; // the stationary gap never counts as distance
        }
      }
      if (paused) continue;
    }

    const verdict = judgeFix(s.lastFix, fix, { maxAccuracyM: s.cfg.maxAccuracyM, maxSpeedMps: s.cfg.maxSpeedMps, minMoveM: 2 });
    if (verdict === 'accept') {
      const point: TrackPoint = { ...fix, speed, segment: s.segment };
      accepted.push(point);
      s.lastFix = fix;
    }
  }
  if (accepted.length) await insertPoints(s.sessionId, accepted);
  await persist();
  emit(accepted);
}

// Registered at module load: must happen before iOS relaunches the app in the background.
if (Platform.OS !== 'web' && !TaskManager.isTaskDefined(LOCATION_TASK)) {
  TaskManager.defineTask<{ locations: Location.LocationObject[] }>(LOCATION_TASK, async ({ data, error }) => {
    if (error || !data?.locations?.length) return;
    await ingestLocations(data.locations);
  });
}

// ── Permissions ────────────────────────────────────────────────────────────

export type PermissionLevel = 'always' | 'foreground' | 'denied' | 'services_off';

export async function locationPermissionLevel(): Promise<PermissionLevel> {
  if (!(await Location.hasServicesEnabledAsync())) return 'services_off';
  const fg = await Location.getForegroundPermissionsAsync();
  if (!fg.granted) return 'denied';
  if (Platform.OS === 'web') return 'foreground';
  const bg = await Location.getBackgroundPermissionsAsync();
  return bg.granted ? 'always' : 'foreground';
}

export async function requestLocationPermissions(): Promise<PermissionLevel> {
  if (!(await Location.hasServicesEnabledAsync())) return 'services_off';
  const fg = await Location.requestForegroundPermissionsAsync();
  if (!fg.granted) return 'denied';
  if (Platform.OS === 'web') return 'foreground';
  const bg = await Location.requestBackgroundPermissionsAsync();
  return bg.granted ? 'always' : 'foreground';
}

export function openSystemSettings() {
  Linking.openSettings().catch(() => {});
}

// ── Lifecycle ──────────────────────────────────────────────────────────────

export async function startTracking(sessionId: string, sportId: string): Promise<TrackingState> {
  const settings = await getSettings();
  const sport = getSport(sportId);
  const level = await locationPermissionLevel();
  if (level === 'denied' || level === 'services_off') throw new Error('Sin permiso de ubicación.');
  const now = Date.now();
  state = {
    sessionId,
    sportId,
    segment: 0,
    manualPaused: false,
    autoPaused: false,
    lastFix: null,
    stopwatch: newStopwatch(now),
    mode: level === 'always' ? 'background' : 'foreground',
    cfg: {
      maxAccuracyM: settings.gpsAccuracyThresholdM,
      maxSpeedMps: sport.maxSpeedMps || 12,
      autoPause: settings.autoPause,
      autoPauseSpeedMps: sport.speedMetric === 'speed' ? Math.max(settings.autoPauseSpeedMps, 1.5) : settings.autoPauseSpeedMps,
    },
    signal: 'searching',
    lastFixAt: null,
    startedAt: now,
  };
  autoPause = new AutoPause(state.cfg.autoPauseSpeedMps);
  await persist();
  await startUpdates(state);
  emit();
  return state;
}

async function startUpdates(s: TrackingState) {
  const cycling = getSport(s.sportId).speedMetric === 'speed';
  if (s.mode === 'background' && Platform.OS !== 'web') {
    const running = await Location.hasStartedLocationUpdatesAsync(LOCATION_TASK).catch(() => false);
    if (!running) {
      await Location.startLocationUpdatesAsync(LOCATION_TASK, {
        accuracy: Location.Accuracy.BestForNavigation,
        activityType: cycling ? Location.ActivityType.OtherNavigation : Location.ActivityType.Fitness,
        distanceInterval: 3,
        timeInterval: 1000,
        deferredUpdatesInterval: 0,
        pausesUpdatesAutomatically: false,
        showsBackgroundLocationIndicator: true,
        foregroundService: {
          notificationTitle: 'VILTRUM está registrando tu actividad',
          notificationBody: 'La ruta se guarda solo en este dispositivo.',
          killServiceOnDestroy: false,
        },
      });
    }
  } else if (!foregroundSub) {
    foregroundSub = await Location.watchPositionAsync(
      { accuracy: Location.Accuracy.BestForNavigation, distanceInterval: 3, timeInterval: 1000 },
      (loc) => void ingestLocations([loc]),
    );
  }
}

async function stopUpdates() {
  if (foregroundSub) {
    foregroundSub.remove();
    foregroundSub = null;
  }
  if (Platform.OS !== 'web') {
    const running = await Location.hasStartedLocationUpdatesAsync(LOCATION_TASK).catch(() => false);
    if (running) await Location.stopLocationUpdatesAsync(LOCATION_TASK).catch(() => {});
  }
}

/** Re-attaches to an interrupted session (app killed or crashed mid-activity). */
export async function resumeTrackingAfterRestart(): Promise<TrackingState | null> {
  const s = await loadState();
  if (!s) return null;
  const session = await getSession(s.sessionId);
  if (!session || session.status === 'completed') {
    await clearActive(STATE_KEY);
    state = null;
    return null;
  }
  if (!s.manualPaused) await startUpdates(s);
  emit();
  return s;
}

export async function pauseTracking() {
  const s = await loadState();
  if (!s || s.manualPaused) return;
  s.manualPaused = true;
  s.stopwatch = pauseStopwatch(s.stopwatch, Date.now());
  await updateSession(s.sessionId, { status: 'paused' });
  await persist();
  emit();
}

export async function resumeTracking() {
  const s = await loadState();
  if (!s || !s.manualPaused) return;
  s.manualPaused = false;
  s.autoPaused = false;
  s.segment += 1;
  s.stopwatch = resumeStopwatch(s.stopwatch, Date.now());
  autoPause = new AutoPause(s.cfg.autoPauseSpeedMps);
  await updateSession(s.sessionId, { status: 'in_progress' });
  await persist();
  await startUpdates(s);
  emit();
}

/** Computes every derived metric from the stored track. Pure apart from reads. */
export async function summariseTrack(sessionId: string, sportId: string) {
  const points = await getPoints(sessionId);
  const distanceM = trackDistance(points);
  const moving = movingSeconds(points);
  const splits = computeSplits(points);
  const { gain, loss } = elevationGainLoss(points);
  const sport = getSport(sportId);
  const best = bestPaceSecPerKm(points, sport.speedMetric === 'speed' ? 1000 : 400);
  const avgPace = distanceM > 50 ? moving / (distanceM / 1000) : null;
  const avgSpeed = moving > 0 ? (distanceM / moving) * 3.6 : null;
  const maxSpeed = best ? 3600 / best : null;
  return { points, distanceM, moving, splits, gain, loss, avgPace, avgSpeed, maxSpeed, best };
}

export async function finishTracking(opts: { discardIfEmpty?: boolean } = {}): Promise<{ sessionId: string; records: PersonalRecord[] } | null> {
  const s = await loadState();
  if (!s) return null;
  await stopUpdates();
  await queue;
  const now = Date.now();
  const elapsedS = Math.round(trackingElapsedMs(s, now) / 1000);
  const sum = await summariseTrack(s.sessionId, s.sportId);
  const sport = getSport(s.sportId);
  const weight = await currentBodyweight();
  const foot = sport.speedMetric === 'pace';
  const kcalPerKgKm = s.sportId === 'run' ? 1.0 : foot ? 0.65 : undefined;
  const calories = estimateCalories({ met: sport.met, weightKg: weight, movingSeconds: sum.moving || elapsedS, distanceM: sum.distanceM, kcalPerKgKm });

  await saveGpsSummary(
    {
      sessionId: s.sessionId,
      distanceM: Math.round(sum.distanceM),
      movingSeconds: Math.round(sum.moving),
      elapsedSeconds: Math.round((now - s.startedAt) / 1000),
      avgPaceSecPerKm: sum.avgPace,
      bestPaceSecPerKm: sum.best,
      avgSpeedKmh: sum.avgSpeed,
      maxSpeedKmh: sum.maxSpeed,
      elevationGainM: sum.gain,
      elevationLossM: sum.loss,
      routeId: null,
      pointCount: sum.points.length,
    },
    sum.splits,
  );
  const records = await completeSession(s.sessionId, { durationSeconds: elapsedS, endedAt: now, calories });

  let gpsRecords: PersonalRecord[] = [];
  if (sport.speedMetric === 'pace') {
    const targets: [string, string, number][] = [
      ['1k', 'Mejor 1 km', 1000],
      ['5k', 'Mejor 5 km', 5000],
      ['10k', 'Mejor 10 km', 10000],
      ['21k', 'Mejor media maratón', 21097.5],
      ['42k', 'Mejor maratón', 42195],
    ];
    const efforts = targets
      .map(([key, label, m]) => ({ key, label: `${sport.name}: ${label.toLowerCase()}`, seconds: bestEffortSeconds(sum.points, m) }))
      .filter((e): e is { key: string; label: string; seconds: number } => e.seconds !== null);
    gpsRecords = await recordGpsRecords(s.sessionId, s.sportId, efforts, sum.distanceM);
  } else {
    gpsRecords = await recordGpsRecords(s.sessionId, s.sportId, [], sum.distanceM);
  }

  await clearActive(STATE_KEY);
  const id = s.sessionId;
  state = null;
  autoPause = null;
  return { sessionId: id, records: [...records, ...gpsRecords] };
}

export async function discardTracking() {
  const s = await loadState();
  await stopUpdates();
  await clearActive(STATE_KEY);
  state = null;
  autoPause = null;
  return s?.sessionId ?? null;
}

/** Marks the signal as lost when no fix arrives for a while (called by the live screen). */
export function signalHealth(s: TrackingState, now = Date.now()): TrackingState['signal'] {
  if (s.manualPaused) return s.signal;
  if (!s.lastFixAt) return 'searching';
  if (now - s.lastFixAt > 15000) return 'lost';
  return s.signal;
}
