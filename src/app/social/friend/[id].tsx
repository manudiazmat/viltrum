import { router, useLocalSearchParams } from 'expo-router';
import { MessageCircle, UserMinus } from 'lucide-react-native';
import { useState } from 'react';
import { Alert, View } from 'react-native';
import { notifyChange } from '../../../db/events';
import { streakLabel, type Streak } from '../../../domain/streak';
import { formatShortDate } from '../../../domain/time';
import { friendStreaks } from '../../../features/streaks';
import { listFriends, removeFriend } from '../../../services/social/api';
import { useQuery } from '../../../state/useQuery';
import { Avatar, StreakBadge } from '../../../ui/Avatar';
import { Screen, StackHeader } from '../../../ui/layout';
import { Button, Card, Row, Spacer, T } from '../../../ui/primitives';
import { EmptyState, ErrorState, Skeleton } from '../../../ui/states';
import { useTheme } from '../../../ui/theme/ThemeProvider';
import { space } from '../../../ui/theme/tokens';

export default function FriendScreen() {
  const { c } = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useQuery(
    async () => {
      const friend = (await listFriends()).find((f) => f.id === id);
      if (!friend) return null;
      return (await friendStreaks([friend]))[0];
    },
    [id],
    ['social', 'sessions', 'plan'],
  );
  const [busy, setBusy] = useState(false);

  const remove = () => {
    const name = q.data?.friend.displayName ?? 'este amigo';
    Alert.alert(`Eliminar a ${name}`, 'Dejaréis de ser amigos, se borra vuestro chat para los dos y se pierde la racha juntos. Podéis volver a añadiros con el código, pero la racha empezará de cero.', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Eliminar',
        style: 'destructive',
        onPress: async () => {
          setBusy(true);
          try {
            await removeFriend(id);
            notifyChange('social');
            router.back();
          } catch (e) {
            Alert.alert('No se pudo eliminar', e instanceof Error ? e.message : String(e));
          } finally {
            setBusy(false);
          }
        },
      },
    ]);
  };

  return (
    <Screen header={<StackHeader title="Amigo" />}>
      {q.error ? (
        <ErrorState error={q.error} onRetry={q.reload} />
      ) : q.data === undefined ? (
        <Skeleton h={320} />
      ) : q.data === null ? (
        <EmptyState title="Ya no sois amigos" body="Este perfil no está en tu lista de amigos." action="Volver" onAction={() => router.back()} />
      ) : (
        <>
          <View style={{ alignItems: 'center', gap: space.sm, marginBottom: space.xl }}>
            <Avatar name={q.data.friend.displayName} path={q.data.friend.avatarPath} size={112} />
            <T v="title" center>
              {q.data.friend.displayName}
            </T>
            <T v="meta" tone="muted">
              Amigos desde el {formatShortDate(q.data.friend.friendSince.slice(0, 10))}
            </T>
          </View>

          <StreakCard title="Vuestra racha" s={q.data.pair} body={pairText(q.data.pair)} />
          <Spacer h={space.md} />
          <StreakCard title={`Racha de ${q.data.friend.displayName}`} s={q.data.theirs} body={q.data.theirs.days ? `${q.data.theirs.trained} ${q.data.theirs.trained === 1 ? 'entreno' : 'entrenos'} en esta racha.` : 'Ahora mismo no tiene racha.'} />

          <Spacer h={space.xl} />
          {q.data.friend.conversationId ? (
            <Button label="Enviar mensaje" icon={<MessageCircle size={18} color={c.onAccent} />} onPress={() => router.push({ pathname: '/social/chat/[id]', params: { id: q.data!.friend.conversationId! } })} full />
          ) : null}
          <Spacer h={space.md} />
          <Button label="Eliminar amigo" variant="ghost" icon={<UserMinus size={18} color={c.ink2} />} onPress={remove} loading={busy} style={{ alignSelf: 'center' }} />
        </>
      )}
    </Screen>
  );
}

function pairText(s: Streak): string {
  if (!s.days) return 'Empieza cuando los dos tengáis el mismo día un entreno o un descanso del plan.';
  if (s.atRisk) return 'Para mantenerla hoy, los dos tenéis que entrenar o tener descanso en el plan.';
  return 'Hoy ya cuenta para los dos. Los descansos del plan también la mantienen.';
}

function StreakCard({ title, s, body }: { title: string; s: Streak; body: string }) {
  return (
    <Card style={{ gap: space.xs }}>
      <Row justify="space-between">
        <T v="subheading">{title}</T>
        <StreakBadge days={s.days} atRisk={s.atRisk} label={title} />
      </Row>
      <T v="figureM">{streakLabel(s.days)}</T>
      <T v="meta" tone="muted">
        {body}
      </T>
    </Card>
  );
}
