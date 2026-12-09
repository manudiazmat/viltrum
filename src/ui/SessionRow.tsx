import { router } from 'expo-router';
import { View } from 'react-native';
import { dateOfMillis, formatClock, relativeDayLabel } from '../domain/time';
import type { TrainingSession } from '../domain/types';
import type { SessionMetric } from '../features/sessionMetric';
import { Press, Row, T } from './primitives';
import { SportGlyph } from './sport';
import { space } from './theme/tokens';

export function SessionRow({ s, metric }: { s: TrainingSession; metric?: SessionMetric }) {
  const when = `${relativeDayLabel(dateOfMillis(s.startedAt))} · ${formatClock(s.startedAt)}`;
  return (
    <Press
      haptic={false}
      scale={0.985}
      onPress={() => router.push({ pathname: '/session/[id]', params: { id: s.id } })}
      accessibilityRole="button"
      accessibilityLabel={`${s.title}, ${when}${metric ? `, ${metric.primary}` : ''}`}
    >
      <Row gap={space.md} style={{ paddingVertical: 10, minHeight: 64 }}>
        <SportGlyph sportId={s.sportId} />
        <View style={{ flex: 1 }}>
          <T v="bodyMedium" numberOfLines={1}>
            {s.title}
          </T>
          <T v="meta" tone="muted" numberOfLines={1}>
            {when}
            {metric?.secondary ? ` · ${metric.secondary}` : ''}
          </T>
        </View>
        {metric ? (
          <T v="figureS" style={{ fontSize: 17 }}>
            {metric.primary}
          </T>
        ) : null}
      </Row>
    </Press>
  );
}
