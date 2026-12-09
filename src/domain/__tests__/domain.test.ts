import { validateBackup } from '../backup';
import { fmtDuration, fmtKg, fmtNumber, fmtPace, parseDecimal } from '../format';
import {
  AutoPause,
  bestEffortSeconds,
  computeSplits,
  elevationGainLoss,
  haversine,
  judgeFix,
  movingSeconds,
  simplify,
  trackDistance,
  type TrackPoint,
} from '../gps';
import { goalProgress, sumFacts, weekMatrix, type SessionFacts } from '../stats';
import { estimateOneRepMax, sessionVolume, suggestProgression } from '../strength';
import { addDays, isoWeekNumber, isoWeekday, monthGrid, startOfWeek } from '../time';
import {
  adjustCountdown,
  buildHiitProgram,
  buildRoundsProgram,
  countdownRemaining,
  elapsedMs,
  newStopwatch,
  pauseCountdown,
  pauseStopwatch,
  positionAt,
  programDuration,
  resumeCountdown,
  resumeStopwatch,
  startCountdown,
  upcomingTransitions,
} from '../timers';
import type { TrainingSet } from '../types';

/** Builds a straight track heading north at a constant speed. */
function straightTrack(meters: number, speedMps: number, everyS = 1, startLat = 40.4168, lng = -3.7038): TrackPoint[] {
  const pts: TrackPoint[] = [];
  const metersPerDegLat = 111195; // haversine-consistent for small spans
  const n = Math.round(meters / (speedMps * everyS));
  for (let i = 0; i <= n; i++) {
    pts.push({ ts: 1_700_000_000_000 + i * everyS * 1000, lat: startLat + (i * speedMps * everyS) / metersPerDegLat, lng, alt: 650, accuracy: 5, speed: speedMps, segment: 0 });
  }
  return pts;
}

describe('format (es-ES)', () => {
  it('uses comma decimals and trims kg', () => {
    expect(fmtNumber(1234.5, 1)).toBe('1234,5');
    expect(fmtNumber(12345.5, 1)).toBe('12.345,5');
    expect(fmtKg(82.5)).toBe('82,5');
    expect(fmtKg(80)).toBe('80');
    expect(parseDecimal('82,5')).toBe(82.5);
    expect(parseDecimal('')).toBeNull();
  });
  it('formats durations and pace', () => {
    expect(fmtDuration(65)).toBe('1:05');
    expect(fmtDuration(3725)).toBe('1:02:05');
    expect(fmtPace(305)).toBe('5:05');
    expect(fmtPace(null)).toBe('—');
  });
});

describe('time', () => {
  it('weeks start on Monday', () => {
    expect(isoWeekday('2026-12-09')).toBe(3);
    expect(startOfWeek('2026-12-09')).toBe('2026-12-07');
    expect(startOfWeek('2026-12-13')).toBe('2026-12-07');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
  });
  it('computes ISO week numbers', () => {
    expect(isoWeekNumber('2026-12-09')).toBe(50);
    expect(isoWeekNumber('2027-01-01')).toBe(53);
  });
  it('builds a Monday-first month grid that covers the month', () => {
    const g = monthGrid('2026-12-15');
    expect(g[0][0]).toBe('2026-11-30');
    expect(g.flat()).toContain('2026-12-31');
  });
});

describe('strength', () => {
  const ex = new Map([
    ['bench', { bodyweight: false, assisted: false, timed: false }],
    ['dip', { bodyweight: true, assisted: false, timed: false }],
    ['plank', { bodyweight: true, assisted: false, timed: true }],
  ]);
  const set = (p: Partial<TrainingSet>): TrainingSet => ({
    id: 'x', sessionId: 's', sessionExerciseId: 'se', exerciseId: 'bench', setIndex: 0, kind: 'working',
    weightKg: 80, reps: 8, durationSeconds: null, rir: 2, assistKg: null, completed: true, completedAt: 1, ...p,
  });

  it('volume excludes warm-ups, incomplete and timed sets', () => {
    const v = sessionVolume(
      [
        set({}),
        set({ weightKg: 40, reps: 10, kind: 'warmup' }),
        set({ completed: false }),
        set({ exerciseId: 'dip', weightKg: 10, reps: 10 }),
        set({ exerciseId: 'plank', weightKg: 0, reps: 1, durationSeconds: 45 }),
      ],
      ex,
      75,
    );
    expect(v).toBe(80 * 8 + (75 + 10) * 10);
  });

  it('Epley e1RM', () => {
    expect(estimateOneRepMax(100, 1)).toBe(100);
    expect(estimateOneRepMax(100, 10)).toBe(133.3);
    expect(estimateOneRepMax(100, 20)).toBeNull();
  });

  const base = { mechanics: 'compound' as const, bodyweight: false, timed: false, repMin: 6, repMax: 8, targetRir: 2, plannedSets: 3 };
  it('suggests more weight only when every set hit the top of the range with reserve', () => {
    const s = suggestProgression({ ...base, lastWorkingSets: [1, 2, 3].map(() => ({ weightKg: 80, reps: 8, rir: 2, completed: true })) });
    expect(s.type).toBe('increase_weight');
    if (s.type === 'increase_weight') expect(s.toKg).toBe(82.5);
  });
  it('asks for more reps when not all sets reached the top', () => {
    const s = suggestProgression({ ...base, lastWorkingSets: [{ weightKg: 80, reps: 8, rir: 2, completed: true }, { weightKg: 80, reps: 7, rir: 2, completed: true }, { weightKg: 80, reps: 6, rir: 2, completed: true }] });
    expect(s.type).toBe('add_reps');
  });
  it('holds when the last session went too close to failure', () => {
    const s = suggestProgression({ ...base, lastWorkingSets: [1, 2, 3].map(() => ({ weightKg: 80, reps: 8, rir: 0, completed: true })) });
    expect(s.type).toBe('hold');
  });
  it('first time without history', () => {
    expect(suggestProgression({ ...base, lastWorkingSets: [] }).type).toBe('first_time');
  });
});

describe('gps', () => {
  it('haversine ~ 111 km per degree of latitude', () => {
    expect(haversine(40, -3, 41, -3)).toBeGreaterThan(111000);
    expect(haversine(40, -3, 41, -3)).toBeLessThan(111400);
  });

  it('filters bad accuracy, duplicates, teleports and jitter', () => {
    const cfg = { maxAccuracyM: 30, maxSpeedMps: 11, minMoveM: 2 };
    const a = { ts: 1000, lat: 40, lng: -3, alt: null, accuracy: 5, speed: 3 };
    expect(judgeFix(null, { ...a, accuracy: 80 }, cfg)).toBe('reject_accuracy');
    expect(judgeFix(a, { ...a }, cfg)).toBe('reject_duplicate');
    expect(judgeFix(a, { ...a, ts: 2000, lat: 40.01 }, cfg)).toBe('reject_speed');
    expect(judgeFix(a, { ...a, ts: 2000, lat: 40.000005 }, cfg)).toBe('jitter');
    expect(judgeFix(a, { ...a, ts: 4000, lat: 40.0001 }, cfg)).toBe('accept');
    expect(judgeFix(a, { ...a, ts: 500 }, cfg)).toBe('reject_order');
  });

  it('distance and moving time skip the gap between segments', () => {
    const t1 = straightTrack(1000, 3);
    const last = t1[t1.length - 1];
    const t2 = straightTrack(500, 3, 1, last.lat + 0.01).map((p) => ({ ...p, ts: p.ts + 10 * 60_000, segment: 1 }));
    const all = [...t1, ...t2];
    expect(trackDistance(all)).toBeGreaterThan(1495);
    expect(trackDistance(all)).toBeLessThan(1505);
    expect(Math.round(movingSeconds(all))).toBe(Math.round(1000 / 3) + Math.round(500 / 3));
  });

  it('splits per km at constant 5:00/km', () => {
    const track = straightTrack(3500, 1000 / 300); // 5:00 min/km
    const splits = computeSplits(track);
    expect(splits).toHaveLength(4);
    expect(Math.round(splits[0].paceSecPerKm)).toBe(300);
    expect(Math.round(splits[3].distanceM)).toBe(500);
  });

  it('best 1 km effort finds the fast kilometre', () => {
    const slow = straightTrack(1000, 2.5);
    const end = slow[slow.length - 1];
    const fast = straightTrack(1000, 4, 1, end.lat).map((p) => ({ ...p, ts: p.ts + (slow.length - 1) * 1000 + 1000 }));
    const best = bestEffortSeconds([...slow, ...fast.slice(1)], 1000)!;
    expect(best).toBeGreaterThanOrEqual(248);
    expect(best).toBeLessThanOrEqual(256);
    expect(bestEffortSeconds(slow, 5000)).toBeNull();
  });

  it('elevation uses a hysteresis threshold to ignore noise', () => {
    const pts = [650, 652, 649, 651, 660, 661, 655, 650].map((alt, i) => ({ ts: i * 1000, lat: 40, lng: -3, alt, accuracy: 5, speed: 1, segment: 0 }));
    const { gain, loss } = elevationGainLoss(pts, 4);
    expect(gain).toBe(10);
    expect(loss).toBe(10);
  });

  it('auto-pause engages after a hold below the threshold and releases on movement', () => {
    const ap = new AutoPause(0.8, 5000);
    expect(ap.update(0, 0.2).paused).toBe(false);
    expect(ap.update(4000, 0.2).paused).toBe(false);
    expect(ap.update(5000, 0.1)).toEqual({ paused: true, changed: true });
    expect(ap.update(6000, 2.5)).toEqual({ paused: false, changed: true });
  });

  it('simplifies a straight line to its endpoints', () => {
    const pts = straightTrack(500, 2).map((p) => [p.lat, p.lng] as [number, number]);
    expect(simplify(pts, 2)).toHaveLength(2);
  });
});

describe('timers survive locking (timestamp based)', () => {
  it('stopwatch pause/resume', () => {
    let sw = newStopwatch(0);
    expect(elapsedMs(sw, 10_000)).toBe(10_000);
    sw = pauseStopwatch(sw, 10_000);
    expect(elapsedMs(sw, 60_000)).toBe(10_000);
    sw = resumeStopwatch(sw, 60_000);
    expect(elapsedMs(sw, 65_000)).toBe(15_000);
  });
  it('countdown pause, resume and adjust', () => {
    let c = startCountdown(0, 90);
    expect(countdownRemaining(c, 30_000)).toBe(60_000);
    c = pauseCountdown(c, 30_000);
    expect(countdownRemaining(c, 500_000)).toBe(60_000);
    c = resumeCountdown(c, 500_000);
    c = adjustCountdown(c, 500_000, 15);
    expect(countdownRemaining(c, 500_000)).toBe(75_000);
  });
  it('boxing rounds program and positions', () => {
    const p = buildRoundsProgram({ rounds: 3, roundSeconds: 180, restSeconds: 60, prepareSeconds: 10 });
    expect(programDuration(p)).toBe(10 + 3 * 180 + 2 * 60);
    expect(positionAt(p, 5_000).phase?.kind).toBe('prepare');
    const r2 = positionAt(p, (10 + 180 + 60 + 1) * 1000);
    expect(r2.phase?.label).toBe('Round 2');
    expect(r2.completedWorkPhases).toBe(1);
    expect(positionAt(p, 10_000_000).finished).toBe(true);
    expect(upcomingTransitions(p, 0)).toHaveLength(p.length);
  });
  it('HIIT program with blocks, warm-up and cool-down', () => {
    const p = buildHiitProgram({ warmupSeconds: 60, workSeconds: 20, restSeconds: 10, rounds: 8, blocks: 2, blockRestSeconds: 60, cooldownSeconds: 60 });
    expect(p.filter((x) => x.kind === 'work')).toHaveLength(16);
    expect(programDuration(p)).toBe(60 + 2 * (8 * 20 + 7 * 10) + 60 + 60);
  });
});

describe('stats and goals', () => {
  const f = (p: Partial<SessionFacts>): SessionFacts => ({ id: 'a', sportId: 'strength', category: 'strength', date: '2026-12-07', startedAt: 0, durationSeconds: 3600, distanceM: 0, volumeKg: 5000, rounds: 0, ...p });
  const facts = [f({}), f({ id: 'b', sportId: 'run', category: 'run', date: '2026-12-08', durationSeconds: 1800, distanceM: 6000, volumeKg: 0 }), f({ id: 'c', sportId: 'boxing', category: 'combat', date: '2026-12-08', durationSeconds: 2700, volumeKg: 0, rounds: 8 })];

  it('keeps magnitudes apart', () => {
    expect(sumFacts(facts)).toEqual({ sessions: 3, durationSeconds: 8100, distanceM: 6000, volumeKg: 5000, rounds: 8 });
  });
  it('goal progress by scope', () => {
    const g = { id: 'g', period: 'week' as const, metric: 'sessions' as const, scope: 'strength', target: 3, label: '', active: true, createdAt: 0 };
    expect(goalProgress(g, facts)).toMatchObject({ value: 1, met: false });
    const km = { ...g, metric: 'distance_km' as const, scope: 'run', target: 10 };
    expect(goalProgress(km, facts).value).toBe(6);
  });
  it('week matrix by day and category in minutes', () => {
    const m = weekMatrix(facts, '2026-12-09');
    expect(m).toHaveLength(7);
    expect(m[1].total).toBe(75);
    expect(m[1].byCategory.combat).toBe(45);
  });
});

describe('backup validation', () => {
  const cols = {
    exercises: new Set(['id', 'name', 'muscle_group', 'equipment']),
    goals: new Set(['id', 'period', 'metric', 'scope', 'target', 'label', 'active', 'created_at']),
  } as Record<string, Set<string>>;

  it('rejects foreign files', () => {
    expect(validateBackup({ hello: 1 }, cols, 1).ok).toBe(false);
    expect(validateBackup('x', cols, 1).ok).toBe(false);
  });
  it('rejects newer schema versions', () => {
    const r = validateBackup({ app: 'VILTRUM', format: 1, schemaVersion: 99, exportedAt: '', tables: {} }, cols, 1);
    expect(r.ok).toBe(false);
  });
  it('drops unknown columns, de-duplicates by primary key and requires columns', () => {
    const r = validateBackup(
      {
        app: 'VILTRUM', format: 1, schemaVersion: 1, exportedAt: '',
        tables: {
          exercises: [
            { id: 'e1', name: 'Press', muscle_group: 'chest', evil: 'DROP TABLE' },
            { id: 'e1', name: 'Press banca', muscle_group: 'chest' },
          ],
        },
      },
      cols,
      1,
    );
    expect(r.ok).toBe(true);
    expect(r.clean.exercises).toEqual([{ id: 'e1', name: 'Press banca', muscle_group: 'chest' }]);
    expect(r.warnings.join(' ')).toMatch(/duplicado/);

    const bad = validateBackup({ app: 'VILTRUM', format: 1, schemaVersion: 1, exportedAt: '', tables: { exercises: [{ id: 'e2' }] } }, cols, 1);
    expect(bad.ok).toBe(false);
  });
});
