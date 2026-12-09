import { ChevronRight, Minus, Plus } from 'lucide-react-native';
import { useEffect, useState, type ReactNode } from 'react';
import { Switch, View, type LayoutChangeEvent } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { fmtNumber } from '../domain/format';
import { tap } from '../services/feedback';
import { spring } from './motion';
import { IconButton, Press, Row, T } from './primitives';
import { useTheme } from './theme/ThemeProvider';
import { neu, radius, space } from './theme/tokens';

/** Segmented control with a sliding inverse indicator (spring, no overshoot). */
export function Segmented<K extends string>({ options, value, onChange, small }: { options: { key: K; label: string }[]; value: K; onChange: (k: K) => void; small?: boolean }) {
  const { c } = useTheme();
  const [w, setW] = useState(0);
  const idx = Math.max(0, options.findIndex((o) => o.key === value));
  const x = useSharedValue(0);
  const segW = w > 0 ? (w - 8) / options.length : 0;
  useEffect(() => {
    x.value = withSpring(idx * segW, spring.ui);
  }, [idx, segW, x]);
  const ind = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  const h = small ? 40 : 46;
  return (
    <View
      onLayout={(e: LayoutChangeEvent) => setW(e.nativeEvent.layout.width)}
      style={[{ height: h, borderRadius: radius.pill, padding: 4, flexDirection: 'row' }, neu(c, 'inset', 4)]}
      accessibilityRole="tablist"
    >
      {segW > 0 ? <Animated.View style={[{ position: 'absolute', top: 4, left: 4, height: h - 8, width: segW, borderRadius: radius.pill }, neu(c, 'raised', 3), ind]} /> : null}
      {options.map((o) => {
        const active = o.key === value;
        return (
          <Press
            key={o.key}
            haptic="select"
            scale={1}
            onPress={() => onChange(o.key)}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            style={{ flex: 1, height: h - 8, alignItems: 'center', justifyContent: 'center' }}
          >
            <T v="label" color={active ? c.accent : c.muted} numberOfLines={1} style={active ? { fontFamily: 'Inter_600SemiBold' } : undefined}>
              {o.label}
            </T>
          </Press>
        );
      })}
    </View>
  );
}

/** Big +/- stepper for values entered mid-workout with one thumb. */
export function Stepper({ label, value, onChange, step = 1, min = 0, max = 9999, unit, decimals = 0, big, format }: { label: string; value: number | null; onChange: (v: number) => void; step?: number; min?: number; max?: number; unit?: string; decimals?: number; big?: boolean; format?: (n: number) => string }) {
  const { c } = useTheme();
  const v = value ?? 0;
  const set = (n: number) => {
    const clamped = Math.min(max, Math.max(min, Math.round(n * 100) / 100));
    tap('select');
    onChange(clamped);
  };
  const size = big ? 52 : 44;
  return (
    <View style={{ gap: 6 }} accessible accessibilityRole="adjustable" accessibilityLabel={label} accessibilityValue={{ text: `${format ? format(v) : fmtNumber(v, decimals)}${unit ? ` ${unit}` : ''}` }} accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]} onAccessibilityAction={(e) => set(e.nativeEvent.actionName === 'increment' ? v + step : v - step)}>
      <T v="meta" tone="muted">
        {label}
      </T>
      <Row gap={space.xs}>
        <IconButton label={`Restar ${label}`} size={size} tone="alt" icon={<Minus size={20} color={c.ink} />} onPress={() => set(v - step)} />
        <View style={{ flex: 1, alignItems: 'center' }}>
          <T v={big ? 'figureM' : 'figureS'} tabular>
            {value === null ? '—' : format ? format(v) : fmtNumber(v, decimals)}
            {unit && value !== null && !format ? <T v="label" tone="muted">{` ${unit}`}</T> : null}
          </T>
        </View>
        <IconButton label={`Sumar ${label}`} size={size} tone="alt" icon={<Plus size={20} color={c.ink} />} onPress={() => set(v + step)} />
      </Row>
    </View>
  );
}

export function SwitchRow({ title, body, value, onChange }: { title: string; body?: string; value: boolean; onChange: (v: boolean) => void }) {
  const { c } = useTheme();
  return (
    <Row style={{ paddingVertical: 12, minHeight: 56 }} gap={space.md}>
      <View style={{ flex: 1 }}>
        <T v="bodyMedium">{title}</T>
        {body ? (
          <T v="meta" tone="muted">
            {body}
          </T>
        ) : null}
      </View>
      <Switch value={value} onValueChange={onChange} trackColor={{ true: c.accent, false: c.alt }} thumbColor="#FFFFFF" ios_backgroundColor={c.alt} accessibilityLabel={title} />
    </Row>
  );
}

export function ListRow({ title, body, right, left, onPress, chevron = true }: { title: string; body?: string; right?: ReactNode; left?: ReactNode; onPress?: () => void; chevron?: boolean }) {
  const { c } = useTheme();
  const content = (
    <Row style={{ paddingVertical: 12, minHeight: 56 }} gap={space.md}>
      {left}
      <View style={{ flex: 1 }}>
        <T v="bodyMedium" numberOfLines={1}>
          {title}
        </T>
        {body ? (
          <T v="meta" tone="muted" numberOfLines={2}>
            {body}
          </T>
        ) : null}
      </View>
      {right}
      {onPress && chevron ? <ChevronRight size={18} color={c.muted} /> : null}
    </Row>
  );
  if (!onPress) return content;
  return (
    <Press onPress={onPress} accessibilityRole="button" accessibilityLabel={body ? `${title}. ${body}` : title} haptic={false} scale={0.985}>
      {content}
    </Press>
  );
}

/** 1–10 effort selector (RPE) or 1–5 feeling. */
export function ScalePicker({ label, value, onChange, max = 10, labels }: { label: string; value: number | null; onChange: (v: number) => void; max?: number; labels?: [string, string] }) {
  const { c } = useTheme();
  return (
    <View style={{ gap: 8 }}>
      <T v="label" tone="ink2">
        {label}
      </T>
      <Row gap={6} style={{ flexWrap: 'wrap' }}>
        {Array.from({ length: max }, (_, i) => i + 1).map((n) => {
          const sel = value === n;
          return (
            <Press
              key={n}
              haptic="select"
              onPress={() => onChange(n)}
              accessibilityRole="button"
              accessibilityState={{ selected: sel }}
              accessibilityLabel={`${label} ${n}`}
              style={[{ width: max > 5 ? 44 : 56, height: 44, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center' }, neu(c, sel ? 'inset' : 'raised', 3)]}
            >
              <T v="label" color={sel ? c.accent : c.ink} tabular>
                {n}
              </T>
            </Press>
          );
        })}
      </Row>
      {labels ? (
        <Row justify="space-between">
          <T v="micro" tone="muted">
            {labels[0]}
          </T>
          <T v="micro" tone="muted">
            {labels[1]}
          </T>
        </Row>
      ) : null}
    </View>
  );
}
