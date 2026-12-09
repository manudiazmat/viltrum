import { useTheme } from './theme/ThemeProvider';
import { View } from 'react-native';
import { listCustomActivities } from '../db/repos/library';
import { CATEGORY_LABEL, CATEGORY_ORDER, SPORTS } from '../domain/sports';
import { useQuery } from '../state/useQuery';
import { Chip, T } from './primitives';
import { space } from './theme/tokens';

/** Grouped discipline chips, including the user's custom activities. */
export function SportPicker({ value, onChange, includeCustom = true, exclude = [] }: { value: string; onChange: (id: string, name: string) => void; includeCustom?: boolean; exclude?: string[] }) {
  const { c } = useTheme();
  const custom = useQuery(listCustomActivities, [], ['custom']);
  return (
    <View style={{ gap: space.md }}>
      {CATEGORY_ORDER.map((cat) => {
        const items =
          cat === 'custom'
            ? includeCustom
              ? (custom.data ?? []).map((a) => ({ id: `custom:${a.id}`, name: a.name }))
              : []
            : SPORTS.filter((s) => s.category === cat && !exclude.includes(s.id)).map((s) => ({ id: s.id, name: s.name }));
        if (!items.length) return null;
        return (
          <View key={cat} style={{ gap: space.xs }}>
            <T v="meta" tone="muted">
              {CATEGORY_LABEL[cat]}
            </T>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {items.map((s) => (
                <Chip key={s.id} label={s.name} tone={c.tone[cat]} selected={value === s.id} onPress={() => onChange(s.id, s.name)} />
              ))}
            </View>
          </View>
        );
      })}
    </View>
  );
}
