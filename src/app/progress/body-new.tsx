import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, View } from 'react-native';
import { saveMeasurement } from '../../db/repos/body';
import { parseDecimal } from '../../domain/format';
import { formatLongDate, todayISO } from '../../domain/time';
import type { ISODate } from '../../domain/types';
import { Screen, StackHeader } from '../../ui/layout';
import { MonthGrid } from '../../ui/MonthGrid';
import { Button, Card, Field, Press, Row, Spacer, T } from '../../ui/primitives';
import { space } from '../../ui/theme/tokens';

export default function NewMeasurement() {
  const [date, setDate] = useState<ISODate>(todayISO());
  const [month, setMonth] = useState<ISODate>(todayISO());
  const [cal, setCal] = useState(false);
  const [v, setV] = useState<Record<string, string>>({});
  const [notes, setNotes] = useState('');
  const f = (k: string) => parseDecimal(v[k] ?? '');
  const set = (k: string) => (t: string) => setV((x) => ({ ...x, [k]: t }));

  const save = async () => {
    const vals = { weightKg: f('w'), waistCm: f('waist'), chestCm: f('chest'), armCm: f('arm'), thighCm: f('thigh'), hipCm: f('hip') };
    if (Object.values(vals).every((x) => x === null)) return Alert.alert('Sin datos', 'Introduce al menos una medida.');
    if (vals.weightKg !== null && (vals.weightKg < 30 || vals.weightKg > 300)) return Alert.alert('Peso no válido', 'Entre 30 y 300 kg.');
    for (const [k, x] of Object.entries(vals)) if (k !== 'weightKg' && x !== null && (x < 10 || x > 250)) return Alert.alert('Medida no válida', 'Los perímetros van de 10 a 250 cm.');
    await saveMeasurement({ date, ...vals, notes });
    router.back();
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Screen header={<StackHeader title="Nueva medición" />}>
        <Card style={{ gap: space.sm }}>
          <Press haptic={false} onPress={() => setCal((x) => !x)} accessibilityRole="button" accessibilityLabel={`Fecha ${formatLongDate(date)}. Cambiar`}>
            <Row justify="space-between">
              <View><T v="meta" tone="muted">Fecha</T><T v="subheading">{formatLongDate(date)}</T></View>
              <T v="label" tone="muted">{cal ? 'Cerrar' : 'Cambiar'}</T>
            </Row>
          </Press>
          {cal ? <MonthGrid month={month} onMonth={setMonth} selected={date} onSelect={(d) => { if (d <= todayISO()) { setDate(d); setCal(false); } }} /> : null}
        </Card>
        <Spacer />
        <View style={{ gap: space.md }}>
          <Field label="Peso" value={v.w ?? ''} onChangeText={set('w')} keyboardType="decimal-pad" suffix="kg" hint="Mejor en ayunas y a la misma hora." />
          <Row gap={space.sm} align="flex-start">
            <View style={{ flex: 1 }}><Field label="Cintura" value={v.waist ?? ''} onChangeText={set('waist')} keyboardType="decimal-pad" suffix="cm" /></View>
            <View style={{ flex: 1 }}><Field label="Pecho" value={v.chest ?? ''} onChangeText={set('chest')} keyboardType="decimal-pad" suffix="cm" /></View>
          </Row>
          <Row gap={space.sm} align="flex-start">
            <View style={{ flex: 1 }}><Field label="Brazo" value={v.arm ?? ''} onChangeText={set('arm')} keyboardType="decimal-pad" suffix="cm" /></View>
            <View style={{ flex: 1 }}><Field label="Muslo" value={v.thigh ?? ''} onChangeText={set('thigh')} keyboardType="decimal-pad" suffix="cm" /></View>
          </Row>
          <Field label="Cadera" value={v.hip ?? ''} onChangeText={set('hip')} keyboardType="decimal-pad" suffix="cm" />
          <Field label="Notas" value={notes} onChangeText={setNotes} multiline />
        </View>
        <Spacer h={space.xl} />
        <Button label="Guardar" size="lg" onPress={save} full />
      </Screen>
    </KeyboardAvoidingView>
  );
}
