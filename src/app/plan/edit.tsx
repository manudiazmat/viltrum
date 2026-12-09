import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, View } from 'react-native';
import { getPlanned, savePlanned } from '../../db/repos/plan';
import { listRoutines } from '../../db/repos/library';
import { parseDecimal } from '../../domain/format';
import { getSport } from '../../domain/sports';
import { formatLongDate, isValidTime, todayISO } from '../../domain/time';
import type { ISODate } from '../../domain/types';
import { useQuery } from '../../state/useQuery';
import { SwitchRow } from '../../ui/controls';
import { Screen, StackHeader } from '../../ui/layout';
import { MonthGrid } from '../../ui/MonthGrid';
import { Button, Card, Chip, Field, Press, Row, Spacer, T } from '../../ui/primitives';
import { SportPicker } from '../../ui/SportPicker';
import { space } from '../../ui/theme/tokens';

/** Create or edit a planned activity. */
export default function EditPlanned() {
  const params = useLocalSearchParams<{ id?: string; date?: string }>();
  const [date, setDate] = useState<ISODate>(params.date || todayISO());
  const [month, setMonth] = useState<ISODate>(params.date || todayISO());
  const [showCal, setShowCal] = useState(false);
  const [sportId, setSportId] = useState('strength');
  const [title, setTitle] = useState('');
  const [time, setTime] = useState('');
  const [duration, setDuration] = useState('60');
  const [description, setDescription] = useState('');
  const [objective, setObjective] = useState('');
  const [notes, setNotes] = useState('');
  const [routineId, setRoutineId] = useState<string | null>(null);
  const [isRest, setIsRest] = useState(false);
  const [err, setErr] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const routines = useQuery(listRoutines, [], ['routines']);

  useEffect(() => {
    if (!params.id) return;
    void getPlanned(params.id).then((p) => {
      if (!p) return;
      setDate(p.date);
      setMonth(p.date);
      setSportId(p.isRest ? 'strength' : p.sportId);
      setTitle(p.title);
      setTime(p.time ?? '');
      setDuration(p.durationMin ? String(p.durationMin) : '');
      setDescription(p.description);
      setObjective(p.objective);
      setNotes(p.notes);
      setRoutineId(p.routineId);
      setIsRest(p.isRest);
    });
  }, [params.id]);

  const save = async () => {
    const e: Record<string, string> = {};
    if (time.trim() && !isValidTime(time)) e.time = 'Usa el formato HH:MM, por ejemplo 18:30.';
    const dur = parseDecimal(duration);
    if (duration.trim() && (dur === null || dur <= 0 || dur > 600)) e.duration = 'Entre 1 y 600 minutos.';
    setErr(e);
    if (Object.keys(e).length) return;
    setSaving(true);
    try {
      await savePlanned({
        id: params.id,
        date,
        time: isRest || !time.trim() ? null : time.trim().padStart(5, '0'),
        sportId,
        title: isRest ? title.trim() || 'Descanso' : title.trim() || getSport(sportId).name,
        durationMin: isRest ? null : dur,
        description,
        objective,
        routineId: sportId === 'strength' && !isRest ? routineId : null,
        notes,
        isRest,
      });
      router.back();
    } catch (x) {
      Alert.alert('No se pudo guardar', x instanceof Error ? x.message : String(x));
    } finally {
      setSaving(false);
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Screen header={<StackHeader title={params.id ? 'Editar actividad' : 'Planificar actividad'} />}>
        <Card style={{ gap: space.sm }}>
          <Press haptic={false} onPress={() => setShowCal((v) => !v)} accessibilityRole="button" accessibilityLabel={`Fecha: ${formatLongDate(date)}. Cambiar`}>
            <Row justify="space-between">
              <View>
                <T v="meta" tone="muted">
                  Fecha
                </T>
                <T v="subheading">{formatLongDate(date)}</T>
              </View>
              <T v="label" tone="muted">
                {showCal ? 'Cerrar' : 'Cambiar'}
              </T>
            </Row>
          </Press>
          {showCal ? (
            <MonthGrid
              month={month}
              onMonth={setMonth}
              selected={date}
              onSelect={(d) => {
                setDate(d);
                setShowCal(false);
              }}
            />
          ) : null}
        </Card>
        <Spacer />
        <Card pad={space.md}>
          <SwitchRow title="Día de descanso" body="Un descanso planificado cuenta como parte del plan." value={isRest} onChange={setIsRest} />
        </Card>
        <Spacer />
        {!isRest ? (
          <>
            <T v="subheading" style={{ marginBottom: space.sm }}>
              Deporte
            </T>
            <SportPicker
              value={sportId}
              onChange={(id, name) => {
                setSportId(id);
                if (!title.trim() || title === getSport(sportId).name) setTitle(name);
              }}
            />
            <Spacer h={space.lg} />
            {sportId === 'strength' ? (
              <View style={{ gap: space.xs, marginBottom: space.lg }}>
                <T v="subheading">Rutina</T>
                <Row gap={8} style={{ flexWrap: 'wrap' }}>
                  <Chip label="Libre" selected={!routineId} onPress={() => setRoutineId(null)} />
                  {(routines.data ?? []).map((r) => (
                    <Chip
                      key={r.id}
                      label={r.name}
                      selected={routineId === r.id}
                      onPress={() => {
                        setRoutineId(r.id);
                        if (!title.trim() || title === 'Musculación') setTitle(r.name);
                      }}
                    />
                  ))}
                </Row>
              </View>
            ) : null}
          </>
        ) : null}
        <View style={{ gap: space.md }}>
          <Field label="Título" value={title} onChangeText={setTitle} placeholder={isRest ? 'Descanso' : getSport(sportId).name} />
          {!isRest ? (
            <Row gap={space.sm} align="flex-start">
              <View style={{ flex: 1 }}>
                <Field label="Hora" value={time} onChangeText={setTime} placeholder="18:30" keyboardType="numbers-and-punctuation" error={err.time} />
              </View>
              <View style={{ flex: 1 }}>
                <Field label="Duración estimada" value={duration} onChangeText={setDuration} keyboardType="number-pad" suffix="min" error={err.duration} />
              </View>
            </Row>
          ) : null}
          <Field label="Objetivo de la sesión" value={objective} onChangeText={setObjective} placeholder={isRest ? 'Recuperar, dormir bien' : 'Ej.: 8 rounds de 3 min a ritmo alto'} />
          <Field label="Descripción" value={description} onChangeText={setDescription} multiline placeholder="Opcional" style={{ minHeight: 64 }} />
          <Field label="Notas" value={notes} onChangeText={setNotes} multiline placeholder="Opcional" style={{ minHeight: 64 }} />
        </View>
        <Spacer h={space.xl} />
        <Button label="Guardar" size="lg" onPress={save} loading={saving} full />
      </Screen>
    </KeyboardAvoidingView>
  );
}
