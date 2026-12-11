import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { notifyChange } from '../../db/events';
import { addFriend, formatFriendCode } from '../../services/social/api';
import { useSocial } from '../../state/social';
import { Screen, StackHeader } from '../../ui/layout';
import { Button, Card, Field, Spacer, T } from '../../ui/primitives';
import { space } from '../../ui/theme/tokens';

export default function AddFriend() {
  const me = useSocial((s) => s.me);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const clean = code.toUpperCase().replace(/[^A-Z0-9]/g, '');

  const add = async () => {
    if (clean.length !== 8) return setError('El código tiene 8 letras y números.');
    setBusy(true);
    setError(null);
    try {
      const id = await addFriend(clean);
      notifyChange('social');
      router.replace({ pathname: '/social/friend/[id]', params: { id } });
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen header={<StackHeader title="Añadir amigo" />}>
      <Card style={{ gap: space.md }}>
        <Field
          label="Código de tu amigo"
          value={formatFriendCode(code)}
          onChangeText={(t) => setCode(t.replace(/-/g, '').slice(0, 8))}
          placeholder="ABCD-1234"
          autoCapitalize="characters"
          autoCorrect={false}
          autoComplete="off"
          returnKeyType="done"
          onSubmitEditing={add}
          error={error}
          style={{ fontSize: 22, letterSpacing: 2 }}
        />
        <Button label="Añadir" onPress={add} loading={busy} disabled={clean.length !== 8} />
        <T v="meta" tone="muted">
          Lo encuentra en Social, debajo de su nombre. Al añadiros sois amigos los dos a la vez, tenéis un chat y empieza vuestra racha juntos.
        </T>
      </Card>

      {me ? (
        <>
          <Spacer h={space.xl} />
          <View style={{ alignItems: 'center', gap: 4 }}>
            <T v="meta" tone="muted">
              Tu código, para que te añadan
            </T>
            <T v="figureM" tabular selectable>
              {formatFriendCode(me.friendCode)}
            </T>
          </View>
        </>
      ) : null}
    </Screen>
  );
}
