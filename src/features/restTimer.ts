import { create } from 'zustand';
import { clearActive, getActive, setActive } from '../db/repos/core';
import { adjustCountdown, countdownRemaining, pauseCountdown, resumeCountdown, startCountdown, type CountdownState } from '../domain/timers';
import { cancelCues, notifyHaptic, playCue, scheduleCues } from '../services/feedback';

/**
 * Rest timer between sets. Stored as an absolute end time, persisted, and
 * mirrored by a local notification so it still rings with the phone locked.
 */
interface RestState {
  c: CountdownState | null;
  label: string;
  firedFor: number | null;
  start: (seconds: number, label: string) => Promise<void>;
  adjust: (delta: number) => Promise<void>;
  toggle: () => Promise<void>;
  skip: () => Promise<void>;
  restore: () => Promise<void>;
  tick: (now: number) => void;
}

const KEY = 'rest';

async function schedule(c: CountdownState, label: string) {
  const ms = countdownRemaining(c, Date.now());
  if (c.endsAt === null || ms <= 0) return cancelCues(KEY);
  await scheduleCues(KEY, [{ inMs: ms, title: 'Descanso terminado', body: label ? `Siguiente: ${label}` : 'Vuelve a la serie.', cue: 'rest' }]);
}

export const useRest = create<RestState>((set, get) => ({
  c: null,
  label: '',
  firedFor: null,
  start: async (seconds, label) => {
    if (seconds <= 0) return;
    const c = startCountdown(Date.now(), seconds);
    set({ c, label, firedFor: null });
    await setActive(KEY, { c, label });
    await schedule(c, label);
  },
  adjust: async (delta) => {
    const cur = get().c;
    if (!cur) return;
    const c = adjustCountdown(cur, Date.now(), delta);
    set({ c, firedFor: null });
    await setActive(KEY, { c, label: get().label });
    await schedule(c, get().label);
  },
  toggle: async () => {
    const cur = get().c;
    if (!cur) return;
    const now = Date.now();
    const c = cur.endsAt === null ? resumeCountdown(cur, now) : pauseCountdown(cur, now);
    set({ c });
    await setActive(KEY, { c, label: get().label });
    await schedule(c, get().label);
  },
  skip: async () => {
    set({ c: null, firedFor: null });
    await clearActive(KEY);
    await cancelCues(KEY);
  },
  restore: async () => {
    const saved = await getActive<{ c: CountdownState; label: string }>(KEY);
    if (saved && countdownRemaining(saved.c, Date.now()) > 0) set({ c: saved.c, label: saved.label });
    else if (saved) await clearActive(KEY);
  },
  tick: (now) => {
    const { c, firedFor } = get();
    if (!c || c.endsAt === null) return;
    if (countdownRemaining(c, now) <= 0 && firedFor !== c.endsAt) {
      set({ firedFor: c.endsAt });
      void playCue('rest');
      notifyHaptic('success');
      void cancelCues(KEY);
      setTimeout(() => {
        if (get().c?.endsAt === c.endsAt) void get().skip();
      }, 2500);
    }
  },
}));
