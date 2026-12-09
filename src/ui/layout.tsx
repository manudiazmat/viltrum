import { router } from 'expo-router';
import { ChevronLeft } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { RefreshControl, ScrollView, View, type ScrollViewProps, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { IconButton, Row, T } from './primitives';
import { useTheme } from './theme/ThemeProvider';
import { space } from './theme/tokens';

export const TAB_BAR_SPACE = 112;

/** Scrollable screen on the ground colour, inside safe areas, leaving room for the floating tab bar. */
export function Screen({
  children,
  header,
  tabs = false,
  scroll = true,
  contentStyle,
  refreshing,
  onRefresh,
  ...rest
}: {
  children: ReactNode;
  header?: ReactNode;
  tabs?: boolean;
  scroll?: boolean;
  contentStyle?: StyleProp<ViewStyle>;
  refreshing?: boolean;
  onRefresh?: () => void;
} & ScrollViewProps) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const bottom = tabs ? TAB_BAR_SPACE + insets.bottom : insets.bottom + space.xl;
  if (!scroll) {
    return (
      <View style={{ flex: 1, backgroundColor: c.ground, paddingTop: insets.top }}>
        {header}
        <View style={[{ flex: 1 }, contentStyle]}>{children}</View>
      </View>
    );
  }
  return (
    <View style={{ flex: 1, backgroundColor: c.ground }}>
      <ScrollView
        contentInsetAdjustmentBehavior="never"
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={[{ paddingTop: insets.top + space.xs, paddingBottom: bottom, paddingHorizontal: space.margin }, contentStyle]}
        refreshControl={onRefresh ? <RefreshControl refreshing={!!refreshing} onRefresh={onRefresh} tintColor={c.muted} /> : undefined}
        indicatorStyle="white"
        {...rest}
      >
        {header}
        {children}
      </ScrollView>
    </View>
  );
}

/** Large title header for top-level screens. */
export function LargeTitle({ title, subtitle, right }: { title: string; subtitle?: string; right?: ReactNode }) {
  return (
    <Row justify="space-between" align="flex-end" style={{ marginBottom: space.lg, marginTop: space.xs }}>
      <View style={{ flex: 1 }}>
        {subtitle ? (
          <T v="label" tone="muted" style={{ marginBottom: 2 }}>
            {subtitle}
          </T>
        ) : null}
        <T v="title" accessibilityRole="header">
          {title}
        </T>
      </View>
      {right}
    </Row>
  );
}

/** Inline header for pushed screens: back, title, optional action. */
export function StackHeader({ title, right, onBack }: { title?: string; right?: ReactNode; onBack?: () => void }) {
  const { c } = useTheme();
  return (
    <Row justify="space-between" style={{ marginBottom: space.md, minHeight: 44 }}>
      <IconButton
        label="Volver"
        icon={<ChevronLeft size={22} color={c.ink} strokeWidth={2} />}
        onPress={onBack ?? (() => (router.canGoBack() ? router.back() : router.replace('/')))}
      />
      {title ? (
        <T v="subheading" numberOfLines={1} style={{ flex: 1, textAlign: 'center', marginHorizontal: space.sm }} accessibilityRole="header">
          {title}
        </T>
      ) : (
        <View style={{ flex: 1 }} />
      )}
      <View style={{ minWidth: 44, alignItems: 'flex-end' }}>{right}</View>
    </Row>
  );
}
