import { CloudOff, TriangleExclamationPoint } from 'lucide-react-native';
import { useEffect, type ReactNode } from 'react';
import { View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import { Button, Card, Row, T } from './primitives';
import { useTheme } from './theme/ThemeProvider';
import { neu, radius, space } from './theme/tokens';

/** Skeleton block in the raised tone, gently pulsing (opacity only, so Reduce Motion keeps it). */
export function Skeleton({ h = 120, r = radius.card, style }: { h?: number; r?: number; style?: object }) {
  const { c } = useTheme();
  const o = useSharedValue(0.55);
  const reduce = useReducedMotion();
  useEffect(() => {
    if (!reduce) o.value = withRepeat(withTiming(1, { duration: 900 }), -1, true);
  }, [o, reduce]);
  const anim = useAnimatedStyle(() => ({ opacity: o.value }));
  return <Animated.View accessibilityLabel="Cargando" style={[{ height: h, borderRadius: r }, neu(c, 'raised', 5), anim, style]} />;
}

export function LoadingList({ rows = 3, h = 76 }: { rows?: number; h?: number }) {
  return (
    <View style={{ gap: space.sm }}>
      {Array.from({ length: rows }, (_, i) => (
        <Skeleton key={i} h={h} r={radius.md} />
      ))}
    </View>
  );
}

export function EmptyState({ title, body, action, onAction, icon }: { title: string; body: string; action?: string; onAction?: () => void; icon?: ReactNode }) {
  return (
    <Card style={{ alignItems: 'flex-start', gap: space.sm }}>
      {icon}
      <T v="subheading">{title}</T>
      <T v="body" tone="ink2">
        {body}
      </T>
      {action ? <Button label={action} onPress={onAction} variant="secondary" style={{ marginTop: space.xs }} /> : null}
    </Card>
  );
}

export function ErrorState({ error, onRetry }: { error: Error | string; onRetry?: () => void }) {
  const { c } = useTheme();
  const msg = typeof error === 'string' ? error : error.message;
  return (
    <Card style={{ gap: space.sm }}>
      <Row>
        <TriangleExclamationPoint size={20} color={c.warning} />
        <T v="subheading">No se pudieron cargar los datos</T>
      </Row>
      <T v="meta" tone="ink2">
        {msg}
      </T>
      {onRetry ? <Button label="Reintentar" variant="quiet" onPress={onRetry} style={{ alignSelf: 'flex-start' }} /> : null}
    </Card>
  );
}

/** VILTRUM is offline-first: this note only clarifies, it never blocks. */
export function OfflineNote() {
  const { c } = useTheme();
  return (
    <Row gap={8} style={{ paddingVertical: space.xs }}>
      <CloudOff size={16} color={c.muted} />
      <T v="meta" tone="muted" style={{ flex: 1 }}>
        Todo funciona sin conexión. Tus datos se guardan solo en este iPhone.
      </T>
    </Row>
  );
}

/** Transient confirmation shown at the top of a screen. */
export function SuccessNote({ text }: { text: string }) {
  const { c } = useTheme();
  return (
    <View style={[{ borderRadius: radius.md, paddingVertical: 12, paddingHorizontal: 16 }, neu(c, 'inset', 3)]} accessibilityLiveRegion="polite">
      <T v="label" tone="positive">
        {text}
      </T>
    </View>
  );
}
