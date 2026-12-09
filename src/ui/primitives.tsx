import { type ReactNode } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text as RNText,
  TextInput,
  View,
  type PressableProps,
  type StyleProp,
  type TextInputProps,
  type TextProps,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { tap } from '../services/feedback';
import { duration, ease, PRESS_SCALE } from './motion';
import { useTheme } from './theme/ThemeProvider';
import { neu, radius, space, type, type TypeVariant } from './theme/tokens';

// ── Text ───────────────────────────────────────────────────────────────────

type Tone = 'ink' | 'ink2' | 'muted' | 'accent' | 'onAccent' | 'onInverse' | 'positive' | 'warning' | 'danger';

export interface TProps extends TextProps {
  v?: TypeVariant;
  tone?: Tone;
  color?: string;
  center?: boolean;
  tabular?: boolean;
  style?: StyleProp<TextStyle>;
}

export function T({ v = 'body', tone = 'ink', color, center, tabular, style, maxFontSizeMultiplier, ...rest }: TProps) {
  const { c } = useTheme();
  const isFigure = v.startsWith('figure') || v === 'title';
  return (
    <RNText
      maxFontSizeMultiplier={maxFontSizeMultiplier ?? (isFigure ? 1.25 : 1.6)}
      style={[
        type[v],
        { color: color ?? c[tone] },
        center && { textAlign: 'center' },
        (tabular || isFigure) && { fontVariant: ['tabular-nums'] },
        style,
      ]}
      {...rest}
    />
  );
}

// ── Pressable with press feedback ──────────────────────────────────────────

export interface PressProps extends Omit<PressableProps, 'style'> {
  style?: StyleProp<ViewStyle>;
  haptic?: 'light' | 'medium' | 'heavy' | 'select' | false;
  scale?: number;
  children?: ReactNode;
}

/** Every pressable surface: scales to 0.97 on press with a strong ease-out, light haptic on release. */
export function Press({ style, haptic = 'light', scale = PRESS_SCALE, onPressIn, onPressOut, onPress, disabled, children, ...rest }: PressProps) {
  const s = useSharedValue(1);
  const reduce = useReducedMotion();
  const anim = useAnimatedStyle(() => ({ transform: [{ scale: s.value }] }));
  // Layout props belong to the outer Pressable (so flex/width work in rows); the rest to the animated inner view.
  const flat = (StyleSheet.flatten(style) ?? {}) as ViewStyle;
  const { flex, flexGrow, flexShrink, flexBasis, alignSelf, width, margin, marginTop, marginBottom, marginLeft, marginRight, marginHorizontal, marginVertical, position, top, left, right, bottom, ...inner } = flat;
  const outer = { flex, flexGrow, flexShrink, flexBasis, alignSelf, width, margin, marginTop, marginBottom, marginLeft, marginRight, marginHorizontal, marginVertical, position, top, left, right, bottom };
  return (
    <Pressable
      style={outer}
      disabled={disabled}
      onPressIn={(e) => {
        if (!reduce) s.value = withTiming(scale, { duration: duration.press, easing: ease.out });
        onPressIn?.(e);
      }}
      onPressOut={(e) => {
        s.value = withTiming(1, { duration: duration.release, easing: ease.out });
        onPressOut?.(e);
      }}
      onPress={(e) => {
        if (haptic) tap(haptic);
        onPress?.(e);
      }}
      {...rest}
    >
      <Animated.View style={[anim, inner, flex !== undefined || width !== undefined ? { flexGrow: 1 } : null, disabled && { opacity: 0.45 }]}>{children}</Animated.View>
    </Pressable>
  );
}

// ── Buttons ────────────────────────────────────────────────────────────────

export interface ButtonProps extends Omit<PressProps, 'children'> {
  label: string;
  variant?: 'primary' | 'secondary' | 'quiet' | 'danger' | 'ghost';
  size?: 'md' | 'lg';
  icon?: ReactNode;
  loading?: boolean;
  full?: boolean;
}

export function Button({ label, variant = 'primary', size = 'md', icon, loading, full, style, disabled, ...rest }: ButtonProps) {
  const { c } = useTheme();
  const fg = { primary: c.onAccent, secondary: c.ink, quiet: c.ink, danger: c.danger, ghost: c.ink2 }[variant];
  const h = size === 'lg' ? 58 : 48;
  const skin =
    variant === 'primary'
      ? { backgroundColor: c.accent, boxShadow: `-4px -4px 10px ${c.light}, 5px 5px 12px ${c.shade}` }
      : variant === 'ghost'
        ? { backgroundColor: 'transparent' }
        : neu(c, 'raised', variant === 'quiet' ? 4 : 5);
  return (
    <Press
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled || !!loading, busy: !!loading }}
      disabled={disabled || loading}
      style={[
        { height: h, minWidth: 44, borderRadius: radius.pill, paddingHorizontal: size === 'lg' ? 28 : 20, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
        skin,
        full && { alignSelf: 'stretch' },
        style,
      ]}
      {...rest}
    >
      {loading ? <ActivityIndicator color={fg} /> : icon}
      <T v={size === 'lg' ? 'subheading' : 'label'} color={fg} numberOfLines={1}>
        {label}
      </T>
    </Press>
  );
}

export function IconButton({ icon, label, onPress, tone = 'raised', size = 44, style, disabled }: { icon: ReactNode; label: string; onPress?: () => void; tone?: 'raised' | 'alt' | 'ghost' | 'inverse' | 'accent' | 'inset'; size?: number; style?: StyleProp<ViewStyle>; disabled?: boolean }) {
  const { c } = useTheme();
  const depth = size >= 60 ? 6 : 4;
  const skin =
    tone === 'accent'
      ? { backgroundColor: c.accent, boxShadow: `-3px -3px 8px ${c.light}, 4px 4px 10px ${c.shade}` }
      : tone === 'ghost'
        ? { backgroundColor: 'transparent' }
        : tone === 'inset' || tone === 'inverse'
          ? neu(c, 'inset', depth)
          : neu(c, 'raised', depth);
  return (
    <Press
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      disabled={disabled}
      hitSlop={size < 44 ? (44 - size) / 2 : 0}
      style={[{ width: size, height: size, borderRadius: size / 2, alignItems: 'center', justifyContent: 'center' }, skin, style]}
    >
      {icon}
    </Press>
  );
}

// ── Surfaces ───────────────────────────────────────────────────────────────

/** Raised neumorphic panel. tone 'raised'/'alt' gives an inset well (highlighted or nested content). */
export function Card({ children, style, tone = 'surface', pad = space.lg }: { children: ReactNode; style?: StyleProp<ViewStyle>; tone?: 'surface' | 'raised' | 'alt'; pad?: number }) {
  const { c } = useTheme();
  return <View style={[{ borderRadius: radius.card, padding: pad }, neu(c, tone === 'surface' ? 'raised' : 'inset', tone === 'surface' ? 7 : 5), style]}>{children}</View>;
}

export function Row({ children, gap = space.sm, style, align = 'center', justify }: { children: ReactNode; gap?: number; style?: StyleProp<ViewStyle>; align?: ViewStyle['alignItems']; justify?: ViewStyle['justifyContent'] }) {
  return <View style={[{ flexDirection: 'row', alignItems: align, gap, justifyContent: justify }, style]}>{children}</View>;
}

export function Spacer({ h = space.md, w }: { h?: number; w?: number }) {
  return <View style={{ height: w ? undefined : h, width: w }} />;
}

export function Divider({ inset = 0 }: { inset?: number }) {
  const { c } = useTheme();
  return <View style={{ height: 1, backgroundColor: c.rule, marginLeft: inset }} />;
}

// ── Chips ──────────────────────────────────────────────────────────────────

/** Chip: raised when idle, pressed into the surface when selected. */
export function Chip({ label, selected, onPress, icon, tone, accessibilityLabel }: { label: string; selected?: boolean; onPress?: () => void; icon?: ReactNode; tone?: string; accessibilityLabel?: string }) {
  const { c } = useTheme();
  return (
    <Press
      haptic="select"
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: !!selected }}
      accessibilityLabel={accessibilityLabel ?? label}
      style={[{ minHeight: 40, paddingHorizontal: 16, borderRadius: radius.pill, flexDirection: 'row', alignItems: 'center', gap: 8 }, neu(c, selected ? 'inset' : 'raised', 3)]}
    >
      {tone ? <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: tone }} /> : null}
      {icon}
      <T v="label" color={selected ? c.accent : c.ink2} style={selected ? { fontFamily: 'Inter_600SemiBold' } : undefined}>
        {label}
      </T>
    </Press>
  );
}

/** Quiet metadata pill used inside cards (like the references' "75 min" capsules). */
export function Tag({ label, icon, onPhoto }: { label: string; icon?: ReactNode; onPhoto?: boolean }) {
  const { c } = useTheme();
  return (
    <View style={[{ height: 32, paddingHorizontal: 12, borderRadius: radius.pill, flexDirection: 'row', alignItems: 'center', gap: 6 }, onPhoto ? { backgroundColor: 'rgba(244,244,242,0.14)' } : neu(c, 'inset', 3)]}>
      {icon}
      <T v="meta" color={onPhoto ? '#F4F4F2' : c.ink2} tabular>
        {label}
      </T>
    </View>
  );
}

// ── Progress ───────────────────────────────────────────────────────────────

export function ProgressBar({ ratio, color, height = 6, track }: { ratio: number; color?: string; height?: number; track?: string }) {
  const { c } = useTheme();
  const r = Math.max(0, Math.min(1, ratio));
  return (
    <View style={[{ height: height + 4, padding: 2, borderRadius: (height + 4) / 2 }, track ? { backgroundColor: track } : neu(c, 'inset', 2)]} accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: Math.round(r * 100) }}>
      <View style={{ width: `${r * 100}%`, height, borderRadius: height / 2, backgroundColor: color ?? c.accent }} />
    </View>
  );
}

// ── Stat ───────────────────────────────────────────────────────────────────

export function Stat({ label, value, unit, size = 'm', sub, align = 'left' }: { label: string; value: string; unit?: string; size?: 's' | 'm' | 'l' | 'xl'; sub?: string; align?: 'left' | 'center' }) {
  const v: TypeVariant = size === 'xl' ? 'figureXL' : size === 'l' ? 'figureL' : size === 'm' ? 'figureM' : 'figureS';
  return (
    <View style={{ alignItems: align === 'center' ? 'center' : 'flex-start' }} accessible accessibilityLabel={`${label}: ${value}${unit ? ` ${unit}` : ''}`}>
      <T v="meta" tone="muted">
        {label}
      </T>
      <Row gap={4} align="flex-end">
        <T v={v}>{value}</T>
        {unit ? (
          <T v="label" tone="muted" style={{ marginBottom: size === 'xl' ? 10 : size === 'l' ? 6 : 3 }}>
            {unit}
          </T>
        ) : null}
      </Row>
      {sub ? (
        <T v="meta" tone="muted">
          {sub}
        </T>
      ) : null}
    </View>
  );
}

// ── Fields ─────────────────────────────────────────────────────────────────

export function Field({ label, hint, suffix, error, style, ...rest }: TextInputProps & { label: string; hint?: string; suffix?: string; error?: string | null }) {
  const { c } = useTheme();
  return (
    <View style={{ gap: 8 }}>
      <T v="label" tone="ink2">
        {label}
      </T>
      <View style={[{ flexDirection: 'row', alignItems: 'center', borderRadius: radius.md, minHeight: 50, paddingHorizontal: 16 }, neu(c, 'inset', 4)]}>
        <TextInput
          placeholderTextColor={c.muted}
          selectionColor={c.accent}
          cursorColor={c.accent}
          accessibilityLabel={label}
          accessibilityHint={hint}
          style={[{ flex: 1, minWidth: 0, outlineStyle: 'none' } as object, { color: c.ink, fontFamily: type.body.fontFamily, fontSize: 16, paddingVertical: 12 }, style]}
          {...rest}
        />
        {suffix ? (
          <T v="label" tone="muted">
            {suffix}
          </T>
        ) : null}
      </View>
      {error ? (
        <T v="meta" tone="danger">
          {error}
        </T>
      ) : hint ? (
        <T v="meta" tone="muted">
          {hint}
        </T>
      ) : null}
    </View>
  );
}

// ── Section header ─────────────────────────────────────────────────────────

export function SectionHeader({ title, action, onAction }: { title: string; action?: string; onAction?: () => void }) {
  return (
    <Row justify="space-between" style={{ marginBottom: space.sm, minHeight: 32 }}>
      <T v="heading" accessibilityRole="header">
        {title}
      </T>
      {action ? (
        <Press haptic={false} onPress={onAction} accessibilityRole="link" hitSlop={10}>
          <T v="label" tone="muted">
            {action}
          </T>
        </Press>
      ) : null}
    </Row>
  );
}
