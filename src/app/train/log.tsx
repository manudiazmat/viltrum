import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, View } from 'react-native';
import { getPlanned } from '../../db/repos/plan';
import { completeSession, createSession, currentBodyweight } from '../../db/repos/sessions';
import { saveGpsSummary } from '../../db/repos/gps';
import { parseDecimal } from '../../domain/format';
import { estimateCalories } from '../../domain/gps';
import { getSport } from '../../domain/sports';
import { formatLongDate, fromISODate, isValidTime, todayISO } from '../../domain/time';
import type { ISODate, SessionData } from '../../domain/types';
import { Screen, StackHeader } from '../../ui/layout';
import { MonthGrid } from '../../ui/MonthGrid';
import { Button, Card, Field, Press, Row, Spacer, T } from '../../ui/primitives';
import { SportPicker } from '../../ui/SportPicker';
import { space } from '../../ui/theme/tokens';

/**
 * Manual record of an activity done without tracking (e.g. a run with a watch,
 * a class). Links to its plan entry when opened from the calendar.
 */
export default function ManualLog() {
  const { plannedId } = useLocalSearchParams<{ plannedId?: string }>();
  const [sportId, setSportId] = useState('run');
  const [title, setTitle] = useState('');
  const [date, setDate] = useState<ISODate>(todayISO());
  const [month, setMonth] = useState<ISODate>(todayISO());
  const [cal, setCal] = useState(false);
  const [time, setTime] = useState('');
  const [minutes, setMinutes] = useState('');
  const [distance, setDistance] = useState('');
  const [rounds, setRounds] = useState('');
  const [elev, setElev] = useState('');
  const [notes, setNotes] = useState('');

  useEffect(() => {
    if (!plannedId) return;
    void getPlanned(plannedId).then((p) => {
      if (!p) return;
      setSportId(p.sportId);
      setTitle(p.title);
      setDate(p.date);
      setMonth(p.date);
      setTime(p.time ?? '');
      if (p.durationMin) setMinutes(String(p.durationMin));
    });
  }, [plannedId]);

  const sport = getSport(sportId);
  const save = async () => {
    const m = parseDecimal(minutes);
    if (!m || m <= 0) return Alert.alert('Falta la duración', 'Indica cuántos minutos duró.');
    if (time.trim() && !isValidTime(time)) return Alert.alert('Hora no válida', 'Usa el formato HH:MM.');
    const start = fromISODate(date);
    const [hh, mm] = (time.trim() || '12:00').split(':').map(Number);
    start.setHours(hh, mm, 0, 0);
    const startedAt = start.valueOf();
    const durationSeconds = Math.round(m * 60);
    const km = parseDecimal(distance);
    let data: SessionData;
    if (sport.category === 'strength') data = { kind: 'strength', routineId: null, routineName: '', currentExerciseIndex: 0 };
    else if (sport.category === 'combat') data = { kind: 'combat', sessionType: 'bag', rounds: Number(rounds) || 0, roundSeconds: 180, restSeconds: 60, completedRounds: Number(rounds) || 0, technique: '' };
    else if (sport.gps) data = { kind: 'gps', runType: 'manual', targetDistanceKm: null, targetTimeMin: null };
    else if (sport.category === 'cardio') data = { kind: 'cardio', machine: sport.name, distanceKm: km, avgSpeedKmh: km ? Math.round((km / (m / 60)) * 10) / 10 : null, inclinePct: null, resistance: null, avgHr: null, intervals: [], hiitProtocolId: null };
    else if (sport.category === 'recovery') data = { kind: 'recovery', exercises: [], areas: [], intensity: 2 };
    else data = { kind: 'custom', activityId: sportId.replace('custom:', ''), values: {} };

    const weight = await currentBodyweight();
    const calories = estimateCalories({ met: sport.met, weightKg: weight, movingSeconds: durationSeconds, distanceM: sport.gps && km ? km * 1000 : undefined, kcalPerKgKm: sport.gps && sport.speedMetric === 'pace' ? (sportId === 'run' ? 1 : 0.65) : undefined });
    const id = await createSession({ sportId, title: title.trim() || sport.name, data, plannedId: plannedId || null, startedAt, endedAt: startedAt + durationSeconds * 1000, durationSeconds, notes, calories, status: 'in_progress' });
    if (sport.gps && km) {
      await saveGpsSummary(
        { sessionId: id, distanceM: km * 1000, movingSeconds: durationSeconds, elapsedSeconds: durationSeconds, avgPaceSecPerKm: durationSeconds / km, bestPaceSecPerKm: null, avgSpeedKmh: km / (m / 60), maxSpeedKmh: null, elevationGainM: parseDecimal(elev) ?? 0, elevationLossM: 0, routeId: null, pointCount: 0 },
        [],
      );
    }
    await completeSession(id, { endedAt: startedAt + durationSeconds * 1000 });
    router.replace({ pathname: '/session/finish', params: { id } });
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Screen header={<StackHeader title="Registrar actividad" />}>
        <SportPicker value={sportId} onChange={(id, name) => { setSportId(id); if (!title || title === sport.name) setTitle(name); }} />
        <Spacer h={space.lg} />
        <Card style={{ gap: space.sm }}>
          <Press haptic={false} onPress={() => setCal((v) => !v)} accessibilityRole="button" accessibilityLabel={`Fecha ${formatLongDate(date)}. Cambiar`}>
            <Row justify="space-between">
              <View>
                <T v="meta" tone="muted">Fecha</T>
                <T v="subheading">{formatLongDate(date)}</T>
              </View>
              <T v="label" tone="muted">{cal ? 'Cerrar' : 'Cambiar'}</T>
            </Row>
          </Press>
          {cal ? <MonthGrid month={month} onMonth={setMonth} selected={date} onSelect={(d) => { if (d > todayISO()) return; setDate(d); setCal(false); }} /> : null}
        </Card>
        <Spacer />
        <View style={{ gap: space.md }}>
          <Field label="Título" value={title} onChangeText={setTitle} placeholder={sport.name} />
          <Row gap={space.sm} align="flex-start">
            <View style={{ flex: 1 }}><Field label="Hora de inicio" value={time} onChangeText={setTime} placeholder="18:30" keyboardType="numbers-and-punctuation" /></View>
            <View style={{ flex: 1 }}><Field label="Duración" value={minutes} onChangeText={setMinutes} keyboardType="decimal-pad" suffix="min" /></View>
          </Row>
          {sport.gps || sport.category === 'cardio' ? (
            <Row gap={space.sm} align="flex-start">
              <View style={{ flex: 1 }}><Field label="Distancia" value={distance} onChangeText={setDistance} keyboardType="decimal-pad" suffix="km" /></View>
              {sport.gps ? <View style={{ flex: 1 }}><Field label="Desnivel" value={elev} onChangeText={setElev} keyboardType="number-pad" suffix="m" /></View> : <View style={{ flex: 1 }} />}
            </Row>
          ) : null}
          {sport.category === 'combat' ? <Field label="Rounds" value={rounds} onChangeText={setRounds} keyboardType="number-pad" /> : null}
          {sport.category === 'strength' ? <T v="meta" tone="muted">Para registrar series y cargas usa la sesión de fuerza: Entrenar › Musculación. Aquí solo queda constancia de la duración.</T> : null}
          {sport.gps ? <T v="meta" tone="muted">Sin recorrido GPS: no habrá mapa ni parciales para esta sesión.</T> : null}
          <Field label="Notas" value={notes} onChangeText={setNotes} multiline style={{ minHeight: 72 }} />
        </View>
        <Spacer h={space.xl} />
        <Button label="Guardar" size="lg" onPress={save} full />
      </Screen>
    </KeyboardAvoidingView>
  );
}
