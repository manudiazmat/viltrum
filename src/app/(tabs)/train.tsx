import { router } from 'expo-router';
import { Play } from 'lucide-react-native';
import { View } from 'react-native';
import { listRoutines } from '../../db/repos/library';
import { findInProgress } from '../../db/repos/sessions';
import type { SportCategory } from '../../domain/types';
import { resumeRoute, startActivity } from '../../features/start';
import { useQuery } from '../../state/useQuery';
import { SportIcon } from '../../ui/Icon';
import { LargeTitle, Screen } from '../../ui/layout';
import { Button, Card, IconButton, Press, Row, SectionHeader, Spacer, T } from '../../ui/primitives';
import { LoadingList } from '../../ui/states';
import { useTheme } from '../../ui/theme/ThemeProvider';
import { neu, radius, space } from '../../ui/theme/tokens';

const ICON: Record<SportCategory, string> = { strength: 'dumbbell', combat: 'boxing', run: 'run', outdoor: 'mountain', cardio: 'heart', recovery: 'stretch', custom: 'star' };

const DISCIPLINES: { cat: SportCategory; title: string; body: string; go: () => void }[] = [
  { cat: 'combat', title: 'Boxeo', body: 'Rounds con temporizador', go: () => router.push('/train/combat') },
  { cat: 'run', title: 'Correr', body: 'Ruta con GPS', go: () => router.push({ pathname: '/train/gps/setup', params: { sport: 'run' } }) },
  { cat: 'outdoor', title: 'Outdoor', body: 'Caminar, senderismo, bici', go: () => router.push({ pathname: '/train/category', params: { cat: 'outdoor' } }) },
  { cat: 'cardio', title: 'Cardio', body: 'Máquinas e HIIT', go: () => router.push({ pathname: '/train/category', params: { cat: 'cardio' } }) },
  { cat: 'recovery', title: 'Recuperación', body: 'Movilidad, yoga, respiración', go: () => router.push({ pathname: '/train/category', params: { cat: 'recovery' } }) },
  { cat: 'custom', title: 'Personalizada', body: 'Tus propias actividades', go: () => router.push('/train/custom') },
];

export default function Train() {
  const { c } = useTheme();
  const routines = useQuery(listRoutines, [], ['routines']);
  const open = useQuery(findInProgress, [], ['sessions']);
  const strengthOpen = open.data?.find((s) => s.category === 'strength');
  const gpsOpen = open.data?.find((s) => resumeRoute(s)?.pathname === '/train/gps/live');

  return (
    <Screen tabs header={<LargeTitle title="Entrenar" subtitle="¿Qué vas a hacer hoy?" />}>
      {strengthOpen || gpsOpen ? (
        <Card tone="raised" style={{ marginBottom: space.lg, gap: space.sm }}>
          <T v="label" tone="ink2">Sesión en curso</T>
          <T v="subheading">{(strengthOpen ?? gpsOpen)!.title}</T>
          <Button label="Continuar" style={{ alignSelf: 'flex-start' }} onPress={() => router.push(resumeRoute((strengthOpen ?? gpsOpen)!)!)} />
        </Card>
      ) : null}

      <SectionHeader title="Fuerza" action="Rutinas y ejercicios" onAction={() => router.push('/train/strength')} />
      {!routines.data ? (
        <LoadingList rows={3} h={72} />
      ) : (
        <Card pad={space.sm} style={{ paddingHorizontal: space.md }}>
          {routines.data.map((r) => (
            <Row key={r.id} gap={space.md} style={{ paddingVertical: 10 }}>
              <Press haptic={false} scale={0.985} style={{ flex: 1 }} onPress={() => router.push({ pathname: '/train/strength/routine', params: { id: r.id } })} accessibilityRole="button" accessibilityLabel={`${r.name}, ${r.exerciseCount} ejercicios. Ver rutina`}>
                <T v="subheading">{r.name}</T>
                <T v="meta" tone="muted">
                  {r.exerciseCount} ejercicios · {r.setCount} series
                </T>
              </Press>
              <IconButton label={`Empezar ${r.name}`} tone="accent" icon={<Play size={18} color={c.onAccent} fill={c.onAccent} />} onPress={() => void startActivity('strength', { routineId: r.id, title: r.name })} />
            </Row>
          ))}
          <Row gap={space.md} style={{ paddingVertical: 10 }}>
            <View style={{ flex: 1 }}>
              <T v="subheading">Entrenamiento libre</T>
              <T v="meta" tone="muted">Elige los ejercicios sobre la marcha</T>
            </View>
            <IconButton label="Empezar entrenamiento libre" tone="alt" icon={<Play size={18} color={c.ink} />} onPress={() => void startActivity('strength')} />
          </Row>
        </Card>
      )}

      <Spacer h={space.xl} />
      <SectionHeader title="Otras actividades" />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.md }}>
        {DISCIPLINES.map((d) => (
          <Press key={d.cat} haptic={false} onPress={d.go} accessibilityRole="button" accessibilityLabel={`${d.title}. ${d.body}`} style={{ width: '47%', flexGrow: 1 }}>
            <View style={[{ borderRadius: radius.card, padding: space.md, gap: space.sm, minHeight: 128 }, neu(c, 'raised', 7)]}>
              <View style={[{ width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' }, neu(c, 'inset', 4)]}>
                <SportIcon name={ICON[d.cat]} size={22} color={c.ink} />
              </View>
              <View>
                <T v="subheading">{d.title}</T>
                <T v="meta" tone="muted" numberOfLines={2}>{d.body}</T>
              </View>
            </View>
          </Press>
        ))}
      </View>
      <Button label="Registrar un entrenamiento ya hecho" variant="quiet" onPress={() => router.push('/train/log')} style={{ alignSelf: 'center', marginTop: space.lg }} />
    </Screen>
  );
}
