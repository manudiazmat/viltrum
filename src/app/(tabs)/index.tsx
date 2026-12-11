import { router } from 'expo-router';
import { Play, User } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';
import { fmtDurationWords, fmtNumber } from '../../domain/format';
import { getSport } from '../../domain/sports';
import { GOAL_METRIC_LABEL } from '../../domain/stats';
import { formatLongDate, greeting, relativeDayLabel, todayISO } from '../../domain/time';
import type { PlannedActivity } from '../../domain/types';
import { metricsFor } from '../../features/sessionMetric';
import { resumeRoute, startActivity, startPlanned } from '../../features/start';
import { myStreak } from '../../features/streaks';
import { loadWeek } from '../../features/week';
import { useApp } from '../../state/app';
import { useQuery } from '../../state/useQuery';
import { StreakBadge } from '../../ui/Avatar';
import { MarkBadge } from '../../ui/brand';
import { DayStrip } from '../../ui/DayStrip';
import { HeroCard } from '../../ui/HeroCard';
import { Screen } from '../../ui/layout';
import { Button, Card, IconButton, Press, ProgressBar, Row, SectionHeader, Spacer, T } from '../../ui/primitives';
import { SessionRow } from '../../ui/SessionRow';
import { ErrorState, Skeleton } from '../../ui/states';
import { useTheme } from '../../ui/theme/ThemeProvider';
import { space } from '../../ui/theme/tokens';
import { nextPlanned } from '../../db/repos/plan';

export default function Home() {
  const { c } = useTheme();
  const profile = useApp((s) => s.profile);
  const today = todayISO();
  const [day, setDay] = useState(today);
  const week = useQuery(() => loadWeek(today), [today], ['sessions', 'plan', 'goals', 'gps']);
  const next = useQuery(() => nextPlanned(today), [today], ['plan', 'sessions']);
  const metrics = useQuery(() => metricsFor(week.data?.recent ?? []), [week.data?.recent], ['sessions']);
  const streak = useQuery(() => myStreak(today), [today], ['sessions', 'plan']);

  const w = week.data;
  const name = profile?.name ? `, ${profile.name}` : '';

  return (
    <Screen tabs refreshing={false} onRefresh={week.reload}>
      {/* Header: mark, greeting, date, account */}
      <Row justify="space-between" style={{ marginTop: space.xs, marginBottom: space.lg }}>
        <Row gap={12} style={{ flex: 1 }}>
          <MarkBadge size={46} />
          <View style={{ flex: 1 }}>
            <T v="subheading" numberOfLines={1}>
              {greeting()}
              {name}
            </T>
            <T v="meta" tone="muted" numberOfLines={1}>
              {cap(formatLongDate(today))}
            </T>
          </View>
        </Row>
        <Row gap={space.xs}>
          {streak.data && streak.data.days > 0 ? (
            <Press haptic={false} onPress={() => router.push('/social')} accessibilityRole="button" accessibilityLabel={`Racha de ${streak.data.days} días${streak.data.atRisk ? ', pendiente hoy' : ''}. Ver Social`}>
              <StreakBadge days={streak.data.days} atRisk={streak.data.atRisk} />
            </Press>
          ) : null}
          <IconButton label="Perfil y ajustes" icon={<User size={20} color={c.ink} />} onPress={() => router.push('/profile')} />
        </Row>
      </Row>

      {w?.inProgress.length ? <InProgress sessions={w.inProgress} /> : null}

      <SectionHeader title="Tu semana" action="Ver plan" onAction={() => router.push('/plan')} />
      {w ? <DayStrip days={w.days} selected={day} onSelect={setDay} status={w.status} /> : <Skeleton h={82} r={41} />}
      <Spacer h={space.md} />

      {week.error ? (
        <ErrorState error={week.error} onRetry={week.reload} />
      ) : w ? (
        <DayHero day={day} today={today} planned={w.planned.filter((p) => p.date === day)} doneIds={(w.sessionsByDay[day] ?? []).map((s) => s.id)} doneTitle={w.sessionsByDay[day]?.[0]?.title} next={next.data ?? null} />
      ) : (
        <Skeleton h={300} r={28} />
      )}
      <Button label="Registrar un entrenamiento ya hecho" variant="quiet" onPress={() => router.push('/train/log')} style={{ alignSelf: 'center', marginTop: space.sm }} />

      <Spacer h={space.lg} />
      <SectionHeader title="Resumen" action="Progreso" onAction={() => router.push('/progress')} />
      {w ? (
        <Card>
          <Row gap={space.md}>
            <View style={{ flex: 1 }} accessible accessibilityLabel={`Entrenamientos: ${w.totals.sessions}${w.plannedCount ? ` de ${w.plannedCount}` : ''}`}>
              <T v="meta" tone="muted">
                Entrenamientos
              </T>
              <Row gap={4} align="flex-end">
                <T v="figureL">{w.totals.sessions}</T>
                {w.plannedCount ? (
                  <T v="label" tone="muted" style={{ marginBottom: 7 }}>
                    de {w.plannedCount}
                  </T>
                ) : null}
              </Row>
            </View>
            <View style={{ flex: 1 }} accessible accessibilityLabel={`Tiempo: ${w.totals.durationSeconds ? fmtDurationWords(w.totals.durationSeconds) : '0 min'}`}>
              <T v="meta" tone="muted">
                Tiempo
              </T>
              <T v="figureM" style={{ marginTop: 8 }}>{w.totals.durationSeconds ? fmtDurationWords(w.totals.durationSeconds) : '0 min'}</T>
            </View>
          </Row>
          {w.plannedCount ? (
            <View style={{ marginTop: space.md }}>
              <ProgressBar ratio={w.plannedDone / w.plannedCount} />
            </View>
          ) : null}
          {w.goals.length ? (
            <View style={{ gap: space.md, marginTop: space.lg }}>
              {w.goals.slice(0, 3).map((g) => (
                <View key={g.goal.id} style={{ gap: 6 }} accessible accessibilityLabel={`${g.goal.label}: ${g.value} de ${g.goal.target}`}>
                  <Row justify="space-between">
                    <T v="label" tone="ink2" style={{ flex: 1 }} numberOfLines={1}>
                      {g.goal.label}
                    </T>
                    <T v="label" tabular color={g.met ? c.accent : c.ink}>
                      {fmtNumber(g.value, g.goal.metric === 'distance_km' ? 1 : 0)} / {fmtNumber(g.goal.target)}
                      {GOAL_METRIC_LABEL[g.goal.metric].unit ? ` ${GOAL_METRIC_LABEL[g.goal.metric].unit}` : ''}
                    </T>
                  </Row>
                  <ProgressBar ratio={g.ratio} height={5} />
                </View>
              ))}
            </View>
          ) : null}
        </Card>
      ) : (
        <Skeleton h={220} />
      )}

      <Spacer h={space.lg} />
      <SectionHeader title="Últimos entrenamientos" action="Ver todos" onAction={() => router.push('/history')} />
      {w ? (
        w.recent.length ? (
          <Card pad={space.sm} style={{ paddingHorizontal: space.md }}>
            {w.recent.slice(0, 3).map((s) => (
              <SessionRow key={s.id} s={s} metric={metrics.data?.[s.id]} />
            ))}
          </Card>
        ) : (
          <Card>
            <T v="body" tone="ink2">
              Aquí verás tus entrenamientos cuando completes el primero.
            </T>
          </Card>
        )
      ) : (
        <Skeleton h={200} />
      )}
    </Screen>
  );
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function DayHero({ day, today, planned, doneIds, doneTitle, next }: { day: string; today: string; planned: PlannedActivity[]; doneIds: string[]; doneTitle?: string; next: PlannedActivity | null }) {
  const { c } = useTheme();
  const pending = planned.find((p) => !p.isRest && !p.sessionId);
  const rest = planned.find((p) => p.isRest);
  const isPast = day < today;

  // Today with nothing pending: show what comes next.
  const item = pending ?? (day === today && !rest && !doneIds.length ? next : null);
  if (item && !(isPast && item === pending)) {
    const kicker = item.date === today ? 'Hoy' : `Próximo · ${relativeDayLabel(item.date, today)}`;
    return (
      <HeroCard
        sportId={item.sportId}
        kicker={kicker}
        title={item.title}
        when={item.time ? `${relativeDayLabel(item.date, today)} ${item.time}` : relativeDayLabel(item.date, today)}
        duration={item.durationMin ? `${item.durationMin} min` : null}
        objective={item.objective || getSport(item.sportId).name}
        footer={<Button label="Empezar" size="lg" icon={<Play size={18} color={c.onAccent} fill={c.onAccent} />} onPress={() => startPlanned(item)} full />}
      />
    );
  }
  if (doneIds.length) {
    return (
      <HeroCard
        sportId={planned.find((p) => p.sessionId)?.sportId ?? 'strength'}
        kicker={day === today ? 'Hoy · completado' : `${relativeDayLabel(day, today)} · completado`}
        title={doneTitle ?? 'Sesión completada'}
        dim
        footer={<Button label="Ver la sesión" variant="secondary" onPress={() => router.push({ pathname: '/session/[id]', params: { id: doneIds[0] } })} full />}
      />
    );
  }
  if (rest) {
    return (
      <HeroCard
        sportId="rest"
        kicker={relativeDayLabel(day, today)}
        title={rest.title}
        objective={rest.objective || 'Descanso planificado.'}
        dim
        footer={<Button label="Entrenar igualmente" variant="secondary" onPress={() => router.push('/train')} full />}
      />
    );
  }
  if (isPast && pending) {
    return (
      <HeroCard
        sportId={pending.sportId}
        kicker={`${relativeDayLabel(day, today)} · sin registrar`}
        title={pending.title}
        dim
        footer={<Button label="Registrarla ahora" variant="secondary" onPress={() => router.push({ pathname: '/train/log', params: { plannedId: pending.id } })} full />}
      />
    );
  }
  return (
    <HeroCard
      sportId="strength"
      kicker={relativeDayLabel(day, today)}
      title="Sin plan para este día"
      dim
      footer={<Button label="Planificar" variant="secondary" onPress={() => router.push({ pathname: '/plan/edit', params: { date: day } })} full />}
    />
  );
}

function InProgress({ sessions }: { sessions: { id: string; title: string; category: string; sportId: string }[] }) {
  const { c } = useTheme();
  const s = sessions[0];
  const route = resumeRoute(s);
  return (
    <Card tone="raised" style={{ marginBottom: space.lg, gap: space.sm }}>
      <Row gap={8}>
        <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: c.accent }} />
        <T v="label" tone="ink2">
          Sesión en curso
        </T>
      </Row>
      <T v="subheading">{s.title}</T>
      <T v="meta" tone="muted">
        Se guardó automáticamente. Puedes continuar donde lo dejaste.
      </T>
      <Button
        label="Continuar"
        onPress={() => {
          if (route) router.push(route);
          else void startActivity(s.sportId);
        }}
        style={{ alignSelf: 'flex-start' }}
      />
    </Card>
  );
}
