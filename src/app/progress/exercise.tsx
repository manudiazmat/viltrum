import { router, useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';
import { exerciseMap } from '../../db/repos/library';
import { exerciseHistory, listRecords } from '../../db/repos/sessions';
import { fmtKg, fmtNumber, fmtVolume } from '../../domain/format';
import { dateOfMillis, formatShortDate } from '../../domain/time';
import { formatRecord } from '../../features/records';
import { useQuery } from '../../state/useQuery';
import { Bars, TrendLine } from '../../ui/charts';
import { Screen, StackHeader } from '../../ui/layout';
import { Card, Divider, Press, Row, SectionHeader, Spacer, Stat, T } from '../../ui/primitives';
import { EmptyState, ErrorState, Skeleton } from '../../ui/states';
import { useTheme } from '../../ui/theme/ThemeProvider';
import { space } from '../../ui/theme/tokens';

export default function ExerciseProgress() {
  const { c } = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useQuery(async () => {
    const ex = (await exerciseMap()).get(id);
    const hist = await exerciseHistory(id, 40);
    const recs = (await listRecords()).filter((r) => r.key === id);
    return { ex, hist, recs };
  }, [id], ['sessions', 'records']);

  if (q.error) return <Screen header={<StackHeader />}><ErrorState error={q.error} onRetry={q.reload} /></Screen>;
  if (!q.data) return <Screen header={<StackHeader />}><Skeleton h={300} /></Screen>;
  const { ex, hist, recs } = q.data;
  const last = hist[hist.length - 1];
  const prev = hist[hist.length - 2];
  const delta = (a?: number, b?: number) => (a !== undefined && b !== undefined ? a - b : null);

  return (
    <Screen header={<StackHeader title="Evolución" />}>
      <T v="title">{ex?.name ?? 'Ejercicio'}</T>
      <Spacer />
      {hist.length === 0 ? (
        <EmptyState title="Sin registros" body="Cuando completes series de este ejercicio verás aquí la evolución de cargas, repeticiones y volumen." />
      ) : (
        <View style={{ gap: space.md }}>
          <Card>
            <Row gap={space.lg} style={{ flexWrap: 'wrap' }}>
              <Stat label="Mejor serie (última sesión)" value={`${fmtKg(last.topKg)} × ${last.topReps}`} unit="kg × reps" size="m" />
              <Stat label="1RM estimado" value={last.e1rm ? fmtKg(last.e1rm) : '—'} unit="kg" size="m" />
            </Row>
            {prev ? (
              <>
                <Divider />
                <T v="meta" tone="muted" style={{ marginTop: space.sm }}>Frente a la sesión anterior</T>
                <Row gap={space.lg} style={{ marginTop: 4 }}>
                  <DeltaText label="Carga" v={delta(last.topKg, prev.topKg)} unit="kg" />
                  <DeltaText label="Reps" v={delta(last.topReps, prev.topReps)} unit="" />
                  <DeltaText label="Volumen" v={delta(last.volume, prev.volume)} unit="kg" />
                </Row>
              </>
            ) : null}
          </Card>
          {hist.length >= 2 ? (
            <Card>
              <T v="subheading">Carga de la mejor serie</T>
              <Spacer h={space.sm} />
              <TrendLine points={hist.map((h) => h.topKg)} format={(n) => `${fmtKg(n)} kg`} xLabels={[formatShortDate(dateOfMillis(hist[0].startedAt)), formatShortDate(dateOfMillis(last.startedAt))]} />
            </Card>
          ) : null}
          <Card>
            <T v="subheading">Volumen por sesión</T>
            <Spacer h={space.sm} />
            <Bars values={hist.slice(-8).map((h) => h.volume)} labels={hist.slice(-8).map((h) => formatShortDate(dateOfMillis(h.startedAt)).split(' ')[0])} format={(n) => fmtNumber(n)} />
          </Card>
          {recs.length ? (
            <Card>
              <T v="subheading" style={{ marginBottom: space.xs }}>Marcas personales</T>
              {recs.map((r) => (
                <Row key={r.id} justify="space-between" style={{ paddingVertical: 6 }}>
                  <T v="label" tone="ink2">{r.kind === 'e1rm' ? '1RM estimado' : r.kind === 'max_weight' ? 'Carga máxima' : 'Repeticiones máximas'}</T>
                  <T v="label" tabular>{formatRecord(r)} · {formatShortDate(dateOfMillis(r.achievedAt))}</T>
                </Row>
              ))}
            </Card>
          ) : null}
          <SectionHeader title="Sesiones" />
          <Card pad={space.md}>
            {[...hist].reverse().map((h, i) => (
              <View key={h.sessionId}>
                {i > 0 ? <Divider /> : null}
                <Press haptic={false} scale={0.985} onPress={() => router.push({ pathname: '/session/[id]', params: { id: h.sessionId } })} accessibilityRole="button">
                  <Row justify="space-between" style={{ paddingVertical: 10 }}>
                    <T v="label" tone="ink2">{formatShortDate(dateOfMillis(h.startedAt))}</T>
                    <T v="label" tabular>{fmtKg(h.topKg)} kg × {h.topReps} · {fmtVolume(h.volume)}</T>
                  </Row>
                </Press>
              </View>
            ))}
          </Card>
        </View>
      )}
      <T v="micro" tone="muted" style={{ marginTop: space.md }} color={c.muted}>El 1RM estimado usa la fórmula de Epley con series de hasta 12 repeticiones.</T>
    </Screen>
  );
}

function DeltaText({ label, v, unit }: { label: string; v: number | null; unit: string }) {
  const { c } = useTheme();
  return (
    <View>
      <T v="meta" tone="muted">{label}</T>
      <T v="label" color={v === null || v === 0 ? c.ink2 : v > 0 ? c.positive : c.warning} tabular>
        {v === null ? '—' : `${v > 0 ? '+' : v < 0 ? '−' : ''}${fmtNumber(Math.abs(v), Number.isInteger(v) ? 0 : 1)}${unit ? ` ${unit}` : ''}`}
      </T>
    </View>
  );
}
