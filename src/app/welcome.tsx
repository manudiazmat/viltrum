import { router } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { saveMeasurement } from '../db/repos/body';
import { saveProfile } from '../db/repos/core';
import { parseDecimal } from '../domain/format';
import { todayISO } from '../domain/time';
import { useApp } from '../state/app';
import { Mark, MarkBadge, Wordmark } from '../ui/brand';
import { Button, Field, Row, Spacer, T } from '../ui/primitives';
import { useTheme } from '../ui/theme/ThemeProvider';
import { space } from '../ui/theme/tokens';

/** dd/mm/aaaa → YYYY-MM-DD, or null if invalid. */
function parseBirth(text: string): string | null | 'invalid' {
  const t = text.trim();
  if (!t) return null;
  const m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(t);
  if (!m) return 'invalid';
  const [d, mo, y] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const date = new Date(y, mo - 1, d);
  if (date.getMonth() !== mo - 1 || y < 1900 || date > new Date()) return 'invalid';
  return `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

export default function Welcome() {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const [step, setStep] = useState<0 | 1>(0);
  const [name, setName] = useState('');
  const [height, setHeight] = useState('175');
  const [weight, setWeight] = useState('');
  const [birth, setBirth] = useState('');
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const load = useApp((s) => s.load);

  const submit = async () => {
    const e: Record<string, string> = {};
    const h = parseDecimal(height);
    const w = parseDecimal(weight);
    const b = parseBirth(birth);
    if (h === null || h < 120 || h > 230) e.height = 'Introduce una altura entre 120 y 230 cm.';
    if (weight.trim() && (w === null || w < 30 || w > 300)) e.weight = 'Introduce un peso entre 30 y 300 kg.';
    if (b === 'invalid') e.birth = 'Usa el formato dd/mm/aaaa.';
    setErrors(e);
    if (Object.keys(e).length) return;
    setSaving(true);
    await saveProfile({ name: name.trim(), heightCm: h ?? 175, startWeightKg: w, birthDate: b === 'invalid' ? null : b, onboarded: true });
    if (w) await saveMeasurement({ date: todayISO(), weightKg: w, waistCm: null, chestCm: null, armCm: null, thighCm: null, hipCm: null, notes: 'Peso inicial' });
    await load();
    router.replace('/');
  };

  if (step === 0) {
    return (
      <ScrollView style={{ flex: 1, backgroundColor: c.ground }} contentContainerStyle={{ flexGrow: 1, paddingTop: insets.top + space.xl, paddingHorizontal: space.margin, paddingBottom: insets.bottom + space.lg, justifyContent: 'space-between', gap: space.xl }}>
        <View style={{ alignItems: 'center', gap: space.xl, marginTop: space.xl }}>
          <Mark size={200} />
          <Wordmark size="l" />
        </View>
        <View style={{ gap: space.md }}>
          <T v="title" center accessibilityRole="header">Cada sesión cuenta.</T>
          <T v="body" tone="ink2" center>
            Planifica tu semana, entrena y mira cómo avanzas. Todo se guarda en tu iPhone.
          </T>
          <Spacer h={space.sm} />
          <Button label="Empezar" size="lg" onPress={() => setStep(1)} full />
        </View>
      </ScrollView>
    );
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: c.ground }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={{ paddingTop: insets.top + space.lg, paddingHorizontal: space.margin, paddingBottom: insets.bottom + space.xl, gap: space.lg }} keyboardShouldPersistTaps="handled">
        <MarkBadge size={52} />
        <View style={{ gap: space.xs }}>
          <T v="title" accessibilityRole="header">
            Tu punto de partida
          </T>
          <T v="body" tone="ink2">
            Sirve para calcular calorías. Puedes cambiarlo cuando quieras en Perfil.
          </T>
        </View>
        <Field label="Nombre" value={name} onChangeText={setName} placeholder="Cómo quieres que te salude" autoComplete="given-name" textContentType="givenName" returnKeyType="next" />
        <Row gap={space.sm} align="flex-start">
          <View style={{ flex: 1 }}>
            <Field label="Altura" value={height} onChangeText={setHeight} keyboardType="decimal-pad" suffix="cm" error={errors.height} />
          </View>
          <View style={{ flex: 1 }}>
            <Field label="Peso actual" value={weight} onChangeText={setWeight} keyboardType="decimal-pad" suffix="kg" placeholder="Opcional" error={errors.weight} />
          </View>
        </Row>
        <T v="meta" tone="muted">
          Tus datos se quedan en este dispositivo.
        </T>
        <Button label="Continuar" size="lg" onPress={submit} loading={saving} full />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
