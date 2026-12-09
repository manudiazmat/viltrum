import { router } from 'expo-router';
import { Plus } from 'lucide-react-native';
import { View } from 'react-native';
import { listCustomActivities } from '../../../db/repos/library';
import { CATEGORY_LABEL } from '../../../domain/sports';
import { useQuery } from '../../../state/useQuery';
import { ListRow } from '../../../ui/controls';
import { Screen, StackHeader } from '../../../ui/layout';
import { Button, Card, Divider, IconButton, Spacer, T } from '../../../ui/primitives';
import { SportGlyph } from '../../../ui/sport';
import { EmptyState, ErrorState, LoadingList } from '../../../ui/states';
import { useTheme } from '../../../ui/theme/ThemeProvider';
import { space } from '../../../ui/theme/tokens';

export default function CustomList() {
  const { c } = useTheme();
  const q = useQuery(listCustomActivities, [], ['custom']);
  return (
    <Screen header={<StackHeader title="Personalizadas" right={<IconButton label="Nueva actividad" tone="accent" icon={<Plus size={20} color={c.onAccent} />} onPress={() => router.push('/train/custom/edit')} />} />}>
      <T v="body" tone="ink2">Crea cualquier actividad con sus propias métricas: escalada (vías, grado), natación (largos, metros), pádel (sets)…</T>
      <Spacer />
      {q.error ? <ErrorState error={q.error} onRetry={q.reload} /> : null}
      {!q.data && !q.error ? <LoadingList rows={3} /> : null}
      {q.data?.length === 0 ? <EmptyState title="Ninguna todavía" body="Define el nombre, la categoría y las métricas que quieras registrar." action="Crear actividad" onAction={() => router.push('/train/custom/edit')} /> : null}
      {q.data?.length ? (
        <Card pad={space.md}>
          {q.data.map((a, i) => (
            <View key={a.id}>
              {i > 0 ? <Divider inset={60} /> : null}
              <ListRow
                left={<SportGlyph sportId={`custom:${a.id}`} icon={a.icon} />}
                title={a.name}
                body={`${CATEGORY_LABEL[a.category]} · ${a.metrics.map((m) => m.label).join(', ') || 'Solo duración'}`}
                onPress={() => router.push({ pathname: '/train/custom/log', params: { id: a.id } })}
                right={<Button label="Editar" variant="ghost" onPress={() => router.push({ pathname: '/train/custom/edit', params: { id: a.id } })} />}
                chevron={false}
              />
            </View>
          ))}
        </Card>
      ) : null}
    </Screen>
  );
}
