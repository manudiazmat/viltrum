import { View } from 'react-native';
import { getSport } from '../domain/sports';
import { SportIcon } from './Icon';
import { useTheme } from './theme/ThemeProvider';
import { neu } from './theme/tokens';

/** Discipline glyph on a raised disc with an 8 pt identity mark. */
export function SportGlyph({ sportId, size = 44, icon }: { sportId: string; size?: number; icon?: string }) {
  const { c } = useTheme();
  const sport = getSport(sportId);
  const tone = c.tone[sport.category];
  return (
    <View style={[{ width: size, height: size, borderRadius: size / 2, alignItems: 'center', justifyContent: 'center' }, neu(c, 'raised', size >= 48 ? 4 : 3)]}>
      <SportIcon name={icon ?? sport.icon} size={size * 0.44} color={c.ink2} />
      <View style={{ position: 'absolute', right: size * 0.06, top: size * 0.06, width: 8, height: 8, borderRadius: 4, backgroundColor: tone, borderWidth: 2, borderColor: c.ground }} />
    </View>
  );
}

export function ToneDot({ sportId, size = 8 }: { sportId: string; size?: number }) {
  const { c } = useTheme();
  const tone = c.tone[getSport(sportId).category];
  return <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: tone }} />;
}
