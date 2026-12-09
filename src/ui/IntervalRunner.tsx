import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { Pause, Play, SkipForward, Square } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { AppState, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { setActive } from '../db/repos/core';
import { fmtDuration } from '../domain/format';
import { elapsedMs, pauseStopwatch, positionAt, programDuration, resumeStopwatch, upcomingTransitions, type Phase, type StopwatchState } from '../domain/timers';
import { cancelCues, notifyHaptic, playCue, scheduleCues, tap } from '../services/feedback';
import { useApp } from '../state/app';
import { useNow } from '../state/useQuery';
import { Ring } from './charts';
import { IconButton, Press, Row, T } from './primitives';
import { useTheme } from './theme/ThemeProvider';
import { neu, space } from './theme/tokens';

export interface IntervalRun {
  sessionId: string;
  title: string;
  program: Phase[];
  stopwatch: StopwatchState;
  meta?: Record<string, unknown>;
}

/**
 * Full-screen interval timer used by Boxing and HIIT.
 * Time comes from timestamps (exact after locking); the bell for each phase
 * change is played live and also scheduled as a local notification while the
 * app is in the background.
 */
export function IntervalRunner({ run, storageKey, onFinish, onDiscard }: { run: IntervalRun; storageKey: string; onFinish: (completedWork: number, activeSeconds: number) => void; onDiscard: () => void }) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const keepAwake = useApp((s) => s.settings.keepScreenAwake);
  const [sw, setSw] = useState(run.stopwatch);
  const now = useNow(sw.runningSince !== null, 200);
  const elapsed = elapsedMs(sw, now);
  const pos = positionAt(run.program, elapsed);
  const total = programDuration(run.program) * 1000;
  const lastIndex = useRef(pos.index);
  const lastBeep = useRef(-1);
  const finished = useRef(false);
  const workTotal = run.program.filter((p) => p.kind === 'work').length;
  const paused = sw.runningSince === null;

  const persist = (next: StopwatchState) => {
    setSw(next);
    void setActive(storageKey, { ...run, stopwatch: next });
  };

  // Cues for phase changes that happen while the app is in the background.
  const scheduleAhead = (state: StopwatchState) => {
    if (state.runningSince === null) return void cancelCues(storageKey);
    const ups = upcomingTransitions(run.program, elapsedMs(state, Date.now()));
    void scheduleCues(
      storageKey,
      ups.map((u) => ({
        inMs: u.inMs,
        title: u.next ? (u.next.kind === 'work' ? u.next.label : u.next.label) : 'Sesión completada',
        body: u.next ? `${fmtDuration(u.next.seconds)}` : run.title,
        cue: u.next?.kind === 'work' || !u.next ? 'bell' : 'rest',
      })),
    );
  };

  useEffect(() => {
    scheduleAhead(sw);
    const sub = AppState.addEventListener('change', (st) => {
      if (st === 'active') void cancelCues(storageKey);
      else scheduleAhead(sw);
    });
    return () => sub.remove();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sw]);

  useEffect(() => {
    if (!keepAwake) return;
    void activateKeepAwakeAsync('intervals').catch(() => {});
    return () => void deactivateKeepAwake('intervals').catch(() => {});
  }, [keepAwake]);

  // Live cues: bell on work start/end, beeps for the last 3 seconds.
  useEffect(() => {
    if (paused) return;
    if (pos.index !== lastIndex.current) {
      const prev = run.program[lastIndex.current];
      lastIndex.current = pos.index;
      if (pos.finished) {
        void playCue('bell');
        notifyHaptic('success');
      } else if (pos.phase?.kind === 'work' || prev?.kind === 'work') {
        void playCue('bell');
        tap('heavy');
      } else {
        void playCue('rest');
        tap('medium');
      }
    }
    const secLeft = Math.ceil(pos.remainingMs / 1000);
    if (!pos.finished && secLeft <= 3 && secLeft >= 1 && lastBeep.current !== pos.index * 10 + secLeft) {
      lastBeep.current = pos.index * 10 + secLeft;
      void playCue('beep');
    }
    if (pos.finished && !finished.current) {
      finished.current = true;
      void cancelCues(storageKey);
      onFinish(pos.completedWorkPhases, Math.round(Math.min(elapsed, total) / 1000));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [now]);

  const toggle = () => {
    const t = Date.now();
    persist(paused ? resumeStopwatch(sw, t) : pauseStopwatch(sw, t));
  };

  const skip = () => {
    if (pos.finished || !pos.phase) return;
    // Jump to the next phase by banking the remaining time of this one.
    const next: StopwatchState = { accumulatedMs: sw.accumulatedMs + pos.remainingMs, runningSince: sw.runningSince };
    persist(next);
  };

  const stop = () => {
    const done = pos.completedWorkPhases + (pos.phase?.kind === 'work' && pos.phaseElapsedMs / (pos.phase.seconds * 1000) >= 0.5 ? 1 : 0);
    finished.current = true;
    void cancelCues(storageKey);
    if (done === 0 && elapsed < 60000) onDiscard();
    else onFinish(done, Math.round(elapsed / 1000));
  };

  const phase = pos.phase;
  const isWork = phase?.kind === 'work';
  const color = isWork ? c.accent : phase?.kind === 'prepare' ? c.warning : c.positive;
  const ratio = phase ? pos.remainingMs / (phase.seconds * 1000) : 0;
  const roundLabel = phase && phase.round > 0 ? (run.program.some((p) => p.block > 1) ? `Bloque ${phase.block} · ronda ${phase.round}` : `Round ${phase.round} de ${workTotal}`) : '';
  const next = pos.index >= 0 ? run.program[pos.index + 1] : null;
  const ringSize = 300;

  return (
    <View style={{ flex: 1, backgroundColor: isWork && !paused ? c.ground : c.ground, paddingTop: insets.top + space.sm, paddingBottom: insets.bottom + space.lg, paddingHorizontal: space.margin }}>
      <Row justify="space-between">
        <View style={{ flex: 1 }}>
          <T v="label" tone="muted" numberOfLines={1}>{run.title}</T>
          <T v="meta" tone="muted" tabular>Total {fmtDuration(elapsed / 1000)} de {fmtDuration(total / 1000)}</T>
        </View>
        <Press onPress={stop} accessibilityRole="button" accessibilityLabel="Terminar" style={[{ height: 44, paddingHorizontal: 16, borderRadius: 22, flexDirection: 'row', alignItems: 'center', gap: 6 }, neu(c, 'raised', 4)]}>
          <Square size={14} color={c.ink} fill={c.ink} />
          <T v="label">Terminar</T>
        </Press>
      </Row>

      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }} accessible accessibilityLiveRegion="polite" accessibilityLabel={`${phase?.label ?? 'Completado'}. Quedan ${Math.ceil(pos.remainingMs / 1000)} segundos`}>
        <View style={[{ width: ringSize + 28, height: ringSize + 28, borderRadius: (ringSize + 28) / 2, alignItems: 'center', justifyContent: 'center' }, neu(c, 'raised', 12)]}>
          <View style={[{ position: 'absolute', width: ringSize, height: ringSize, borderRadius: ringSize / 2 }, neu(c, 'inset', 6)]} />
          <View style={{ position: 'absolute' }}>
            <Ring size={ringSize} stroke={12} ratio={ratio} color={color} track="transparent" />
          </View>
          <T v="heading" color={color}>{pos.finished ? 'Completado' : phase?.label}</T>
          <T v="figureXL" style={{ fontSize: 84, lineHeight: 88, letterSpacing: -3 }}>
            {fmtDuration(Math.ceil(pos.remainingMs / 1000))}
          </T>
          <T v="label" tone="muted">{paused ? 'En pausa' : roundLabel}</T>
        </View>
        <T v="label" tone="ink2" style={{ marginTop: space.xl }}>
          {next ? `Después: ${next.label} · ${fmtDuration(next.seconds)}` : pos.finished ? '' : 'Última fase'}
        </T>
      </View>

      <Row gap={space.md} justify="center">
        <IconButton size={64} tone="raised" label="Saltar fase" icon={<SkipForward size={24} color={c.ink} />} onPress={skip} disabled={pos.finished} />
        <Press onPress={toggle} accessibilityRole="button" accessibilityLabel={paused ? 'Reanudar' : 'Pausar'} haptic="medium" style={[{ width: 96, height: 96, borderRadius: 48, alignItems: 'center', justifyContent: 'center' }, paused ? { backgroundColor: c.accent, boxShadow: `-5px -5px 12px ${c.light}, 6px 6px 14px ${c.shade}` } : neu(c, 'raised', 7)]}>
          {paused ? <Play size={36} color={c.onAccent} fill={c.onAccent} /> : <Pause size={36} color={c.accent} fill={c.accent} />}
        </Press>
        <View style={{ width: 64 }} />
      </Row>
    </View>
  );
}
