import { router, useLocalSearchParams } from 'expo-router';
import { Plus, Trash } from 'lucide-react-native';
import { useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, View } from 'react-native';
import { createSession, currentBodyweight } from '../../db/repos/sessions';
import { parseDecimal } from '../../domain/format';
import { estimateCalories } from '../../domain/gps';
import { getSport } from '../../domain/sports';
import type { CardioData, CardioInterval } from '../../domain/types';
import { useStopwatch } from '../../features/useStopwatch';
import { Screen, StackHeader } from '../../ui/layout';
import { Button, Card, Field, IconButton, Row, SectionHeader, Spacer, T } from '../../ui/primitives';
import { StopwatchCard } from '../../ui/StopwatchCard';
import { useTheme } from '../../ui/theme/ThemeProvider';
import { space } from '../../ui/theme/tokens';

/** Machine cardio: treadmill, bike, elliptical, rower, stair climber, free cardio. */
export default function Cardio() {
  const { c } = useTheme();
  const params = useLocalSearchParams<{ sport?: string; plannedId?: string }>();
  const sportId = params.sport || 'cardio-free';
  const sport = getSport(sportId);
  const sw = useStopwatch(`cardio:${sportId}`);
  const [minutes, setMinutes] = useState('');
  const [distance, setDistance] = useState('');
  const [speed, setSpeed] = useState('');
  const [incline, setIncline] = useState('');
  const [resistance, setResistance] = useState('');
  const [hr, setHr] = useState('');
  const [intervals, setIntervals] = useState<{ label: string; min: string; speed: string }[]>([]);
  const [saving, setSaving] = useState(false);

  const showIncline = ['treadmill', 'stair'].includes(sportId);
  const showResistance = ['stationary-bike', 'elliptical', 'rower', 'stair'].includes(sportId);
  const showDistance = sportId !== 'stair';

  const save = async () => {
    const durMin = sw.started && !minutes.trim() ? sw.seconds / 60 : parseDecimal(minutes);
    if (!durMin || durMin <= 0) return Alert.alert('Falta la duración', 'Usa el cronómetro o escribe los minutos.');
    const d = parseDecimal(distance);
    let sp = parseDecimal(speed);
    if (!sp && d && durMin) sp = Math.round((d / (durMin / 60)) * 10) / 10;
    const ivs: CardioInterval[] = intervals.filter((i) => parseDecimal(i.min)).map((i) => ({ label: i.label || 'Intervalo', seconds: Math.round((parseDecimal(i.min) ?? 0) * 60), speedKmh: parseDecimal(i.speed) }));
    const data: CardioData = { kind: 'cardio', machine: sport.name, distanceKm: d, avgSpeedKmh: sp, inclinePct: parseDecimal(incline), resistance: parseDecimal(resistance), avgHr: parseDecimal(hr), intervals: ivs, hiitProtocolId: null };
    setSaving(true);
    const durationSeconds = Math.round(durMin * 60);
    const endedAt = Date.now();
    const id = await createSession({
      sportId,
      title: sport.name,
      data,
      plannedId: params.plannedId || null,
      startedAt: endedAt - durationSeconds * 1000,
      endedAt,
      durationSeconds,
      status: 'completed',
      calories: estimateCalories({ met: sport.met, weightKg: await currentBodyweight(), movingSeconds: durationSeconds }),
    });
    sw.reset();
    router.replace({ pathname: '/session/finish', params: { id } });
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Screen header={<StackHeader title={sport.name} />}>
        <StopwatchCard seconds={sw.seconds} running={sw.running} started={sw.started} onStart={() => sw.start()} onToggle={sw.toggle} onReset={sw.reset} hint="Sigue contando con la pantalla bloqueada. Al guardar, el tiempo se usa como duración si no escribes otra." />
        <Spacer h={space.lg} />
        <View style={{ gap: space.md }}>
          <Row gap={space.sm} align="flex-start">
            <View style={{ flex: 1 }}><Field label="Duración" value={minutes} onChangeText={setMinutes} keyboardType="decimal-pad" suffix="min" placeholder={sw.started ? String(Math.round(sw.seconds / 60)) : ''} /></View>
            {showDistance ? <View style={{ flex: 1 }}><Field label="Distancia" value={distance} onChangeText={setDistance} keyboardType="decimal-pad" suffix="km" /></View> : null}
          </Row>
          <Row gap={space.sm} align="flex-start">
            <View style={{ flex: 1 }}><Field label="Velocidad media" value={speed} onChangeText={setSpeed} keyboardType="decimal-pad" suffix="km/h" hint="Se calcula si dejas distancia y duración." /></View>
            {showIncline ? <View style={{ flex: 1 }}><Field label="Inclinación" value={incline} onChangeText={setIncline} keyboardType="decimal-pad" suffix="%" /></View> : null}
            {showResistance && !showIncline ? <View style={{ flex: 1 }}><Field label="Resistencia" value={resistance} onChangeText={setResistance} keyboardType="decimal-pad" suffix="nivel" /></View> : null}
          </Row>
          {showResistance && showIncline ? <Field label="Resistencia" value={resistance} onChangeText={setResistance} keyboardType="decimal-pad" suffix="nivel" /> : null}
          <Field label="Frecuencia cardíaca media" value={hr} onChangeText={setHr} keyboardType="number-pad" suffix="ppm" hint="Opcional: el valor que muestre la máquina o tu pulsómetro. La lectura automática llegará con Apple Health." />
        </View>
        <Spacer h={space.xl} />
        <SectionHeader title="Intervalos" />
        <View style={{ gap: space.sm }}>
          {intervals.map((iv, i) => (
            <Card key={i} pad={space.md}>
              <Row gap={space.sm} align="flex-end">
                <View style={{ flex: 1.4 }}><Field label={`Intervalo ${i + 1}`} value={iv.label} onChangeText={(t) => setIntervals((l) => l.map((x, j) => (j === i ? { ...x, label: t } : x)))} placeholder="Rápido" /></View>
                <View style={{ flex: 1 }}><Field label="Min" value={iv.min} onChangeText={(t) => setIntervals((l) => l.map((x, j) => (j === i ? { ...x, min: t } : x)))} keyboardType="decimal-pad" /></View>
                <View style={{ flex: 1 }}><Field label="km/h" value={iv.speed} onChangeText={(t) => setIntervals((l) => l.map((x, j) => (j === i ? { ...x, speed: t } : x)))} keyboardType="decimal-pad" /></View>
                <IconButton label={`Quitar intervalo ${i + 1}`} icon={<Trash size={16} color={c.danger} />} onPress={() => setIntervals((l) => l.filter((_, j) => j !== i))} />
              </Row>
            </Card>
          ))}
        </View>
        <Button label="Añadir intervalo" variant="quiet" icon={<Plus size={16} color={c.ink} />} onPress={() => setIntervals((l) => [...l, { label: '', min: '', speed: '' }])} style={{ alignSelf: 'flex-start', marginTop: space.sm }} />
        {sportId !== 'hiit' ? <T v="meta" tone="muted" style={{ marginTop: space.sm }}>¿Intervalos con temporizador? Usa HIIT en Cardio.</T> : null}
        <Spacer h={space.xl} />
        <Button label="Guardar sesión" size="lg" onPress={save} loading={saving} full />
      </Screen>
    </KeyboardAvoidingView>
  );
}
