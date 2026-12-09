/**
 * One-shot result channel between a picker screen and the screen that opened it
 * (Expo Router has no built-in "return value" for pushed screens).
 */
type Callback = (exerciseId: string) => void;
let pending: Callback | null = null;

export function awaitExercisePick(cb: Callback) {
  pending = cb;
}

export function deliverExercisePick(exerciseId: string): boolean {
  const cb = pending;
  pending = null;
  if (!cb) return false;
  cb(exerciseId);
  return true;
}

export function hasPendingPick() {
  return pending !== null;
}
