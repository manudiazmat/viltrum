import Svg, { Defs, LinearGradient, Stop, Filter, FeDropShadow, Path } from 'react-native-svg';
import { View } from 'react-native';
import { T } from './primitives';
import { useTheme } from './theme/ThemeProvider';

/** VILTRUM circular insignia, traced from the supplied artwork. */
const MARK_PATH = 'M31.5 3.55 A50 50 0 0 1 78.6 91.0 L78.6 38.8 Q78.6 36 75.8 36 H73.1 Q70.3 36 70.3 38.8 V95.7 A50 50 0 0 1 23.2 7.8 V59.2 Q23.2 62 26 62 H28.7 Q31.5 62 31.5 59.2 Z M49.1 13.6 H51.8 Q54.6 13.6 54.6 16.4 V83.8 Q54.6 86.6 51.8 86.6 H49.1 Q46.3 86.6 46.3 83.8 V16.4 Q46.3 13.6 49.1 13.6 Z';

export function Mark({ size = 28, color }: { size?: number; color?: string }) {
  const { scheme } = useTheme();
  const dark = scheme === 'dark';
  const id = `viltrum-mark-${scheme}-${size}`;
  return (
    <Svg width={size} height={size} viewBox="-8 -8 116 116" accessibilityLabel="VILTRUM">
      <Defs>
        <LinearGradient id={`${id}-face`} x1="0%" y1="0%" x2="100%" y2="100%">
          <Stop offset="0%" stopColor={dark ? '#424246' : '#FFFFFF'} />
          <Stop offset="100%" stopColor={dark ? '#242426' : '#E3E5E9'} />
        </LinearGradient>
        <Filter id={`${id}-shade`} x="-30%" y="-30%" width="170%" height="170%">
          <FeDropShadow dx={2} dy={3} stdDeviation={2.8} floodColor={dark ? '#000000' : '#A2A6AF'} floodOpacity={dark ? .85 : .65} />
        </Filter>
      </Defs>
      <Path d={MARK_PATH} fill={color ?? `url(#${id}-face)`} fillRule="evenodd" stroke={color ?? (dark ? '#606065' : '#FFFFFF')} strokeWidth={.7} strokeOpacity={.55} filter={`url(#${id}-shade)`} />
    </Svg>
  );
}

export function Wordmark({ size = 'm' }: { size?: 's' | 'm' | 'l' }) {
  const fs = size === 'l' ? 40 : size === 'm' ? 20 : 15;
  return (
    <View accessible accessibilityRole="header" accessibilityLabel="VILTRUM">
      <T style={{ fontFamily: 'Archivo_700Bold', fontSize: fs, lineHeight: fs * 1.1, letterSpacing: fs * 0.16 }}>VILTRUM</T>
    </View>
  );
}

/** The mark is itself the raised disc; no second circular plate. */
export function MarkBadge({ size = 44 }: { size?: number }) {
  return <Mark size={size} />;
}
