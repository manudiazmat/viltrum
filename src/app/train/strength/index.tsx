import { router } from 'expo-router';
import { Plus } from 'lucide-react-native';
import { View } from 'react-native';
import { listRoutines } from '../../../db/repos/library';
import { startActivity } from '../../../features/start';
import { useQuery } from '../../../state/useQuery';
import { Screen, StackHeader } from '../../../ui/layout';
import { Button, Card, IconButton, Press, Row, Spacer, T } from '../../../ui/primitives';
import { EmptyState, ErrorState, LoadingList } from '../../../ui/states';
import { useTheme } from '../../../ui/theme/ThemeProvider';
import { space } from '../../../ui/theme/tokens';

export default function Routines() {
  const { c } = useTheme();
  const q = useQuery(listRoutines, [], ['routines']);
  return (
    <Screen header={<StackHeader title="Rutinas" right={<IconButton label="Nueva rutina" tone="accent" icon={<Plus size={20} color={c.onAccent} />} onPress={() => router.push('/train/strength/routine')} />} />}>
      {q.error ? <ErrorState error={q.error} onRetry={q.reload} /> : null}
      {!q.data && !q.error ? <LoadingList rows={3} h={110} /> : null}
      {q.data?.length === 0 ? <EmptyState title="Sin rutinas" body="Crea una rutina con sus ejercicios, series y rangos." action="Crear rutina" onAction={() => router.push('/train/strength/routine')} /> : null}
      <View style={{ gap: space.sm }}>
        {q.data?.map((r) => (
          <Card key={r.id} style={{ gap: space.sm }}>
            <Press haptic={false} scale={0.99} onPress={() => router.push({ pathname: '/train/strength/routine', params: { id: r.id } })} accessibilityRole="button" accessibilityLabel={`${r.name}. Editar`}>
              <T v="heading">{r.name}</T>
              <T v="meta" tone="muted">
                {r.exerciseCount} ejercicios · {r.setCount} series
              </T>
              {r.description ? (
                <T v="body" tone="ink2" style={{ marginTop: 4 }}>
                  {r.description}
                </T>
              ) : null}
            </Press>
            <Row gap={space.xs}>
              <Button label="Empezar" onPress={() => void startActivity('strength', { routineId: r.id, title: r.name })} />
              <Button label="Editar" variant="quiet" onPress={() => router.push({ pathname: '/train/strength/routine', params: { id: r.id } })} />
            </Row>
          </Card>
        ))}
      </View>
      <Spacer />
    </Screen>
  );
}
