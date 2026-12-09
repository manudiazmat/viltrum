import { router } from 'expo-router';
import { Trash } from 'lucide-react-native';
import { useState } from 'react';
import { Alert, View } from 'react-native';
import { deleteRoute, gpsHistory, listRoutes } from '../../db/repos/gps';
import { fmtDuration, fmtKm, fmtNumber, fmtPace, fmtSpeed } from '../../domain/format';
import { getSport } from '../../domain/sports';
import { dateOfMillis, formatShortDate } from '../../domain/time';
import { useQuery } from '../../state/useQuery';
import { Segmented } from '../../ui/controls';
import { Screen, StackHeader } from '../../ui/layout';
import { Card, Divider, IconButton, Press, Row, Spacer, T } from '../../ui/primitives';
import { RouteMap } from '../../ui/RouteMap';
import { SportGlyph } from '../../ui/sport';
import { EmptyState, ErrorState, LoadingList } from '../../ui/states';
import { useTheme } from '../../ui/theme/ThemeProvider';
import { radius, space } from '../../ui/theme/tokens';

/** Route history (every GPS activity) and favourite routes. */
export default function RoutesScreen() {
  const { c } = useTheme();
  const [tab, setTab] = useState<'history' | 'favorites'>('history');
  const q = useQuery(async () => ({ hist: await gpsHistory(undefined, 300), fav: await listRoutes() }), [], ['gps', 'sessions']);

  return (
    <Screen header={<StackHeader title="Rutas" />}>
      <Segmented options={[{ key: 'history', label: 'Historial' }, { key: 'favorites', label: 'Favoritas' }]} value={tab} onChange={setTab} />
      <Spacer />
      {q.error ? <ErrorState error={q.error} onRetry={q.reload} /> : null}
      {!q.data && !q.error ? <LoadingList rows={5} /> : null}
      {q.data && tab === 'history' ? (
        q.data.hist.length === 0 ? (
          <EmptyState title="Sin actividades con GPS" body="Tus carreras, rutas y salidas en bici aparecerán aquí con su mapa." />
        ) : (
          <Card pad={space.md}>
            {q.data.hist.map((h, i) => {
              const speed = getSport(h.sportId).speedMetric === 'speed';
              return (
                <View key={h.sessionId}>
                  {i > 0 ? <Divider inset={60} /> : null}
                  <Press haptic={false} scale={0.985} onPress={() => router.push({ pathname: '/session/[id]', params: { id: h.sessionId } })} accessibilityRole="button" accessibilityLabel={`${h.title}, ${fmtKm(h.distanceM)} kilómetros`}>
                    <Row gap={space.md} style={{ paddingVertical: 10 }}>
                      <SportGlyph sportId={h.sportId} />
                      <View style={{ flex: 1 }}>
                        <T v="bodyMedium" numberOfLines={1}>{h.title}</T>
                        <T v="meta" tone="muted">{formatShortDate(dateOfMillis(h.startedAt))} · {fmtDuration(h.movingSeconds)} · {speed ? `${fmtSpeed(h.avgSpeedKmh)} km/h` : `${fmtPace(h.avgPace)} /km`} · {fmtNumber(h.elevationGainM)} m+</T>
                      </View>
                      <T v="figureS" style={{ fontSize: 17 }}>{fmtKm(h.distanceM)} km</T>
                    </Row>
                  </Press>
                </View>
              );
            })}
          </Card>
        )
      ) : null}
      {q.data && tab === 'favorites' ? (
        q.data.fav.length === 0 ? (
          <EmptyState title="Sin rutas favoritas" body="Al terminar una actividad con GPS puedes guardarla como ruta favorita." />
        ) : (
          <View style={{ gap: space.md }}>
            {q.data.fav.map((r) => (
              <Card key={r.id} pad={space.sm}>
                <RouteMap points={r.points.map(([lat, lng]) => ({ lat, lng }))} interactive={false} style={{ height: 160, borderRadius: radius.md }} />
                <Row justify="space-between" style={{ padding: space.sm }}>
                  <View style={{ flex: 1 }}>
                    <T v="subheading">{r.name}</T>
                    <T v="meta" tone="muted">{getSport(r.sportId).name} · {fmtKm(r.distanceM)} km</T>
                  </View>
                  <IconButton label="Quitar de favoritas" icon={<Trash size={18} color={c.danger} />} onPress={() => Alert.alert('Quitar ruta', `¿Quitar «${r.name}» de favoritas? La actividad original se conserva.`, [{ text: 'Cancelar', style: 'cancel' }, { text: 'Quitar', style: 'destructive', onPress: () => deleteRoute(r.id) }])} />
                </Row>
              </Card>
            ))}
          </View>
        )
      ) : null}
    </Screen>
  );
}
