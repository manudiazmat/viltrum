import { Search } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { ScrollView, TextInput, View } from 'react-native';
import { listSessions } from '../db/repos/sessions';
import { CATEGORY_LABEL, CATEGORY_ORDER } from '../domain/sports';
import { addDays, dateOfMillis, endOfMonth, formatLongDate, formatMonthYear, startOfMonth, todayISO } from '../domain/time';
import type { ISODate, SportCategory } from '../domain/types';
import { metricsFor } from '../features/sessionMetric';
import { useQuery } from '../state/useQuery';
import { Segmented } from '../ui/controls';
import { Screen, StackHeader } from '../ui/layout';
import { MonthGrid } from '../ui/MonthGrid';
import { Button, Card, Chip, Row, Spacer, T } from '../ui/primitives';
import { SessionRow } from '../ui/SessionRow';
import { EmptyState, ErrorState, LoadingList } from '../ui/states';
import { useTheme } from '../ui/theme/ThemeProvider';
import { neu, radius, space, type } from '../ui/theme/tokens';

type Range = 'all' | '30' | '90' | 'year';

export default function History() {
  const { c } = useTheme();
  const today = todayISO();
  const [mode, setMode] = useState<'list' | 'calendar'>('list');
  const [cat, setCat] = useState<SportCategory | null>(null);
  const [range, setRange] = useState<Range>('all');
  const [search, setSearch] = useState('');
  const [month, setMonth] = useState(startOfMonth(today));
  const [day, setDay] = useState<ISODate | null>(today);
  const [limit, setLimit] = useState(150);

  const from = mode === 'calendar' ? startOfMonth(month) : range === '30' ? addDays(today, -30) : range === '90' ? addDays(today, -90) : range === 'year' ? `${today.slice(0, 4)}-01-01` : undefined;
  const to = mode === 'calendar' ? endOfMonth(month) : today;
  const q = useQuery(async () => {
    const s = await listSessions({ from, to: from ? to : undefined, category: cat, search, limit: mode === 'list' ? limit + 1 : undefined });
    return { s, m: await metricsFor(s.slice(0, 200)) };
  }, [from, to, cat, search, limit, mode], ['sessions', 'gps']);

  const groups = useMemo(() => {
    const out: { key: string; items: typeof list }[] = [];
    const list = (q.data?.s ?? []).slice(0, limit);
    for (const s of list) {
      const key = dateOfMillis(s.startedAt).slice(0, 7);
      const g = out[out.length - 1];
      if (g?.key === key) g.items.push(s);
      else out.push({ key, items: [s] });
    }
    return out;
  }, [q.data]);

  const marks: Record<ISODate, { done?: string[] }> = {};
  if (mode === 'calendar') for (const s of q.data?.s ?? []) ((marks[dateOfMillis(s.startedAt)] ??= {}).done ??= []).push(c.tone[s.category]);
  const dayItems = (q.data?.s ?? []).filter((s) => dateOfMillis(s.startedAt) === day);

  return (
    <Screen header={<StackHeader title="Historial" />}>
      <Segmented options={[{ key: 'list', label: 'Lista' }, { key: 'calendar', label: 'Calendario' }]} value={mode} onChange={setMode} />
      <Spacer />
      {mode === 'list' ? (
        <>
          <Row gap={10} style={[{ borderRadius: radius.md, paddingHorizontal: 14, height: 48 }, neu(c, 'inset', 4)]}>
            <Search size={18} color={c.muted} />
            <TextInput value={search} onChangeText={setSearch} placeholder="Buscar por título, nota o etiqueta" placeholderTextColor={c.muted} style={{ flex: 1, color: c.ink, fontFamily: type.body.fontFamily, fontSize: 16 }} accessibilityLabel="Buscar en el historial" clearButtonMode="while-editing" selectionColor={c.accent} />
          </Row>
          <Spacer h={space.sm} />
          <Row gap={8} style={{ flexWrap: 'wrap' }}>
            {([['all', 'Todo'], ['30', '30 días'], ['90', '90 días'], ['year', 'Este año']] as [Range, string][]).map(([k, l]) => <Chip key={k} label={l} selected={range === k} onPress={() => setRange(k)} />)}
          </Row>
          <Spacer h={space.sm} />
        </>
      ) : null}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -space.margin }} contentContainerStyle={{ paddingHorizontal: space.margin, gap: 8 }}>
        <Chip label="Todas" selected={!cat} onPress={() => setCat(null)} />
        {CATEGORY_ORDER.map((k) => <Chip key={k} label={CATEGORY_LABEL[k]} tone={c.tone[k]} selected={cat === k} onPress={() => setCat(cat === k ? null : k)} />)}
      </ScrollView>
      <Spacer />

      {q.error ? <ErrorState error={q.error} onRetry={q.reload} /> : null}
      {!q.data && !q.error ? <LoadingList rows={6} h={64} /> : null}

      {mode === 'calendar' && q.data ? (
        <>
          <Card pad={space.sm}>
            <MonthGrid month={month} onMonth={(m) => { setMonth(m); setDay(null); }} selected={day} onSelect={setDay} marks={marks} />
          </Card>
          <Spacer />
          {day ? (
            <>
              <T v="subheading" style={{ marginBottom: space.xs }}>{formatLongDate(day)}</T>
              {dayItems.length ? (
                <Card pad={space.sm} style={{ paddingHorizontal: space.md }}>
                  {dayItems.map((s) => <SessionRow key={s.id} s={s} metric={q.data!.m[s.id]} />)}
                </Card>
              ) : (
                <T v="body" tone="muted">Sin actividades este día.</T>
              )}
            </>
          ) : null}
        </>
      ) : null}

      {mode === 'list' && q.data ? (
        q.data.s.length === 0 ? (
          <EmptyState title={search || cat || range !== 'all' ? 'Sin resultados' : 'Historial vacío'} body={search || cat || range !== 'all' ? 'Prueba con otros filtros.' : 'Cada sesión que completes quedará aquí con todos sus datos.'} />
        ) : (
          <View style={{ gap: space.lg }}>
            {groups.map((g) => (
              <View key={g.key}>
                <T v="label" tone="muted" style={{ marginBottom: space.xs }}>{formatMonthYear(`${g.key}-01`)}</T>
                <Card pad={space.sm} style={{ paddingHorizontal: space.md }}>
                  {g.items.map((s) => <SessionRow key={s.id} s={s} metric={q.data!.m[s.id]} />)}
                </Card>
              </View>
            ))}
            {q.data.s.length > limit ? <Button label="Mostrar más" variant="quiet" onPress={() => setLimit((l) => l + 150)} style={{ alignSelf: 'center' }} /> : null}
          </View>
        )
      ) : null}
    </Screen>
  );
}
