import { router } from 'expo-router';
import { History } from 'lucide-react-native';
import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { fmtDuration, fmtDurationWords, fmtKg, fmtKm, fmtNumber, fmtPace, fmtVolume } from '../../domain/format';
import { trailingAverage } from '../../domain/stats';
import { dateOfMillis, formatShortDate } from '../../domain/time';
import { formatRecord } from '../../features/records';
import { loadProgress } from '../../features/progress';
import { useQuery } from '../../state/useQuery';
import { Bars, TrendLine } from '../../ui/charts';
import { ListRow } from '../../ui/controls';
import { LargeTitle, Screen } from '../../ui/layout';
import { Button, Card, Chip, Divider, Row, SectionHeader, Spacer, Stat, T } from '../../ui/primitives';
import { EmptyState, ErrorState, Skeleton } from '../../ui/states';
import { useTheme } from '../../ui/theme/ThemeProvider';
import { neu, space } from '../../ui/theme/tokens';

type Tab = 'summary' | 'strength' | 'run' | 'combat' | 'other' | 'body';
const TABS: { key: Tab; label: string }[] = [
  { key: 'summary', label: 'Resumen' },
  { key: 'strength', label: 'Fuerza' },
  { key: 'run', label: 'Correr' },
  { key: 'combat', label: 'Boxeo' },
  { key: 'other', label: 'Cardio y outdoor' },
  { key: 'body', label: 'Cuerpo' },
];

export default function Progress() {
  const { c } = useTheme();
  const [tab, setTab] = useState<Tab>('summary');
  const q = useQuery(loadProgress, [], ['sessions', 'gps', 'body', 'goals', 'records']);
  const d = q.data;

  return (
    <Screen tabs header={<LargeTitle title="Progreso" right={<Button label="Historial" variant="secondary" icon={<History size={18} color={c.ink} />} onPress={() => router.push('/history')} />} />}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -space.margin }} contentContainerStyle={{ paddingHorizontal: space.margin, gap: 8 }}>
        {TABS.map((t) => <Chip key={t.key} label={t.label} selected={tab === t.key} onPress={() => setTab(t.key)} />)}
      </ScrollView>
      <Spacer h={space.lg} />
      {q.error ? <ErrorState error={q.error} onRetry={q.reload} /> : null}
      {!d && !q.error ? <View style={{ gap: space.md }}><Skeleton h={180} /><Skeleton h={220} /></View> : null}
      {d && tab === 'summary' ? <Summary d={d} /> : null}
      {d && tab === 'strength' ? <Strength d={d} /> : null}
      {d && tab === 'run' ? <Running d={d} /> : null}
      {d && tab === 'combat' ? <Combat d={d} /> : null}
      {d && tab === 'other' ? <Other d={d} /> : null}
      {d && tab === 'body' ? <Body d={d} /> : null}
    </Screen>
  );
}

type D = Awaited<ReturnType<typeof loadProgress>>;

function Summary({ d }: { d: D }) {
  if (d.allTotals.sessions === 0) return <EmptyState title="Aún no hay datos" body="Las estadísticas se construyen con tus sesiones registradas. Completa la primera y vuelve aquí." action="Ir a Entrenar" onAction={() => router.push('/train')} />;
  return (
    <View style={{ gap: space.md }}>
      <Card>
        <T v="meta" tone="muted" style={{ marginBottom: space.sm }}>Total registrado</T>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: space.md }}>
          <Half><Stat label="Actividades" value={fmtNumber(d.allTotals.sessions)} size="l" /></Half>
          <Half><Stat label="Tiempo" value={fmtDurationWords(d.allTotals.durationSeconds)} size="m" /></Half>
          <Half><Stat label="Distancia" value={fmtKm(d.allTotals.distanceM, 1)} unit="km" size="m" /></Half>
          <Half><Stat label="Volumen de fuerza" value={fmtVolume(d.allTotals.volumeKg)} size="m" /></Half>
        </View>
      </Card>
      <Card>
        <T v="subheading">Frecuencia semanal</T>
        <T v="meta" tone="muted" style={{ marginBottom: space.sm }}>Sesiones por semana, últimas 8</T>
        <Bars values={d.weeklyFrequency} labels={d.weeks.map((w) => w.label)} />
      </Card>
      <Card>
        <T v="subheading">Evolución mensual</T>
        <T v="meta" tone="muted" style={{ marginBottom: space.sm }}>Minutos de entrenamiento por mes</T>
        <Bars values={d.monthlyMinutes} labels={d.months.map((m) => m.label)} format={(n) => fmtNumber(n)} />
      </Card>
      {d.goalWeeks[0]?.total ? (
        <Card>
          <T v="subheading">Objetivos cumplidos</T>
          <T v="meta" tone="muted" style={{ marginBottom: space.sm }}>Objetivos semanales cumplidos de {d.goalWeeks[0].total}</T>
          <Bars values={d.goalWeeks.map((g) => g.met)} labels={d.goalWeeks.map((g) => g.label)} />
        </Card>
      ) : null}
    </View>
  );
}

function Strength({ d }: { d: D }) {
  const { c } = useTheme();
  const maxMuscle = Math.max(1, ...d.strength.muscles.map((m) => m.sets));
  return (
    <View style={{ gap: space.md }}>
      <Card>
        <T v="subheading">Volumen semanal</T>
        <T v="meta" tone="muted" style={{ marginBottom: space.sm }}>kg × repeticiones de series efectivas</T>
        <Bars values={d.strength.weeklyVolume} labels={d.weeks.map((w) => w.label)} format={(n) => (n >= 1000 ? `${fmtNumber(n / 1000, 1)}t` : fmtNumber(n))} />
      </Card>
      <Card>
        <T v="subheading">Series por grupo muscular</T>
        <T v="meta" tone="muted" style={{ marginBottom: space.md }}>Últimas 4 semanas</T>
        {d.strength.muscles.length === 0 ? <T v="body" tone="muted">Sin series registradas en este periodo.</T> : null}
        <View style={{ gap: 10 }}>
          {d.strength.muscles.map((m) => (
            <View key={m.group} style={{ gap: 4 }}>
              <Row justify="space-between">
                <T v="label" tone="ink2">{m.group}</T>
                <T v="label" tabular>{m.sets} series · {fmtVolume(m.volume)}</T>
              </Row>
              <View style={[{ height: 10, padding: 1, borderRadius: 5 }, neu(c, 'inset', 2)]}>
                <View style={{ width: `${(m.sets / maxMuscle) * 100}%`, height: 8, borderRadius: 4, backgroundColor: c.ink2 }} />
              </View>
            </View>
          ))}
        </View>
      </Card>
      <SectionHeader title="Marcas personales" action="Ejercicios" onAction={() => router.push('/train/exercises')} />
      {d.strength.records.length === 0 ? (
        <EmptyState title="Sin marcas todavía" body="La primera sesión de cada ejercicio fija tu referencia; a partir de ahí, cada mejora queda registrada." />
      ) : (
        <Card pad={space.md}>
          {d.strength.records.slice(0, 20).map((r, i) => (
            <View key={r.id}>
              {i > 0 ? <Divider /> : null}
              <ListRow title={r.label} body={formatShortDate(dateOfMillis(r.achievedAt))} right={<T v="figureS" style={{ fontSize: 17 }}>{formatRecord(r)}</T>} onPress={() => router.push({ pathname: '/progress/exercise', params: { id: r.key } })} />
            </View>
          ))}
        </Card>
      )}
    </View>
  );
}

function Running({ d }: { d: D }) {
  const runs = [...d.run.runs].reverse().filter((r) => r.avgPace);
  if (d.run.runs.length === 0) return <EmptyState title="Sin carreras" body="Registra una carrera con GPS para ver kilómetros, ritmos y récords." action="Empezar a correr" onAction={() => router.push({ pathname: '/train/gps/setup', params: { sport: 'run' } })} />;
  const best = (k: string) => d.run.records.find((r) => r.key === `run:${k}`);
  return (
    <View style={{ gap: space.md }}>
      <Card>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: space.md }}>
          <Half><Stat label="Kilómetros totales" value={fmtNumber(d.run.totalKm, 1)} unit="km" size="l" /></Half>
          <Half><Stat label="Tiempo corriendo" value={fmtDurationWords(d.run.totalSeconds)} size="m" /></Half>
          <Half><Stat label="Carreras" value={fmtNumber(d.run.runs.length)} size="m" /></Half>
          <Half><Stat label="Desnivel acumulado" value={fmtNumber(d.run.totalElevation)} unit="m" size="m" /></Half>
        </View>
      </Card>
      <Card>
        <T v="subheading">Kilómetros semanales</T>
        <Spacer h={space.sm} />
        <Bars values={d.run.weeklyKm} labels={d.weeks.map((w) => w.label)} format={(n) => fmtNumber(n, 1)} />
      </Card>
      <Card>
        <T v="subheading">Kilómetros mensuales</T>
        <Spacer h={space.sm} />
        <Bars values={d.run.monthlyKm} labels={d.months.map((m) => m.label)} format={(n) => fmtNumber(n, 0)} />
      </Card>
      {runs.length >= 2 ? (
        <Card>
          <T v="subheading">Evolución del ritmo medio</T>
          <T v="meta" tone="muted" style={{ marginBottom: space.sm }}>Más arriba = más rápido</T>
          <TrendLine points={runs.map((r) => r.avgPace!)} invert format={(n) => fmtPace(n)} xLabels={[formatShortDate(dateOfMillis(runs[0].startedAt)), formatShortDate(dateOfMillis(runs[runs.length - 1].startedAt))]} />
        </Card>
      ) : null}
      <Card>
        <T v="subheading" style={{ marginBottom: space.sm }}>Mejores marcas</T>
        {[['1k', '1 km'], ['5k', '5 km'], ['10k', '10 km'], ['21k', 'Media maratón'], ['42k', 'Maratón']].map(([k, label]) => (
          <Row key={k} justify="space-between" style={{ paddingVertical: 6 }}>
            <T v="label" tone="ink2">{label}</T>
            <T v="label" tabular>{best(k) ? fmtDuration(best(k)!.value) : '—'}</T>
          </Row>
        ))}
        <Row justify="space-between" style={{ paddingVertical: 6 }}>
          <T v="label" tone="ink2">Carrera más larga</T>
          <T v="label" tabular>{best('distance') ? `${fmtKm(best('distance')!.value)} km` : '—'}</T>
        </Row>
      </Card>
      <Button label="Historial de rutas y rutas favoritas" variant="secondary" onPress={() => router.push('/progress/running')} full />
    </View>
  );
}

function Combat({ d }: { d: D }) {
  const f = d.combat.facts;
  if (!f.length) return <EmptyState title="Sin sesiones de boxeo" body="Usa el temporizador de rounds para registrar tus sesiones." action="Ir a Boxeo" onAction={() => router.push('/train/combat')} />;
  const secs = f.reduce((a, x) => a + x.durationSeconds, 0);
  const rounds = f.reduce((a, x) => a + x.rounds, 0);
  const weeksWith = d.combat.weeklySessions.reduce((a, n) => a + n, 0) / d.weeks.length;
  return (
    <View style={{ gap: space.md }}>
      <Card>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: space.md }}>
          <Half><Stat label="Sesiones" value={fmtNumber(f.length)} size="l" /></Half>
          <Half><Stat label="Rounds" value={fmtNumber(rounds)} size="l" /></Half>
          <Half><Stat label="Tiempo total" value={fmtDurationWords(secs)} size="m" /></Half>
          <Half><Stat label="Duración media" value={fmtDurationWords(secs / f.length)} size="m" /></Half>
          <Half><Stat label="Frecuencia" value={fmtNumber(weeksWith, 1)} unit="por semana" size="m" sub="Media de 8 semanas" /></Half>
        </View>
      </Card>
      <Card>
        <T v="subheading">Rounds por semana</T>
        <Spacer h={space.sm} />
        <Bars values={d.combat.weeklyRounds} labels={d.weeks.map((w) => w.label)} />
      </Card>
    </View>
  );
}

function Other({ d }: { d: D }) {
  if (!d.other.length) return <EmptyState title="Sin cardio ni outdoor" body="Las estadísticas de cada máquina y cada deporte al aire libre aparecerán aquí por separado." />;
  return (
    <Card pad={space.md}>
      {d.other.map((o, i) => (
        <View key={o.sportId}>
          {i > 0 ? <Divider /> : null}
          <Row justify="space-between" style={{ paddingVertical: 12 }}>
            <View style={{ flex: 1 }}>
              <T v="bodyMedium">{o.name}</T>
              <T v="meta" tone="muted">{o.sessions} sesiones · {fmtDurationWords(o.seconds)}</T>
            </View>
            <T v="figureS" style={{ fontSize: 17 }}>{o.meters ? `${fmtKm(o.meters, 1)} km` : ''}</T>
          </Row>
        </View>
      ))}
    </Card>
  );
}

function Body({ d }: { d: D }) {
  const weights = d.body.filter((m) => m.weightKg !== null).map((m) => ({ date: m.date, value: m.weightKg! }));
  const trend = trailingAverage(weights, 7);
  return (
    <View style={{ gap: space.md }}>
      {trend.length >= 2 ? (
        <Card>
          <T v="subheading">Peso · media de 7 días</T>
          <T v="meta" tone="muted" style={{ marginBottom: space.sm }}>Los puntos son las mediciones; la línea, la tendencia</T>
          <TrendLine points={trend.map((t) => t.value)} trend={trend.map((t) => t.avg)} format={(n) => `${fmtKg(n)} kg`} xLabels={[formatShortDate(trend[0].date), formatShortDate(trend[trend.length - 1].date)]} />
        </Card>
      ) : (
        <EmptyState title="Registra tu peso" body="Con dos mediciones o más verás la tendencia semanal, sin el ruido del día a día." />
      )}
      <Button label="Medidas y fotos" variant="secondary" onPress={() => router.push('/progress/body')} full />
    </View>
  );
}

function Half({ children }: { children: React.ReactNode }) {
  return <View style={{ width: '50%' }}>{children}</View>;
}
