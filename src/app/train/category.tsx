import { router, useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';
import { CATEGORY_LABEL, sportsByCategory } from '../../domain/sports';
import type { SportCategory } from '../../domain/types';
import { startActivity } from '../../features/start';
import { ListRow } from '../../ui/controls';
import { Screen, StackHeader } from '../../ui/layout';
import { Card, Divider, Spacer, T } from '../../ui/primitives';
import { SportGlyph } from '../../ui/sport';
import { space } from '../../ui/theme/tokens';

const NOTES: Partial<Record<SportCategory, string>> = {
  outdoor: 'Usa el mismo motor GPS que Running. Cada deporte muestra sus métricas: ritmo a pie, velocidad en bici.',
  cardio: 'Registro de máquina con distancia, velocidad, inclinación, resistencia e intervalos. HIIT con temporizador configurable.',
  recovery: 'Registra ejercicios, zonas trabajadas e intensidad. El descanso total se planifica en Plan, no hace falta registrarlo.',
};

export default function CategoryScreen() {
  const { cat } = useLocalSearchParams<{ cat: SportCategory }>();
  const sports = sportsByCategory(cat);
  return (
    <Screen header={<StackHeader title={CATEGORY_LABEL[cat]} />}>
      {NOTES[cat] ? <T v="body" tone="ink2">{NOTES[cat]}</T> : null}
      <Spacer />
      <Card pad={space.md}>
        {sports.map((s, i) => (
          <View key={s.id}>
            {i > 0 ? <Divider inset={60} /> : null}
            <ListRow left={<SportGlyph sportId={s.id} />} title={s.name} body={s.gps ? 'GPS' : s.id === 'hiit' ? 'Temporizador de intervalos' : 'Registro de sesión'} onPress={() => void startActivity(s.id)} />
          </View>
        ))}
      </Card>
      {cat === 'cardio' ? (
        <>
          <Spacer />
          <Card pad={space.md}>
            <ListRow title="Protocolos HIIT guardados" onPress={() => router.push('/train/hiit')} />
          </Card>
        </>
      ) : null}
    </Screen>
  );
}
