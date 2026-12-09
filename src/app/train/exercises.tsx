import { router, useLocalSearchParams } from 'expo-router';
import { Plus, Search } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { TextInput, View } from 'react-native';
import { listCategories, listExercises } from '../../db/repos/library';
import { deliverExercisePick } from '../../state/picker';
import { useQuery } from '../../state/useQuery';
import { ListRow } from '../../ui/controls';
import { Screen, StackHeader } from '../../ui/layout';
import { Card, Chip, Divider, IconButton, Row, Spacer, T } from '../../ui/primitives';
import { EmptyState, ErrorState, LoadingList } from '../../ui/states';
import { useTheme } from '../../ui/theme/ThemeProvider';
import { neu, radius, space, type } from '../../ui/theme/tokens';

/** Exercise library. With ?pick=1 it returns the chosen exercise to the opener. */
export default function Exercises() {
  const { c } = useTheme();
  const { pick } = useLocalSearchParams<{ pick?: string }>();
  const [q, setQ] = useState('');
  const [group, setGroup] = useState<string | null>(null);
  const data = useQuery(async () => ({ ex: await listExercises(), cats: await listCategories() }), [], ['exercises']);

  const filtered = useMemo(() => {
    const term = q.trim().toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '');
    return (data.data?.ex ?? []).filter((e) => (!group || e.muscleGroup === group) && (!term || e.name.toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '').includes(term)));
  }, [data.data, q, group]);
  const catName = (id: string) => data.data?.cats.find((x) => x.id === id)?.name ?? id;

  return (
    <Screen header={<StackHeader title={pick ? 'Elegir ejercicio' : 'Ejercicios'} right={<IconButton label="Nuevo ejercicio" icon={<Plus size={20} color={c.ink} />} onPress={() => router.push('/train/exercise-edit')} />} />}>
      <Row gap={10} style={[{ borderRadius: radius.md, paddingHorizontal: 14, height: 48 }, neu(c, 'inset', 4)]}>
        <Search size={18} color={c.muted} />
        <TextInput value={q} onChangeText={setQ} placeholder="Buscar ejercicio" placeholderTextColor={c.muted} style={{ flex: 1, color: c.ink, fontFamily: type.body.fontFamily, fontSize: 16 }} accessibilityLabel="Buscar ejercicio" clearButtonMode="while-editing" autoCorrect={false} selectionColor={c.accent} />
      </Row>
      <Spacer h={space.sm} />
      <Row gap={8} style={{ flexWrap: 'wrap' }}>
        <Chip label="Todos" selected={!group} onPress={() => setGroup(null)} />
        {(data.data?.cats ?? []).map((cat) => (
          <Chip key={cat.id} label={cat.name} selected={group === cat.id} onPress={() => setGroup(group === cat.id ? null : cat.id)} />
        ))}
      </Row>
      <Spacer />
      {data.error ? <ErrorState error={data.error} onRetry={data.reload} /> : null}
      {!data.data && !data.error ? <LoadingList rows={6} h={56} /> : null}
      {data.data && filtered.length === 0 ? <EmptyState title="Sin resultados" body="Prueba otro nombre o crea el ejercicio." action="Crear ejercicio" onAction={() => router.push('/train/exercise-edit')} /> : null}
      {filtered.length ? (
        <Card pad={space.md}>
          {filtered.map((e, i) => (
            <View key={e.id}>
              {i > 0 ? <Divider /> : null}
              <ListRow
                title={e.name}
                body={[catName(e.muscleGroup), e.equipment, e.mechanics === 'compound' ? 'Compuesto' : 'Aislamiento', e.unilateral ? 'Unilateral' : null, e.timed ? 'Por tiempo' : null, e.custom ? 'Propio' : null].filter(Boolean).join(' · ')}
                onPress={() => {
                  if (pick) {
                    deliverExercisePick(e.id);
                    router.back();
                  } else router.push({ pathname: '/progress/exercise', params: { id: e.id } });
                }}
              />
            </View>
          ))}
        </Card>
      ) : null}
      <T v="micro" tone="muted" style={{ marginTop: space.md }}>
        {filtered.length} ejercicios
      </T>
    </Screen>
  );
}
