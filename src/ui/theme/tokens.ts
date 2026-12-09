import type { SportCategory } from '../../domain/types';

/**
 * Design tokens. Neumorphic world (user decision, 2026-12-09): every surface is
 * the ground colour itself, shaped only by a pair of soft shadows (light from
 * the top-left, shade to the bottom-right). Raised = can be pressed; inset =
 * a well that holds a value or shows a selected state. Palette: white, black and red
 * (light) / near-black, white and red (dark); red is the only hue.
 */
export interface Palette {
  ground: string;
  surface: string; // same as ground: neumorphic surfaces are defined by shadow, not fill
  raised: string; // a hair darker: wells, tracks, inactive fills
  alt: string; // tracks and empty bars
  rule: string;
  ink: string;
  ink2: string;
  muted: string;
  accent: string;
  accentDeep: string;
  onAccent: string;
  inverse: string;
  onInverse: string;
  positive: string;
  warning: string;
  danger: string;
  scrim: string;
  tabBar: string;
  shadow: string;
  shade: string; // bottom-right shadow
  light: string; // top-left highlight
  tone: Record<SportCategory, string>; // discipline marks, kept inside red / black / white
}

/** Claro: blanco, negro y rojo. */
export const light: Palette = {
  ground: '#F4F4F5',
  surface: '#F4F4F5',
  raised: '#ECECEE',
  alt: '#E2E2E5',
  rule: '#E4E4E7',
  ink: '#0B0B0C',
  ink2: '#2C2C30',
  muted: '#5F5F66',
  accent: '#D4111B',
  accentDeep: '#8C0B12',
  onAccent: '#FFFFFF',
  inverse: '#0B0B0C',
  onInverse: '#FFFFFF',
  positive: '#0B0B0C',
  warning: '#8C0B12',
  danger: '#D4111B',
  scrim: 'rgba(11,11,12,0.38)',
  tabBar: '#F4F4F5',
  shadow: '#000000',
  shade: 'rgba(0,0,0,0.14)',
  light: 'rgba(255,255,255,1)',
  tone: { strength: '#D4111B', combat: '#7E0D12', run: '#0B0B0C', outdoor: '#3F3F44', cardio: '#6E6E74', recovery: '#9C9CA2', custom: '#B9B9BE' },
};

/** Oscuro: casi negro, blanco y rojo. */
export const dark: Palette = {
  ground: '#141415',
  surface: '#141415',
  raised: '#0F0F10',
  alt: '#242426',
  rule: '#1F1F21',
  ink: '#FFFFFF',
  ink2: '#D9D9DC',
  muted: '#9E9EA4',
  accent: '#E3222B',
  accentDeep: '#9C1219',
  onAccent: '#FFFFFF',
  inverse: '#FFFFFF',
  onInverse: '#141415',
  positive: '#FFFFFF',
  warning: '#FF5A61',
  danger: '#FF4A52',
  scrim: 'rgba(0,0,0,0.6)',
  tabBar: '#141415',
  shadow: '#000000',
  shade: 'rgba(0,0,0,0.75)',
  light: 'rgba(255,255,255,0.05)',
  tone: { strength: '#E3222B', combat: '#A3161D', run: '#FFFFFF', outdoor: '#CFCFD4', cardio: '#A0A0A6', recovery: '#77777D', custom: '#5A5A60' },
};

export type NeuKind = 'raised' | 'inset' | 'pressed' | 'flat';

/** Neumorphic shadow pair as a CSS-style boxShadow (React Native 0.76+ and web). */
export function neu(c: Palette, kind: NeuKind = 'raised', depth = 6) {
  const d = depth;
  const b = Math.round(d * 2.2);
  if (kind === 'flat') return { backgroundColor: c.ground };
  if (kind === 'inset' || kind === 'pressed')
    return {
      backgroundColor: c.ground,
      boxShadow: `inset ${d * 0.7}px ${d * 0.7}px ${b * 0.8}px ${c.shade}, inset ${-d * 0.7}px ${-d * 0.7}px ${b * 0.8}px ${c.light}`,
    };
  return { backgroundColor: c.ground, boxShadow: `${-d}px ${-d}px ${b}px ${c.light}, ${d}px ${d}px ${b}px ${c.shade}` };
}

export const space = { xxs: 4, xs: 8, sm: 12, md: 16, lg: 20, xl: 28, xxl: 40, margin: 20 } as const;
export const radius = { sm: 12, md: 18, card: 24, photo: 28, pill: 999 } as const;

export const font = {
  display: 'Archivo_700Bold',
  displaySemi: 'Archivo_600SemiBold',
  ui: 'Inter_400Regular',
  uiMedium: 'Inter_500Medium',
  uiSemi: 'Inter_600SemiBold',
} as const;

export const type = {
  figureXL: { fontFamily: font.display, fontSize: 64, lineHeight: 66, letterSpacing: -1.5 },
  figureL: { fontFamily: font.display, fontSize: 44, lineHeight: 48, letterSpacing: -1 },
  figureM: { fontFamily: font.display, fontSize: 28, lineHeight: 32, letterSpacing: -0.5 },
  figureS: { fontFamily: font.displaySemi, fontSize: 20, lineHeight: 24, letterSpacing: -0.2 },
  title: { fontFamily: font.display, fontSize: 30, lineHeight: 34, letterSpacing: -0.6 },
  heading: { fontFamily: font.displaySemi, fontSize: 21, lineHeight: 26, letterSpacing: -0.3 },
  subheading: { fontFamily: font.uiSemi, fontSize: 17, lineHeight: 22, letterSpacing: -0.1 },
  body: { fontFamily: font.ui, fontSize: 16, lineHeight: 23 },
  bodyMedium: { fontFamily: font.uiMedium, fontSize: 16, lineHeight: 22 },
  label: { fontFamily: font.uiMedium, fontSize: 14, lineHeight: 19 },
  meta: { fontFamily: font.ui, fontSize: 13, lineHeight: 17 },
  micro: { fontFamily: font.uiMedium, fontSize: 11, lineHeight: 14 },
} as const;

export type TypeVariant = keyof typeof type;
