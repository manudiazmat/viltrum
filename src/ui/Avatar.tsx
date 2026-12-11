import { Image } from 'expo-image';
import { Flame, Users } from 'lucide-react-native';
import { View } from 'react-native';
import { avatarUrl } from '../services/social/api';
import { T } from './primitives';
import { useTheme } from './theme/ThemeProvider';
import { neu } from './theme/tokens';

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  return (parts[0][0] + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase();
}

/** Round profile photo on a raised disc; initials when there is no photo, a group glyph for groups. */
export function Avatar({ name, path, size = 44, group, uri }: { name: string; path?: string | null; size?: number; group?: boolean; uri?: string | null }) {
  const { c } = useTheme();
  const src = uri ?? avatarUrl(path);
  const pad = size >= 72 ? 4 : 2;
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={group ? `Grupo ${name}` : `Foto de ${name}`}
      style={[{ width: size, height: size, borderRadius: size / 2, padding: pad, alignItems: 'center', justifyContent: 'center' }, neu(c, 'raised', size >= 72 ? 6 : 3)]}
    >
      {src ? (
        <Image source={{ uri: src }} style={{ width: size - pad * 2, height: size - pad * 2, borderRadius: (size - pad * 2) / 2 }} contentFit="cover" transition={150} />
      ) : group ? (
        <Users size={size * 0.42} color={c.ink2} />
      ) : (
        <T v={size >= 72 ? 'figureS' : 'label'} color={c.ink2} style={size >= 96 ? { fontSize: size * 0.32, lineHeight: size * 0.38 } : undefined}>
          {initials(name)}
        </T>
      )}
    </View>
  );
}

/** Flame + number, the one place streaks are drawn. */
export function StreakBadge({ days, atRisk, size = 'm', label }: { days: number; atRisk?: boolean; size?: 's' | 'm'; label?: string }) {
  const { c } = useTheme();
  const active = days > 0;
  const color = active && !atRisk ? c.accent : c.muted;
  const s = size === 's' ? 14 : 18;
  return (
    <View
      accessible
      accessibilityLabel={`${label ?? 'Racha'}: ${days} ${days === 1 ? 'día' : 'días'}${atRisk && active ? ', pendiente hoy' : ''}`}
      style={[{ flexDirection: 'row', alignItems: 'center', gap: 4, height: size === 's' ? 26 : 32, paddingHorizontal: size === 's' ? 8 : 12, borderRadius: 999 }, neu(c, 'inset', 2)]}
    >
      <Flame size={s} color={color} fill={active && !atRisk ? color : 'transparent'} strokeWidth={2} />
      <T v={size === 's' ? 'micro' : 'label'} color={active ? c.ink : c.muted} tabular>
        {days}
      </T>
    </View>
  );
}
