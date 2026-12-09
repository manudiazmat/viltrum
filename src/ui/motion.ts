import { Easing } from 'react-native-reanimated';

/**
 * Motion tokens (emil-design-eng).
 * - UI never uses ease-in; entering/exiting use a strong ease-out.
 * - Press feedback 100–160 ms; sheets and toasts ≤ 250 ms; exits faster than entries.
 * - Things that move on screen use a critically damped spring (no bounce in chrome).
 * - Timers advance linearly; values that tick do not animate.
 */
export const ease = {
  out: Easing.bezier(0.23, 1, 0.32, 1),
  inOut: Easing.bezier(0.77, 0, 0.175, 1),
  drawer: Easing.bezier(0.32, 0.72, 0, 1),
};

export const duration = {
  press: 120,
  release: 160,
  small: 180,
  enter: 220,
  exit: 160,
};

export const spring = {
  ui: { damping: 26, stiffness: 320, mass: 1 }, // tab pill, segmented indicator, day selection
  gesture: { damping: 20, stiffness: 220, mass: 1 }, // swipe-to-start snap back (keeps velocity)
};

export const PRESS_SCALE = 0.97;
