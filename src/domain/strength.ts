import type { Exercise, SetKind, TrainingSet } from './types';

/** Load the set actually moved, in kg. Bodyweight and assisted exercises use the user's bodyweight. */
export function effectiveLoad(
  set: Pick<TrainingSet, 'weightKg' | 'assistKg'>,
  exercise: Pick<Exercise, 'bodyweight' | 'assisted'>,
  bodyweightKg: number | null,
): number {
  const added = set.weightKg ?? 0;
  if (exercise.assisted) {
    const bw = bodyweightKg ?? 0;
    return Math.max(0, bw - (set.assistKg ?? 0));
  }
  if (exercise.bodyweight) return (bodyweightKg ?? 0) + added;
  return added;
}

export function countsForVolume(kind: SetKind): boolean {
  return kind === 'working' || kind === 'drop';
}

/** Total volume (kg × reps) of completed working and drop sets. Warm-ups are excluded. */
export function sessionVolume(
  sets: TrainingSet[],
  exercises: Map<string, Pick<Exercise, 'bodyweight' | 'assisted' | 'timed'>>,
  bodyweightKg: number | null,
): number {
  let total = 0;
  for (const s of sets) {
    if (!s.completed || !countsForVolume(s.kind)) continue;
    const ex = exercises.get(s.exerciseId);
    if (!ex || ex.timed) continue;
    total += effectiveLoad(s, ex, bodyweightKg) * (s.reps ?? 0);
  }
  return Math.round(total * 10) / 10;
}

/** Epley estimate of one-repetition maximum; only meaningful up to ~12 reps. */
export function estimateOneRepMax(weightKg: number, reps: number): number | null {
  if (weightKg <= 0 || reps <= 0 || reps > 12) return null;
  if (reps === 1) return weightKg;
  return Math.round(weightKg * (1 + reps / 30) * 10) / 10;
}

export function roundToIncrement(kg: number, increment: number): number {
  return Math.round(kg / increment) * increment;
}

export interface ProgressionInput {
  mechanics: 'compound' | 'isolation';
  bodyweight: boolean;
  timed: boolean;
  repMin: number;
  repMax: number;
  targetRir: number;
  plannedSets: number;
  /** working sets from the most recent completed session of this exercise */
  lastWorkingSets: Pick<TrainingSet, 'weightKg' | 'reps' | 'rir' | 'completed'>[];
}

export type ProgressionSuggestion =
  | { type: 'first_time'; message: string }
  | { type: 'increase_weight'; fromKg: number; toKg: number; reps: number; message: string }
  | { type: 'add_reps'; weightKg: number; targetReps: number; message: string }
  | { type: 'hold'; weightKg: number | null; message: string };

/**
 * Double progression.
 * 1. Add reps inside the range at the same load.
 * 2. When every planned working set reached the top of the range with the
 *    target RIR or more in reserve, suggest a small load increase.
 * The app only suggests; the user confirms or rejects (never automatic).
 */
export function suggestProgression(input: ProgressionInput): ProgressionSuggestion {
  const done = input.lastWorkingSets.filter((s) => s.completed && (s.reps ?? 0) > 0);
  if (done.length === 0) {
    return { type: 'first_time', message: 'Primera vez: elige una carga que te deje unas 2 repeticiones en reserva.' };
  }
  const weights = done.map((s) => s.weightKg ?? 0);
  const workingWeight = Math.max(...weights);
  const atTop = done.filter((s) => (s.weightKg ?? 0) >= workingWeight && (s.reps ?? 0) >= input.repMax);
  const enoughSets = done.length >= input.plannedSets;
  const rirKnown = done.every((s) => s.rir !== null && s.rir !== undefined);
  const rirOk = !rirKnown || done.every((s) => (s.rir ?? 0) >= Math.max(0, input.targetRir - 1));
  const unit = input.timed ? 's' : 'reps';

  if (input.timed) {
    if (atTop.length === done.length && enoughSets) {
      return { type: 'hold', weightKg: null, message: `Has llegado a ${input.repMax} s en todas las series. Puedes añadir dificultad o tiempo.` };
    }
    return { type: 'add_reps', weightKg: workingWeight, targetReps: input.repMax, message: `Intenta acercarte a ${input.repMax} ${unit}.` };
  }

  if (atTop.length === done.length && enoughSets && rirOk && !(input.bodyweight && workingWeight === 0)) {
    const increment = input.mechanics === 'compound' ? (workingWeight >= 40 ? 2.5 : 2) : workingWeight >= 20 ? 2 : 1;
    const toKg = roundToIncrement(workingWeight + increment, 0.5);
    return {
      type: 'increase_weight',
      fromKg: workingWeight,
      toKg,
      reps: input.repMin,
      message: `Completaste ${input.repMax} reps en todas las series con RIR adecuado. Sugerencia: ${toKg} kg a ${input.repMin} reps.`,
    };
  }

  if (!rirOk) {
    return { type: 'hold', weightKg: workingWeight, message: 'La última vez llegaste cerca del fallo. Mantén la carga y busca la misma calidad con más reserva.' };
  }

  const bestReps = Math.max(...done.map((s) => s.reps ?? 0));
  const target = Math.min(input.repMax, Math.max(input.repMin, bestReps + 1));
  return {
    type: 'add_reps',
    weightKg: workingWeight,
    targetReps: target,
    message: `Mantén ${workingWeight} kg y busca ${target} reps antes de subir carga.`,
  };
}

/** Compares two sessions' volume for the same exercise or the whole session. */
export function percentChange(current: number, previous: number): number | null {
  if (!previous) return null;
  return Math.round(((current - previous) / previous) * 1000) / 10;
}
