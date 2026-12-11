/**
 * Minimal change bus: repositories announce writes, hooks re-query.
 * Works outside React too (the background GPS task emits on it).
 */
export type ChangeTopic =
  | 'profile'
  | 'settings'
  | 'sessions'
  | 'plan'
  | 'routines'
  | 'exercises'
  | 'gps'
  | 'body'
  | 'goals'
  | 'custom'
  | 'records'
  | 'social'
  | 'coach'
  | 'claude'
  | 'all';

type Listener = (topic: ChangeTopic) => void;
const listeners = new Set<Listener>();

export function notifyChange(topic: ChangeTopic) {
  for (const l of [...listeners]) {
    try {
      l(topic);
    } catch {
      // a broken listener must never break a write
    }
  }
}

export function onChange(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
