import { useCallback, useEffect, useState } from 'react';
import { clearActive, getActive, setActive } from '../db/repos/core';
import { elapsedMs, newStopwatch, pauseStopwatch, resumeStopwatch, type StopwatchState } from '../domain/timers';
import { useNow } from '../state/useQuery';

/** Persisted stopwatch (survives locking and app restarts) for log-style activities. */
export function useStopwatch(key: string) {
  const [sw, setSw] = useState<StopwatchState | null>(null);
  const [meta, setMeta] = useState<Record<string, unknown>>({});
  const now = useNow(!!sw?.runningSince, 500);

  useEffect(() => {
    void getActive<{ sw: StopwatchState; meta: Record<string, unknown> }>(key).then((v) => {
      if (v) {
        setSw(v.sw);
        setMeta(v.meta ?? {});
      }
    });
  }, [key]);

  const save = useCallback((next: StopwatchState | null, m = meta) => {
    setSw(next);
    if (next) void setActive(key, { sw: next, meta: m });
    else void clearActive(key);
  }, [key, meta]);

  return {
    running: !!sw?.runningSince,
    started: !!sw,
    seconds: sw ? Math.floor(elapsedMs(sw, now) / 1000) : 0,
    meta,
    start: (m: Record<string, unknown> = {}) => {
      setMeta(m);
      save(newStopwatch(Date.now()), m);
    },
    toggle: () => sw && save(sw.runningSince ? pauseStopwatch(sw, Date.now()) : resumeStopwatch(sw, Date.now())),
    reset: () => save(null),
  };
}
