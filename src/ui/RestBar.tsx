import { Pause, Play, X } from 'lucide-react-native';
import { useEffect } from 'react';
import { View } from 'react-native';
import Animated, { FadeInDown, FadeOutDown, useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { fmtDuration } from '../domain/format';
import { countdownRemaining } from '../domain/timers';
import { useRest } from '../features/restTimer';
import { useNow } from '../state/useQuery';
import { Ring } from './charts';
import { duration, ease } from './motion';
import { IconButton, Press, Row, T } from './primitives';
import { useTheme } from './theme/ThemeProvider';
import { neu, radius, space } from './theme/tokens';

/** Docked rest timer. Big digits, ±15 s, pause and skip within thumb reach. */
export function RestBar() {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const rest = useRest();
  const reduce = useReducedMotion();
  const now = useNow(!!rest.c, 200);
  useEffect(() => rest.tick(now), [now, rest]);
  if (!rest.c) return null;
  const left = countdownRemaining(rest.c, now);
  const done = left <= 0;
  const ratio = rest.c.totalMs ? left / rest.c.totalMs : 0;
  return (
    <Animated.View
      entering={reduce ? undefined : FadeInDown.duration(duration.enter).easing(ease.out)}
      exiting={reduce ? undefined : FadeOutDown.duration(duration.exit)}
      style={[{ position: 'absolute', left: space.md, right: space.md, bottom: insets.bottom + space.sm, borderRadius: radius.card, padding: space.md }, neu(c, 'raised', 9), done ? { backgroundColor: c.accent } : null]}
      accessibilityLiveRegion="polite"
    >
      <Row gap={space.md}>
        <View style={{ width: 56, height: 56, alignItems: 'center', justifyContent: 'center' }}>
          <Ring size={56} stroke={5} ratio={ratio} color={done ? c.onAccent : c.accent} track={done ? 'rgba(255,255,255,0.25)' : c.alt} />
        </View>
        <View style={{ flex: 1 }}>
          <T v="meta" color={done ? c.onAccent : c.muted}>
            {done ? 'Descanso terminado' : rest.c.endsAt === null ? 'Descanso en pausa' : 'Descanso'}
          </T>
          <T v="figureM" color={done ? c.onAccent : c.ink} accessibilityLabel={`Quedan ${Math.ceil(left / 1000)} segundos`}>
            {fmtDuration(Math.ceil(left / 1000))}
          </T>
          {rest.label ? (
            <T v="meta" color={done ? c.onAccent : c.ink2} numberOfLines={1}>
              Siguiente: {rest.label}
            </T>
          ) : null}
        </View>
        <Press onPress={() => rest.adjust(-15)} accessibilityRole="button" accessibilityLabel="Restar 15 segundos" style={[{ width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' }, neu(c, 'raised', 4)]}>
          <T v="label">−15</T>
        </Press>
        <Press onPress={() => rest.adjust(15)} accessibilityRole="button" accessibilityLabel="Sumar 15 segundos" style={[{ width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' }, neu(c, 'raised', 4)]}>
          <T v="label">+15</T>
        </Press>
      </Row>
      <Row gap={space.xs} style={{ marginTop: space.sm }} justify="flex-end">
        <IconButton size={40} tone="alt" label={rest.c.endsAt === null ? 'Reanudar descanso' : 'Pausar descanso'} icon={rest.c.endsAt === null ? <Play size={18} color={c.ink} /> : <Pause size={18} color={c.ink} />} onPress={() => rest.toggle()} />
        <IconButton size={40} tone="alt" label="Saltar descanso" icon={<X size={18} color={c.ink} />} onPress={() => rest.skip()} />
      </Row>
    </Animated.View>
  );
}
