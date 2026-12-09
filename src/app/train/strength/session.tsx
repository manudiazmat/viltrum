import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { router, useLocalSearchParams } from 'expo-router';
import { Check, ChevronLeft, ChevronRight, Lightbulb, MoreHorizontal, Pause, Play, Plus, X } from 'lucide-react-native';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ActionSheetIOS, Alert, KeyboardAvoidingView, Platform, ScrollView, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { clearActive, getActive, setActive } from '../../../db/repos/core';
import {
  addExerciseToSession,
  addSet,
  completeSession,
  deleteSet,
  discardSession,
  getSession,
  getStrengthBlocks,
  removeSessionExercise,
  updateSession,
  updateSet,
  type StrengthExerciseBlock,
} from '../../../db/repos/sessions';
import { exerciseMap } from '../../../db/repos/library';
import { fmtDuration, fmtKg, fmtNumber, parseDecimal } from '../../../domain/format';
import { suggestProgression } from '../../../domain/strength';
import { elapsedMs, newStopwatch, pauseStopwatch, resumeStopwatch, type StopwatchState } from '../../../domain/timers';
import type { SetKind, TrainingSet } from '../../../domain/types';
import { useRest } from '../../../features/restTimer';
import { awaitExercisePick } from '../../../state/picker';
import { useApp } from '../../../state/app';
import { useNow, useQuery } from '../../../state/useQuery';
import { notifyHaptic } from '../../../services/feedback';
import { Button, Card, Chip, IconButton, Press, Row, Spacer, T } from '../../../ui/primitives';
import { RestBar } from '../../../ui/RestBar';
import { ErrorState, Skeleton } from '../../../ui/states';
import { useTheme } from '../../../ui/theme/ThemeProvider';
import { neu, radius, space, type } from '../../../ui/theme/tokens';

const KIND_LABEL: Record<SetKind, string> = { warmup: 'C', working: '', drop: 'D' };

export default function StrengthSession() {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const { id, edit } = useLocalSearchParams<{ id: string; edit?: string }>();
  const editing = edit === '1';
  const settings = useApp((s) => s.settings);
  const q = useQuery(async () => ({ session: await getSession(id), blocks: await getStrengthBlocks(id) }), [id], ['sessions']);
  const [idx, setIdx] = useState(0);
  const [sw, setSw] = useState<StopwatchState | null>(null);
  const [dismissed, setDismissed] = useState<Record<string, boolean>>({});
  const startRest = useRest((s) => s.start);
  const restoreRest = useRest((s) => s.restore);
  const now = useNow(!!sw?.runningSince, 1000);
  const swKey = `strength:${id}`;

  // Stopwatch: restored from storage so it survives locking or killing the app.
  useEffect(() => {
    void (async () => {
      if (editing) return;
      const saved = await getActive<StopwatchState>(swKey);
      const s = await getSession(id);
      const st = saved ?? newStopwatch(s?.startedAt ?? Date.now());
      if (!saved) await setActive(swKey, st);
      setSw(st);
      if (s?.data.kind === 'strength') setIdx(s.data.currentExerciseIndex ?? 0);
      await restoreRest();
    })();
  }, [id, swKey, restoreRest, editing]);

  useEffect(() => {
    if (!settings.keepScreenAwake) return;
    void activateKeepAwakeAsync('strength').catch(() => {});
    return () => {
      void deactivateKeepAwake('strength').catch(() => {});
    };
  }, [settings.keepScreenAwake]);

  const blocks = q.data?.blocks ?? [];
  const session = q.data?.session;
  const cur = blocks[Math.min(idx, Math.max(0, blocks.length - 1))];
  const paused = sw ? sw.runningSince === null : false;

  const goTo = (i: number) => {
    setIdx(i);
    if (session?.data.kind === 'strength') void updateSession(id, { data: { ...session.data, currentExerciseIndex: i } });
  };

  const togglePause = async () => {
    if (!sw) return;
    const next = paused ? resumeStopwatch(sw, Date.now()) : pauseStopwatch(sw, Date.now());
    setSw(next);
    await setActive(swKey, next);
    await updateSession(id, { status: paused ? 'in_progress' : 'paused' });
  };

  const onSetDone = async (b: StrengthExerciseBlock, set: TrainingSet) => {
    notifyHaptic('success');
    if (editing) return;
    // Superset: jump to the partner exercise without resting.
    const i = blocks.indexOf(b);
    const group = b.sessionExercise.supersetGroup;
    if (group) {
      const partners = blocks.map((x, j) => ({ x, j })).filter(({ x }) => x.sessionExercise.supersetGroup === group);
      const pos = partners.findIndex((p) => p.j === i);
      const nextPartner = partners[(pos + 1) % partners.length];
      const lastInRound = pos === partners.length - 1;
      if (!lastInRound && nextPartner && nextPartner.x.sets.some((s) => !s.completed)) {
        goTo(nextPartner.j);
        return;
      }
      if (lastInRound && partners[0].x.sets.some((s) => !s.completed)) {
        await startRest(b.sessionExercise.restSeconds || settings.defaultRestSeconds, partners[0].x.exercise.name);
        goTo(partners[0].j);
        return;
      }
    }
    const remaining = b.sets.filter((s) => !s.completed && s.id !== set.id);
    const nextLabel = remaining.length ? `${b.exercise.name}, serie ${remaining[0].setIndex + 1}` : blocks[i + 1]?.exercise.name ?? '';
    const restS = set.kind === 'warmup' ? Math.min(60, b.sessionExercise.restSeconds) : b.sessionExercise.restSeconds || settings.defaultRestSeconds;
    await startRest(restS, nextLabel);
  };

  const finish = () => {
    if (editing) {
      router.back();
      return;
    }
    const done = blocks.flatMap((b) => b.sets).filter((s) => s.completed).length;
    if (!done) {
      Alert.alert('Sin series completadas', '¿Descartar esta sesión?', [
        { text: 'Seguir entrenando', style: 'cancel' },
        { text: 'Descartar', style: 'destructive', onPress: discard },
      ]);
      return;
    }
    Alert.alert('Terminar sesión', `${done} series completadas. Las series sin marcar no cuentan.`, [
      { text: 'Seguir', style: 'cancel' },
      {
        text: 'Terminar',
        onPress: async () => {
          const ms = sw ? elapsedMs(sw, Date.now()) : 0;
          await useRest.getState().skip();
          await completeSession(id, { durationSeconds: Math.round(ms / 1000), endedAt: Date.now() });
          await clearActive(swKey);
          router.replace({ pathname: '/session/finish', params: { id } });
        },
      },
    ]);
  };

  const discard = async () => {
    await useRest.getState().skip();
    await clearActive(swKey);
    await discardSession(id);
    router.back();
  };

  const addExercise = () => {
    awaitExercisePick(async (exerciseId) => {
      const m = await exerciseMap();
      const e = m.get(exerciseId);
      const compound = e?.mechanics === 'compound';
      await addExerciseToSession(id, exerciseId, { sets: 3, repMin: e?.timed ? 30 : compound ? 6 : 10, repMax: e?.timed ? 45 : compound ? 10 : 15, targetRir: compound ? 2 : 1.5, restSeconds: compound ? 150 : 90 });
      setTimeout(() => goTo(blocks.length), 200);
    });
    router.push({ pathname: '/train/exercises', params: { pick: '1' } });
  };

  const totalDone = blocks.reduce((a, b) => a + b.sets.filter((s) => s.completed).length, 0);
  const totalSets = blocks.reduce((a, b) => a + b.sets.length, 0);

  if (q.error) return <View style={{ flex: 1, backgroundColor: c.ground, padding: space.margin, paddingTop: insets.top + 20 }}><ErrorState error={q.error} onRetry={q.reload} /></View>;

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: c.ground }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      {/* Header: title, session clock, pause, finish */}
      <View style={{ paddingTop: insets.top + space.xs, paddingHorizontal: space.margin, paddingBottom: space.sm, backgroundColor: c.ground }}>
        <Row justify="space-between">
          <IconButton label="Más opciones" icon={<MoreHorizontal size={20} color={c.ink} />} onPress={() => Alert.alert(session?.title ?? 'Sesión', 'La sesión se guarda automáticamente.', [{ text: 'Añadir ejercicio', onPress: addExercise }, { text: 'Descartar sesión', style: 'destructive', onPress: () => Alert.alert('Descartar', 'Se borrará esta sesión y sus series.', [{ text: 'Cancelar', style: 'cancel' }, { text: 'Descartar', style: 'destructive', onPress: discard }]) }, { text: 'Salir (sigue en curso)', onPress: () => router.back() }, { text: 'Cancelar', style: 'cancel' }])} />
          <View style={{ alignItems: 'center', flex: 1 }}>
            <T v="label" tone="muted" numberOfLines={1}>
              {session?.title ?? 'Fuerza'} · {totalDone}/{totalSets} series
            </T>
            {editing ? (
              <T v="subheading">Editando series</T>
            ) : (
              <T v="figureM" color={paused ? c.muted : c.ink} accessibilityLabel={`Tiempo de sesión ${fmtDuration(sw ? elapsedMs(sw, now) / 1000 : 0)}`}>
                {fmtDuration(sw ? elapsedMs(sw, now) / 1000 : 0, true)}
              </T>
            )}
          </View>
          {editing ? (
            <IconButton label="Hecho" tone="accent" icon={<Check size={18} color={c.onAccent} />} onPress={() => router.back()} />
          ) : (
            <IconButton label={paused ? 'Reanudar' : 'Pausar'} icon={paused ? <Play size={18} color={c.ink} /> : <Pause size={18} color={c.ink} />} onPress={togglePause} />
          )}
        </Row>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingTop: space.sm }}>
          {blocks.map((b, i) => {
            const complete = b.sets.length > 0 && b.sets.every((s) => s.completed);
            return <Chip key={b.sessionExercise.id} label={`${i + 1}. ${b.exercise.name}`} selected={i === idx} onPress={() => goTo(i)} icon={complete ? <Check size={14} color={c.positive} /> : undefined} />;
          })}
          <Chip label="Añadir" icon={<Plus size={14} color={c.ink} />} onPress={addExercise} />
        </ScrollView>
      </View>

      <ScrollView contentContainerStyle={{ paddingHorizontal: space.margin, paddingBottom: insets.bottom + 220 }} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag">
        {!q.data ? <Skeleton h={420} /> : null}
        {q.data && !cur ? (
          <Card style={{ gap: space.sm }}>
            <T v="subheading">Entrenamiento libre</T>
            <T v="body" tone="ink2">Añade el primer ejercicio para empezar a registrar series.</T>
            <Button label="Añadir ejercicio" onPress={addExercise} style={{ alignSelf: 'flex-start' }} />
          </Card>
        ) : null}
        {cur ? <ExerciseBlock key={cur.sessionExercise.id} b={cur} dismissed={!!dismissed[cur.sessionExercise.id]} onDismiss={() => setDismissed((d) => ({ ...d, [cur.sessionExercise.id]: true }))} onSetDone={onSetDone} /> : null}
        {cur ? (
          <Row gap={space.xs} style={{ marginTop: space.lg }}>
            <Button label="Anterior" variant="quiet" icon={<ChevronLeft size={18} color={c.ink} />} onPress={() => goTo(Math.max(0, idx - 1))} disabled={idx === 0} style={{ flex: 1 }} />
            {idx < blocks.length - 1 ? (
              <Button label="Siguiente" variant="secondary" icon={<ChevronRight size={18} color={c.ink} />} onPress={() => goTo(idx + 1)} style={{ flex: 1 }} />
            ) : (
              <Button label={editing ? 'Hecho' : 'Terminar'} onPress={finish} style={{ flex: 1 }} />
            )}
          </Row>
        ) : null}
        {cur && idx < blocks.length - 1 && !editing ? <Button label="Terminar sesión" variant="ghost" onPress={finish} style={{ marginTop: space.sm }} /> : null}
      </ScrollView>
      {editing ? null : <RestBar />}
    </KeyboardAvoidingView>
  );
}

function ExerciseBlock({ b, dismissed, onDismiss, onSetDone }: { b: StrengthExerciseBlock; dismissed: boolean; onDismiss: () => void; onSetDone: (b: StrengthExerciseBlock, s: TrainingSet) => Promise<void> }) {
  const { c } = useTheme();
  const e = b.exercise;
  const se = b.sessionExercise;
  const unit = e.timed ? 's' : 'reps';
  const prevWorking = b.previous.filter((s) => s.kind === 'working');
  const suggestion = useMemo(
    () => suggestProgression({ mechanics: e.mechanics, bodyweight: e.bodyweight, timed: e.timed, repMin: se.repMin, repMax: se.repMax, targetRir: se.targetRir, plannedSets: b.sets.filter((s) => s.kind === 'working').length, lastWorkingSets: prevWorking }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [b.previous, se.repMin, se.repMax],
  );
  const loadLabel = e.assisted ? 'Asistencia' : e.bodyweight ? 'Lastre' : 'Peso';

  const applySuggestion = async () => {
    if (suggestion.type !== 'increase_weight') return;
    for (const s of b.sets) if (!s.completed && s.kind === 'working') await updateSet(s.id, { weightKg: suggestion.toKg });
    onDismiss();
  };

  const setMenu = (s: TrainingSet) => {
    const opts: { text: string; run: () => void; destructive?: boolean }[] = [
      { text: 'Marcar como calentamiento', run: () => updateSet(s.id, { kind: 'warmup' }) },
      { text: 'Marcar como efectiva', run: () => updateSet(s.id, { kind: 'working' }) },
      { text: 'Marcar como descarga', run: () => updateSet(s.id, { kind: 'drop' }) },
      { text: s.completed ? 'Desmarcar como hecha' : 'Marcar como hecha', run: () => updateSet(s.id, { completed: !s.completed }) },
      { text: 'Eliminar serie', run: () => deleteSet(s.id), destructive: true },
    ];
    if (Platform.OS === 'ios') {
      ActionSheetIOS.showActionSheetWithOptions({ options: [...opts.map((o) => o.text), 'Cancelar'], cancelButtonIndex: opts.length, destructiveButtonIndex: opts.length - 1, title: `Serie ${s.setIndex + 1}` }, (i) => opts[i]?.run());
    } else {
      Alert.alert(`Serie ${s.setIndex + 1}`, undefined, [...opts.map((o) => ({ text: o.text, onPress: o.run, style: o.destructive ? ('destructive' as const) : ('default' as const) })), { text: 'Cancelar', style: 'cancel' }]);
    }
  };

  return (
    <View style={{ gap: space.md }}>
      <View>
        <T v="title" accessibilityRole="header">{e.name}</T>
        <T v="label" tone="ink2" style={{ marginTop: 4 }}>
          {b.sets.filter((s) => s.kind === 'working').length} × {se.repMin}–{se.repMax} {unit}
          {e.unilateral ? ' por lado' : ''} · RIR {fmtNumber(se.targetRir, se.targetRir % 1 ? 1 : 0)} · descanso {fmtDuration(se.restSeconds)}
          {se.supersetGroup ? ` · superserie ${se.supersetGroup}` : ''}
        </T>
        <T v="meta" tone="muted" style={{ marginTop: 4 }}>
          {prevWorking.length ? `Última vez: ${prevWorking.map((s) => `${e.bodyweight && !s.weightKg ? 'PC' : fmtKg(s.weightKg)}${e.bodyweight || e.assisted ? '' : ' kg'} × ${s.reps ?? s.durationSeconds ?? '—'}`).join(' · ')}` : 'Sin registros anteriores de este ejercicio.'}
        </T>
      </View>

      {!dismissed && suggestion.type !== 'hold' ? (
        <Card tone="raised" pad={space.md} style={{ gap: space.sm }}>
          <Row gap={8} align="flex-start">
            <Lightbulb size={18} color={suggestion.type === 'increase_weight' ? c.accent : c.ink2} style={{ marginTop: 2 }} />
            <T v="label" style={{ flex: 1 }}>{suggestion.message}</T>
            <Press haptic={false} onPress={onDismiss} accessibilityRole="button" accessibilityLabel="Descartar sugerencia" hitSlop={10}>
              <X size={18} color={c.muted} />
            </Press>
          </Row>
          {suggestion.type === 'increase_weight' ? (
            <Row gap={space.xs}>
              <Button label={`Usar ${fmtKg(suggestion.toKg)} kg`} onPress={applySuggestion} />
              <Button label="Mantener" variant="quiet" onPress={onDismiss} />
            </Row>
          ) : null}
        </Card>
      ) : null}

      <View>
        <Row gap={8} style={{ paddingHorizontal: 4, marginBottom: 6 }}>
          <T v="micro" tone="muted" style={{ width: 34 }}>Serie</T>
          <T v="micro" tone="muted" style={{ flex: 1 }}>{loadLabel} (kg)</T>
          <T v="micro" tone="muted" style={{ flex: 1 }}>{e.timed ? 'Segundos' : 'Reps'}</T>
          <T v="micro" tone="muted" style={{ width: 64 }}>RIR</T>
          <View style={{ width: 52 }} />
        </Row>
        <View style={{ gap: 8 }}>
          {b.sets.map((s, i) => (
            <SetRow key={s.id} s={s} n={b.sets.slice(0, i + 1).filter((x) => x.kind === s.kind).length} timed={e.timed} placeholderReps={`${se.repMin}–${se.repMax}`} prev={prevWorking[i]} fallbackKg={[...b.sets.slice(0, i)].reverse().find((x) => x.weightKg !== null && x.kind === s.kind)?.weightKg ?? prevWorking[i]?.weightKg ?? null} onDone={() => onSetDone(b, s)} onMenu={() => setMenu(s)} />
          ))}
        </View>
      </View>
      <Row gap={space.xs} style={{ flexWrap: 'wrap' }}>
        <Button label="Serie" variant="quiet" icon={<Plus size={16} color={c.ink} />} onPress={() => addSet(se.id, 'working')} />
        <Button label="Calentamiento" variant="quiet" icon={<Plus size={16} color={c.ink} />} onPress={() => addSet(se.id, 'warmup')} />
        <Button label="Descarga" variant="quiet" icon={<Plus size={16} color={c.ink} />} onPress={() => addSet(se.id, 'drop')} />
      </Row>
      {se.notes || e.notes ? <T v="meta" tone="muted">{se.notes || e.notes}</T> : null}
      <Button label="Quitar ejercicio de la sesión" variant="ghost" onPress={() => Alert.alert('Quitar ejercicio', `¿Quitar ${e.name} y sus series de esta sesión?`, [{ text: 'Cancelar', style: 'cancel' }, { text: 'Quitar', style: 'destructive', onPress: () => removeSessionExercise(se.id) }])} />
    </View>
  );
}

function SetRow({ s, n, timed, placeholderReps, prev, fallbackKg, onDone, onMenu }: { s: TrainingSet; n: number; timed: boolean; placeholderReps: string; prev?: TrainingSet; fallbackKg: number | null; onDone: () => void; onMenu: () => void }) {
  const { c } = useTheme();
  const [w, setW] = useState(s.weightKg !== null ? fmtKg(s.weightKg) : '');
  const [r, setR] = useState(timed ? (s.durationSeconds ? String(s.durationSeconds) : '') : s.reps !== null ? String(s.reps) : '');
  const [rir, setRir] = useState<number | null>(s.rir);
  const repsRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  useEffect(() => {
    setW(s.weightKg !== null ? fmtKg(s.weightKg) : '');
  }, [s.weightKg]);

  const commit = (patch: Partial<TrainingSet> = {}) =>
    updateSet(s.id, {
      weightKg: parseDecimal(w),
      ...(timed ? { durationSeconds: parseDecimal(r), reps: parseDecimal(r) ? 1 : null } : { reps: parseDecimal(r) }),
      rir,
      ...patch,
    });

  const check = async () => {
    if (s.completed) return commit({ completed: false });
    let reps = r;
    let kg = w;
    if (!kg.trim() && fallbackKg !== null) {
      // Same load as the previous set unless the user typed another.
      kg = fmtKg(fallbackKg);
      setW(kg);
    }
    if (!reps.trim()) {
      // An empty reps field takes the bottom of the range: one tap logs a set done as planned.
      reps = placeholderReps.split('–')[0];
      setR(reps);
    }
    await updateSet(s.id, { weightKg: parseDecimal(kg), ...(timed ? { durationSeconds: parseDecimal(reps), reps: 1 } : { reps: parseDecimal(reps) }), rir, completed: true });
    onDone();
  };

  const cellStyle = { flex: 1, minWidth: 0, height: 52, borderRadius: radius.sm, ...neu(c, 'inset', 3), color: c.ink, fontFamily: type.figureS.fontFamily, fontSize: 20, textAlign: 'center' as const, fontVariant: ['tabular-nums' as const] };
  const kind = KIND_LABEL[s.kind];
  return (
    <Row gap={8} style={{ opacity: s.completed ? 0.92 : 1 }}>
      <Press haptic={false} onLongPress={onMenu} onPress={onMenu} accessibilityRole="button" accessibilityLabel={`Serie ${n}${s.kind === 'warmup' ? ', calentamiento' : s.kind === 'drop' ? ', descarga' : ''}. Opciones`} style={{ width: 34, height: 52, alignItems: 'center', justifyContent: 'center' }}>
        <T v="figureS" tone={kind ? 'muted' : 'ink'}>{kind ? `${kind}${n}` : n}</T>
      </Press>
      <TextInput
        value={w}
        onChangeText={setW}
        onEndEditing={() => commit()}
        keyboardType="decimal-pad"
        placeholder={fallbackKg !== null ? fmtKg(fallbackKg) : '—'}
        placeholderTextColor={c.muted}
        selectTextOnFocus
        returnKeyType="next"
        onSubmitEditing={() => repsRef.current?.focus()}
        accessibilityLabel={`Serie ${n}, kilos`}
        selectionColor={c.accent}
        style={cellStyle}
      />
      <TextInput
        ref={repsRef}
        value={r}
        onChangeText={setR}
        onEndEditing={() => commit()}
        keyboardType="number-pad"
        placeholder={placeholderReps}
        placeholderTextColor={c.muted}
        selectTextOnFocus
        accessibilityLabel={`Serie ${n}, ${timed ? 'segundos' : 'repeticiones'}`}
        selectionColor={c.accent}
        style={cellStyle}
      />
      <Press
        haptic="select"
        onPress={() => {
          const next = rir === null ? 3 : rir <= 0 ? null : rir - 1;
          setRir(next);
          void updateSet(s.id, { rir: next });
        }}
        accessibilityRole="button"
        accessibilityLabel={`RIR ${rir ?? 'sin indicar'}. Toca para cambiar`}
        style={[{ width: 64, height: 52, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center' }, neu(c, 'inset', 3)]}
      >
        <T v="figureS" tone={rir === null ? 'muted' : 'ink'}>{rir === null ? '—' : rir}</T>
      </Press>
      <Press haptic={false} onPress={check} accessibilityRole="button" accessibilityState={{ checked: s.completed }} accessibilityLabel={s.completed ? `Serie ${n} hecha. Desmarcar` : `Marcar serie ${n} como hecha`} style={[{ width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center' }, s.completed ? neu(c, 'inset', 4) : neu(c, 'raised', 4)]}>
        <Check size={24} color={s.completed ? c.positive : c.muted} strokeWidth={2.6} />
      </Press>
    </Row>
  );
}
