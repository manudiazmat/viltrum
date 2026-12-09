import { CalendarClock, Clock3, Target } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { View } from 'react-native';
import { CATEGORY_LABEL, getSport } from '../domain/sports';
import { SportIcon } from './Icon';
import { Row, T, Tag } from './primitives';
import { useTheme } from './theme/ThemeProvider';
import { neu, radius, space } from './theme/tokens';

/**
 * The session card: one raised plate with the discipline embossed in a disc,
 * the session name large, its facts in pressed capsules and the action inside.
 */
export function HeroCard({ sportId, kicker, title, duration, when, objective, footer, dim }: { sportId: string; kicker: string; title: string; duration?: string | null; when?: string | null; objective?: string; footer?: ReactNode; dim?: boolean }) {
  const { c } = useTheme();
  const sport = getSport(sportId);
  const tone = sport.id === 'rest' ? c.muted : c.tone[sport.category];
  return (
    <View style={[{ borderRadius: radius.photo, padding: space.lg, gap: space.lg }, neu(c, 'raised', 9)]}>
      <Row justify="space-between" align="flex-start">
        <View style={{ gap: 8 }}>
          <T v="label" tone={dim ? 'muted' : 'accent'}>{kicker}</T>
          <Row gap={6}>
            <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: tone }} />
            <T v="meta" tone="muted">{sport.id === 'rest' ? 'Descanso' : CATEGORY_LABEL[sport.category]}</T>
          </Row>
        </View>
        <View style={[{ width: 76, height: 76, borderRadius: 38, alignItems: 'center', justifyContent: 'center' }, neu(c, 'inset', 5)]}>
          <View style={[{ width: 54, height: 54, borderRadius: 27, alignItems: 'center', justifyContent: 'center' }, neu(c, 'raised', 4)]}>
            <SportIcon name={sport.icon} size={26} color={dim ? c.muted : c.ink2} />
          </View>
        </View>
      </Row>
      <View style={{ gap: space.sm }}>
        <T v="title" style={{ fontSize: 34, lineHeight: 38 }} color={dim ? c.ink2 : c.ink} numberOfLines={2} accessibilityRole="header">
          {title}
        </T>
        {when || duration ? (
          <Row gap={8} style={{ flexWrap: 'wrap' }}>
            {when ? <Tag label={when} icon={<CalendarClock size={14} color={c.ink2} />} /> : null}
            {duration ? <Tag label={duration} icon={<Clock3 size={14} color={c.ink2} />} /> : null}
          </Row>
        ) : null}
        {objective ? (
          <Row gap={8} align="flex-start">
            <Target size={15} color={c.muted} style={{ marginTop: 3 }} />
            <T v="meta" tone="ink2" style={{ flex: 1 }} numberOfLines={2}>
              {objective}
            </T>
          </Row>
        ) : null}
      </View>
      {footer ? <View>{footer}</View> : null}
    </View>
  );
}
