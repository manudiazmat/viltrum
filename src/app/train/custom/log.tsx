import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, View } from 'react-native';
import { getCustomActivity } from '../../../db/repos/library';
import { createSession } from '../../../db/repos/sessions';
import { parseDecimal } from '../../../domain/format';
import type { CustomActivity } from '../../../domain/types';
import { useStopwatch } from '../../../features/useStopwatch';
import { Screen, StackHeader } from '../../../ui/layout';
import { Button, Field, Spacer, T } from '../../../ui/primitives';
import { StopwatchCard } from '../../../ui/StopwatchCard';
import { space } from '../../../ui/theme/tokens';

export default function CustomLog() {
  const { id, plannedId } = useLocalSearchParams<{ id: string; plannedId?: string }>();
  const [a, setA] = useState<CustomActivity | null>(null);
  const [minutes, setMinutes] = useState('');
  const [values, setValues] = useState<Record<string, string>>({});
  const [notes, setNotes] = useState('');
  const sw = useStopwatch(`custom:${id}`);

  useEffect(() => {
    void getCustomActivity(id).then((x) => {
      setA(x);
      if (x?.defaultDurationMin) setMinutes(String(x.defaultDurationMin));
    });
  }, [id]);

  const save = async () => {
    if (!a) return;
    const durMin = sw.started && sw.seconds > 0 ? sw.seconds / 60 : parseDecimal(minutes);
    if (!durMin || durMin <= 0) return Alert.alert('Falta la duración', 'Usa el cronómetro o escribe los minutos.');
    const v: Record<string, number | null> = {};
    for (const m of a.metrics) v[m.key] = parseDecimal(values[m.key] ?? '');
    const durationSeconds = Math.round(durMin * 60);
    const endedAt = Date.now();
    const sid = await createSession({ sportId: `custom:${a.id}`, title: a.name, data: { kind: 'custom', activityId: a.id, values: v }, plannedId: plannedId || null, startedAt: endedAt - durationSeconds * 1000, endedAt, durationSeconds, status: 'completed', notes });
    sw.reset();
    router.replace({ pathname: '/session/finish', params: { id: sid } });
  };

  if (!a) return <Screen header={<StackHeader />}><T v="body" tone="muted">Cargando…</T></Screen>;
  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Screen header={<StackHeader title={a.name} />}>
        <StopwatchCard seconds={sw.seconds} running={sw.running} started={sw.started} onStart={() => sw.start()} onToggle={sw.toggle} onReset={sw.reset} hint="Opcional. También puedes escribir la duración." />
        <Spacer />
        <View style={{ gap: space.md }}>
          <Field label="Duración" value={minutes} onChangeText={setMinutes} keyboardType="decimal-pad" suffix="min" />
          {a.metrics.map((m) => (
            <Field key={m.key} label={m.label} value={values[m.key] ?? ''} onChangeText={(t) => setValues((x) => ({ ...x, [m.key]: t }))} keyboardType="decimal-pad" suffix={m.unit} />
          ))}
          <Field label="Notas" value={notes} onChangeText={setNotes} multiline style={{ minHeight: 72 }} />
        </View>
        <Spacer h={space.xl} />
        <Button label="Guardar sesión" size="lg" onPress={save} full />
      </Screen>
    </KeyboardAvoidingView>
  );
}
