import { router, useLocalSearchParams } from 'expo-router';
import { LogOut, Send } from 'lucide-react-native';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, KeyboardAvoidingView, Platform, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { notifyChange } from '../../../db/events';
import { conversationInfo, conversationMembers, leaveGroup, listMessages, markRead, onNewMessages, sendMessage, type Member, type Message } from '../../../services/social/api';
import { useSocial } from '../../../state/social';
import { Avatar } from '../../../ui/Avatar';
import { Screen, StackHeader } from '../../../ui/layout';
import { IconButton, Press, Row, T } from '../../../ui/primitives';
import { ErrorState } from '../../../ui/states';
import { useTheme } from '../../../ui/theme/ThemeProvider';
import { neu, radius, space, type } from '../../../ui/theme/tokens';

export default function ChatScreen() {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const me = useSocial((s) => s.me);
  const refreshUnread = useSocial((s) => s.refreshUnread);

  const [kind, setKind] = useState<'direct' | 'group'>('direct');
  const [groupTitle, setGroupTitle] = useState<string | null>(null);
  const [members, setMembers] = useState<Member[]>([]);
  const [messages, setMessages] = useState<Message[]>([]); // newest first
  const [loading, setLoading] = useState(true);
  const [older, setOlder] = useState<'idle' | 'loading' | 'done'>('idle');
  const [error, setError] = useState<Error | null>(null);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const seen = useRef(new Set<string>());

  const add = useCallback((ms: Message[]) => {
    const fresh = ms.filter((m) => !seen.current.has(m.id));
    if (!fresh.length) return;
    fresh.forEach((m) => seen.current.add(m.id));
    setMessages((cur) => [...fresh, ...cur].sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1)));
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [info, mem, msgs] = await Promise.all([conversationInfo(id), conversationMembers(id), listMessages(id)]);
      if (!info) throw new Error('Este chat ya no existe o ya no estás en él.');
      setKind(info.kind);
      setGroupTitle(info.title);
      setMembers(mem);
      seen.current = new Set();
      setMessages([]);
      add(msgs);
      if (msgs.length < 50) setOlder('done');
      await markRead(id).catch(() => null);
      void refreshUnread();
    } catch (e) {
      setError(e instanceof Error ? e : new Error(String(e)));
    } finally {
      setLoading(false);
    }
  }, [id, add, refreshUnread]);

  useEffect(() => {
    void load();
    const off = onNewMessages(id, (m) => {
      add([m]);
      void markRead(id).then(() => refreshUnread()).catch(() => null);
    });
    return off;
  }, [id, load, add, refreshUnread]);

  const loadOlder = async () => {
    if (older !== 'idle' || !messages.length) return;
    setOlder('loading');
    try {
      const page = await listMessages(id, messages[messages.length - 1].createdAt);
      add(page);
      setOlder(page.length < 50 ? 'done' : 'idle');
    } catch {
      setOlder('idle');
    }
  };

  const send = async () => {
    const body = text.trim();
    if (!body || sending) return;
    setSending(true);
    try {
      const m = await sendMessage(id, body);
      add([m]);
      setText('');
      notifyChange('social');
    } catch (e) {
      Alert.alert('No se pudo enviar', e instanceof Error ? e.message : String(e));
    } finally {
      setSending(false);
    }
  };

  const byId = useMemo(() => new Map(members.map((m) => [m.id, m])), [members]);
  const other = kind === 'direct' ? members.find((m) => m.id !== me?.id) : undefined;
  const title = kind === 'group' ? (groupTitle ?? 'Grupo') : (other?.displayName ?? 'Chat');

  const leave = () =>
    Alert.alert('Salir del grupo', 'Dejarás de ver sus mensajes. Para volver, alguien tendría que crear otro grupo contigo.', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Salir',
        style: 'destructive',
        onPress: async () => {
          try {
            await leaveGroup(id);
            notifyChange('social');
            router.back();
          } catch (e) {
            Alert.alert('No se pudo salir', e instanceof Error ? e.message : String(e));
          }
        },
      },
    ]);

  const header = (
    <View style={{ paddingHorizontal: space.margin }}>
      <StackHeader
        title={title}
        right={
          kind === 'group' ? (
            <IconButton label="Salir del grupo" icon={<LogOut size={18} color={c.ink2} />} onPress={leave} />
          ) : other ? (
            <Press haptic={false} accessibilityRole="button" accessibilityLabel={`Ver a ${other.displayName}`} onPress={() => router.push({ pathname: '/social/friend/[id]', params: { id: other.id } })}>
              <Avatar name={other.displayName} path={other.avatarPath} size={40} />
            </Press>
          ) : null
        }
      />
      {kind === 'group' && members.length ? (
        <T v="meta" tone="muted" center numberOfLines={1} style={{ marginTop: -space.xs, marginBottom: space.sm }}>
          {members.map((m) => (m.id === me?.id ? 'Tú' : m.displayName)).join(', ')}
        </T>
      ) : null}
    </View>
  );

  return (
    <Screen scroll={false} header={header}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={insets.top}>
        {error ? (
          <View style={{ padding: space.margin }}>
            <ErrorState error={error} onRetry={load} />
          </View>
        ) : loading ? (
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
            <ActivityIndicator color={c.muted} />
          </View>
        ) : (
          <FlatList
            inverted
            data={messages}
            keyExtractor={(m) => m.id}
            contentContainerStyle={{ paddingHorizontal: space.margin, paddingVertical: space.md, gap: 6, flexGrow: 1 }}
            onEndReached={loadOlder}
            onEndReachedThreshold={0.3}
            keyboardDismissMode="interactive"
            keyboardShouldPersistTaps="handled"
            ListEmptyComponent={
              <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', transform: [{ scaleY: -1 }], padding: space.xl }}>
                <T v="body" tone="muted" center>
                  {kind === 'group' ? 'Escribe el primer mensaje del grupo.' : `Escribe a ${other?.displayName ?? 'tu amigo'}. Solo lo veis vosotros dos.`}
                </T>
              </View>
            }
            ListFooterComponent={older === 'loading' ? <ActivityIndicator color={c.muted} style={{ margin: space.md }} /> : undefined}
            renderItem={({ item, index }) => {
              const mine = item.senderId === me?.id;
              const olderMsg = messages[index + 1];
              const firstOfRun = !olderMsg || olderMsg.senderId !== item.senderId;
              const dayChange = !olderMsg || new Date(olderMsg.createdAt).toDateString() !== new Date(item.createdAt).toDateString();
              const sender = byId.get(item.senderId);
              return (
                <View>
                  {dayChange ? (
                    <T v="micro" tone="muted" center style={{ marginVertical: space.sm }}>
                      {dayLabel(item.createdAt)}
                    </T>
                  ) : null}
                  {kind === 'group' && !mine && (firstOfRun || dayChange) ? (
                    <T v="micro" tone="muted" style={{ marginLeft: 12, marginBottom: 2, marginTop: 6 }}>
                      {sender?.displayName ?? 'Alguien'}
                    </T>
                  ) : null}
                  <Bubble mine={mine} body={item.body} time={timeOf(item.createdAt)} />
                </View>
              );
            }}
          />
        )}

        {/* Composer */}
        <Row gap={space.xs} align="flex-end" style={{ paddingHorizontal: space.margin, paddingTop: space.xs, paddingBottom: Math.max(insets.bottom, space.sm) }}>
          <View style={[{ flex: 1, borderRadius: radius.md, paddingHorizontal: 16, minHeight: 48, justifyContent: 'center' }, neu(c, 'inset', 4)]}>
            <TextInput
              value={text}
              onChangeText={setText}
              placeholder="Mensaje"
              placeholderTextColor={c.muted}
              selectionColor={c.accent}
              multiline
              maxLength={2000}
              accessibilityLabel="Escribe un mensaje"
              style={[{ color: c.ink, fontFamily: type.body.fontFamily, fontSize: 16, paddingVertical: 12, maxHeight: 120, outlineStyle: 'none' } as object]}
              onKeyPress={(e) => {
                // On a computer, Enter sends and Shift+Enter makes a new line.
                const ev = e.nativeEvent as { key: string; shiftKey?: boolean };
                if (Platform.OS === 'web' && ev.key === 'Enter' && !ev.shiftKey) {
                  (e as unknown as { preventDefault?: () => void }).preventDefault?.();
                  void send();
                }
              }}
            />
          </View>
          <IconButton label="Enviar" tone="accent" size={48} icon={sending ? <ActivityIndicator color={c.onAccent} /> : <Send size={20} color={c.onAccent} />} onPress={send} disabled={!text.trim() || sending || !!error} />
        </Row>
      </KeyboardAvoidingView>
    </Screen>
  );
}

function Bubble({ mine, body, time }: { mine: boolean; body: string; time: string }) {
  const { c } = useTheme();
  return (
    <View
      accessible
      accessibilityLabel={`${mine ? 'Tú' : 'Mensaje'}: ${body}. ${time}`}
      style={[
        { maxWidth: '82%', paddingHorizontal: 14, paddingVertical: 9, borderRadius: 20, alignSelf: mine ? 'flex-end' : 'flex-start' },
        mine ? { backgroundColor: c.accent, borderBottomRightRadius: 6 } : [neu(c, 'raised', 3), { borderBottomLeftRadius: 6 }],
      ]}
    >
      <T v="body" color={mine ? c.onAccent : c.ink} selectable>
        {body}
      </T>
      <T v="micro" color={mine ? 'rgba(255,255,255,0.8)' : c.muted} style={{ alignSelf: 'flex-end', marginTop: 2 }}>
        {time}
      </T>
    </View>
  );
}

function timeOf(iso: string) {
  const d = new Date(iso);
  return d.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
}

function dayLabel(iso: string) {
  const d = new Date(iso);
  const now = new Date();
  if (d.toDateString() === now.toDateString()) return 'Hoy';
  const y = new Date(now);
  y.setDate(now.getDate() - 1);
  if (d.toDateString() === y.toDateString()) return 'Ayer';
  return d.toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' });
}
