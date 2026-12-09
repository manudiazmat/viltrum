import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, View } from 'react-native';
import { deletePlanned, duplicatePlanned, getPlanned, markAsRest, reschedulePlanned } from '../../db/repos/plan';
import { getRoutine } from '../../db/repos/library';
import { getSport, CATEGORY_LABEL } from '../../domain/sports';
import { addDays, formatLongDate, todayISO } from '../../domain/time';
import { startPlanned } from '../../features/start';
import { useQuery } from '../../state/useQuery';
import { ListRow } from '../../ui/controls';
import { HeroCard } from '../../ui/HeroCard';
import { Screen, StackHeader } from '../../ui/layout';
import { MonthGrid } from '../../ui/MonthGrid';
import { Button, Card, Divider, Spacer, T } from '../../ui/primitives';
import { ErrorState, Skeleton } from '../../ui/states';
import { space } from '../../ui/theme/tokens';

export default function PlannedDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useQuery(async () => {
    const p = await getPlanned(id);
    const routine = p?.routineId ? await getRoutine(p.routineId) : null;
    return { p, routine };
  }, [id], ['plan', 'sessions', 'routines']);
  const [moving, setMoving] = useState(false);
  const [month, setMonth] = useState(todayISO());

  if (q.error) return <Screen header={<StackHeader />}><ErrorState error={q.error} onRetry={q.reload} /></Screen>;
  const p = q.data?.p;
  if (!q.data) return <Screen header={<StackHeader />}><Skeleton h={330} /></Screen>;
  if (!p) {
    return (
      <Screen header={<StackHeader />}>
        <T v="subheading">Esta actividad ya no existe</T>
      </Screen>
    );
  }
  const sport = getSport(p.sportId);
  const today = todayISO();

  const confirmDelete = () =>
    Alert.alert('Eliminar del plan', `¿Eliminar «${p.title}» del ${formatLongDate(p.date)}?${p.sessionId ? ' La sesión registrada se conserva en el historial.' : ''}`, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Eliminar',
        style: 'destructive',
        onPress: async () => {
          await deletePlanned(p.id);
          router.back();
        },
      },
    ]);

  return (
    <Screen header={<StackHeader title={p.isRest ? 'Descanso' : CATEGORY_LABEL[sport.category]} />}>
      <HeroCard
        sportId={p.isRest ? 'rest' : p.sportId}
        kicker={formatLongDate(p.date)}
        title={p.title}
        when={p.time}
        duration={p.durationMin ? `${p.durationMin} min` : null}
        objective={p.objective}
        dim={!!p.sessionId || p.isRest}
        footer={!p.isRest && !p.sessionId && p.date >= today ? <Button label="Empezar" size="lg" onPress={() => startPlanned(p)} full /> : null}
      />
      <Spacer />

      {p.sessionId ? (
        <Card style={{ gap: space.sm }}>
          <T v="subheading">Completada</T>
          <T v="body" tone="ink2">
            Esta actividad está vinculada a una sesión registrada.
          </T>
          <Button label="Ver la sesión" variant="secondary" onPress={() => router.push({ pathname: '/session/[id]', params: { id: p.sessionId! } })} style={{ alignSelf: 'flex-start' }} />
        </Card>
      ) : !p.isRest ? (
        <Card style={{ gap: space.sm }}>
          <T v="body" tone="ink2">
            Una actividad planificada no cuenta como completada hasta que haya una sesión registrada.
          </T>
          <Button label="Registrar como hecha" variant="secondary" onPress={() => router.push({ pathname: '/train/log', params: { plannedId: p.id } })} style={{ alignSelf: 'flex-start' }} />
        </Card>
      ) : null}

      {q.data.routine ? (
        <>
          <Spacer />
          <Card>
            <T v="subheading" style={{ marginBottom: space.xs }}>
              {q.data.routine.routine.name}
            </T>
            <T v="meta" tone="muted">
              {q.data.routine.items.length} ejercicios · {q.data.routine.items.reduce((a, i) => a + i.sets, 0)} series
            </T>
            <Button label="Ver rutina" variant="quiet" onPress={() => router.push({ pathname: '/train/strength/routine', params: { id: q.data!.routine!.routine.id } })} style={{ alignSelf: 'flex-start', marginTop: space.sm }} />
          </Card>
        </>
      ) : null}

      {p.description || p.notes ? (
        <>
          <Spacer />
          <Card style={{ gap: space.xs }}>
            {p.description ? <T v="body">{p.description}</T> : null}
            {p.notes ? (
              <T v="meta" tone="muted">
                {p.notes}
              </T>
            ) : null}
          </Card>
        </>
      ) : null}

      <Spacer />
      <Card pad={space.md}>
        <ListRow title="Editar" onPress={() => router.push({ pathname: '/plan/edit', params: { id: p.id } })} />
        <Divider />
        <ListRow title="Reprogramar" body={moving ? 'Elige el nuevo día' : undefined} onPress={() => setMoving((v) => !v)} />
        {moving ? (
          <View style={{ paddingVertical: space.sm }}>
            <MonthGrid
              month={month}
              onMonth={setMonth}
              selected={p.date}
              onSelect={async (d) => {
                await reschedulePlanned(p.id, d, p.time);
                setMoving(false);
              }}
            />
          </View>
        ) : null}
        <Divider />
        <ListRow
          title="Duplicar al día siguiente"
          onPress={async () => {
            await duplicatePlanned(p.id, addDays(p.date, 1));
            Alert.alert('Duplicada', `Copia creada el ${formatLongDate(addDays(p.date, 1))}.`);
          }}
        />
        {!p.isRest && !p.sessionId ? (
          <>
            <Divider />
            <ListRow title="Marcar como descanso" onPress={() => markAsRest(p.id)} />
          </>
        ) : null}
        <Divider />
        <ListRow title="Eliminar" chevron={false} onPress={confirmDelete} right={<T v="label" tone="danger">Eliminar</T>} />
      </Card>
    </Screen>
  );
}
