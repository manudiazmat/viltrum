import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, View } from 'react-native';
import { saveProfile } from '../../db/repos/core';
import { fmtDuration, fmtNumber, parseDecimal } from '../../domain/format';
import { ageFrom } from '../../domain/time';
import type { ThemePreference } from '../../domain/types';
import { clearPrivacyZone, getPrivacyZone, setPrivacyZoneHere } from '../../services/privacy';
import { useApp } from '../../state/app';
import { ListRow, Segmented, Stepper, SwitchRow } from '../../ui/controls';
import { Screen, StackHeader } from '../../ui/layout';
import { MarkBadge, Wordmark } from '../../ui/brand';
import { Button, Card, Divider, Field, Row, SectionHeader, Spacer, T } from '../../ui/primitives';
import { space } from '../../ui/theme/tokens';

export default function Profile() {
  const profile = useApp((s) => s.profile);
  const settings = useApp((s) => s.settings);
  const update = useApp((s) => s.updateSetting);
  const [name, setName] = useState(profile?.name ?? '');
  const [height, setHeight] = useState(String(profile?.heightCm ?? 175));
  const [weight, setWeight] = useState(profile?.startWeightKg ? String(profile.startWeightKg).replace('.', ',') : '');
  const [birth, setBirth] = useState(profile?.birthDate ?? '');
  const [prefs, setPrefs] = useState(profile?.trainingPreferences ?? '');
  const [zone, setZone] = useState<boolean>(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    void getPrivacyZone().then((z) => setZone(!!z));
  }, []);

  const save = async () => {
    const h = parseDecimal(height);
    const w = parseDecimal(weight);
    if (h === null || h < 120 || h > 230) return Alert.alert('Altura no válida', 'Introduce una altura entre 120 y 230 cm.');
    if (weight.trim() && (w === null || w < 30 || w > 300)) return Alert.alert('Peso no válido', 'Introduce un peso entre 30 y 300 kg.');
    if (birth.trim() && !/^\d{4}-\d{2}-\d{2}$/.test(birth.trim())) return Alert.alert('Fecha no válida', 'Usa el formato AAAA-MM-DD.');
    await saveProfile({ name: name.trim(), heightCm: h, startWeightKg: w, birthDate: birth.trim() || null, trainingPreferences: prefs });
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  const age = ageFrom(profile?.birthDate ?? null);

  return (
    <Screen header={<StackHeader title="Perfil" />}>
      <Row gap={14} style={{ marginBottom: space.lg }}>
        <MarkBadge size={56} />
        <View>
          <T v="title">{profile?.name || 'Tu perfil'}</T>
          <T v="meta" tone="muted">
            {fmtNumber(profile?.heightCm ?? 175)} cm{age !== null ? ` · ${age} años` : ''}
          </T>
        </View>
      </Row>

      <SectionHeader title="Datos" />
      <Card style={{ gap: space.md }}>
        <Field label="Nombre" value={name} onChangeText={setName} />
        <Row gap={space.sm} align="flex-start">
          <View style={{ flex: 1 }}>
            <Field label="Altura" value={height} onChangeText={setHeight} keyboardType="decimal-pad" suffix="cm" />
          </View>
          <View style={{ flex: 1 }}>
            <Field label="Peso inicial" value={weight} onChangeText={setWeight} keyboardType="decimal-pad" suffix="kg" />
          </View>
        </Row>
        <Field label="Fecha de nacimiento" value={birth} onChangeText={setBirth} placeholder="AAAA-MM-DD" />
        <Field label="Preferencias de entrenamiento" value={prefs} onChangeText={setPrefs} multiline placeholder="Ej.: entreno por la tarde, rodilla izquierda sensible" style={{ minHeight: 64 }} />
        <Row gap={space.sm}>
          <Button label="Guardar" onPress={save} />
          {saved ? (
            <T v="label" tone="positive">
              Guardado
            </T>
          ) : null}
        </Row>
        <T v="meta" tone="muted">
          Unidades métricas (kg, km, cm). El peso actual se lleva en Progreso › Cuerpo.
        </T>
      </Card>

      <Spacer h={space.xl} />
      <SectionHeader title="Social" />
      <Card pad={space.md}>
        <ListRow title="Perfil social, amigos y chats" body="Tu nombre y foto para tus amigos, rachas y entrenador IA" onPress={() => router.push('/social')} />
      </Card>

      <Spacer h={space.xl} />
      <SectionHeader title="Objetivos" />
      <Card pad={space.md}>
        <ListRow title="Objetivos semanales y mensuales" body="Sesiones, distancia, tiempo, volumen o rounds" onPress={() => router.push('/profile/goals')} />
      </Card>

      <Spacer h={space.xl} />
      <SectionHeader title="Apariencia" />
      <Segmented<ThemePreference>
        options={[
          { key: 'dark', label: 'Oscuro' },
          { key: 'light', label: 'Claro' },
          { key: 'system', label: 'Sistema' },
        ]}
        value={settings.theme}
        onChange={(v) => update('theme', v)}
      />

      <Spacer h={space.xl} />
      <SectionHeader title="Entrenamiento" />
      <Card pad={space.md}>
        <SwitchRow title="Sonidos" body="Campana de round, fin de descanso e intervalos" value={settings.sounds} onChange={(v) => update('sounds', v)} />
        <Divider />
        <SwitchRow title="Vibraciones" value={settings.haptics} onChange={(v) => update('haptics', v)} />
        <Divider />
        <SwitchRow title="Avisos con la pantalla bloqueada" body="Notificaciones locales al terminar un descanso o un round" value={settings.notifications} onChange={(v) => update('notifications', v)} />
        <Divider />
        <SwitchRow title="Mantener la pantalla encendida" body="Durante temporizadores y seguimiento" value={settings.keepScreenAwake} onChange={(v) => update('keepScreenAwake', v)} />
        <Divider />
        <View style={{ paddingVertical: space.sm }}>
          <Stepper label="Descanso por defecto entre series" value={settings.defaultRestSeconds} step={15} min={15} max={600} unit="s" format={fmtDuration} onChange={(v) => update('defaultRestSeconds', v)} />
        </View>
        <Divider />
        <View style={{ paddingVertical: space.sm }}>
          <Stepper label="Cuenta atrás antes de empezar" value={settings.countdownSeconds} step={5} min={0} max={30} unit="s" format={fmtDuration} onChange={(v) => update('countdownSeconds', v)} />
        </View>
      </Card>

      <Spacer h={space.xl} />
      <SectionHeader title="GPS y privacidad" />
      <Card pad={space.md}>
        <SwitchRow title="Autopausa" body="Pausa el cronómetro cuando te detienes" value={settings.autoPause} onChange={(v) => update('autoPause', v)} />
        <Divider />
        <View style={{ paddingVertical: space.sm }}>
          <Stepper label="Precisión mínima aceptada" value={settings.gpsAccuracyThresholdM} step={5} min={10} max={60} unit="m" onChange={(v) => update('gpsAccuracyThresholdM', v)} />
        </View>
        <Divider />
        <SwitchRow title="Zona privada" body="Oculta el inicio y el final de las rutas cerca de un punto (por ejemplo, tu casa)" value={settings.hidePrivacyZone} onChange={(v) => update('hidePrivacyZone', v)} />
        {settings.hidePrivacyZone ? (
          <View style={{ gap: space.sm, paddingBottom: space.sm }}>
            <Stepper label="Radio" value={settings.privacyZoneRadiusM} step={50} min={100} max={1000} unit="m" onChange={(v) => update('privacyZoneRadiusM', v)} />
            <T v="meta" tone="muted">
              {zone ? 'Zona guardada en el llavero del iPhone.' : 'Aún no hay zona guardada.'}
            </T>
            <Row gap={space.xs}>
              <Button
                label={zone ? 'Mover aquí' : 'Usar mi ubicación'}
                variant="quiet"
                onPress={async () => {
                  try {
                    await setPrivacyZoneHere();
                    setZone(true);
                  } catch (e) {
                    Alert.alert('Ubicación', e instanceof Error ? e.message : String(e));
                  }
                }}
              />
              {zone ? <Button label="Borrar" variant="ghost" onPress={async () => { await clearPrivacyZone(); setZone(false); }} /> : null}
            </Row>
          </View>
        ) : null}
      </Card>

      <Spacer h={space.xl} />
      <SectionHeader title="Datos" />
      <Card pad={space.md}>
        <ListRow title="Copia de seguridad y almacenamiento" body="Exportar, importar, borrar datos" onPress={() => router.push('/profile/data')} />
        <Divider />
        <ListRow title="Privacidad e integraciones" body="Qué se guarda y qué está preparado" onPress={() => router.push('/profile/privacy')} />
      </Card>

      <Spacer h={space.xxl} />
      <View style={{ alignItems: 'center', gap: 6 }}>
        <Wordmark size="s" />
        <T v="micro" tone="muted">
          Versión 0.7.0
        </T>
      </View>
    </Screen>
  );
}
