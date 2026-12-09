import * as Location from 'expo-location';
import { router, useLocalSearchParams } from 'expo-router';
import { LocateFixed, ShieldCheck } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Alert, Platform, View } from 'react-native';
import { setActive } from '../../../db/repos/core';
import { createSession, discardSession } from '../../../db/repos/sessions';
import { fmtNumber, parseDecimal } from '../../../domain/format';
import { getSport, sportsByCategory } from '../../../domain/sports';
import { ensureNotificationPermission } from '../../../services/feedback';
import { getTrackingState, locationPermissionLevel, openSystemSettings, requestLocationPermissions, startTracking, type PermissionLevel } from '../../../services/tracking';
import { useApp } from '../../../state/app';
import { SwitchRow } from '../../../ui/controls';
import { HeroCard } from '../../../ui/HeroCard';
import { Screen, StackHeader } from '../../../ui/layout';
import { Button, Card, Chip, Divider, Field, Row, SectionHeader, Spacer, T } from '../../../ui/primitives';
import { useTheme } from '../../../ui/theme/ThemeProvider';
import { space } from '../../../ui/theme/tokens';

const RUN_TYPES = ['Rodaje', 'Series', 'Tempo', 'Tirada larga', 'Recuperación', 'Competición'];

export default function GpsSetup() {
  const { c } = useTheme();
  const params = useLocalSearchParams<{ sport?: string; plannedId?: string }>();
  const [sportId, setSportId] = useState(params.sport || 'run');
  const sport = getSport(sportId);
  const settings = useApp((s) => s.settings);
  const update = useApp((s) => s.updateSetting);
  const [runType, setRunType] = useState('Rodaje');
  const [targetKm, setTargetKm] = useState('');
  const [targetMin, setTargetMin] = useState('');
  const [perm, setPerm] = useState<PermissionLevel | null>(null);
  const [accuracy, setAccuracy] = useState<number | null>(null);
  const [kmCue, setKmCue] = useState(true);
  const [starting, setStarting] = useState(false);

  useEffect(() => {
    void getTrackingState().then((s) => {
      if (s) router.replace('/train/gps/live');
    });
    void locationPermissionLevel().then(setPerm);
  }, []);

  // Warm up the GPS and show the current accuracy before starting.
  useEffect(() => {
    if (perm !== 'always' && perm !== 'foreground') return;
    let sub: Location.LocationSubscription | null = null;
    void Location.watchPositionAsync({ accuracy: Location.Accuracy.BestForNavigation, distanceInterval: 0, timeInterval: 2000 }, (l) => setAccuracy(l.coords.accuracy ?? null))
      .then((s) => (sub = s))
      .catch(() => {});
    return () => sub?.remove();
  }, [perm]);

  const ask = async () => setPerm(await requestLocationPermissions());

  const start = async () => {
    if (perm !== 'always' && perm !== 'foreground') return ask();
    setStarting(true);
    let sessionId: string | null = null;
    try {
      await ensureNotificationPermission();
      sessionId = await createSession({
        sportId,
        title: sport.category === 'run' ? `${runType}` : sport.name,
        plannedId: params.plannedId || null,
        data: { kind: 'gps', runType: sport.category === 'run' ? runType : null, targetDistanceKm: parseDecimal(targetKm), targetTimeMin: parseDecimal(targetMin) },
      });
      await setActive('gps-prefs', { kmCue, targetKm: parseDecimal(targetKm), targetMin: parseDecimal(targetMin) });
      await startTracking(sessionId, sportId);
      router.replace('/train/gps/live');
    } catch (e) {
      if (sessionId) await discardSession(sessionId);
      Alert.alert('No se pudo iniciar el GPS', e instanceof Error ? e.message : String(e));
    } finally {
      setStarting(false);
    }
  };

  const ready = perm === 'always' || perm === 'foreground';
  const accLabel = accuracy === null ? 'Buscando señal…' : accuracy <= 10 ? `Señal buena · ±${fmtNumber(accuracy)} m` : accuracy <= settings.gpsAccuracyThresholdM ? `Señal aceptable · ±${fmtNumber(accuracy)} m` : `Señal débil · ±${fmtNumber(accuracy)} m. Espera al aire libre.`;
  const siblings = sport.category === 'outdoor' ? sportsByCategory('outdoor') : [];

  return (
    <Screen header={<StackHeader title={sport.name} />}>
      <HeroCard
        sportId={sportId}
        kicker="Nueva actividad"
        title={sport.category === 'run' ? runType : sport.name}
        objective={targetKm || targetMin ? `Objetivo: ${[targetKm ? `${targetKm} km` : null, targetMin ? `${targetMin} min` : null].filter(Boolean).join(' en ')}` : 'Sin objetivo: registro libre.'}
        footer={ready ? <Button label="Empezar" size="lg" loading={starting} onPress={start} full /> : <Button label="Permitir ubicación" variant="secondary" onPress={ask} full />}
      />
      <Spacer />
      <Card pad={space.md} style={{ gap: 6 }}>
        <Row gap={10}>
          <LocateFixed size={18} color={ready ? (accuracy !== null && accuracy <= settings.gpsAccuracyThresholdM ? c.positive : c.warning) : c.muted} />
          <T v="label" style={{ flex: 1 }}>{ready ? accLabel : perm === 'services_off' ? 'Los servicios de localización están desactivados.' : 'VILTRUM necesita tu ubicación para medir la actividad.'}</T>
        </Row>
        {Platform.OS === 'web' ? (
          <T v="meta" tone="ink2">
            En la versión web, deja VILTRUM abierta mientras entrenas: si bloqueas el iPhone o cambias de app, la ruta se pausa hasta que vuelvas.
          </T>
        ) : null}
        {perm === 'foreground' && Platform.OS === 'ios' ? (
          <T v="meta" tone="warning">
            Solo tienes permiso «Al usar la app». iOS puede seguir registrando con la pantalla bloqueada si empiezas con la app abierta, pero para que no se corte al cambiar de app elige «Siempre» en Ajustes.
          </T>
        ) : null}
        {Platform.OS !== 'web' && (perm === 'denied' || perm === 'services_off' || perm === 'foreground') ? <Button label="Abrir Ajustes" variant="quiet" onPress={openSystemSettings} style={{ alignSelf: 'flex-start' }} /> : null}
      </Card>

      {siblings.length ? (
        <>
          <Spacer h={space.lg} />
          <SectionHeader title="Actividad" />
          <Row gap={8} style={{ flexWrap: 'wrap' }}>
            {siblings.map((s) => <Chip key={s.id} label={s.name} selected={s.id === sportId} onPress={() => setSportId(s.id)} />)}
          </Row>
        </>
      ) : null}

      {sport.category === 'run' ? (
        <>
          <Spacer h={space.lg} />
          <SectionHeader title="Tipo de carrera" />
          <Row gap={8} style={{ flexWrap: 'wrap' }}>
            {RUN_TYPES.map((t) => <Chip key={t} label={t} selected={runType === t} onPress={() => setRunType(t)} />)}
          </Row>
        </>
      ) : null}

      <Spacer h={space.lg} />
      <SectionHeader title="Objetivo (opcional)" />
      <Row gap={space.sm} align="flex-start">
        <View style={{ flex: 1 }}><Field label="Distancia" value={targetKm} onChangeText={setTargetKm} keyboardType="decimal-pad" suffix="km" /></View>
        <View style={{ flex: 1 }}><Field label="Tiempo" value={targetMin} onChangeText={setTargetMin} keyboardType="number-pad" suffix="min" /></View>
      </Row>

      <Spacer h={space.lg} />
      <SectionHeader title="Durante la actividad" />
      <Card pad={space.md}>
        <SwitchRow title="Aviso en cada kilómetro" body="Sonido y vibración al completar cada km" value={kmCue} onChange={setKmCue} />
        <Divider />
        <SwitchRow title="Autopausa" body="El tiempo se detiene cuando te paras" value={settings.autoPause} onChange={(v) => update('autoPause', v)} />
      </Card>
      <Spacer />
      <Row gap={10} align="flex-start">
        <ShieldCheck size={18} color={c.muted} />
        <T v="meta" tone="muted" style={{ flex: 1 }}>
          La ruta se guarda solo en este iPhone. No se publica ni se comparte tu ubicación en tiempo real. La ubicación solo se usa mientras la actividad está en curso.
        </T>
      </Row>
    </Screen>
  );
}
