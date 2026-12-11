import { CalendarDays, ChartColumn, House, Users, Zap, type LucideIcon } from 'lucide-react-native';
import { useEffect } from 'react';
import { useWindowDimensions, View } from 'react-native';
import type { BottomTabBarProps } from 'expo-router/js-tabs';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useSocial } from '../state/social';
import { spring } from './motion';
import { Press, T } from './primitives';
import { useTheme } from './theme/ThemeProvider';
import { neu } from './theme/tokens';

const ICONS: Record<string, LucideIcon> = { index: House, plan: CalendarDays, train: Zap, progress: ChartColumn, social: Users };
const ITEM_MAX = 78; // width of a tab when there is room
const H = 60; // height of a tab
const GAP = 4;
const PAD = 6;

/**
 * Floating pill tab bar (user's reference; also the iOS 26 tab bar shape).
 * Every tab shows its name under the icon. The pressed pill slides between tabs.
 * Neumorphic: the bar is raised from the ground; the active item is pressed into it.
 */
export function FloatingTabBar({ state, descriptors, emitter, navigateToTab }: BottomTabBarProps) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const reduce = useReducedMotion();
  const unread = useSocial((s) => s.unread);
  const { width: screenW } = useWindowDimensions();
  const n = state.routes.length;
  // Five tabs must fit a 375-pt iPhone with the bar's side margins.
  const ITEM = Math.max(60, Math.min(ITEM_MAX, Math.floor((Math.min(screenW, 430) - 24 - PAD * 2 - GAP * (n - 1)) / n)));
  const x = useSharedValue(state.index * (ITEM + GAP));
  useEffect(() => {
    const to = state.index * (ITEM + GAP);
    x.value = reduce ? withTiming(to, { duration: 0 }) : withSpring(to, spring.ui);
  }, [state.index, reduce, x, ITEM]);
  const disc = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));

  const width = state.routes.length * ITEM + (state.routes.length - 1) * GAP + PAD * 2;
  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', left: 0, right: 0, bottom: Math.max(insets.bottom - 6, 12), alignItems: 'center' }}>
      <View style={[{ width, height: H + PAD * 2, borderRadius: (H + PAD * 2) / 2 }, neu(c, 'raised', 8)]} accessibilityRole="tablist">
        <Animated.View style={[{ position: 'absolute', top: PAD, left: PAD, width: ITEM, height: H, borderRadius: H / 2 }, neu(c, 'inset', 4), disc]} />
        <View style={{ flexDirection: 'row', gap: GAP, padding: PAD }}>
          {state.routes.map((route, i) => {
            const focused = state.index === i;
            const Icon = ICONS[route.name] ?? House;
            const label = descriptors[route.key]?.options.title ?? route.name;
            return (
              <Press
                key={route.key}
                haptic="select"
                scale={0.95}
                accessibilityRole="tab"
                accessibilityLabel={route.name === 'social' && unread ? `${label}, ${unread} ${unread === 1 ? 'mensaje' : 'mensajes'} sin leer` : label}
                accessibilityState={{ selected: focused }}
                onPress={() => {
                  const ev = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
                  if (!focused && !ev.defaultPrevented) navigateToTab(route.key);
                }}
                style={{ width: ITEM, height: H, alignItems: 'center', justifyContent: 'center', gap: 3 }}
              >
                <View>
                  <Icon size={22} color={focused ? c.accent : c.ink2} strokeWidth={focused ? 2.2 : 1.8} />
                  {route.name === 'social' && unread > 0 ? <View style={{ position: 'absolute', top: -2, right: -4, width: 9, height: 9, borderRadius: 5, backgroundColor: c.accent, borderWidth: 1.5, borderColor: c.ground }} /> : null}
                </View>
                <T v="micro" color={focused ? c.accent : c.ink2} numberOfLines={1}>
                  {label}
                </T>
              </Press>
            );
          })}
        </View>
      </View>
    </View>
  );
}
