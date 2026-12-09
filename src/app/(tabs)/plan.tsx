import { router } from 'expo-router';
import { ChevronLeft, ChevronRight, LayoutTemplate, Plus } from 'lucide-react-native';
import { useState } from 'react';
import { Alert, View } from 'react-native';
import { applyTemplateToWeek, listPlanned } from '../../db/repos/plan';
import { listSessions } from '../../db/repos/sessions';
import { getSport } from '../../domain/sports';
import { addDays, dateOfMillis, DAY_LONG, endOfMonth, formatShortDate, fromISODate, isoWeekNumber, startOfMonth, startOfWeek, todayISO, weekDays } from '../../domain/time';
import type { ISODate, PlannedActivity, TrainingSession } from '../../domain/types';
import { useQuery } from '../../state/useQuery';
import { Segmented } from '../../ui/controls';
import { LargeTitle, Screen } from '../../ui/layout';
import { MonthGrid } from '../../ui/MonthGrid';
import { Button, Card, IconButton, Press, Row, Spacer, T } from '../../ui/primitives';
import { SportGlyph } from '../../ui/sport';
import { ErrorState, LoadingList } from '../../ui/states';
import { useTheme } from '../../ui/theme/ThemeProvider';
import { space } from '../../ui/theme/tokens';

type View_ = 'week' | 'month';

export default function Plan() {
  const { c } = useTheme();
  const today = todayISO();
  const [mode, setMode] = useState<View_>('week');
  const [anchor, setAnchor] = useState(today);
  const [selected, setSelected] = useState<ISODate>(today);

  const range = mode === 'week' ? [startOfWeek(anchor), addDays(startOfWeek(anchor), 6)] : [startOfWeek(startOfMonth(anchor)), addDays(startOfWeek(endOfMonth(anchor)), 6)];
  const q = useQuery(
    async () => {
      const [planned, sessions] = await Promise.all([listPlanned(range[0], range[1]), listSessions({ from: range[0], to: range[1] })]);
      return { planned, sessions };
    },
    [range[0], range[1]],
    ['plan', 'sessions'],
  );

  const byDay = (d: ISODate) => ({
    planned: (q.data?.planned ?? []).filter((p) => p.date === d),
    sessions: (q.data?.sessions ?? []).filter((s) => dateOfMillis(s.startedAt) === d),
  });

  const marks: Record<ISODate, { done?: string[]; planned?: string[]; rest?: boolean }> = {};
  for (const p of q.data?.planned ?? []) {
    const m = (marks[p.date] ??= {});
    if (p.isRest) m.rest = true;
    else if (!p.sessionId) (m.planned ??= []).push(c.tone[getSport(p.sportId).category]);
  }
  for (const s of q.data?.sessions ?? []) {
    const d = dateOfMillis(s.startedAt);
    ((marks[d] ??= {}).done ??= []).push(c.tone[s.category]);
  }

  const applyTemplate = async () => {
    const n = await applyTemplateToWeek(anchor);
    Alert.alert(n ? 'Plantilla aplicada' : 'Semana ya planificada', n ? `Se han añadido ${n} entradas a los días vacíos de esta semana.` : 'Todos los días de esta semana ya tenían algo planificado. La plantilla solo rellena días vacíos.');
  };

  return (
    <Screen tabs header={<LargeTitle title="Plan" subtitle={mode === 'week' ? `Semana ${isoWeekNumber(anchor)}` : 'Calendario'} right={<IconButton label="Nueva actividad planificada" tone="accent" icon={<Plus size={22} color={c.onAccent} />} onPress={() => router.push({ pathname: '/plan/edit', params: { date: selected } })} />} />}>
      <Segmented options={[{ key: 'week', label: 'Semana' }, { key: 'month', label: 'Mes' }]} value={mode} onChange={setMode} />
      <Spacer h={space.lg} />

      {mode === 'week' ? (
        <Row justify="space-between" style={{ marginBottom: space.md }}>
          <IconButton label="Semana anterior" icon={<ChevronLeft size={20} color={c.ink} />} onPress={() => setAnchor(addDays(anchor, -7))} />
          <Press haptic={false} onPress={() => setAnchor(today)} accessibilityRole="button" accessibilityLabel="Ir a esta semana">
            <T v="subheading" center>
              {formatShortDate(startOfWeek(anchor))} – {formatShortDate(addDays(startOfWeek(anchor), 6))}
            </T>
            {startOfWeek(anchor) !== startOfWeek(today) ? (
              <T v="meta" tone="muted" center>
                Volver a esta semana
              </T>
            ) : null}
          </Press>
          <IconButton label="Semana siguiente" icon={<ChevronRight size={20} color={c.ink} />} onPress={() => setAnchor(addDays(anchor, 7))} />
        </Row>
      ) : (
        <Card pad={space.sm} style={{ marginBottom: space.lg }}>
          <MonthGrid month={startOfMonth(anchor)} onMonth={(m) => setAnchor(m)} selected={selected} onSelect={setSelected} marks={marks} />
        </Card>
      )}

      {q.error ? <ErrorState error={q.error} onRetry={q.reload} /> : null}
      {!q.data && !q.error ? <LoadingList rows={5} h={92} /> : null}

      {q.data ? (
        <View style={{ gap: space.sm }}>
          {(mode === 'week' ? weekDays(anchor) : [selected]).map((d) => (
            <DayBlock key={d} date={d} today={today} {...byDay(d)} />
          ))}
        </View>
      ) : null}

      <Spacer h={space.xl} />
      <Card style={{ gap: space.sm }}>
        <Row gap={10}>
          <LayoutTemplate size={20} color={c.ink2} />
          <T v="subheading">Semana base</T>
        </Row>
        <T v="body" tone="ink2">
          Tu estructura semanal reutilizable. Al aplicarla solo se rellenan los días vacíos, nunca se duplica nada.
        </T>
        <Row gap={space.xs} style={{ flexWrap: 'wrap', marginTop: space.xs }}>
          <Button label="Aplicar a esta semana" variant="secondary" onPress={applyTemplate} />
          <Button label="Editar" variant="quiet" onPress={() => router.push('/plan/template')} />
        </Row>
      </Card>
    </Screen>
  );
}

function DayBlock({ date, today, planned, sessions }: { date: ISODate; today: ISODate; planned: PlannedActivity[]; sessions: TrainingSession[] }) {
  const { c } = useTheme();
  const d = fromISODate(date);
  const wd = DAY_LONG[(d.getDay() + 6) % 7];
  const isToday = date === today;
  const linked = new Set(planned.map((p) => p.sessionId).filter(Boolean));
  const extraSessions = sessions.filter((s) => !linked.has(s.id));
  const empty = planned.length === 0 && sessions.length === 0;
  return (
    <Card pad={space.md} tone="surface">
      <Row justify="space-between" style={{ marginBottom: empty ? 0 : space.sm }}>
        <Row gap={8}>
          <T v="subheading" color={isToday ? c.accent : c.ink}>
            {wd.charAt(0).toUpperCase() + wd.slice(1)} {d.getDate()}
          </T>
          {isToday ? (
            <T v="meta" tone="muted">
              hoy
            </T>
          ) : null}
        </Row>
        <Press haptic={false} onPress={() => router.push({ pathname: '/plan/edit', params: { date } })} accessibilityRole="button" accessibilityLabel={`Añadir actividad el ${wd} ${d.getDate()}`} hitSlop={10}>
          <Plus size={20} color={c.muted} />
        </Press>
      </Row>
      {empty ? (
        <T v="meta" tone="muted" style={{ marginTop: 4 }}>
          Sin nada planificado
        </T>
      ) : null}
      {planned.map((p) => (
        <PlannedRow key={p.id} p={p} past={date < today} />
      ))}
      {extraSessions.map((s) => (
        <Press key={s.id} haptic={false} scale={0.985} onPress={() => router.push({ pathname: '/session/[id]', params: { id: s.id } })} accessibilityRole="button" accessibilityLabel={`${s.title}, completada`}>
          <Row gap={space.sm} style={{ paddingVertical: 8 }}>
            <SportGlyph sportId={s.sportId} size={38} />
            <View style={{ flex: 1 }}>
              <T v="bodyMedium">{s.title}</T>
              <T v="meta" tone="positive">
                Completada · sin planificar
              </T>
            </View>
          </Row>
        </Press>
      ))}
    </Card>
  );
}

function PlannedRow({ p, past }: { p: PlannedActivity; past: boolean }) {
  const { c } = useTheme();
  const state = p.isRest ? 'Descanso' : p.sessionId ? 'Completada' : past ? 'Sin registrar' : 'Pendiente';
  const tone = p.isRest ? c.muted : p.sessionId ? c.positive : past ? c.warning : c.ink2;
  return (
    <Press haptic={false} scale={0.985} onPress={() => router.push({ pathname: '/plan/[id]', params: { id: p.id } })} accessibilityRole="button" accessibilityLabel={`${p.title}, ${state}${p.time ? `, ${p.time}` : ''}`}>
      <Row gap={space.sm} style={{ paddingVertical: 8, minHeight: 54 }}>
        <SportGlyph sportId={p.sportId} size={38} />
        <View style={{ flex: 1 }}>
          <T v="bodyMedium" numberOfLines={1}>
            {p.title}
          </T>
          <T v="meta" color={tone}>
            {state}
            {p.time && !p.isRest ? ` · ${p.time}` : ''}
            {p.durationMin && !p.isRest ? ` · ${p.durationMin} min` : ''}
          </T>
        </View>
        <ChevronRight size={18} color={c.muted} />
      </Row>
    </Press>
  );
}
