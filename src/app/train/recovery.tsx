import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, View } from 'react-native';
import { createSession } from '../../db/repos/sessions';
import { parseDecimal } from '../../domain/format';
import { getSport } from '../../domain/sports';
import type { RecoveryData } from '../../domain/types';
import { useStopwatch } from '../../features/useStopwatch';
import { ScalePicker } from '../../ui/controls';
import { Screen, StackHeader } from '../../ui/layout';
import { Button, Chip, Field, Row, SectionHeader, Spacer } from '../../ui/primitives';
import { StopwatchCard } from '../../ui/StopwatchCard';
import { space } from '../../ui/theme/tokens';

const AREAS = ['Cuello', 'Hombros', 'Torácica', 'Lumbar', 'Cadera', 'Glúteos', 'Isquios', 'Cuádriceps', 'Gemelos', 'Tobillos', 'Muñecas'];
const SUGGESTED: Record<string, string[]> = {
  mobility: ['Rotaciones torácicas', '90/90 de cadera', 'Movilidad de tobillo', 'Gato-camello', 'Dislocaciones con banda'],
  stretching: ['Isquios', 'Flexor de cadera', 'Pectoral en puerta', 'Cuádriceps de pie', 'Gemelo en pared'],
  yoga: ['Saludo al sol', 'Perro boca abajo', 'Paloma', 'Guerrero II', 'Postura del niño'],
  'active-recovery': ['Caminar suave', 'Bici suave', 'Foam roller', 'Movilidad general'],
  breathing: ['Respiración en caja 4-4-4-4', 'Respiración diafragmática', 'Exhalación prolongada'],
  flexibility: ['Pancake', 'Spagat', 'Puente', 'Pike'],
};

export default function Recovery() {
  const params = useLocalSearchParams<{ sport?: string; plannedId?: string }>();
  const sportId = params.sport || 'mobility';
  const sport = getSport(sportId);
  const sw = useStopwatch(`recovery:${sportId}`);
  const [minutes, setMinutes] = useState('');
  const [exercises, setExercises] = useState<string[]>([]);
  const [extra, setExtra] = useState('');
  const [areas, setAreas] = useState<string[]>([]);
  const [intensity, setIntensity] = useState<number | null>(2);
  const [notes, setNotes] = useState('');
  const [feeling, setFeeling] = useState<number | null>(null);

  const toggle = (list: string[], v: string) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

  const save = async () => {
    const durMin = sw.started && !minutes.trim() ? sw.seconds / 60 : parseDecimal(minutes);
    if (!durMin || durMin <= 0) return Alert.alert('Falta la duración', 'Usa el cronómetro o escribe los minutos.');
    const all = [...exercises, ...extra.split(',').map((x) => x.trim()).filter(Boolean)];
    const data: RecoveryData = { kind: 'recovery', exercises: all, areas, intensity: intensity ?? 2 };
    const durationSeconds = Math.round(durMin * 60);
    const endedAt = Date.now();
    const id = await createSession({ sportId, title: sport.name, data, plannedId: params.plannedId || null, startedAt: endedAt - durationSeconds * 1000, endedAt, durationSeconds, status: 'completed', notes, feeling });
    sw.reset();
    router.replace({ pathname: '/session/[id]', params: { id } });
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Screen header={<StackHeader title={sport.name} />}>
        <StopwatchCard seconds={sw.seconds} running={sw.running} started={sw.started} onStart={() => sw.start()} onToggle={sw.toggle} onReset={sw.reset} hint="Opcional. También puedes escribir la duración." />
        <Spacer />
        <Field label="Duración" value={minutes} onChangeText={setMinutes} keyboardType="decimal-pad" suffix="min" placeholder={sw.started ? String(Math.round(sw.seconds / 60)) : '20'} />
        <Spacer h={space.xl} />
        <SectionHeader title="Ejercicios" />
        <Row gap={8} style={{ flexWrap: 'wrap' }}>
          {(SUGGESTED[sportId] ?? SUGGESTED.mobility).map((e) => (
            <Chip key={e} label={e} selected={exercises.includes(e)} onPress={() => setExercises((l) => toggle(l, e))} />
          ))}
        </Row>
        <Spacer h={space.sm} />
        <Field label="Otros" value={extra} onChangeText={setExtra} placeholder="Separados por comas" />
        <Spacer h={space.xl} />
        <SectionHeader title="Zonas trabajadas" />
        <Row gap={8} style={{ flexWrap: 'wrap' }}>
          {AREAS.map((a) => (
            <Chip key={a} label={a} selected={areas.includes(a)} onPress={() => setAreas((l) => toggle(l, a))} />
          ))}
        </Row>
        <Spacer h={space.xl} />
        <View style={{ gap: space.lg }}>
          <ScalePicker label="Intensidad" value={intensity} onChange={setIntensity} max={5} labels={['Muy suave', 'Exigente']} />
          <ScalePicker label="Sensaciones" value={feeling} onChange={setFeeling} max={5} labels={['Mal', 'Excelentes']} />
          <Field label="Notas" value={notes} onChangeText={setNotes} multiline style={{ minHeight: 72 }} />
        </View>
        <Spacer h={space.xl} />
        <Button label="Guardar sesión" size="lg" onPress={save} full />
      </Screen>
    </KeyboardAvoidingView>
  );
}
