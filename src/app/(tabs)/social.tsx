import { router } from 'expo-router';
import { Bot, MessageCircle, Share2, Sparkles, UserPlus, Users } from 'lucide-react-native';
import { useEffect } from 'react';
import { Alert, Platform, Share, View } from 'react-native';
import { shortTime } from '../../domain/chatTime';
import { streakLabel } from '../../domain/streak';
import { friendStreaks, myStreak } from '../../features/streaks';
import { formatFriendCode, listConversations, listFriends, type ConversationSummary } from '../../services/social/api';
import { useSocial } from '../../state/social';
import { useQuery } from '../../state/useQuery';
import { Avatar, StreakBadge } from '../../ui/Avatar';
import { ListRow } from '../../ui/controls';
import { LargeTitle, Screen } from '../../ui/layout';
import { Button, Card, Divider, IconButton, Press, Row, SectionHeader, Spacer, T } from '../../ui/primitives';
import { EmptyState, ErrorState, LoadingList, Skeleton } from '../../ui/states';
import { useTheme } from '../../ui/theme/ThemeProvider';
import { space } from '../../ui/theme/tokens';

export default function SocialTab() {
  const status = useSocial((s) => s.status);
  const error = useSocial((s) => s.error);
  const refresh = useSocial((s) => s.refresh);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  return (
    <Screen tabs refreshing={false} onRefresh={() => void refresh()}>
      <LargeTitle title="Social" subtitle="Amigos, chats y rachas" />
      {status === 'off' ? (
        <NotConfigured />
      ) : status === 'needs-profile' ? (
        <CreateProfileIntro />
      ) : status === 'ready' ? (
        <Ready />
      ) : status === 'error' ? (
        <ErrorState error={error ?? 'No se pudo conectar.'} onRetry={() => void refresh()} />
      ) : (
        <View style={{ gap: space.md }}>
          <Skeleton h={150} />
          <LoadingList rows={3} />
        </View>
      )}
    </Screen>
  );
}

function NotConfigured() {
  return (
    <EmptyState
      title="Social aún no está activado"
      body="Para tener perfil, amigos, chats, rachas compartidas y el entrenador IA, esta versión de la app necesita conectarse a un servidor Supabase. Los pasos están en el README del proyecto, en el apartado «Social». Mientras tanto, todo lo demás funciona igual, sin conexión."
    />
  );
}

function CreateProfileIntro() {
  const { c } = useTheme();
  return (
    <Card style={{ gap: space.md }}>
      <Row gap={space.sm}>
        <Users size={22} color={c.accent} />
        <T v="subheading">Crea tu perfil en este dispositivo</T>
      </Row>
      <T v="body" tone="ink2">
        Con un nombre y una foto podrás añadir amigos con un código, chatear con ellos, mantener rachas juntos y hablar con el entrenador IA.
      </T>
      <T v="meta" tone="muted">
        Sin correo ni contraseña: el perfil va ligado a este dispositivo. Tus entrenamientos siguen en el iPhone; a tus amigos solo les llega qué días entrenaste o descansaste, para las rachas.
      </T>
      <Button label="Crear mi perfil" onPress={() => router.push('/social/profile')} style={{ alignSelf: 'flex-start' }} />
    </Card>
  );
}

function Ready() {
  const { c } = useTheme();
  const me = useSocial((s) => s.me)!;
  const streak = useQuery(() => myStreak(), [], ['sessions', 'plan']);
  const friends = useQuery(async () => friendStreaks(await listFriends()), [], ['social', 'sessions', 'plan']);
  const convs = useQuery(() => listConversations(), [], ['social']);
  const code = formatFriendCode(me.friendCode);

  const shareCode = async () => {
    const message = `Añádeme en VILTRUM con mi código de amigo: ${code}`;
    try {
      if (Platform.OS === 'web' && !(typeof navigator !== 'undefined' && 'share' in navigator)) {
        Alert.alert('Tu código de amigo', code);
        return;
      }
      await Share.share({ message });
    } catch {
      Alert.alert('Tu código de amigo', code);
    }
  };

  const s = streak.data;
  return (
    <>
      {/* Me */}
      <Card style={{ gap: space.md }}>
        <Press haptic={false} scale={0.985} onPress={() => router.push('/social/profile')} accessibilityRole="button" accessibilityLabel="Editar mi perfil">
          <Row gap={space.md}>
            <Avatar name={me.displayName} path={me.avatarPath} size={64} />
            <View style={{ flex: 1 }}>
              <T v="heading" numberOfLines={1}>
                {me.displayName}
              </T>
              <T v="meta" tone="muted">
                Editar perfil y foto
              </T>
            </View>
            {s ? <StreakBadge days={s.days} atRisk={s.atRisk} label="Tu racha" /> : null}
          </Row>
        </Press>
        {s ? (
          <T v="meta" tone="muted">
            {s.days
              ? s.atRisk
                ? `Racha de ${streakLabel(s.days)}. Entrena hoy o marca descanso en el plan para no perderla.`
                : `Racha de ${streakLabel(s.days)} (${s.trained} ${s.trained === 1 ? 'entreno' : 'entrenos'}). Los descansos del plan no la rompen.`
              : 'Sin racha todavía: cada día que entrenes suma, y los descansos del plan la mantienen.'}
          </T>
        ) : null}
        <Divider />
        <Row justify="space-between">
          <View>
            <T v="meta" tone="muted">
              Tu código de amigo
            </T>
            <T v="figureS" tabular selectable accessibilityLabel={`Tu código de amigo: ${code.split('').join(' ')}`}>
              {code}
            </T>
          </View>
          <IconButton label="Compartir mi código" icon={<Share2 size={20} color={c.ink} />} onPress={shareCode} />
        </Row>
      </Card>

      <Spacer h={space.lg} />
      <Card pad={space.md}>
        <ListRow left={<Bot size={22} color={c.accent} />} title="Entrenador IA" body="Pregunta y pídele cambios en tu plan, rutinas o entrenos" onPress={() => router.push('/social/coach')} />
        <Divider inset={38} />
        <ListRow left={<Sparkles size={22} color={c.accent} />} title="Conectar con la app de Claude" body="Usa VILTRUM desde Claude en el móvil" onPress={() => router.push('/social/claude')} />
      </Card>

      {/* Friends and shared streaks */}
      <Spacer h={space.xl} />
      <SectionHeader title="Amigos" action="Añadir" onAction={() => router.push('/social/add-friend')} />
      {friends.error ? (
        <ErrorState error={friends.error} onRetry={friends.reload} />
      ) : !friends.data ? (
        <LoadingList rows={2} h={64} />
      ) : friends.data.length === 0 ? (
        <EmptyState
          icon={<UserPlus size={22} color={c.accent} />}
          title="Añade a tu primer amigo"
          body="Pásale tu código o escribe el suyo. Al añadiros, empezáis una racha juntos: se mantiene cada día que los dos entrenáis o descansáis según vuestro plan."
          action="Añadir amigo"
          onAction={() => router.push('/social/add-friend')}
        />
      ) : (
        <Card pad={space.sm} style={{ paddingHorizontal: space.md }}>
          {friends.data.map((f, i) => (
            <View key={f.friend.id}>
              {i > 0 ? <Divider inset={56} /> : null}
              <ListRow
                left={<Avatar name={f.friend.displayName} path={f.friend.avatarPath} size={44} />}
                title={f.friend.displayName}
                body={f.pair.days ? `Racha juntos: ${streakLabel(f.pair.days)}${f.pair.atRisk ? ' · pendiente hoy' : ''}` : `Su racha: ${streakLabel(f.theirs.days)}`}
                right={<StreakBadge days={f.pair.days} atRisk={f.pair.atRisk} size="s" label={`Racha con ${f.friend.displayName}`} />}
                onPress={() => router.push({ pathname: '/social/friend/[id]', params: { id: f.friend.id } })}
              />
            </View>
          ))}
        </Card>
      )}

      {/* Chats */}
      <Spacer h={space.xl} />
      <SectionHeader title="Chats" action={friends.data?.length ? 'Nuevo grupo' : undefined} onAction={() => router.push('/social/new-group')} />
      {convs.error ? (
        <ErrorState error={convs.error} onRetry={convs.reload} />
      ) : !convs.data ? (
        <LoadingList rows={2} h={64} />
      ) : convs.data.length === 0 ? (
        <Card>
          <Row gap={space.sm}>
            <MessageCircle size={20} color={c.muted} />
            <T v="body" tone="ink2" style={{ flex: 1 }}>
              Cuando añadas un amigo tendréis un chat aquí.
            </T>
          </Row>
        </Card>
      ) : (
        <Card pad={space.sm} style={{ paddingHorizontal: space.md }}>
          {convs.data.map((cv, i) => (
            <View key={cv.id}>
              {i > 0 ? <Divider inset={56} /> : null}
              <ConversationRow cv={cv} meId={me.id} />
            </View>
          ))}
        </Card>
      )}
    </>
  );
}

function ConversationRow({ cv, meId }: { cv: ConversationSummary; meId: string }) {
  const { c } = useTheme();
  const preview = cv.lastBody ? `${cv.lastSender === meId ? 'Tú: ' : ''}${cv.lastBody}` : cv.kind === 'group' ? `${cv.memberCount} personas` : 'Sin mensajes todavía';
  return (
    <ListRow
      left={<Avatar name={cv.title} path={cv.avatarPath} group={cv.kind === 'group'} size={44} />}
      title={cv.title}
      body={preview}
      right={
        cv.unread ? (
          <View accessibilityLabel={`${cv.unread} sin leer`} style={{ minWidth: 24, height: 24, borderRadius: 12, paddingHorizontal: 7, backgroundColor: c.accent, alignItems: 'center', justifyContent: 'center' }}>
            <T v="micro" color={c.onAccent} tabular>
              {cv.unread > 99 ? '99+' : cv.unread}
            </T>
          </View>
        ) : (
          <T v="micro" tone="muted">
            {shortTime(cv.lastMessageAt)}
          </T>
        )
      }
      onPress={() => router.push({ pathname: '/social/chat/[id]', params: { id: cv.id } })}
    />
  );
}
