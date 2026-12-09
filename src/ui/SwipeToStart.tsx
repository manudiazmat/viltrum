import { ArrowRight } from 'lucide-react-native';
import { useState } from 'react';
import { View, type LayoutChangeEvent } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, { interpolate, useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { notifyHaptic, tap } from '../services/feedback';
import { duration, ease, spring } from './motion';
import { T } from './primitives';
import { useTheme } from './theme/ThemeProvider';
import { neu, radius } from './theme/tokens';

const KNOB = 52;
const PAD = 5;

/**
 * Swipe-to-start (from the user's references). Deliberate by design so a
 * session never starts from a pocket tap. A quick flick counts (velocity),
 * not only distance. VoiceOver users get a plain "activate" action.
 */
export function SwipeToStart({ label = 'Desliza para empezar', onComplete }: { label?: string; onComplete: () => void }) {
  const { c } = useTheme();
  const [w, setW] = useState(0);
  const max = Math.max(0, w - KNOB - PAD * 2);
  const x = useSharedValue(0);

  const fire = () => {
    notifyHaptic('success');
    onComplete();
    setTimeout(() => {
      x.value = withTiming(0, { duration: duration.enter, easing: ease.out });
    }, 600);
  };
  const touch = () => tap('light');

  const pan = usePanGesture({
    activeOffsetX: [-8, 8],
    failOffsetY: [-14, 14],
    onBegin: () => {
      'worklet';
      scheduleOnRN(touch);
    },
    onUpdate: (e) => {
      'worklet';
      x.value = Math.min(max, Math.max(0, e.translationX));
    },
    onDeactivate: (e) => {
      'worklet';
      if (x.value > max * 0.72 || (e.velocityX > 900 && x.value > max * 0.25)) {
        x.value = withTiming(max, { duration: duration.small, easing: ease.out });
        scheduleOnRN(fire);
      } else {
        x.value = withSpring(0, spring.gesture);
      }
    },
  });

  const knob = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  const text = useAnimatedStyle(() => ({ opacity: interpolate(x.value, [0, Math.max(1, max * 0.6)], [1, 0], 'clamp') }));

  return (
    <View
      onLayout={(e: LayoutChangeEvent) => setW(e.nativeEvent.layout.width)}
      style={[{ height: KNOB + PAD * 2, borderRadius: radius.pill, justifyContent: 'center' }, neu(c, 'inset', 5)]}
      accessible
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint="Desliza el círculo hacia la derecha, o activa con doble toque"
      accessibilityActions={[{ name: 'activate', label }]}
      onAccessibilityAction={(e) => e.nativeEvent.actionName === 'activate' && fire()}
    >
      <Animated.View style={[{ position: 'absolute', left: KNOB + PAD * 2 + 6, right: 16 }, text]} pointerEvents="none">
        <T v="label" tone="muted" numberOfLines={1} style={{ fontSize: 15 }}>
          {label}
        </T>
      </Animated.View>
      <GestureDetector gesture={pan}>
        <Animated.View style={[{ width: KNOB, height: KNOB, marginLeft: PAD, borderRadius: KNOB / 2, backgroundColor: c.accent, alignItems: 'center', justifyContent: 'center', boxShadow: `-3px -3px 8px ${c.light}, 4px 4px 10px ${c.shade}` }, knob]}>
          <ArrowRight size={24} color="#F4F4F2" strokeWidth={2.2} />
        </Animated.View>
      </GestureDetector>
    </View>
  );
}
