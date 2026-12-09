import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, View } from 'react-native';
import { clearActive, getActive, setActive } from '../../db/repos/core';
import { completeSession, createSession, currentBodyweight, discardSession, getSession, updateSession } from '../../db/repos/sessions';
import { fmtDuration, fmtDurationWords } from '../../domain/format';
import { estimateCalories } from '../../domain/gps';
import { COMBAT_TYPES, getSport } from '../../domain/sports';
import { buildRoundsProgram, newStopwatch, programDuration } from '../../domain/timers';
import type { CombatData, CombatType } from '../../domain/types';
import { ensureNotificationPermission } from '../../services/feedback';
import { useApp } from '../../state/app';
import { Stepper } from '../../ui/controls';
import { IntervalRunner, type IntervalRun } from '../../ui/IntervalRunner';
import { Screen, StackHeader } from '../../ui/layout';
import { Button, Card, Chip, Divider, Field, Row, Spacer, T } from '../../ui/primitives';
import { space } from '../../ui/theme/tokens';

const KEY = 'combat';

/** Boxing: set up rounds, then the round timer; prepared for other combat sports via `sport`. */
export default function Combat() {
  const params = useLocalSearchParams<{ sport?: string; plannedId?: string }>();
  const sportId = params.sport || 'boxing';
  const countdown = useApp((s) => s.settings.countdownSeconds);
  const [type, setType] = useState<CombatType>('bag');
  const [rounds, setRounds] = useState(8);
  const [roundS, setRoundS] = useState(180);
  const [restS, setRestS] = useState(60);
  const [technique, setTechnique] = useState('');
  const [run, setRun] = useState<IntervalRun | null>(null);
  const [checked, setChecked] = useState(false);

  // Recover an interrupted round timer.
  useEffect(() => {
    void getActive<IntervalRun>(KEY).then(async (saved) => {
      if (saved && (await getSession(saved.sessionId))?.status !== 'completed') setRun(saved);
      else if (saved) await clearActive(KEY);
      setChecked(true);
    });
  }, []);

  const start = async () => {
    await ensureNotificationPermission();
    const program = buildRoundsProgram({ rounds, roundSeconds: roundS, restSeconds: restS, prepareSeconds: countdown });
    const data: CombatData = { kind: 'combat', sessionType: type, rounds, roundSeconds: roundS, restSeconds: restS, completedRounds: 0, technique };
    const label = COMBAT_TYPES.find((t) => t.id === type)?.label ?? '';
    const sessionId = await createSession({ sportId, title: `${getSport(sportId).name} · ${label}`, data, plannedId: params.plannedId || null });
    const r: IntervalRun = { sessionId, title: `${getSport(sportId).name} · ${label}`, program, stopwatch: newStopwatch(Date.now()) };
    await setActive(KEY, r);
    setRun(r);
  };

  if (run) {
    return (
      <IntervalRunner
        run={run}
        storageKey={KEY}
        onDiscard={() =>
          Alert.alert('Descartar', 'No se ha completado ningún round. ¿Descartar la sesión?', [
            { text: 'Seguir', style: 'cancel' },
            { text: 'Descartar', style: 'destructive', onPress: async () => { await discardSession(run.sessionId); await clearActive(KEY); router.back(); } },
          ])
        }
        onFinish={async (completed, activeS) => {
          const s = await getSession(run.sessionId);
          if (s?.data.kind === 'combat') {
            const met = COMBAT_TYPES.find((t) => t.id === (s.data as CombatData).sessionType)?.met ?? 7.8;
            const calories = estimateCalories({ met, weightKg: await currentBodyweight(), movingSeconds: activeS });
            await updateSession(run.sessionId, { data: { ...s.data, completedRounds: completed } });
            await completeSession(run.sessionId, { durationSeconds: activeS, endedAt: Date.now(), calories });
          }
          await clearActive(KEY);
          router.replace({ pathname: '/session/finish', params: { id: run.sessionId } });
        }}
      />
    );
  }

  const total = programDuration(buildRoundsProgram({ rounds, roundSeconds: roundS, restSeconds: restS, prepareSeconds: 0 }));
  return (
    <Screen header={<StackHeader title={getSport(sportId).name} />}>
      <T v="title">Rounds</T>
      <T v="label" tone="muted" style={{ marginTop: 4 }}>
        {rounds} × {fmtDuration(roundS)} con {fmtDuration(restS)} de descanso · {fmtDurationWords(total)} en total
      </T>
      <Spacer h={space.lg} />
      <T v="subheading" style={{ marginBottom: space.xs }}>Tipo de sesión</T>
      <Row gap={8} style={{ flexWrap: 'wrap' }}>
        {COMBAT_TYPES.map((t) => (
          <Chip key={t.id} label={t.label} selected={type === t.id} onPress={() => setType(t.id)} />
        ))}
      </Row>
      <Spacer />
      <Card style={{ gap: space.md }}>
        <Stepper big label="Rounds" value={rounds} min={1} max={30} onChange={setRounds} />
        <Divider />
        <Stepper big label="Duración del round" value={roundS} min={30} max={600} step={15} unit="s" format={fmtDuration} onChange={setRoundS} />
        <Divider />
        <Stepper big label="Descanso entre rounds" value={restS} min={0} max={300} step={15} unit="s" format={fmtDuration} onChange={setRestS} />
      </Card>
      <Spacer />
      <Field label="Técnica a trabajar" value={technique} onChangeText={setTechnique} placeholder="Ej.: jab-cross, salida lateral" />
      <Spacer />
      <T v="meta" tone="muted">
        Cuenta atrás de {countdown} s antes del primer round. Campana al empezar y terminar cada round, y aviso en los 3 últimos segundos. Con el iPhone bloqueado, los avisos llegan como notificación.
      </T>
      <Spacer h={space.xl} />
      <View>
        <Button label="Empezar" size="lg" onPress={start} disabled={!checked} full />
      </View>
    </Screen>
  );
}
