import { router } from 'expo-router';
import { findInProgress, startStrengthSession } from '../db/repos/sessions';
import { getSport } from '../domain/sports';
import type { PlannedActivity } from '../domain/types';

/** Single entry point to begin any activity, from a plan entry or the Train hub. */
export async function startActivity(sportId: string, opts: { plannedId?: string | null; routineId?: string | null; title?: string } = {}) {
  const sport = getSport(sportId);
  const planned = opts.plannedId ?? '';
  if (sport.category === 'strength') {
    const open = (await findInProgress()).find((s) => s.category === 'strength');
    const id = open?.id ?? (await startStrengthSession({ routineId: opts.routineId ?? null, plannedId: opts.plannedId ?? null, title: opts.title }));
    router.push({ pathname: '/train/strength/session', params: { id } });
    return;
  }
  if (sport.gps) {
    router.push({ pathname: '/train/gps/setup', params: { sport: sportId, plannedId: planned } });
    return;
  }
  if (sport.category === 'combat') {
    router.push({ pathname: '/train/combat', params: { sport: sportId, plannedId: planned } });
    return;
  }
  if (sportId === 'hiit') {
    router.push({ pathname: '/train/hiit', params: { plannedId: planned } });
    return;
  }
  if (sport.category === 'cardio') {
    router.push({ pathname: '/train/cardio', params: { sport: sportId, plannedId: planned } });
    return;
  }
  if (sport.category === 'recovery') {
    router.push({ pathname: '/train/recovery', params: { sport: sportId, plannedId: planned } });
    return;
  }
  if (sportId.startsWith('custom:')) {
    router.push({ pathname: '/train/custom/log', params: { id: sportId.slice(7), plannedId: planned } });
  }
}

export function startPlanned(p: PlannedActivity) {
  return startActivity(p.sportId, { plannedId: p.id, routineId: p.routineId, title: p.title });
}

/** Where an in-progress session lives, to resume it. */
export function resumeRoute(s: { id: string; category: string; sportId: string }) {
  if (s.category === 'strength') return { pathname: '/train/strength/session' as const, params: { id: s.id } };
  if (getSport(s.sportId).gps) return { pathname: '/train/gps/live' as const, params: {} };
  if (s.category === 'combat') return { pathname: '/train/combat' as const, params: {} };
  if (s.sportId === 'hiit') return { pathname: '/train/hiit' as const, params: {} };
  return null;
}
