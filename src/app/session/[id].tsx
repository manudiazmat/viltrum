import { router, useLocalSearchParams } from 'expo-router';
import { Pencil, Trash, Trophy } from 'lucide-react-native';
import { Alert, View } from 'react-native';
import { getGpsSummary, getPoints } from '../../db/repos/gps';
import { getCustomActivity } from '../../db/repos/library';
import { deleteSession, getSession, recordsForSession, strengthSummary } from '../../db/repos/sessions';
import { fmtDuration, fmtDurationWords, fmtKg, fmtKm, fmtNumber, fmtPace, fmtSpeed, fmtVolume } from '../../domain/format';
import { CATEGORY_LABEL, COMBAT_TYPES, getSport } from '../../domain/sports';
import { percentChange } from '../../domain/strength';
import { dateOfMillis, formatClock, formatLongDate } from '../../domain/time';
import { formatRecord } from '../../features/records';
import { getPrivacyZone, trimForPrivacy } from '../../services/privacy';
import { useApp } from '../../state/app';
import { useQuery } from '../../state/useQuery';
import { SplitBars } from '../../ui/charts';
import { Screen, StackHeader } from '../../ui/layout';
import { Card, Divider, IconButton, Row, SectionHeader, Spacer, Stat, T, Tag } from '../../ui/primitives';
import { RouteMap } from '../../ui/RouteMap';
import { SportGlyph } from '../../ui/sport';
import { ErrorState, Skeleton } from '../../ui/states';
import { useTheme } from '../../ui/theme/ThemeProvider';
import { radius, space } from '../../ui/theme/tokens';

const FEEL = ['', 'Mal', 'Regular', 'Bien', 'Muy bien', 'Excelentes'];

export default function SessionDetail() {
  const { c } = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const settings = useApp((s) => s.settings);
  const q = useQuery(async () => {
    const s = await getSession(id);
    if (!s) return null;
    const gps = await getGpsSummary(id);
    let points = gps ? await getPoints(id) : [];
    if (gps && settings.hidePrivacyZone) points = trimForPrivacy(points, await getPrivacyZone(), settings.privacyZoneRadiusM);
    const strength = s.category === 'strength' ? await strengthSummary(id) : null;
    const records = await recordsForSession(id);
    const custom = s.data.kind === 'custom' ? await getCustomActivity(s.data.activityId) : null;
    return { s, gps, points, strength, records, custom };
  }, [id, settings.hidePrivacyZone], ['sessions', 'gps', 'records']);

  if (q.error) return <Screen header={<StackHeader />}><ErrorState error={q.error} onRetry={q.reload} /></Screen>;
  if (q.data === undefined) return <Screen header={<StackHeader />}><Skeleton h={300} /></Screen>;
  if (q.data === null) return <Screen header={<StackHeader />}><T v="subheading">Esta sesión ya no existe.</T></Screen>;
  const { s, gps, points, strength, records, custom } = q.data;
  const sport = getSport(s.sportId);

  const remove = () =>
    Alert.alert('Eliminar sesión', `Se eliminará «${s.title}» con todos sus datos${gps ? ', incluido el recorrido GPS' : ''}. No se puede deshacer.`, [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Eliminar', style: 'destructive', onPress: async () => { await deleteSession(id); router.back(); } },
    ]);

  return (
    <Screen
      header={
        <StackHeader
          title={CATEGORY_LABEL[s.category]}
          right={
            <Row gap={8}>
              <IconButton label="Editar sesión" icon={<Pencil size={18} color={c.ink} />} onPress={() => router.push({ pathname: '/session/edit', params: { id } })} />
              <IconButton label="Eliminar sesión" icon={<Trash size={18} color={c.danger} />} onPress={remove} />
            </Row>
          }
        />
      }
    >
      <Row gap={space.md} style={{ marginBottom: space.lg }}>
        <SportGlyph sportId={s.sportId} size={52} icon={custom?.icon} />
        <View style={{ flex: 1 }}>
          <T v="title" numberOfLines={2}>{s.title}</T>
          <T v="label" tone="muted">
            {formatLongDate(dateOfMillis(s.startedAt))} · {formatClock(s.startedAt)}
            {s.endedAt ? `–${formatClock(s.endedAt)}` : ''}
          </T>
        </View>
      </Row>

      {gps ? (
        <>
          {points.length > 1 ? (
            <>
              <RouteMap points={points} style={{ height: 260, borderRadius: radius.photo }} />
              {settings.hidePrivacyZone ? <T v="micro" tone="muted" style={{ marginTop: 6 }}>Inicio y final ocultos por tu zona privada.</T> : null}
              <Spacer />
            </>
          ) : gps.activity.pointCount === 0 ? (
            <T v="meta" tone="muted" style={{ marginBottom: space.sm }}>Registro manual: sin recorrido GPS.</T>
          ) : null}
          <Card>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: space.lg }}>
              <Cell><Stat label="Distancia" value={fmtKm(gps.activity.distanceM)} unit="km" size="l" /></Cell>
              <Cell><Stat label="Tiempo en movimiento" value={fmtDuration(gps.activity.movingSeconds)} size="l" /></Cell>
              {sport.speedMetric === 'speed' ? (
                <>
                  <Cell><Stat label="Velocidad media" value={fmtSpeed(gps.activity.avgSpeedKmh)} unit="km/h" /></Cell>
                  <Cell><Stat label="Velocidad máxima" value={fmtSpeed(gps.activity.maxSpeedKmh)} unit="km/h" sub="Mejor km sostenido" /></Cell>
                </>
              ) : (
                <>
                  <Cell><Stat label="Ritmo medio" value={fmtPace(gps.activity.avgPaceSecPerKm)} unit="/km" /></Cell>
                  <Cell><Stat label="Mejor ritmo" value={fmtPace(gps.activity.bestPaceSecPerKm)} unit="/km" sub="Mejores 400 m" /></Cell>
                  <Cell><Stat label="Velocidad media" value={fmtSpeed(gps.activity.avgSpeedKmh)} unit="km/h" /></Cell>
                </>
              )}
              <Cell><Stat label="Desnivel positivo" value={fmtNumber(gps.activity.elevationGainM)} unit="m" /></Cell>
              <Cell><Stat label="Calorías estimadas" value={s.calories ? fmtNumber(s.calories) : '—'} unit={s.calories ? 'kcal' : undefined} /></Cell>
              <Cell><Stat label="Tiempo total" value={fmtDuration(gps.activity.elapsedSeconds)} /></Cell>
            </View>
          </Card>
          {gps.splits.length ? (
            <>
              <Spacer h={space.xl} />
              <SectionHeader title={sport.speedMetric === 'speed' ? 'Parciales' : 'Ritmo por kilómetro'} />
              <Card>
                <SplitBars splits={gps.splits} formatPace={fmtPace} />
                <T v="meta" tone="muted" style={{ marginTop: space.md }}>Barra más larga = kilómetro más rápido. En rojo, el mejor.</T>
              </Card>
            </>
          ) : null}
        </>
      ) : null}

      {strength ? (
        <>
          <Card>
            <Row gap={space.lg} style={{ flexWrap: 'wrap' }}>
              <Stat label="Volumen" value={fmtVolume(strength.volume)} size="l" />
              <Stat label="Series efectivas" value={String(strength.sets)} size="l" />
              <Stat label="Repeticiones" value={String(strength.reps)} size="l" />
            </Row>
            <Divider />
            <Row justify="space-between" style={{ marginTop: space.sm }}>
              <T v="label" tone="ink2">Duración</T>
              <T v="label">{fmtDurationWords(s.durationSeconds)}</T>
            </Row>
            {strength.prevVolume > 0 ? (
              <Row justify="space-between" style={{ marginTop: 6 }}>
                <T v="label" tone="ink2">Frente a la sesión anterior de estos ejercicios</T>
                <T v="label" color={(percentChange(strength.volume, strength.prevVolume) ?? 0) >= 0 ? c.positive : c.warning}>
                  {(percentChange(strength.volume, strength.prevVolume) ?? 0) >= 0 ? '+' : ''}
                  {fmtNumber(percentChange(strength.volume, strength.prevVolume), 1)} %
                </T>
              </Row>
            ) : null}
          </Card>
          <Spacer h={space.xl} />
          <SectionHeader title="Ejercicios" action="Editar series" onAction={() => router.push({ pathname: '/train/strength/session', params: { id, edit: '1' } })} />
          <View style={{ gap: space.sm }}>
            {strength.blocks.filter((b) => b.sets.some((x) => x.completed)).map((b) => (
              <Card key={b.sessionExercise.id} pad={space.md}>
                <T v="subheading" style={{ marginBottom: space.xs }}>{b.exercise.name}</T>
                {b.sets.filter((x) => x.completed).map((x, i) => (
                  <Row key={x.id} justify="space-between" style={{ paddingVertical: 4 }}>
                    <T v="label" tone="muted" style={{ width: 92 }}>{x.kind === 'warmup' ? 'Calentamiento' : x.kind === 'drop' ? 'Descarga' : `Serie ${i + 1}`}</T>
                    <T v="label" tabular style={{ flex: 1 }}>
                      {b.exercise.bodyweight && !x.weightKg ? 'Peso corporal' : `${b.exercise.assisted ? '−' : b.exercise.bodyweight ? '+' : ''}${fmtKg(x.weightKg)} kg`} × {b.exercise.timed ? `${x.durationSeconds ?? '—'} s` : x.reps ?? '—'}
                    </T>
                    <T v="meta" tone="muted">{x.rir !== null ? `RIR ${x.rir}` : ''}</T>
                  </Row>
                ))}
              </Card>
            ))}
          </View>
        </>
      ) : null}

      {s.data.kind === 'combat' ? (
        <Card>
          <Row gap={space.lg} style={{ flexWrap: 'wrap' }}>
            <Stat label="Rounds" value={`${s.data.completedRounds}`} sub={s.data.completedRounds < s.data.rounds ? `de ${s.data.rounds} planificados` : undefined} size="l" />
            <Stat label="Round" value={fmtDuration(s.data.roundSeconds)} size="l" />
            <Stat label="Descanso" value={fmtDuration(s.data.restSeconds)} size="l" />
          </Row>
          <Divider />
          <InfoRow k="Tipo" v={COMBAT_TYPES.find((t) => t.id === (s.data as { sessionType: string }).sessionType)?.label ?? '—'} />
          <InfoRow k="Duración total" v={fmtDurationWords(s.durationSeconds)} />
          {s.data.technique ? <InfoRow k="Técnica trabajada" v={s.data.technique} /> : null}
        </Card>
      ) : null}

      {s.data.kind === 'cardio' ? (
        <Card>
          <Row gap={space.lg} style={{ flexWrap: 'wrap' }}>
            <Stat label="Duración" value={fmtDuration(s.durationSeconds)} size="l" />
            {s.data.distanceKm ? <Stat label="Distancia" value={fmtNumber(s.data.distanceKm, 2)} unit="km" size="l" /> : null}
          </Row>
          <Divider />
          {s.data.avgSpeedKmh ? <InfoRow k="Velocidad media" v={`${fmtSpeed(s.data.avgSpeedKmh)} km/h`} /> : null}
          {s.data.inclinePct !== null ? <InfoRow k="Inclinación" v={`${fmtNumber(s.data.inclinePct, 1)} %`} /> : null}
          {s.data.resistance !== null ? <InfoRow k="Resistencia" v={fmtNumber(s.data.resistance)} /> : null}
          {s.data.avgHr ? <InfoRow k="Frecuencia cardíaca media" v={`${s.data.avgHr} ppm`} /> : null}
          {s.calories ? <InfoRow k="Calorías estimadas" v={`${fmtNumber(s.calories)} kcal`} /> : null}
          {s.data.intervals.length ? (
            <>
              <T v="subheading" style={{ marginTop: space.md, marginBottom: space.xs }}>Intervalos</T>
              {s.data.intervals.map((iv, i) => (
                <Row key={i} justify="space-between" style={{ paddingVertical: 4 }}>
                  <T v="label" tone="ink2">{i + 1}. {iv.label}</T>
                  <T v="label" tabular>{fmtDuration(iv.seconds)}{iv.speedKmh ? ` · ${fmtSpeed(iv.speedKmh)} km/h` : ''}</T>
                </Row>
              ))}
            </>
          ) : null}
        </Card>
      ) : null}

      {s.data.kind === 'recovery' ? (
        <Card>
          <Row gap={space.lg}>
            <Stat label="Duración" value={fmtDurationWords(s.durationSeconds)} size="l" />
            <Stat label="Intensidad" value={`${s.data.intensity}/5`} size="l" />
          </Row>
          {s.data.areas.length ? <InfoRow k="Zonas" v={s.data.areas.join(', ')} /> : null}
          {s.data.exercises.length ? <InfoRow k="Ejercicios" v={s.data.exercises.join(', ')} /> : null}
        </Card>
      ) : null}

      {s.data.kind === 'custom' ? (
        <Card>
          <Stat label="Duración" value={fmtDurationWords(s.durationSeconds)} size="l" />
          {(custom?.metrics ?? []).map((m) => (
            <InfoRow key={m.key} k={m.label} v={(s.data as { values: Record<string, number | null> }).values[m.key] !== null && (s.data as { values: Record<string, number | null> }).values[m.key] !== undefined ? `${fmtNumber((s.data as { values: Record<string, number | null> }).values[m.key], 2)} ${m.unit}` : '—'} />
          ))}
        </Card>
      ) : null}

      {records.length ? (
        <>
          <Spacer />
          <Card tone="raised" style={{ gap: space.sm }}>
            <Row gap={8}>
              <Trophy size={18} color={c.accent} />
              <T v="subheading">Récords en esta sesión</T>
            </Row>
            {records.map((r) => (
              <Row key={r.id} justify="space-between">
                <T v="label" tone="ink2" style={{ flex: 1 }}>{r.label}</T>
                <T v="label" tabular>{formatRecord(r)}</T>
              </Row>
            ))}
          </Card>
        </>
      ) : null}

      {s.rpe || s.feeling || s.notes || s.tags.length ? (
        <>
          <Spacer h={space.xl} />
          <SectionHeader title="Notas" />
          <Card style={{ gap: space.sm }}>
            {s.rpe ? <InfoRow k="Esfuerzo percibido" v={`${s.rpe}/10`} /> : null}
            {s.feeling ? <InfoRow k="Sensaciones" v={FEEL[s.feeling]} /> : null}
            {s.notes ? <T v="body">{s.notes}</T> : null}
            {s.tags.length ? (
              <Row gap={6} style={{ flexWrap: 'wrap' }}>
                {s.tags.map((t) => (
                  <Tag key={t} label={t} />
                ))}
              </Row>
            ) : null}
          </Card>
        </>
      ) : null}
    </Screen>
  );
}

function Cell({ children }: { children: React.ReactNode }) {
  return <View style={{ width: '50%' }}>{children}</View>;
}

function InfoRow({ k, v }: { k: string; v: string }) {
  return (
    <Row justify="space-between" style={{ paddingVertical: 6 }} gap={space.md}>
      <T v="label" tone="ink2">{k}</T>
      <T v="label" style={{ flexShrink: 1, textAlign: 'right' }}>{v}</T>
    </Row>
  );
}
