import { router } from 'expo-router';
import { Plus } from 'lucide-react-native';
import { View } from 'react-native';
import { listGoals } from '../../db/repos/body';
import { sessionFacts } from '../../db/repos/sessions';
import { fmtNumber } from '../../domain/format';
import { getSport, CATEGORY_LABEL } from '../../domain/sports';
import { goalProgress, GOAL_METRIC_LABEL } from '../../domain/stats';
import { addDays, endOfMonth, formatShortDate, startOfMonth, startOfWeek, todayISO } from '../../domain/time';
import type { SportCategory } from '../../domain/types';
import { useQuery } from '../../state/useQuery';
import { Screen, StackHeader } from '../../ui/layout';
import { Card, IconButton, Press, ProgressBar, Row, SectionHeader, Spacer, T } from '../../ui/primitives';
import { EmptyState, ErrorState, LoadingList } from '../../ui/states';
import { useTheme } from '../../ui/theme/ThemeProvider';
import { space } from '../../ui/theme/tokens';

function scopeLabel(scope: string | null) {
  if (!scope) return 'Todas las disciplinas';
  if (scope in CATEGORY_LABEL) return CATEGORY_LABEL[scope as SportCategory];
  return getSport(scope).name;
}

/** Goals with this period's progress and the last weeks' history. */
export default function Goals() {
  const { c } = useTheme();
  const today = todayISO();
  const q = useQuery(
    async () => {
      const goals = await listGoals(false);
      const weekFacts = await sessionFacts(startOfWeek(today), addDays(startOfWeek(today), 6));
      const monthFacts = await sessionFacts(startOfMonth(today), endOfMonth(today));
      const history: { week: string; met: number; total: number }[] = [];
      const active = goals.filter((g) => g.active && g.period === 'week');
      for (let i = 1; i <= 6; i++) {
        const from = addDays(startOfWeek(today), -7 * i);
        const facts = await sessionFacts(from, addDays(from, 6));
        history.push({ week: from, met: active.filter((g) => goalProgress(g, facts).met).length, total: active.length });
      }
      return { goals, weekFacts, monthFacts, history };
    },
    [today],
    ['goals', 'sessions'],
  );

  return (
    <Screen header={<StackHeader title="Objetivos" right={<IconButton label="Nuevo objetivo" tone="accent" icon={<Plus size={20} color={c.onAccent} />} onPress={() => router.push('/profile/goal-edit')} />} />}>
      {q.error ? <ErrorState error={q.error} onRetry={q.reload} /> : null}
      {!q.data && !q.error ? <LoadingList rows={4} /> : null}
      {q.data && q.data.goals.length === 0 ? <EmptyState title="Sin objetivos" body="Define cuántas sesiones, kilómetros o minutos quieres por semana o por mes." action="Crear objetivo" onAction={() => router.push('/profile/goal-edit')} /> : null}
      {q.data && q.data.goals.length > 0 ? (
        <>
          {(['week', 'month'] as const).map((period) => {
            const list = q.data!.goals.filter((g) => g.period === period);
            if (!list.length) return null;
            return (
              <View key={period} style={{ marginBottom: space.xl }}>
                <SectionHeader title={period === 'week' ? 'Esta semana' : 'Este mes'} />
                <View style={{ gap: space.sm }}>
                  {list.map((g) => {
                    const p = goalProgress(g, period === 'week' ? q.data!.weekFacts : q.data!.monthFacts);
                    const unit = GOAL_METRIC_LABEL[g.metric].unit;
                    return (
                      <Press key={g.id} haptic={false} scale={0.985} onPress={() => router.push({ pathname: '/profile/goal-edit', params: { id: g.id } })} accessibilityRole="button" accessibilityLabel={`${g.label}, ${p.value} de ${g.target}. Editar`}>
                        <Card pad={space.md} style={{ gap: 8, opacity: g.active ? 1 : 0.5 }}>
                          <Row justify="space-between">
                            <View style={{ flex: 1 }}>
                              <T v="bodyMedium">{g.label}</T>
                              <T v="meta" tone="muted">
                                {GOAL_METRIC_LABEL[g.metric].label} · {scopeLabel(g.scope)}
                                {g.active ? '' : ' · en pausa'}
                              </T>
                            </View>
                            <T v="figureS" color={p.met ? c.positive : c.ink}>
                              {fmtNumber(p.value, g.metric === 'distance_km' ? 1 : 0)}
                              <T v="label" tone="muted">{` / ${fmtNumber(g.target)}${unit ? ` ${unit}` : ''}`}</T>
                            </T>
                          </Row>
                          <ProgressBar ratio={p.ratio} color={p.met ? c.positive : c.accent} />
                          <T v="meta" tone={p.met ? 'positive' : 'muted'}>
                            {p.met ? 'Cumplido' : `Faltan ${fmtNumber(Math.max(0, g.target - p.value), g.metric === 'distance_km' ? 1 : 0)}${unit ? ` ${unit}` : ''}`}
                          </T>
                        </Card>
                      </Press>
                    );
                  })}
                </View>
              </View>
            );
          })}
          <SectionHeader title="Semanas anteriores" />
          <Card pad={space.md}>
            {q.data.history.map((h) => (
              <Row key={h.week} justify="space-between" style={{ paddingVertical: 8 }}>
                <T v="label" tone="ink2">
                  Semana del {formatShortDate(h.week)}
                </T>
                <T v="label" tabular>
                  {h.met} de {h.total} cumplidos
                </T>
              </Row>
            ))}
            <T v="meta" tone="muted" style={{ marginTop: space.sm }}>
              Una semana con descanso o lesión no borra nada: cuenta la constancia a lo largo de las semanas. La racha diaria está en Social y los descansos del plan nunca la rompen.
            </T>
          </Card>
        </>
      ) : null}
    </Screen>
  );
}
