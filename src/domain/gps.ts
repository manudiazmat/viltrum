/**
 * GPS maths: distance, filtering, auto-pause, splits, elevation and best efforts.
 * Pure functions: no I/O, fully unit-tested.
 */

export interface RawFix {
  ts: number; // ms
  lat: number;
  lng: number;
  alt: number | null;
  accuracy: number | null; // m
  speed: number | null; // m/s from the device, may be -1/null
}

export interface TrackPoint extends RawFix {
  segment: number;
}

const R = 6371008.8; // mean Earth radius in metres

export function haversine(aLat: number, aLng: number, bLat: number, bLng: number): number {
  const toRad = Math.PI / 180;
  const dLat = (bLat - aLat) * toRad;
  const dLng = (bLng - aLng) * toRad;
  const s = Math.sin(dLat / 2) ** 2 + Math.cos(aLat * toRad) * Math.cos(bLat * toRad) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(s)));
}

export interface FilterConfig {
  maxAccuracyM: number; // reject fixes worse than this
  maxSpeedMps: number; // reject teleports faster than this
  minMoveM: number; // ignore jitter below this distance (keeps time, not distance)
}

export type FilterVerdict = 'accept' | 'reject_accuracy' | 'reject_duplicate' | 'reject_speed' | 'reject_order' | 'jitter';

/**
 * Decides whether a new fix should be stored, given the last accepted one.
 * 'jitter' fixes are not stored: they would add fake distance while standing still.
 */
export function judgeFix(prev: RawFix | null, next: RawFix, cfg: FilterConfig): FilterVerdict {
  if (!Number.isFinite(next.lat) || !Number.isFinite(next.lng) || Math.abs(next.lat) > 90 || Math.abs(next.lng) > 180) {
    return 'reject_accuracy';
  }
  if (next.accuracy !== null && next.accuracy > cfg.maxAccuracyM) return 'reject_accuracy';
  if (!prev) return 'accept';
  if (next.ts <= prev.ts) return next.ts === prev.ts ? 'reject_duplicate' : 'reject_order';
  const d = haversine(prev.lat, prev.lng, next.lat, next.lng);
  const dt = (next.ts - prev.ts) / 1000;
  if (d === 0 && dt < 1) return 'reject_duplicate';
  if (dt > 0 && d / dt > cfg.maxSpeedMps) return 'reject_speed';
  const noise = Math.max(cfg.minMoveM, Math.min(prev.accuracy ?? 0, next.accuracy ?? 0) * 0.5);
  if (d < noise) return 'jitter';
  return 'accept';
}

/** Distance of a track, ignoring the gap between pause segments. */
export function trackDistance(points: TrackPoint[]): number {
  let total = 0;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    if (a.segment !== b.segment) continue;
    total += haversine(a.lat, a.lng, b.lat, b.lng);
  }
  return total;
}

/** Moving time: sum of time inside segments (pauses between segments excluded). */
export function movingSeconds(points: TrackPoint[]): number {
  let total = 0;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    if (a.segment !== b.segment) continue;
    total += (b.ts - a.ts) / 1000;
  }
  return total;
}

/**
 * Auto-pause state machine. Feed it every fix (filtered or jitter) and it says
 * whether the activity should be considered moving.
 */
export class AutoPause {
  private slowSince: number | null = null;
  private paused = false;
  constructor(
    private readonly thresholdMps: number,
    private readonly holdMs = 6000,
  ) {}

  update(ts: number, speedMps: number | null): { paused: boolean; changed: boolean } {
    const speed = speedMps !== null && speedMps >= 0 ? speedMps : null;
    const was = this.paused;
    if (speed === null) return { paused: this.paused, changed: false };
    if (speed < this.thresholdMps) {
      if (this.slowSince === null) this.slowSince = ts;
      if (!this.paused && ts - this.slowSince >= this.holdMs) this.paused = true;
    } else {
      this.slowSince = null;
      this.paused = false;
    }
    return { paused: this.paused, changed: was !== this.paused };
  }

  get isPaused() {
    return this.paused;
  }
}

/** Speed derived from the last two points when the device does not supply it. */
export function derivedSpeed(prev: RawFix | null, next: RawFix): number | null {
  if (next.speed !== null && next.speed >= 0) return next.speed;
  if (!prev) return null;
  const dt = (next.ts - prev.ts) / 1000;
  if (dt <= 0) return null;
  return haversine(prev.lat, prev.lng, next.lat, next.lng) / dt;
}

/**
 * Elevation gain/loss with a hysteresis threshold: GPS altitude is noisy, so a
 * climb only counts once it exceeds `thresholdM` from the last anchor.
 */
export function elevationGainLoss(points: TrackPoint[], thresholdM = 4): { gain: number; loss: number } {
  let gain = 0;
  let loss = 0;
  let anchor: number | null = null;
  for (const p of points) {
    if (p.alt === null || !Number.isFinite(p.alt)) continue;
    if (p.accuracy !== null && p.accuracy > 30) continue;
    if (anchor === null) {
      anchor = p.alt;
      continue;
    }
    const diff = p.alt - anchor;
    if (diff >= thresholdM) {
      gain += diff;
      anchor = p.alt;
    } else if (diff <= -thresholdM) {
      loss += -diff;
      anchor = p.alt;
    }
  }
  return { gain: Math.round(gain), loss: Math.round(loss) };
}

export interface SplitResult {
  index: number;
  distanceM: number;
  durationSeconds: number;
  paceSecPerKm: number;
  elevationGainM: number;
}

/**
 * Per-kilometre splits with linear interpolation at the boundary, using
 * moving time only. The final partial split is included when ≥ 100 m.
 */
export function computeSplits(points: TrackPoint[], splitM = 1000): SplitResult[] {
  const splits: SplitResult[] = [];
  let dist = 0;
  let time = 0;
  let splitStartDist = 0;
  let splitStartTime = 0;
  let splitGain = 0;
  let lastAlt: number | null = null;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    if (a.segment !== b.segment) continue;
    const d = haversine(a.lat, a.lng, b.lat, b.lng);
    const t = (b.ts - a.ts) / 1000;
    if (b.alt !== null && lastAlt !== null && b.alt - lastAlt > 0) splitGain += b.alt - lastAlt;
    if (b.alt !== null) lastAlt = b.alt;
    let remainingD = d;
    let remainingT = t;
    while (dist + remainingD - splitStartDist >= splitM && remainingD > 0) {
      const need = splitStartDist + splitM - dist;
      const frac = need / remainingD;
      const tAt = remainingT * frac;
      dist += need;
      time += tAt;
      remainingD -= need;
      remainingT -= tAt;
      const dur = time - splitStartTime;
      splits.push({ index: splits.length + 1, distanceM: splitM, durationSeconds: dur, paceSecPerKm: dur / (splitM / 1000), elevationGainM: Math.round(splitGain) });
      splitStartDist = dist;
      splitStartTime = time;
      splitGain = 0;
    }
    dist += remainingD;
    time += remainingT;
  }
  const partial = dist - splitStartDist;
  if (partial >= 100) {
    const dur = time - splitStartTime;
    splits.push({ index: splits.length + 1, distanceM: partial, durationSeconds: dur, paceSecPerKm: dur / (partial / 1000), elevationGainM: Math.round(splitGain) });
  }
  return splits;
}

/**
 * Fastest time to cover `targetM` anywhere in the track (moving time, two-pointer
 * window over cumulative distance). Returns null when the track is shorter.
 */
export function bestEffortSeconds(points: TrackPoint[], targetM: number): number | null {
  const cum: { d: number; t: number }[] = [];
  let d = 0;
  let t = 0;
  if (points.length === 0) return null;
  cum.push({ d: 0, t: 0 });
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    if (a.segment === b.segment) {
      d += haversine(a.lat, a.lng, b.lat, b.lng);
      t += (b.ts - a.ts) / 1000;
    }
    cum.push({ d, t });
  }
  if (d < targetM) return null;
  let best = Infinity;
  let j = 0;
  for (let i = 0; i < cum.length; i++) {
    while (j < cum.length && cum[j].d - cum[i].d < targetM) j++;
    if (j >= cum.length) break;
    // interpolate the exact crossing inside [j-1, j]
    const prev = cum[j - 1];
    const cur = cum[j];
    const need = cum[i].d + targetM - prev.d;
    const span = cur.d - prev.d || 1;
    const tCross = prev.t + ((cur.t - prev.t) * need) / span;
    best = Math.min(best, tCross - cum[i].t);
  }
  return Number.isFinite(best) ? Math.round(best) : null;
}

/** Best (fastest) pace over a rolling distance window, to avoid single-fix spikes. */
export function bestPaceSecPerKm(points: TrackPoint[], windowM = 400): number | null {
  const s = bestEffortSeconds(points, windowM);
  return s === null ? null : (s / windowM) * 1000;
}

/** Current pace from the last `windowS` seconds of the current segment. */
export function currentPaceSecPerKm(points: TrackPoint[], windowS = 20): number | null {
  if (points.length < 2) return null;
  const last = points[points.length - 1];
  let d = 0;
  let firstTs = last.ts;
  for (let i = points.length - 1; i > 0; i--) {
    const b = points[i];
    const a = points[i - 1];
    if (a.segment !== last.segment || b.segment !== last.segment) break;
    d += haversine(a.lat, a.lng, b.lat, b.lng);
    firstTs = a.ts;
    if ((last.ts - firstTs) / 1000 >= windowS) break;
  }
  const t = (last.ts - firstTs) / 1000;
  if (d < 10 || t <= 0) return null;
  return (t / d) * 1000;
}

/** Douglas–Peucker simplification for storing favourite routes compactly. */
export function simplify(points: [number, number][], toleranceM = 5): [number, number][] {
  if (points.length <= 2) return points.slice();
  const perp = (p: [number, number], a: [number, number], b: [number, number]) => {
    // small-area equirectangular projection in metres
    const k = Math.cos((a[0] * Math.PI) / 180) * 111320;
    const ax = a[1] * k, ay = a[0] * 110540;
    const bx = b[1] * k, by = b[0] * 110540;
    const px = p[1] * k, py = p[0] * 110540;
    const dx = bx - ax, dy = by - ay;
    const len2 = dx * dx + dy * dy;
    if (len2 === 0) return Math.hypot(px - ax, py - ay);
    const u = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2));
    return Math.hypot(px - (ax + u * dx), py - (ay + u * dy));
  };
  const keep = new Array(points.length).fill(false);
  keep[0] = keep[points.length - 1] = true;
  const stack: [number, number][] = [[0, points.length - 1]];
  while (stack.length) {
    const [s, e] = stack.pop()!;
    let maxD = 0;
    let idx = -1;
    for (let i = s + 1; i < e; i++) {
      const dd = perp(points[i], points[s], points[e]);
      if (dd > maxD) {
        maxD = dd;
        idx = i;
      }
    }
    if (maxD > toleranceM && idx > 0) {
      keep[idx] = true;
      stack.push([s, idx], [idx, e]);
    }
  }
  return points.filter((_, i) => keep[i]);
}

/** Calorie estimate. Running/walking use ~1 kcal/kg/km scaled; others use MET × kg × h. */
export function estimateCalories(opts: { met: number; weightKg: number | null; movingSeconds: number; distanceM?: number; kcalPerKgKm?: number }): number | null {
  const kg = opts.weightKg ?? null;
  if (!kg || kg <= 0) return null;
  if (opts.kcalPerKgKm && opts.distanceM && opts.distanceM > 0) {
    return Math.round(kg * (opts.distanceM / 1000) * opts.kcalPerKgKm);
  }
  return Math.round(opts.met * kg * (opts.movingSeconds / 3600));
}
