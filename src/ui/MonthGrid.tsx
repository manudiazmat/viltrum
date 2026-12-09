import { ChevronLeft, ChevronRight } from 'lucide-react-native';
import { View } from 'react-native';
import { addMonths, DAY_SHORT, formatMonthYear, fromISODate, monthGrid, todayISO } from '../domain/time';
import type { ISODate } from '../domain/types';
import { IconButton, Press, Row, T } from './primitives';
import { useTheme } from './theme/ThemeProvider';
import { neu } from './theme/tokens';

/** Monday-first month grid; marks show planned (ring), done (dot) and rest (dash). */
export function MonthGrid({ month, onMonth, selected, onSelect, marks = {} }: { month: ISODate; onMonth: (m: ISODate) => void; selected?: ISODate | null; onSelect: (d: ISODate) => void; marks?: Record<ISODate, { done?: string[]; planned?: string[]; rest?: boolean }> }) {
  const { c } = useTheme();
  const weeks = monthGrid(month);
  const today = todayISO();
  const ym = month.slice(0, 7);
  return (
    <View style={{ gap: 6 }}>
      <Row justify="space-between" style={{ marginBottom: 4 }}>
        <IconButton label="Mes anterior" icon={<ChevronLeft size={20} color={c.ink} />} onPress={() => onMonth(addMonths(month, -1))} />
        <T v="subheading">{formatMonthYear(month)}</T>
        <IconButton label="Mes siguiente" icon={<ChevronRight size={20} color={c.ink} />} onPress={() => onMonth(addMonths(month, 1))} />
      </Row>
      <Row gap={0}>
        {DAY_SHORT.map((d) => (
          <T key={d} v="micro" tone="muted" center style={{ flex: 1 }}>
            {d}
          </T>
        ))}
      </Row>
      {weeks.map((wk) => (
        <Row key={wk[0]} gap={0}>
          {wk.map((d) => {
            const inMonth = d.slice(0, 7) === ym;
            const sel = d === selected;
            const m = marks[d];
            const isToday = d === today;
            return (
              <Press key={d} haptic="select" scale={0.94} onPress={() => onSelect(d)} style={{ flex: 1, alignItems: 'center' }} accessibilityRole="button" accessibilityState={{ selected: sel }} accessibilityLabel={`${fromISODate(d).getDate()}${isToday ? ', hoy' : ''}${m?.done?.length ? ', completado' : m?.planned?.length ? ', planificado' : m?.rest ? ', descanso' : ''}`}>
                <View style={[{ width: 44, height: 50, borderRadius: 16, alignItems: 'center', justifyContent: 'center', gap: 3 }, sel ? neu(c, 'inset', 3) : null]}>
                  <T v="label" tabular color={sel ? c.accent : !inMonth ? c.alt : isToday ? c.accent : c.ink}>
                    {fromISODate(d).getDate()}
                  </T>
                  <Row gap={3} style={{ height: 6 }}>
                    {(m?.done ?? []).slice(0, 3).map((tone, i) => (
                      <View key={`d${i}`} style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: tone }} />
                    ))}
                    {!m?.done?.length
                      ? (m?.planned ?? []).slice(0, 3).map((tone, i) => <View key={`p${i}`} style={{ width: 6, height: 6, borderRadius: 3, borderWidth: 1.2, borderColor: tone }} />)
                      : null}
                    {!m?.done?.length && !m?.planned?.length && m?.rest ? <View style={{ width: 8, height: 2, borderRadius: 1, backgroundColor: c.muted }} /> : null}
                  </Row>
                </View>
              </Press>
            );
          })}
        </Row>
      ))}
    </View>
  );
}
