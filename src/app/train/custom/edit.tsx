import { router, useLocalSearchParams } from 'expo-router';
import { Plus, Trash } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, View } from 'react-native';
import { archiveCustomActivity, getCustomActivity, saveCustomActivity } from '../../../db/repos/library';
import { parseDecimal } from '../../../domain/format';
import { CATEGORY_LABEL, CATEGORY_ORDER } from '../../../domain/sports';
import type { CustomMetric, SportCategory } from '../../../domain/types';
import { ICON_CHOICES, SportIcon } from '../../../ui/Icon';
import { Screen, StackHeader } from '../../../ui/layout';
import { Button, Card, Chip, Field, IconButton, Press, Row, SectionHeader, Spacer } from '../../../ui/primitives';
import { useTheme } from '../../../ui/theme/ThemeProvider';
import { neu, space } from '../../../ui/theme/tokens';

export default function CustomEdit() {
  const { c } = useTheme();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const [name, setName] = useState('');
  const [category, setCategory] = useState<SportCategory>('custom');
  const [icon, setIcon] = useState('star');
  const [duration, setDuration] = useState('');
  const [metrics, setMetrics] = useState<CustomMetric[]>([{ key: 'm1', label: '', unit: '' }]);

  useEffect(() => {
    if (!id) return;
    void getCustomActivity(id).then((a) => {
      if (!a) return;
      setName(a.name);
      setCategory(a.category);
      setIcon(a.icon);
      setDuration(a.defaultDurationMin ? String(a.defaultDurationMin) : '');
      setMetrics(a.metrics.length ? a.metrics : [{ key: 'm1', label: '', unit: '' }]);
    });
  }, [id]);

  const save = async () => {
    if (!name.trim()) return Alert.alert('Falta el nombre', 'Ponle nombre a la actividad.');
    const ms = metrics.filter((m) => m.label.trim()).map((m, i) => ({ key: m.key || `m${i + 1}`, label: m.label.trim(), unit: m.unit.trim() }));
    await saveCustomActivity({ id, name, category, icon, metrics: ms, defaultDurationMin: parseDecimal(duration) });
    router.back();
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Screen header={<StackHeader title={id ? 'Editar actividad' : 'Nueva actividad'} />}>
        <Field label="Nombre" value={name} onChangeText={setName} placeholder="Ej.: Escalada" />
        <Spacer h={space.lg} />
        <SectionHeader title="Categoría" />
        <Row gap={8} style={{ flexWrap: 'wrap' }}>
          {CATEGORY_ORDER.map((cat) => (
            <Chip key={cat} label={CATEGORY_LABEL[cat]} selected={category === cat} onPress={() => setCategory(cat)} />
          ))}
        </Row>
        <Spacer h={space.lg} />
        <SectionHeader title="Icono" />
        <Row gap={8} style={{ flexWrap: 'wrap' }}>
          {ICON_CHOICES.map((ic) => (
            <Press key={ic} haptic="select" onPress={() => setIcon(ic)} accessibilityRole="button" accessibilityState={{ selected: icon === ic }} accessibilityLabel={`Icono ${ic}`} style={[{ width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' }, neu(c, icon === ic ? 'inset' : 'raised', 3)]}>
              <SportIcon name={ic} size={22} color={icon === ic ? c.accent : c.ink2} />
            </Press>
          ))}
        </Row>
        <Spacer h={space.lg} />
        <Field label="Duración habitual" value={duration} onChangeText={setDuration} keyboardType="number-pad" suffix="min" placeholder="Opcional" />
        <Spacer h={space.xl} />
        <SectionHeader title="Métricas" />
        <View style={{ gap: space.sm }}>
          {metrics.map((m, i) => (
            <Card key={m.key + i} pad={space.md}>
              <Row gap={space.sm} align="flex-end">
                <View style={{ flex: 1.6 }}><Field label={`Métrica ${i + 1}`} value={m.label} onChangeText={(t) => setMetrics((l) => l.map((x, j) => (j === i ? { ...x, label: t } : x)))} placeholder="Vías completadas" /></View>
                <View style={{ flex: 1 }}><Field label="Unidad" value={m.unit} onChangeText={(t) => setMetrics((l) => l.map((x, j) => (j === i ? { ...x, unit: t } : x)))} placeholder="vías" autoCapitalize="none" /></View>
                <IconButton label={`Quitar métrica ${i + 1}`} icon={<Trash size={16} color={c.danger} />} onPress={() => setMetrics((l) => l.filter((_, j) => j !== i))} />
              </Row>
            </Card>
          ))}
        </View>
        <Button label="Añadir métrica" variant="quiet" icon={<Plus size={16} color={c.ink} />} onPress={() => setMetrics((l) => [...l, { key: `m${Date.now()}`, label: '', unit: '' }])} style={{ alignSelf: 'flex-start', marginTop: space.sm }} />
        <Spacer h={space.xl} />
        <Button label="Guardar" size="lg" onPress={save} full />
        {id ? <Button label="Archivar" variant="ghost" style={{ marginTop: space.sm }} onPress={async () => { await archiveCustomActivity(id); router.back(); }} /> : null}
      </Screen>
    </KeyboardAvoidingView>
  );
}
