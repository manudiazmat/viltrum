import { View } from 'react-native';
import { DAY_SHORT, fromISODate, todayISO } from '../domain/time';
import type { ISODate } from '../domain/types';
import { Press, T } from './primitives';
import { useTheme } from './theme/ThemeProvider';
import { neu, radius } from './theme/tokens';

export type DayStatus = 'done' | 'planned' | 'rest' | 'missed' | 'none';

/** Week strip of tall pills (reference: Flexon "Training Plan"). The selected day is inverted. */
export function DayStrip({ days, selected, onSelect, status }: { days: ISODate[]; selected: ISODate; onSelect: (d: ISODate) => void; status: Record<ISODate, { state: DayStatus; tone?: string }> }) {
  const { c } = useTheme();
  const today = todayISO();
  return (
    <View style={{ flexDirection: 'row', gap: 6 }} accessibilityRole="tablist">
      {days.map((d, i) => {
        const sel = d === selected;
        const st = status[d]?.state ?? 'none';
        const raw = status[d]?.tone;
        const tone = raw ? (c.tone as Record<string, string>)[raw] ?? raw : undefined;
        const isToday = d === today;
        const fg = sel ? c.accent : c.ink;
        return (
          <Press
            key={d}
            haptic="select"
            onPress={() => onSelect(d)}
            accessibilityRole="tab"
            accessibilityState={{ selected: sel }}
            accessibilityLabel={`${DAY_SHORT[i]} ${fromISODate(d).getDate()}${isToday ? ', hoy' : ''}. ${st === 'done' ? 'Completado' : st === 'planned' ? 'Planificado' : st === 'rest' ? 'Descanso' : st === 'missed' ? 'Pendiente sin registrar' : 'Sin plan'}`}
            style={{ flex: 1 }}
          >
            <View style={[{ height: 82, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'space-between', paddingVertical: 12 }, neu(c, sel ? 'inset' : 'raised', sel ? 4 : 4)]}>
              <T v="micro" color={sel ? c.accent : c.muted}>
                {DAY_SHORT[i]}
              </T>
              <T v="figureS" color={fg} style={{ fontSize: 18, lineHeight: 22 }}>
                {fromISODate(d).getDate()}
              </T>
              <StatusMark state={st} tone={tone} sel={sel} isToday={isToday} />
            </View>
          </Press>
        );
      })}
    </View>
  );
}

function StatusMark({ state, tone, sel, isToday }: { state: DayStatus; tone?: string; sel: boolean; isToday: boolean }) {
  const { c } = useTheme();
  const base = c.ink2;
  if (state === 'done') return <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: tone ?? c.accent }} />;
  if (state === 'planned') return <View style={{ width: 8, height: 8, borderRadius: 4, borderWidth: 1.5, borderColor: tone ?? base }} />;
  if (state === 'missed') return <View style={{ width: 8, height: 8, borderRadius: 4, borderWidth: 1.5, borderColor: c.muted }} />;
  if (state === 'rest') return <View style={{ width: 10, height: 2, borderRadius: 1, backgroundColor: c.muted }} />;
  return <View style={{ width: 4, height: 4, borderRadius: 2, backgroundColor: isToday ? c.accent : 'transparent' }} />;
}
