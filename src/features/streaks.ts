import { getDb } from '../db/client';
import { buildDayMap, computeStreak, mergePair, type DayMap, type Streak } from '../domain/streak';
import { addDays, dateOfMillis, rangeMillis, todayISO } from '../domain/time';
import type { ISODate } from '../domain/types';
import { fetchActivity, publishActivity, type Friend } from '../services/social/api';

/** How far back streaks are computed and mirrored to the server. */
const WINDOW_DAYS = 400;
const SYNC_DAYS = 60;

/** Day map from this device: completed sessions and planned rest days. Works offline. */
export async function localDayMap(today: ISODate = todayISO()): Promise<DayMap> {
  const db = await getDb();
  const from = addDays(today, -WINDOW_DAYS);
  const [a, b] = rangeMillis(from, today);
  const sessions = await db.getAllAsync<{ started_at: number }>("SELECT started_at FROM training_sessions WHERE status = 'completed' AND started_at BETWEEN ? AND ?", a, b);
  const rest = await db.getAllAsync<{ date: string }>('SELECT date FROM planned_activities WHERE is_rest = 1 AND date BETWEEN ? AND ?', from, today);
  return buildDayMap(
    sessions.map((s) => dateOfMillis(s.started_at)),
    rest.map((r) => r.date),
    today,
  );
}

export async function myStreak(today: ISODate = todayISO()): Promise<Streak> {
  return computeStreak(await localDayMap(today), today);
}

/** Mirrors the last weeks to the server so friends see your streak. Only dates and train/rest leave the device. */
export async function syncMyActivity(today: ISODate = todayISO()) {
  const map = await localDayMap(today);
  await publishActivity(map, addDays(today, -SYNC_DAYS), today);
}

export interface FriendStreaks {
  friend: Friend;
  theirs: Streak;
  pair: Streak;
}

/** Each friend's own streak and the streak you share (only days since you became friends). */
export async function friendStreaks(friends: Friend[], today: ISODate = todayISO()): Promise<FriendStreaks[]> {
  if (!friends.length) return [];
  const mine = await localDayMap(today);
  const maps = await fetchActivity(
    friends.map((f) => f.id),
    addDays(today, -WINDOW_DAYS),
  );
  return friends.map((f) => {
    const theirs = maps[f.id] ?? {};
    const since = dateOfMillis(Date.parse(f.friendSince));
    return { friend: f, theirs: computeStreak(theirs, today), pair: computeStreak(mergePair(mine, theirs), today, since) };
  });
}

export type { Streak };
