/**
 * Timer model built on wall-clock timestamps, never on tick counting, so the
 * state is exact after the phone is locked, the app is suspended or killed.
 * The whole state is serialisable and persisted in SQLite (active_state).
 */

export interface StopwatchState {
  accumulatedMs: number; // time banked before the current run
  runningSince: number | null; // epoch ms when the current run started, null when paused
}

export const newStopwatch = (now: number, running = true): StopwatchState => ({
  accumulatedMs: 0,
  runningSince: running ? now : null,
});

export function elapsedMs(sw: StopwatchState, now: number): number {
  return sw.accumulatedMs + (sw.runningSince !== null ? Math.max(0, now - sw.runningSince) : 0);
}

export function pauseStopwatch(sw: StopwatchState, now: number): StopwatchState {
  if (sw.runningSince === null) return sw;
  return { accumulatedMs: elapsedMs(sw, now), runningSince: null };
}

export function resumeStopwatch(sw: StopwatchState, now: number): StopwatchState {
  if (sw.runningSince !== null) return sw;
  return { ...sw, runningSince: now };
}

/** A countdown that ends at a fixed time; e.g. the rest timer between sets. */
export interface CountdownState {
  endsAt: number | null; // when running
  remainingMs: number; // when paused
  totalMs: number;
}

export const startCountdown = (now: number, seconds: number): CountdownState => ({
  endsAt: now + seconds * 1000,
  remainingMs: seconds * 1000,
  totalMs: seconds * 1000,
});

export function countdownRemaining(c: CountdownState, now: number): number {
  if (c.endsAt === null) return c.remainingMs;
  return Math.max(0, c.endsAt - now);
}

export function pauseCountdown(c: CountdownState, now: number): CountdownState {
  if (c.endsAt === null) return c;
  return { ...c, endsAt: null, remainingMs: countdownRemaining(c, now) };
}

export function resumeCountdown(c: CountdownState, now: number): CountdownState {
  if (c.endsAt !== null) return c;
  return { ...c, endsAt: now + c.remainingMs };
}

export function adjustCountdown(c: CountdownState, now: number, deltaSeconds: number): CountdownState {
  const remaining = Math.max(0, countdownRemaining(c, now) + deltaSeconds * 1000);
  return {
    totalMs: Math.max(c.totalMs + deltaSeconds * 1000, remaining),
    remainingMs: remaining,
    endsAt: c.endsAt === null ? null : now + remaining,
  };
}

export type PhaseKind = 'prepare' | 'warmup' | 'work' | 'rest' | 'block_rest' | 'cooldown';

export interface Phase {
  kind: PhaseKind;
  seconds: number;
  label: string;
  round: number; // 1-based within its block, 0 for non-round phases
  block: number; // 1-based
}

export interface PhasePosition {
  index: number; // -1 when finished
  phase: Phase | null;
  remainingMs: number;
  phaseElapsedMs: number;
  finished: boolean;
  completedWorkPhases: number;
}

export function programDuration(program: Phase[]): number {
  return program.reduce((acc, p) => acc + p.seconds, 0);
}

export function positionAt(program: Phase[], elapsed: number): PhasePosition {
  let t = 0;
  let work = 0;
  for (let i = 0; i < program.length; i++) {
    const len = program[i].seconds * 1000;
    if (elapsed < t + len) {
      return { index: i, phase: program[i], remainingMs: t + len - elapsed, phaseElapsedMs: elapsed - t, finished: false, completedWorkPhases: work };
    }
    if (program[i].kind === 'work') work++;
    t += len;
  }
  return { index: -1, phase: null, remainingMs: 0, phaseElapsedMs: 0, finished: true, completedWorkPhases: work };
}

/** Offsets (ms from now) of each upcoming phase change, used to schedule sounds/notifications while locked. */
export function upcomingTransitions(program: Phase[], elapsed: number): { inMs: number; next: Phase | null }[] {
  const out: { inMs: number; next: Phase | null }[] = [];
  let t = 0;
  for (let i = 0; i < program.length; i++) {
    t += program[i].seconds * 1000;
    if (t > elapsed) out.push({ inMs: t - elapsed, next: program[i + 1] ?? null });
  }
  return out;
}

export function buildRoundsProgram(opts: { rounds: number; roundSeconds: number; restSeconds: number; prepareSeconds: number }): Phase[] {
  const phases: Phase[] = [];
  if (opts.prepareSeconds > 0) phases.push({ kind: 'prepare', seconds: opts.prepareSeconds, label: 'Preparado', round: 0, block: 1 });
  for (let r = 1; r <= opts.rounds; r++) {
    phases.push({ kind: 'work', seconds: opts.roundSeconds, label: `Round ${r}`, round: r, block: 1 });
    if (r < opts.rounds && opts.restSeconds > 0) phases.push({ kind: 'rest', seconds: opts.restSeconds, label: 'Descanso', round: r, block: 1 });
  }
  return phases;
}

export function buildHiitProgram(p: {
  warmupSeconds: number;
  workSeconds: number;
  restSeconds: number;
  rounds: number;
  blocks: number;
  blockRestSeconds: number;
  cooldownSeconds: number;
  prepareSeconds?: number;
}): Phase[] {
  const phases: Phase[] = [];
  if (p.prepareSeconds) phases.push({ kind: 'prepare', seconds: p.prepareSeconds, label: 'Preparado', round: 0, block: 1 });
  if (p.warmupSeconds > 0) phases.push({ kind: 'warmup', seconds: p.warmupSeconds, label: 'Calentamiento', round: 0, block: 1 });
  for (let b = 1; b <= p.blocks; b++) {
    for (let r = 1; r <= p.rounds; r++) {
      phases.push({ kind: 'work', seconds: p.workSeconds, label: 'Trabajo', round: r, block: b });
      const lastInBlock = r === p.rounds;
      if (!lastInBlock && p.restSeconds > 0) phases.push({ kind: 'rest', seconds: p.restSeconds, label: 'Descanso', round: r, block: b });
    }
    if (b < p.blocks && p.blockRestSeconds > 0) phases.push({ kind: 'block_rest', seconds: p.blockRestSeconds, label: 'Descanso entre bloques', round: 0, block: b });
  }
  if (p.cooldownSeconds > 0) phases.push({ kind: 'cooldown', seconds: p.cooldownSeconds, label: 'Vuelta a la calma', round: 0, block: p.blocks });
  return phases;
}
