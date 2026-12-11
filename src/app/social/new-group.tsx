import { router } from 'expo-router';
import { Check } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';
import { notifyChange } from '../../db/events';
import { createGroup, listFriends } from '../../services/social/api';
import { useQuery } from '../../state/useQuery';
import { Avatar } from '../../ui/Avatar';
import { ListRow } from '../../ui/controls';
import { Screen, StackHeader } from '../../ui/layout';
import { Button, Card, Divider, Field, SectionHeader, Spacer, T } from '../../ui/primitives';
import { EmptyState, ErrorState, LoadingList } from '../../ui/states';
import { useTheme } from '../../ui/theme/ThemeProvider';
import { neu, space } from '../../ui/theme/tokens';

export default function NewGroup() {
  const { c } = useTheme();
  const friends = useQuery(() => listFriends(), [], ['social']);
  const [title, setTitle] = useState('');
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const toggle = (id: string) =>
    setPicked((cur) => {
      const n = new Set(cur);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  const create = async () => {
    if (!title.trim()) return setError('Ponle un nombre al grupo.');
    if (!picked.size) return setError('Elige al menos un amigo.');
    setBusy(true);
    setError(null);
    try {
      const id = await createGroup(title.trim(), [...picked]);
      notifyChange('social');
      router.replace({ pathname: '/social/chat/[id]', params: { id } });
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen header={<StackHeader title="Nuevo grupo" />}>
      <Card style={{ gap: space.md }}>
        <Field label="Nombre del grupo" value={title} onChangeText={setTitle} maxLength={60} placeholder="Ej.: Boxeo de los martes" error={error} />
      </Card>

      <Spacer h={space.xl} />
      <SectionHeader title={picked.size ? `Amigos (${picked.size})` : 'Amigos'} />
      {friends.error ? (
        <ErrorState error={friends.error} onRetry={friends.reload} />
      ) : !friends.data ? (
        <LoadingList rows={3} h={56} />
      ) : friends.data.length === 0 ? (
        <EmptyState title="Aún no tienes amigos" body="Un grupo se hace con amigos. Añade a alguien con su código primero." action="Añadir amigo" onAction={() => router.replace('/social/add-friend')} />
      ) : (
        <Card pad={space.sm} style={{ paddingHorizontal: space.md }}>
          {friends.data.map((f, i) => {
            const on = picked.has(f.id);
            return (
              <View key={f.id}>
                {i > 0 ? <Divider inset={56} /> : null}
                <ListRow
                  chevron={false}
                  left={<Avatar name={f.displayName} path={f.avatarPath} size={40} />}
                  title={f.displayName}
                  right={
                    <View accessibilityLabel={on ? 'Elegido' : 'Sin elegir'} style={[{ width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' }, on ? { backgroundColor: c.accent } : neu(c, 'inset', 2)]}>
                      {on ? <Check size={16} color={c.onAccent} strokeWidth={3} /> : null}
                    </View>
                  }
                  onPress={() => toggle(f.id)}
                />
              </View>
            );
          })}
        </Card>
      )}

      <Spacer h={space.xl} />
      <Button label="Crear grupo" onPress={create} loading={busy} disabled={!title.trim() || !picked.size} full />
      <T v="meta" tone="muted" center style={{ marginTop: space.sm }}>
        Las rachas son de pareja; en el grupo solo se chatea.
      </T>
    </Screen>
  );
}
