import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, View } from 'react-native';
import { deleteTemplateDay, getActiveTemplate, saveTemplateDay } from '../../db/repos/plan';
import { listRoutines } from '../../db/repos/library';
import { parseDecimal } from '../../domain/format';
import { getSport } from '../../domain/sports';
import { DAY_LONG, isValidTime } from '../../domain/time';
import { useQuery } from '../../state/useQuery';
import { SwitchRow } from '../../ui/controls';
import { Screen, StackHeader } from '../../ui/layout';
import { Button, Card, Chip, Field, Row, Spacer, T } from '../../ui/primitives';
import { SportPicker } from '../../ui/SportPicker';
import { space } from '../../ui/theme/tokens';

export default function TemplateDay() {
  const params = useLocalSearchParams<{ id?: string; templateId: string; weekday: string }>();
  const [weekday, setWeekday] = useState(Number(params.weekday) || 1);
  const [sportId, setSportId] = useState('strength');
  const [title, setTitle] = useState('');
  const [time, setTime] = useState('18:30');
  const [duration, setDuration] = useState('60');
  const [objective, setObjective] = useState('');
  const [routineId, setRoutineId] = useState<string | null>(null);
  const [isRest, setIsRest] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const routines = useQuery(listRoutines, [], ['routines']);

  useEffect(() => {
    if (!params.id) return;
    void getActiveTemplate().then((t) => {
      const d = t?.days.find((x) => x.id === params.id);
      if (!d) return;
      setWeekday(d.weekday);
      setSportId(d.isRest ? 'strength' : d.sportId);
      setTitle(d.title);
      setTime(d.time ?? '');
      setDuration(d.durationMin ? String(d.durationMin) : '');
      setObjective(d.objective);
      setRoutineId(d.routineId);
      setIsRest(d.isRest);
    });
  }, [params.id]);

  const save = async () => {
    if (time.trim() && !isValidTime(time)) {
      setError('Usa el formato HH:MM.');
      return;
    }
    await saveTemplateDay({
      id: params.id,
      templateId: params.templateId,
      weekday,
      sportId,
      title: isRest ? title || 'Descanso' : title || getSport(sportId).name,
      routineId: sportId === 'strength' && !isRest ? routineId : null,
      time: isRest || !time.trim() ? null : time.trim(),
      durationMin: isRest ? null : parseDecimal(duration),
      objective,
      isRest,
    });
    router.back();
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Screen header={<StackHeader title={params.id ? 'Editar día' : 'Añadir a la semana base'} />}>
        <T v="subheading" style={{ marginBottom: space.xs }}>
          Día
        </T>
        <Row gap={8} style={{ flexWrap: 'wrap' }}>
          {DAY_LONG.map((d, i) => (
            <Chip key={d} label={d.slice(0, 3)} selected={weekday === i + 1} onPress={() => setWeekday(i + 1)} accessibilityLabel={d} />
          ))}
        </Row>
        <Spacer />
        <Card pad={space.md}>
          <SwitchRow title="Descanso" value={isRest} onChange={setIsRest} />
        </Card>
        <Spacer />
        {!isRest ? (
          <>
            <SportPicker value={sportId} onChange={(id, name) => { setSportId(id); if (!title) setTitle(name); }} />
            <Spacer />
            {sportId === 'strength' ? (
              <Row gap={8} style={{ flexWrap: 'wrap', marginBottom: space.md }}>
                <Chip label="Libre" selected={!routineId} onPress={() => setRoutineId(null)} />
                {(routines.data ?? []).map((r) => (
                  <Chip key={r.id} label={r.name} selected={routineId === r.id} onPress={() => { setRoutineId(r.id); setTitle(r.name); }} />
                ))}
              </Row>
            ) : null}
          </>
        ) : null}
        <View style={{ gap: space.md }}>
          <Field label="Título" value={title} onChangeText={setTitle} />
          {!isRest ? (
            <Row gap={space.sm} align="flex-start">
              <View style={{ flex: 1 }}>
                <Field label="Hora" value={time} onChangeText={setTime} placeholder="18:30" error={error} />
              </View>
              <View style={{ flex: 1 }}>
                <Field label="Duración" value={duration} onChangeText={setDuration} keyboardType="number-pad" suffix="min" />
              </View>
            </Row>
          ) : null}
          <Field label="Objetivo" value={objective} onChangeText={setObjective} />
        </View>
        <Spacer h={space.xl} />
        <Button label="Guardar" size="lg" onPress={save} full />
        {params.id ? (
          <Button
            label="Quitar de la semana base"
            variant="danger"
            style={{ marginTop: space.sm }}
            full
            onPress={() =>
              Alert.alert('Quitar', '¿Quitar esta entrada de la semana base?', [
                { text: 'Cancelar', style: 'cancel' },
                { text: 'Quitar', style: 'destructive', onPress: async () => { await deleteTemplateDay(params.id!); router.back(); } },
              ])
            }
          />
        ) : null}
      </Screen>
    </KeyboardAvoidingView>
  );
}
