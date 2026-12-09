import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { router } from 'expo-router';
import { Crosshair, Lock, Map as MapIcon, Pause, Play, Rows3, Square, Unlock } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { Alert, Platform, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getActive } from '../../../db/repos/core';
import { getPoints } from '../../../db/repos/gps';
import { discardSession } from '../../../db/repos/sessions';
import { fmtDuration, fmtKm, fmtNumber, fmtPace, fmtSpeed } from '../../../domain/format';
import { currentPaceSecPerKm, elevationGainLoss, haversine, type TrackPoint } from '../../../domain/gps';
import { getSport } from '../../../domain/sports';
import { notifyHaptic, playCue } from '../../../services/feedback';
import { discardTracking, finishTracking, getTrackingState, pauseTracking, resumeTracking, signalHealth, subscribeTracking, trackingElapsedMs, type TrackingState } from '../../../services/tracking';
import { useApp } from '../../../state/app';
import { useNow } from '../../../state/useQuery';
import { IconButton, Press, Row, T } from '../../../ui/primitives';
import { RouteMap, type RouteMapHandle } from '../../../ui/RouteMap';
import { useTheme } from '../../../ui/theme/ThemeProvider';
import { neu, radius, space } from '../../../ui/theme/tokens';

/** Live GPS screen: full-screen map, the numbers that matter, pause/finish, touch lock. */
export default function GpsLive() {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const keepAwake = useApp((s) => s.settings.keepScreenAwake);
  const [st, setSt] = useState<TrackingState | null>(null);
  const [points, setPoints] = useState<TrackPoint[]>([]);
  const [locked, setLocked] = useState(false);
  const [simple, setSimple] = useState(false);
  const [follow, setFollow] = useState(true);
  const [busy, setBusy] = useState(false);
  const dist = useRef(0);
  const kmDone = useRef(0);
  const kmCue = useRef(true);
  const map = useRef<RouteMapHandle>(null);
  const now = useNow(!!st && !st.manualPaused, 1000);

  // Web build: keep the screen awake while tracking (the browser stops GPS when it sleeps).
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof navigator === 'undefined' || !('wakeLock' in navigator)) return;
    let lock: { release: () => Promise<void> } | null = null;
    const take = () => {
      if (document.visibilityState !== 'visible') return;
      (navigator as unknown as { wakeLock: { request: (t: 'screen') => Promise<{ release: () => Promise<void> }> } }).wakeLock
        .request('screen')
        .then((l) => { lock = l; })
        .catch(() => {});
    };
    take();
    document.addEventListener('visibilitychange', take);
    return () => {
      document.removeEventListener('visibilitychange', take);
      void lock?.release().catch(() => {});
    };
  }, []);

  useEffect(() => {
    let off: (() => void) | null = null;
    void (async () => {
      const s = await getTrackingState();
      if (!s) {
        router.replace('/train');
        return;
      }
      const prefs = await getActive<{ kmCue: boolean }>('gps-prefs');
      kmCue.current = prefs?.kmCue ?? true;
      const pts = await getPoints(s.sessionId);
      dist.current = sumDistance(pts);
      kmDone.current = Math.floor(dist.current / 1000);
      setPoints(pts);
      setSt({ ...s });
      off = subscribeTracking(({ state, added }) => {
        setSt({ ...state });
        if (!added.length) return;
        setPoints((prev) => {
          const all = [...prev, ...added];
          for (let i = Math.max(1, prev.length); i < all.length; i++) {
            if (all[i].segment === all[i - 1].segment) dist.current += haversine(all[i - 1].lat, all[i - 1].lng, all[i].lat, all[i].lng);
          }
          const km = Math.floor(dist.current / 1000);
          if (km > kmDone.current) {
            kmDone.current = km;
            if (kmCue.current) {
              void playCue('bell');
              notifyHaptic('success');
            }
          }
          return all;
        });
      });
    })();
    return () => off?.();
  }, []);

  useEffect(() => {
    if (!keepAwake) return;
    void activateKeepAwakeAsync('gps').catch(() => {});
    return () => void deactivateKeepAwake('gps').catch(() => {});
  }, [keepAwake]);

  if (!st) return <View style={{ flex: 1, backgroundColor: c.ground }} />;
  const sport = getSport(st.sportId);
  const elapsedS = trackingElapsedMs(st, now) / 1000;
  const movingS = movingTime(points);
  const pace = currentPaceSecPerKm(points, 25);
  const avgPace = dist.current > 50 ? movingS / (dist.current / 1000) : null;
  const speedKmh = pace ? 3600 / pace : null;
  const avgSpeed = movingS > 0 ? (dist.current / movingS) * 3.6 : null;
  const elev = elevationGainLoss(points).gain;
  const signal = signalHealth(st, now);
  const paused = st.manualPaused;
  const usesSpeed = sport.speedMetric === 'speed';

  const finish = () =>
    Alert.alert('Finalizar actividad', `${fmtKm(dist.current)} km en ${fmtDuration(elapsedS)}.`, [
      { text: 'Seguir', style: 'cancel' },
      {
        text: 'Descartar',
        style: 'destructive',
        onPress: () =>
          Alert.alert('Descartar actividad', 'Se borrará el recorrido. No se puede deshacer.', [
            { text: 'Cancelar', style: 'cancel' },
            { text: 'Descartar', style: 'destructive', onPress: async () => { const id = await discardTracking(); if (id) await discardSession(id); router.replace('/train'); } },
          ]),
      },
      {
        text: 'Guardar',
        onPress: async () => {
          setBusy(true);
          const r = await finishTracking();
          setBusy(false);
          if (r) router.replace({ pathname: '/session/finish', params: { id: r.sessionId } });
        },
      },
    ]);

  const metrics = (
    <View style={{ gap: space.md }}>
      <Row justify="space-between" align="flex-end">
        <View>
          <T v="meta" tone="muted">Distancia</T>
          <Row gap={6} align="flex-end">
            <T v="figureXL" style={simple ? { fontSize: 96, lineHeight: 98 } : undefined}>{fmtKm(dist.current)}</T>
            <T v="label" tone="muted" style={{ marginBottom: 10 }}>km</T>
          </Row>
        </View>
        <View style={{ alignItems: 'flex-end' }}>
          <T v="meta" tone="muted">Tiempo</T>
          <T v="figureL" style={simple ? { fontSize: 56, lineHeight: 60 } : undefined}>{fmtDuration(elapsedS)}</T>
        </View>
      </Row>
      <Row justify="space-between">
        <Metric label={usesSpeed ? 'Velocidad' : 'Ritmo actual'} value={usesSpeed ? fmtSpeed(speedKmh) : fmtPace(pace)} unit={usesSpeed ? 'km/h' : '/km'} big={simple} />
        <Metric label={usesSpeed ? 'Vel. media' : 'Ritmo medio'} value={usesSpeed ? fmtSpeed(avgSpeed) : fmtPace(avgPace)} unit={usesSpeed ? 'km/h' : '/km'} big={simple} />
        <Metric label="Desnivel +" value={fmtNumber(elev)} unit="m" big={simple} />
      </Row>
      {!usesSpeed ? <T v="micro" tone="muted">Velocidad {fmtSpeed(speedKmh)} km/h · Frecuencia cardíaca: sin fuente conectada</T> : <T v="micro" tone="muted">Frecuencia cardíaca: sin fuente conectada</T>}
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: c.ground }}>
      {!simple ? (
        <RouteMap ref={map} points={points} live follow={follow} onUserPan={() => setFollow(false)} style={{ position: 'absolute', inset: 0 }} edgePadding={{ top: 120, right: 40, bottom: 360, left: 40 }} />
      ) : null}

      {/* Top status */}
      <View style={{ position: 'absolute', top: insets.top + space.xs, left: space.md, right: space.md }}>
        <Row justify="space-between">
          <View style={[{ borderRadius: radius.pill, paddingHorizontal: 14, height: 40, flexDirection: 'row', alignItems: 'center', gap: 8 }, neu(c, 'raised', 4)]} accessibilityLiveRegion="polite">
            <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: signal === 'good' ? c.positive : signal === 'weak' ? c.warning : c.danger }} />
            <T v="label">
              {paused ? 'En pausa' : st.autoPaused ? 'Autopausa' : signal === 'lost' ? 'Sin señal GPS' : signal === 'searching' ? 'Buscando GPS' : signal === 'weak' ? 'Señal débil' : sport.name}
            </T>
          </View>
          <Row gap={8}>
            {!simple && !follow ? <IconButton label="Centrar mapa" tone="raised" icon={<Crosshair size={18} color={c.ink} />} onPress={() => { setFollow(true); map.current?.recenter(); }} /> : null}
            <IconButton label={simple ? 'Mostrar mapa' : 'Solo métricas'} tone="raised" icon={simple ? <MapIcon size={18} color={c.ink} /> : <Rows3 size={18} color={c.ink} />} onPress={() => setSimple((v) => !v)} disabled={locked} />
          </Row>
        </Row>
        {st.mode === 'foreground' ? <T v="micro" tone="warning" style={{ marginTop: 6, backgroundColor: c.ground, alignSelf: 'flex-start', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8 }}>Ubicación solo «Al usar la app»: mantén VILTRUM abierta.</T> : null}
      </View>

      {/* Metrics panel */}
      <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, top: simple ? insets.top + 70 : undefined, backgroundColor: c.ground, boxShadow: `0px -6px 18px ${c.shade}`, borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingHorizontal: space.margin, paddingTop: space.lg, paddingBottom: insets.bottom + space.md, justifyContent: simple ? 'space-between' : undefined, gap: space.lg }}>
        {metrics}
        <Row gap={space.md} justify="center" style={{ opacity: locked ? 0.35 : 1 }}>
          <Press disabled={locked || busy} onPress={finish} accessibilityRole="button" accessibilityLabel="Finalizar" style={[{ width: 72, height: 72, borderRadius: 36, alignItems: 'center', justifyContent: 'center' }, neu(c, 'raised', 6)]}>
            <Square size={24} color={c.ink} fill={c.ink} />
          </Press>
          <Press disabled={locked} haptic="medium" onPress={() => (paused ? resumeTracking() : pauseTracking())} accessibilityRole="button" accessibilityLabel={paused ? 'Reanudar' : 'Pausar'} style={[{ width: 96, height: 96, borderRadius: 48, alignItems: 'center', justifyContent: 'center' }, paused ? { backgroundColor: c.accent, boxShadow: `-5px -5px 12px ${c.light}, 6px 6px 14px ${c.shade}` } : neu(c, 'raised', 7)]}>
            {paused ? <Play size={36} color={c.onAccent} fill={c.onAccent} /> : <Pause size={36} color={c.accent} fill={c.accent} />}
          </Press>
          <Press
            haptic="heavy"
            onPress={() => !locked && setLocked(true)}
            onLongPress={() => locked && setLocked(false)}
            delayLongPress={700}
            accessibilityRole="button"
            accessibilityLabel={locked ? 'Pantalla bloqueada. Mantén pulsado para desbloquear' : 'Bloquear controles'}
            style={[{ width: 72, height: 72, borderRadius: 36, alignItems: 'center', justifyContent: 'center' }, locked ? { backgroundColor: c.accent } : neu(c, 'raised', 6)]}
          >
            {locked ? <Lock size={24} color={c.onAccent} /> : <Unlock size={24} color={c.ink} />}
          </Press>
        </Row>
        {locked ? <T v="meta" tone="muted" center>Controles bloqueados. Mantén pulsado el candado para desbloquear.</T> : null}
      </View>
    </View>
  );
}

function Metric({ label, value, unit, big }: { label: string; value: string; unit: string; big?: boolean }) {
  return (
    <View accessible accessibilityLabel={`${label}: ${value} ${unit}`}>
      <T v="meta" tone="muted">{label}</T>
      <Row gap={4} align="flex-end">
        <T v={big ? 'figureL' : 'figureM'}>{value}</T>
        <T v="meta" tone="muted" style={{ marginBottom: 4 }}>{unit}</T>
      </Row>
    </View>
  );
}

function sumDistance(p: TrackPoint[]) {
  let d = 0;
  for (let i = 1; i < p.length; i++) if (p[i].segment === p[i - 1].segment) d += haversine(p[i - 1].lat, p[i - 1].lng, p[i].lat, p[i].lng);
  return d;
}

function movingTime(p: TrackPoint[]) {
  let t = 0;
  for (let i = 1; i < p.length; i++) if (p[i].segment === p[i - 1].segment) t += (p[i].ts - p[i - 1].ts) / 1000;
  return t;
}
