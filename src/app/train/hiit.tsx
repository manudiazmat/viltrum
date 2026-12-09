import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, View } from 'react-native';
import { clearActive, getActive, setActive } from '../../db/repos/core';
import { deleteHiit, listHiit, saveHiit } from '../../db/repos/library';
import { completeSession, createSession, currentBodyweight, discardSession, getSession } from '../../db/repos/sessions';
import { fmtDuration, fmtDurationWords } from '../../domain/format';
import { estimateCalories } from '../../domain/gps';
import { buildHiitProgram, newStopwatch, programDuration } from '../../domain/timers';
import type { CardioData, HiitProtocol } from '../../domain/types';
import { ensureNotificationPermission } from '../../services/feedback';
import { useApp } from '../../state/app';
import { useQuery } from '../../state/useQuery';
import { Stepper } from '../../ui/controls';
import { IntervalRunner, type IntervalRun } from '../../ui/IntervalRunner';
import { Screen, StackHeader } from '../../ui/layout';
import { Button, Card, Chip, Divider, Field, Row, Spacer, T } from '../../ui/primitives';
import { space } from '../../ui/theme/tokens';

const KEY = 'hiit';
const EMPTY: Omit<HiitProtocol, 'id'> = { name: '', warmupSeconds: 180, workSeconds: 30, restSeconds: 30, rounds: 8, blocks: 1, blockRestSeconds: 60, cooldownSeconds: 120 };

export default function Hiit() {
  const { plannedId } = useLocalSearchParams<{ plannedId?: string }>();
  const countdown = useApp((s) => s.settings.countdownSeconds);
  const protocols = useQuery(listHiit, [], ['custom']);
  const [p, setP] = useState<Omit<HiitProtocol, 'id'> & { id?: string }>(EMPTY);
  const [run, setRun] = useState<IntervalRun | null>(null);

  useEffect(() => {
    void getActive<IntervalRun>(KEY).then(async (saved) => {
      if (saved && (await getSession(saved.sessionId))?.status !== 'completed') setRun(saved);
      else if (saved) await clearActive(KEY);
    });
  }, []);
  useEffect(() => {
    if (!p.name && protocols.data?.length) setP(protocols.data[0]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [protocols.data]);

  const program = buildHiitProgram({ ...p, prepareSeconds: countdown });
  const set = (patch: Partial<HiitProtocol>) => setP((x) => ({ ...x, ...patch }));

  const start = async () => {
    await ensureNotificationPermission();
    const intervals = buildHiitProgram(p).map((ph) => ({ label: ph.label, seconds: ph.seconds }));
    const data: CardioData = { kind: 'cardio', machine: 'HIIT', distanceKm: null, avgSpeedKmh: null, inclinePct: null, resistance: null, avgHr: null, intervals, hiitProtocolId: p.id ?? null };
    const title = `HIIT · ${p.name || 'Personalizado'}`;
    const sessionId = await createSession({ sportId: 'hiit', title, data, plannedId: plannedId || null });
    const r: IntervalRun = { sessionId, title, program, stopwatch: newStopwatch(Date.now()) };
    await setActive(KEY, r);
    setRun(r);
  };

  if (run) {
    return (
      <IntervalRunner
        run={run}
        storageKey={KEY}
        onDiscard={async () => { await discardSession(run.sessionId); await clearActive(KEY); router.back(); }}
        onFinish={async (_completed, activeS) => {
          const calories = estimateCalories({ met: 8, weightKg: await currentBodyweight(), movingSeconds: activeS });
          await completeSession(run.sessionId, { durationSeconds: activeS, endedAt: Date.now(), calories });
          await clearActive(KEY);
          router.replace({ pathname: '/session/finish', params: { id: run.sessionId } });
        }}
      />
    );
  }

  return (
    <Screen header={<StackHeader title="HIIT" />}>
      <T v="title">Intervalos</T>
      <T v="label" tone="muted" style={{ marginTop: 4 }}>
        {p.blocks > 1 ? `${p.blocks} bloques de ` : ''}{p.rounds} × {fmtDuration(p.workSeconds)} / {fmtDuration(p.restSeconds)} · {fmtDurationWords(programDuration(buildHiitProgram(p)))} en total
      </T>
      <Spacer />
      <T v="subheading" style={{ marginBottom: space.xs }}>Protocolos guardados</T>
      <Row gap={8} style={{ flexWrap: 'wrap' }}>
        {(protocols.data ?? []).map((x) => (
          <Chip key={x.id} label={x.name} selected={p.id === x.id} onPress={() => setP(x)} />
        ))}
        <Chip label="Nuevo" selected={!p.id} onPress={() => setP(EMPTY)} />
      </Row>
      <Spacer />
      <Card style={{ gap: space.md }}>
        <Row gap={space.md}>
          <View style={{ flex: 1 }}><Stepper label="Trabajo" value={p.workSeconds} min={5} max={600} step={5} unit="s" format={fmtDuration} onChange={(v) => set({ workSeconds: v })} /></View>
          <View style={{ flex: 1 }}><Stepper label="Descanso" value={p.restSeconds} min={0} max={600} step={5} unit="s" format={fmtDuration} onChange={(v) => set({ restSeconds: v })} /></View>
        </Row>
        <Divider />
        <Row gap={space.md}>
          <View style={{ flex: 1 }}><Stepper label="Rondas" value={p.rounds} min={1} max={50} onChange={(v) => set({ rounds: v })} /></View>
          <View style={{ flex: 1 }}><Stepper label="Bloques" value={p.blocks} min={1} max={10} onChange={(v) => set({ blocks: v })} /></View>
        </Row>
        {p.blocks > 1 ? <Stepper label="Descanso entre bloques" value={p.blockRestSeconds} min={0} max={600} step={15} unit="s" format={fmtDuration} onChange={(v) => set({ blockRestSeconds: v })} /> : null}
        <Divider />
        <Row gap={space.md}>
          <View style={{ flex: 1 }}><Stepper label="Calentamiento" value={p.warmupSeconds} min={0} max={1200} step={30} unit="s" format={fmtDuration} onChange={(v) => set({ warmupSeconds: v })} /></View>
          <View style={{ flex: 1 }}><Stepper label="Vuelta a la calma" value={p.cooldownSeconds} min={0} max={1200} step={30} unit="s" format={fmtDuration} onChange={(v) => set({ cooldownSeconds: v })} /></View>
        </Row>
      </Card>
      <Spacer />
      <Field label="Nombre del protocolo" value={p.name} onChangeText={(t) => set({ name: t })} placeholder="Ej.: 30/30 bici" />
      <Row gap={space.xs} style={{ marginTop: space.sm }}>
        <Button label={p.id ? 'Guardar cambios' : 'Guardar protocolo'} variant="quiet" onPress={async () => { if (!p.name.trim()) return Alert.alert('Falta el nombre', 'Ponle nombre para guardarlo.'); const id = await saveHiit(p); setP({ ...p, id }); }} />
        {p.id ? <Button label="Eliminar" variant="ghost" onPress={async () => { await deleteHiit(p.id!); setP(EMPTY); }} /> : null}
      </Row>
      <Spacer h={space.xl} />
      <Button label="Empezar" size="lg" onPress={start} full />
    </Screen>
  );
}
