import { Image } from 'expo-image';
import { router } from 'expo-router';
import { Camera, ImagePlus, Plus, Trash } from 'lucide-react-native';
import { useState } from 'react';
import { ActionSheetIOS, Alert, Platform, View } from 'react-native';
import { deleteMeasurement, listMeasurements, listPhotos } from '../../db/repos/body';
import { fmtKg, fmtNumber } from '../../domain/format';
import { trailingAverage } from '../../domain/stats';
import { formatShortDate, todayISO } from '../../domain/time';
import type { BodyMeasurement, ProgressPhoto } from '../../domain/types';
import { addProgressPhoto, removeProgressPhoto } from '../../services/photos';
import { useQuery } from '../../state/useQuery';
import { TrendLine } from '../../ui/charts';
import { Screen, StackHeader } from '../../ui/layout';
import { Button, Card, Chip, Divider, IconButton, Press, Row, SectionHeader, Spacer, T } from '../../ui/primitives';
import { EmptyState, ErrorState, Skeleton } from '../../ui/states';
import { useTheme } from '../../ui/theme/ThemeProvider';
import { neu, radius, space } from '../../ui/theme/tokens';

type Key = 'weightKg' | 'waistCm' | 'chestCm' | 'armCm' | 'thighCm' | 'hipCm';
const METRICS: { key: Key; label: string; unit: string }[] = [
  { key: 'weightKg', label: 'Peso', unit: 'kg' },
  { key: 'waistCm', label: 'Cintura', unit: 'cm' },
  { key: 'chestCm', label: 'Pecho', unit: 'cm' },
  { key: 'armCm', label: 'Brazo', unit: 'cm' },
  { key: 'thighCm', label: 'Muslo', unit: 'cm' },
  { key: 'hipCm', label: 'Cadera', unit: 'cm' },
];

export default function BodyScreen() {
  const { c } = useTheme();
  const q = useQuery(async () => ({ m: await listMeasurements(), p: await listPhotos() }), [], ['body']);
  const [metric, setMetric] = useState<Key>('weightKg');
  const [compare, setCompare] = useState<string[]>([]);
  const [photo, setPhoto] = useState<ProgressPhoto | null>(null);

  const addPhoto = () => {
    const run = async (src: 'camera' | 'library') => {
      try {
        await addProgressPhoto(src, todayISO(), 'front');
      } catch (e) {
        Alert.alert('Fotos', e instanceof Error ? e.message : String(e));
      }
    };
    if (Platform.OS === 'ios') ActionSheetIOS.showActionSheetWithOptions({ options: ['Hacer foto', 'Elegir de la fototeca', 'Cancelar'], cancelButtonIndex: 2 }, (i) => (i === 0 ? run('camera') : i === 1 ? run('library') : null));
    else void run('library');
  };

  if (q.error) return <Screen header={<StackHeader />}><ErrorState error={q.error} onRetry={q.reload} /></Screen>;
  if (!q.data) return <Screen header={<StackHeader />}><Skeleton h={300} /></Screen>;
  const { m, p } = q.data;
  const meta = METRICS.find((x) => x.key === metric)!;
  const series = m.filter((x) => x[metric] !== null).map((x) => ({ date: x.date, value: x[metric] as number }));
  const trend = trailingAverage(series, 7);
  const first = series[0];
  const latest = series[series.length - 1];
  const cmp = compare.map((id) => m.find((x) => x.id === id)).filter(Boolean) as BodyMeasurement[];

  return (
    <Screen header={<StackHeader title="Cuerpo" right={<IconButton label="Nueva medición" tone="accent" icon={<Plus size={20} color={c.onAccent} />} onPress={() => router.push('/progress/body-new')} />} />}>
      <Row gap={8} style={{ flexWrap: 'wrap' }}>
        {METRICS.map((x) => <Chip key={x.key} label={x.label} selected={metric === x.key} onPress={() => setMetric(x.key)} />)}
      </Row>
      <Spacer />
      {series.length === 0 ? (
        <EmptyState title={`Sin datos de ${meta.label.toLowerCase()}`} body="Añade una medición para empezar a ver la tendencia." action="Añadir medición" onAction={() => router.push('/progress/body-new')} />
      ) : (
        <Card>
          <Row justify="space-between" align="flex-end">
            <View>
              <T v="meta" tone="muted">{metric === 'weightKg' ? 'Media de 7 días' : 'Última medición'}</T>
              <T v="figureL">{fmtKg(metric === 'weightKg' ? trend[trend.length - 1].avg : latest.value)} <T v="label" tone="muted">{meta.unit}</T></T>
            </View>
            {first && latest && first.date !== latest.date ? (
              <View style={{ alignItems: 'flex-end' }}>
                <T v="meta" tone="muted">Desde {formatShortDate(first.date)}</T>
                <T v="label" tabular>{latest.value - first.value >= 0 ? '+' : '−'}{fmtNumber(Math.abs(latest.value - first.value), 1)} {meta.unit}</T>
              </View>
            ) : null}
          </Row>
          {series.length >= 2 ? (
            <>
              <Spacer h={space.sm} />
              <TrendLine points={series.map((s) => s.value)} trend={metric === 'weightKg' ? trend.map((t) => t.avg) : undefined} format={(n) => fmtKg(n)} xLabels={[formatShortDate(series[0].date), formatShortDate(latest.date)]} />
            </>
          ) : null}
          {metric === 'weightKg' ? <T v="meta" tone="muted" style={{ marginTop: space.sm }}>La línea muestra la media semanal para no exagerar las fluctuaciones diarias (agua, sal, digestión).</T> : null}
        </Card>
      )}

      {cmp.length === 2 ? (
        <>
          <Spacer />
          <Card>
            <T v="subheading" style={{ marginBottom: space.sm }}>Comparación</T>
            <Row justify="space-between"><T v="meta" tone="muted" style={{ flex: 1 }}>Medida</T><T v="meta" tone="muted" style={{ width: 80, textAlign: 'right' }}>{formatShortDate(cmp[1].date)}</T><T v="meta" tone="muted" style={{ width: 80, textAlign: 'right' }}>{formatShortDate(cmp[0].date)}</T><T v="meta" tone="muted" style={{ width: 64, textAlign: 'right' }}>Cambio</T></Row>
            {METRICS.map((x) => {
              const [a, b] = [cmp[1][x.key], cmp[0][x.key]];
              return (
                <Row key={x.key} justify="space-between" style={{ paddingVertical: 6 }}>
                  <T v="label" tone="ink2" style={{ flex: 1 }}>{x.label}</T>
                  <T v="label" tabular style={{ width: 80, textAlign: 'right' }}>{a !== null ? fmtKg(a) : '—'}</T>
                  <T v="label" tabular style={{ width: 80, textAlign: 'right' }}>{b !== null ? fmtKg(b) : '—'}</T>
                  <T v="label" tabular style={{ width: 64, textAlign: 'right' }}>{a !== null && b !== null ? `${b - a >= 0 ? '+' : '−'}${fmtNumber(Math.abs(b - a), 1)}` : '—'}</T>
                </Row>
              );
            })}
            <Button label="Cerrar comparación" variant="ghost" onPress={() => setCompare([])} />
          </Card>
        </>
      ) : null}

      <Spacer h={space.xl} />
      <SectionHeader title="Fotos de progreso" />
      <Row gap={8} style={{ flexWrap: 'wrap' }}>
        {p.map((ph) => (
          <Press key={ph.id} haptic={false} onPress={() => setPhoto(ph)} accessibilityRole="button" accessibilityLabel={`Foto del ${formatShortDate(ph.date)}`}>
            <View style={[{ width: 104, height: 138, borderRadius: radius.sm, overflow: 'hidden' }, neu(c, 'raised', 4)]}>
              <Image source={{ uri: ph.uri }} style={{ flex: 1 }} contentFit="cover" />
              <T v="micro" color="#F4F4F2" style={{ position: 'absolute', left: 6, bottom: 6, backgroundColor: 'rgba(16,17,20,0.6)', paddingHorizontal: 6, borderRadius: 4 }}>{formatShortDate(ph.date)}</T>
            </View>
          </Press>
        ))}
        <Press onPress={addPhoto} accessibilityRole="button" accessibilityLabel="Añadir foto de progreso">
          <View style={[{ width: 104, height: 138, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center', gap: 6 }, neu(c, 'inset', 4)]}>
            {Platform.OS === 'ios' ? <Camera size={22} color={c.ink2} /> : <ImagePlus size={22} color={c.ink2} />}
            <T v="micro" tone="muted">Añadir</T>
          </View>
        </Press>
      </Row>
      <T v="meta" tone="muted" style={{ marginTop: space.sm }}>Las fotos se guardan en una carpeta privada de VILTRUM, no en el carrete.</T>
      {photo ? (
        <Card style={{ marginTop: space.md, gap: space.sm }}>
          <Image source={{ uri: photo.uri }} style={{ width: '100%', aspectRatio: 3 / 4, borderRadius: radius.md }} contentFit="cover" />
          <Row justify="space-between">
            <T v="label">{formatShortDate(photo.date)}</T>
            <Row gap={space.xs}>
              <IconButton label="Eliminar foto" icon={<Trash size={18} color={c.danger} />} onPress={() => Alert.alert('Eliminar foto', 'Se borrará de VILTRUM.', [{ text: 'Cancelar', style: 'cancel' }, { text: 'Eliminar', style: 'destructive', onPress: async () => { await removeProgressPhoto(photo); setPhoto(null); } }])} />
              <Button label="Cerrar" variant="quiet" onPress={() => setPhoto(null)} />
            </Row>
          </Row>
        </Card>
      ) : null}

      <Spacer h={space.xl} />
      <SectionHeader title="Mediciones" />
      {m.length === 0 ? <T v="body" tone="muted">Sin mediciones.</T> : null}
      {m.length ? (
        <Card pad={space.md}>
          <T v="meta" tone="muted" style={{ marginBottom: 4 }}>Toca dos fechas para compararlas. Mantén pulsado para eliminar.</T>
          {m.map((x, i) => {
            const sel = compare.includes(x.id);
            return (
              <View key={x.id}>
                {i > 0 ? <Divider /> : null}
                <Press
                  haptic="select"
                  scale={0.985}
                  onPress={() => setCompare((cur) => (sel ? cur.filter((y) => y !== x.id) : [...cur.slice(-1), x.id]))}
                  onLongPress={() => Alert.alert('Eliminar medición', `¿Eliminar la medición del ${formatShortDate(x.date)}?`, [{ text: 'Cancelar', style: 'cancel' }, { text: 'Eliminar', style: 'destructive', onPress: () => deleteMeasurement(x.id) }])}
                  accessibilityRole="button"
                  accessibilityState={{ selected: sel }}
                  accessibilityLabel={`Medición del ${formatShortDate(x.date)}`}
                >
                  <Row justify="space-between" style={{ paddingVertical: 10 }}>
                    <Row gap={8}>
                      <View style={{ width: 10, height: 10, borderRadius: 5, borderWidth: 1.5, borderColor: sel ? c.accent : c.muted, backgroundColor: sel ? c.accent : 'transparent' }} />
                      <T v="label">{formatShortDate(x.date)}</T>
                    </Row>
                    <T v="label" tone="ink2" tabular style={{ flexShrink: 1, textAlign: 'right' }}>
                      {METRICS.filter((k) => x[k.key] !== null).map((k) => `${k.label} ${fmtKg(x[k.key])}`).join(' · ')}
                    </T>
                  </Row>
                  {x.notes ? <T v="meta" tone="muted" style={{ marginBottom: 6 }}>{x.notes}</T> : null}
                </Press>
              </View>
            );
          })}
        </Card>
      ) : null}
    </Screen>
  );
}
