import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, View } from 'react-native';
import { deleteGoal, listGoals, saveGoal } from '../../db/repos/body';
import { parseDecimal } from '../../domain/format';
import { CATEGORY_LABEL, CATEGORY_ORDER, SPORTS } from '../../domain/sports';
import { GOAL_METRIC_LABEL } from '../../domain/stats';
import type { GoalMetric, GoalPeriod } from '../../domain/types';
import { Segmented, SwitchRow } from '../../ui/controls';
import { Screen, StackHeader } from '../../ui/layout';
import { Button, Card, Chip, Field, Row, Spacer, T } from '../../ui/primitives';
import { space } from '../../ui/theme/tokens';

const METRICS: GoalMetric[] = ['sessions', 'distance_km', 'duration_min', 'volume_kg', 'rounds'];

export default function GoalEdit() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const [period, setPeriod] = useState<GoalPeriod>('week');
  const [metric, setMetric] = useState<GoalMetric>('sessions');
  const [scope, setScope] = useState<string | null>(null);
  const [target, setTarget] = useState('3');
  const [label, setLabel] = useState('');
  const [active, setActive] = useState(true);

  useEffect(() => {
    if (!id) return;
    void listGoals(false).then((all) => {
      const g = all.find((x) => x.id === id);
      if (!g) return;
      setPeriod(g.period);
      setMetric(g.metric);
      setScope(g.scope);
      setTarget(String(g.target));
      setLabel(g.label);
      setActive(g.active);
    });
  }, [id]);

  const save = async () => {
    const t = parseDecimal(target);
    if (t === null || t <= 0) return Alert.alert('Objetivo no válido', 'El objetivo debe ser mayor que cero.');
    await saveGoal({ id, period, metric, scope, target: t, label: label.trim() || `${GOAL_METRIC_LABEL[metric].label}${scope ? ` · ${scope in CATEGORY_LABEL ? CATEGORY_LABEL[scope as keyof typeof CATEGORY_LABEL] : SPORTS.find((s) => s.id === scope)?.name ?? scope}` : ''}`, active });
    router.back();
  };

  return (
    <Screen header={<StackHeader title={id ? 'Editar objetivo' : 'Nuevo objetivo'} />}>
      <Segmented options={[{ key: 'week', label: 'Semanal' }, { key: 'month', label: 'Mensual' }]} value={period} onChange={setPeriod} />
      <Spacer h={space.lg} />
      <T v="subheading" style={{ marginBottom: space.xs }}>
        Qué se mide
      </T>
      <Row gap={8} style={{ flexWrap: 'wrap' }}>
        {METRICS.map((m) => (
          <Chip key={m} label={GOAL_METRIC_LABEL[m].label} selected={metric === m} onPress={() => setMetric(m)} />
        ))}
      </Row>
      <Spacer h={space.lg} />
      <T v="subheading" style={{ marginBottom: space.xs }}>
        Disciplina
      </T>
      <Row gap={8} style={{ flexWrap: 'wrap' }}>
        <Chip label="Todas" selected={scope === null} onPress={() => setScope(null)} />
        {CATEGORY_ORDER.filter((cat) => cat !== 'custom').map((cat) => (
          <Chip key={cat} label={CATEGORY_LABEL[cat]} selected={scope === cat} onPress={() => setScope(cat)} />
        ))}
        {SPORTS.filter((s) => ['run', 'boxing', 'cycling', 'hike', 'yoga'].includes(s.id)).map((s) => (
          <Chip key={s.id} label={s.name} selected={scope === s.id} onPress={() => setScope(s.id)} />
        ))}
      </Row>
      <Spacer h={space.lg} />
      <View style={{ gap: space.md }}>
        <Field label="Objetivo" value={target} onChangeText={setTarget} keyboardType="decimal-pad" suffix={GOAL_METRIC_LABEL[metric].unit || (metric === 'sessions' ? 'sesiones' : 'rounds')} />
        <Field label="Nombre" value={label} onChangeText={setLabel} placeholder="Se genera automáticamente si lo dejas vacío" />
      </View>
      <Spacer />
      <Card pad={space.md}>
        <SwitchRow title="Activo" body="Los objetivos en pausa no aparecen en Inicio" value={active} onChange={setActive} />
      </Card>
      <Spacer h={space.xl} />
      <Button label="Guardar" size="lg" onPress={save} full />
      {id ? (
        <Button
          label="Eliminar objetivo"
          variant="danger"
          full
          style={{ marginTop: space.sm }}
          onPress={() => Alert.alert('Eliminar objetivo', '¿Seguro?', [{ text: 'Cancelar', style: 'cancel' }, { text: 'Eliminar', style: 'destructive', onPress: async () => { await deleteGoal(id); router.back(); } }])}
        />
      ) : null}
    </Screen>
  );
}
